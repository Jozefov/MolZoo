/**
 * Slovak Cultural Heritage Macromolecular Engine (`macroNativeSlovakHeritage.ts`).
 *
 * Ports the full, deeply respectful 3D craftsmanship of `slovakFolkMesh.ts` (traditional
 * Vajnory / Slovak painted folk ornament, Plate IX) and `cicmanyMesh.ts` (UNESCO Čičmany
 * hand-hewn dark-spruce timber log houses with lime-white geometric reliefs) directly onto
 * Proteins, Enzymes, DNA, RNA, and Multi-Chain Dimers in native 1:1 Angstrom space.
 *
 * Zero shortcuts: exact multi-layered scalloped folk rosettes, 5-layer symmetrical Slovak
 * tulips with cobalt-dotted marigold cheeks, rhythmic feathered emerald/cobalt/gold leaf
 * plumes & curling S-scroll tendrils; and exact 8-point chamfered squared Čičmany timber
 * log beams with crisp lime-white frieze bands, 3D ram's-horn diamond plaques, diagonal
 * cross-stars with square-spiral Greek-key hooks, and double ram's-horn gable finials.
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { MeshData } from './moleculeMesh';
import {
  MacroMotifs,
  V3,
  vAdd,
  vSub,
  vMul,
  vDot,
  vCross,
  vLen,
  vNorm,
} from './macroMotifs';

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

function smoothCatmull(pts: V3[], sub = 2): V3[] {
  const n = pts.length;
  if (n < 3 || sub <= 1) return pts;
  const out: V3[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const f = s / sub, f2 = f * f, f3 = f2 * f;
      const ev = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f2 + (-a + 3 * b - 3 * c + d) * f3);
      out.push([ev(p0[0], p1[0], p2[0], p3[0]), ev(p0[1], p1[1], p2[1], p3[1]), ev(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

interface HeritageAnchor {
  pos: V3;
  dir: V3;
  normal: V3;
  ent: number;
  weight: number;
}

function collectHeritageAnchors(motifs: MacroMotifs): { all: HeritageAnchor[]; hubs: HeritageAnchor[]; paths: { pts: V3[]; ent: number; isTip?: boolean; kind: 'helix' | 'strand' | 'loop' | 'rail' | 'rung' }[] } {
  const all: HeritageAnchor[] = [];
  const hubs: HeritageAnchor[] = [];
  const paths: { pts: V3[]; ent: number; isTip?: boolean; kind: 'helix' | 'strand' | 'loop' | 'rail' | 'rung' }[] = [];

  for (const hx of motifs.helices) {
    const pts = smoothCatmull(hx.spine.map((s) => s.pos), 2);
    paths.push({ pts, ent: hx.entityIdx, kind: 'helix' });
    for (let i = 0; i < hx.turns.length; i++) {
      const t = hx.turns[i];
      const a: HeritageAnchor = { pos: t.caPos, dir: hx.axisDir, normal: t.radial, ent: hx.entityIdx, weight: 1.4 };
      all.push(a);
      if (i === Math.floor(hx.turns.length * 0.5) || (hx.turns.length >= 6 && (i === 1 || i === hx.turns.length - 2))) hubs.push(a);
    }
  }
  for (const st of motifs.strands) {
    const pts = smoothCatmull(st.spine.map((s) => s.pos), 2);
    paths.push({ pts, ent: st.entityIdx, kind: 'strand' });
    for (let i = 0; i < st.spine.length; i++) {
      const sp = st.spine[i];
      const a: HeritageAnchor = { pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: st.entityIdx, weight: 1.2 };
      all.push(a);
      if (i === Math.floor(st.spine.length * 0.5)) hubs.push(a);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    hubs.push({ pos: sh.center, dir: sh.uAxis, normal: outN, ent: sh.entityIdx, weight: 1.6 });
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length >= 2) {
      paths.push({ pts: smoothCatmull(lp.spine.map((s) => s.pos), 2), ent: lp.entityIdx, kind: 'loop' });
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      all.push({ pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: lp.entityIdx, weight: 0.9 });
    }
  }
  for (const rl of motifs.rails) {
    const pts = smoothCatmull(rl.spine.map((s) => s.pos), 2);
    paths.push({ pts, ent: rl.entityIdx, isTip: true, kind: 'rail' });
    const step = Math.max(1, Math.floor(rl.spine.length / 24));
    for (let i = 0; i < rl.spine.length; i += step) {
      const sp = rl.spine[i];
      all.push({ pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: rl.entityIdx, weight: 1.2 });
    }
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    paths.push({ pts: [bp.pA, bp.pB], ent: bp.entityIdx, kind: 'rung' });
    const a: HeritageAnchor = { pos: bp.mid, dir: bp.dir, normal: bp.normal, ent: bp.entityIdx, weight: 1.5 };
    all.push(a);
    hubs.push(a);
  }
  if (hubs.length < 6) {
    const step = Math.max(1, Math.floor(all.length / 16));
    for (let i = 0; i < all.length; i += step) hubs.push(all[i]);
  }
  return { all, hubs, paths };
}

function farthestPick(pool: HeritageAnchor[], count: number, avoid: V3[] = [], minAvoid = 0): HeritageAnchor[] {
  const filtered = avoid.length > 0 ? pool.filter((p) => avoid.every((q) => vLen(vSub(q, p.pos)) >= minAvoid)) : pool;
  if (filtered.length <= count) return [...filtered];
  const picked: HeritageAnchor[] = [filtered[0]];
  const minD = new Float32Array(filtered.length);
  for (let i = 0; i < filtered.length; i++) minD[i] = vLen(vSub(filtered[i].pos, picked[0].pos));
  while (picked.length < count) {
    let bestIdx = -1, bestScore = -1;
    for (let i = 0; i < filtered.length; i++) {
      const sc = minD[i] * (0.85 + 0.15 * filtered[i].weight);
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    }
    if (bestIdx < 0 || minD[bestIdx] < 1e-4) break;
    const ch = filtered[bestIdx];
    picked.push(ch);
    for (let i = 0; i < filtered.length; i++) {
      const d = vLen(vSub(filtered[i].pos, ch.pos));
      if (d < minD[i]) minD[i] = d;
    }
  }
  return picked;
}

// =========================================================================
// 1. SLOVAK FOLK (`slovakfolk`) — EXACT 1:1 PORT OF `slovakFolkMesh.ts`!
//    Traditional Vajnory & Slovak painted folk art (Plate IX):
//      - Graceful emerald & cobalt calligraphic vine stems + curling S-scrolls
//      - Sweeping rhythmic feathered brushstroke leaf plumes along every curve
//      - 3-layer Polychrome Scalloped Sun-Rosettes & Swirled Vajnory Poppy Roses
//      - 5-layer Wide-Blooming Symmetrical Slovak Tulips with cobalt-dotted
//        marigold cheeks, flame tips & cascading folk polka-dots
//      - Petite 5-petal painted folk daisies (`kvietky`) on open arcs!
// =========================================================================
export function buildMacroSlovakFolk(motifs: MacroMotifs, seed: number, frameAxes?: [V3, V3, V3]): MeshData {
  const viewX: V3 = frameAxes ? vNorm(frameAxes[0]) : [1, 0, 0];
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];
  const R = Math.max(8, motifs.radius);
  // True heritage scale: matches Taxol's exquisite proportions cleanly on 1BNA, 1EHZ, 1UBQ, and 1TIM!
  const S = Math.max(1.05, Math.min(2.85, (R / 8.2) * 0.72));
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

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
  let pieceCursor = 1;

  const pushV = (
    pos: V3, nrm: V3, tan: V3, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, colorCode: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(pieceId * 10, uVal, vVal, ss);
    IN.push(baseEnt, pieceId, 1, 0);
    PH.push(ao, colorCode, uVal, vVal);
    EL.push(0.88, 0.22, 0.16, 0.08);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Exact `emitFolkPetal` from `slovakFolkMesh.ts` (`LU=8, WV=5` high-res silkiness!) */
  const emitFolkPetal = (
    origin: V3, dir: V3, sideDir: V3, faceDir: V3,
    length: number, maxWidth: number, curlFwd: number, bendSide: number,
    ss: number, colorCode: number, pid: number, crown = 0.055 * S, rounded = false,
  ) => {
    const d0 = vNorm(dir), f0 = vNorm(faceDir), s0 = vNorm(sideDir);
    const LU = 8, WV = 5, stride = WV + 1;
    for (const faceSign of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i <= LU; i++) {
        const u = i / LU;
        const widthEnv = rounded
          ? Math.sin(Math.pow(u, 0.52) * Math.PI) * (0.34 + 0.72 * Math.sin(u * Math.PI * 0.75))
          : Math.sin(Math.pow(u, 0.74) * Math.PI) * (0.18 + 0.88 * Math.pow(u, 0.34));
        const halfW = maxWidth * Math.max(0.015, widthEnv);
        const sideSweep = bendSide * u * u * length;
        const archOut = Math.sin(u * Math.PI * 0.85) * curlFwd * length;
        const spine = vAdd(vAdd(vAdd(origin, vMul(d0, u * length)), vMul(s0, sideSweep)), vMul(f0, archOut));
        const tan = vNorm(vAdd(d0, vMul(s0, 2 * bendSide * u)));
        for (let j = 0; j <= WV; j++) {
          const v = j / WV;
          const xNorm = (v - 0.5) * 2;
          const dome = Math.sqrt(Math.max(0, 1 - xNorm * xNorm)) * crown * Math.sin(u * Math.PI);
          const pos = vAdd(vAdd(spine, vMul(s0, xNorm * halfW)), vMul(f0, dome * faceSign));
          const nrm = vNorm(vAdd(vMul(f0, faceSign * 0.88), vMul(s0, xNorm * 0.42)));
          pushV(pos, nrm, tan, ss, u, v, pid, (1 - u) * 0.28, colorCode);
        }
      }
      for (let i = 0; i < LU; i++) for (let j = 0; j < WV; j++) {
        const a0 = base + i * stride + j;
        if (faceSign > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
        else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
      }
    }
  };

  /** Exact `emitBead` from `slovakFolkMesh.ts` (`ss = 4` glossy folk berry / teardrop polka dot!) */
  const emitBead = (center: V3, radius: number, stretchDir: V3, stretchRatio: number, colorCode: number, pid: number) => {
    const w = vNorm(stretchDir);
    const ref: V3 = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    const uAx = vNorm(vCross(w, ref)), vAx = vNorm(vCross(w, uAx));
    const LA = 7, LO = 12, base = P.length / 3, stride = LO + 1;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA, phi = f * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      const taper = 1 - 0.22 * Math.max(0, -cp);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const pos = vAdd(vAdd(center, vMul(radial, radius * sp * taper)), vMul(w, -cp * radius * stretchRatio));
        const nrm = vNorm(vAdd(vMul(radial, sp), vMul(w, -cp)));
        pushV(pos, nrm, w, 4, f, j / LO, pid, 0.06, colorCode);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  /** Graceful tapered calligraphic vine tube (`ss = 0`, colId = 2 meadowGrn or 1 cobaltBlue!). */
  const emitVineTube = (pts: V3[], r0: number, r1: number, colorCode: number, pid: number) => {
    const M = pts.length;
    if (M < 2) return;
    const segs = 12, stride = segs + 1, base = P.length / 3;
    let prevU: V3 | null = null;
    for (let i = 0; i < M; i++) {
      const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(M - 1, i + 1)];
      const tan = vNorm(vSub(pNext, pPrev));
      let uAx: V3;
      if (prevU) {
        uAx = vSub(prevU, vMul(tan, vDot(prevU, tan)));
        uAx = vLen(uAx) > 1e-4 ? vNorm(uAx) : vNorm(vCross(tan, Math.abs(tan[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0]));
      } else {
        const ref: V3 = Math.abs(vDot(tan, viewZ)) < 0.85 ? viewZ : viewY;
        uAx = vNorm(vCross(tan, ref));
      }
      prevU = uAx;
      const vAx = vNorm(vCross(tan, uAx));
      const uFrac = i / Math.max(1, M - 1);
      const r = r0 * (1 - uFrac) + r1 * uFrac;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        pushV(vAdd(pts[i], vMul(radial, r)), radial, tan, 0, uFrac, j / segs, pid, 0.10, colorCode);
      }
    }
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < segs; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + stride, a0 + stride + 1, a0, a0 + stride + 1, a0 + 1);
    }
    emitBead(pts[0], r0 * 1.04, vSub(pts[0], pts[1]), 1.0, colorCode, pid);
    emitBead(pts[M - 1], r1 * 1.04, vSub(pts[M - 1], pts[M - 2]), 1.0, colorCode, pid);
  };

  /** Exact 3-layer Polychrome Scalloped Sun-Rosette & Swirled Vajnory Poppy Rose (`ss = 2`)! */
  const addFolkRosette = (center: V3, normalHint: V3, radius: number, variant: number) => {
    const face = vNorm(vAdd(vMul(viewZ, 0.82), vMul(vDot(normalHint, viewZ) >= 0 ? normalHint : vMul(normalHint, -1), 0.18)));
    const ref: V3 = Math.abs(vDot(face, viewY)) < 0.88 ? viewY : viewX;
    const uAx = vNorm(vCross(ref, face)), vAx = vNorm(vCross(face, uAx));
    const pid = pieceCursor++;
    const isPoppyRose = variant % 2 === 1;

    if (isPoppyRose) {
      // Concentric Swirled Poppy-Red Vajnory Rose (Plate IX middle-left!)
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + variant * 0.35;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        emitFolkPetal(vAdd(center, vMul(rad, radius * 0.34)), rad, vNorm(vCross(face, rad)), face, radius * 0.90, radius * 0.30, 0.06, k % 2 === 0 ? 0.22 : -0.22, 3, k % 3 === 0 ? 1 : 2, pid, 0.04 * S, false);
      }
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + variant * 0.2;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        emitFolkPetal(vAdd(vAdd(center, vMul(face, 0.08 * S)), vMul(rad, radius * 0.14)), rad, vNorm(vCross(face, rad)), face, radius * 0.84, radius * 0.44, 0.14, 0.08, 2, 0, pieceCursor++, 0.06 * S, true);
      }
      for (let k = 0; k < 5; k++) {
        const ang = ((k + 0.5) / 5) * Math.PI * 2 + variant * 0.2;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        emitFolkPetal(vAdd(vAdd(center, vMul(face, 0.17 * S)), vMul(rad, radius * 0.06)), rad, vNorm(vCross(face, rad)), face, radius * 0.56, radius * 0.34, 0.18, 0.12, 2, 4, pieceCursor++, 0.055 * S, true);
      }
      emitBead(vAdd(center, vMul(face, 0.24 * S)), radius * 0.22, face, 0.72, 3, pieceCursor++);
      emitBead(vAdd(center, vMul(face, 0.34 * S)), radius * 0.10, face, 0.70, 5, pieceCursor++);
      return;
    }

    // Polychrome Scalloped Sun-Rosette Medallion (Plate IX bottom-left & bottom-right!)
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + variant * 0.31;
      const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      emitFolkPetal(vAdd(center, vMul(rad, radius * 0.22)), rad, vNorm(vCross(face, rad)), face, radius * 0.96, radius * 0.36, 0.08, 0.0, 2, 1, pid, 0.048 * S, true);
    }
    for (let k = 0; k < 8; k++) {
      const ang = ((k + 0.5) / 8) * Math.PI * 2 + variant * 0.31;
      const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      emitFolkPetal(vAdd(vAdd(center, vMul(face, 0.10 * S)), vMul(rad, radius * 0.14)), rad, vNorm(vCross(face, rad)), face, radius * 0.72, radius * 0.36, 0.16, 0.0, 2, 0, pieceCursor++, 0.058 * S, true);
    }
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + variant * 0.31;
      const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      emitFolkPetal(vAdd(vAdd(center, vMul(face, 0.18 * S)), vMul(rad, radius * 0.06)), rad, vNorm(vCross(face, rad)), face, radius * 0.44, radius * 0.24, 0.18, 0.0, 2, 3, pieceCursor++, 0.045 * S, true);
      emitBead(vAdd(vAdd(center, vMul(face, 0.22 * S)), vMul(rad, radius * 0.60)), radius * 0.075, face, 0.75, 5, pieceCursor++);
    }
    emitBead(vAdd(center, vMul(face, 0.24 * S)), radius * 0.23, face, 0.72, 1, pieceCursor++);
    emitBead(vAdd(center, vMul(face, 0.36 * S)), radius * 0.11, face, 0.70, 0, pieceCursor++);
  };

  /** Exact 5-layer Wide-Blooming Symmetrical Slovak Folk Tulip (`ss = 1`, Plate IX top-left & top-right)! */
  const addSlovakTulip = (origin: V3, upHint: V3, scale: number, variant: number) => {
    const up = vNorm(upHint);
    let side = vCross(up, viewZ);
    if (vLen(side) < 0.22) side = vCross(up, viewX);
    side = vNorm(side);
    const face = vNorm(vCross(side, up));
    const faceOut = vDot(face, viewZ) >= 0 ? face : vMul(face, -1);
    const pid = pieceCursor++;

    for (const sgn of [-1, 1]) {
      const dir1 = vNorm(vAdd(vMul(up, 0.34), vMul(side, sgn * 0.94)));
      emitFolkPetal(vAdd(origin, vMul(faceOut, -0.05 * scale)), dir1, vNorm(vCross(faceOut, dir1)), faceOut, 1.14 * scale, 0.26 * scale, 0.06, -sgn * 0.42, 3, 2, pid, 0.04 * scale, false);
      const dir2 = vNorm(vAdd(vMul(up, 0.58), vMul(side, sgn * 0.82)));
      emitFolkPetal(vAdd(origin, vMul(faceOut, -0.02 * scale)), dir2, vNorm(vCross(faceOut, dir2)), faceOut, 0.96 * scale, 0.22 * scale, 0.08, -sgn * 0.34, 3, 1, pieceCursor++, 0.04 * scale, false);
    }
    // Broad marigold dotted chalice cheeks (`colId = 3` -> shader paints authentic cobalt-blue dots!)
    for (const sgn of [-1, 1]) {
      const dir = vNorm(vAdd(vMul(up, 0.62), vMul(side, sgn * 0.78)));
      emitFolkPetal(vAdd(origin, vMul(faceOut, 0.03 * scale)), dir, vNorm(vCross(faceOut, dir)), faceOut, 1.16 * scale, 0.42 * scale, 0.10, -sgn * 0.22, 1, 3, pieceCursor++, 0.055 * scale, true);
    }
    const mainCol = variant % 3 === 2 ? 4 : 0;
    for (const sgn of [-1, 1]) {
      const dir = vNorm(vAdd(vMul(up, 0.80), vMul(side, sgn * 0.60)));
      emitFolkPetal(vAdd(origin, vMul(faceOut, 0.10 * scale)), dir, vNorm(vCross(faceOut, dir)), faceOut, 1.38 * scale, 0.42 * scale, 0.16, sgn * 0.32, 1, mainCol, pieceCursor++, 0.065 * scale, false);
    }
    const heartCol = variant % 2 === 0 ? 1 : 0;
    emitFolkPetal(vAdd(origin, vMul(faceOut, 0.18 * scale)), up, side, faceOut, 1.42 * scale, 0.44 * scale, 0.20, 0.0, 1, heartCol, pieceCursor++, 0.075 * scale, false);

    const crownBase = vAdd(vAdd(origin, vMul(up, 1.24 * scale)), vMul(faceOut, 0.18 * scale));
    emitFolkPetal(crownBase, up, side, faceOut, 0.50 * scale, 0.16 * scale, 0.10, 0.0, 1, 0, pieceCursor++, 0.032 * scale, false);
    for (const sgn of [-1, 1]) {
      const fDir = vNorm(vAdd(vMul(up, 0.82), vMul(side, sgn * 0.56)));
      emitFolkPetal(crownBase, fDir, vNorm(vCross(faceOut, fDir)), faceOut, 0.44 * scale, 0.14 * scale, 0.08, sgn * 0.22, 1, 3, pieceCursor++, 0.032 * scale, false);
      for (let d = 1; d <= 3; d++) {
        const dotP = vAdd(vAdd(origin, vMul(up, (0.94 + d * 0.24) * scale)), vAdd(vMul(side, sgn * (0.78 + d * 0.14) * scale), vMul(faceOut, 0.14 * scale)));
        emitBead(dotP, (0.080 - d * 0.012) * scale, fDir, 1.25, d === 2 ? 3 : 0, pieceCursor++);
      }
    }
  };

  /** Petite 5-petal painted folk daisy (`kvietok`) brightening open curves! */
  const addFolkDaisy = (center: V3, scale: number, col: number) => {
    const pid = pieceCursor++;
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + 0.3;
      const rad = vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang)));
      emitFolkPetal(vAdd(center, vMul(viewZ, 0.14 * scale)), rad, vNorm(vCross(viewZ, rad)), viewZ, 0.58 * scale, 0.29 * scale, 0.14, 0.0, 2, col, pid, 0.045 * scale, true);
    }
    emitBead(vAdd(center, vMul(viewZ, 0.24 * scale)), 0.17 * scale, viewZ, 0.72, 3, pieceCursor++);
  };

  const { all: anchors, hubs, paths } = collectHeritageAnchors(motifs);

  // 1) Graceful emerald & cobalt calligraphic vine stems + curling S-scroll tendrils + sweeping feathered leaf plumes!
  paths.forEach((path, pIdx) => {
    const vineR = path.kind === 'rung' ? 0.13 * S : path.kind === 'loop' ? 0.17 * S : 0.23 * S;
    const vineCol = pIdx % 4 === 1 ? 1 : 2; // lush meadow-green & occasional deep folk cobalt-blue!
    emitVineTube(path.pts, vineR, vineR * 0.92, vineCol, pieceCursor++);

    // Sweeping feathered calligraphic brushstroke leaf plumes along every rail, helix, and strand!
    if (path.kind !== 'rung' && path.pts.length >= 3) {
      const step = Math.max(2, Math.floor(path.pts.length / (path.kind === 'loop' ? 4 : 10)));
      for (let k = 1; k < path.pts.length - 1; k += step) {
        const pa = path.pts[k - 1], pb = path.pts[k + 1], basePt = path.pts[k];
        const bDir = vNorm(vSub(pb, pa));
        let side = vCross(bDir, viewZ);
        if (vLen(side) < 0.22) side = vCross(bDir, viewY);
        side = vNorm(side);
        const face = vNorm(vCross(side, bDir));
        const faceAligned = vDot(face, viewZ) >= 0 ? face : vMul(face, -1);
        const rhythm = k % (step * 2) === 1 ? 1.24 : 0.88;
        const leafLen = (0.58 + 0.18 * hash(pIdx * 29 + k + seed)) * rhythm * S;
        const hC = hash(pIdx * 41 + k * 13 + seed);
        const col = hC > 0.82 ? 3 : hC > 0.56 ? 1 : 2;
        const pid = pieceCursor++;
        for (const sgn of [-1, 1]) {
          const lDir = vNorm(vAdd(vMul(side, sgn * 0.82), vMul(bDir, 0.52)));
          emitFolkPetal(vAdd(basePt, vMul(side, sgn * 0.10 * S)), lDir, vNorm(vCross(lDir, faceAligned)), faceAligned, leafLen, leafLen * 0.35, 0.14, -sgn * 0.34, 3, col, pid, 0.036 * S, false);
        }
      }
    }

    // Curling calligraphic S-scroll tendrils + red berries at open vine tips!
    if (path.isTip && path.pts.length >= 3) {
      for (const [tip, prev] of [[path.pts[0], path.pts[1]], [path.pts[path.pts.length - 1], path.pts[path.pts.length - 2]]] as [V3, V3][]) {
        const dir = vNorm(vSub(tip, prev));
        let perp = vCross(dir, viewZ);
        if (vLen(perp) < 0.2) perp = vCross(dir, viewY);
        perp = vNorm(perp);
        const curlSign = hash(pIdx * 37 + Math.round(tip[0]) + seed) > 0.5 ? 1 : -1;
        const scrollPts: V3[] = [];
        const maxArc = 1.15 * S;
        for (let k = 0; k <= 14; k++) {
          const f = k / 14, theta = f * Math.PI * 1.48 * curlSign, rad = maxArc * (1 - 0.58 * f);
          scrollPts.push(vAdd(vAdd(tip, vMul(dir, Math.sin(theta) * rad * 0.55 * curlSign + f * maxArc * 0.42)), vMul(perp, (1 - Math.cos(theta)) * rad * 0.48 * curlSign)));
        }
        emitVineTube(scrollPts, 0.12 * S, 0.045 * S, 2, pieceCursor++);
        emitBead(vAdd(scrollPts[14], vMul(perp, curlSign * 0.16 * S)), 0.11 * S, dir, 1.32, 0, pieceCursor++);
      }
    }
  });

  // 2) 6-8 Full 3-Layer Polychrome Sun-Rosettes & Swirled Vajnory Poppy Roses evenly distributed across ALL chains!
  const rosetteHubs = farthestPick(hubs, Math.min(8, Math.max(5, Math.round(R / 4.2))));
  const occupied: V3[] = [];
  rosetteHubs.forEach((rh, ri) => {
    const pos = vAdd(rh.pos, vMul(viewZ, 0.35 * S));
    occupied.push(rh.pos);
    addFolkRosette(pos, rh.normal, (1.12 + 0.18 * hash(ri * 31 + seed)) * S, ri + seed);
  });

  // 3) 7-9 Wide-Blooming Symmetrical Slovak Folk Tulips radiating from outer curves & branches!
  const outerPool = [...anchors].sort((a, b) => vLen(vSub(b.pos, motifs.center)) - vLen(vSub(a.pos, motifs.center))).slice(0, Math.min(anchors.length, 48));
  const tulipHubs = farthestPick(outerPool, 8, occupied, 1.8 * S);
  tulipHubs.forEach((th, ti) => {
    occupied.push(th.pos);
    const outVec = vNorm(vSub(th.pos, motifs.center));
    const upHint = vNorm(vAdd(vMul(outVec, 0.72), vMul(viewY, 0.35)));
    addSlovakTulip(vAdd(th.pos, vMul(viewZ, 0.22 * S)), upHint, (1.02 + 0.20 * hash(ti * 47 + seed)) * S, ti + seed);
  });

  // 4) Petite 5-petal Slovak folk daisies (`kvietky`) tucked gracefully on remaining open spans!
  const daisyHubs = farthestPick(anchors, 6, occupied, 2.0 * S);
  daisyHubs.forEach((dh, di) => {
    addFolkDaisy(vAdd(dh.pos, vMul(viewZ, 0.20 * S)), (0.92 + 0.16 * hash(di * 61 + seed)) * S, di % 2 === 0 ? 0 : 1);
  });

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

