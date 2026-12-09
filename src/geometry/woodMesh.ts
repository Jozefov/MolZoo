/**
 * 3D Physical Chisel-Carved Wood Geometry Engine.
 *
 * Sculpted like a hand-carved timber totem (Enkū / Noguchi / Pixar artisanal wood):
 *   1. Starts from a solid, continuous organic timber monolith (`buildSurface`).
 *   2. Carves hundreds of overlapping elongated concave chisel gouges into the actual 3D
 *      mesh vertices using an anisotropic spatial-hashed scoop envelope aligned loosely
 *      with the timber grain axis (`frameAxes[0]`).
 *   3. Splits vertices cleanly across chisel-cut boundaries so each gouge scoop has silky
 *      curved concave normals inside the cut while intersecting neighbors along RAZOR-CRISP
 *      physical hand-carved ridges that catch studio light!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { buildSurface } from './surface';

export interface WoodOptions {
  /** Spacing between chisel gouge strikes in Å (smaller = finer carving, larger = bolder brutalist adze cuts; default 0.72). */
  gougeSpacing?: number;
  /** Depth of chisel scoops in Å (default 0.16). */
  gougeDepth?: number;
  /** Elongation ratio of chisel strokes along the wood grain (default 2.1). */
  elongation?: number;
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

interface GougeSite {
  id: number;
  c: V;      // strike center on original surface
  n: V;      // outward surface normal at strike
  u: V;      // along-grain chisel stroke direction
  v: V;      // across-grain chisel blade width direction
  depth: number;
  curvU: number;
  curvV: number;
}

