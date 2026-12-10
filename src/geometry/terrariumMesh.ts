/**
 * Serene Kyoto Forest Moss Sanctuary ("Forest Moss" - Studio Ghibli / Zen Moss Garden).
 *
 * Ultra-smooth, sculpted, calm botanical sanctuary with zero spiky needles or pointy stumps,
 * brought gently to life by real-time rolling wind motion across leaves, ferns, vines, blossoms,
 * and butterflies:
 *   - `ss = 0`: Smooth water-worn river basalt generously carpeted in velvety moss (flex = 0)
 *   - `ss = 6`: Sunken organic velvet pillow-moss hills (`phys.w = 0`, flex = 0) & lush overlapping
 *               rounded woodland fern fronds (`phys.w = 1`, flex > 0 swaying smoothly in wind)
 *   - `ss = 1`: Broad, smooth sculpted botanical leaf rosettes (oxalis / hosta / lily-of-the-valley)
 *               and graceful cascading trailing ivy vines with rounded heart leaves (flex > 0)
 *   - `ss = 2`: Smooth curving mossy bonsai root-arch (rounded organic curve, zero pointy spikes)
 *   - `ss = 3`: Dewy satin woodland toadstools with curved cream stems (flex = 0)
 *   - `ss = 4`: Plump sculpted 5-petal woodland blossoms nestled in moss gently nodding in breeze
 *   - `ss = 5`: Three living butterflies naturally perched on crests & blossoms gently breathing wings
 *
 * Vertex attribute contract:
 *   - `aPhys.x` = ambient occlusion (0..1)
 *   - `aPhys.y` = upwardness `dot(normal, viewY)` (-1..1)
 *   - `aPhys.z` = wind flexibility `0..1` (0 = rigid anchor, 1 = supple swaying leaf/wing tip)
 *   - `aPhys.w` = sub-material flag (`0` = pillow moss hill, `1` = lush woodland fern on `ss = 6`)
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import type { MacroMotifs } from './macroMotifs';
import { extractFlowTrails } from './flowRibbon';

export interface TerrariumOptions {
  /** Density budget for sculpted botanical leaves & trailing ivy vines (default 3800). */
  grassCount?: number;
  /** Number of smooth curving bonsai mossy arches (default 1). */
  stumps?: number;
  /** Number of dewy woodland mushroom clusters (default 9). */
  mushrooms?: number;
  /** Number of plump 5-petal woodland blossom clusters (default 20). */
  flowers?: number;
  /** Include 3 living multi-species butterflies (default true). */
  butterfly?: boolean;
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
  /** When set, builds a native 1:1 Angstrom macromolecular moss sanctuary along real protein/DNA/RNA curves. */
  macroMotifs?: MacroMotifs;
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

/** Gentle, organic river-stone low-frequency swell (smooth water-worn basalt, zero sharp chips). */
function smoothStoneSwell(x: number, y: number, z: number, seed: number): number {
  const s = seed * 0.53;
  const n1 = Math.sin(x * 1.05 + s) * Math.cos(y * 1.02 - s * 0.7) + Math.sin(z * 1.15 + x * 0.62);
  const n2 = Math.cos(x * 1.95 - z * 1.85 + s) * Math.sin(y * 1.90 + x * 1.35);
  return n1 * 0.58 + n2 * 0.26;
}

function fairCurve(pts: V[], passes: number, closed = false): V[] {
  const n = pts.length;
  if (n < 3 || passes <= 0) return pts;
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const next: V[] = [];
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) {
        next.push(cur[i]);
        continue;
      }
      const a = cur[(i - 1 + n) % n];
      const m = cur[i];
      const c = cur[(i + 1) % n];
      next.push([
        0.25 * a[0] + 0.5 * m[0] + 0.25 * c[0],
        0.25 * a[1] + 0.5 * m[1] + 0.25 * c[1],
        0.25 * a[2] + 0.5 * m[2] + 0.25 * c[2],
      ]);
    }
    cur = next;
  }
  return cur;
}

