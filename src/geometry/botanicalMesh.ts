/**
 * Photorealistic Botanical Vine & Garden Roses 3D Sculpture Engine ("Floral Vine").
 *
 * Crafted for Cinema4D / Octane botanical macro photography realism:
 *   - `ss = 0`: Tapered woody-green thorny rose canes with delicate curved rose thorns
 *               & graceful spiral-curling botanical tendrils (zero blunt chopped ends!)
 *   - `ss = 1`: High-detail compound rose leaflets (arching serrated oval leaves with true
 *               recomputed 3D curved normals, folded central midribs & petiole stems!)
 *   - `ss = 2`: Luxurious 5-whorl cupped Garden Roses & furled pointed Rosebuds with deeply
 *               curled recurved petal lips, ruffled organic edges & true recomputed 3D normals
 *   - `ss = 3`: Delicate 3D golden-pollen stamen crowns nestled inside open rose hearts
 *   - `ss = 4`: Airy sprigs of tiny crisp ivory-white baby's-breath (Gypsophila) micro-blossoms
 *               for true florist macro-photography depth and scale!
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface BotanicalOptions {
  /** Base vine stem radius in Å (default 0.13). */
  stemRadius?: number;
  /** Leaf density multiplier along stems (default 1.15). */
  leafDensity?: number;
  /** Number of blooming 3D garden roses (default auto-scaled by molecule size). */
  roses?: number;
  /** Scale multiplier for roses & leaves (default 1.05). */
  bloomScale?: number;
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

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