export function buildWoodMesh(mol: Molecule, options: WoodOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const gougeSpacing = options.gougeSpacing ?? 0.72;
  const gougeDepth = options.gougeDepth ?? 0.16;
  const elongation = options.elongation ?? 2.1;
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const grainAxis: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);

  // 1) Solid continuous organic timber monolith — fine enough mesh to capture real carved chisel ridges!
  const base = buildSurface(mol, {
    sigma: 0.78,
    iso: 0.27,
    spacing: 0.175,
    maxPoints: 1.6e6,
    bondBridges: true,
    swellHetero: 1.14,
    irregular: 0.18,
    softProbe: true,
    showHydrogens: showH,
    seed,
  });

  const nVerts = base.vertexCount;
  const nIdx = base.indices.length;
  const nTri = nIdx / 3;

  // 2) Sample well-spaced chisel gouge strike sites across the timber surface
  const sites: GougeSite[] = [];
  const targetSites = Math.min(520, Math.max(110, Math.round(nVerts / 42)));
  const minDist = gougeSpacing;
  const cellSz = Math.max(0.8, minDist * 1.45);
  const grid = new Map<string, number[]>();
  const keyOf = (ix: number, iy: number, iz: number) => `${ix},${iy},${iz}`;

  const addSiteToGrid = (idx: number, p: V) => {
    const ix = Math.floor(p[0] / cellSz), iy = Math.floor(p[1] / cellSz), iz = Math.floor(p[2] / cellSz);
    const k = keyOf(ix, iy, iz);
    let arr = grid.get(k);
    if (!arr) { arr = []; grid.set(k, arr); }
    arr.push(idx);
  };

  for (let attempt = 0; attempt < targetSites * 9 && sites.length < targetSites; attempt++) {
    const ti = Math.floor(hash(attempt * 31 + seed * 101) * nTri);
    const vi = base.indices[3 * ti];
    const c: V = [base.positions[3 * vi], base.positions[3 * vi + 1], base.positions[3 * vi + 2]];
    const n: V = norm([base.normals[3 * vi], base.normals[3 * vi + 1], base.normals[3 * vi + 2]]);

    // Fast spatial-hash minimum spacing check
    const ix = Math.floor(c[0] / cellSz), iy = Math.floor(c[1] / cellSz), iz = Math.floor(c[2] / cellSz);
    let tooClose = false;
    for (let dx = -1; dx <= 1 && !tooClose; dx++) {
      for (let dy = -1; dy <= 1 && !tooClose; dy++) {
        for (let dz = -1; dz <= 1 && !tooClose; dz++) {
          const bucket = grid.get(keyOf(ix + dx, iy + dy, iz + dz));
          if (!bucket) continue;
          for (const si of bucket) {
            const o = sites[si];
            // Require both spatial proximity and similar normal orientation so thin branches get carved on both sides
            if (dot(n, o.n) > 0.35 && len(sub(c, o.c)) < minDist) {
              tooClose = true;
              break;
            }
          }
        }
      }
    }
    if (tooClose) continue;

    // Project timber grain axis onto the tangent plane for authentic along-grain chisel strokes
    let u = sub(grainAxis, mul(n, dot(grainAxis, n)));
    if (len(u) < 0.15) {
      const alt: V = Math.abs(n[1]) < 0.85 ? [0, 1, 0] : [0, 0, 1];
      u = sub(alt, mul(n, dot(alt, n)));
    }
    u = norm(u);
    const v0 = norm(cross(n, u));
    // Slight organic hand-angle variation (+/- 20 deg) so carving feels handmade, not CNC machined!
    const jitter = (hash(attempt * 19 + seed) - 0.5) * 0.65;
    const ca = Math.cos(jitter), sa = Math.sin(jitter);
    const uDir = add(mul(u, ca), mul(v0, sa));
    const vDir = add(mul(u, -sa), mul(v0, ca));

    const depth = gougeDepth * (0.78 + 0.52 * hash(attempt * 43 + seed));
    // Flatter hand-hewn adze/chisel planes so bold sculptural carved facets gleam across the timber!
    const curvU = 0.032 + 0.035 * hash(attempt * 59 + seed);
    const curvV = (0.12 + 0.11 * hash(attempt * 71 + seed)) * (elongation / 2.0);

    const id = sites.length;
    sites.push({ id, c, n, u: uDir, v: vDir, depth, curvU, curvV });
    addSiteToGrid(id, c);
  }

  // 3) Physically carve every vertex into its winning concave chisel scoop!
  const carvedP = new Float32Array(base.positions);
  const carvedN = new Float32Array(base.normals);
  const vertSite = new Int32Array(nVerts).fill(-1);
  const vertRidge = new Float32Array(nVerts); // 0 = center of scoop, 1 = sharp carved ridge between two scoops!

  for (let i = 0; i < nVerts; i++) {
    const px = base.positions[3 * i], py = base.positions[3 * i + 1], pz = base.positions[3 * i + 2];
    const nx = base.normals[3 * i], ny = base.normals[3 * i + 1], nz = base.normals[3 * i + 2];
    const n: V = [nx, ny, nz];

    const ix = Math.floor(px / cellSz), iy = Math.floor(py / cellSz), iz = Math.floor(pz / cellSz);

    let bestCut = 0.0; // deepest inward carving displacement (<= 0)
    let secondCut = 0.0;
    let bestSite = -1;
    let bestGradU = 0, bestGradV = 0;

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          const bucket = grid.get(keyOf(ix + dx, iy + dy, iz + dz));
          if (!bucket) continue;
          for (const si of bucket) {
            const s = sites[si];
            const nAlign = dot(n, s.n);
            if (nAlign < 0.25) continue;

            const d: V = [px - s.c[0], py - s.c[1], pz - s.c[2]];
            const ug = dot(d, s.u);
            const vg = dot(d, s.v);
            const distPlane = dot(d, s.n);
            // Concave chisel gouge bowl surface relative to the strike plane
            const bowl = -s.depth + s.curvU * ug * ug + s.curvV * vg * vg;
            // Signed displacement along local normal needed to sit inside this gouge
            const cut = bowl - distPlane;
            if (cut < bestCut) {
              secondCut = bestCut;
              bestCut = cut;
              bestSite = si;
              bestGradU = 2 * s.curvU * ug;
              bestGradV = 2 * s.curvV * vg;
            } else if (cut < secondCut) {
              secondCut = cut;
            }
          }
        }
      }
    }

    if (bestSite >= 0) {
      const s = sites[bestSite];
      // Clamp maximum inward scoop so thin necks never pinch through to zero thickness
      const shift = Math.max(-gougeDepth * 1.45, bestCut);
      carvedP[3 * i] = px + s.n[0] * shift;
      carvedP[3 * i + 1] = py + s.n[1] * shift;
      carvedP[3 * i + 2] = pz + s.n[2] * shift;

      // Analytical concave gouge normal! Smooth inside each scoop, razor-crisp step across scoop seams!
      const gn = norm([
        s.n[0] - s.u[0] * bestGradU - s.v[0] * bestGradV,
        s.n[1] - s.u[1] * bestGradU - s.v[1] * bestGradV,
        s.n[2] - s.u[2] * bestGradU - s.v[2] * bestGradV,
      ]);
      carvedN[3 * i] = gn[0];
      carvedN[3 * i + 1] = gn[1];
      carvedN[3 * i + 2] = gn[2];
      vertSite[i] = bestSite;
      // Ridge proximity: close to 1 where two chisel cuts meet at nearly equal depth!
      const gap = Math.abs(bestCut - secondCut);
      vertRidge[i] = Math.max(0, 1 - gap / (gougeDepth * 0.42));
    }
  }

  // 4) Unshare triangles cleanly with per-chisel-facet sharp breaks!
  //    Vertices on triangles whose corners all share one chisel cut keep silky concave gouge normals;
  //    boundary seam triangles get true flat geometric triangle normals so every ridge catches a crisp highlight!
  const P: number[] = [];
  const N: number[] = [];
  const SU: number[] = [];
  const IN: number[] = [];
  const TG: number[] = [];
  const PH: number[] = [];
  const EL: number[] = [];
  const RN: number[] = [];
  const CT: number[] = [];
  const IDX: number[] = [];

  for (let t = 0; t < nTri; t++) {
    const i0 = base.indices[3 * t];
    const i1 = base.indices[3 * t + 1];
    const i2 = base.indices[3 * t + 2];

    const s0 = vertSite[i0], s1 = vertSite[i1], s2 = vertSite[i2];
    const sameGouge = s0 >= 0 && s0 === s1 && s1 === s2;

    // True triangle geometric normal (used on sharp ridge transition faces & blended 35% into gouge faces)
    const p0: V = [carvedP[3 * i0], carvedP[3 * i0 + 1], carvedP[3 * i0 + 2]];
    const p1: V = [carvedP[3 * i1], carvedP[3 * i1 + 1], carvedP[3 * i1 + 2]];
    const p2: V = [carvedP[3 * i2], carvedP[3 * i2 + 1], carvedP[3 * i2 + 2]];
    const cr = cross(sub(p1, p0), sub(p2, p0));
    const crL = len(cr);
    if (crL < 1e-7) continue;
    const faceN: V = [cr[0] / crL, cr[1] / crL, cr[2] / crL];

    const triSite = s0 >= 0 ? s0 : s1 >= 0 ? s1 : Math.max(0, s2);
    const outBase = P.length / 3;
    const ids = [i0, i1, i2];
    const pts = [p0, p1, p2];

    for (let k = 0; k < 3; k++) {
      const vi = ids[k];
      const pt = pts[k];
      let nx = faceN[0], ny = faceN[1], nz = faceN[2];
      if (sameGouge) {
        // Silky concave chisel interior normal blended lightly with true geometric triangle normal
        const gn = norm([
          carvedN[3 * vi] * 0.72 + faceN[0] * 0.28,
          carvedN[3 * vi + 1] * 0.72 + faceN[1] * 0.28,
          carvedN[3 * vi + 2] * 0.72 + faceN[2] * 0.28,
        ]);
        nx = gn[0]; ny = gn[1]; nz = gn[2];
      }
      P.push(pt[0], pt[1], pt[2]);
      N.push(nx, ny, nz);
      SU.push(base.surf[4 * vi], base.surf[4 * vi + 1], base.surf[4 * vi + 2], base.surf[4 * vi + 3]);
      // Store chisel site ID in IN.w (`facet`) so crease detection traces subtle carved ridge highlights!
      IN.push(base.info[4 * vi], base.info[4 * vi + 1], sameGouge ? 1 : 0.4, (triSite % 1020) + 1);
      TG.push(grainAxis[0], grainAxis[1], grainAxis[2]);
      // PH: [ao, aoFar, ridgeMask, hetSmooth]
      PH.push(base.phys[4 * vi], base.phys[4 * vi + 1], sameGouge ? vertRidge[vi] : 0.85, base.phys[4 * vi + 3]);
      EL.push(base.elem[4 * vi], base.elem[4 * vi + 1], base.elem[4 * vi + 2], base.elem[4 * vi + 3]);
      RN.push(base.run[2 * vi], triSite + 1);
      CT.push(base.centers[3 * vi], base.centers[3 * vi + 1], base.centers[3 * vi + 2]);
    }
    IDX.push(outBase, outBase + 1, outBase + 2);
  }

  return {
    positions: new Float32Array(P),
    normals: new Float32Array(N),
    surf: new Float32Array(SU),
    info: new Float32Array(IN),
    tangents: new Float32Array(TG),
    phys: new Float32Array(PH),
    elem: new Float32Array(EL),
    run: new Float32Array(RN),
    centers: new Float32Array(CT),
    indices: new Uint32Array(IDX),
    vertexCount: P.length / 3,
  };
}