function upsampleCR(pts: V[], subPerSeg: number, closed = false): V[] {
  const n = pts.length;
  if (n < 2 || subPerSeg <= 1) return pts;
  const out: V[] = [];
  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subPerSeg; s++) {
      const f = s / subPerSeg;
      const f2 = f * f;
      const f3 = f2 * f;
      const c = (a: number, b: number, d: number, e: number) =>
        0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
      out.push([
        c(p0[0], p1[0], p2[0], p3[0]),
        c(p0[1], p1[1], p2[1], p3[1]),
        c(p0[2], p1[2], p2[2], p3[2]),
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

export function buildTerrariumMesh(mol: Molecule, options: TerrariumOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  // Calm shared forest breeze vector for organic directional flow
  const breezeSweep: V = norm(add(mul(viewX, 0.86), mul(viewZ, 0.36)));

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
    flex = 0.0, subFlag = 0.0,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, dot(nrm, viewY), flex, subFlag);
    EL.push(0.50, 0.56, 0.42, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Recompute silky-smooth averaged vertex normals & refresh upness (`PH[4*v+1]`) over a mesh slice. */
  const recomputeSmoothNormals = (vStart: number, triStart: number, updateStoneAO = false) => {
    const vCount = P.length / 3 - vStart;
    if (vCount <= 0) return;
    const acc = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - vStart;
        if (li >= 0 && li < vCount) {
          acc[3 * li] += cx;
          acc[3 * li + 1] += cy;
          acc[3 * li + 2] += cz;
        }
      }
    }
    for (let li = 0; li < vCount; li++) {
      const gx = acc[3 * li], gy = acc[3 * li + 1], gz = acc[3 * li + 2];
      const l = Math.hypot(gx, gy, gz);
      if (l > 1e-6) {
        const nx = gx / l, ny = gy / l, nz = gz / l;
        const vi = vStart + li;
        N[3 * vi] = nx; N[3 * vi + 1] = ny; N[3 * vi + 2] = nz;
        const up = nx * viewY[0] + ny * viewY[1] + nz * viewY[2];
        PH[4 * vi + 1] = up;
        if (updateStoneAO) {
          PH[4 * vi] = up < -0.10
            ? Math.min(0.64, 0.34 + (-up) * 0.28)
            : Math.max(0.03, 0.20 - up * 0.16);
        }
      }
    }
  };

  interface SurfaceTri { a: V; b: V; c: V; n: V; area: number; upness: number; comp: number; atomIdx: number }
  const stoneTris: SurfaceTri[] = [];

  const recordRangeTris = (triStart: number, comp: number, atomIdx: number) => {
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const a: V = [P[3 * i0], P[3 * i0 + 1], P[3 * i0 + 2]];
      const b: V = [P[3 * i1], P[3 * i1 + 1], P[3 * i1 + 2]];
      const c: V = [P[3 * i2], P[3 * i2 + 1], P[3 * i2 + 2]];
      const cr = cross(sub(b, a), sub(c, a));
      const cl = len(cr);
      if (cl < 1e-6) continue;
      const fn = mul(cr, 1 / cl);
      stoneTris.push({ a, b, c, n: fn, area: cl * 0.5, upness: dot(fn, viewY), comp, atomIdx });
    }
  };

  // =========================================================================
  // 1. SCULPTED WATER-WORN KYOTO RIVER-STONE & MOSS SANCTUARY (`ss = 0`, `flex = 0`)
  //    Organic, gently swelling water-worn river basalt tubes & stepping stones
  //    with rounded pebble domes and plush velvet moss carpeting on upper curves!
  // =========================================================================
  const motifs = options.macroMotifs;
  const isMacro = !!motifs;
  const baseEnt = motifs
    ? (motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0)
    : 0;
  const uS = motifs ? Math.max(1.12, Math.min(3.3, motifs.radius / 8.8)) : 1.0;
  let pieceCursor = 1;

  const macroPeakPool: { p: V; comp: number; atomIdx: number; yScore: number }[] = [];
  const ringCushionCenters: { p: V; up: V; rad: number; comp: number; atomIdx: number }[] = [];

  const stoneDeform = (p: V, amp = 0.075): V => {
    const a = amp * uS;
    const invS = 1 / uS;
    const d = smoothStoneSwell(p[0] * invS, p[1] * invS, p[2] * invS, seed) * a;
    return [p[0] + d * 0.52, p[1] + d * 0.82, p[2] + d * 0.52];
  };

  const addSmoothRiverTube = (
    pts: V[], radW: number, radH: number, comp: number, atomIdx: number, salt: number,
    closed = false, segs = 16,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const pid = pieceCursor++;
    const vStart = P.length / 3;
    const triStart = IDX.length;

    const tangents: V[] = [];
    for (let i = 0; i < M; i++) {
      const prev = closed ? pts[(i - 1 + M) % M] : pts[Math.max(0, i - 1)];
      const nxt = closed ? pts[(i + 1) % M] : pts[Math.min(M - 1, i + 1)];
      tangents.push(norm(sub(nxt, prev)));
    }
    const ups: V[] = [];
    const rights: V[] = [];
    for (let i = 0; i < M; i++) {
      const t = tangents[i];
      let up: V;
      if (i === 0) {
        up = sub(viewY, mul(t, dot(viewY, t)));
        if (len(up) < 0.16) up = sub(viewZ, mul(t, dot(viewZ, t)));
        up = norm(up);
      } else {
        const prevUp = ups[i - 1];
        const projPrev = sub(prevUp, mul(t, dot(prevUp, t)));
        const projY = sub(viewY, mul(t, dot(viewY, t)));
        if (len(projY) > 0.25 && len(projPrev) > 0.1) {
          up = norm(add(mul(norm(projPrev), 0.72), mul(norm(projY), 0.28)));
        } else if (len(projPrev) > 0.08) {
          up = norm(projPrev);
        } else {
          up = norm(cross(t, Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
        }
      }
      const right = norm(cross(t, up));
      ups.push(norm(cross(right, t)));
      rights.push(right);
      if (isMacro && i % 2 === 0) {
        macroPeakPool.push({
          p: pts[i],
          comp,
          atomIdx: i,
          yScore: dot(pts[i], viewY) + 0.25 * uS * hash(salt * 19 + i + seed),
        });
      }
    }

    const ringBaseIdx: number[] = [];
    for (let i = 0; i < M; i++) {
      const f = M > 1 ? i / (M - 1) : 0.5;
      // Rich organic boulder-like thickness swells (breaks up uniform "hose" silhouettes!)
      const swell = 0.88 + 0.22 * Math.sin(f * Math.PI * 3.5 + salt * 1.7)
                  + 0.09 * Math.cos(f * Math.PI * 6.0 - salt * 2.1);
      const rW = radW * swell;
      const rH = radH * swell;
      const base = P.length / 3;
      ringBaseIdx.push(base);
      for (let j = 0; j < segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        // Sculpted mossy-pillow top swelling smoothly out of the river stone
        const mossyCrown = sa > 0 ? 1.0 + 0.14 * sa * (0.6 + 0.4 * Math.sin(f * Math.PI * 5.0 + salt)) : 0.94;
        const raw = add(
          add(pts[i], mul(rights[i], ca * rW)),
          mul(ups[i], sa * rH * mossyCrown),
        );
        const pos = stoneDeform(raw, 0.068);
        const approxN = norm(add(mul(rights[i], ca), mul(ups[i], sa)));
        pushV(pos, approxN, tangents[i], 0, f, j / segs, pid, 0.18, comp, atomIdx, 0.0, 0.0);
      }
    }

    const segMax = closed ? M : M - 1;
    for (let i = 0; i < segMax; i++) {
      const r0 = ringBaseIdx[i];
      const r1 = ringBaseIdx[(i + 1) % M];
      for (let j = 0; j < segs; j++) {
        const j1 = (j + 1) % segs;
        IDX.push(r0 + j, r1 + j, r1 + j1);
        IDX.push(r0 + j, r1 + j1, r0 + j1);
      }
    }

    // Smooth rounded river-pebble hemispherical endcaps
    if (!closed) {
      const addCap = (endIdx: number, dirSign: number) => {
        const tOut = mul(tangents[endIdx], dirSign);
        const rRight = rights[endIdx];
        const rUp = ups[endIdx];
        const ctr = pts[endIdx];
        const rW = radW * 0.94;
        const rH = radH * 0.94;
        const capDepth = Math.min(rW, rH) * 0.88;
        let prevRing = ringBaseIdx[endIdx];
        const latSteps = 3;
        for (let lt = 1; lt <= latSteps; lt++) {
          const theta = (lt / (latSteps + 1)) * (Math.PI * 0.5);
          const cosT = Math.cos(theta), sinT = Math.sin(theta);
          const curRing = P.length / 3;
          for (let j = 0; j < segs; j++) {
            const ang = (j / segs) * Math.PI * 2;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const raw = add(
              add(add(ctr, mul(tOut, sinT * capDepth)), mul(rRight, ca * rW * cosT)),
              mul(rUp, sa * rH * cosT),
            );
            const pos = stoneDeform(raw, 0.035);
            const approxN = norm(add(add(mul(tOut, sinT), mul(rRight, ca * cosT)), mul(rUp, sa * cosT)));
            pushV(pos, approxN, tOut, 0, dirSign > 0 ? 1 : 0, j / segs, pid, 0.16, comp, atomIdx, 0.0, 0.0);
          }
          for (let j = 0; j < segs; j++) {
            const j1 = (j + 1) % segs;
            if (dirSign > 0) {
              IDX.push(prevRing + j, curRing + j, curRing + j1);
              IDX.push(prevRing + j, curRing + j1, prevRing + j1);
            } else {
              IDX.push(prevRing + j, curRing + j1, curRing + j);
              IDX.push(prevRing + j, prevRing + j1, curRing + j1);
            }
          }
          prevRing = curRing;
        }
        const pole = pushV(
          stoneDeform(add(ctr, mul(tOut, capDepth)), 0.025),
          tOut, rRight, 0, dirSign > 0 ? 1 : 0, 0.5, pid, 0.14, comp, atomIdx, 0.0, 0.0,
        );
        for (let j = 0; j < segs; j++) {
          const j1 = (j + 1) % segs;
          if (dirSign > 0) IDX.push(prevRing + j, pole, prevRing + j1);
          else IDX.push(prevRing + j, prevRing + j1, pole);
        }
      };
      addCap(0, -1);
      addCap(M - 1, 1);
    }

    recomputeSmoothNormals(vStart, triStart, true);
    recordRangeTris(triStart, comp, atomIdx);
  };

  if (motifs) {
    const railSnaps: { raw: V; smooth: V }[] = [];
    const baseR = Math.max(0.58, Math.min(1.24, 0.60 * uS));
    const subN = motifs.lod < 0.55 ? 2 : 3;
    const segs = motifs.lod < 0.55 ? 12 : 14;

    for (let ri = 0; ri < motifs.rails.length; ri++) {
      const rl = motifs.rails[ri];
      if (rl.spine.length < 2) continue;
      const raw = rl.spine.map((s) => s.pos as V);
      const faired = fairCurve(raw, 2);
      for (let i = 0; i < raw.length; i++) railSnaps.push({ raw: raw[i], smooth: faired[i] });
      addSmoothRiverTube(upsampleCR(faired, subN), baseR * 1.15, baseR * 0.96, baseEnt, ri, 100 + ri, false, segs);
    }
    const snapRail = (p: V): V => {
      let bestD2 = 16.0, best = p;
      for (const rs of railSnaps) {
        const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
      }
      return best;
    };
    const bpStep = motifs.basePairs.length > 140 ? 2 : 1;
    for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
      const bp = motifs.basePairs[bi];
      const pA = snapRail(bp.pA as V);
      const pB = bp.isPaired ? snapRail(bp.pB as V) : (bp.pB as V);
      const mid = add(mul(add(pA, pB), 0.5), mul(viewY, 0.24 * uS));
      addSmoothRiverTube(upsampleCR([pA, mid, pB], 2), baseR * 0.66, baseR * 0.56, baseEnt, bi, 300 + bi, false, 10);
    }
    for (const hx of motifs.helices) {
      if (hx.spine.length < 2) continue;
      const smooth = upsampleCR(fairCurve(hx.spine.map((s) => s.pos as V), 2), subN);
      addSmoothRiverTube(smooth, baseR * 1.16, baseR * 0.98, baseEnt, hx.index, 500 + hx.index, false, segs);
    }
    for (const st of motifs.strands) {
      if (st.spine.length < 2) continue;
      const smooth = upsampleCR(fairCurve(st.spine.map((s) => s.pos as V), 2), 2);
      addSmoothRiverTube(smooth, baseR * 1.48, baseR * 0.72, baseEnt, st.index, 700 + st.index, false, segs);
    }
    for (const lp of motifs.loops) {
      if (lp.spine.length < 2) continue;
      const smooth = upsampleCR(fairCurve(lp.spine.map((s) => s.pos as V), 2), 2);
      addSmoothRiverTube(smooth, baseR * 0.76, baseR * 0.68, baseEnt, lp.index, 900 + lp.index, false, 10);
    }
  } else {
    const trails = extractFlowTrails(mol, visible);

    trails.forEach((trail, tIdx) => {
      const comp = trail.componentIndex;
      const nAt = trail.atoms.length;
      if (nAt === 1) {
        const atom = mol.atoms[trail.atoms[0]];
        const c = posOf(atom.index);
        addSmoothRiverTube([add(c, mul(viewX, -0.35)), add(c, mul(viewX, 0.35))], 0.56, 0.44, comp, atom.index, tIdx + 17, false, 16);
        return;
      }
      const rawPts = trail.atoms.map((ai) => posOf(ai));
      const smoothed = upsampleCR(fairCurve(rawPts, 1, trail.closed), 3, trail.closed);
      const radScale = !trail.closed && nAt === 2 ? 0.78 : 1.0;
      addSmoothRiverTube(smoothed, 0.54 * radScale, 0.43 * radScale, comp, trail.atoms[0], tIdx * 13 + 7, trail.closed, 16);
    });

    // Smooth softly domed river-stone stepping pebbles inside roughly horizontal molecular rings
    mol.rings.forEach((ring, rIdx) => {
      const rAt = ring.atoms.filter((i) => visible[i]);
      if (rAt.length < 3 || rAt.length > 8) return;
      let ctr: V = [0, 0, 0];
      for (const ai of rAt) ctr = add(ctr, posOf(ai));
      ctr = mul(ctr, 1 / rAt.length);
      let avgR = 0;
      for (const ai of rAt) avgR += len(sub(posOf(ai), ctr));
      avgR /= rAt.length;

      // Compute true 3D ring plane normal; keep steep vertical rings as airy open mossy stone arches!
      let ringN: V = [0, 0, 0];
      for (let i = 0; i < rAt.length; i++) {
        const va = sub(posOf(rAt[i]), ctr);
        const vb = sub(posOf(rAt[(i + 1) % rAt.length]), ctr);
        ringN = add(ringN, cross(va, vb));
      }
      ringN = len(ringN) > 1e-4 ? norm(ringN) : viewY;
      if (dot(ringN, viewY) < 0) ringN = mul(ringN, -1);
      if (dot(ringN, viewY) < 0.45) return;

      const pid = pieceCursor++;
      const comp = mol.atoms[rAt[0]].componentIndex;
      ringCushionCenters.push({ p: add(ctr, mul(ringN, 0.14)), up: ringN, rad: avgR * 0.86, comp, atomIdx: rAt[0] });

      const vStart = P.length / 3;
      const triStart = IDX.length;
      const segs = 18;
      const lat = 6;
      const [uAx, vAx] = basisFrom(ringN);
      const hPad = 0.30;
      for (let li = 0; li <= lat; li++) {
        const phi = (li / lat) * Math.PI;
        const sinP = Math.sin(phi), cosP = Math.cos(phi);
        for (let j = 0; j < segs; j++) {
          const ang = (j / segs) * Math.PI * 2;
          const wobble = 1 + 0.08 * Math.sin(ang * 3 + rIdx * 2.1);
          const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
          const raw = add(add(ctr, mul(radial, avgR * 0.92 * sinP * wobble)), mul(ringN, cosP * hPad));
          const pos = stoneDeform(raw, 0.032);
          const nrm = norm(add(mul(radial, sinP), mul(ringN, cosP)));
          pushV(pos, nrm, uAx, 0, li / lat, j / segs, pid, 0.16, comp, rAt[0], 0.0, 0.0);
        }
      }
      for (let li = 0; li < lat; li++) {
        const r0 = vStart + li * segs;
        const r1 = vStart + (li + 1) * segs;
        for (let j = 0; j < segs; j++) {
          const j1 = (j + 1) % segs;
          IDX.push(r0 + j, r1 + j, r1 + j1);
          IDX.push(r0 + j, r1 + j1, r0 + j1);
        }
      }
      recomputeSmoothNormals(vStart, triStart, true);
      recordRangeTris(triStart, comp, rAt[0]);
    });
  }

  // Upward-biased surface sampling CDF (strictly favors sunlit upper curves & crests)
  const cdf = new Float64Array(stoneTris.length);
  let totalW = 0;
  for (let t = 0; t < stoneTris.length; t++) {
    const tr = stoneTris[t];
    const upWeight = tr.upness > -0.10 ? Math.pow(tr.upness + 0.45, 2.2) : 0.06;
    totalW += tr.area * upWeight;
    cdf[t] = totalW;
  }

  const pickStonePt = (uRand: number, kSeed: number) => {
    let lo = 0, hi = stoneTris.length - 1;
    const target = uRand * totalW;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const tr = stoneTris[lo];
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

  // =========================================================================
  // 2. SUNKEN VELVET PILLOW-MOSS HILLS (`ss = 6`, `phys.w = 0`, `flex = 0`)
  //    Deeply embedded organic multi-lobe moss mounds ONLY on true upward crests
  //    (`upness > 0.42`) and ring centers — zero floating sideways green pancakes!
  // =========================================================================
  const addMossPillow = (
    center: V, upNormal: V, radA: number, radB: number, height: number,
    pid: number, comp: number, atomIdx: number, salt: number,
  ) => {
    const [uAx, vAx, wAx] = basisFrom(upNormal);
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const segs = 16;
    const rings = 7;
    // Sink base deeply into the stone so moss hugs the curve like real Kyoto garden moss
    const sunkCenter = add(center, mul(wAx, -height * 0.32));
    for (let ri = 0; ri <= rings; ri++) {
      const f = ri / rings;
      const theta = f * Math.PI * 0.5;
      const radialEnv = Math.cos(theta);
      // Soft rolling pillow profile (plump shoulders, calm rounded dome)
      const lift = Math.pow(Math.sin(theta), 0.82) * height;
      const ao = (1 - f) * (1 - f) * 0.52 + 0.03;
      for (let j = 0; j < segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const lobe = 1.0
          + 0.14 * Math.cos(ang * 3 + salt * 1.9) * (1 - 0.55 * f)
          + 0.08 * Math.sin(ang * 5 - salt * 2.3) * (1 - 0.65 * f);
        const microMound = 1.0 + 0.08 * Math.sin(ang * 4 + f * 5.0 + salt) * Math.sin(f * Math.PI);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const p = add(
          add(add(sunkCenter, mul(uAx, ca * radA * radialEnv * lobe)), mul(vAx, sa * radB * radialEnv * lobe)),
          mul(wAx, lift * microMound),
        );
        const nApprox = norm(add(add(mul(uAx, ca * radialEnv), mul(vAx, sa * radialEnv)), mul(wAx, Math.max(0.25, Math.sin(theta)))));
        pushV(p, nApprox, uAx, 6, f, j / segs, pid, ao, comp, atomIdx, 0.0, 0.0);
      }
    }
    for (let ri = 0; ri < rings; ri++) {
      const r0 = vStart + ri * segs;
      const r1 = vStart + (ri + 1) * segs;
      for (let j = 0; j < segs; j++) {
        const j1 = (j + 1) % segs;
        IDX.push(r0 + j, r1 + j, r1 + j1);
        IDX.push(r0 + j, r1 + j1, r0 + j1);
      }
    }
    recomputeSmoothNormals(vStart, triStart, false);
  };

  // Plush multi-hill moss meadows blanketing every molecular ring hollow
  ringCushionCenters.forEach((rc, idx) => {
    const pid = pieceCursor++;
    const r = Math.max(0.46, rc.rad);
    addMossPillow(rc.p, rc.up, r * 0.96, r * 0.86, r * 0.48, pid, rc.comp, rc.atomIdx, idx + 11);
    const [uAx, vAx] = basisFrom(rc.up);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + hash(idx * 23 + k * 41 + seed) * 0.8;
      const off = add(mul(uAx, Math.cos(a) * r * 0.46), mul(vAx, Math.sin(a) * r * 0.46));
      addMossPillow(add(rc.p, off), rc.up, r * 0.56, r * 0.50, r * 0.34, pid, rc.comp, rc.atomIdx, idx * 5 + k + 50);
    }
  });

  // Scatter sunken velvet moss pillow hills ONLY on genuinely upward stone crests (`upness > 0.42`)
  const nPillows = isMacro
    ? (stoneTris.length > 6000 ? 74 : 58)
    : Math.min(46, Math.max(24, Math.round(totalW * 0.30)));
  const pillowGain = isMacro ? 1.12 * uS : 1.0;
  const pillowPlaced: V[] = [];
  for (let attempt = 0; attempt < nPillows * 4 && pillowPlaced.length < nPillows && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 19 + seed * 31), attempt + 400);
    if (sp.upness < 0.42) continue;
    if (pillowPlaced.some((q) => len(sub(q, sp.pos)) < 0.52 * uS)) continue;
    pillowPlaced.push(sp.pos);
    const pid = pieceCursor++;
    const upDir = norm(add(mul(sp.n, 0.45), mul(viewY, 0.85)));
    const rA = (0.34 + 0.24 * hash(attempt * 31 + seed)) * pillowGain;
    const rB = rA * (0.80 + 0.30 * hash(attempt * 47 + seed));
    const h = rA * (0.46 + 0.16 * hash(attempt * 59 + seed));
    addMossPillow(sp.pos, upDir, rA, rB, h, pid, sp.comp, sp.atomIdx, attempt + 100);
    const [uAx, vAx] = basisFrom(upDir);
    const sAng = hash(attempt * 73 + seed) * Math.PI * 2;
    const sOff = add(mul(uAx, Math.cos(sAng) * rA * 0.52), mul(vAx, Math.sin(sAng) * rB * 0.52));
    addMossPillow(add(sp.pos, sOff), upDir, rA * 0.60, rB * 0.54, h * 0.74, pid, sp.comp, sp.atomIdx, attempt + 300);
  }

  // =========================================================================
  // 3. SCULPTED SMOOTH BOTANICAL LEAF BUILDER (ZERO NEEDLES! ZERO SPIKES!)
  //    True 3D double-curved organic leaf with gentle central midrib fold,
  //    plump rounded teardrop/heart/oval contour, recomputed smooth normals,
  //    and graceful real-time wind sway (`flex = pow(u, 1.55) * maxFlex`)!
  // =========================================================================
  const addSculptedLeaf = (
    root: V, growDir: V, archDir: V, length: number, maxWidth: number,
    ss: number, tone: number, pid: number, comp: number, atomIdx: number,
    maxFlex: number, subFlag = 0.0, shape: 'teardrop' | 'heart' | 'ribbon' = 'teardrop',
    baseFlex = 0.0,
  ) => {
    const d0 = norm(growDir);
    const sw = norm(archDir);
    let side = cross(d0, sw);
    if (len(side) < 0.08) side = cross(d0, Math.abs(d0[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0]);
    side = norm(side);
    const leafUp = norm(cross(side, d0));

    const segs = shape === 'ribbon' ? 6 : 5;
    const vStart = P.length / 3;
    const triStart = IDX.length;

    // 3 columns per station: Left margin, Center midrib (gently cupped), Right margin!
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      // Graceful parabolic botanical arch
      const archAmt = shape === 'ribbon' ? 0.55 : 0.38;
      const spine = add(add(root, mul(d0, length * u)), mul(sw, length * u * u * archAmt));

      // Plump, rounded botanical silhouette (NEVER a razor needle!)
      let wEnv: number;
      if (shape === 'heart') {
        // Soft clover / ivy heart leaf: plump lower-mid lobes, rounded apex
        wEnv = Math.sin(Math.pow(u, 0.72) * Math.PI);
      } else if (shape === 'ribbon') {
        // Smooth hosta / sweet-flag broad ribbon: wide gentle swell, softly rounded tip
        wEnv = Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.75);
      } else {
        // Lush teardrop woodland leaf: plump belly at u=0.45, smooth organic rounded tip
        wEnv = Math.sin(Math.pow(u, 0.76) * Math.PI);
      }
      const w = maxWidth * Math.max(0.02, wEnv);
      // Gentle natural V-cupping along the leaf edges (catches specular sheen like a real leaf!)
      const cupLift = w * 0.22 * Math.sin(u * Math.PI);
      const ao = (1 - u) * (1 - u) * 0.42 + 0.02;
      const flex = baseFlex + Math.pow(u, 1.55) * (maxFlex - baseFlex);
      const pL = add(add(spine, mul(side, -w)), mul(leafUp, cupLift));
      const pC = spine;
      const pR = add(add(spine, mul(side, w)), mul(leafUp, cupLift));

      const tan = norm(add(d0, mul(sw, 2 * archAmt * u)));
      pushV(pL, leafUp, tan, ss, u, 0.08 + 0.14 * tone, pid, ao, comp, atomIdx, flex, subFlag);
      pushV(pC, leafUp, tan, ss, u, 0.50, pid, ao * 1.15, comp, atomIdx, flex, subFlag);
      pushV(pR, leafUp, tan, ss, u, 0.78 + 0.14 * tone, pid, ao, comp, atomIdx, flex, subFlag);
    }

    for (let s = 0; s < segs; s++) {
      const r0 = vStart + s * 3;
      const r1 = r0 + 3;
      // Left half quad
      IDX.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
      // Right half quad
      IDX.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
    }
    recomputeSmoothNormals(vStart, triStart, false);
  };

  // =========================================================================
  // 4. LUSH, BROAD SCULPTED BOTANICAL LEAF ROSETTES & CALM SWAYING LEAVES (`ss = 1`)
  //    Replaces all spiky hair grass with calm, lush Studio Ghibli leaf rosettes,
  //    clovers, broad arched hosta leaves, and solid-stemmed trailing ivy vines!
  // =========================================================================
  const addSmoothVineStem = (
    root: V, stemGrow: V, stemSw: V, vLen: number, rStart: number,
    pid: number, comp: number, atomIdx: number, maxFlex: number,
  ) => {
    const segs = 6;
    const rings = 8;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const pts: V[] = [];
    for (let i = 0; i <= rings; i++) {
      const f = i / rings;
      pts.push(add(add(root, mul(stemGrow, vLen * f)), mul(stemSw, vLen * f * f * 0.55)));
    }
    for (let i = 0; i <= rings; i++) {
      const f = i / rings;
      const t = norm(sub(pts[Math.min(rings, i + 1)], pts[Math.max(0, i - 1)]));
      const [uAx, vAx] = basisFrom(t);
      const rad = rStart * (1.0 - 0.45 * f);
      const flex = Math.pow(f, 1.45) * maxFlex;
      for (let j = 0; j < segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[i], mul(radial, rad));
        pushV(pos, radial, t, 1, f * 0.45, 0.22, pid, 0.34, comp, atomIdx, flex, 0.0);
      }
    }
    for (let i = 0; i < rings; i++) {
      const r0 = vStart + i * segs;
      const r1 = r0 + segs;
      for (let j = 0; j < segs; j++) {
        const j1 = (j + 1) % segs;
        IDX.push(r0 + j, r1 + j, r1 + j1, r0 + j, r1 + j1, r0 + j1);
      }
    }
    recomputeSmoothNormals(vStart, triStart, false);
  };

  const densityScale = Math.max(0.75, Math.min(1.4, (options.grassCount ?? 3800) / 3800));
  const nRosettes = Math.round((isMacro ? 82 : Math.min(68, Math.max(36, Math.round(totalW * 0.52)))) * densityScale);
  const leafGain = isMacro ? 1.24 * uS : 1.12;
  const rosettePlaced: V[] = [];

  for (let attempt = 0; attempt < nRosettes * 4 && rosettePlaced.length < nRosettes && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 29 + seed * 17), attempt + 1000);
    if (sp.upness < 0.16) continue;
    if (rosettePlaced.some((q) => len(sub(q, sp.pos)) < 0.40 * uS)) continue;
    rosettePlaced.push(sp.pos);

    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(norm(add(mul(sp.n, 0.4), mul(viewY, 0.8))));
    const rosetteType = hash(attempt * 53 + seed);
    const tone = hash(attempt * 71 + seed);

    if (rosetteType < 0.46) {
      // Type A: Lush 4-5 leaf woodland hosta / lily rosette (broad curving sculpted teardrop leaves!)
      const nLeaves = 4 + (attempt % 2);
      const baseA = hash(attempt * 83 + seed) * Math.PI * 2;
      for (let k = 0; k < nLeaves; k++) {
        const ang = baseA + (k / nLeaves) * Math.PI * 2 + (hash(attempt * 19 + k) - 0.5) * 0.35;
        const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const grow = norm(add(add(mul(viewY, 0.72), mul(out, 0.58)), mul(breezeSweep, 0.24)));
        const arch = norm(add(add(mul(out, 0.76), mul(breezeSweep, 0.36)), mul(viewY, -0.45)));
        const lLen = (0.54 + 0.36 * hash(attempt * 37 + k + seed)) * leafGain;
        const lWid = lLen * (0.28 + 0.08 * hash(attempt * 41 + k));
        addSculptedLeaf(
          add(sp.pos, mul(out, 0.04 * uS)),
          grow, arch, lLen, lWid,
          1, tone, pid, sp.comp, sp.atomIdx, 0.84, 0.0, 'teardrop',
        );
      }
    } else if (rosetteType < 0.78) {
      // Type B: Soft 3-4 leaf oxalis / forest clover pillow cluster (plump heart-shaped leaves!)
      const nClover = 3 + (attempt % 2);
      const baseA = hash(attempt * 97 + seed) * Math.PI * 2;
      for (let k = 0; k < nClover; k++) {
        const ang = baseA + (k / nClover) * Math.PI * 2;
        const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const liftRoot = add(add(sp.pos, mul(viewY, (0.07 + 0.07 * hash(attempt * 23 + k)) * uS)), mul(out, 0.06 * uS));
        const grow = norm(add(add(mul(out, 0.85), mul(viewY, 0.44)), mul(breezeSweep, 0.20)));
        const arch = norm(add(mul(out, 0.55), mul(viewY, -0.62)));
        const lLen = (0.36 + 0.20 * hash(attempt * 61 + k + seed)) * leafGain;
        const lWid = lLen * 0.48;
        addSculptedLeaf(
          liftRoot, grow, arch, lLen, lWid,
          1, 0.25 + 0.55 * hash(attempt * 13 + k), pid, sp.comp, sp.atomIdx, 0.62, 0.0, 'heart',
        );
      }
    } else {
      // Type C: Calm sweeping lily-of-the-valley broad arched leaf blades (wide rounded tips, zero needles!)
      const nRib = 3 + (attempt % 2);
      for (let k = 0; k < nRib; k++) {
        const spread = (k / Math.max(1, nRib - 1) - 0.5) * 0.9;
        const sideJit = add(mul(uAx, Math.cos(spread * 2.1 + attempt)), mul(vAx, Math.sin(spread * 2.1 + attempt)));
        const grow = norm(add(add(mul(viewY, 0.82), mul(breezeSweep, 0.44)), mul(sideJit, 0.28)));
        const arch = norm(add(add(mul(breezeSweep, 0.86), mul(sideJit, 0.22)), mul(viewY, -0.36)));
        const lLen = (0.68 + 0.34 * hash(attempt * 113 + k + seed)) * leafGain;
        const lWid = (0.14 + 0.05 * hash(attempt * 127 + k)) * leafGain;
        addSculptedLeaf(
          add(sp.pos, mul(sideJit, 0.04 * uS)),
          grow, arch, lLen, lWid,
          1, tone, pid, sp.comp, sp.atomIdx, 1.0, 0.0, 'teardrop',
        );
      }
    }
  }

  // Graceful cascading trailing ivy vines with solid 3D rounded stems & rounded heart leaves (zero floating specks!)
  const nVines = isMacro ? 12 : Math.min(8, Math.max(5, Math.round(mol.heavyAtomCount * 0.14)));
  const vinePlaced: V[] = [];
  for (let attempt = 0; attempt < nVines * 6 && vinePlaced.length < nVines && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 61 + seed * 47), attempt + 1800);
    if (sp.upness > 0.22 || sp.upness < -0.52) continue;
    if (vinePlaced.some((q) => len(sub(q, sp.pos)) < 1.45 * uS)) continue;
    vinePlaced.push(sp.pos);

    const pid = pieceCursor++;
    const vLen = (0.90 + 0.52 * hash(attempt * 43 + seed)) * uS;
    const outDir = norm(add(mul(sp.n, 0.45), mul(breezeSweep, 0.35)));
    const nNodes = 5;
    const stemGrow = norm(add(mul(viewY, -0.92), mul(outDir, 0.30)));
    const stemSw = norm(add(mul(breezeSweep, 0.55), mul(viewY, -0.75)));
    addSmoothVineStem(sp.pos, stemGrow, stemSw, vLen, 0.042 * uS, pid, sp.comp, sp.atomIdx, 0.78);

    for (let k = 1; k <= nNodes; k++) {
      const f = k / (nNodes + 0.3);
      const node = add(add(sp.pos, mul(stemGrow, vLen * f)), mul(stemSw, vLen * f * f * 0.55));
      const sgn = k % 2 === 0 ? 1 : -1;
      const sideV = norm(cross(stemGrow, viewZ));
      const lGrow = norm(add(add(mul(sideV, sgn * 0.74), mul(viewY, -0.42)), mul(viewZ, 0.36)));
      const lArch = norm(add(mul(viewY, -0.75), mul(breezeSweep, 0.35)));
      const lSize = (0.22 + 0.09 * Math.sin(f * Math.PI)) * uS;
      const flexHere = Math.pow(f, 1.45) * 0.78;
      addSculptedLeaf(
        node, lGrow, lArch, lSize, lSize * 0.58,
        1, 0.42 + 0.36 * hash(attempt * 19 + k), pid, sp.comp, sp.atomIdx,
        Math.min(1.0, flexHere + 0.14), 0.0, 'heart', flexHere,
      );
    }
  }

  // =========================================================================
  // 5. LUSH OVERLAPPING ROUNDED WOODLAND FERN FRONDS (`ss = 6`, `phys.w = 1.0`, `flex > 0`)
  //    Plump overlapping smooth curved oval pinnae — zero spiky fishbone sticks!
  // =========================================================================
  const addLushFernFrond = (
    root: V, outHint: V, fLen: number, pid: number, comp: number, atomIdx: number, salt: number,
  ) => {
    const fDir = norm(add(add(mul(outHint, 0.62), mul(breezeSweep, 0.30)), mul(viewY, 0.58)));
    const fSide = norm(cross(fDir, viewY));
    const archVec = norm(add(mul(fDir, 0.55), mul(viewY, -0.58)));

    // Smooth green arching central fern frond stem
    addSculptedLeaf(root, fDir, archVec, fLen * 0.96, 0.032 * uS, 6, 0.32, pid, comp, atomIdx, 0.88, 1.0, 'ribbon');

    // 7 overlapping pairs of plump, smooth rounded oval fern leaflets!
    const pairs = 7;
    for (let p = 1; p <= pairs; p++) {
      const pf = p / (pairs + 0.4);
      const node = add(
        add(root, mul(fDir, fLen * pf)),
        mul(archVec, fLen * pf * pf * 0.50),
      );
      const pinnaLen = (0.38 * Math.sin(pf * Math.PI * 0.90) + 0.10) * (fLen / (1.0 * uS)) * uS;
      const pinnaWid = pinnaLen * 0.44;
      const baseFlex = Math.pow(pf, 1.55) * 0.82;
      const tipFlex = Math.min(1.0, baseFlex + 0.15);

      for (const sgn of [-1, 1]) {
        const pDir = norm(add(add(mul(fSide, sgn * 0.80), mul(fDir, 0.52)), mul(viewY, 0.14)));
        const pArch = norm(add(mul(fDir, 0.42), mul(viewY, -0.58)));
        const tone = 0.30 + 0.45 * hash(salt * 29 + p * 7 + (sgn > 0 ? 1 : 0));
        addSculptedLeaf(
          node, pDir, pArch, pinnaLen, pinnaWid,
          6, tone, pid, comp, atomIdx, tipFlex, 1.0, 'teardrop', baseFlex,
        );
      }
    }
  };

  const nFerns = isMacro ? 20 : Math.min(18, Math.max(10, Math.round(mol.heavyAtomCount * 0.28)));
  const fernPts: V[] = [];
  for (let attempt = 0; attempt < nFerns * 5 && fernPts.length < nFerns && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 67 + seed * 43), attempt + 2200);
    if (sp.upness < 0.26) continue;
    if (fernPts.some((q) => len(sub(q, sp.pos)) < 1.05 * uS)) continue;
    fernPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const fanCount = 2;
    for (let f = 0; f < fanCount; f++) {
      const ang = (f / fanCount) * Math.PI * 1.1 + hash(attempt * 31 + f * 17 + seed) * 1.1;
      const outDir = norm(add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang))));
      const fLen = (0.90 + 0.40 * hash(attempt * 41 + f * 13 + seed)) * uS;
      addLushFernFrond(sp.pos, outDir, fLen, pid, sp.comp, sp.atomIdx, attempt * 7 + f);
    }
  }

  // =========================================================================
  // 6. SMOOTH DEWY WOODLAND TOADSTOOL CLUSTERS (`ss = 3`, `flex = 0`)
  // =========================================================================
  const addMushroom = (origin: V, upDir: V, scale: number, pid: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(upDir);
    const segs = 16;
    const stemH = 0.42 * scale;
    const capR = 0.30 * scale;
    const prof: { z: number; r: number; u: number; ao: number; bend: number }[] = [
      { z: -0.06 * scale, r: 0.068 * scale, u: 0.0, ao: 0.52, bend: 0 },
      { z: stemH * 0.52, r: 0.050 * scale, u: 0.22, ao: 0.26, bend: 0.04 * scale },
      { z: stemH, r: 0.056 * scale, u: 0.44, ao: 0.44, bend: 0.06 * scale },
      { z: stemH * 0.94, r: capR * 0.94, u: 0.50, ao: 0.52, bend: 0.06 * scale },
      { z: stemH * 1.08, r: capR * 1.04, u: 0.62, ao: 0.12, bend: 0.06 * scale },
      { z: stemH * 1.34, r: capR * 0.80, u: 0.80, ao: 0.04, bend: 0.06 * scale },
      { z: stemH * 1.54, r: capR * 0.38, u: 0.94, ao: 0.02, bend: 0.06 * scale },
      { z: stemH * 1.62, r: 0.01, u: 1.0, ao: 0.0, bend: 0.06 * scale },
    ];
    const vStart = P.length / 3;
    const triStart = IDX.length;
    for (let ri = 0; ri < prof.length; ri++) {
      const pr = prof[ri];
      const ctr = add(add(origin, mul(wAx, pr.z)), mul(uAx, pr.bend));
      for (let j = 0; j < segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const wobble = ri >= 4 && ri <= 5 ? 1 + 0.04 * Math.sin(ang * 3 + pid) : 1;
        const pos = add(ctr, mul(radial, pr.r * wobble));
        const nrm = ri < 3 ? radial : ri === 3 ? mul(wAx, -1) : norm(add(mul(radial, 0.55), mul(wAx, 0.85)));
        pushV(pos, nrm, wAx, 3, pr.u, j / segs, pid, pr.ao, comp, atomIdx, 0.0, 0.0);
      }
    }
    for (let ri = 0; ri < prof.length - 1; ri++) {
      const r0 = vStart + ri * segs;
      const r1 = vStart + (ri + 1) * segs;
      for (let j = 0; j < segs; j++) {
        const j1 = (j + 1) % segs;
        IDX.push(r0 + j, r0 + j1, r1 + j, r0 + j1, r1 + j1, r1 + j);
      }
    }
    recomputeSmoothNormals(vStart, triStart, false);
  };

  const nMushClusters = options.mushrooms ?? (isMacro ? 10 : Math.min(9, Math.max(5, Math.round(mol.heavyAtomCount * 0.18))));
  const mushPts: V[] = [];
  for (let attempt = 0; attempt < nMushClusters * 6 && mushPts.length < nMushClusters && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 37 + seed * 71), attempt + 5000);
    if (sp.upness < 0.44) continue;
    if (mushPts.some((q) => len(sub(q, sp.pos)) < 1.35 * uS)) continue;
    mushPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const clusterN = 2 + Math.floor(hash(attempt * 53 + seed) * 2);
    for (let m = 0; m < clusterN; m++) {
      const ang = (m / clusterN) * Math.PI * 2 + attempt;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const orig = add(sp.pos, mul(radial, (m === 0 ? 0 : 0.17 + 0.10 * hash(attempt * 19 + m)) * uS));
      const upDir = norm(add(mul(viewY, 0.88), mul(radial, m === 0 ? 0.06 : 0.28)));
      addMushroom(orig, upDir, (m === 0 ? 1.15 : 0.65 + 0.30 * hash(attempt * 29 + m)) * uS, pid, sp.comp, sp.atomIdx);
    }
  }

  // =========================================================================
  // 7. PLUMP SCULPTED 5-PETAL WOODLAND BLOSSOMS (`ss = 4`, gently nodding in wind)
  //    Nestled warmly in the velvet moss pillows with rounded sakura/anemone petals!
  // =========================================================================
  const addCuppedBlossom = (
    root: V, upHint: V, stemLen: number, bloomR: number, tone: number,
    pid: number, comp: number, atomIdx: number, salt: number,
  ) => {
    const sDir = norm(add(mul(upHint, 0.78), mul(breezeSweep, 0.22)));
    const swDir = norm(add(mul(breezeSweep, 0.65), mul(viewY, -0.25)));
    const headFlex = 0.42;
    addSculptedLeaf(root, sDir, swDir, stemLen, 0.018 * uS, 1, 0.45, pid, comp, atomIdx, headFlex, 0.0, 'ribbon');

    const head = add(add(root, mul(sDir, stemLen)), mul(swDir, stemLen * 0.55));
    const headUp = norm(add(mul(viewY, 0.72), mul(viewZ, 0.42)));
    const [uAx, vAx, wAx] = basisFrom(headUp);
    const nPetals = 5;
    const baseRot = hash(salt * 29 + seed) * Math.PI * 2;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const headCtr = pushV(head, wAx, uAx, 4, 0.04, tone, pid, 0.12, comp, atomIdx, headFlex, 0.0);

    for (let p = 0; p < nPetals; p++) {
      const ang = baseRot + (p / nPetals) * Math.PI * 2;
      const pOut = norm(add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang))));
      const pSide = norm(cross(wAx, pOut));
      const pN = norm(add(mul(wAx, 0.85), mul(pOut, 0.25)));
      const midDist = bloomR * 0.54;
      const tipDist = bloomR * 1.00;
      const cupMid = bloomR * 0.18;
      const cupTip = bloomR * 0.30;
      const midW = bloomR * 0.40;
      const shoulderW = bloomR * 0.30;
      const petalFlex = headFlex + 0.06;

      const bV = P.length / 3;
      const mL = add(add(add(head, mul(pOut, midDist)), mul(pSide, -midW)), mul(wAx, cupMid));
      const mR = add(add(add(head, mul(pOut, midDist)), mul(pSide, midW)), mul(wAx, cupMid));
      const sL = add(add(add(head, mul(pOut, tipDist * 0.86)), mul(pSide, -shoulderW)), mul(wAx, cupTip * 0.94));
      const sR = add(add(add(head, mul(pOut, tipDist * 0.86)), mul(pSide, shoulderW)), mul(wAx, cupTip * 0.94));
      const tip = add(add(head, mul(pOut, tipDist)), mul(wAx, cupTip));

      pushV(mL, pN, pOut, 4, 0.55, tone, pid, 0.06, comp, atomIdx, petalFlex, 0.0);
      pushV(mR, pN, pOut, 4, 0.55, tone, pid, 0.06, comp, atomIdx, petalFlex, 0.0);
      pushV(sL, pN, pOut, 4, 0.86, tone, pid, 0.03, comp, atomIdx, petalFlex + 0.04, 0.0);
      pushV(sR, pN, pOut, 4, 0.86, tone, pid, 0.03, comp, atomIdx, petalFlex + 0.04, 0.0);
      pushV(tip, pN, pOut, 4, 1.0, tone, pid, 0.02, comp, atomIdx, petalFlex + 0.06, 0.0);

      IDX.push(
        headCtr, bV, bV + 1,
        bV, bV + 2, bV + 1,
        bV + 1, bV + 2, bV + 3,
        bV + 2, bV + 4, bV + 3,
      );
    }
    recomputeSmoothNormals(vStart, triStart, false);
  };

  const nFlowerClusters = options.flowers ?? (isMacro ? 24 : Math.min(20, Math.max(12, Math.round(mol.heavyAtomCount * 0.34))));
  const flowerPts: V[] = [];
  for (let attempt = 0; attempt < nFlowerClusters * 5 && flowerPts.length < nFlowerClusters && stoneTris.length > 0; attempt++) {
    const sp = pickStonePt(hash(attempt * 43 + seed * 89), attempt + 9000);
    if (sp.upness < 0.34) continue;
    if (flowerPts.some((q) => len(sub(q, sp.pos)) < 0.88 * uS)) continue;
    flowerPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const isWhite = hash(attempt * 61 + seed) > 0.48;
    const tone = isWhite ? 0.92 : 0.14 + 0.42 * hash(attempt * 73 + seed);
    const bloomsInCluster = 2 + Math.floor(hash(attempt * 37 + seed) * 2);
    for (let k = 0; k < bloomsInCluster; k++) {
      const ang = (k / bloomsInCluster) * Math.PI * 2 + hash(attempt * 17 + k) * 0.9;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const root = add(sp.pos, mul(radial, (0.10 + 0.14 * hash(attempt * 23 + k)) * uS));
      const upHint = norm(add(mul(viewY, 0.78), mul(radial, 0.34)));
      const sLen = (0.24 + 0.22 * hash(attempt * 31 + k + seed)) * uS;
      const bR = (isWhite ? 0.20 + 0.06 * hash(attempt * 53 + k) : 0.24 + 0.07 * hash(attempt * 53 + k)) * uS;
      addCuppedBlossom(root, upHint, sLen, bR, tone, pid, sp.comp, sp.atomIdx, attempt * 11 + k);
    }
  }

  // =========================================================================
  // 8. THREE GRACEFUL LIVING BUTTERFLIES (`ss = 5`, single-sided breathing wings!)
  //    Perched naturally RIGHT above the highest velvety mossy crests (no pointy horns!)
  // =========================================================================
  const addBeautifulButterfly = (perchPos: V, fwdHint: V, scale: number, speciesIdx: number, wingSpread: number) => {
    const pid = pieceCursor + (3 - (pieceCursor % 3)) + (speciesIdx % 3);
    pieceCursor = pid + 3;
    const bFwd = norm(fwdHint);
    const bUp = norm(sub(viewY, mul(bFwd, dot(viewY, bFwd))));
    const bSide = norm(cross(bFwd, bUp));
    const bodyBack = add(perchPos, mul(bFwd, -0.30 * scale));
    const bodyHead = add(perchPos, mul(bFwd, 0.25 * scale));
    addSculptedLeaf(bodyBack, bFwd, mul(bUp, -0.02), 0.56 * scale, 0.044 * scale, 5, 0.0, pid, 0, 0, 0.0, 0.0, 'ribbon');

    for (const wingSign of [-1, 1]) {
      const pitch = wingSpread + (wingSign > 0 ? 0.08 : 0.22);
      const wOut = norm(add(mul(bSide, wingSign * Math.cos(pitch)), mul(bUp, Math.sin(pitch))));
      let wNorm = norm(cross(bFwd, mul(wOut, wingSign)));
      if (dot(wNorm, bUp) < 0) wNorm = mul(wNorm, -1);

      const rootF = add(perchPos, mul(bFwd, 0.09 * scale));
      const foreCurve: [number, number, number, number][] = [
        [0.24, 0.14, 0.30, 0.96], [0.44, 0.42, 0.56, 0.98], [0.58, 0.78, 0.86, 0.96],
        [0.54, 1.06, 1.00, 0.86], [0.34, 1.08, 0.98, 0.70], [0.14, 0.96, 0.94, 0.56],
        [-0.04, 0.82, 0.86, 0.42], [-0.16, 0.60, 0.70, 0.28], [-0.18, 0.30, 0.40, 0.16], [-0.14, 0.08, 0.16, 0.08],
      ];
      const rootH = add(perchPos, mul(bFwd, -0.06 * scale));
      const hindCurve: [number, number, number, number][] = [
        [0.04, 0.48, 0.56, 0.52], [-0.08, 0.76, 0.86, 0.42], [-0.26, 0.82, 0.96, 0.30],
        [-0.44, 0.72, 0.98, 0.20], [-0.58, 0.54, 0.96, 0.14], [-0.62, 0.34, 0.84, 0.10],
        [-0.50, 0.18, 0.62, 0.06], [-0.32, 0.08, 0.34, 0.04],
      ];
      const emitCurvedWing = (origin: V, contour: [number, number, number, number][]) => {
        const midPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => [
          add(add(add(origin, mul(bFwd, fO * scale * 0.52)), mul(wOut, oO * scale * 0.52)), mul(wNorm, 0.06 * scale * Math.sin(uR * Math.PI))),
          uR * 0.52,
          vS,
        ]);
        const rimPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => [
          add(add(origin, mul(bFwd, fO * scale)), mul(wOut, oO * scale)),
          uR,
          vS,
        ]);
        const i0 = pushV(origin, wNorm, bFwd, 5, 0.04, 0.5, pid, 0.14, 0, 0, 0.0, 0.0);
        const mIdx = midPts.map(([p, uR, vS]) =>
          pushV(p, wNorm, bFwd, 5, uR, vS, pid, 0.06, 0, 0, Math.pow(uR, 1.4), 0.0),
        );
        const rIdx = rimPts.map(([p, uR, vS]) =>
          pushV(p, wNorm, bFwd, 5, uR, vS, pid, 0.02, 0, 0, Math.pow(uR, 1.4), 0.0),
        );
        for (let i = 0; i < contour.length - 1; i++) {
          if (wingSign > 0) {
            IDX.push(i0, mIdx[i], mIdx[i + 1], mIdx[i], rIdx[i], rIdx[i + 1], mIdx[i], rIdx[i + 1], mIdx[i + 1]);
          } else {
            IDX.push(i0, mIdx[i + 1], mIdx[i], mIdx[i], rIdx[i + 1], rIdx[i], mIdx[i], mIdx[i + 1], rIdx[i + 1]);
          }
        }
      };
      emitCurvedWing(rootF, foreCurve);
      emitCurvedWing(rootH, hindCurve);
    }
    for (const aSign of [-1, 1]) {
      const antDir = norm(add(add(mul(bFwd, 0.76), mul(bUp, 0.54)), mul(bSide, aSign * 0.34)));
      addSculptedLeaf(bodyHead, antDir, mul(bUp, 0.16), 0.26 * scale, 0.010 * scale, 5, 0.0, pid, 0, 0, 0.20, 0.0, 'ribbon');
    }
  };

  const candidates = isMacro
    ? [...macroPeakPool].sort((a, b) => b.yScore - a.yScore)
    : mol.atoms
        .filter((a) => visible[a.index])
        .map((a) => {
          const p = posOf(a.index);
          return { p, comp: a.componentIndex, atomIdx: a.index, yScore: dot(p, viewY) + 0.25 * hash(a.index * 19 + seed) };
        })
        .sort((a, b) => b.yScore - a.yScore);

  if (options.butterfly !== false && candidates.length > 0) {
    const placedBflies: V[] = [];
    const pickBfly = (preferSide: number, minDist: number) =>
      candidates.find((c) => {
        if (placedBflies.some((p) => len(sub(c.p, p)) < minDist)) return false;
        if (preferSide !== 0 && placedBflies.length > 0) {
          return dot(sub(c.p, placedBflies[0]), viewX) * preferSide > 1.8 * uS;
        }
        return true;
      }) ?? candidates.find((c) => !placedBflies.some((p) => len(sub(c.p, p)) < minDist * 0.72));

    const hero = candidates[0];
    placedBflies.push(hero.p);
    addBeautifulButterfly(
      add(add(hero.p, mul(viewY, 0.94 * uS)), mul(viewZ, 0.34 * uS)),
      add(mul(viewX, 0.72), mul(viewZ, 0.44)),
      0.98 * uS, 1, 0.54,
    );
    const leftAnchor = pickBfly(-1, 3.6 * uS);
    if (leftAnchor) {
      placedBflies.push(leftAnchor.p);
      addBeautifulButterfly(
        add(add(leftAnchor.p, mul(viewY, 1.08 * uS)), mul(viewZ, 0.42 * uS)),
        add(add(mul(viewX, -0.68), mul(viewY, 0.22)), mul(viewZ, 0.48)),
        0.88 * uS, 0, 0.44,
      );
    }
    const rightAnchor = pickBfly(1, 3.6 * uS);
    if (rightAnchor) {
      placedBflies.push(rightAnchor.p);
      addBeautifulButterfly(
        add(add(rightAnchor.p, mul(viewY, 0.98 * uS)), add(mul(viewX, 0.48 * uS), mul(viewZ, 0.46 * uS))),
        add(add(mul(viewX, 0.56), mul(viewY, -0.18)), mul(viewZ, 0.62)),
        0.84 * uS, 2, 0.50,
      );
    }
  }

  if (isMacro) {
    const vc = P.length / 3;
    for (let i = 0; i < vc; i++) IN[4 * i] = baseEnt;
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