// =========================================================================
// 2. ČIČMANY (`cicmany`) — EXACT 1:1 PORT OF `cicmanyMesh.ts`!
//    UNESCO Čičmany painted dark-spruce timber log village & geometric reference:
//      - 8-point chamfered hand-hewn squared timber log beams (`ss = 0`) with
//        broad flat camera-facing painted faces carrying crisp white lime bands
//        (hearts, arrows, triple-bars, chevrons, zig-zags)
//      - 3D raised lime-white Ram's-Horn Diamond Medallion Plaques (`ss = 1 & 2`)
//        with 8 corner ram's-horn spirals, 12 pearl dots & 4-way arrow / X crosses
//      - 3D Diagonal Cross-Stars with 4 square-spiral Greek-key hooks
//      - Double ram's-horn gable finials crowning open tips!
// =========================================================================
export function buildMacroCicmany(motifs: MacroMotifs, frameAxes?: [V3, V3, V3]): MeshData {
  const viewX: V3 = frameAxes ? vNorm(frameAxes[0]) : [1, 0, 0];
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];
  const R = Math.max(8, motifs.radius);
  const S = Math.max(1.05, Math.min(2.80, (R / 8.2) * 0.72));
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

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
  let pieceCursor = 1;

  const pushV = (
    pos: V3, nrm: V3, tan: V3, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, bandKind: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(pieceId * 10, uVal, vVal, ss);
    IN.push(baseEnt, pieceId, 1, 0);
    PH.push(ao, bandKind, uVal, vVal);
    EL.push(0.16, 0.12, 0.09, 0.04);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  const addFlatQuad = (
    p0: V3, p1: V3, p2: V3, p3: V3,
    u0: number, v0: number, u1: number, v1: number,
    ss: number, pid: number, ao: number, bandKind: number,
  ) => {
    const cr = vCross(vSub(p1, p0), vSub(p2, p0));
    const cl = vLen(cr);
    if (cl < 1e-6) return;
    const fn = vMul(cr, 1 / cl);
    const tan = vNorm(vSub(p1, p0));
    const i0 = pushV(p0, fn, tan, ss, u0, v0, pid, ao, bandKind);
    const i1 = pushV(p1, fn, tan, ss, u1, v0, pid, ao, bandKind);
    const i2 = pushV(p2, fn, tan, ss, u1, v1, pid, ao, bandKind);
    const i3 = pushV(p3, fn, tan, ss, u0, v1, pid, ao, bandKind);
    IDX.push(i0, i1, i2, i0, i2, i3);
  };

  const emitReliefStroke = (
    pts: V3[], face: V3, halfWidth: number, thickness: number,
    pid: number, closed = false, withBacking = false,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const fDir = vNorm(face);
    const segMax = closed ? M : M - 1;
    const emitPass = (hw: number, zBot: number, zTop: number, ssCode: number, aoTop: number) => {
      for (let i = 0; i < segMax; i++) {
        const a = pts[i], b = pts[(i + 1) % M];
        const d = vSub(b, a), dl = vLen(d);
        if (dl < 1e-5) continue;
        const dir = vMul(d, 1 / dl);
        const aExt = vSub(a, vMul(dir, hw * 0.70)), bExt = vAdd(b, vMul(dir, hw * 0.70));
        const side = vNorm(vCross(fDir, dir));
        const fA0 = vAdd(vAdd(aExt, vMul(side, -hw)), vMul(fDir, zTop));
        const fA1 = vAdd(vAdd(aExt, vMul(side,  hw)), vMul(fDir, zTop));
        const fB1 = vAdd(vAdd(bExt, vMul(side,  hw)), vMul(fDir, zTop));
        const fB0 = vAdd(vAdd(bExt, vMul(side, -hw)), vMul(fDir, zTop));
        const bA0 = vAdd(vAdd(aExt, vMul(side, -hw)), vMul(fDir, zBot));
        const bA1 = vAdd(vAdd(aExt, vMul(side,  hw)), vMul(fDir, zBot));
        const bB1 = vAdd(vAdd(bExt, vMul(side,  hw)), vMul(fDir, zBot));
        const bB0 = vAdd(vAdd(bExt, vMul(side, -hw)), vMul(fDir, zBot));
        addFlatQuad(fA0, fB0, fB1, fA1, 0, 0, 1, 1, ssCode, pid, aoTop, 0);
        addFlatQuad(bA1, bB1, bB0, bA0, 0, 0, 1, 1, ssCode, pid, 0.25, 0);
        addFlatQuad(bA0, bB0, fB0, fA0, 0, 0, 1, 1, ssCode, pid, 0.18, 0);
        addFlatQuad(fA1, fB1, bB1, bA1, 0, 0, 1, 1, ssCode, pid, 0.18, 0);
        if (!closed) {
          if (i === 0) addFlatQuad(bA1, bA0, fA0, fA1, 0, 0, 1, 1, ssCode, pid, 0.18, 0);
          if (i === segMax - 1) addFlatQuad(bB0, bB1, fB1, fB0, 0, 0, 1, 1, ssCode, pid, 0.18, 0);
        }
      }
    };
    if (withBacking) emitPass(halfWidth * 1.85, -thickness * 0.9, thickness * 0.15, 2, 0.14);
    emitPass(halfWidth, 0, thickness, 1, 0.04);
  };

  const emitPearlDot = (center: V3, radius: number, face: V3, pid: number) => {
    const w = vNorm(face);
    const ref: V3 = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    const uAx = vNorm(vCross(w, ref)), vAx = vNorm(vCross(w, uAx));
    const LA = 6, LO = 10, base = P.length / 3, stride = LO + 1;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA, phi = f * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const pos = vAdd(vAdd(center, vMul(radial, radius * sp)), vMul(w, -cp * radius * 0.65));
        pushV(pos, vNorm(vAdd(vMul(radial, sp), vMul(w, -cp))), w, 3, f, j / LO, pid, 0.05, 0);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  const ramHornSpiral = (origin: V3, uAx: V3, vAx: V3, startAngle: number, radius: number, curlSign: number, turns = 1.15): V3[] => {
    const pts: V3[] = [];
    const steps = 10;
    const cOffX = -Math.cos(startAngle) * radius, cOffY = -Math.sin(startAngle) * radius;
    for (let k = 0; k <= steps; k++) {
      const f = k / steps, ang = startAngle + f * Math.PI * 2 * turns * curlSign, r = radius * (1 - 0.68 * f);
      pts.push(vAdd(origin, vAdd(vMul(uAx, cOffX + Math.cos(ang) * r), vMul(vAx, cOffY + Math.sin(ang) * r))));
    }
    return pts;
  };

  // 1) HAND-HEWN 8-POINT CHAMFERED SQUARED ČIČMANY TIMBER LOG BEAMS (`ss = 0`) WITH CRISP PAINTED BANDS!
  const { all: anchors, hubs, paths } = collectHeritageAnchors(motifs);

  paths.forEach((path, pIdx) => {
    const pts = path.pts;
    if (pts.length < 2) return;
    const pid = pieceCursor++;
    const bandKind = pIdx % 4;
    const hw = (path.kind === 'rung' ? 0.24 : path.kind === 'loop' ? 0.30 : 0.44) * S;
    const ch = hw * 0.82;
    const timberProfile: [number, number, boolean][] = [
      [-ch, hw, true], [ch, hw, false],
      [hw, ch, true], [hw, -ch, false],
      [ch, -hw, true], [-ch, -hw, false],
      [-hw, -ch, true], [-hw, ch, false],
    ];
    const TP = timberProfile.length;
    const M = pts.length;
    const sArc: number[] = [0];
    // Normalize arc length by S so the Čičmany GLSL shader paints razor-crisp life-size hearts/arrows/chevrons!
    for (let i = 1; i < M; i++) sArc.push(sArc[i - 1] + vLen(vSub(pts[i], pts[i - 1])) / S);

    const rings: V3[][] = [];
    for (let i = 0; i < M; i++) {
      const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(M - 1, i + 1)];
      const tan = vNorm(vSub(pNext, pPrev));
      let faceZ = vSub(viewZ, vMul(tan, vDot(viewZ, tan)));
      if (vLen(faceZ) < 0.20) faceZ = vSub(viewY, vMul(tan, vDot(viewY, tan)));
      faceZ = vNorm(faceZ);
      const right = vNorm(vCross(tan, faceZ));
      rings.push(timberProfile.map(([bx, by]) => vAdd(vAdd(pts[i], vMul(right, bx)), vMul(faceZ, by))));
    }
    for (let i = 0; i < M - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let j = 0; j < TP; j++) {
        const j1 = (j + 1) % TP;
        const isMainFace = timberProfile[j][2];
        addFlatQuad(
          r0[j], r1[j], r1[j1], r0[j1],
          sArc[i], isMainFace ? 0.0 : -0.5,
          sArc[i + 1], isMainFace ? 1.0 : -0.5,
          0, pid, isMainFace ? 0.12 : 0.28, bandKind,
        );
      }
    }
    // End-caps + iconic double ram's-horn gable finials on open nucleic tips!
    for (const [r, endIdx, flip] of [[rings[0], 0, true], [rings[M - 1], M - 1, false]] as const) {
      const cPt = vMul(r.reduce((acc, q) => vAdd(acc, q), [0, 0, 0] as V3), 1 / TP);
      for (let j = 0; j < TP; j++) {
        const j1 = (j + 1) % TP;
        const a = flip ? r[j1] : r[j], b = flip ? r[j] : r[j1];
        const cr = vCross(vSub(a, cPt), vSub(b, cPt)), cl = vLen(cr);
        if (cl < 1e-6) continue;
        const fn = vMul(cr, 1 / cl), tan = vNorm(vSub(a, cPt));
        const i0 = pushV(cPt, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind);
        const i1 = pushV(a, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind);
        const i2 = pushV(b, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind);
        IDX.push(i0, i1, i2);
      }
      if (path.isTip && M >= 3) {
        const prevPt = endIdx === 0 ? pts[1] : pts[M - 2];
        const outDir = vNorm(vSub(pts[endIdx], prevPt));
        let side = vCross(outDir, viewZ);
        if (vLen(side) < 0.2) side = vCross(outDir, viewY);
        side = vNorm(side);
        const face = vNorm(vCross(side, outDir));
        const faceOut = vDot(face, viewZ) >= 0 ? face : vMul(face, -1);
        const finPid = pieceCursor++;
        const tipBase = vAdd(pts[endIdx], vMul(outDir, 0.05 * S));
        for (const sgn of [-1, 1]) {
          emitReliefStroke(ramHornSpiral(tipBase, side, outDir, sgn > 0 ? 0 : Math.PI, 0.34 * S, sgn, 1.05), faceOut, 0.050 * S, 0.07 * S, finPid, false, true);
        }
        emitReliefStroke([
          vAdd(vAdd(tipBase, vMul(side, -0.24 * S)), vMul(outDir, 0.46 * S)),
          vAdd(tipBase, vMul(outDir, 0.20 * S)),
          vAdd(vAdd(tipBase, vMul(side,  0.24 * S)), vMul(outDir, 0.46 * S)),
        ], faceOut, 0.042 * S, 0.07 * S, finPid, false, true);
        emitPearlDot(vAdd(vAdd(tipBase, vMul(outDir, 0.42 * S)), vMul(faceOut, 0.04 * S)), 0.068 * S, faceOut, finPid);
      }
    }
  });

  // 2) EXACT 3D SCULPTED ČIČMANY RAM'S-HORN DIAMOND MEDALLION PLAQUES (`ss = 1 & 2`)!
  const addCicmanyDiamondPlaque = (center: V3, normalHint: V3, radius: number, variant: number) => {
    const face = vNorm(vAdd(vMul(viewZ, 0.84), vMul(vDot(normalHint, viewZ) >= 0 ? normalHint : vMul(normalHint, -1), 0.16)));
    const ref: V3 = Math.abs(vDot(face, viewY)) < 0.88 ? viewY : viewX;
    const uAx = vNorm(vCross(ref, face)), vAx = vNorm(vCross(face, uAx));
    const pid = pieceCursor++;
    const thick = 0.15 * S, dR = radius * 0.96;
    const fPts: V3[] = [
      vAdd(vAdd(center, vMul(vAx,  dR)), vMul(face, thick)),
      vAdd(vAdd(center, vMul(uAx,  dR)), vMul(face, thick)),
      vAdd(vAdd(center, vMul(vAx, -dR)), vMul(face, thick)),
      vAdd(vAdd(center, vMul(uAx, -dR)), vMul(face, thick)),
    ];
    const bPts = fPts.map((q) => vSub(q, vMul(face, thick * 2)));
    addFlatQuad(fPts[0], fPts[1], fPts[2], fPts[3], 0, 0, 1, 1, 2, pid, 0.08, 0);
    addFlatQuad(bPts[3], bPts[2], bPts[1], bPts[0], 0, 0, 1, 1, 2, pid, 0.28, 0);
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      addFlatQuad(bPts[k], bPts[k1], fPts[k1], fPts[k], 0, 0, 1, 1, 2, pid, 0.22, 0);
    }
    for (const sideS of [1, -1]) {
      const fS = vMul(face, sideS);
      const lift = vAdd(center, vMul(fS, thick + 0.01 * S));
      const relPid = pieceCursor++;
      const sw = radius * 0.058, sh = 0.060 * S;
      const outerD: V3[] = [vAdd(lift, vMul(vAx, radius * 0.80)), vAdd(lift, vMul(uAx, radius * 0.80)), vAdd(lift, vMul(vAx, -radius * 0.80)), vAdd(lift, vMul(uAx, -radius * 0.80))];
      emitReliefStroke(outerD, fS, sw, sh, relPid, true);
      const innerD: V3[] = [vAdd(lift, vMul(vAx, radius * 0.50)), vAdd(lift, vMul(uAx, radius * 0.50)), vAdd(lift, vMul(vAx, -radius * 0.50)), vAdd(lift, vMul(uAx, -radius * 0.50))];
      emitReliefStroke(innerD, fS, sw * 0.82, sh * 0.9, relPid, true);

      // 4 twin curling 3D ram's-horn scrolls blooming from all 4 diamond corners!
      const cornerDirs: [V3, V3][] = [[vAx, uAx], [uAx, vMul(vAx, -1)], [vMul(vAx, -1), vMul(uAx, -1)], [vMul(uAx, -1), vAx]];
      for (const [outV, tanV] of cornerDirs) {
        const cornerPt = vAdd(lift, vMul(outV, radius * 0.80));
        for (const sgn of [-1, 1]) {
          emitReliefStroke(ramHornSpiral(cornerPt, tanV, outV, sgn > 0 ? 0 : Math.PI, radius * 0.21, sgn, 1.0), fS, sw * 0.78, sh * 0.92, relPid, false, true);
        }
      }
      // 12 raised 3D lime-white pearl dots tucked between outer & inner diamond frames!
      for (let e = 0; e < 4; e++) {
        const a = outerD[e], b = outerD[(e + 1) % 4], ia = innerD[e], ib = innerD[(e + 1) % 4];
        for (const t of [0.25, 0.5, 0.75]) {
          const midDot = vAdd(vMul(vAdd(vAdd(vMul(a, 1 - t), vMul(b, t)), vAdd(vMul(ia, 1 - t), vMul(ib, t))), 0.5), vMul(fS, sh * 0.4));
          emitPearlDot(midDot, radius * 0.044, fS, relPid);
        }
      }
      if (variant % 2 === 0) {
        for (const [dVec, pVec] of [[vAx, uAx], [vMul(vAx, -1), uAx], [uAx, vAx], [vMul(uAx, -1), vAx]] as [V3, V3][]) {
          const tip = vAdd(lift, vMul(dVec, radius * 0.34));
          emitReliefStroke([vAdd(lift, vMul(dVec, radius * 0.08)), tip], fS, sw * 0.72, sh, relPid);
          emitReliefStroke([vAdd(vAdd(lift, vMul(dVec, radius * 0.20)), vMul(pVec, -radius * 0.11)), tip, vAdd(vAdd(lift, vMul(dVec, radius * 0.20)), vMul(pVec, radius * 0.11))], fS, sw * 0.68, sh, relPid);
        }
      } else {
        const d1 = vNorm(vAdd(uAx, vAx)), d2 = vNorm(vSub(uAx, vAx));
        emitReliefStroke([vAdd(lift, vMul(d1, -radius * 0.26)), vAdd(lift, vMul(d1, radius * 0.26))], fS, sw * 0.85, sh, relPid);
        emitReliefStroke([vAdd(lift, vMul(d2, -radius * 0.26)), vAdd(lift, vMul(d2, radius * 0.26))], fS, sw * 0.85, sh, relPid);
      }
      emitPearlDot(vAdd(lift, vMul(fS, sh * 0.5)), radius * 0.056, fS, relPid);
    }
  };

  // 3) EXACT 3D SCULPTED ČIČMANY DIAGONAL CROSS-STARS WITH 4 SQUARE-SPIRAL GREEK-KEY HOOKS (`ss = 1 & 2`)!
  const addCicmanyCrossStar = (center: V3, scale: number) => {
    const face = viewZ, uAx = viewX, vAx = viewY, pid = pieceCursor++;
    const thick = 0.12 * S, armLen = 0.92 * scale, armW = 0.16 * scale;
    const diags: [V3, V3][] = [
      [vNorm(vAdd(uAx, vAx)), vNorm(vSub(vAx, uAx))],
      [vNorm(vSub(uAx, vAx)), vNorm(vAdd(uAx, vAx))],
      [vNorm(vMul(vAdd(uAx, vAx), -1)), vNorm(vSub(uAx, vAx))],
      [vNorm(vSub(vAx, uAx)), vNorm(vMul(vAdd(uAx, vAx), -1))],
    ];
    for (const [dVec, pVec] of diags) {
      const a0 = vAdd(center, vMul(pVec, -armW)), a1 = vAdd(center, vMul(pVec, armW));
      const b1 = vAdd(vAdd(center, vMul(dVec, armLen)), vMul(pVec, armW)), b0 = vAdd(vAdd(center, vMul(dVec, armLen)), vMul(pVec, -armW));
      const fa0 = vAdd(a0, vMul(face, thick)), fa1 = vAdd(a1, vMul(face, thick)), fb1 = vAdd(b1, vMul(face, thick)), fb0 = vAdd(b0, vMul(face, thick));
      const ba0 = vSub(a0, vMul(face, thick)), ba1 = vSub(a1, vMul(face, thick)), bb1 = vSub(b1, vMul(face, thick)), bb0 = vSub(b0, vMul(face, thick));
      addFlatQuad(fa0, fb0, fb1, fa1, 0, 0, 1, 1, 2, pid, 0.10, 0);
      addFlatQuad(ba1, bb1, bb0, ba0, 0, 0, 1, 1, 2, pid, 0.28, 0);
      addFlatQuad(ba0, bb0, fb0, fa0, 0, 0, 1, 1, 2, pid, 0.22, 0);
      addFlatQuad(fa1, fb1, bb1, ba1, 0, 0, 1, 1, 2, pid, 0.22, 0);
      addFlatQuad(bb0, bb1, fb1, fb0, 0, 0, 1, 1, 2, pid, 0.22, 0);
      for (const sideS of [1, -1]) {
        const fS = vMul(face, sideS), lift = vAdd(center, vMul(fS, thick + 0.01 * S));
        const sw = 0.038 * scale, sh = 0.052 * S;
        const tipNotch = vAdd(lift, vMul(dVec, armLen * 0.84));
        emitReliefStroke([
          vAdd(vAdd(lift, vMul(dVec, armW * 0.8)), vMul(pVec, -armW * 0.82)),
          vAdd(vAdd(lift, vMul(dVec, armLen * 0.96)), vMul(pVec, -armW * 0.82)),
          tipNotch,
          vAdd(vAdd(lift, vMul(dVec, armLen * 0.96)), vMul(pVec,  armW * 0.82)),
          vAdd(vAdd(lift, vMul(dVec, armW * 0.8)), vMul(pVec,  armW * 0.82)),
        ], fS, sw, sh, pieceCursor++);
        for (const f of [0.40, 0.64]) {
          emitReliefStroke([
            vAdd(vAdd(lift, vMul(dVec, armLen * (f - 0.10))), vMul(pVec, -armW * 0.72)),
            vAdd(lift, vMul(dVec, armLen * (f + 0.06))),
            vAdd(vAdd(lift, vMul(dVec, armLen * (f - 0.10))), vMul(pVec,  armW * 0.72)),
          ], fS, sw * 0.85, sh, pieceCursor++);
        }
      }
    }
    const quads: [V3, V3][] = [[vAx, uAx], [vMul(vAx, -1), vMul(uAx, -1)], [uAx, vMul(vAx, -1)], [vMul(uAx, -1), vAx]];
    for (const [qOut, qSide] of quads) {
      const qBase = vAdd(center, vMul(qOut, 0.44 * scale)), rS = 0.17 * scale;
      emitReliefStroke([
        vAdd(qBase, vMul(qSide, -rS)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 1.15)), vMul(qSide, -rS)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 1.15)), vMul(qSide,  rS)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 0.18)), vMul(qSide,  rS)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 0.18)), vMul(qSide, -rS * 0.35)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 0.72)), vMul(qSide, -rS * 0.35)),
        vAdd(vAdd(qBase, vMul(qOut, rS * 0.72)), vMul(qSide,  rS * 0.35)),
      ], face, 0.034 * scale, 0.060 * S, pieceCursor++, false, true);
    }
    emitPearlDot(vAdd(center, vMul(face, thick + 0.04 * S)), 0.088 * scale, face, pieceCursor++);
  };

  // Place 6-7 authentic Ram's-Horn Diamond Medallion Plaques + 5 Diagonal Cross-Stars evenly across ALL chains/strands!
  const plaqueHubs = farthestPick(hubs, 7);
  const usedPts: V3[] = [];
  plaqueHubs.forEach((ph, pi) => {
    usedPts.push(ph.pos);
    addCicmanyDiamondPlaque(vAdd(ph.pos, vMul(viewZ, 0.36 * S)), ph.normal, (1.12 + 0.16 * hash(pi * 23)) * S, pi);
  });
  const outerPoolC = [...anchors].sort((a, b) => vLen(vSub(b.pos, motifs.center)) - vLen(vSub(a.pos, motifs.center))).slice(0, Math.min(anchors.length, 44));
  const crossHubs = farthestPick(outerPoolC, 5, usedPts, 2.1 * S);
  crossHubs.forEach((ch, ci) => {
    usedPts.push(ch.pos);
    addCicmanyCrossStar(vAdd(ch.pos, vMul(viewZ, 0.30 * S)), (0.98 + 0.16 * hash(ci * 37)) * S);
  });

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
