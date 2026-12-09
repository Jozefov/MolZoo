/**
 * Authentic 3D Slovak Folk Ornament ("Slovak Folk" — Slovenský ľudový ornament).
 *
 * Crafted with deep respect for Slovak polychrome folk painting traditions
 * (Vajnory, Modra majolika, Detva, Piešťany & traditional ethnographic plates like Plate IX):
 *   - `ss = 0`: Flowing calligraphic painted vine ribbons with curling S-scroll tendrils
 *   - `ss = 1`: 3D sculpted wide-blooming Slovak folk tulips (sweeping red outer flame petals,
 *               golden dotted scalloped collar cheeks, cobalt-blue heart petal, serrated green
 *               embracing plumes & floating triplet folk dot sprays)
 *   - `ss = 2`: 3D layered plump scalloped folk roses (concentric swirled Vajnory poppy roses)
 *               & polychrome sun-rosette medallions with white polka-dot rings
 *   - `ss = 3`: 3D rhythmic feathered single-brushstroke leaf plumes & small 5-petal folk daisies
 *   - `ss = 4`: 3D glossy painted teardrop buds, berries & dancing folk dot garlands
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface SlovakFolkOptions {
  /** Density multiplier for sculpted folk tulips & blossoms (default 1.0). */
  density?: number;
  /** Include delicate floating teardrop dot accents (default true). */
  dots?: boolean;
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

