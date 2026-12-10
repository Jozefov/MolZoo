/**
 * 3D Fine-Art Master Painters Geometry Engine (`Auto` mode).
 *
 * Breaks iconic fine-art painter styles OUT of the molecular silhouette into true 3D
 * sculptural paintings (like Pollock's flung paint skeins, bespoke to every master artist):
 *   - `dali`:      3D draped melting pocket watches (gold bezel, ivory dial, Roman ticks, bent hands),
 *                  gravity-dripping liquid-gold stalactites, and slender wooden surrealist Y-crutches
 *   - `vangogh`:   hundreds of physical 3D curved thick-oil impasto brushstroke slabs sweeping in
 *                  Starry Night wind currents + concentric swirling golden star & moon vortices
 *   - `hokusai`:   3D curling Great Wave ocean crests with jagged claw-like white sea-foam fingers,
 *                  airborne spray droplets, and a vermilion Edo woodblock cartouche seal
 *   - `klimt`:     floating 3D hammered gold-leaf & jewel mosaic tiles, extruded golden spiral filigree
 *                  scrolls, and Byzantine peacock-eye medallions
 *   - `monet`:     600+ floating tilted 3D Impressionist paint flecks + blooming 3D Giverny water-lilies
 *                  and V-notched floating lily pads
 *   - `picasso`:   exploded intersecting 3D cubist collage planes, black charcoal construction vectors,
 *                  and tension guitar strings slicing through space
 *   - `sumie`:     frayed 3D flying-white dry-brush ink wisps, calligraphic bamboo leaves, ink spatter,
 *                  and a vermilion Japanese artist hanko chop seal
 *   - `kandinsky`: orbiting 3D Bauhaus rings, primary-color triangles/spheres, and intersecting black vectors
 *
 * Activated in `Auto` mode only; `Flow`, `Blob`, `Ball & Stick`, `Sticks`, and `Spacefill` stay
 * pure form remixes. Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { meltMesh } from './dali';

export type PainterArtKind =
  | 'dali'
  | 'vangogh'
  | 'hokusai'
  | 'klimt'
  | 'monet'
  | 'picasso'
  | 'sumie'
  | 'kandinsky'
  | 'okeeffe'
  | 'schiele'
  | 'davinci'
  | 'warhol'
  | 'mondrian'
  | 'matisse'
  | 'basquiat';

export interface PainterArtOptions {
  seed?: number;
  art?: boolean;
  radius?: number;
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

function basisFrom(dir: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

export function appendPainterArt(
  baseMesh: MeshData,
  mol: Molecule,
  kind: PainterArtKind,
  options: PainterArtOptions = {},
): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const artBoost = options.art ? 1.32 : 1.0;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const radius = options.radius ?? 8;

  // For Mondrian, replace curvy base ribbons completely with pure 90-degree orthogonal De Stijl geometry!
  const emptyMesh: MeshData = {
    positions: new Float32Array(0), normals: new Float32Array(0), surf: new Float32Array(0),
    info: new Float32Array(0), tangents: new Float32Array(0), phys: new Float32Array(0),
    elem: new Float32Array(0), run: new Float32Array(0), centers: new Float32Array(0),
    indices: new Uint32Array(0), vertexCount: 0,
  };
  const startMesh =
    kind === 'mondrian'
      ? emptyMesh
      : kind === 'dali'
        ? meltMesh(baseMesh, { amount: options.art ? 0.65 : 0.36, gravity: mul(viewY, -1), seed, scale: radius })
        : baseMesh;

  const P = Array.from(startMesh.positions);
  const N = Array.from(startMesh.normals);
  const SU = Array.from(startMesh.surf);
  const IN = Array.from(startMesh.info);
  const TG = Array.from(startMesh.tangents);
  const PH = Array.from(startMesh.phys);
  const EL = Array.from(startMesh.elem);
  const RN = Array.from(startMesh.run);
  const CT = Array.from(startMesh.centers);
  const IDX = Array.from(startMesh.indices);

  const heavy = mol.atoms.filter((a) => a.isHeavy);
  const atoms = heavy.length >= 2 ? heavy : [...mol.atoms];
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  // Compute molecule centroid & bounding extent in principal frame
  let molCtr: V = [0, 0, 0];
  for (const a of atoms) molCtr = add(molCtr, posOf(a.index));
  if (atoms.length) molCtr = mul(molCtr, 1 / atoms.length);

  let pieceCursor = 900;

  /** Push a vertex tagged with `ss >= 3` so the painter shader recognizes appended 3D artwork cleanly! */
  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, px = 0, py = 0, faceY = 1, facetId = 0,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    // Keep SU.x large and unique per appended sculpture piece where outlines help, or grouped where painterly
    SU.push(pieceId * 10, uVal, vVal, ss);
    IN.push(0, pieceId, faceY, facetId);
    PH.push(px, py, uVal, vVal);
    EL.push(0.5, 0.5, 0.5, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Add a smooth curved 3D tube (for Dalí drips/crutches, Hokusai wave claws, Klimt spirals, Kandinsky vectors). */
  const addTube = (
    pts: V[], r0: number, r1: number, segs: number, ss: number, pieceId: number,
    capTips = true, swellEnd = false,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const tan = norm(i === 0 ? sub(pts[1], pts[0]) : i === M - 1 ? sub(pts[M - 1], pts[M - 2]) : sub(pts[i + 1], pts[i - 1]));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) { uAx = norm(proj); vAx = norm(cross(tan, uAx)); }
      else [uAx, vAx] = basisFrom(tan);
      let r = r0 * (1 - f) + r1 * f;
      if (swellEnd && f > 0.78) {
        // Plump liquid teardrop bead at the tip of a Dalí drip!
        r *= 1 + 1.85 * Math.sin(((f - 0.78) / 0.22) * Math.PI);
      }
      if (capTips && i === M - 1) r = 0.01;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[i], mul(rad, r));
        pushV(pos, i === M - 1 && capTips ? tan : rad, tan, ss, f, j / segs, pieceId, f * 6, (j / segs - 0.5) * 2);
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < M - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + i * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /** Add a double-sided flat or slightly arched 3D brush dab / impasto paint slab / collage card! */
  const addPaintDab = (
    ctr: V, dir: V, nrmHint: V, length: number, width: number, thick: number,
    ss: number, tone: number, pieceId: number, arch = 0.14,
  ) => {
    const fwd = norm(dir);
    let side = cross(fwd, nrmHint);
    if (len(side) < 0.08) side = cross(fwd, [0, 1, 0]);
    if (len(side) < 0.08) side = cross(fwd, [1, 0, 0]);
    side = norm(side);
    const up = norm(cross(side, fwd));

    // Tapered 5-station lens-shaped impasto dab (raised center ridge catches wet oil-paint glint!)
    const st: [number, number][] = [[-0.5, 0.08], [-0.26, 0.86], [0.0, 1.0], [0.26, 0.86], [0.5, 0.08]];
    for (const faceS of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i < st.length; i++) {
        const [sf, wf] = st[i];
        const curve = (1 - 4 * sf * sf) * arch * length;
        const sp = add(add(ctr, mul(fwd, sf * length)), mul(up, curve));
        const hw = wf * width * 0.5;
        const pL = add(sp, mul(side, -hw));
        const pM = add(sp, mul(up, faceS * thick * wf)); // raised physical impasto paint ridge!
        const pR = add(sp, mul(side, hw));
        const nL = mul(norm(add(up, mul(side, -0.45))), faceS);
        const nM = mul(up, faceS);
        const nR = mul(norm(add(up, mul(side, 0.45))), faceS);
        const u = sf + 0.5;
        pushV(pL, nL, fwd, ss, u, tone, pieceId, u * 4, -1, faceS);
        pushV(pM, nM, fwd, ss, u, tone, pieceId, u * 4, 0, faceS);
        pushV(pR, nR, fwd, ss, u, tone, pieceId, u * 4, 1, faceS);
      }
      for (let i = 0; i < st.length - 1; i++) {
        const r0 = base + i * 3, r1 = base + (i + 1) * 3;
        if (faceS > 0) {
          IDX.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1, r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        } else {
          IDX.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1, r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
        }
      }
    }
  };

  /** Add a beveled 3D rectangular tile / cubist shard / hanko stamp box! */
  const addPlate = (
    ctr: V, uDir: V, vDir: V, w: number, h: number, thick: number,
    ss: number, tone: number, pieceId: number,
  ) => {
    const u = norm(uDir);
    const n = norm(cross(u, vDir));
    const v = norm(cross(n, u));
    const hw = w * 0.5, hh = h * 0.5, ht = thick * 0.5;
    const c = (sx: number, sy: number, sz: number): V =>
      add(add(add(ctr, mul(u, sx * hw)), mul(v, sy * hh)), mul(n, sz * ht));
    const quad = (p0: V, p1: V, p2: V, p3: V, fn: V, fY: number) => {
      const b = P.length / 3;
      const i0 = pushV(p0, fn, u, ss, 0, tone, pieceId, 0, 0, fY, pieceId);
      const i1 = pushV(p1, fn, u, ss, 1, tone, pieceId, 1, 0, fY, pieceId);
      const i2 = pushV(p2, fn, u, ss, 1, tone, pieceId, 1, 1, fY, pieceId);
      const i3 = pushV(p3, fn, u, ss, 0, tone, pieceId, 0, 1, fY, pieceId);
      IDX.push(i0, i1, i2, i0, i2, i3);
      return b;
    };
    const f0 = c(-1, -1, 1), f1 = c(1, -1, 1), f2 = c(1, 1, 1), f3 = c(-1, 1, 1);
    const b0 = c(-1, -1, -1), b1 = c(1, -1, -1), b2 = c(1, 1, -1), b3 = c(-1, 1, -1);
    quad(f0, f1, f2, f3, n, 1);
    quad(b1, b0, b3, b2, mul(n, -1), -1);
    quad(b0, b1, f1, f0, mul(v, -1), 0);
    quad(f3, f2, b2, b3, v, 0);
    quad(b0, f0, f3, b3, mul(u, -1), 0);
    quad(f1, b1, b2, f2, u, 0);
  };

  /** Add a 3D sphere (for spray droplets, Bauhaus orbs, star cores). */
  const addSphere = (ctr: V, r: number, ss: number, tone: number, pieceId: number, LA = 7, LO = 10) => {
    const base = P.length / 3;
    for (let i = 0; i <= LA; i++) {
      const v = i / LA, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const u = j / LO, th = u * Math.PI * 2;
        const nrm: V = [sp * Math.cos(th), cp, sp * Math.sin(th)];
        pushV(add(ctr, mul(nrm, r)), nrm, [-Math.sin(th), 0, Math.cos(th)], ss, u, tone, pieceId, u * 4, v * 4);
      }
    }
    const stride = LO + 1;
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  // =========================================================================
  // 1. SALVADOR DALÍ — PERSISTENCE OF MEMORY & THE ELEPHANTS!
  //    Dramatically saddle-folded melting pocket watches (Catalan twilight dials,
  //    molten 24k bezels, curled hands), iconic burnished copper ant-swarmed watch
  //    crawling with 3D black Dalí ants, weathered olive-tree dead branch, tall
  //    articulated surrealist stilt-crutches, molten gold drips & turquoise butterfly!
  // =========================================================================
  if (kind === 'dali') {
    const down = mul(viewY, -1);
    const nWatches = Math.min(3, Math.max(2, Math.round(mol.rings.length * 0.45 + 1)));

    const watchAnchors: V[] = [];
    const sortedRings = [...mol.rings]
      .map((r) => {
        let c: V = [0, 0, 0];
        for (const ai of r.atoms) c = add(c, posOf(ai));
        c = mul(c, 1 / r.atoms.length);
        return { c, y: dot(c, viewY) };
      })
      .sort((a, b) => b.y - a.y);

    for (const sr of sortedRings) {
      if (watchAnchors.length >= nWatches) break;
      if (watchAnchors.some((q) => len(sub(q, sr.c)) < 3.2)) continue;
      watchAnchors.push(sr.c);
    }
    if (watchAnchors.length < 2 && atoms.length > 1) {
      const topA = [...atoms].sort((a, b) => dot(posOf(b.index), viewY) - dot(posOf(a.index), viewY))[0];
      const botA = [...atoms].sort((a, b) => dot(posOf(a.index), viewY) - dot(posOf(b.index), viewY))[0];
      if (watchAnchors.length === 0) watchAnchors.push(posOf(topA.index));
      if (watchAnchors.length < 2 && botA) watchAnchors.push(posOf(botA.index));
    }

    // Helper: tiny glossy 3-segment black Dalí ant (`ss = 6`)
    const addDaliAnt = (pos: V, fwdDir: V, surfN: V, antS: number, pid: number) => {
      const f = norm(fwdDir);
      const n = norm(surfN);
      const s = norm(cross(n, f));
      const p = add(pos, mul(n, antS * 0.35));
      addSphere(add(p, mul(f, -antS * 0.95)), antS * 0.44, 6, 0.2, pid, 5, 7); // abdomen
      addSphere(p, antS * 0.30, 6, 0.2, pid, 5, 7);                            // thorax
      addSphere(add(p, mul(f, antS * 0.72)), antS * 0.28, 6, 0.2, pid, 5, 7);  // head
      for (const sgn of [-1, 1]) {
        const legEnd = add(add(p, mul(s, sgn * antS * 0.85)), mul(n, -antS * 0.22));
        addTube([p, legEnd], antS * 0.09, antS * 0.05, 4, 6, pid, true, false);
      }
    };

    // 1a) Weathered Catalan gnarled olive-tree dead branch curving out from upper shoulder (`ss = 7`)!
    const topAnchor = watchAnchors[0] ?? molCtr;
    const bPts: V[] = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      bPts.push(add(topAnchor, add(add(mul(viewX, (-1.8 + f * 4.4) * artBoost), mul(viewY, (0.6 + Math.sin(f * Math.PI * 0.85) * 0.85 - f * 0.25) * artBoost)), mul(viewZ, (0.35 + f * 0.25) * artBoost))));
    }
    addTube(bPts, 0.26 * artBoost, 0.09 * artBoost, 9, 7, pieceCursor++, true, false);
    const twigMid = bPts[6];
    addTube([twigMid, add(twigMid, add(mul(viewX, 0.95 * artBoost), mul(viewY, 1.05 * artBoost)))], 0.12 * artBoost, 0.04 * artBoost, 6, 7, pieceCursor++, true, false);

    // 1b) Dramatically saddle-folded melting pocket watches (`ss = 4` bezel, `ss = 5` dial, `ss = 6` hands)!
    watchAnchors.slice(0, 2).forEach((origin0, wi) => {
      const pid = pieceCursor++;
      const origin = wi === 0 ? bPts[7] : origin0;
      const R = (1.68 + 0.32 * hash(wi * 19 + seed)) * artBoost;
      const tilt = (wi % 2 === 0 ? 1 : -1) * 0.26;
      const wX = norm(add(viewX, mul(viewZ, tilt)));
      const wZ = norm(sub(viewZ, mul(wX, dot(viewZ, wX))));
      const wY = norm(cross(wZ, wX));

      // Dramatic Persistence of Memory cheese-drape: bends deeply downward with supple ripple fold!
      const drapePt = (lx: number, ly: number, lz: number): V => {
        const below = Math.max(0, -ly);
        const droop = -Math.pow(below, 1.48) * 0.96 * R;
        const meltSag = -0.44 * R * Math.exp(-lx * lx * 1.35) * below;
        const foldZ = ly < 0 ? 0.56 * R * Math.pow(below, 1.18) : -0.26 * R * ly * ly;
        const px = lx * R * (1 + 0.22 * below * Math.sin(lx * 3.0 + wi * 1.4));
        const py = ly * R + droop * 0.55 + meltSag;
        const pz = foldZ + lz + 0.90 * R;
        return add(origin, add(add(mul(wX, px), mul(wY, py)), mul(wZ, pz)));
      };

      const NR = 10, NA = 40;
      for (const sideS of [1, -1]) {
        const base = P.length / 3;
        for (let ir = 0; ir <= NR; ir++) {
          const rf = ir / NR;
          for (let ia = 0; ia <= NA; ia++) {
            const ang = (ia / NA) * Math.PI * 2;
            const lx = Math.cos(ang) * rf, ly = Math.sin(ang) * rf;
            const p = drapePt(lx, ly, sideS * 0.08);
            const px = drapePt(lx + 0.02, ly, sideS * 0.08);
            const py = drapePt(lx, ly + 0.02, sideS * 0.08);
            const nrm = mul(norm(cross(sub(px, p), sub(py, p))), sideS);
            const ssCode = sideS < 0 || rf > 0.84 ? 4 : 5;
            pushV(p, nrm, wX, ssCode, rf, ang / (Math.PI * 2), pid, lx, ly, sideS);
          }
        }
        const stride = NA + 1;
        for (let ir = 0; ir < NR; ir++) {
          for (let ia = 0; ia < NA; ia++) {
            const a0 = base + ir * stride + ia;
            if (sideS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
            else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
      }
      const rimPts: V[] = [];
      for (let ia = 0; ia <= NA; ia++) {
        const ang = (ia / NA) * Math.PI * 2;
        rimPts.push(drapePt(Math.cos(ang) * 0.98, Math.sin(ang) * 0.98, 0));
      }
      addTube(rimPts, 0.14, 0.14, 10, 4, pid, false, false);
      const crownBase = drapePt(0, 1.0, 0);
      const crownTop = add(crownBase, mul(wY, 0.36 * R));
      addTube([crownBase, crownTop], 0.11, 0.14, 10, 4, pid, false, false);
      const bailPts: V[] = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        bailPts.push(add(add(crownTop, mul(wY, 0.16 * R)), add(mul(wX, Math.cos(a) * 0.24 * R), mul(wY, Math.sin(a) * 0.24 * R))));
      }
      addTube(bailPts, 0.058, 0.058, 8, 4, pid, false, false);
      const buildHand = (angleRad: number, lengthF: number, thick: number) => {
        const pts: V[] = [];
        for (let k = 0; k <= 8; k++) {
          const f = (k / 8) * lengthF;
          pts.push(drapePt(Math.cos(angleRad) * f, Math.sin(angleRad) * f, 0.22));
        }
        addTube(pts, thick, thick * 0.40, 8, 6, pid, true, false);
      };
      buildHand(-Math.PI * 0.34 + wi * 0.65, 0.74, 0.095);
      buildHand(Math.PI * 0.22 - wi * 0.55, 0.52, 0.115);
      addSphere(drapePt(0, 0, 0.24), 0.13, 4, 0.5, pid, 8, 12);
    });

    // 1c) ICONIC BURNISHED ORANGE-COPPER CLOSED POCKET WATCH SWARMING WITH GLOSSY BLACK DALÍ ANTS (`ss = 8` + `ss = 6`)!
    const antOrigin = watchAnchors[2] ?? add(molCtr, add(mul(viewX, -radius * 0.45), mul(viewY, -radius * 0.35)));
    const antCtr = add(antOrigin, mul(viewZ, 0.75 * artBoost));
    const antR = 1.32 * artBoost;
    const antPid = pieceCursor++;
    // Domed burnished copper pocket-watch back case (`ss = 8`)
    const baseAnt = P.length / 3;
    const LA = 12, LO = 24;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA, phi = f * Math.PI;
      for (let j = 0; j <= LO; j++) {
        const u = j / LO, th = u * Math.PI * 2;
        const nrm: V = [Math.sin(phi) * Math.cos(th), Math.sin(phi) * Math.sin(th), Math.cos(phi)];
        const pos = add(antCtr, add(add(mul(viewX, nrm[0] * antR), mul(viewY, nrm[1] * antR)), mul(viewZ, nrm[2] * antR * 0.38)));
        const wn = norm(add(add(mul(viewX, nrm[0]), mul(viewY, nrm[1])), mul(viewZ, nrm[2] * 2.1)));
        pushV(pos, wn, viewX, 8, u, f, antPid, u, f);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = baseAnt + i * (LO + 1) + j;
      IDX.push(a0, a0 + 1, a0 + LO + 1, a0 + 1, a0 + LO + 2, a0 + LO + 1);
    }
    // 11 glossy black Dalí ants swarming across the glowing copper watch dome!
    for (let k = 0; k < 11; k++) {
      const a = hash(k * 37 + seed) * Math.PI * 2;
      const rr = (0.15 + 0.65 * Math.sqrt(hash(k * 53 + seed))) * antR;
      const zH = Math.sqrt(Math.max(0.05, 1 - (rr / antR) * (rr / antR))) * antR * 0.38;
      const aPos = add(antCtr, add(add(mul(viewX, Math.cos(a) * rr), mul(viewY, Math.sin(a) * rr)), mul(viewZ, zH)));
      const aDir = add(mul(viewX, Math.cos(a + 1.1)), mul(viewY, Math.sin(a + 1.1)));
      addDaliAnt(aPos, aDir, viewZ, 0.145 * artBoost, antPid);
    }

    // 1d) Iridescent Turquoise-and-Gold Dalí Surrealist Butterfly perched near the olive branch (`ss = 9`)!
    const bfyCtr = add(bPts[9], add(mul(viewY, 0.55 * artBoost), mul(viewZ, 0.45 * artBoost)));
    const bfyPid = pieceCursor++;
    for (const sgn of [-1, 1]) {
      for (const upper of [true, false]) {
        const wLen = (upper ? 1.18 : 0.84) * artBoost;
        const wWid = (upper ? 0.72 : 0.56) * artBoost;
        const dir = norm(add(add(mul(viewX, sgn * 0.76), mul(viewY, upper ? 0.54 : -0.46)), mul(viewZ, 0.36)));
        addPaintDab(add(bfyCtr, mul(dir, wLen * 0.48)), dir, viewZ, wLen, wWid, 0.03, 9, upper ? 0.55 : 0.42, bfyPid, 0.12);
      }
    }
    addTube([add(bfyCtr, mul(viewY, -0.42 * artBoost)), add(bfyCtr, mul(viewY, 0.42 * artBoost))], 0.075, 0.055, 6, 6, bfyPid, true, false);

    // 1e) Long gravity-dripping molten gold stalactites oozing downward with gleaming teardrop beads (`ss = 3`)!
    const nDrips = Math.min(20, Math.max(9, Math.round(atoms.length * 0.30)));
    const dripAnchors = [...atoms]
      .map((a) => ({ p: posOf(a.index), score: -dot(posOf(a.index), viewY) + hash(a.index * 17 + seed) * 2.4 }))
      .sort((a, b) => b.score - a.score);
    const usedDrips: V[] = [];
    for (const da of dripAnchors) {
      if (usedDrips.length >= nDrips) break;
      if (usedDrips.some((q) => len(sub(q, da.p)) < 1.1)) continue;
      usedDrips.push(da.p);
      const dLen = (1.8 + 3.0 * hash(usedDrips.length * 31 + seed)) * artBoost;
      const pts: V[] = [];
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const sway = Math.sin(f * Math.PI * 1.5 + usedDrips.length) * 0.12;
        pts.push(add(add(da.p, mul(down, f * dLen)), mul(viewX, sway)));
      }
      addTube(pts, 0.25, 0.055, 10, 3, pieceCursor++, true, true);
      if (usedDrips.length % 3 === 0) {
        // Floating liquid-gold detached drop suspended mid-air below the stalactite!
        addSphere(add(pts[8], mul(down, 0.55 * artBoost)), 0.16 * artBoost, 4, 0.5, pieceCursor++, 8, 12);
      }
    }

    // 1f) Tall articulated surrealist Dalí stilt-crutches ("The Elephants" + "Persistence of Memory", `ss = 7`)!
    const nCrutches = Math.min(4, Math.max(3, Math.round(atoms.length / 18)));
    const crutchAnchors = [...atoms]
      .map((a) => ({ p: posOf(a.index), xAbs: Math.abs(dot(sub(posOf(a.index), molCtr), viewX)) }))
      .sort((a, b) => b.xAbs - a.xAbs);
    const usedCrutches: V[] = [];
    for (const ca of crutchAnchors) {
      if (usedCrutches.length >= nCrutches) break;
      if (usedCrutches.some((q) => len(sub(q, ca.p)) < 3.0)) continue;
      usedCrutches.push(ca.p);
      const pid = pieceCursor++;
      const top = sub(ca.p, mul(viewY, 0.35));
      const cLen = (4.2 + 1.6 * hash(usedCrutches.length * 41 + seed)) * artBoost;
      const lean = norm(add(down, mul(viewX, (usedCrutches.length % 2 === 0 ? 1 : -1) * 0.15)));
      const knee = add(top, add(mul(lean, cLen * 0.46), mul(viewX, (usedCrutches.length % 2 === 0 ? -0.18 : 0.18))));
      const foot = add(top, mul(lean, cLen));
      const forkBase = add(top, mul(lean, 0.58));
      addTube([forkBase, knee, foot], 0.095, 0.052, 8, 7, pid, true, false);
      addSphere(knee, 0.135 * artBoost, 7, 0.5, pid, 7, 10); // surrealist spindly insect-knee joint!
      const prongL = add(add(top, mul(viewX, -0.48)), mul(viewY, 0.24));
      const prongR = add(add(top, mul(viewX, 0.48)), mul(viewY, 0.24));
      addTube([prongL, forkBase, prongR], 0.088, 0.088, 8, 7, pid, false, false);
    }
  }

  // =========================================================================
  // 2. VINCENT VAN GOGH — 3D SCULPTED IMPASTO SWIRLS & STARRY NIGHT HALOS!
  // =========================================================================
  else if (kind === 'vangogh') {
    // 2a) 3-5 glowing 3D concentric swirling Starry Night stars & crescent halos orbiting the molecule!
    const nStars = Math.min(6, Math.max(3, Math.round(atoms.length / 10)));
    const starCtrs: V[] = [];
    for (let k = 0; k < nStars * 5 && starCtrs.length < nStars; k++) {
      const a = atoms[Math.floor(hash(k * 29 + seed * 73) * atoms.length)];
      const p0 = posOf(a.index);
      const outDir = norm(add(sub(p0, molCtr), [(hash(k * 17) - 0.5) * 2, 0.8 + hash(k * 23), 0]));
      const ctr = add(p0, mul(outDir, (1.4 + 1.6 * hash(k * 43 + seed)) * artBoost));
      if (starCtrs.some((q) => len(sub(q, ctr)) < 3.2)) continue;
      starCtrs.push(ctr);

      const pid = pieceCursor++;
      const sRad = (1.1 + 0.55 * hash(k * 53 + seed)) * artBoost;
      // Glowing warm orange-yellow sun/star core
      addSphere(ctr, sRad * 0.26, 5, 0.05, pid, 7, 10);
      // 3 organic hand-painted spiraling rings of thick Van Gogh yellow & moonlit-cyan impasto dabs!
      for (let ring = 1; ring <= 3; ring++) {
        const nDabs = 8 + ring * 5;
        for (let d = 0; d < nDabs; d++) {
          const ang = (d / nDabs) * Math.PI * 2 + ring * 0.7 + k + (hash(k * 31 + d * 7 + ring) - 0.5) * 0.32;
          // Staggered organic spiral radius (hand-painted painterly rhythm, never mechanical wire rings!)
          const rr = sRad * (0.36 + ring * 0.36 + (hash(k * 19 + d * 11 + ring) - 0.5) * 0.24);
          const pos = add(
            add(ctr, mul(viewX, Math.cos(ang) * rr)),
            add(mul(viewY, Math.sin(ang) * rr), mul(viewZ, (hash(k * 13 + d + ring) - 0.5) * 0.45)),
          );
          const spiralTilt = ang + Math.PI * 0.5 + (hash(d * 17 + ring) - 0.5) * 0.28;
          const tang = norm(add(mul(viewX, Math.cos(spiralTilt)), mul(viewY, Math.sin(spiralTilt))));
          const ssCode = ring === 3 && hash(k * 23 + d) > 0.45 ? 4 : 5;
          const dLen = 0.44 + 0.32 * hash(k * 41 + d * 3 + ring);
          const dWid = 0.16 + 0.09 * hash(k * 53 + d + ring);
          addPaintDab(pos, tang, viewZ, dLen, dWid, 0.09, ssCode, ring / 3.2 + hash(d * 7) * 0.25, pid, 0.16);
        }
      }
    }

    // 2b) 420+ physical 3D curved thick-oil impasto brushstroke slabs sweeping in turbulent Starry Night wind streams!
    const nDabs = Math.min(540, Math.max(220, Math.round(atoms.length * 9 * artBoost)));
    for (let i = 0; i < nDabs; i++) {
      const a = atoms[Math.floor(hash(i * 37 + seed * 97) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.45 + Math.pow(hash(i * 67 + seed), 0.72) * 2.35) * artBoost;
      const p = add(
        add(p0, mul(viewX, Math.cos(ang) * dist)),
        add(mul(viewY, Math.sin(ang) * dist), mul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.4)),
      );
      // Turbulent Starry Night curl wind field (swirls gracefully around the molecule & nearby stars!)
      const rel = sub(p, molCtr);
      const rx = dot(rel, viewX), ry = dot(rel, viewY);
      let flowAng = Math.sin(rx * 0.35 + seed) * 0.85 + Math.cos(ry * 0.35) * 0.65;
      // Pull local brushstroke direction into swirling vortex around nearest star!
      for (const sc of starCtrs) {
        const dS = sub(p, sc);
        const distS = len(dS);
        if (distS < 3.4 && distS > 0.2) {
          const tangAng = Math.atan2(dot(dS, viewY), dot(dS, viewX)) + Math.PI * 0.5;
          const w = 1 - distS / 3.4;
          flowAng = flowAng * (1 - w) + tangAng * w;
        }
      }
      const dir = norm(add(mul(viewX, Math.cos(flowAng)), mul(viewY, Math.sin(flowAng))));
      const roll = hash(i * 89 + seed);
      // 3 = Prussian/cobalt night blue, 4 = turquoise/sky swirl, 5 = golden wheat/star fleck
      const ssCode = roll < 0.52 ? 3 : roll < 0.84 ? 4 : 5;
      const dLen = 0.62 + 0.68 * hash(i * 101 + seed);
      const dWid = 0.15 + 0.12 * hash(i * 109 + seed);
      addPaintDab(p, dir, viewZ, dLen, dWid, 0.09, ssCode, hash(i * 113 + seed), pieceCursor++, 0.18);
    }
  }

  // =========================================================================
  // 3. KATSUSHIKA HOKUSAI — 3D GREAT WAVE CRESTS, FOAM CLAWS & EDO SEAL!
  // =========================================================================
  else if (kind === 'hokusai') {
    // Pick 4-7 crest anchors along the upper & outer sweeping edges of the molecule
    const nWaves = Math.min(7, Math.max(4, Math.round(atoms.length * 0.14)));
    const waveAnchors: V[] = [];
    const cands = [...atoms]
      .map((a) => ({ p: posOf(a.index), sc: dot(sub(posOf(a.index), molCtr), viewY) + len(sub(posOf(a.index), molCtr)) * 0.45 }))
      .sort((a, b) => b.sc - a.sc);
    for (const c of cands) {
      if (waveAnchors.length >= nWaves) break;
      if (waveAnchors.some((q) => len(sub(q, c.p)) < 2.6)) continue;
      waveAnchors.push(c.p);
    }

    waveAnchors.forEach((origin, wi) => {
      const pid = pieceCursor++;
      const curlSign = wi % 2 === 0 ? 1 : -1;
      const scale = (1.75 + 0.85 * hash(wi * 29 + seed)) * artBoost;
      const wX = mul(viewX, curlSign);
      const wY = viewY;
      // 3a) Broad swooping 3D Hokusai Great Wave body facing the viewer (`ss = 3` Prussian woodblock)!
      //     Inner concave arch + thick sweeping outer crest curve so the full wave silhouette pops dramatically!
      const NU = 14, NV = 6;
      for (const faceS of [1, -1]) {
        const base = P.length / 3;
        for (let iu = 0; iu <= NU; iu++) {
          const fu = iu / NU; // 0 = base attached to molecule -> 1 = hooking breaking crest tip!
          const hookAng = fu * Math.PI * 1.15;
          const outerR = scale * (1.28 - 0.34 * fu);
          const innerR = scale * (0.58 + 0.22 * fu);
          for (let iv = 0; iv <= NV; iv++) {
            const fv = iv / NV; // 0 = inner concave trough curve, 1 = broad outer wave back!
            const rCur = innerR * (1 - fv) + outerR * fv;
            const px = Math.sin(hookAng) * rCur * 1.05;
            const py = (1 - Math.cos(hookAng)) * rCur * 0.78 - 0.15 * scale;
            // Subtle 3D sculptural billow toward camera
            const pz = Math.sin(fv * Math.PI) * 0.38 * scale * (0.4 + 0.6 * fu) + faceS * 0.06;
            const pos = add(origin, add(add(mul(wX, px), mul(wY, py)), mul(viewZ, pz)));
            const nrm = mul(norm(add(mul(viewZ, 0.85), mul(wY, 0.25 * (fv - 0.5)))), faceS);
            pushV(pos, nrm, wX, 3, fu, fv, pid, fu * 8, fv * 4, faceS);
          }
        }
        const stride = NV + 1;
        for (let iu = 0; iu < NU; iu++) {
          for (let iv = 0; iv < NV; iv++) {
            const a0 = base + iu * stride + iv;
            if (faceS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
            else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
      }

      // 3b) Iconic Hokusai jagged white sea-foam CLAW FINGERS bursting off the breaking wave lip (`ss = 4`)!
      const nClaws = 6 + Math.floor(hash(wi * 41 + seed) * 4);
      for (let cl = 0; cl < nClaws; cl++) {
        const fu = 0.74 + (cl / Math.max(1, nClaws - 1)) * 0.26;
        const hookAng = fu * Math.PI * 1.15;
        const rLip = scale * (0.95 - 0.12 * fu);
        const crestOrigin = add(
          origin,
          add(add(mul(wX, Math.sin(hookAng) * rLip * 1.05), mul(wY, (1 - Math.cos(hookAng)) * rLip * 0.78 - 0.15 * scale)), mul(viewZ, 0.22 * scale)),
        );
        const clawDir = norm(add(add(mul(wX, -0.75 + 0.35 * (cl / nClaws)), mul(wY, 0.35 + 0.45 * hash(cl * 13 + wi))), mul(viewZ, (hash(cl * 19 + wi) - 0.5) * 0.3)));
        const clawLen = (0.68 + 0.65 * hash(wi * 59 + cl * 7 + seed)) * artBoost;
        const clawPts: V[] = [];
        for (let k = 0; k <= 5; k++) {
          const f = k / 5;
          clawPts.push(add(add(crestOrigin, mul(clawDir, f * clawLen)), mul(wY, -0.48 * f * f * clawLen)));
        }
        addTube(clawPts, 0.15, 0.015, 6, 4, pid, true, false);
        for (let dr = 0; dr < 3; dr++) {
          const dPos = add(
            clawPts[5],
            add(mul(clawDir, 0.32 + dr * 0.36), mul(wY, (hash(wi * 71 + cl * 11 + dr) - 0.3) * 0.85)),
          );
          addSphere(dPos, 0.06 + 0.07 * hash(wi * 83 + cl + dr), 4, 0.5, pid, 5, 7);
        }
      }
    });

    // 3c) Crisp Vermilion Edo Woodblock Cartouche Seal floating gracefully in the upper-left corner (`ss = 5`)!
    const sealPos = add(molCtr, add(mul(viewX, -radius * 0.92), mul(viewY, radius * 0.72)));
    addPlate(sealPos, viewX, viewY, 0.62, 1.38, 0.10, 5, 0.5, pieceCursor++);
  }

  // =========================================================================
  // 4. GUSTAV KLIMT — 3D FLOATING GOLD-LEAF MOSAIC TILES & SPIRAL FILIGREE!
  // =========================================================================
  else if (kind === 'klimt') {
    // 4a) 130+ Floating 3D beveled hammered gold-leaf & Byzantine jewel mosaic tiles radiating outward!
    const nTiles = Math.min(165, Math.max(70, Math.round(atoms.length * 2.8 * artBoost)));
    for (let i = 0; i < nTiles; i++) {
      const a = atoms[Math.floor(hash(i * 31 + seed * 71) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(i * 47 + seed) * Math.PI * 2;
      const dist = (0.75 + Math.pow(hash(i * 61 + seed), 0.75) * 2.6) * artBoost;
      const ctr = add(
        add(p0, mul(viewX, Math.cos(ang) * dist)),
        add(mul(viewY, Math.sin(ang) * dist), mul(viewZ, (hash(i * 73 + seed) - 0.5) * 1.1)),
      );
      const isTall = hash(i * 83 + seed) > 0.45;
      const w = (isTall ? 0.24 : 0.46) * (0.7 + 0.7 * hash(i * 97 + seed));
      const h = (isTall ? 0.56 : 0.28) * (0.7 + 0.7 * hash(i * 103 + seed));
      const roll = hash(i * 113 + seed);
      // 3 = hammered gold leaf tile, 4 = Byzantine jewel enamel (obsidian/crimson/cobalt/ivory)
      const ssCode = roll < 0.62 ? 3 : 4;
      addPlate(ctr, viewX, viewY, w, h, 0.08, ssCode, hash(i * 127 + seed), pieceCursor++);
    }

    // 4b) 12-18 Extruded 3D Golden Art Nouveau Spiral Filigree Scrolls curling off bends (`ss = 5`)!
    const nSpirals = Math.min(18, Math.max(8, Math.round(atoms.length * 0.26)));
    for (let s = 0; s < nSpirals; s++) {
      const a = atoms[Math.floor(hash(s * 59 + seed * 107) * atoms.length)];
      const orig = posOf(a.index);
      const ang0 = hash(s * 71 + seed) * Math.PI * 2;
      const spPts: V[] = [];
      const maxR = (0.78 + 0.48 * hash(s * 89 + seed)) * artBoost;
      for (let k = 0; k <= 36; k++) {
        const f = k / 36;
        const th = ang0 + f * Math.PI * 4.2;
        const rr = maxR * (0.12 + 0.88 * (1 - f));
        spPts.push(
          add(
            add(orig, mul(viewX, Math.cos(ang0) * maxR * 0.9 + Math.cos(th) * rr)),
            add(mul(viewY, Math.sin(ang0) * maxR * 0.9 + Math.sin(th) * rr), mul(viewZ, 0.35 * (s % 2 === 0 ? 1 : -1))),
          ),
        );
      }
      addTube(spPts, 0.095, 0.032, 6, 5, pieceCursor++, true, false);
    }

    // 4c) Iconic Byzantine Jewel Eye Medallions perched on aromatic rings (`ss = 6`)!
    for (const ring of mol.rings.slice(0, 6)) {
      let c: V = [0, 0, 0];
      for (const ai of ring.atoms) c = add(c, posOf(ai));
      c = mul(c, 1 / ring.atoms.length);
      addPlate(add(c, mul(viewZ, 0.32)), viewX, viewY, 1.05, 0.62, 0.12, 6, 0.5, pieceCursor++);
    }
  }

  // =========================================================================
  // 5. CLAUDE MONET — FLOATING IMPRESSIONIST DAB CLOUD & GIVERNY WATER-LILIES!
  // =========================================================================
  else if (kind === 'monet') {
    // 5a) 550+ floating tilted 3D Impressionist paint-fleck petals dissolving the molecule into light!
    const nFlecks = Math.min(620, Math.max(260, Math.round(atoms.length * 10 * artBoost)));
    for (let i = 0; i < nFlecks; i++) {
      const a = atoms[Math.floor(hash(i * 41 + seed * 83) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.55 + Math.pow(hash(i * 67 + seed), 0.7) * 2.8) * artBoost;
      const p = add(
        add(p0, mul(viewX, Math.cos(ang) * dist)),
        add(mul(viewY, Math.sin(ang) * dist), mul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.5)),
      );
      // Soft horizontal water-reflection brush stroke tilt (like Monet's Giverny pond!)
      const tilt = (hash(i * 97 + seed) - 0.5) * 0.45;
      const dir = norm(add(mul(viewX, Math.cos(tilt)), mul(viewY, Math.sin(tilt))));
      const ssCode = 3 + (i % 3); // 3, 4, 5 = Impressionist cerulean, rose-lilac, sunlit water-gold
      addPaintDab(p, dir, viewZ, 0.52 + 0.42 * hash(i * 103), 0.16 + 0.12 * hash(i * 109), 0.03, ssCode, hash(i * 113 + seed), pieceCursor++, 0.06);
    }

    // 5b) Blooming 3D Giverny Water-Lilies (`ss = 7` blush-ivory lotus petals + `ss = 6` notched emerald lily pads)!
    const nLilies = Math.min(6, Math.max(2, mol.rings.length));
    const lilyCtrs: V[] = [];
    for (const r of mol.rings) {
      if (lilyCtrs.length >= nLilies) break;
      let c: V = [0, 0, 0];
      for (const ai of r.atoms) c = add(c, posOf(ai));
      c = mul(c, 1 / r.atoms.length);
      if (lilyCtrs.some((q) => len(sub(q, c)) < 2.4)) continue;
      lilyCtrs.push(c);
      const pid = pieceCursor++;
      const padCtr = add(c, mul(viewZ, 0.25));
      // Notched floating emerald water-lily pad (`ss = 6`)
      const nSeg = 18;
      const padR = 1.05 * artBoost;
      const notchA = hash(pid * 13 + seed) * Math.PI * 2;
      const cIdx = pushV(padCtr, viewZ, viewX, 6, 0, 0.5, pid, 0, 0);
      const rimStart = P.length / 3;
      for (let k = 0; k <= nSeg; k++) {
        const ang = notchA + 0.22 + (k / nSeg) * (Math.PI * 2 - 0.44);
        const rp = add(padCtr, add(mul(viewX, Math.cos(ang) * padR), mul(viewY, Math.sin(ang) * padR)));
        pushV(rp, viewZ, viewX, 6, 1, k / nSeg, pid, Math.cos(ang), Math.sin(ang));
      }
      for (let k = 0; k < nSeg; k++) IDX.push(cIdx, rimStart + k, rimStart + k + 1);

      // Multi-petal blooming 3D Giverny water-lily blossom sitting right on the pad (`ss = 7`)!
      for (let tier = 0; tier < 2; tier++) {
        const nPet = tier === 0 ? 7 : 9;
        for (let k = 0; k < nPet; k++) {
          const ang = (k / nPet) * Math.PI * 2 + tier * 0.35;
          const rad = add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang)));
          const pDir = norm(add(mul(rad, tier === 0 ? 0.55 : 0.88), mul(viewZ, tier === 0 ? 0.82 : 0.42)));
          const pCtr = add(add(padCtr, mul(viewZ, 0.18)), mul(pDir, (tier === 0 ? 0.28 : 0.44) * artBoost));
          addPaintDab(pCtr, pDir, viewZ, (tier === 0 ? 0.52 : 0.68) * artBoost, 0.24 * artBoost, 0.04, 7, tier === 0 ? 0.2 : 0.85, pid, 0.14);
        }
      }
      addSphere(add(padCtr, mul(viewZ, 0.24)), 0.16 * artBoost, 4, 0.9, pid, 5, 8); // golden pollen heart!
    }
  }

  // =========================================================================
  // 6. PABLO PICASSO — EXPLODED 3D CUBIST COLLAGE PLANES & GUITAR STRINGS!
  // =========================================================================
  else if (kind === 'picasso') {
    // 6a) 28-40 Exploded tilted 3D cubist canvas & newspaper collage planes jutting boldly into space!
    const nPlanes = Math.min(42, Math.max(18, Math.round(atoms.length * 0.65 * artBoost)));
    for (let i = 0; i < nPlanes; i++) {
      const a = atoms[Math.floor(hash(i * 37 + seed * 89) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.7 + hash(i * 67 + seed) * 2.2) * artBoost;
      const ctr = add(
        add(p0, mul(viewX, Math.cos(ang) * dist)),
        add(mul(viewY, Math.sin(ang) * dist), mul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.4)),
      );
      const rot = (hash(i * 97 + seed) - 0.5) * Math.PI;
      const uD = norm(add(mul(viewX, Math.cos(rot)), mul(viewY, Math.sin(rot))));
      const vD = norm(add(add(mul(viewX, -Math.sin(rot)), mul(viewY, Math.cos(rot))), mul(viewZ, (hash(i * 101) - 0.5) * 0.45)));
      const w = (0.85 + 1.15 * hash(i * 107 + seed)) * artBoost;
      const h = (0.65 + 1.25 * hash(i * 113 + seed)) * artBoost;
      const ssCode = 3 + (i % 3); // 3 = terracotta/ochre, 4 = cubist cobalt, 5 = cream newspaper print!
      addPlate(ctr, uD, vD, w, h, 0.08, ssCode, hash(i * 127 + seed), pieceCursor++);
    }

    // 6b) Bold black charcoal construction lines & 4 parallel cubist guitar strings slicing diagonally (`ss = 6`)!
    const gDir = norm(add(mul(viewX, 0.78), mul(viewY, 0.62)));
    const gSide = norm(cross(viewZ, gDir));
    for (let st = 0; st < 4; st++) {
      const off = (st - 1.5) * 0.24;
      const pA = add(add(molCtr, mul(gSide, off)), add(mul(gDir, -radius * 1.15), mul(viewZ, 0.55)));
      const pB = add(add(molCtr, mul(gSide, off)), add(mul(gDir, radius * 1.15), mul(viewZ, 0.55)));
      addTube([pA, pB], 0.042, 0.042, 6, 6, pieceCursor++, false, false);
    }
    // 5 dramatic intersecting cubist frame vectors
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI + hash(k * 23 + seed) * 0.4;
      const dir = norm(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))));
      const baseP = add(molCtr, mul(viewX, (hash(k * 31 + seed) - 0.5) * radius));
      addTube([sub(baseP, mul(dir, radius * 0.85)), add(baseP, mul(dir, radius * 0.85))], 0.06, 0.06, 6, 6, pieceCursor++, false, false);
    }
  }

  // =========================================================================
  // 7. SUMI-E — FLYING-WHITE INK WISPS, BAMBOO LEAVES & VERMILION HANKO SEAL!
  // =========================================================================
  else if (kind === 'sumie') {
    // 7a) 36-52 Sweeping 3D black-ink calligraphic bamboo leaves flicking off the molecular stems (`ss = 4`)!
    const nLeaves = Math.min(54, Math.max(22, Math.round(atoms.length * 0.85 * artBoost)));
    for (let i = 0; i < nLeaves; i++) {
      const a = atoms[Math.floor(hash(i * 43 + seed * 97) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(i * 59 + seed) * Math.PI * 2;
      const out = norm(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))));
      const orig = add(p0, mul(out, 0.45 + hash(i * 71 + seed) * 1.4));
      // Sleek sharp Japanese bamboo leaf stroke (long, narrow, graceful flick!)
      const lDir = norm(add(mul(out, 0.72), mul(viewY, -0.55 + hash(i * 83) * 0.45)));
      addPaintDab(orig, lDir, viewZ, (1.15 + 0.95 * hash(i * 97 + seed)) * artBoost, 0.16, 0.02, 4, hash(i * 107 + seed), pieceCursor++, 0.14);
    }

    // 7b) Frayed flying-white dry-brush ink wisps & fine spatter droplets (`ss = 3`)!
    for (let k = 0; k < 24; k++) {
      const a = atoms[Math.floor(hash(k * 29 + seed * 131) * atoms.length)];
      const p0 = posOf(a.index);
      const ang = hash(k * 37 + seed) * Math.PI * 2;
      const dir = norm(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))));
      const pts: V[] = [];
      const wLen = (1.6 + 1.8 * hash(k * 47 + seed)) * artBoost;
      for (let s = 0; s <= 5; s++) {
        const f = s / 5;
        pts.push(add(add(p0, mul(dir, f * wLen)), mul(viewY, Math.sin(f * Math.PI + k) * 0.35)));
      }
      addTube(pts, 0.08, 0.012, 5, 3, pieceCursor++, true, false);
      // Ink fling droplet beyond tip
      addSphere(add(pts[5], mul(dir, 0.35 + 0.4 * hash(k * 61))), 0.07 + 0.08 * hash(k * 73), 3, 0.2, pieceCursor++, 5, 7);
    }

    // 7c) Iconic Vermilion Japanese Hanko Artist Chop Seal (`ss = 5`) in lower-right corner!
    const sealPos = add(molCtr, add(mul(viewX, radius * 0.88), mul(viewY, -radius * 0.72)));
    addPlate(sealPos, viewX, viewY, 0.92, 0.92, 0.10, 5, 0.5, pieceCursor++);
  }

  // =========================================================================
  // 8. WASSILY KANDINSKY — COMPOSITION VIII & YELLOW-RED-BLUE SYMPHONY!
  //    Hero concentric solar-halo planet discs (`ss = 7`), acute Bauhaus
  //    triangles, crisp black-and-cream checkerboard ribbon (`ss = 8`),
  //    sweeping musical serpentine & sawtooth acoustic waveforms, parallel
  //    musical staff with crossbar ticks & tapered calligraphic wedge beams!
  // =========================================================================
  else if (kind === 'kandinsky') {
    const addSolarDisc = (ctr: V, rad: number, variant: number, pid: number) => {
      const segs = 36;
      for (const faceS of [1, -1]) {
        const zO = mul(viewZ, faceS * 0.04);
        const cIdx = pushV(add(ctr, zO), mul(viewZ, faceS), viewX, 7, 0.5, variant, pid, 0.5, 0.5, faceS);
        const rIds: number[] = [];
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const pt = add(ctr, add(add(mul(viewX, ca * rad), mul(viewY, sa * rad)), zO));
          rIds.push(pushV(pt, mul(viewZ, faceS), viewX, 7, k / segs, variant, pid, 0.5 + 0.5 * ca, 0.5 + 0.5 * sa, faceS));
        }
        for (let k = 0; k < segs; k++) {
          if (faceS > 0) IDX.push(cIdx, rIds[k], rIds[(k + 1) % segs]);
          else IDX.push(cIdx, rIds[(k + 1) % segs], rIds[k]);
        }
      }
    };
    const addTriangle = (p0: V, p1: V, p2: V, ss: number, tone: number, pid: number) => {
      for (const faceS of [1, -1]) {
        const zO = mul(viewZ, faceS * 0.035);
        const n = mul(viewZ, faceS);
        const i0 = pushV(add(p0, zO), n, viewX, ss, 0, tone, pid, 0, 0, faceS);
        const i1 = pushV(add(p1, zO), n, viewX, ss, 1, tone, pid, 1, 0, faceS);
        const i2 = pushV(add(p2, zO), n, viewX, ss, 0.5, tone, pid, 0.5, 1, faceS);
        if (faceS > 0) IDX.push(i0, i1, i2); else IDX.push(i0, i2, i1);
      }
    };

    // 8a) HERO Composition VIII upper-left cosmic concentric solar halo planet + 4 companion solar discs!
    const heroSun = add(molCtr, add(add(mul(viewX, -radius * 0.68), mul(viewY, radius * 0.62)), mul(viewZ, -0.35)));
    addSolarDisc(heroSun, radius * 0.28 * artBoost, 0.2, pieceCursor++);
    const satOffsets: [number, number, number, number][] = [
      [ 0.64,  0.48, 0.16, 0.8],
      [-0.58, -0.52, 0.14, 0.2],
      [ 0.52, -0.44, 0.18, 0.8],
      [ 0.08,  0.74, 0.11, 0.2],
    ];
    satOffsets.forEach(([ox, oy, rf, vari], si) => {
      const sc = add(molCtr, add(add(mul(viewX, ox * radius), mul(viewY, oy * radius)), mul(viewZ, (si % 2 === 0 ? 0.35 : -0.30))));
      const sr = radius * rf * artBoost;
      addSolarDisc(sc, sr, vari, pieceCursor++);
      if (si % 2 === 0) {
        // Orbiting razor-thin outer Bauhaus compass ring around satellite!
        const rPts: V[] = [];
        for (let k = 0; k <= 32; k++) {
          const th = (k / 32) * Math.PI * 2;
          rPts.push(add(sc, add(mul(viewX, Math.cos(th) * sr * 1.42), mul(viewY, Math.sin(th) * sr * 1.42))));
        }
        addTube(rPts, 0.048, 0.048, 8, 6, pieceCursor++, false, false);
      }
    });

    // 8b) Sharp acute Bauhaus triangles slicing dramatically through the composition (`ss = 3, 4, 5, 9`)!
    const triSpecs: [number, number, number, number, number, number][] = [
      [-0.35, -0.68, 0.22, 0.72, 3, 0.2],
      [ 0.38,  0.65, -0.42, 0.58, 5, 0.5],
      [ 0.75, -0.15, 1.10, 0.52, 4, 0.4],
      [-0.78,  0.12, -1.25, 0.48, 9, 0.15],
      [ 0.12, -0.72, 0.55, 0.44, 9, 0.55],
      [-0.18,  0.55, 2.15, 0.42, 9, 0.85],
    ];
    triSpecs.forEach(([ox, oy, rot, sc, ssC, tn], ti) => {
      const c = add(molCtr, add(add(mul(viewX, ox * radius), mul(viewY, oy * radius)), mul(viewZ, ti % 2 === 0 ? -0.40 : 0.28)));
      const fwd = add(mul(viewX, Math.cos(rot)), mul(viewY, Math.sin(rot)));
      const side = cross(viewZ, fwd);
      const L = radius * sc * artBoost;
      const p0 = add(c, mul(fwd, L * 0.75));
      const p1 = add(sub(c, mul(fwd, L * 0.45)), mul(side, L * 0.32));
      const p2 = add(sub(c, mul(fwd, L * 0.45)), mul(side, -L * 0.24));
      addTriangle(p0, p1, p2, ssC, tn, pieceCursor++);
    });

    // 8c) Iconic Bauhaus Black-and-Cream Checkerboard Grid Ribbon (`ss = 8`)!
    const chkCtr = add(molCtr, add(add(mul(viewX, radius * 0.30), mul(viewY, -radius * 0.62)), mul(viewZ, 0.22)));
    const chkU = norm(add(mul(viewX, 0.92), mul(viewY, 0.38)));
    const chkV = norm(cross(viewZ, chkU));
    addPlate(chkCtr, chkU, chkV, radius * 0.68 * artBoost, radius * 0.18 * artBoost, 0.06, 8, 0.5, pieceCursor++);

    // 8d) Sweeping Sinuous Black Musical Serpentine Curve & Sawtooth Acoustic Zig-Zag (`ss = 6`)!
    const serpPts: V[] = [];
    for (let k = 0; k <= 28; k++) {
      const f = k / 28;
      const sx = (-0.95 + f * 1.90) * radius;
      const sy = (Math.sin(f * Math.PI * 2.4 + 0.5) * 0.28 - 0.15 + f * 0.30) * radius;
      serpPts.push(add(molCtr, add(add(mul(viewX, sx), mul(viewY, sy)), mul(viewZ, 0.42))));
    }
    addTube(serpPts, 0.075, 0.025, 8, 6, pieceCursor++, true, false);
    // Crisp 6-peak black sawtooth acoustic zig-zag across upper-right!
    const zigPts: V[] = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      const zx = (0.05 + f * 0.85) * radius;
      const zy = (0.35 + (k % 2 === 0 ? 0.12 : -0.10) - f * 0.25) * radius;
      zigPts.push(add(molCtr, add(add(mul(viewX, zx), mul(viewY, zy)), mul(viewZ, 0.46))));
    }
    addTube(zigPts, 0.048, 0.048, 7, 6, pieceCursor++, false, false);

    // 8e) 4-Line Parallel Musical Staff with Crossbar Ticks & 2 Tapered Calligraphic Wedge Beams (`ss = 6`)!
    const stDir = norm(add(mul(viewX, 0.88), mul(viewY, -0.47)));
    const stPerp = norm(cross(viewZ, stDir));
    for (let ln = 0; ln < 4; ln++) {
      const off = (ln - 1.5) * 0.18 * artBoost;
      const pA = add(add(molCtr, mul(stPerp, off)), add(mul(stDir, -radius * 0.98), mul(viewZ, -0.25)));
      const pB = add(add(molCtr, mul(stPerp, off)), add(mul(stDir, radius * 0.98), mul(viewZ, -0.25)));
      addTube([pA, pB], 0.026, 0.026, 6, 6, pieceCursor++, false, false);
    }
    // 2 dramatic tapered calligraphic black drafting beams (thick -> needle-sharp!)
    const beam1A = add(molCtr, add(mul(viewX, -radius * 1.02), mul(viewY, -radius * 0.42)));
    const beam1B = add(molCtr, add(mul(viewX,  radius * 0.95), mul(viewY,  radius * 0.68)));
    addTube([add(beam1A, mul(viewZ, 0.35)), add(beam1B, mul(viewZ, 0.35))], 0.13, 0.018, 8, 6, pieceCursor++, true, false);
    const beam2A = add(molCtr, add(mul(viewX, -radius * 0.28), mul(viewY,  radius * 1.02)));
    const beam2B = add(molCtr, add(mul(viewX,  radius * 0.34), mul(viewY, -radius * 0.98)));
    addTube([add(beam2A, mul(viewZ, -0.22)), add(beam2B, mul(viewZ, -0.22))], 0.11, 0.020, 8, 6, pieceCursor++, true, false);
  }

  // =========================================================================
  // 9. GEORGIA O'KEEFFE — MAGNIFIED SILKY 3D CALLA LILY & POPPY PETALS,
  //    GOLDEN SPADIX STAMENS & GHOST RANCH DESERT SKY ARCS!
  // =========================================================================
  else if (kind === 'okeeffe') {
    const addOKeeffePetal = (
      baseP: V, outDir: V, camHint: V, pLen: number, pWid: number, cupDepth: number, tone: number, pid: number,
    ) => {
      const wL = norm(outDir);
      let uL = cross(camHint, wL);
      if (len(uL) < 0.08) uL = cross(viewY, wL);
      uL = norm(uL);
      const vL = norm(cross(wL, uL));
      const NU = 12, NV = 10;
      const stride = NV + 1;
      for (const faceS of [1, -1]) {
        const bStart = P.length / 3;
        for (let i = 0; i <= NU; i++) {
          const uf = i / NU; // 0 = deep velvet throat, 1 = ruffled silky sunlit lip
          // Voluptuous broad O'Keeffe poppy/calla petal silhouette!
          const wEnv = Math.pow(Math.sin(Math.pow(uf, 0.72) * Math.PI), 0.78) * (0.28 + 0.88 * Math.sin(uf * Math.PI * 0.82));
          const sweep = Math.sin(uf * Math.PI * 0.85) * pLen * 0.24 - uf * uf * pLen * 0.14;
          for (let j = 0; j <= NV; j++) {
            const vf = j / NV;
            const s = vf * 2 - 1; // -1..1 across petal width
            const lx = s * pWid * 0.5 * wEnv;
            // Silky cupped fold + graceful undulating ruffled rim along the outer margin
            const cup = (1 - s * s) * (-cupDepth * wEnv) + s * s * cupDepth * 0.45 * wEnv;
            const ruffle = Math.pow(uf, 1.8) * Math.sin(s * Math.PI * 2.2 + tone * 6.0) * pWid * 0.095;
            const offset = faceS * 0.018;
            const pos = add(baseP, add(add(mul(wL, uf * pLen), mul(uL, lx)), mul(vL, sweep + cup + ruffle + offset)));
            const nApprox = mul(norm(add(vL, add(mul(uL, -s * 0.45), mul(wL, -0.25 * uf)))), faceS);
            pushV(pos, nApprox, wL, 3, uf, tone, pid, uf, s, faceS);
          }
        }
        for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
          const a0 = bStart + i * stride + j;
          if (faceS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
    };

    // Pick 4-6 well-spaced ring centers / hubs for magnified O'Keeffe blossoms!
    const bloomHubs: V[] = [];
    for (const r of mol.rings) {
      const c: V = [r.center[0], r.center[1], r.center[2]];
      if (bloomHubs.some((q) => len(sub(q, c)) < 2.3)) continue;
      bloomHubs.push(c);
      if (bloomHubs.length >= 6) break;
    }
    if (bloomHubs.length < 3) {
      for (let k = 0; k < atoms.length && bloomHubs.length < 4; k += Math.max(1, Math.floor(atoms.length / 4))) {
        const p = posOf(atoms[k].index);
        if (!bloomHubs.some((q) => len(sub(q, p)) < 2.2)) bloomHubs.push(p);
      }
    }

    bloomHubs.forEach((ctr, bi) => {
      const nPetals = 6;
      const rot0 = hash(bi * 41 + seed) * Math.PI * 2;
      const bScale = (1.95 + 0.55 * hash(bi * 59 + seed)) * artBoost;
      const toneBase = hash(bi * 73 + seed);
      // 9a) Layered silky ruffled O'Keeffe petals unfurling broadly from each ring throat (`ss = 3`)!
      for (let p = 0; p < nPetals; p++) {
        const ang = rot0 + (p / nPetals) * Math.PI * 2 + (hash(bi * 17 + p * 31) - 0.5) * 0.22;
        const dir = norm(add(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))), mul(viewZ, 0.24 - (p % 2) * 0.26)));
        const pLen = bScale * (1.28 + 0.34 * (p % 2));
        const pWid = bScale * (1.16 + 0.26 * hash(bi * 29 + p));
        addOKeeffePetal(
          add(ctr, mul(viewZ, -0.18 - (p % 2) * 0.14)),
          dir,
          viewZ,
          pLen,
          pWid,
          bScale * 0.28,
          (toneBase + p * 0.13) % 1,
          pieceCursor++,
        );
      }
      // 9b) Sculpted golden Calla Lily spadix & delicate stamen filaments rising from the deep velvet throat (`ss = 4`)!
      const spadixPts: V[] = [];
      const spDir = norm(add(add(mul(viewZ, 0.72), mul(viewY, 0.55)), mul(viewX, (hash(bi * 83) - 0.5) * 0.45)));
      for (let s = 0; s <= 5; s++) {
        const f = s / 5;
        spadixPts.push(add(ctr, add(mul(spDir, f * bScale * 0.85), mul(viewY, Math.sin(f * Math.PI) * 0.14))));
      }
      addTube(spadixPts, 0.15 * artBoost, 0.075 * artBoost, 8, 4, pieceCursor++, true, false);
      for (let st = 0; st < 4; st++) {
        const sa = rot0 + (st / 4) * Math.PI * 2 + 0.4;
        const sDir = norm(add(add(mul(viewX, Math.cos(sa) * 0.65), mul(viewY, Math.sin(sa) * 0.65)), mul(viewZ, 0.65)));
        const tip = add(ctr, mul(sDir, bScale * 0.72));
        addTube([ctr, add(ctr, mul(sDir, bScale * 0.38)), tip], 0.030, 0.016, 5, 4, pieceCursor++, false, false);
        addSphere(tip, 0.068 * artBoost, 4, 0.9, pieceCursor++, 5, 8);
      }
    });
  }

  // =========================================================================
  // 10. EGON SCHIELE — BOND-FOLLOWING NERVOUS CHARCOAL SEARCHING CONTOURS,
  //     MISREGISTERED WATERCOLOUR BRUSH WASHES & FLAME-ORANGE PHYSALIS PODS!
  // =========================================================================
  else if (kind === 'schiele') {
    // 10a) Nervous overshot charcoal searching contours tracing ACTUAL molecular bonds with jagged expressive flicks (`ss = 3`)!
    const heavyBonds = mol.bonds.filter((b) => mol.atoms[b.a].isHeavy && mol.atoms[b.b].isHeavy);
    const stepB = Math.max(1, Math.floor(heavyBonds.length / 28));
    for (let bi = 0; bi < heavyBonds.length; bi += stepB) {
      const b = heavyBonds[bi];
      const pa = posOf(b.a);
      const pb = posOf(b.b);
      const dir = norm(sub(pb, pa));
      const perp = norm(cross(dir, viewZ));
      const over = (0.55 + 0.85 * hash(bi * 73 + seed)) * artBoost;
      const kink = (hash(bi * 89 + seed) - 0.5) * 0.34;
      const mid = add(mul(add(pa, pb), 0.5), mul(perp, kink));
      const pStart = sub(pa, add(mul(dir, over * 0.65), mul(perp, kink * 0.25)));
      const pEnd = add(pb, add(mul(dir, over), mul(perp, -kink * 0.20)));
      addTube([pStart, pa, mid, pb, pEnd], 0.034, 0.012, 5, 3, pieceCursor++, true, false);
      if (bi % 2 === 0) {
        const shift = add(mul(perp, 0.11), mul(viewZ, 0.05));
        addTube([add(pStart, shift), add(mid, shift), add(pEnd, shift)], 0.020, 0.008, 4, 3, pieceCursor++, true, false);
      }
    }

    // 10b) Off-register expressive Viennese watercolour & gouache brush strokes (`ss = 4`)!
    const nWash = Math.min(26, Math.max(12, Math.round(atoms.length * 0.45)));
    for (let i = 0; i < nWash; i++) {
      const a = atoms[Math.floor(hash(i * 37 + seed * 53) * atoms.length)];
      const p = posOf(a.index);
      const ang = hash(i * 67 + seed) * Math.PI * 2;
      const dir = norm(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))));
      const misreg = add(
        add(mul(viewX, (hash(i * 19 + seed) - 0.5) * 0.95), mul(viewY, (hash(i * 23 + seed) - 0.5) * 0.95)),
        mul(viewZ, -0.30 - 0.20 * hash(i * 31)),
      );
      const lW = (1.35 + 1.25 * hash(i * 79 + seed)) * artBoost;
      const wW = (0.58 + 0.52 * hash(i * 97 + seed)) * artBoost;
      addPaintDab(add(p, misreg), dir, viewZ, lW, wW, 0.025, 4, hash(i * 113 + seed), pieceCursor++, 0.06);
    }

    // 10c) Signature Schiele Physalis (Chinese Lantern) angular flame-orange calyx pods on gnarled twigs (`ss = 5`)!
    const outerAtoms = [...atoms].sort((x, y) => len(sub(posOf(y.index), molCtr)) - len(sub(posOf(x.index), molCtr)));
    const podPts: V[] = [];
    for (const a of outerAtoms) {
      if (podPts.length >= 6) break;
      const p = posOf(a.index);
      if (podPts.some((q) => len(sub(q, p)) < 2.4)) continue;
      podPts.push(p);
      const out = norm(sub(p, molCtr));
      const stemTip = add(p, add(mul(out, 1.15 * artBoost), mul(viewY, 0.45 * artBoost)));
      const podCtr = add(stemTip, mul(viewY, -0.58 * artBoost));
      // Gnarled charcoal twig (`ss = 3`)
      addTube([p, add(p, mul(out, 0.65)), stemTip, podCtr], 0.045, 0.022, 5, 3, pieceCursor++, false, false);
      // Angular 4-ribbed crimson-orange Physalis lantern pod (`ss = 5`)!
      const pid = pieceCursor++;
      const rPod = 0.44 * artBoost;
      const top = add(podCtr, mul(viewY, rPod * 0.95));
      const bot = add(podCtr, mul(viewY, -rPod * 1.25));
      const midPts: V[] = [];
      for (let k = 0; k < 4; k++) {
        const ka = (k / 4) * Math.PI * 2 + 0.4;
        midPts.push(add(podCtr, add(mul(viewX, Math.cos(ka) * rPod * 0.92), mul(viewZ, Math.sin(ka) * rPod * 0.92))));
      }
      for (let k = 0; k < 4; k++) {
        const m0 = midPts[k], m1 = midPts[(k + 1) % 4];
        const nUp = norm(cross(sub(m0, top), sub(m1, top)));
        const nDn = norm(cross(sub(m1, bot), sub(m0, bot)));
        const iT = pushV(top, nUp, viewX, 5, 0.0, k / 4, pid, 0, 0, 1);
        const i0 = pushV(m0, nUp, viewX, 5, 0.5, k / 4, pid, 0.5, 0, 1);
        const i1 = pushV(m1, nUp, viewX, 5, 0.5, (k + 1) / 4, pid, 0.5, 1, 1);
        IDX.push(iT, i0, i1);
        const j0 = pushV(m0, nDn, viewX, 5, 0.5, k / 4, pid, 0.5, 0, 1);
        const j1 = pushV(m1, nDn, viewX, 5, 0.5, (k + 1) / 4, pid, 0.5, 1, 1);
        const jB = pushV(bot, nDn, viewX, 5, 1.0, k / 4, pid, 1.0, 0.5, 1);
        IDX.push(j0, jB, j1);
      }
    }
  }

  // =========================================================================
  // 11. LEONARDO DA VINCI: CODEX ATLANTICUS FLORENTINE LAID-PAPER FOLIO,
  //     SOLID CARVED WOODEN CLOCKWORK GEARS, VELLUM ORNITHOPTER WINGS & COMPASS ARCS!
  // =========================================================================
  else if (kind === 'davinci') {
    // Compute exact extents along principal axes so the aged parchment folio frames the molecule cleanly inside the viewport!
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity;
    for (const a of atoms) {
      const rel = sub(posOf(a.index), molCtr);
      const px = dot(rel, viewX), py = dot(rel, viewY), pz = dot(rel, viewZ);
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
      if (pz < minZ) minZ = pz;
    }
    const spanX = Math.max(4.0, maxX - minX);
    const spanY = Math.max(4.0, maxY - minY);
    const folioW = Math.max(spanX * 1.38, radius * 1.96);
    const folioH = Math.max(spanY * 1.36, radius * 1.76);
    const folioCtr = add(molCtr, mul(viewZ, Math.min(-radius * 0.58, minZ - 1.15)));
    addPlate(folioCtr, viewX, viewY, folioW, folioH, 0.04, 5, 0.5, pieceCursor++);

    // Helper: Solid 3D carved Florentine oak clockwork gear wheel (`ss = 4`: toothed rim, beveled edges, 4 spokes, axle boss!)
    const addDaVinciGear = (gCtr: V, gearR: number, nTeeth: number) => {
      const pid = pieceCursor++;
      const halfT = Math.max(0.055, gearR * 0.09);
      const innerR = gearR * 0.62;
      const rootR = gearR * 0.88;
      const tipR = gearR * 1.14;
      const steps = nTeeth * 4;
      const fOut: number[] = [], fIn: number[] = [], bOut: number[] = [], bIn: number[] = [];
      const oRingF: V[] = [], oRingB: V[] = [];
      for (let k = 0; k < steps; k++) {
        const th = (k / steps) * Math.PI * 2;
        const c = Math.cos(th), sn = Math.sin(th);
        const rOut = (k % 4 === 1 || k % 4 === 2) ? tipR : rootR;
        const dir = add(mul(viewX, c), mul(viewY, sn));
        const pOutF = add(add(gCtr, mul(dir, rOut)), mul(viewZ, halfT));
        const pOutB = add(add(gCtr, mul(dir, rOut)), mul(viewZ, -halfT));
        const pInF  = add(add(gCtr, mul(dir, innerR)), mul(viewZ, halfT));
        const pInB  = add(add(gCtr, mul(dir, innerR)), mul(viewZ, -halfT));
        oRingF.push(pOutF); oRingB.push(pOutB);
        fOut.push(pushV(pOutF, viewZ, dir, 4, k / steps, 1.0, pid, 0, 0, 1));
        fIn.push(pushV(pInF, viewZ, dir, 4, k / steps, 0.0, pid, 0, 0, 1));
        bOut.push(pushV(pOutB, mul(viewZ, -1), dir, 4, k / steps, 1.0, pid, 0, 0, -1));
        bIn.push(pushV(pInB, mul(viewZ, -1), dir, 4, k / steps, 0.0, pid, 0, 0, -1));
      }
      for (let k = 0; k < steps; k++) {
        const kn = (k + 1) % steps;
        // Front & back annular gear wheel faces
        IDX.push(fIn[k], fOut[k], fOut[kn], fIn[k], fOut[kn], fIn[kn]);
        IDX.push(bIn[k], bOut[kn], bOut[k], bIn[k], bIn[kn], bOut[kn]);
        // Crisp faceted wooden tooth side wall with true outward normal!
        const e1 = sub(oRingF[kn], oRingF[k]);
        const sideN = norm(cross(e1, mul(viewZ, -1)));
        const s0 = pushV(oRingF[k], sideN, e1, 4, k / steps, 0.5, pid, 0, 0, 1);
        const s1 = pushV(oRingB[k], sideN, e1, 4, k / steps, 0.5, pid, 0, 0, 1);
        const s2 = pushV(oRingB[kn], sideN, e1, 4, kn / steps, 0.5, pid, 0, 0, 1);
        const s3 = pushV(oRingF[kn], sideN, e1, 4, kn / steps, 0.5, pid, 0, 0, 1);
        IDX.push(s0, s1, s2, s0, s2, s3);
      }
      // 4 carved wooden radial spokes + stepped central axle boss
      for (let sp = 0; sp < 4; sp++) {
        const sa = (sp / 4) * Math.PI * 2 + 0.32;
        const spEnd = add(gCtr, add(mul(viewX, Math.cos(sa) * innerR * 1.04), mul(viewY, Math.sin(sa) * innerR * 1.04)));
        addTube([gCtr, spEnd], gearR * 0.095, gearR * 0.072, 6, 4, pieceCursor++, false, false);
      }
      addSphere(gCtr, gearR * 0.24, 4, 0.5, pieceCursor++, 8, 12);
    };

    // 11b) Delicate Renaissance compass arcs (with degree ticks, ZERO sniper crosshairs!) + solid oak gears in rings!
    const ringHubs: (typeof mol.rings)[number][] = [];
    for (const r of mol.rings) {
      if (ringHubs.length >= 4) break;
      const rc: V = [r.center[0], r.center[1], r.center[2]];
      if (ringHubs.some((o) => len(sub(rc, [o.center[0], o.center[1], o.center[2]])) < 2.2)) continue;
      ringHubs.push(r);
    }
    const hubPts: V[] = [];
    ringHubs.forEach((r, ri) => {
      const ctr: V = [r.center[0], r.center[1], r.center[2]];
      const gCtr = add(ctr, mul(viewZ, -0.22));
      hubPts.push(gCtr);
      const cRad = Math.max(1.22, r.radius * 1.48) * artBoost;
      const startA = ri * 1.1 + 0.35;
      const sweepA = Math.PI * 1.48;
      const arcPts: V[] = [];
      for (let k = 0; k <= 34; k++) {
        const th = startA + (k / 34) * sweepA;
        arcPts.push(add(gCtr, add(mul(viewX, Math.cos(th) * cRad), mul(viewY, Math.sin(th) * cRad))));
      }
      addTube(arcPts, 0.015, 0.015, 5, 3, pieceCursor++, false, false);
      for (let tk = 0; tk <= 6; tk++) {
        const th = startA + (tk / 6) * sweepA;
        const dir = add(mul(viewX, Math.cos(th)), mul(viewY, Math.sin(th)));
        const tLen = tk % 3 === 0 ? 0.16 : 0.09;
        addTube([add(gCtr, mul(dir, cRad - tLen * 0.4)), add(gCtr, mul(dir, cRad + tLen))], 0.012, 0.012, 4, 3, pieceCursor++, false, false);
      }
      // Solid carved oak clockwork gear nestled cleanly inside each non-overlapping ring (varied tooth counts 10/12/14!)
      addDaVinciGear(gCtr, Math.max(0.76, r.radius * 0.78) * artBoost, 10 + (ri % 3) * 2);
    });
    for (let i = 0; i + 1 < hubPts.length; i++) {
      addTube([hubPts[i], hubPts[i + 1]], 0.011, 0.011, 4, 3, pieceCursor++, false, false);
    }

    // 11c) Authentic Sweeping Da Vinci Ornithopter Glider Wings (full shoulder-to-tip vellum sail, ZERO naked sticks!)
    const wingAnchors = [...atoms]
      .sort((a, b) => dot(posOf(b.index), viewX) - dot(posOf(a.index), viewX));
    const wingPair = [wingAnchors[0], wingAnchors[wingAnchors.length - 1]].filter(Boolean);
    wingPair.forEach((wa, wi) => {
      const p0 = posOf(wa.index);
      const sgn = wi === 0 ? 1 : -1;
      const wSc = Math.max(1.30, Math.min(2.10, radius * 0.23)) * artBoost;
      const shoulder = add(p0, mul(viewZ, -0.08));
      const elbow = add(shoulder, add(mul(viewX, sgn * 0.68 * wSc), add(mul(viewY, 0.44 * wSc), mul(viewZ, -0.06))));
      const rootTrail = add(shoulder, add(mul(viewX, sgn * 0.16 * wSc), mul(viewY, -0.52 * wSc)));
      // Articulated wooden leading-edge forearm spar + carved oak shoulder & elbow bosses
      addTube([shoulder, elbow], 0.068, 0.052, 6, 4, pieceCursor++, false, false);
      addTube([shoulder, rootTrail], 0.040, 0.020, 5, 4, pieceCursor++, true, false);
      addSphere(elbow, 0.095, 4, 0.5, pieceCursor++, 7, 10);

      // 4 sweeping arched ornithopter finger spars radiating from the elbow knuckle
      const ribs: { mid: V; tip: V }[] = [];
      const ribAngles = [0.26, -0.04, -0.38, -0.76];
      const ribLens   = [1.72, 1.54, 1.24, 0.88];
      for (let r = 0; r < 4; r++) {
        const a = ribAngles[r];
        const L = ribLens[r] * wSc;
        const dir = norm(add(mul(viewX, sgn * Math.cos(a)), add(mul(viewY, Math.sin(a)), mul(viewZ, -0.08))));
        const mid = add(elbow, add(mul(dir, L * 0.54), mul(viewY, 0.16 * wSc)));
        const tip = add(elbow, add(mul(dir, L), mul(viewY, -0.04 * wSc)));
        addTube([elbow, mid, tip], 0.046, 0.018, 6, 4, pieceCursor++, true, false);
        ribs.push({ mid, tip });
      }

      // Full scalloped translucent vellum glider sail (`ss = 6`): inner forearm bay + 3 outer finger bays!
      const memPid = pieceCursor++;
      const pushSail = (a: V, b: V, c: V) => {
        const cr = cross(sub(b, a), sub(c, a));
        const mN = dot(cr, viewZ) < 0 ? mul(norm(cr), -1) : norm(cr);
        const i0 = pushV(a, mN, viewX, 6, 0.0, 0.0, memPid, 0.1, 0.1, 1);
        const i1 = pushV(b, mN, viewX, 6, 0.6, 0.5, memPid, 0.6, 0.5, 1);
        const i2 = pushV(c, mN, viewX, 6, 1.0, 1.0, memPid, 1.0, 1.0, 1);
        IDX.push(i0, i1, i2);
      };
      // Inner forearm vellum bay connecting shoulder directly to elbow & inner finger rib (eliminates naked stick look!)
      const innerScallop = add(mul(add(rootTrail, ribs[3].tip), 0.5), mul(sub(elbow, mul(add(rootTrail, ribs[3].tip), 0.5)), 0.24));
      pushSail(shoulder, elbow, ribs[3].mid);
      pushSail(shoulder, ribs[3].mid, rootTrail);
      pushSail(rootTrail, ribs[3].mid, innerScallop);
      pushSail(ribs[3].mid, ribs[3].tip, innerScallop);
      // 3 outer bat-wing scalloped finger bays
      for (let r = 0; r < 3; r++) {
        const rA = ribs[r], rB = ribs[r + 1];
        const scMid = add(mul(add(rA.tip, rB.tip), 0.5), mul(sub(elbow, mul(add(rA.tip, rB.tip), 0.5)), 0.22));
        pushSail(elbow, rA.mid, rB.mid);
        pushSail(rA.mid, rA.tip, scMid);
        pushSail(rA.mid, scMid, rB.mid);
        pushSail(rB.mid, scMid, rB.tip);
        addTube([rA.mid, rB.mid], 0.013, 0.013, 4, 3, pieceCursor++, false, false);
      }
      addTube([shoulder, ribs[2].mid], 0.013, 0.013, 4, 3, pieceCursor++, false, false);
    });
  }

  // =========================================================================
  // 12. ANDY WARHOL — 2×2 FACTORY POP-ART SILKSCREEN PANELS & CLEAN SINGLE-PIECE
  //     1964 POP HIBISCUS FLOWERS (ZERO Z-FIGHTING, ZERO FLOATING BLACK STICKS!)
  // =========================================================================
  else if (kind === 'warhol') {
    // 12a) Iconic 2×2 Warhol Factory Silkscreen Backdrop Grid (`ss = 5`, tone = 0,1,2,3 for 4 neon pop quadrants!)
    const panelSize = radius * 1.12;
    const gutter = radius * 0.07;
    const stepOff = panelSize * 0.5 + gutter * 0.5;
    const backZ = mul(viewZ, -radius * 0.68);
    const quads: [number, number, number][] = [
      [-stepOff,  stepOff, 0.12], // Top-Left: Electric Hot Magenta
      [ stepOff,  stepOff, 0.38], // Top-Right: Acid Canary Yellow
      [-stepOff, -stepOff, 0.64], // Bottom-Left: Electric Pop Cyan
      [ stepOff, -stepOff, 0.90], // Bottom-Right: Fluorescent Lime
    ];
    for (const [qx, qy, qTone] of quads) {
      const qCtr = add(add(molCtr, backZ), add(mul(viewX, qx), mul(viewY, qy)));
      addPlate(qCtr, viewX, viewY, panelSize, panelSize, 0.08, 5, qTone, pieceCursor++);
    }

    // 12b) Clean single-piece 4-petal 1964 Warhol Pop-Art Hibiscus Flower (ZERO overlapping Z-fighting petals!)
    const addPopFlower = (fCtr: V, fScale: number, fRot: number, fTone: number) => {
      const pid = pieceCursor++;
      const segs = 40;
      const halfT = Math.max(0.055, fScale * 0.055);
      const frontRing: number[] = [];
      const backRing: number[] = [];
      const fC = pushV(add(fCtr, mul(viewZ, halfT)), viewZ, viewX, 4, 0.5, fTone, pid, 0.5, 0.5, 1);
      const bC = pushV(add(fCtr, mul(viewZ, -halfT)), mul(viewZ, -1), viewX, 4, 0.5, fTone, pid, 0.5, 0.5, -1);

      for (let k = 0; k < segs; k++) {
        const th = (k / segs) * Math.PI * 2;
        const a = fRot + th;
        // Authentic rounded 4-petal Warhol 1964 hibiscus silhouette!
        const lobe = Math.pow(Math.abs(Math.cos(2 * th)), 0.72);
        const rr = fScale * (0.50 + 0.64 * lobe);
        const cx = Math.cos(a) * rr;
        const cy = Math.sin(a) * rr;
        const px = 0.5 + (cx / (fScale * 2.3));
        const py = 0.5 + (cy / (fScale * 2.3));
        const off = add(mul(viewX, cx), mul(viewY, cy));
        frontRing.push(pushV(add(add(fCtr, off), mul(viewZ, halfT)), viewZ, viewX, 4, k / segs, fTone, pid, px, py, 1));
        backRing.push(pushV(add(add(fCtr, off), mul(viewZ, -halfT)), mul(viewZ, -1), viewX, 4, k / segs, fTone, pid, px, py, -1));
      }
      for (let k = 0; k < segs; k++) {
        const kn = (k + 1) % segs;
        IDX.push(fC, frontRing[k], frontRing[kn]);
        IDX.push(bC, backRing[kn], backRing[k]);
        IDX.push(frontRing[k], backRing[k], backRing[kn]);
        IDX.push(frontRing[k], backRing[kn], frontRing[kn]);
      }

      // Clean raised black stamen disc on both sides (zero Z-fighting!)
      const cPid = pieceCursor++;
      const stR = fScale * 0.24;
      const stSegs = 20;
      for (const side of [1, -1]) {
        const zOff = mul(viewZ, side * (halfT + 0.04));
        const nS = mul(viewZ, side);
        const sc = pushV(add(fCtr, zOff), nS, viewX, 3, 0.5, 0, cPid, 0.5, 0.5, side);
        const ring: number[] = [];
        for (let k = 0; k < stSegs; k++) {
          const ang = (k / stSegs) * Math.PI * 2;
          const pt = add(add(fCtr, zOff), add(mul(viewX, Math.cos(ang) * stR), mul(viewY, Math.sin(ang) * stR)));
          ring.push(pushV(pt, nS, viewX, 3, k / stSegs, 0, cPid, 0.5, 0.5, side));
        }
        for (let k = 0; k < stSegs; k++) {
          const kn = (k + 1) % stSegs;
          if (side > 0) IDX.push(sc, ring[k], ring[kn]);
          else IDX.push(sc, ring[kn], ring[k]);
        }
      }
    };

    // 4 graphic Pop Flowers anchoring the 4 Factory quadrants cleanly in front of the backdrop!
    const cornerFlowers: [number, number, number, number][] = [
      [-stepOff * 1.24,  stepOff * 1.20, 0.38, 0.35], // Canary Yellow flower on Magenta panel
      [ stepOff * 1.24,  stepOff * 1.20, 0.12, 0.85], // Hot Magenta flower on Yellow panel
      [-stepOff * 1.24, -stepOff * 1.20, 0.64, 1.25], // Tangerine flower on Cyan panel
      [ stepOff * 1.24, -stepOff * 1.20, 0.88, 0.20], // Electric Cyan flower on Lime panel
    ];
    for (const [fx, fy, ft, fr] of cornerFlowers) {
      const fPos = add(add(molCtr, mul(viewZ, -radius * 0.44)), add(mul(viewX, fx), mul(viewY, fy)));
      addPopFlower(fPos, radius * 0.23 * artBoost, fr, ft);
    }
    // Plus 2-3 bold Pop Flowers nestled cleanly inside major molecular rings!
    const ringFlowers = mol.rings.slice(0, 3);
    ringFlowers.forEach((r, fi) => {
      const fCtr = add([r.center[0], r.center[1], r.center[2]], mul(viewZ, -0.26));
      addPopFlower(fCtr, (0.95 + 0.22 * hash(fi * 67 + seed)) * artBoost, hash(fi * 43 + seed) * Math.PI, (fi % 4) / 4 + 0.12);
    });
  }

  // =========================================================================
  // 13. PIET MONDRIAN - PURE 90-DEGREE ORTHOGONAL DE STIJL SCULPTURE!
  //     Zero backdrop canvas, zero diagonals or curves: Manhattan-routed
  //     black beams and squared primary-color neoplasticist blocks on every
  //     ring & hub floating directly as the molecule itself!
  // =========================================================================
  else if (kind === 'mondrian') {
    const addOrthoBar = (p0: V, p1: V, barW: number, depth: number, ss: number, tone: number, pid: number) => {
      const d = sub(p1, p0);
      const L = len(d);
      if (L < 0.04) return;
      const mid = mul(add(p0, p1), 0.5);
      const ax = norm(d);
      // Pick perpendicular axis aligned with principal view axes (never twisted!)
      const perp = Math.abs(dot(ax, viewX)) < 0.7 ? viewX : viewY;
      addPlate(mid, ax, perp, L + barW * 0.96, barW, depth, ss, tone, pid);
    };

    // 13a) Every chemical bond routed as strictly 90-degree ORTHOGONAL Manhattan L-step black beams (`ss = 3`)!
    const barThick = 0.22 * artBoost;
    const barDepth = 0.24 * artBoost;
    for (const b of mol.bonds) {
      if (!mol.atoms[b.a].isHeavy || !mol.atoms[b.b].isHeavy) continue;
      const pa = posOf(b.a);
      const pb = posOf(b.b);
      const d = sub(pb, pa);
      const dx = dot(d, viewX);
      const dy = dot(d, viewY);
      const dz = dot(d, viewZ);
      // Route strictly along viewX, then viewY, then viewZ (100% pure 90-degree De Stijl!)
      const corner1 = add(pa, mul(viewX, dx));
      const corner2 = add(corner1, mul(viewY, dy));
      const pid = pieceCursor++;
      if (Math.abs(dx) > 0.05) addOrthoBar(pa, corner1, barThick, barDepth, 3, 0, pid);
      if (Math.abs(dy) > 0.05) addOrthoBar(corner1, corner2, barThick, barDepth, 3, 0, pid);
      if (Math.abs(dz) > 0.05) addOrthoBar(corner2, pb, barThick * 0.85, barDepth * 0.85, 3, 0, pid);
    }

    // 13b) Every chemical ring becomes a crisp SQUARED primary-color Mondrian block framed by black rules (`ss = 4` + `ss = 3`)!
    const blockHubs: { c: V; w: number; h: number; tone: number }[] = [];
    mol.rings.forEach((r, ri) => {
      const c: V = [r.center[0], r.center[1], r.center[2]];
      const wB = Math.max(1.35, r.radius * 1.65) * artBoost;
      const hB = Math.max(1.25, r.radius * (ri % 2 === 0 ? 1.55 : 1.25)) * artBoost;
      // Cycle primary blocks: Red (0.12), Blue (0.38), Yellow (0.64), White (0.88)
      const tone = [0.12, 0.38, 0.64, 0.88, 0.12, 0.64, 0.38][ri % 7];
      blockHubs.push({ c, w: wB, h: hB, tone });
    });
    // Add crisp squared primary accent tiles on well-spaced non-ring heavy atoms (heteroatoms / hubs!)
    const tilePts: V[] = blockHubs.map((b) => b.c);
    for (const a of atoms) {
      if (a.inRing) continue;
      const p = posOf(a.index);
      if (tilePts.some((q) => len(sub(q, p)) < 1.55)) continue;
      tilePts.push(p);
      const isHetero = a.element !== 'C';
      const wB = (isHetero ? 0.96 : 0.72) * artBoost;
      const hB = (isHetero ? 0.82 : 0.72) * artBoost;
      const tone = a.element === 'O' ? 0.12 : a.element === 'N' ? 0.38 : hash(a.index * 37 + seed) < 0.45 ? 0.64 : 0.88;
      blockHubs.push({ c: p, w: wB, h: hB, tone });
    }

    blockHubs.forEach((bk, bi) => {
      const pid = pieceCursor++;
      const frameW = 0.19 * artBoost;
      // Solid flat neoplasticist square/rectangle (`ss = 4`)
      addPlate(bk.c, viewX, viewY, bk.w, bk.h, 0.28 * artBoost, 4, bk.tone, pid);
      // Thick crisp black orthogonal De Stijl frame beams wrapping all 4 edges (`ss = 3`)!
      const hw = bk.w * 0.5, hh = bk.h * 0.5;
      const tl = add(bk.c, add(mul(viewX, -hw), mul(viewY,  hh)));
      const tr = add(bk.c, add(mul(viewX,  hw), mul(viewY,  hh)));
      const bl = add(bk.c, add(mul(viewX, -hw), mul(viewY, -hh)));
      const br = add(bk.c, add(mul(viewX,  hw), mul(viewY, -hh)));
      // Subtle Rietveld/De Stijl architectural bar overhang on alternate outer edges (no background canvas!)
      const extX = bi % 3 === 0 ? 0.42 * artBoost : 0;
      const extY = bi % 3 === 1 ? 0.42 * artBoost : 0;
      addOrthoBar(sub(tl, mul(viewX, extX)), add(tr, mul(viewX, extX * 0.6)), frameW, 0.36 * artBoost, 3, 0, pieceCursor++);
      addOrthoBar(bl, br, frameW, 0.36 * artBoost, 3, 0, pieceCursor++);
      addOrthoBar(sub(bl, mul(viewY, extY * 0.6)), add(tl, mul(viewY, extY)), frameW, 0.36 * artBoost, 3, 0, pieceCursor++);
      addOrthoBar(br, tr, frameW, 0.36 * artBoost, 3, 0, pieceCursor++);
    });
  }

  // =========================================================================
  // 14. HENRI MATISSE — PAPIER DÉCOUPÉ GOUACHE CUT-OUTS!
  //     Scissor-cut organic coral/kelp botanical fronds, Jazz / Icarus
  //     floating 5-point paper stars & swooping doves, and sunlit gouache
  //     collage paper blocks!
  // =========================================================================
  else if (kind === 'matisse') {
    /** Sculpt a classic Matisse scissors-cut multi-lobed organic botanical coral/kelp frond (`ss = 3`)! */
    const addCutoutFrond = (baseP: V, dir: V, fLen: number, fWid: number, tone: number) => {
      const fwd = norm(dir);
      let side = cross(viewZ, fwd);
      if (len(side) < 0.08) side = cross(viewY, fwd);
      side = norm(side);
      // Central sinuous cut-out stem strip
      const nLobes = 5;
      for (let k = 0; k < nLobes; k++) {
        const f = (k + 0.5) / nLobes;
        const spineP = add(baseP, add(mul(fwd, f * fLen), mul(side, Math.sin(f * Math.PI * 1.6) * fWid * 0.18)));
        const lSide = k % 2 === 0 ? 1 : -1;
        const lobeDir = norm(add(mul(fwd, 0.55), mul(side, lSide * 0.85)));
        const lSize = fWid * (0.55 + 0.45 * Math.sin(f * Math.PI));
        addPaintDab(add(spineP, mul(lobeDir, lSize * 0.42)), lobeDir, viewZ, lSize * 1.05, lSize * 0.46, 0.028, 3, tone, pieceCursor++, 0.02);
      }
      // Rounded terminal scissor-cut leaf tip
      addPaintDab(add(baseP, mul(fwd, fLen * 0.52)), fwd, viewZ, fLen * 1.02, fWid * 0.24, 0.026, 3, tone, pieceCursor++, 0.02);
    };

    /** Sculpt a joyful Matisse "Icarus / Jazz" 5-pointed asymmetric scissors-cut gouache star (`ss = 4`)! */
    const addMatisseStar = (ctr: V, rOuter: number, rot: number, tone: number) => {
      const pid = pieceCursor++;
      const rInner = rOuter * 0.38;
      for (const faceS of [1, -1]) {
        const cIdx = pushV(add(ctr, mul(viewZ, faceS * 0.045)), mul(viewZ, faceS), viewX, 4, 0.5, tone, pid, 0.5, 0.5, faceS);
        const ringIds: number[] = [];
        for (let k = 0; k < 10; k++) {
          const ang = rot + (k / 10) * Math.PI * 2;
          // Playful hand-cut asymmetry just like Matisse's real paper stars!
          const jitter = 0.86 + 0.28 * hash(pid * 13 + k * 29);
          const rr = (k % 2 === 0 ? rOuter : rInner) * jitter;
          const pt = add(ctr, add(add(mul(viewX, Math.cos(ang) * rr), mul(viewY, Math.sin(ang) * rr)), mul(viewZ, faceS * 0.045)));
          ringIds.push(pushV(pt, mul(viewZ, faceS), viewX, 4, k / 10, tone, pid, 0.5 + Math.cos(ang) * 0.5, 0.5 + Math.sin(ang) * 0.5, faceS));
        }
        for (let k = 0; k < 10; k++) {
          const a = ringIds[k], b = ringIds[(k + 1) % 10];
          if (faceS > 0) IDX.push(cIdx, a, b);
          else IDX.push(cIdx, b, a);
        }
      }
    };

    // 14a) Sunlit Matisse "The Snail / Jazz" floating irregular gouache paper collage panels behind (`ss = 5`)!
    const nPanels = 7;
    for (let i = 0; i < nPanels; i++) {
      const ang = (i / nPanels) * Math.PI * 2 + 0.35 + seed * 0.2;
      const dist = radius * (0.48 + 0.36 * hash(i * 41 + seed));
      const pCtr = add(add(molCtr, mul(viewZ, -radius * 0.52 - i * 0.04)), add(mul(viewX, Math.cos(ang) * dist), mul(viewY, Math.sin(ang) * dist)));
      const tilt = (hash(i * 67 + seed) - 0.5) * 0.42; // playful slightly tilted hand-pasted cut paper!
      const uD = norm(add(mul(viewX, Math.cos(tilt)), mul(viewY, Math.sin(tilt))));
      const vD = norm(cross(viewZ, uD));
      const pw = radius * (0.46 + 0.30 * hash(i * 53 + seed));
      const ph = radius * (0.38 + 0.26 * hash(i * 79 + seed));
      addPlate(pCtr, uD, vD, pw, ph, 0.025, 5, (i % 5) / 5 + 0.08, pieceCursor++);
    }

    // 14b) Iconic Matisse scissors-cut multi-lobed coral/seaweed/botanical fronds bursting from outer hubs (`ss = 3`)!
    const outerAtoms = [...atoms].sort((a, b) => len(sub(posOf(b.index), molCtr)) - len(sub(posOf(a.index), molCtr)));
    const frondPts: V[] = [];
    for (const a of outerAtoms) {
      if (frondPts.length >= 8) break;
      const p = posOf(a.index);
      if (frondPts.some((q) => len(sub(q, p)) < 2.2)) continue;
      frondPts.push(p);
      const out = norm(sub(p, molCtr));
      const fLen = (2.15 + 1.15 * hash(frondPts.length * 47 + seed)) * artBoost;
      const fWid = fLen * 0.62;
      addCutoutFrond(add(p, mul(viewZ, -0.18)), out, fLen, fWid, (frondPts.length % 5) / 5 + 0.08);
    }

    // 14c) Joyful floating Matisse "Icarus / Jazz" 5-point canary & vermilion cut-out stars (`ss = 4`)!
    const starTones = [0.15, 0.45, 0.72, 0.92];
    for (let s = 0; s < 9; s++) {
      const ang = (s / 9) * Math.PI * 2 + 0.22;
      const dist = radius * (0.68 + 0.46 * hash(s * 83 + seed));
      const sCtr = add(add(molCtr, mul(viewZ, s % 2 === 0 ? 0.42 : -0.18)), add(mul(viewX, Math.cos(ang) * dist), mul(viewY, Math.sin(ang) * dist)));
      addMatisseStar(sCtr, (0.58 + 0.42 * hash(s * 59 + seed)) * artBoost, hash(s * 31 + seed) * Math.PI, starTones[s % 4]);
    }
  }

  // =========================================================================
  // 15. JEAN-MICHEL BASQUIAT — RAW NEO-EXPRESSIONIST STREET ART!
  //     No canvas backdrop: the molecule ITSELF becomes a ferocious street-art
  //     sculpture with jagged haloed grinning-skull / shark-teeth / ribcage
  //     medallions on every ring, the iconic 3-point graffiti crown, raw
  //     oil-stick street artifacts & vertical gravity paint drips!
  // =========================================================================
  else if (kind === 'basquiat') {
    // 15a) Iconic Basquiat Medallions on every chemical ring (`ss = 4` face disc + jagged painted halo spikes `ss = 6`)!
    const medHubs: { c: V; r: number }[] = [];
    for (const r of mol.rings) {
      const c: V = [r.center[0], r.center[1], r.center[2]];
      if (medHubs.some((m) => len(sub(m.c, c)) < 2.2)) continue;
      medHubs.push({ c, r: Math.max(1.15, r.radius * 1.15) * artBoost });
      if (medHubs.length >= 6) break;
    }
    if (medHubs.length < 3) {
      for (let k = 0; k < atoms.length && medHubs.length < 4; k += Math.max(1, Math.floor(atoms.length / 4))) {
        const p = posOf(atoms[k].index);
        if (!medHubs.some((m) => len(sub(m.c, p)) < 2.1)) medHubs.push({ c: p, r: 1.25 * artBoost });
      }
    }

    // Compute molecule front Z-envelope so every grinning Basquiat skull & shark-teeth face sits 100% unobstructed!
    let maxZ = -Infinity;
    for (const a of atoms) maxZ = Math.max(maxZ, dot(posOf(a.index), viewZ));
    medHubs.forEach((mh, mi) => {
      const targetZ = maxZ + 0.32 + mi * 0.08;
      const dz = targetZ - dot(mh.c, viewZ);
      const ctr = add(mh.c, mul(viewZ, dz));
      const rDisk = mh.r * 0.90;
      // Jagged, rough spiky yellow/vermilion sunflower-halo strokes radiating around every Basquiat medallion (`ss = 6`)!
      const nSpikes = 18;
      const spikeTone = mi === 0 ? 0.15 : (mi % 3 === 1 ? 0.45 : 0.15);
      for (let sp = 0; sp < nSpikes; sp++) {
        const ang = (sp / nSpikes) * Math.PI * 2 + (hash(mi * 37 + sp * 19 + seed) - 0.5) * 0.18;
        const dir = norm(add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang))));
        const sLen = rDisk * (0.72 + 0.40 * hash(mi * 53 + sp * 29 + seed));
        const sCtr = add(add(ctr, mul(viewZ, -0.14)), mul(dir, rDisk * 0.74 + sLen * 0.36));
        addPaintDab(sCtr, dir, viewZ, sLen, rDisk * 0.34, 0.03, 6, spikeTone, pieceCursor++, 0.03);
      }

      // Medallion face disc (`ss = 4`, tone encodes motif: 0 = Grinning Skull, 1 = Shark-Teeth Maw, 2 = Ribcage, 3 = Street Rune!)
      const motifTone = [0.12, 0.38, 0.64, 0.88][mi % 4];
      const pid = pieceCursor++;
      const segs = 22;
      for (const faceS of [1, -1]) {
        const zOff = mul(viewZ, faceS * 0.048);
        const cIdx = pushV(add(ctr, zOff), mul(viewZ, faceS), viewX, 4, 0.5, motifTone, pid, 0.5, 0.5, faceS);
        const ringIds: number[] = [];
        for (let k = 0; k < segs; k++) {
          const ang = (k / segs) * Math.PI * 2;
          // Slightly rough hand-drawn wobbly circle edge!
          const wob = 0.92 + 0.14 * Math.sin(ang * 3 + mi * 2.1) + 0.06 * Math.cos(ang * 5 - mi);
          const ux = Math.cos(ang) * wob;
          const uy = Math.sin(ang) * wob;
          const pt = add(ctr, add(add(mul(viewX, ux * rDisk), mul(viewY, uy * rDisk)), zOff));
          ringIds.push(pushV(pt, mul(viewZ, faceS), viewX, 4, k / segs, motifTone, pid, 0.5 + ux * 0.5, 0.5 + uy * 0.5, faceS));
        }
        for (let k = 0; k < segs; k++) {
          const a = ringIds[k], b = ringIds[(k + 1) % segs];
          if (faceS > 0) IDX.push(cIdx, a, b);
          else IDX.push(cIdx, b, a);
        }
      }
    });

    // 15c) THE ICONIC BASQUIAT 3-POINT GRAFFITI CROWN perched boldly above the hero skull (`ss = 6` + `ss = 3`)!
    const topMed = [...medHubs].sort((a, b) => dot(b.c, viewY) - dot(a.c, viewY))[0];
    if (topMed) {
      const cw = topMed.r * 1.72;
      const ch = topMed.r * 0.98;
      const crownBase = add(topMed.c, add(mul(viewY, topMed.r * 1.48), mul(viewZ, (maxZ + 0.50) - dot(topMed.c, viewZ))));
      // Slight street-graffiti tilt
      const cX = norm(add(viewX, mul(viewY, 0.14)));
      const cY = norm(cross(viewZ, cX));
      const pt = (x: number, y: number): V => add(crownBase, add(mul(cX, x * cw), mul(cY, y * ch)));
      const baseL = pt(-0.52, 0), baseR = pt(0.52, 0);
      const peakL = pt(-0.62, 0.95), valL = pt(-0.22, 0.34);
      const peakM = pt(0.0, 1.12),   valR = pt(0.22, 0.34);
      const peakR = pt(0.62, 0.95);
      // Bold rough Cadmium-Yellow 3-point crown strokes (`ss = 6`)
      addTube([baseL, baseR], 0.14 * artBoost, 0.14 * artBoost, 6, 6, pieceCursor++, false, false);
      addTube([baseL, peakL, valL, peakM, valR, peakR, baseR], 0.13 * artBoost, 0.13 * artBoost, 6, 6, pieceCursor++, false, false);
      // Raw jet-black oil-stick contour shadow slightly offset behind the crown (`ss = 3`)
      const bSh = add(mul(viewX, 0.08), mul(viewZ, -0.10));
      addTube([add(baseL, bSh), add(baseR, bSh)], 0.10 * artBoost, 0.10 * artBoost, 5, 3, pieceCursor++, false, false);
      addTube([add(baseL, bSh), add(peakL, bSh), add(valL, bSh), add(peakM, bSh), add(valR, bSh), add(peakR, bSh), add(baseR, bSh)], 0.09 * artBoost, 0.09 * artBoost, 5, 3, pieceCursor++, false, false);
      // 3 fiery crimson oil-stick dots hovering right above the 3 crown tips (`ss = 6`, tone = 0.85 -> crimson!)
      for (const pk of [peakL, peakM, peakR]) {
        addSphere(add(pk, mul(cY, 0.24 * artBoost)), 0.14 * artBoost, 6, 0.85, pieceCursor++, 6, 8);
      }
    }

    // 15d) Frantic Neo-Expressionist street-graffiti oil-stick arrows, X-slashes, crossed-out scribbles & vertical paint drips (`ss = 3` & `ss = 6`)!
    const outerAtoms = [...atoms].sort((a, b) => len(sub(posOf(b.index), molCtr)) - len(sub(posOf(a.index), molCtr)));
    for (let i = 0; i < Math.min(12, outerAtoms.length); i++) {
      const p = posOf(outerAtoms[i].index);
      const out = norm(sub(p, molCtr));
      const perp = norm(cross(viewZ, out));
      const gPos = add(p, add(mul(out, (0.9 + 1.1 * hash(i * 41 + seed)) * artBoost), mul(viewZ, -0.15)));
      const sSc = (0.55 + 0.45 * hash(i * 61 + seed)) * artBoost;
      const strokeSS = i % 3 === 0 ? 6 : 3; // mix of raw tar-black & fiery crimson-red street scrawls!
      if (i % 3 === 0) {
        // Jagged street graffiti X-slash / crossed-out tag
        addTube([sub(gPos, add(mul(viewX, sSc), mul(viewY, sSc))), add(gPos, add(mul(viewX, sSc), mul(viewY, sSc)))], 0.07, 0.03, 5, strokeSS, pieceCursor++, true, false);
        addTube([add(gPos, sub(mul(viewY, sSc), mul(viewX, sSc))), add(gPos, sub(mul(viewX, sSc), mul(viewY, sSc)))], 0.07, 0.03, 5, strokeSS, pieceCursor++, true, false);
      } else if (i % 3 === 1) {
        // Raw street-art jagged zig-zag / lightning scribble + rough cyan/crimson oil-stick smear artifact!
        const p0 = gPos;
        const p1 = add(p0, add(mul(out, sSc * 0.7), mul(perp, sSc * 0.55)));
        const p2 = add(p1, add(mul(out, sSc * 0.5), mul(perp, -sSc * 0.85)));
        const p3 = add(p2, add(mul(out, sSc * 0.8), mul(perp, sSc * 0.45)));
        addTube([p0, p1, p2, p3], 0.065, 0.025, 5, strokeSS, pieceCursor++, true, false);
        addPaintDab(add(gPos, mul(viewZ, -0.25)), perp, viewZ, sSc * 1.9, sSc * 0.55, 0.025, 6, i % 2 === 0 ? 0.60 : 0.85, pieceCursor++, 0.04);
      } else {
        // Raw vertical gravity paint drip running straight downward (`-viewY`)!
        const dripLen = (1.2 + 1.6 * hash(i * 73 + seed)) * artBoost;
        addTube(
          [p, add(p, mul(viewY, -dripLen * 0.45)), add(p, mul(viewY, -dripLen))],
          0.065, 0.028, 5, 3, pieceCursor++, false, true,
        );
      }
    }
    // Extra vertical drips oozing down from the bottoms of the Basquiat medallions!
    for (const mh of medHubs) {
      const bot = add(mh.c, mul(viewY, -mh.r * 0.82));
      for (let d = -1; d <= 1; d += 2) {
        const dOrig = add(bot, mul(viewX, d * mh.r * 0.35));
        const dLen = (0.95 + 1.15 * hash(Math.round(mh.c[0] * 17) + d * 31 + seed)) * artBoost;
        addTube([dOrig, add(dOrig, mul(viewY, -dLen * 0.5)), add(dOrig, mul(viewY, -dLen))], 0.058, 0.022, 5, d < 0 ? 3 : 6, pieceCursor++, false, true);
      }
    }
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