export function buildBotanicalMesh(mol: Molecule, options: BotanicalOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const stemR = options.stemRadius ?? 0.13;
  const leafDensity = options.leafDensity ?? 1.15;
  const bloomScale = options.bloomScale ?? 1.05;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  let molCenter: V = [0, 0, 0];
  let visCount = 0;
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    molCenter = add(molCenter, posOf(a.index));
    visCount++;
  }
  if (visCount > 0) molCenter = mul(molCenter, 1 / visCount);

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
    pieceId: number, ao: number, aux: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, aux, uVal, vVal);
    EL.push(0.24, 0.56, 0.20, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Recompute smooth true 3D vertex normals over a vertex/triangle subrange so curved petals & leaves shade silkily! */
  const recomputeNormals = (vStart: number, vCount: number, triStart: number) => {
    const acc = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - vStart;
        if (li >= 0 && li < vCount) {
          acc[3 * li] += cx; acc[3 * li + 1] += cy; acc[3 * li + 2] += cz;
        }
      }
    }
    for (let li = 0; li < vCount; li++) {
      const l = Math.hypot(acc[3 * li], acc[3 * li + 1], acc[3 * li + 2]);
      if (l > 1e-6) {
        N[3 * (vStart + li)] = acc[3 * li] / l;
        N[3 * (vStart + li) + 1] = acc[3 * li + 1] / l;
        N[3 * (vStart + li) + 2] = acc[3 * li + 2] / l;
      }
    }
  };

  /** Slender woody-green rose cane tube with organic nodal swell & closed tapered ends (`ss = 0`). */
  const addVineTube = (
    pts: V[], r0: number, r1: number, segs: number, closed: boolean,
    pieceId: number, comp: number, atomIdx: number, taperEnd = false,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    const ringCount = closed ? M + 1 : M;
    for (let ri = 0; ri < ringCount; ri++) {
      const si = ri % M;
      const f = si / Math.max(1, M - 1);
      const prev = closed ? pts[(si - 1 + M) % M] : pts[Math.max(0, si - 1)];
      const nxt = closed ? pts[(si + 1) % M] : pts[Math.min(M - 1, si + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      let rad = (r0 * (1 - f) + r1 * f) * (1 + 0.09 * Math.sin(f * Math.PI * 10 + pieceId));
      if (taperEnd && !closed && (si === M - 1 || si === 0)) rad = 0.010;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[si], mul(radial, rad));
        pushV(pos, radial, tan, 0, f, j / segs, pieceId, 0.24, 0, comp, atomIdx);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < ringCount - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /** Delicate curved crimson-brown rose thorn (`ss = 0`, `aux = 1.0` triggers thorn hue!). */
  const addRoseThorn = (root: V, outDir: V, backDir: V, scale: number, pieceId: number, comp: number, atomIdx: number) => {
    const d0 = norm(outDir);
    const b0 = norm(backDir);
    const side = norm(cross(d0, b0));
    const tip = add(add(root, mul(d0, 0.22 * scale)), mul(b0, 0.08 * scale));
    const rF = add(root, mul(b0, -0.055 * scale));
    const rB = add(root, mul(b0, 0.075 * scale));
    const rL = add(root, mul(side, -0.036 * scale));
    const rR = add(root, mul(side, 0.036 * scale));
    const faces: [V, V, V][] = [
      [rF, rR, tip], [rR, rB, tip], [rB, rL, tip], [rL, rF, tip],
    ];
    for (const [a, b, c] of faces) {
      const fn = norm(cross(sub(b, a), sub(c, a)));
      const i0 = pushV(a, fn, d0, 0, 0.0, 0.5, pieceId, 0.35, 1.0, comp, atomIdx);
      const i1 = pushV(b, fn, d0, 0, 0.0, 0.5, pieceId, 0.35, 1.0, comp, atomIdx);
      const i2 = pushV(c, fn, d0, 0, 1.0, 0.5, pieceId, 0.05, 1.0, comp, atomIdx);
      IDX.push(i0, i1, i2);
    }
  };

  /**
   * High-detail curved, gently serrated botanical Rose Leaflet (`ss = 1`) with 7 lengthwise
   * stations × 5 across stations, V-folded central midrib, natural downward arch, and
   * recomputed true 3D smooth normals!
   */
  const addBotanicalLeaf = (
    origin: V, leafDir: V, upHint: V, length: number, width: number,
    pieceId: number, tone: number, comp: number, atomIdx: number,
  ) => {
    const fwd = norm(leafDir);
    let side = cross(fwd, upHint);
    if (len(side) < 0.1) side = cross(fwd, [0, 1, 0]);
    if (len(side) < 0.1) side = cross(fwd, [1, 0, 0]);
    side = norm(side);
    const up = norm(cross(side, fwd));

    const NS = 7; // lengthwise
    const NW = 4; // 5 verts across: left edge -> left blade -> midrib -> right blade -> right edge
    const stride = NW + 1;
    const twist = (hash(pieceId * 23 + seed) - 0.5) * 0.42;

    for (const faceS of [1, -1]) {
      const vStart = P.length / 3;
      const triStart = IDX.length;
      for (let i = 0; i <= NS; i++) {
        const s = i / NS;
        // Realistic ovate-acuminate rose leaf silhouette with subtle organic edge serration!
        const baseEnv = Math.pow(Math.sin(Math.pow(s, 0.68) * Math.PI), 0.78);
        const serrate = s > 0.12 && s < 0.92 ? 1 + 0.065 * Math.sin(s * Math.PI * 12) : 1;
        const halfW = width * 0.5 * Math.max(0.012, baseEnv * serrate);
        // Graceful botanical arch: lifts slightly out of petiole, then droops organically at acuminate tip
        const arch = (Math.sin(s * Math.PI * 0.85) * 0.13 - s * s * 0.24) * length;
        const spine = add(add(origin, mul(fwd, s * length)), mul(up, arch));

        const twA = twist * s;
        const sVec = add(mul(side, Math.cos(twA)), mul(up, Math.sin(twA)));
        const uVec = add(mul(up, Math.cos(twA)), mul(side, -Math.sin(twA)));

        for (let j = 0; j <= NW; j++) {
          const v = j / NW; // 0..1 across width (0.5 = central midrib vein!)
          const x = (v - 0.5) * 2; // -1..1
          const ax = Math.abs(x);
          // V-folded rose leaf cross-section with soft convex camber on each blade half
          const vFold = (ax * 0.18 + Math.sin(ax * Math.PI) * 0.04) * width * Math.sin(s * Math.PI * 0.92);
          const pos = add(add(spine, mul(sVec, x * halfW)), mul(uVec, vFold + faceS * 0.004));
          const ao = (1 - s) * 0.42 + (1 - ax) * 0.10;
          // Store v in surf.z (s.across) so GLSL draws crisp botanical midrib + feathered lateral leaf veins!
          pushV(pos, mul(uVec, faceS), fwd, 1, s, v, pieceId, ao, tone, comp, atomIdx);
        }
      }
      for (let i = 0; i < NS; i++) {
        for (let j = 0; j < NW; j++) {
          const a0 = vStart + i * stride + j;
          if (faceS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
      recomputeNormals(vStart, (NS + 1) * stride, triStart);
    }
  };

  /** Add a realistic compound trifoliate rose leaf spray (1 central terminal leaflet + 2 lateral leaflets!). */
  const addCompoundRoseLeaf = (
    origin: V, shootDir: V, upHint: V, scale: number, pieceId: number, tone: number, comp: number, atomIdx: number,
  ) => {
    const fwd = norm(shootDir);
    let side = cross(fwd, upHint);
    if (len(side) < 0.1) side = cross(fwd, viewY);
    side = norm(side);
    // Slender petiole stem
    const petioleEnd = add(origin, mul(fwd, 0.24 * scale));
    addVineTube([origin, petioleEnd], 0.022 * scale, 0.015 * scale, 5, false, pieceId, comp, atomIdx, false);
    // Terminal larger leaflet
    addBotanicalLeaf(petioleEnd, fwd, upHint, 0.72 * scale, 0.40 * scale, pieceId, tone, comp, atomIdx);
    // Two flanking smaller leaflets
    const midPet = add(origin, mul(fwd, 0.13 * scale));
    for (const sgn of [-1, 1]) {
      const latDir = norm(add(mul(fwd, 0.56), mul(side, sgn * 0.82)));
      addBotanicalLeaf(midPet, latDir, upHint, 0.52 * scale, 0.30 * scale, pieceId + (sgn > 0 ? 1 : 2), tone, comp, atomIdx);
    }
  };

  /** Airy florist sprig of tiny crisp white Baby's-Breath (Gypsophila) micro-florets (`ss = 4`)! */
  const addBabysBreathSprig = (origin: V, outDir: V, scale: number, pieceId: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(outDir);
    const nStems = 5;
    for (let k = 0; k < nStems; k++) {
      const ang = (k / nStems) * Math.PI * 2 + pieceId;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const sLen = (0.58 + 0.42 * hash(pieceId * 29 + k + seed)) * scale;
      const tip = add(add(origin, mul(wAx, sLen * 0.78)), mul(rad, sLen * 0.62));
      const mid = add(mul(add(origin, tip), 0.5), mul(rad, 0.10 * scale));
      addVineTube([origin, mid, tip], 0.012 * scale, 0.008 * scale, 4, false, pieceId + k, comp, atomIdx, false);

      // Tiny 5-petal star micro-blossom perched at the delicate stem tip!
      const [fu, fv] = basisFrom(norm(add(sub(tip, origin), mul(viewZ, 0.6))));
      const fFace = norm(add(sub(tip, origin), mul(viewZ, 0.6)));
      const pR = (0.11 + 0.05 * hash(pieceId * 43 + k)) * scale;
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + k;
        const pd = add(mul(fu, Math.cos(pa)), mul(fv, Math.sin(pa)));
        const ps = norm(cross(fFace, pd));
        const b = P.length / 3;
        const p0 = tip;
        const p1 = add(add(tip, mul(pd, pR * 0.55)), add(mul(ps, -pR * 0.36), mul(fFace, pR * 0.16)));
        const p2 = add(add(tip, mul(pd, pR * 0.55)), add(mul(ps, pR * 0.36), mul(fFace, pR * 0.16)));
        const p3 = add(add(tip, mul(pd, pR)), mul(fFace, pR * 0.10));
        pushV(p0, fFace, pd, 4, 0.0, 0.5, pieceId + k, 0.25, 0, comp, atomIdx);
        pushV(p1, fFace, pd, 4, 0.55, 0.0, pieceId + k, 0.08, 0, comp, atomIdx);
        pushV(p2, fFace, pd, 4, 0.55, 1.0, pieceId + k, 0.08, 0, comp, atomIdx);
        pushV(p3, fFace, pd, 4, 1.0, 0.5, pieceId + k, 0.02, 0, comp, atomIdx);
        IDX.push(b, b + 1, b + 3, b, b + 3, b + 2, b, b + 3, b + 1, b, b + 2, b + 3);
      }
    }
  };

  /**
   * Luxurious Photorealistic 5-Whorl Cupped Garden Rose (`ss = 2`) with:
   *  - 5 cradling veined green calyx sepals underneath
   *  - Deep tightly-coiled velvet heart + 5 overlapping cupped whorls with softly ruffled & recurved lips
   *  - Recomputed true smooth 3D petal normals for velvety Octane petal light wrap!
   *  - Delicate golden stamen crown (`ss = 3`) peeking subtly from fully bloomed garden roses!
   */
  const addBloomingRose = (
    center: V, faceDir: V, scale: number, isBud: boolean,
    pieceId: number, comp: number, atomIdx: number,
  ) => {
    const [uAx, vAx, wAx] = basisFrom(faceDir);

    // 1. 5 crisp dark-green calyx sepals embracing the base of the rose
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + pieceId;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const sDir = norm(add(mul(rad, isBud ? 0.55 : 0.90), mul(wAx, isBud ? 0.82 : -0.18)));
      addBotanicalLeaf(sub(center, mul(wAx, 0.10 * scale)), sDir, wAx, 0.66 * scale, 0.22 * scale, pieceId, 0.18, comp, atomIdx);
    }

    // 2. Golden stamen crown tucked deep in the heart of open garden roses (`ss = 3`)
    if (!isBud) {
      for (let st = 0; st < 12; st++) {
        const ang = (st / 12) * Math.PI * 2 + pieceId;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const rOff = (0.04 + 0.05 * hash(pieceId * 17 + st)) * scale;
        const tip = add(add(center, mul(rad, rOff)), mul(wAx, (0.20 + 0.06 * hash(pieceId * 31 + st)) * scale));
        const side = norm(cross(wAx, rad));
        const rB = 0.032 * scale;
        const b = P.length / 3;
        pushV(add(tip, mul(rad, -rB)), wAx, rad, 3, 1.0, 0.5, pieceId, 0.05, 0, comp, atomIdx);
        pushV(add(tip, mul(side, rB)), wAx, rad, 3, 1.0, 0.5, pieceId, 0.05, 0, comp, atomIdx);
        pushV(add(tip, mul(rad, rB)), wAx, rad, 3, 1.0, 0.5, pieceId, 0.05, 0, comp, atomIdx);
        pushV(add(tip, mul(side, -rB)), wAx, rad, 3, 1.0, 0.5, pieceId, 0.05, 0, comp, atomIdx);
        pushV(add(tip, mul(wAx, rB * 1.1)), wAx, rad, 3, 1.0, 0.5, pieceId, 0.0, 0, comp, atomIdx);
        IDX.push(b, b + 1, b + 4, b + 1, b + 2, b + 4, b + 2, b + 3, b + 4, b + 3, b, b + 4);
      }
    }

    // 3. 5 lush concentric whorls of BROAD, ROUNDED, DEEPLY CUPPED English Garden Rose petals (ZERO spiky points!)
    const whorls = isBud
      ? [
          { n: 4, r0: 0.014, tilt: 0.10, len: 0.40, wid: 0.44, curl: -0.34, whorlId: 0.02, ruffle: 0.015 },
          { n: 5, r0: 0.055, tilt: 0.24, len: 0.50, wid: 0.58, curl: -0.10, whorlId: 0.26, ruffle: 0.022 },
          { n: 6, r0: 0.11, tilt: 0.44, len: 0.58, wid: 0.72, curl: 0.18, whorlId: 0.62, ruffle: 0.030 },
        ]
      : [
          { n: 4, r0: 0.018, tilt: 0.10, len: 0.36, wid: 0.42, curl: -0.32, whorlId: 0.00, ruffle: 0.015 },
          { n: 5, r0: 0.055, tilt: 0.26, len: 0.48, wid: 0.60, curl: -0.06, whorlId: 0.20, ruffle: 0.022 },
          { n: 7, r0: 0.105, tilt: 0.48, len: 0.62, wid: 0.80, curl: 0.26, whorlId: 0.46, ruffle: 0.032 },
          { n: 8, r0: 0.16, tilt: 0.74, len: 0.74, wid: 0.96, curl: 0.54, whorlId: 0.72, ruffle: 0.040 },
          { n: 9, r0: 0.21, tilt: 1.02, len: 0.82, wid: 1.08, curl: 0.80, whorlId: 0.96, ruffle: 0.048 },
        ];

    const NU = 8; // silky high-res width curve
    const NV = 6; // silky curved petal base -> softly rolled rounded rose rim

    whorls.forEach((wh, wi) => {
      for (let k = 0; k < wh.n; k++) {
        const ang = (k / wh.n) * Math.PI * 2 + wi * 1.18 + hash(pieceId * 17 + wi * 13 + k) * 0.22;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const tang = add(mul(uAx, -Math.sin(ang)), mul(vAx, Math.cos(ang)));
        const pOrigin = add(add(center, mul(rad, wh.r0 * scale)), mul(wAx, (wi === 0 ? 0.05 : wi * 0.015) * scale));

        const pLen = wh.len * scale * (0.94 + 0.12 * hash(pieceId * 31 + wi * 7 + k));
        const pWid = wh.wid * scale;
        const tilt = wh.tilt;
        const ph = hash(pieceId * 53 + wi * 11 + k) * Math.PI * 2;

        const gridP: V[][] = [];
        for (let iv = 0; iv <= NV; iv++) {
          const fv = iv / NV;
          const rowP: V[] = [];
          // True broad semicircular English Garden Rose petal: narrow base -> wide lush belly -> soft round top margin!
          const widthEnv = Math.pow(Math.sin(Math.pow(fv, 0.46) * Math.PI * 0.90), 0.52);
          const angOut = tilt * (0.40 + 0.60 * fv) + wh.curl * fv * fv * 0.68;
          const upAmt = Math.cos(angOut);
          const radAmt = Math.sin(angOut);
          const spine = add(add(pOrigin, mul(wAx, fv * pLen * upAmt)), mul(rad, fv * pLen * radAmt));

          for (let iu = 0; iu <= NU; iu++) {
            const fu = (iu / NU) * 2 - 1; // -1..+1
            // Smooth round top arc (broad full shoulders, zero pointed beak at fu=0!)
            const capCurve = 1 - 0.16 * fu * fu * fv;
            // Deep velvety cupped wrap around rose center
            const cupIn = (1 - fu * fu) * 0.34 * pWid * Math.sin(fv * Math.PI * 0.88);
            // Smooth uniform recurved lip rolling outward evenly across the whole rounded top edge (shoulders curl gracefully!)
            const rimRoll = fv > 0.62 ? Math.pow((fv - 0.62) / 0.38, 2) * wh.curl * 0.24 * scale * (0.75 + 0.35 * fu * fu) : 0;
            const ruffle = Math.sin(fu * Math.PI * 1.6 + ph) * wh.ruffle * scale * fv * fv;
            const pt = add(
              add(
                add(pOrigin, mul(sub(spine, pOrigin), capCurve)),
                mul(tang, fu * pWid * 0.5 * widthEnv),
              ),
              add(mul(rad, -cupIn * 0.50 + rimRoll + ruffle), mul(wAx, -Math.abs(fu) * 0.03 * pLen * fv)),
            );
            rowP.push(pt);
          }
          gridP.push(rowP);
        }

        // Emit front & back sheets with TRUE RECOMPUTED smooth 3D normals so every cupped petal catches silky light!
        for (const sideS of [1, -1]) {
          const vStart = P.length / 3;
          const triStart = IDX.length;
          for (let iv = 0; iv <= NV; iv++) {
            const fv = iv / NV;
            for (let iu = 0; iu <= NU; iu++) {
              const fu = iu / NU;
              // Strong deep crimson-velvet shadow inside inner rose folds (`ao`), luminous sunlit outer rims!
              const ao = Math.min(0.95, (1 - wh.whorlId) * (1 - fv * 0.72) * 0.88 + (1 - fv) * 0.38);
              const colorU = Math.min(1, wh.whorlId * 0.48 + fv * 0.62);
              pushV(gridP[iv][iu], mul(wAx, sideS), tang, 2, colorU, fu, pieceId, ao, wh.whorlId, comp, atomIdx);
            }
          }
          const stride = NU + 1;
          for (let iv = 0; iv < NV; iv++) {
            for (let iu = 0; iu < NU; iu++) {
              const a0 = vStart + iv * stride + iu;
              if (sideS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
              else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
            }
          }
          recomputeNormals(vStart, (NV + 1) * stride, triStart);
        }
      }
    });
  };

  // =========================================================================
  // 1. SLENDER THORNY BOTANICAL VINE CANES + COMPOUND ROSE LEAVES + TENDRILS
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  let pieceCursor = 1;

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      const atom = mol.atoms[trail.atoms[0]];
      addBloomingRose(posOf(atom.index), viewZ, 1.18 * bloomScale, false, pid, comp, atom.index);
      return;
    }

    const ctrl = trail.atoms.map(posOf);
    const nSegs = trail.closed ? nAt : nAt - 1;
    const SUB = 5;
    const getCtrl = (i: number): V => {
      if (trail.closed) return ctrl[((i % nAt) + nAt) % nAt];
      if (i < 0) return add(ctrl[0], sub(ctrl[0], ctrl[1]));
      if (i >= nAt) return add(ctrl[nAt - 1], sub(ctrl[nAt - 1], ctrl[nAt - 2]));
      return ctrl[i];
    };

    const spine: V[] = [];
    const totalS = nSegs * SUB;
    for (let s = 0; s <= (trail.closed ? totalS - 1 : totalS); s++) {
      const seg = Math.min(nSegs - 1, Math.floor(s / SUB));
      const f = s === totalS && !trail.closed ? 1 : (s - seg * SUB) / SUB;
      spine.push(catmullRom(getCtrl(seg - 1), getCtrl(seg), getCtrl(seg + 1), getCtrl(seg + 2), f));
    }

    // Tapered organic rose cane (zero blunt chopped ends!)
    const rStart = stemR * (trail.closed ? 0.92 : 1.0);
    const rEnd = stemR * (trail.closed ? 0.92 : 0.45);
    addVineTube(spine, rStart, rEnd, 8, trail.closed, pid, comp, trail.atoms[0], !trail.closed);

    // Grow compound trifoliate rose leaves, solitary arching leaves & delicate rose thorns along the cane!
    const leafStep = Math.max(1, Math.round(1.9 / leafDensity));
    for (let i = 1; i < spine.length - 1; i += leafStep) {
      const p = spine[i];
      const tan = norm(sub(spine[(i + 1) % spine.length], spine[(i - 1 + spine.length) % spine.length]));
      const [uAx, vAx] = basisFrom(tan);
      const ang = i * 2.39996 + tIdx * 1.3 + seed;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const lDir = norm(add(mul(rad, 0.80), mul(tan, 0.42 + 0.22 * hash(i * 11 + tIdx))));
      const tone = hash(tIdx * 41 + i * 7 + seed);
      const sc = (0.82 + 0.42 * hash(tIdx * 71 + i * 23 + seed)) * bloomScale;

      if (hash(tIdx * 53 + i * 19 + seed) > 0.36) {
        addCompoundRoseLeaf(p, lDir, viewZ, sc, pieceCursor, tone, comp, trail.atoms[0]);
        pieceCursor += 3;
      } else {
        addBotanicalLeaf(p, lDir, viewZ, 0.72 * sc, 0.40 * sc, pieceCursor++, tone, comp, trail.atoms[0]);
      }

      // Delicate rose thorns along cane internodes
      if (i % 4 === 0) {
        const thRad = add(mul(uAx, Math.cos(ang + 2.1)), mul(vAx, Math.sin(ang + 2.1)));
        addRoseThorn(add(p, mul(thRad, stemR * 0.75)), thRad, mul(tan, -1), 0.95, pieceCursor++, comp, trail.atoms[0]);
      }
    }

    // Graceful spiral-curling botanical vine tendril OR tiny bud shoot at EVERY open tip (zero bare ends!)
    if (!trail.closed && nAt >= 2) {
      const tipP = spine[spine.length - 1];
      const tipT = norm(sub(tipP, spine[spine.length - 2]));
      const [uAx, vAx] = basisFrom(tipT);
      const tendril: V[] = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12;
        const spiralA = f * Math.PI * 3.8;
        const spiralR = 0.24 * f * (1 - 0.32 * f);
        tendril.push(
          add(
            add(tipP, mul(tipT, f * 0.92)),
            add(mul(uAx, Math.cos(spiralA) * spiralR), mul(vAx, Math.sin(spiralA) * spiralR)),
          ),
        );
      }
      addVineTube(tendril, stemR * 0.44, stemR * 0.10, 6, false, pieceCursor++, comp, trail.atoms[nAt - 1], true);
    }
  });

  // =========================================================================
  // 2. LUXURIOUS 5-WHORL GARDEN ROSES, FURLED BUDS & AIRY BABY'S-BREATH SPRIGS!
  // =========================================================================
  const roseTarget = options.roses ?? Math.min(18, Math.max(6, Math.round(mol.heavyAtomCount * 0.30)));
  interface RoseAnchor { p: V; dir: V; isHero: boolean; comp: number; atomIdx: number }
  const anchors: RoseAnchor[] = [];

  for (const ring of mol.rings) {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3) continue;
    let c: V = [0, 0, 0];
    for (const ai of rAt) c = add(c, posOf(ai));
    c = mul(c, 1 / rAt.length);
    anchors.push({ p: c, dir: viewZ, isHero: true, comp: mol.atoms[rAt[0]].componentIndex, atomIdx: rAt[0] });
  }
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    const outDir = norm(add(mul(viewZ, 0.74), norm(sub(p, molCenter))));
    anchors.push({ p, dir: outDir, isHero: a.role === 'hetero', comp: a.componentIndex, atomIdx: a.index });
  }
  anchors.sort((a, b) => (b.isHero ? 1 : 0) - (a.isHero ? 1 : 0) + (hash(a.atomIdx * 19 + seed) - 0.5) * 0.8);

  const placedRoses: V[] = [];
  for (const anc of anchors) {
    if (placedRoses.length >= roseTarget) break;
    if (placedRoses.some((q) => len(sub(q, anc.p)) < 1.85)) continue;
    placedRoses.push(anc.p);
    const isBud = placedRoses.length > Math.ceil(roseTarget * 0.62);
    const sc = (isBud ? 0.82 : 1.02 + 0.34 * hash(placedRoses.length * 37 + seed)) * bloomScale;
    const tiltDir = norm(
      add(
        mul(viewZ, 0.92),
        add(
          mul(viewX, (hash(placedRoses.length * 13 + seed) - 0.5) * 0.48),
          mul(viewY, (hash(placedRoses.length * 29 + seed) - 0.5) * 0.48),
        ),
      ),
    );
    addBloomingRose(anc.p, tiltDir, sc, isBud, pieceCursor++, anc.comp, anc.atomIdx);

    // Tuck an airy sprig of white Baby's-Breath beside every second hero rose for luxury florist macro depth!
    if (!isBud && placedRoses.length % 2 === 1) {
      const bOut = norm(add(sub(anc.p, molCenter), mul(viewY, 0.4)));
      addBabysBreathSprig(add(anc.p, mul(bOut, 0.35 * sc)), bOut, sc * 1.08, pieceCursor, anc.comp, anc.atomIdx);
      pieceCursor += 6;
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
