/**
 * Botanical Vine & Blooming Roses 3D Geometry Engine ("Floral Vine").
 *
 * Inspired by living floral botanical sculptures (`18069472`):
 *   - `ss = 0`: Slender dark-green organic twisting botanical vine stems & curling tendrils
 *   - `ss = 1`: Hundreds of real 3D curved V-folded botanical leaves growing phyllotactically along stems
 *   - `ss = 2`: Lush multi-layered 3D blooming roses (3 concentric whorls of cupped overlapping
 *               petals + tight rosebuds + green calyx sepals) blossoming at key molecular sites!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface BotanicalOptions {
  /** Base vine stem radius in Å (default 0.14). */
  stemRadius?: number;
  /** Leaf density multiplier along stems (default 1.0). */
  leafDensity?: number;
  /** Number of blooming 3D roses (default auto-scaled by molecule size). */
  roses?: number;
  /** Scale multiplier for roses & leaves (default 1.0). */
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
  const stemR = options.stemRadius ?? 0.14;
  const leafDensity = options.leafDensity ?? 1.0;
  const bloomScale = options.bloomScale ?? 1.0;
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
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, vVal, uVal, ss);
    EL.push(0.26, 0.56, 0.22, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Add a slender organic round botanical vine stem along a polyline. */
  const addVineTube = (
    pts: V[], r0: number, r1: number, segs: number, closed: boolean,
    pieceId: number, comp: number, atomIdx: number,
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
      const rad = (r0 * (1 - f) + r1 * f) * (1 + 0.08 * Math.sin(f * Math.PI * 10 + pieceId));
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[si], mul(radial, rad));
        pushV(pos, radial, tan, 0, f, j / segs, pieceId, 0.22, comp, atomIdx);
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

  /**
   * Add a graceful 3D curved botanical leaf with folded central midrib vein & gently arching tip!
   * Double-sided so translucent green leaves glow beautifully from every camera angle.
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

    // 4 lengthwise stations along the arching leaf spine: petiole base -> lower -> wide belly -> upper -> crisp tip
    const stations: { s: number; w: number; arch: number; vFold: number }[] = [
      { s: 0.0, w: 0.04, arch: 0.0, vFold: 0.0 },
      { s: 0.30, w: 0.85, arch: 0.10, vFold: 0.14 },
      { s: 0.62, w: 1.00, arch: 0.06, vFold: 0.12 },
      { s: 0.86, w: 0.48, arch: -0.06, vFold: 0.06 },
      { s: 1.00, w: 0.01, arch: -0.18, vFold: 0.0 },
    ];

    for (const faceS of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        const spine = add(add(origin, mul(fwd, st.s * length)), mul(up, st.arch * length));
        const halfW = st.w * width * 0.5;
        const lift = st.vFold * width;
        const pL = add(add(spine, mul(side, -halfW)), mul(up, lift));
        const pM = spine;
        const pR = add(add(spine, mul(side, halfW)), mul(up, lift));
        const nL = mul(norm(add(up, mul(side, 0.35))), faceS);
        const nM = mul(up, faceS);
        const nR = mul(norm(add(up, mul(side, -0.35))), faceS);
        const ao = (1 - st.s) * 0.35;
        pushV(pL, nL, fwd, 1, st.s, tone, pieceId, ao, comp, atomIdx);
        pushV(pM, nM, fwd, 1, st.s, tone * 0.6, pieceId, ao + 0.15, comp, atomIdx); // darker crisp midrib vein!
        pushV(pR, nR, fwd, 1, st.s, tone, pieceId, ao, comp, atomIdx);
      }
      for (let i = 0; i < stations.length - 1; i++) {
        const r0 = base + i * 3;
        const r1 = base + (i + 1) * 3;
        if (faceS > 0) {
          IDX.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
          IDX.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        } else {
          IDX.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
          IDX.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
        }
      }
    }
  };

  /**
   * Add a lush multi-layered 3D blooming Rose (3 concentric whorls of cupped, recurved
   * overlapping petals + tight velvet heart + green 5-sepal calyx cup underneath!).
   */
  const addBloomingRose = (
    center: V, faceDir: V, scale: number, isBud: boolean,
    pieceId: number, comp: number, atomIdx: number,
  ) => {
    const [uAx, vAx, wAx] = basisFrom(faceDir);

    // 1) 5 crisp green calyx sepals cradling the underside of the rose!
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + pieceId;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const sDir = norm(add(mul(rad, 0.85), mul(wAx, isBud ? 0.55 : -0.12)));
      addBotanicalLeaf(sub(center, mul(wAx, 0.08 * scale)), sDir, wAx, 0.62 * scale, 0.24 * scale, pieceId, 0.25, comp, atomIdx);
    }

    // 2) Concentric whorls of 3D BROAD, ROUNDED, CUPPED overlapping rose petals (zero star points!)
    //    Includes a tight coiled deep-crimson spiral rose heart so there is never an open pinhole!
    const whorls = isBud
      ? [
          { n: 4, r0: 0.015, tilt: 0.14, len: 0.36, wid: 0.36, curl: -0.28, whorlId: 0.02 },
          { n: 5, r0: 0.06, tilt: 0.30, len: 0.46, wid: 0.48, curl: -0.10, whorlId: 0.24 },
          { n: 6, r0: 0.12, tilt: 0.52, len: 0.56, wid: 0.58, curl: 0.14, whorlId: 0.58 },
        ]
      : [
          { n: 4, r0: 0.012, tilt: 0.12, len: 0.36, wid: 0.38, curl: -0.32, whorlId: 0.0 },  // tight coiled dark velvet rose heart!
          { n: 5, r0: 0.055, tilt: 0.32, len: 0.48, wid: 0.52, curl: -0.10, whorlId: 0.22 }, // inner cupped petals
          { n: 7, r0: 0.12, tilt: 0.62, len: 0.64, wid: 0.72, curl: 0.22, whorlId: 0.56 },   // broad lush mid petals
          { n: 8, r0: 0.18, tilt: 0.96, len: 0.78, wid: 0.88, curl: 0.48, whorlId: 0.88 },   // broad rounded recurved outer petals!
        ];

    const NU = 6; // 6 steps across petal width for silky rounded heart-shaped rose petals!
    const NV = 5; // 5 steps base -> softly rolled rose rim

    whorls.forEach((wh, wi) => {
      for (let k = 0; k < wh.n; k++) {
        const ang = (k / wh.n) * Math.PI * 2 + wi * 0.82 + hash(pieceId * 17 + k) * 0.15;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const tang = add(mul(uAx, -Math.sin(ang)), mul(vAx, Math.cos(ang)));
        const pOrigin = add(add(center, mul(rad, wh.r0 * scale)), mul(wAx, (wi === 0 ? 0.06 : wi * 0.02) * scale));

        const pLen = wh.len * scale * (0.94 + 0.12 * hash(pieceId * 31 + wi * 7 + k));
        const pWid = wh.wid * scale;
        const tilt = wh.tilt;

        // Precompute smooth broad rounded cupped 3D rose petal surface points
        const gridP: V[][] = [];
        const gridN: V[][] = [];
        for (let iv = 0; iv <= NV; iv++) {
          const fv = iv / NV; // 0 = rose base, 1 = broad rounded petal rim!
          const rowP: V[] = [];
          const rowN: V[] = [];
          // Broad, plump rounded rose-petal silhouette (widest near top fv=0.72, gently rounded lip at fv=1.0 — never a pointy star!)
          const widthEnv = Math.pow(Math.sin(Math.pow(fv, 0.52) * Math.PI * 0.82), 0.72) * (0.25 + 0.75 * Math.sin(fv * Math.PI * 0.76));
          // Outward angle opens smoothly and rolls gently outward at the petal rim (`curl`)
          const angOut = tilt * (0.48 + 0.62 * fv) + wh.curl * fv * fv;
          const upAmt = Math.cos(angOut);
          const radAmt = Math.sin(angOut);
          const spine = add(add(pOrigin, mul(wAx, fv * pLen * upAmt)), mul(rad, fv * pLen * radAmt));

          for (let iu = 0; iu <= NU; iu++) {
            const fu = (iu / NU) * 2 - 1; // -1 .. +1 across petal width
            // Rounded top-edge arc (shortens outer corners slightly so top rim forms a soft rose curve!)
            const topRound = 1 - 0.24 * fu * fu * fv * fv;
            // Deep romantic cupped bowl wrapping smoothly around the rose center!
            const cupIn = (1 - fu * fu) * 0.24 * pWid * Math.sin(fv * Math.PI * 0.92);
            // Delicate rolled lip curl back at the very top rim of outer petals
            const rimRoll = fv > 0.72 ? Math.pow((fv - 0.72) / 0.28, 2) * wh.curl * 0.22 * scale * (1 - 0.5 * fu * fu) : 0;
            const pt = add(
              add(
                add(pOrigin, mul(sub(spine, pOrigin), topRound)),
                mul(tang, fu * pWid * 0.5 * widthEnv),
              ),
              add(mul(rad, -cupIn * 0.45 + rimRoll), mul(wAx, -Math.abs(fu) * 0.05 * pLen * fv)),
            );
            const nrm = norm(add(add(mul(wAx, radAmt + 0.42), mul(rad, -upAmt + 0.22)), mul(tang, fu * 0.32)));
            rowP.push(pt);
            rowN.push(nrm);
          }
          gridP.push(rowP);
          gridN.push(rowN);
        }

        // Emit double-sided petal sheet so every curved rose petal glows inside & out!
        for (const sideS of [1, -1]) {
          const base = P.length / 3;
          for (let iv = 0; iv <= NV; iv++) {
            const fv = iv / NV;
            for (let iu = 0; iu <= NU; iu++) {
              const nrm = mul(gridN[iv][iu], sideS);
              // Inner whorl bases get deep velvet rose shadow (ao), outer rim tips glow luminous blush!
              const ao = (1 - wh.whorlId) * (1 - fv) * 0.85 + (1 - fv) * 0.25;
              const colorU = Math.min(1, wh.whorlId * 0.55 + fv * 0.58);
              pushV(gridP[iv][iu], nrm, tang, 2, colorU, wh.whorlId, pieceId, ao, comp, atomIdx);
            }
          }
          const stride = NU + 1;
          for (let iv = 0; iv < NV; iv++) {
            for (let iu = 0; iu < NU; iu++) {
              const a0 = base + iv * stride + iu;
              if (sideS > 0) {
                IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
              } else {
                IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
              }
            }
          }
        }
      }
    });
  };

  // =========================================================================
  // 1. SLENDER BOTANICAL VINE STEMS + PHYLLOTACTIC 3D CURVED LEAVES
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  let pieceCursor = 1;

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      // Isolated atom becomes a single blooming rose!
      const atom = mol.atoms[trail.atoms[0]];
      addBloomingRose(posOf(atom.index), viewZ, 1.15 * bloomScale, false, pid, comp, atom.index);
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

    // Slender living botanical vine stem
    const rStart = stemR * (trail.closed ? 0.95 : 1.05);
    const rEnd = stemR * (trail.closed ? 0.95 : 0.65);
    addVineTube(spine, rStart, rEnd, 8, trail.closed, pid, comp, trail.atoms[0]);

    // Grow lush dense spiral clusters of 3D curved pointed botanical leaves all along the stem!
    const leafStep = Math.max(1, Math.round(1.5 / leafDensity));
    for (let i = 1; i < spine.length - 1; i += leafStep) {
      const p = spine[i];
      const tan = norm(sub(spine[(i + 1) % spine.length], spine[(i - 1 + spine.length) % spine.length]));
      const [uAx, vAx] = basisFrom(tan);
      const leavesHere = hash(tIdx * 53 + i * 19 + seed) > 0.25 ? 2 : 1;
      for (let k = 0; k < leavesHere; k++) {
        const ang = i * 2.39996 + k * Math.PI + tIdx * 1.3 + seed;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const lDir = norm(add(mul(rad, 0.78), mul(tan, 0.45 + 0.25 * hash(i * 11 + k))));
        const lLen = (0.58 + 0.44 * hash(tIdx * 71 + i * 23 + k + seed)) * bloomScale;
        const lWid = lLen * (0.42 + 0.14 * hash(i * 31 + k));
        const tone = hash(tIdx * 41 + i * 7 + k + seed);
        addBotanicalLeaf(p, lDir, viewZ, lLen, lWid, pieceCursor++, tone, comp, trail.atoms[0]);
      }
    }

    // Cute curling vine tendril extending gracefully off long open tips!
    if (!trail.closed && nAt >= 3 && hash(tIdx * 29 + seed) > 0.35) {
      const tipP = spine[spine.length - 1];
      const tipT = norm(sub(tipP, spine[spine.length - 2]));
      const [uAx, vAx] = basisFrom(tipT);
      const tendril: V[] = [];
      for (let k = 0; k <= 10; k++) {
        const f = k / 10;
        const spiralA = f * Math.PI * 3.4;
        const spiralR = 0.26 * f * (1 - 0.35 * f);
        tendril.push(
          add(
            add(tipP, mul(tipT, f * 0.95)),
            add(mul(uAx, Math.cos(spiralA) * spiralR), mul(vAx, Math.sin(spiralA) * spiralR)),
          ),
        );
      }
      addVineTube(tendril, stemR * 0.55, stemR * 0.14, 6, false, pieceCursor++, comp, trail.atoms[nAt - 1]);
    }
  });

  // =========================================================================
  // 2. LUSH MULTI-LAYERED 3D BLOOMING ROSES AT HETEROATOMS & RING CENTERS!
  // =========================================================================
  const roseTarget = options.roses ?? Math.min(20, Math.max(6, Math.round(mol.heavyAtomCount * 0.34)));
  interface RoseAnchor { p: V; dir: V; isHero: boolean; comp: number; atomIdx: number }
  const anchors: RoseAnchor[] = [];

  // Ring centers make gorgeous balanced focal blooms!
  for (const ring of mol.rings) {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3) continue;
    let c: V = [0, 0, 0];
    for (const ai of rAt) c = add(c, posOf(ai));
    c = mul(c, 1 / rAt.length);
    anchors.push({ p: c, dir: viewZ, isHero: true, comp: mol.atoms[rAt[0]].componentIndex, atomIdx: rAt[0] });
  }
  // Heteroatoms & exposed peripheral atoms add organic blooming rose clusters & rosebuds!
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    const isHet = a.role === 'hetero';
    const outDir = norm(add(mul(viewZ, 0.72), norm(p)));
    anchors.push({ p, dir: outDir, isHero: isHet, comp: a.componentIndex, atomIdx: a.index });
  }
  // Prioritize hero ring/heteroatom positions with deterministic shuffle
  anchors.sort((a, b) => (b.isHero ? 1 : 0) - (a.isHero ? 1 : 0) + (hash(a.atomIdx * 19 + seed) - 0.5) * 0.8);

  const placedRoses: V[] = [];
  for (const anc of anchors) {
    if (placedRoses.length >= roseTarget) break;
    if (placedRoses.some((q) => len(sub(q, anc.p)) < 1.65)) continue;
    placedRoses.push(anc.p);
    const isBud = placedRoses.length > Math.ceil(roseTarget * 0.65);
    const sc = (isBud ? 0.88 : 1.05 + 0.35 * hash(placedRoses.length * 37 + seed)) * bloomScale;
    // Gently tilt each rose toward the viewer so its spiral crimson-to-blush petals read clearly!
    const tiltDir = norm(
      add(
        mul(viewZ, 0.76),
        [(hash(placedRoses.length * 13 + seed) - 0.5) * 0.6, (hash(placedRoses.length * 29 + seed) - 0.5) * 0.6, 0.25],
      ),
    );
    addBloomingRose(anc.p, tiltDir, sc, isBud, pieceCursor++, anc.comp, anc.atomIdx);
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
