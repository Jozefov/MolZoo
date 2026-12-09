/**
 * Overgrown Forest Moss & Wood Ruin Diorama Geometry Engine ("Forest Moss").
 *
 * Inspired by floating architectural botanical terrariums — builds real multi-species
 * 3D ecological structure ON TOP of the molecular architecture (never flat wallpaper):
 *   - `ss = 0`: Weathered angular stone/concrete architectural beams & chipped molecular slabs
 *   - `ss = 1`: 11,000+ lush curved 3D moss blades & fine grass tufts blankets on top ledges
 *   - `ss = 2`: Dramatic jagged splintered dark-bark deadwood stumps jutting upward
 *   - `ss = 3`: Clustered miniature red-orange cap forest mushrooms on curved cream stalks
 *   - `ss = 4`: Pastel pink/lavender heather wildflower spikes & tiny white star blooms
 *   - `ss = 5`: Signature 3D colorful butterfly perched delicately on the highest wood peak!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface TerrariumOptions {
  /** Number of 3D grass & moss blades (default 11000). */
  grassCount?: number;
  /** Number of jagged splintered deadwood stumps (default 4). */
  stumps?: number;
  /** Number of miniature mushroom clusters (default 10). */
  mushrooms?: number;
  /** Number of heather wildflower clusters (default 18). */
  flowers?: number;
  /** Include the signature perched 3D butterfly (default true). */
  butterfly?: boolean;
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