export function buildSlovakFolkMesh(mol: Molecule, options: SlovakFolkOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const density = options.density ?? 1.0;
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

  const nbrs: number[][] = Array.from({ length: mol.atoms.length }, () => []);
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    nbrs[b.a].push(b.b);
    nbrs[b.b].push(b.a);
  }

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

  /**
   * Attribute packing:
   * - `ss` (`SU.w`): 0=vine/scroll, 1=tulip petal, 2=plump rose/rosette petal, 3=brushstroke leaf, 4=berry/dot
   * - `uVal` (`SU.y`, `RN.x`): 0..1 base-to-tip along petal/leaf
   * - `vVal` (`SU.z`): 0..1 across petal width (0.5 = midrib; 0 & 1 = painted edges)
   * - `colorCode` (`PH.y`): 0=poppy red, 1=cobalt blue, 2=meadow green, 3=marigold gold, 4=burgundy, 5=cream white
   */
  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, colorCode: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, colorCode, uVal, vVal);
    EL.push(0.88, 0.22, 0.16, 0.08);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  let pieceCursor = 1;

  /**
   * Emit a plump, curved 3D Slovak folk brushstroke petal or leaf.
   * `rounded = true` yields soft plump rounded scallop petals (folk roses & medallions!);
   * `rounded = false` yields graceful pointed calligraphic teardrop petals (tulips & sweeping leaves!).
   */
  const emitFolkPetal = (
    origin: V,
    dir: V,
    sideDir: V,
    faceDir: V,
    length: number,
    maxWidth: number,
    curlFwd: number,
    bendSide: number,
    ss: number,
    colorCode: number,
    pid: number,
    comp: number,
    atomIdx: number,
    crown = 0.055,
    rounded = false,
  ) => {
    const d0 = norm(dir);
    const f0 = norm(faceDir);
    const s0 = norm(sideDir);
    const LU = 7;
    const WV = 4;
    const stride = WV + 1;

    for (const faceSign of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i <= LU; i++) {
        const u = i / LU;
        const widthEnv = rounded
          // Plump rounded folk scallop petal (broad full belly & soft rounded tip like Plate IX roses!)
          ? Math.sin(Math.pow(u, 0.52) * Math.PI) * (0.34 + 0.72 * Math.sin(u * Math.PI * 0.75))
          // Calligraphic pointed brushstroke teardrop (tulip flames & curved acanthus leaves!)
          : Math.sin(Math.pow(u, 0.74) * Math.PI) * (0.18 + 0.88 * Math.pow(u, 0.34));
        const halfW = maxWidth * Math.max(0.015, widthEnv);
        const sideSweep = bendSide * u * u * length;
        const archOut = Math.sin(u * Math.PI * 0.85) * curlFwd * length;
        const spine = add(
          add(add(origin, mul(d0, u * length)), mul(s0, sideSweep)),
          mul(f0, archOut),
        );
        const tan = norm(add(d0, mul(s0, 2 * bendSide * u)));

        for (let j = 0; j <= WV; j++) {
          const v = j / WV;
          const xNorm = (v - 0.5) * 2;
          const dome = Math.sqrt(Math.max(0, 1 - xNorm * xNorm)) * crown * Math.sin(u * Math.PI);
          const pos = add(add(spine, mul(s0, xNorm * halfW)), mul(f0, dome * faceSign));
          const nrm = norm(add(mul(f0, faceSign * 0.88), mul(s0, xNorm * 0.42)));
          const ao = (1 - u) * 0.28;
          pushV(pos, nrm, tan, ss, u, v, pid, ao, colorCode, comp, atomIdx);
        }
      }
      for (let i = 0; i < LU; i++) {
        for (let j = 0; j < WV; j++) {
          const a0 = base + i * stride + j;
          if (faceSign > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
    }
  };

  /** Emit a smooth rounded 3D painted bead / rose-bud / polka dot (`ss = 4`). */
  const emitBead = (
    center: V, radius: number, stretchDir: V, stretchRatio: number,
    colorCode: number, pid: number, comp: number, atomIdx: number,
  ) => {
    const w = norm(stretchDir);
    const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    const uAx = norm(cross(w, ref));
    const vAx = norm(cross(w, uAx));
    const LA = 6, LO = 10;
    const base = P.length / 3;
    const stride = LO + 1;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA;
      const phi = f * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      const taper = 1 - 0.22 * Math.max(0, -cp);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(
          add(center, mul(radial, radius * sp * taper)),
          mul(w, -cp * radius * stretchRatio),
        );
        const nrm = norm(add(mul(radial, sp), mul(w, -cp)));
        pushV(pos, nrm, w, 4, f, j / LO, pid, 0.06, colorCode, comp, atomIdx);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  /** Emit a graceful tapered calligraphic vine ribbon (`ss = 0`). */
  const emitVineTube = (
    pts: { p: V; r: number; atomIdx: number }[],
    closed: boolean,
    colorCode: number,
    pid: number,
    comp: number,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const segs = 10;
    const stride = segs + 1;
    const base = P.length / 3;

    let prevU: V | null = null;
    for (let i = 0; i < M; i++) {
      const pPrev = closed ? pts[(i - 1 + M) % M].p : pts[Math.max(0, i - 1)].p;
      const pNext = closed ? pts[(i + 1) % M].p : pts[Math.min(M - 1, i + 1)].p;
      const tan = norm(sub(pNext, pPrev));
      let uAx: V;
      if (prevU) {
        uAx = sub(prevU, mul(tan, dot(prevU, tan)));
        uAx = len(uAx) > 1e-4 ? norm(uAx) : norm(cross(tan, Math.abs(tan[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0]));
      } else {
        const ref: V = Math.abs(dot(tan, viewZ)) < 0.85 ? viewZ : viewY;
        uAx = norm(cross(tan, ref));
      }
      prevU = uAx;
      const vAx = norm(cross(tan, uAx));
      const uFrac = i / Math.max(1, M - 1);

      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[i].p, mul(radial, pts[i].r));
        pushV(pos, radial, tan, 0, uFrac, j / segs, pid, 0.10, colorCode, comp, pts[i].atomIdx);
      }
    }
    const segMax = closed ? M : M - 1;
    for (let i = 0; i < segMax; i++) {
      const i1 = (i + 1) % M;
      for (let j = 0; j < segs; j++) {
        const a0 = base + i * stride + j;
        const b0 = base + i1 * stride + j;
        IDX.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1);
      }
    }
    if (!closed) {
      emitBead(pts[0].p, pts[0].r * 1.05, sub(pts[0].p, pts[1].p), 1.0, colorCode, pid, comp, pts[0].atomIdx);
      emitBead(pts[M - 1].p, pts[M - 1].r * 1.05, sub(pts[M - 1].p, pts[M - 2].p), 1.0, colorCode, pid, comp, pts[M - 1].atomIdx);
    }
  };

  // =========================================================================
  // 1. PAINTED CALLIGRAPHIC VINE STEMS & CURLING S-SCROLL TENDRILS (`ss = 0`)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    const vineColor = tIdx % 3 === 1 ? 1 : 2;

    if (nAt === 1) {
      const ai = trail.atoms[0];
      emitBead(posOf(ai), 0.34, viewY, 1.0, 0, pid, comp, ai);
      return;
    }

    const pts: { p: V; r: number; atomIdx: number }[] = [];
    const nSegs = trail.closed ? nAt : nAt - 1;
    for (let s = 0; s < nSegs; s++) {
      const i0 = trail.atoms[trail.closed ? (s - 1 + nAt) % nAt : Math.max(0, s - 1)];
      const i1 = trail.atoms[s];
      const i2 = trail.atoms[(s + 1) % nAt];
      const i3 = trail.atoms[trail.closed ? (s + 2) % nAt : Math.min(nAt - 1, s + 2)];
      const p0 = posOf(i0), p1 = posOf(i1), p2 = posOf(i2), p3 = posOf(i3);
      for (let subI = 0; subI < 4; subI++) {
        const t = subI / 4;
        const t2 = t * t, t3 = t2 * t;
        const pos: V = [
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
          0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3),
        ];
        const edgeFade = !trail.closed && ((s === 0 && subI < 2) || (s === nSegs - 1 && subI >= 2)) ? 0.78 : 1.0;
        const r = (0.145 + 0.025 * Math.sin((s + t) * Math.PI)) * edgeFade;
        pts.push({ p: pos, r, atomIdx: t < 0.5 ? i1 : i2 });
      }
    }
    if (!trail.closed) pts.push({ p: posOf(trail.atoms[nAt - 1]), r: 0.115, atomIdx: trail.atoms[nAt - 1] });
    emitVineTube(pts, trail.closed, vineColor, pid, comp);

    // Graceful curling calligraphic S-scroll tendrils at open trail tips
    if (!trail.closed && nAt >= 2) {
      const ends: [number, number][] = [[trail.atoms[nAt - 1], trail.atoms[nAt - 2]]];
      if (nbrs[trail.atoms[0]].length <= 1) ends.push([trail.atoms[0], trail.atoms[1]]);
      for (const [tipIdx, prevIdx] of ends) {
        if (nbrs[tipIdx].length > 1) continue;
        const pTip = posOf(tipIdx);
        const dir = norm(sub(pTip, posOf(prevIdx)));
        let perp = cross(dir, viewZ);
        if (len(perp) < 0.2) perp = cross(dir, viewY);
        perp = norm(perp);
        const curlSign = hash(tipIdx * 37 + seed) > 0.5 ? 1 : -1;
        const scrollPts: { p: V; r: number; atomIdx: number }[] = [];
        const steps = 12;
        const maxArc = 0.96 + 0.36 * hash(tipIdx * 53 + seed);
        for (let k = 0; k <= steps; k++) {
          const f = k / steps;
          const theta = f * Math.PI * 1.48 * curlSign;
          const rad = maxArc * (1 - 0.58 * f);
          const fwdOff = Math.sin(theta) * rad * 0.55 * curlSign + f * maxArc * 0.42;
          const sideOff = (1 - Math.cos(theta)) * rad * 0.48 * curlSign;
          const pCur = add(add(pTip, mul(dir, fwdOff)), mul(perp, sideOff));
          scrollPts.push({ p: pCur, r: 0.105 * (1 - 0.62 * f), atomIdx: tipIdx });
        }
        emitVineTube(scrollPts, false, hash(tipIdx * 71 + seed) > 0.45 ? 2 : 1, pieceCursor++, comp);
        if (options.dots !== false) {
          const lastP = scrollPts[scrollPts.length - 1].p;
          emitBead(add(lastP, mul(perp, curlSign * 0.14)), 0.088, dir, 1.32, 0, pieceCursor++, comp, tipIdx);
        }
      }
    }
  });

  // =========================================================================
  // 2. SWEEPING FEATHERED CALLIGRAPHIC LEAF PLUMES ALONG EVERY BOND (`ss = 3`)
  //    Rhythmic varied-length curved brushstroke leaves fanning from vine stems!
  // =========================================================================
  mol.bonds.forEach((b, bIdx) => {
    if (!visible[b.a] || !visible[b.b]) return;
    const pa = posOf(b.a), pb = posOf(b.b);
    const dv = sub(pb, pa);
    const bLen = len(dv);
    if (bLen < 0.5) return;
    const bDir = mul(dv, 1 / bLen);
    let side = cross(bDir, viewZ);
    if (len(side) < 0.22) side = cross(bDir, viewY);
    side = norm(side);
    const face = norm(cross(side, bDir));
    const faceAligned = dot(face, viewZ) >= 0 ? face : mul(face, -1);

    const comp = mol.atoms[b.a].componentIndex;
    const pairs = Math.max(2, Math.min(4, Math.round(bLen * 2.1 * density)));
    for (let k = 0; k < pairs; k++) {
      const f = (k + 0.5) / pairs;
      const basePt = add(pa, mul(bDir, f * bLen));
      // Sweeping rhythmic length modulation (long curved plume -> medium -> tender bud leaf!)
      const rhythm = k === 1 ? 1.28 : 0.86;
      const leafLen = (0.42 + 0.18 * Math.sin(f * Math.PI)) * rhythm * (0.86 + 0.28 * hash(bIdx * 29 + k + seed));
      const leafWid = leafLen * 0.34;
      const hC = hash(bIdx * 41 + k * 13 + seed);
      const col = hC > 0.82 ? 3 : hC > 0.56 ? 1 : 2;
      const pid = pieceCursor++;
      for (const sgn of [-1, 1]) {
        const lDir = norm(add(mul(side, sgn * 0.82), mul(bDir, 0.52)));
        const lSide = norm(cross(lDir, faceAligned));
        const root = add(add(basePt, mul(side, sgn * 0.08)), mul(faceAligned, 0.02));
        emitFolkPetal(
          root, lDir, lSide, faceAligned,
          leafLen, leafWid, 0.14, -sgn * 0.34, 3, col, pid, comp, b.a, 0.036, false,
        );
      }
    }
  });

  // =========================================================================
  // 3. 3D PLUMP SCALLOPED FOLK ROSES & POLYCHROME SUN-ROSETTES (`ss = 2`)
  //    Alternates between:
  //      - Polychrome Scalloped Medallion (Plate IX bottom-left & bottom-right!)
  //      - Concentric Swirled Vajnory Poppy Rose (Plate IX middle-left!)
  // =========================================================================
  const addFolkRosette = (
    center: V, normalHint: V, radius: number, comp: number, atomIdx: number, variant: number,
  ) => {
    const face = norm(add(mul(viewZ, 0.78), mul(dot(normalHint, viewZ) >= 0 ? normalHint : mul(normalHint, -1), 0.22)));
    const ref: V = Math.abs(dot(face, viewY)) < 0.88 ? viewY : viewX;
    const uAx = norm(cross(ref, face));
    const vAx = norm(cross(face, uAx));
    const pid = pieceCursor++;
    const isPoppyRose = variant % 2 === 1;

    if (isPoppyRose) {
      // Concentric Swirled Poppy-Red Folk Rose (Plate IX middle-left!)
      // 1. Lush emerald & cobalt scalloped leaf halo cradling the rose
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + variant * 0.35;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const side = norm(cross(face, rad));
        emitFolkPetal(
          add(center, mul(rad, radius * 0.34)), rad, side, face,
          radius * 0.90, radius * 0.30, 0.06, (k % 2 === 0 ? 0.22 : -0.22), 3, k % 3 === 0 ? 1 : 2, pid, comp, atomIdx, 0.04, false,
        );
      }
      // 2. Outer ring of 7 plump rounded poppy-red rose scallops!
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + variant * 0.2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const side = norm(cross(face, rad));
        emitFolkPetal(
          add(add(center, mul(face, 0.08)), mul(rad, radius * 0.14)), rad, side, face,
          radius * 0.84, radius * 0.44, 0.14, 0.08, 2, 0, pieceCursor++, comp, atomIdx, 0.06, true,
        );
      }
      // 3. Inner nestled ring of 5 plump crimson-vermilion rose petals + golden heart!
      for (let k = 0; k < 5; k++) {
        const ang = ((k + 0.5) / 5) * Math.PI * 2 + variant * 0.2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const side = norm(cross(face, rad));
        emitFolkPetal(
          add(add(center, mul(face, 0.17)), mul(rad, radius * 0.06)), rad, side, face,
          radius * 0.56, radius * 0.34, 0.18, 0.12, 2, 4, pieceCursor++, comp, atomIdx, 0.055, true,
        );
      }
      emitBead(add(center, mul(face, 0.24)), radius * 0.22, face, 0.72, 3, pieceCursor++, comp, atomIdx);
      emitBead(add(center, mul(face, 0.34)), radius * 0.10, face, 0.70, 5, pieceCursor++, comp, atomIdx);
      return;
    }

    // Polychrome Scalloped Sun-Rosette Medallion (Plate IX bottom-left & bottom-right!)
    // Layer 1: 10 lush rounded cobalt-blue outer scallop petals
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + variant * 0.31;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const side = norm(cross(face, rad));
      emitFolkPetal(
        add(center, mul(rad, radius * 0.22)), rad, side, face,
        radius * 0.96, radius * 0.36, 0.08, 0.0, 2, 1, pid, comp, atomIdx, 0.048, true,
      );
    }
    // Layer 2: 8 plump rounded poppy-red middle petals
    for (let k = 0; k < 8; k++) {
      const ang = ((k + 0.5) / 8) * Math.PI * 2 + variant * 0.31;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const side = norm(cross(face, rad));
      emitFolkPetal(
        add(add(center, mul(face, 0.10)), mul(rad, radius * 0.14)), rad, side, face,
        radius * 0.72, radius * 0.36, 0.16, 0.0, 2, 0, pieceCursor++, comp, atomIdx, 0.058, true,
      );
    }
    // Layer 3: Golden-marigold scalloped inner halo + crisp cream-white folk polka-dot ring!
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + variant * 0.31;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const side = norm(cross(face, rad));
      emitFolkPetal(
        add(add(center, mul(face, 0.18)), mul(rad, radius * 0.06)), rad, side, face,
        radius * 0.44, radius * 0.24, 0.18, 0.0, 2, 3, pieceCursor++, comp, atomIdx, 0.045, true,
      );
      if (options.dots !== false) {
        const dotPos = add(add(center, mul(face, 0.22)), mul(rad, radius * 0.60));
        emitBead(dotPos, radius * 0.075, face, 0.75, 5, pieceCursor++, comp, atomIdx);
      }
    }
    emitBead(add(center, mul(face, 0.24)), radius * 0.23, face, 0.72, 1, pieceCursor++, comp, atomIdx);
    emitBead(add(center, mul(face, 0.36)), radius * 0.11, face, 0.70, 0, pieceCursor++, comp, atomIdx);
  };

  /** Petite 5-petal painted folk daisy (`kvietok`) to brighten long open arcs! */
  const addFolkDaisy = (center: V, scale: number, comp: number, atomIdx: number, col: number) => {
    const face = viewZ;
    const uAx = viewX, vAx = viewY;
    const pid = pieceCursor++;
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + 0.3;
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const side = norm(cross(face, rad));
      emitFolkPetal(
        add(center, mul(face, 0.12)), rad, side, face,
        0.58 * scale, 0.29 * scale, 0.14, 0.0, 2, col, pid, comp, atomIdx, 0.045, true,
      );
    }
    emitBead(add(center, mul(face, 0.22)), 0.16 * scale, face, 0.72, 3, pieceCursor++, comp, atomIdx);
  };

  const occupiedCenters: V[] = [];
  mol.rings.forEach((ring, rIdx) => {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3 || rAt.length > 8) return;
    let ctr: V = [0, 0, 0];
    for (const ai of rAt) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAt.length);
    if (occupiedCenters.some((q) => len(sub(q, ctr)) < 1.35)) return;
    occupiedCenters.push(ctr);

    let avgR = 0;
    for (const ai of rAt) avgR += len(sub(posOf(ai), ctr));
    avgR /= rAt.length;
    const e1 = sub(posOf(rAt[0]), ctr), e2 = sub(posOf(rAt[1]), ctr);
    const rNorm = norm(cross(e1, e2));
    addFolkRosette(ctr, rNorm, Math.min(1.22, Math.max(0.76, avgR * 0.90)), mol.atoms[rAt[0]].componentIndex, rAt[0], rIdx);
  });

  // =========================================================================
  // 4. 3D WIDE-BLOOMING SYMMETRICAL SLOVAK FOLK TULIPS (`ss = 1`)
  //    Joyful open chalice silhouette matching Plate IX top-left & top-right!
  // =========================================================================
  const addSlovakTulip = (
    origin: V, upHint: V, scale: number, comp: number, atomIdx: number, variant: number,
  ) => {
    const up = norm(upHint);
    let side = cross(up, viewZ);
    if (len(side) < 0.22) side = cross(up, viewX);
    side = norm(side);
    const face = norm(cross(side, up));
    const faceOut = dot(face, viewZ) >= 0 ? face : mul(face, -1);
    const pid = pieceCursor++;

    // 1. Twin sweeping outer meadow-green & cobalt-blue serrated plume leaves embracing the tulip!
    for (const sgn of [-1, 1]) {
      const dir1 = norm(add(mul(up, 0.34), mul(side, sgn * 0.94)));
      emitFolkPetal(
        add(origin, mul(faceOut, -0.05)), dir1, norm(cross(faceOut, dir1)), faceOut,
        1.14 * scale, 0.26 * scale, 0.06, -sgn * 0.42, 3, 2, pid, comp, atomIdx, 0.04, false,
      );
      const dir2 = norm(add(mul(up, 0.58), mul(side, sgn * 0.82)));
      emitFolkPetal(
        add(origin, mul(faceOut, -0.02)), dir2, norm(cross(faceOut, dir2)), faceOut,
        0.96 * scale, 0.22 * scale, 0.08, -sgn * 0.34, 3, 1, pieceCursor++, comp, atomIdx, 0.04, false,
      );
    }

    // 2. Broad golden-marigold dotted chalice cheeks framing the tulip belly (Plate IX top-left!)
    for (const sgn of [-1, 1]) {
      const dir = norm(add(mul(up, 0.62), mul(side, sgn * 0.78)));
      emitFolkPetal(
        add(origin, mul(faceOut, 0.03)), dir, norm(cross(faceOut, dir)), faceOut,
        1.16 * scale, 0.42 * scale, 0.10, -sgn * 0.22, 1, 3, pieceCursor++, comp, atomIdx, 0.055, true,
      );
    }

    // 3. Twin WIDE-FLARING sweeping poppy-red outer tulip petals curving into joyful flame tips!
    const mainCol = variant % 3 === 2 ? 4 : 0;
    for (const sgn of [-1, 1]) {
      const dir = norm(add(mul(up, 0.80), mul(side, sgn * 0.60)));
      emitFolkPetal(
        add(origin, mul(faceOut, 0.10)), dir, norm(cross(faceOut, dir)), faceOut,
        1.38 * scale, 0.42 * scale, 0.16, sgn * 0.32, 1, mainCol, pieceCursor++, comp, atomIdx, 0.065, false,
      );
    }

    // 4. Proud central contrasting heart petal (cobalt-blue inside poppy red, or poppy-red inside burgundy!)
    const heartCol = variant % 2 === 0 ? 1 : 0;
    emitFolkPetal(
      add(origin, mul(faceOut, 0.18)), up, side, faceOut,
      1.42 * scale, 0.44 * scale, 0.20, 0.0, 1, heartCol, pieceCursor++, comp, atomIdx, 0.075, false,
    );

    // 5. Three dancing crown flame tongues & triplet folk polka-dots above the open tulip mouth!
    const crownBase = add(add(origin, mul(up, 1.24 * scale)), mul(faceOut, 0.18));
    emitFolkPetal(crownBase, up, side, faceOut, 0.50 * scale, 0.16 * scale, 0.10, 0.0, 1, 0, pieceCursor++, comp, atomIdx, 0.032, false);
    for (const sgn of [-1, 1]) {
      const fDir = norm(add(mul(up, 0.82), mul(side, sgn * 0.56)));
      emitFolkPetal(crownBase, fDir, norm(cross(faceOut, fDir)), faceOut, 0.44 * scale, 0.14 * scale, 0.08, sgn * 0.22, 1, 3, pieceCursor++, comp, atomIdx, 0.032, false);
      if (options.dots !== false) {
        for (let d = 1; d <= 3; d++) {
          const dotP = add(
            add(origin, mul(up, (0.94 + d * 0.24) * scale)),
            add(mul(side, sgn * (0.78 + d * 0.14) * scale), mul(faceOut, 0.14)),
          );
          emitBead(dotP, (0.078 - d * 0.012) * scale, fDir, 1.25, d === 2 ? 3 : 0, pieceCursor++, comp, atomIdx);
        }
      }
    }
  };

  // Place wide-blooming Slovak tulips at prominent outer branches & heteroatoms!
  const tulipLimit = Math.min(10, Math.max(4, Math.round(mol.heavyAtomCount * 0.17 * density)));
  const tulipCandidates = mol.atoms
    .filter((a) => visible[a.index])
    .map((a) => {
      const p = posOf(a.index);
      const deg = nbrs[a.index].length;
      const distOut = len(sub(p, molCenter));
      const score = distOut * 1.15 + (a.element !== 'C' ? 1.4 : 0) + (deg === 1 ? 0.9 : deg >= 3 ? 0.6 : 0) + hash(a.index * 31 + seed) * 0.5;
      return { atom: a, p, score };
    })
    .sort((a, b) => b.score - a.score);

  const tulipPts: V[] = [];
  for (const cand of tulipCandidates) {
    if (tulipPts.length >= tulipLimit) break;
    if (tulipPts.some((q) => len(sub(q, cand.p)) < 2.35)) continue;
    if (occupiedCenters.some((q) => len(sub(q, cand.p)) < 1.15)) continue;
    tulipPts.push(cand.p);
    const outVec = norm(sub(cand.p, molCenter));
    const upHint = norm(add(mul(outVec, 0.72), mul(viewY, 0.35)));
    const scale = 0.86 + 0.24 * hash(cand.atom.index * 47 + seed);
    addSlovakTulip(cand.p, upHint, scale, cand.atom.componentIndex, cand.atom.index, tulipPts.length);
  }

  // Tuck charming 5-petal Slovak folk daisies (`kvietky`) along open macrocycle chains far from any blossom!
  const daisyPts: V[] = [...occupiedCenters, ...tulipPts];
  for (const a of mol.atoms) {
    if (!visible[a.index] || nbrs[a.index].length !== 2) continue;
    const p = posOf(a.index);
    if (daisyPts.some((q) => len(sub(q, p)) < 2.25)) continue;
    daisyPts.push(p);
    addFolkDaisy(p, 0.82 + 0.18 * hash(a.index * 61 + seed), a.componentIndex, a.index, daisyPts.length % 2 === 0 ? 0 : 1);
  }

  if (occupiedCenters.length === 0 && mol.atoms.length > 0) {
    const midAtom = mol.atoms.find((a) => visible[a.index]) ?? mol.atoms[0];
    addFolkRosette(molCenter, viewZ, 1.0, midAtom.componentIndex, midAtom.index, 0);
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