function basisFrom(dir: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

export function buildTerrariumMesh(mol: Molecule, options: TerrariumOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]); // world UP for gravity, moss ledges, stumps & butterfly!
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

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

  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    // Keep SU.x continuous per component so grass/petals don't get black ink outlines!
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, dot(nrm, viewY), uVal, vVal);
    EL.push(0.55, 0.62, 0.45, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Emit a flat-shaded weathered stone/wood architectural triangle (crisp brutalist ruin facets!). */
  const emitFlatTri = (
    a: V, b: V, c: V, ss: number, uVal: number, vVal: number, pieceId: number, ao: number, comp: number, atomIdx: number,
  ) => {
    const cr = cross(sub(b, a), sub(c, a));
    const cl = len(cr);
    if (cl < 1e-6) return;
    const fn = mul(cr, 1 / cl);
    const tan = norm(sub(b, a));
    const i0 = pushV(a, fn, tan, ss, uVal, vVal, pieceId, ao, comp, atomIdx);
    const i1 = pushV(b, fn, tan, ss, uVal, vVal, pieceId, ao, comp, atomIdx);
    const i2 = pushV(c, fn, tan, ss, uVal, vVal, pieceId, ao, comp, atomIdx);
    IDX.push(i0, i1, i2);
  };

  // Keep track of weathered architectural beam triangles for moss/grass/flower/mushroom colonization!
  interface SurfaceTri { a: V; b: V; c: V; n: V; area: number; upness: number; comp: number; atomIdx: number }
  const ruinTris: SurfaceTri[] = [];
  const addStoneTri = (a: V, b: V, c: V, pieceId: number, comp: number, atomIdx: number) => {
    const cr = cross(sub(b, a), sub(c, a));
    const cl = len(cr);
    if (cl < 1e-6) return;
    const fn = mul(cr, 1 / cl);
    const upness = dot(fn, viewY);
    const ao = Math.max(0, 0.45 - upness * 0.35);
    emitFlatTri(a, b, c, 0, 0.5, upness, pieceId, ao, comp, atomIdx);
    ruinTris.push({ a, b, c, n: fn, area: cl * 0.5, upness, comp, atomIdx });
  };

  // =========================================================================
  // 1. WEATHERED ARCHITECTURAL STONE / CONCRETE RUIN BEAMS (`ss = 0`)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  let pieceCursor = 1;

  // Chipped chamfered octagonal/rectangular concrete beam profile (crisp brutalist ledges for moss!)
  const beamProfile: [number, number][] = [
    [-0.58, 0.38], [0.58, 0.38],   // wide flat top ledge!
    [0.64, 0.14], [0.52, -0.44],   // sharp chipped right bevel
    [-0.52, -0.44], [-0.64, 0.14], // sharp chipped left bevel
  ];
  const BP = beamProfile.length;

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;

    if (nAt === 1) {
      // Weathered stone monolith cube
      const atom = mol.atoms[trail.atoms[0]];
      const c = posOf(atom.index);
      const r = 0.62;
      const v: V[] = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        v.push(add(c, add(add(mul(viewX, sx * r), mul(viewY, sy * r * 0.72)), mul(viewZ, sz * r))));
      }
      const faces = [
        [0, 2, 6, 4], [1, 5, 7, 3], [0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6],
      ];
      for (const [f0, f1, f2, f3] of faces) {
        addStoneTri(v[f0], v[f1], v[f2], pid, comp, atom.index);
        addStoneTri(v[f0], v[f2], v[f3], pid, comp, atom.index);
      }
      return;
    }

    // Build chipped architectural slab rings along trail
    const pts: { p: V; atomIdx: number }[] = [];
    const nSegs = trail.closed ? nAt : nAt - 1;
    for (let s = 0; s < nSegs; s++) {
      const a = trail.atoms[s], b = trail.atoms[(s + 1) % nAt];
      const pa = posOf(a), pb = posOf(b);
      pts.push({ p: pa, atomIdx: a });
      // Add chipped architectural midpoint
      pts.push({ p: mul(add(pa, pb), 0.5), atomIdx: a });
    }
    if (!trail.closed) pts.push({ p: posOf(trail.atoms[nAt - 1]), atomIdx: trail.atoms[nAt - 1] });

    const M = pts.length;
    const rings: V[][] = [];
    for (let i = 0; i < M; i++) {
      const prev = trail.closed ? pts[(i - 1 + M) % M].p : pts[Math.max(0, i - 1)].p;
      const nxt = trail.closed ? pts[(i + 1) % M].p : pts[Math.min(M - 1, i + 1)].p;
      const tan = norm(sub(nxt, prev));
      // Keep top concrete ledge oriented roughly horizontally with world UP (`viewY`)!
      let up = sub(viewY, mul(tan, dot(viewY, tan)));
      if (len(up) < 0.18) up = sub(viewZ, mul(tan, dot(viewZ, tan)));
      up = norm(up);
      const right = norm(cross(tan, up));

      const scale = (!trail.closed && nAt === 2 ? 0.72 : 1.0) * (0.85 + 0.30 * hash(tIdx * 37 + i * 13 + seed));
      const ring: V[] = [];
      for (let j = 0; j < BP; j++) {
        // Subtle weathered concrete chipping jitter per vertex
        const chipR = (hash(tIdx * 71 + i * 19 + j * 7 + seed) - 0.5) * 0.14;
        const chipU = (hash(tIdx * 89 + i * 23 + j * 11 + seed) - 0.5) * 0.12;
        const [bx, by] = beamProfile[j];
        ring.push(
          add(
            add(pts[i].p, mul(right, (bx * scale + chipR))),
            mul(up, (by * scale + chipU)),
          ),
        );
      }
      rings.push(ring);
    }

    const segMax = trail.closed ? M : M - 1;
    for (let i = 0; i < segMax; i++) {
      const r0 = rings[i], r1 = rings[(i + 1) % M];
      const ai = pts[i].atomIdx;
      for (let j = 0; j < BP; j++) {
        const j1 = (j + 1) % BP;
        addStoneTri(r0[j], r1[j], r1[j1], pid, comp, ai);
        addStoneTri(r0[j], r1[j1], r0[j1], pid, comp, ai);
      }
    }
    // Cap open concrete beam ends cleanly
    if (!trail.closed) {
      for (const [r, flip, ai] of [[rings[0], true, pts[0].atomIdx], [rings[M - 1], false, pts[M - 1].atomIdx]] as const) {
        const ctr = r.reduce((acc, q) => add(acc, q), [0, 0, 0] as V);
        const cPt = mul(ctr, 1 / BP);
        for (let j = 0; j < BP; j++) {
          const j1 = (j + 1) % BP;
          if (flip) addStoneTri(cPt, r[j1], r[j], pid, comp, ai);
          else addStoneTri(cPt, r[j], r[j1], pid, comp, ai);
        }
      }
    }
  });

  // Also fill molecular rings with cracked mossy stone courtyard ledges!
  mol.rings.forEach((ring, rIdx) => {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3 || rAt.length > 8) return;
    const pid = pieceCursor++;
    const comp = mol.atoms[rAt[0]].componentIndex;
    let ctr: V = [0, 0, 0];
    for (const ai of rAt) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAt.length);
    const thick = 0.22;
    const topC = add(ctr, mul(viewY, thick));
    const botC = sub(ctr, mul(viewY, thick));
    for (let i = 0; i < rAt.length; i++) {
      const a = posOf(rAt[i]), b = posOf(rAt[(i + 1) % rAt.length]);
      const aT = add(a, mul(viewY, thick * (0.7 + 0.5 * hash(rIdx * 17 + i + seed))));
      const bT = add(b, mul(viewY, thick * (0.7 + 0.5 * hash(rIdx * 17 + ((i + 1) % rAt.length) + seed))));
      const aB = sub(a, mul(viewY, thick * 0.85));
      const bB = sub(b, mul(viewY, thick * 0.85));
      addStoneTri(topC, aT, bT, pid, comp, rAt[i]);
      addStoneTri(botC, bB, aB, pid, comp, rAt[i]);
    }
  });

  // =========================================================================
  // 2. DRAMATIC SPLINTERED DARK-BARK DEADWOOD STUMPS (`ss = 2`)
  // =========================================================================
  // Pick the highest / most prominent upward-facing ring/atom anchors for dramatic jagged tree stumps!
  const stumpCount = options.stumps ?? Math.min(5, Math.max(2, Math.round(mol.heavyAtomCount / 14)));
  const candidates = mol.atoms
    .filter((a) => visible[a.index])
    .map((a) => {
      const p = posOf(a.index);
      return { atom: a, p, yScore: dot(p, viewY) + 0.35 * hash(a.index * 19 + seed) };
    })
    .sort((a, b) => b.yScore - a.yScore);

  const chosenStumps: { p: V; comp: number; atomIdx: number }[] = [];
  for (const cand of candidates) {
    if (chosenStumps.length >= stumpCount) break;
    if (chosenStumps.some((q) => len(sub(q.p, cand.p)) < 2.6)) continue;
    chosenStumps.push({ p: cand.p, comp: cand.atom.componentIndex, atomIdx: cand.atom.index });
  }

  let highestPeakPos: V | null = null;
  let highestPeakY = -Infinity;

  chosenStumps.forEach((st, sIdx) => {
    const pid = pieceCursor++;
    const isHero = sIdx === 0;
    const hTotal = (isHero ? 3.2 : 1.7 + 1.2 * hash(sIdx * 31 + seed));
    const rBase = isHero ? 0.56 : 0.36 + 0.12 * hash(sIdx * 41 + seed);
    const tiltX = (hash(sIdx * 53 + seed) - 0.5) * 0.32;
    const tiltZ = (hash(sIdx * 67 + seed) - 0.5) * 0.32;
    const trunkAxis = norm(add(add(viewY, mul(viewX, tiltX)), mul(viewZ, tiltZ)));
    const [uAx, vAx] = basisFrom(trunkAxis);

    // Build gnarled bark trunk with jagged broken-wood splinters at the top!
    const segs = 12;
    const ringsN = 7;
    const baseV = P.length / 3;
    const topShardHeights: number[] = [];
    for (let j = 0; j < segs; j++) {
      // Dramatic splintered peaks (like lightning-split deadwood in Image 2!)
      const shard = (j % 4 === 0 ? 0.42 : j % 2 === 0 ? 0.16 : -0.18) + (hash(sIdx * 97 + j * 13 + seed) - 0.5) * 0.25;
      topShardHeights.push(shard);
    }

    for (let ri = 0; ri < ringsN; ri++) {
      const f = ri / (ringsN - 1);
      // Thick gnarled split deadwood trunk (stays stout rather than conical!) with dramatic splintered crown at f=1!
      const radScale = f === 0 ? 1.48 : f === 1 ? 0.68 : 1.0 - 0.24 * f;
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const barkRidge = 1 + 0.26 * Math.sin(ang * 5 + sIdx * 2 + f * 3) + 0.14 * Math.cos(ang * 9 - f * 4);
        const hLift = f * hTotal + (f > 0.58 ? Math.pow((f - 0.58) / 0.42, 1.35) * topShardHeights[jj] * hTotal * 0.52 : 0);
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(add(st.p, mul(trunkAxis, hLift - 0.35)), mul(radial, rBase * radScale * barkRidge));
        if (f === 1 && dot(pos, viewY) > highestPeakY) {
          highestPeakY = dot(pos, viewY);
          highestPeakPos = pos;
        }
        const nrm = norm(add(radial, mul(trunkAxis, f === 1 ? 0.45 : 0.08)));
        pushV(pos, nrm, trunkAxis, 2, f, jj / segs, pid, (1 - f) * 0.6, st.comp, st.atomIdx);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < ringsN - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = baseV + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    // Add a twin snapped splinter fork on the hero stump (just like the twin-pronged log in Image 2!)
    if (isHero) {
      const forkDir = norm(add(trunkAxis, mul(viewX, -0.45)));
      const [fu, fv] = basisFrom(forkDir);
      const fBase = P.length / 3;
      for (let ri = 0; ri < 5; ri++) {
        const f = ri / 4;
        const r = rBase * 0.55 * (1 - 0.68 * f);
        for (let j = 0; j <= 8; j++) {
          const ang = (j / 8) * Math.PI * 2;
          const radial = add(mul(fu, Math.cos(ang)), mul(fv, Math.sin(ang)));
          const pos = add(add(st.p, mul(forkDir, 0.35 + f * hTotal * 0.72)), mul(radial, r * (1 + 0.18 * Math.sin(ang * 4))));
          pushV(pos, radial, forkDir, 2, f, j / 8, pid, (1 - f) * 0.5, st.comp, st.atomIdx);
        }
      }
      for (let ri = 0; ri < 4; ri++) {
        for (let j = 0; j < 8; j++) {
          const a0 = fBase + ri * 9 + j;
          IDX.push(a0, a0 + 1, a0 + 9, a0 + 1, a0 + 10, a0 + 9);
        }
      }
    }
  });

  // =========================================================================
  // 3. LUSH 3D MOSS & FINE GRASS BLADES BLANKETING UPWARD LEDGES (`ss = 1`)
  // =========================================================================
  // Build area × upness-weighted CDF over the weathered stone ruin so lush moss & grass
  // blankets top ledges heavily while overhangs stay exposed weathered concrete/rock!
  const cdf = new Float64Array(ruinTris.length);
  let totalW = 0;
  for (let t = 0; t < ruinTris.length; t++) {
    const tr = ruinTris[t];
    // Strongly favor upward-facing & side ledges (`upness > -0.15`), sparse hanging tendrils underneath!
    const upWeight = tr.upness > -0.1 ? Math.pow(tr.upness + 0.35, 1.8) : 0.08;
    totalW += tr.area * upWeight;
    cdf[t] = totalW;
  }

  const pickRuinPt = (uRand: number, kSeed: number) => {
    let lo = 0, hi = ruinTris.length - 1;
    const target = uRand * totalW;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const tr = ruinTris[lo];
    let r1 = hash(kSeed * 31 + seed * 131), r2 = hash(kSeed * 47 + seed * 157);
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const r0 = 1 - r1 - r2;
    const pos: V = [
      tr.a[0] * r0 + tr.b[0] * r1 + tr.c[0] * r2,
      tr.a[1] * r0 + tr.b[1] * r1 + tr.c[1] * r2,
      tr.a[2] * r0 + tr.b[2] * r1 + tr.c[2] * r2,
    ];
    return { pos, n: tr.n, upness: tr.upness, comp: tr.comp, atomIdx: tr.atomIdx };
  };

  // Emit one curved 3D blade of grass / moss tuft (2-segment tapered double-sided blade = 10 verts, 6 tris)
  const emitBlade = (
    root: V, growDir: V, droopDir: V, length: number, width: number,
    ss: number, tone: number, pid: number, comp: number, atomIdx: number,
  ) => {
    const d0 = norm(growDir);
    const p1 = add(add(root, mul(d0, length * 0.52)), mul(droopDir, length * 0.14));
    const p2 = add(add(root, mul(d0, length * 0.94)), mul(droopDir, length * 0.44));
    const side = norm(cross(d0, Math.abs(d0[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0]));
    const bladeN = norm(cross(side, d0));
    const tan = norm(sub(p2, root));

    const l0 = add(root, mul(side, -width));
    const r0 = add(root, mul(side, width));
    const l1 = add(p1, mul(side, -width * 0.56));
    const r1 = add(p1, mul(side, width * 0.56));

    // Front & back faces so thin curved grass blades are visible from every angle!
    for (const sign of [1, -1]) {
      const nVec = mul(bladeN, sign);
      const b = P.length / 3;
      pushV(l0, nVec, tan, ss, 0.0, tone, pid, 0.65, comp, atomIdx);
      pushV(r0, nVec, tan, ss, 0.0, tone, pid, 0.65, comp, atomIdx);
      pushV(l1, nVec, tan, ss, 0.52, tone, pid, 0.28, comp, atomIdx);
      pushV(r1, nVec, tan, ss, 0.52, tone, pid, 0.28, comp, atomIdx);
      pushV(p2, nVec, tan, ss, 1.0, tone, pid, 0.04, comp, atomIdx);
      if (sign > 0) {
        IDX.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
      } else {
        IDX.push(b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3);
      }
    }
  };

  // Grow dense lush pillowy moss carpets & wild grass meadows (blanketing top ledges like Image 2!)
  const grassTarget = Math.min(22000, Math.max(9500, options.grassCount ?? Math.round(totalW * 95)));
  const nTufts = Math.round(grassTarget / 14);
  for (let c = 0; c < nTufts && ruinTris.length > 0; c++) {
    const sp = pickRuinPt((c + hash(c * 29 + seed)) / nTufts, c + 1000);
    const [uAx, vAx] = basisFrom(sp.n);
    const isTallGrass = hash(c * 43 + seed) > 0.45;
    const isHanging = sp.upness < -0.15;
    const bladesInTuft = isHanging ? 7 : 12 + Math.floor(hash(c * 59 + seed) * 7);
    const tuftTone = hash(c * 71 + seed);
    const pid = pieceCursor++;

    for (let b = 0; b < bladesInTuft; b++) {
      const ang = (b / bladesInTuft) * Math.PI * 2 + hash(c * 83 + b * 17 + seed) * 0.6;
      const spreadR = Math.sqrt(hash(c * 97 + b * 23 + seed)) * (isTallGrass ? 0.34 : 0.44);
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const root = add(add(sp.pos, mul(radial, spreadR)), mul(sp.n, -0.04));

      const splay = 0.26 + 0.72 * hash(c * 103 + b * 29 + seed);
      const growDir = isHanging
        ? norm(add(mul(viewY, -0.85), mul(radial, 0.55)))
        : norm(add(add(mul(viewY, 0.65), mul(sp.n, 0.48)), mul(radial, splay)));
      const droopDir = isHanging ? mul(viewY, -1) : norm(add(radial, mul(viewY, -0.45)));
      const bLen = isHanging
        ? 0.75 + 0.85 * hash(c * 113 + b + seed)
        : isTallGrass
          ? 0.62 + 0.68 * hash(c * 113 + b + seed)
          : 0.28 + 0.34 * hash(c * 127 + b + seed);
      const bWid = isTallGrass ? 0.032 : 0.044;
      emitBlade(root, growDir, droopDir, bLen, bWid, 1, tuftTone, pid, sp.comp, sp.atomIdx);
    }
  }

  // =========================================================================
  // 4. MINIATURE ORANGE-CAP FOREST MUSHROOM CLUSTERS (`ss = 3`)
  // =========================================================================
  const addMushroom = (origin: V, upDir: V, scale: number, pid: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(upDir);
    const segs = 10;
    const stemH = 0.34 * scale;
    const capR = 0.24 * scale;
    // Curved cream stalk (u = 0..0.45) -> flaring gills -> plump domed red-orange cap (u = 0.55..1.0)!
    const prof: { z: number; r: number; u: number; ao: number; bend: number }[] = [
      { z: -0.05 * scale, r: 0.065 * scale, u: 0.0, ao: 0.65, bend: 0 },
      { z: stemH * 0.55, r: 0.048 * scale, u: 0.22, ao: 0.30, bend: 0.04 * scale },
      { z: stemH, r: 0.052 * scale, u: 0.42, ao: 0.45, bend: 0.06 * scale },
      { z: stemH * 0.94, r: capR * 0.96, u: 0.50, ao: 0.55, bend: 0.06 * scale }, // pale underside gills
      { z: stemH * 1.04, r: capR * 1.05, u: 0.62, ao: 0.14, bend: 0.06 * scale }, // orange cap rim
      { z: stemH * 1.32, r: capR * 0.78, u: 0.82, ao: 0.05, bend: 0.06 * scale },
      { z: stemH * 1.52, r: capR * 0.32, u: 0.95, ao: 0.02, bend: 0.06 * scale },
      { z: stemH * 1.58, r: 0.01, u: 1.0, ao: 0.0, bend: 0.06 * scale },
    ];
    const baseV = P.length / 3;
    for (let ri = 0; ri < prof.length; ri++) {
      const pr = prof[ri];
      const ctr = add(add(origin, mul(wAx, pr.z)), mul(uAx, pr.bend));
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const wobble = ri >= 4 && ri <= 5 ? 1 + 0.08 * Math.sin(ang * 3 + pid) : 1;
        const pos = add(ctr, mul(radial, pr.r * wobble));
        const nrm = ri < 3 ? radial : ri === 3 ? mul(wAx, -1) : norm(add(mul(radial, 0.55), mul(wAx, 0.85)));
        pushV(pos, nrm, wAx, 3, pr.u, j / segs, pid, pr.ao, comp, atomIdx);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < prof.length - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = baseV + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  const nMushClusters = options.mushrooms ?? Math.min(12, Math.max(5, Math.round(mol.heavyAtomCount * 0.22)));
  const mushPts: V[] = [];
  for (let attempt = 0; attempt < nMushClusters * 6 && mushPts.length < nMushClusters && ruinTris.length > 0; attempt++) {
    const sp = pickRuinPt(hash(attempt * 37 + seed * 71), attempt + 5000);
    if (sp.upness < 0.25) continue;
    if (mushPts.some((q) => len(sub(q, sp.pos)) < 1.35)) continue;
    mushPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const clusterN = 2 + Math.floor(hash(attempt * 53 + seed) * 3); // 2 to 4 cute mushrooms huddled together!
    for (let m = 0; m < clusterN; m++) {
      const ang = (m / clusterN) * Math.PI * 2 + attempt;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const orig = add(sp.pos, mul(radial, m === 0 ? 0 : 0.16 + 0.14 * hash(attempt * 19 + m)));
      const upDir = norm(add(mul(viewY, 0.82), mul(radial, m === 0 ? 0.1 : 0.38)));
      const sc = m === 0 ? 1.15 : 0.62 + 0.42 * hash(attempt * 29 + m);
      addMushroom(orig, upDir, sc, pid, sp.comp, sp.atomIdx);
    }
  }

  // =========================================================================
  // 5. LUSH PINK / LAVENDER HEATHER WILDFLOWER PLUMES & WHITE STAR BLOOMS (`ss = 4`)
  // =========================================================================
  const nFlowerClusters = options.flowers ?? Math.min(34, Math.max(14, Math.round(mol.heavyAtomCount * 0.56)));
  for (let fc = 0; fc < nFlowerClusters && ruinTris.length > 0; fc++) {
    const sp = pickRuinPt(hash(fc * 43 + seed * 89), fc + 9000);
    if (sp.upness < 0.05) continue;
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const isWhiteTiny = hash(fc * 61 + seed) > 0.66;
    const tone = isWhiteTiny ? 0.92 : 0.15 + 0.45 * hash(fc * 73 + seed);

    const nSpikes = isWhiteTiny ? 8 : 7;
    for (let k = 0; k < nSpikes; k++) {
      const ang = (k / nSpikes) * Math.PI * 2 + hash(fc * 17 + k) * 0.8;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const baseP = add(sp.pos, mul(radial, 0.24 * hash(fc * 23 + k)));
      const stemDir = norm(add(mul(viewY, 0.62), mul(radial, 0.68)));
      const sLen = isWhiteTiny ? 0.56 + 0.34 * hash(fc * 31 + k) : 0.88 + 0.55 * hash(fc * 31 + k);

      // Rich feathery lavender-pink heather plumes & delicate white alpine blooms!
      const nFlorets = isWhiteTiny ? 5 : 10;
      for (let fl = 0; fl < nFlorets; fl++) {
        const f = isWhiteTiny ? 0.90 : 0.28 + (fl / nFlorets) * 0.72;
        const center = add(baseP, mul(stemDir, f * sLen));
        const pAng = fl * 2.39996 + k;
        const pDir = norm(add(mul(radial, Math.cos(pAng)), mul(cross(stemDir, radial), Math.sin(pAng))));
        const pLen = isWhiteTiny ? 0.15 : 0.22 * (1.2 - 0.5 * f);
        const pWid = isWhiteTiny ? 0.08 : 0.105;
        emitBlade(center, norm(add(pDir, mul(stemDir, 0.42))), mul(pDir, 0.4), pLen, pWid, 4, tone, pid, sp.comp, sp.atomIdx);
      }
    }
  }

  // =========================================================================
  // 6. THREE EXQUISITE SCULPTED MULTI-SPECIES 3D BUTTERFLIES (`ss = 5`)
  //    (Blue Morpho, Sunset Monarch & Orchid Swallowtail — perched & fluttering!)
  // =========================================================================
  const addBeautifulButterfly = (
    perchPos: V,
    fwdHint: V,
    scale: number,
    speciesIdx: number,
    wingSpread: number,
  ) => {
    // Encode species (0=Morpho, 1=Monarch, 2=Orchid Swallowtail) directly in pid % 3!
    const pid = pieceCursor + (3 - (pieceCursor % 3)) + (speciesIdx % 3);
    pieceCursor = pid + 3;

    const bFwd = norm(fwdHint);
    const bUp = norm(sub(viewY, mul(bFwd, dot(viewY, bFwd))));
    const bSide = norm(cross(bFwd, bUp));

    // Slender dark butterfly thorax & abdomen + tiny head
    const bodyBack = add(perchPos, mul(bFwd, -0.34 * scale));
    const bodyHead = add(perchPos, mul(bFwd, 0.28 * scale));
    emitBlade(bodyBack, bFwd, mul(bUp, -0.04), 0.64 * scale, 0.048 * scale, 5, 0.0, pid, 0, 0);

    // Smoothly sculpted organic 10-point scalloped forewing & 9-point rounded teardrop hindwing!
    for (const wingSign of [-1, 1]) {
      const pitch = wingSpread + (wingSign > 0 ? 0.08 : 0.22);
      const wOut = norm(add(mul(bSide, wingSign * Math.cos(pitch)), mul(bUp, Math.sin(pitch))));
      const wNorm = norm(cross(bFwd, mul(wOut, wingSign)));

      // Smooth curved butterfly wing contour helper: evaluates (fwd, out, camber) + (uRad, vSpan)
      const rootF = add(perchPos, mul(bFwd, 0.09 * scale));
      const foreCurve: [number, number, number, number][] = [
        // [fwdOff, outOff, uRad, vSpan] — smooth graceful sweeping arch to rounded apex & scalloped outer margin!
        [0.24, 0.14, 0.30, 0.96],
        [0.44, 0.42, 0.56, 0.98],
        [0.58, 0.78, 0.86, 0.96],
        [0.54, 1.06, 1.00, 0.86], // silky rounded forewing apex!
        [0.34, 1.08, 0.98, 0.70],
        [0.14, 0.96, 0.94, 0.56],
        [-0.04, 0.82, 0.86, 0.42],
        [-0.16, 0.60, 0.70, 0.28],
        [-0.18, 0.30, 0.40, 0.16],
        [-0.14, 0.08, 0.16, 0.08],
      ];

      const rootH = add(perchPos, mul(bFwd, -0.06 * scale));
      const hindCurve: [number, number, number, number][] = [
        // Rounded scalloped hindwing with delicate swallowtail curve!
        [0.04, 0.48, 0.56, 0.52],
        [-0.08, 0.76, 0.86, 0.42],
        [-0.26, 0.82, 0.96, 0.30],
        [-0.44, 0.72, 0.98, 0.20],
        [-0.58, 0.54, 0.96, 0.14], // graceful scalloped hindwing tip!
        [-0.62, 0.34, 0.84, 0.10],
        [-0.50, 0.18, 0.62, 0.06],
        [-0.32, 0.08, 0.34, 0.04],
      ];

      const emitCurvedWing = (origin: V, contour: [number, number, number, number][]) => {
        for (const sideS of [1, -1]) {
          const nBase = mul(wNorm, sideS);
          const midPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => {
            const camber = 0.08 * scale * Math.sin(uR * Math.PI);
            const pt = add(
              add(add(origin, mul(bFwd, fO * scale * 0.52)), mul(wOut, oO * scale * 0.52)),
              mul(wNorm, camber * wingSign),
            );
            return [pt, uR * 0.52, vS];
          });
          const rimPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => {
            const pt = add(add(origin, mul(bFwd, fO * scale)), mul(wOut, oO * scale));
            return [pt, uR, vS];
          });
          for (let i = 0; i < contour.length - 1; i++) {
            const [mA, muA, mvA] = midPts[i];
            const [mB, muB, mvB] = midPts[i + 1];
            const [rA, ruA, rvA] = rimPts[i];
            const [rB, ruB, rvB] = rimPts[i + 1];
            const i0 = pushV(origin, nBase, bFwd, 5, 0.04, 0.5, pid, 0.14, 0, 0);
            const imA = pushV(mA, nBase, bFwd, 5, muA, mvA, pid, 0.06, 0, 0);
            const imB = pushV(mB, nBase, bFwd, 5, muB, mvB, pid, 0.06, 0, 0);
            const irA = pushV(rA, nBase, bFwd, 5, ruA, rvA, pid, 0.02, 0, 0);
            const irB = pushV(rB, nBase, bFwd, 5, ruB, rvB, pid, 0.02, 0, 0);
            if (sideS * wingSign > 0) {
              IDX.push(i0, imA, imB, imA, irA, irB, imA, irB, imB);
            } else {
              IDX.push(i0, imB, imA, imA, irB, irA, imA, imB, irB);
            }
          }
        }
      };

      emitCurvedWing(rootF, foreCurve);
      emitCurvedWing(rootH, hindCurve);
    }

    // Delicate curled butterfly antennae
    for (const aSign of [-1, 1]) {
      const antDir = norm(add(add(mul(bFwd, 0.76), mul(bUp, 0.54)), mul(bSide, aSign * 0.34)));
      emitBlade(bodyHead, antDir, mul(bUp, 0.18), 0.30 * scale, 0.011 * scale, 5, 0.0, pid, 0, 0);
    }
  };

  if (options.butterfly !== false && highestPeakPos) {
    // Butterfly 1 (Sunset Monarch): perched right on top of the tallest splintered deadwood stump!
    addBeautifulButterfly(
      add(highestPeakPos, mul(viewY, 0.02)),
      add(mul(viewX, 0.72), mul(viewZ, 0.42)),
      1.18,
      1,
      0.55,
    );
    // Butterfly 2 (Electric Blue Morpho): fluttering gracefully above the opposite upper-left mossy ridge!
    const leftAnchor = candidates.find((c) => dot(sub(c.p, highestPeakPos!), viewX) < -2.2) ?? candidates[Math.min(2, candidates.length - 1)];
    if (leftAnchor) {
      addBeautifulButterfly(
        add(add(leftAnchor.p, mul(viewY, 2.35)), mul(viewZ, 0.55)),
        add(add(mul(viewX, -0.68), mul(viewY, 0.28)), mul(viewZ, 0.48)),
        1.05,
        0,
        0.38,
      );
    }
    // Butterfly 3 (Orchid Swallowtail): delicate smaller butterfly fluttering near the lower-right meadow!
    const rightAnchor = candidates.find((c) => len(sub(c.p, highestPeakPos!)) > 3.2 && c !== leftAnchor);
    if (rightAnchor) {
      addBeautifulButterfly(
        add(add(rightAnchor.p, mul(viewY, 1.55)), add(mul(viewX, 0.9), mul(viewZ, 0.65))),
        add(add(mul(viewX, 0.55), mul(viewY, -0.22)), mul(viewZ, 0.62)),
        0.92,
        2,
        0.46,
      );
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
