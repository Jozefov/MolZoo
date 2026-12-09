/**
 * Authentic 3D Čičmany Folk Architecture & Geometric Ornament ("Čičmany" — Čičmiansky ornament).
 *
 * Honoring the UNESCO-recognized painted log houses (drevenice) and geometric embroidery
 * of Čičmany, Slovakia:
 *   - `ss = 0`: Crisp chamfered hand-hewn Čičmany timber beams (zrubové trámy) parameterized
 *               in true arc-length so analytical SDF zig-zags, hearts, triple bars, arrow chains,
 *               dot rows & ram's-horn bands wrap cleanly along every beam face!
 *   - `ss = 1`: 3D sculpted beveled diamond plaques & raised lime-white relief bars
 *               (Ram's-horn diamonds — baraní kosoštvorec, 4-arrow stars, notched diagonal crosses
 *               with tucked square-spiral hooks & raised pearl dots)
 *   - `ss = 2`: Dark timber backing plaques for diamond medallions & notched cross-stars
 *   - `ss = 3`: Raised 3D lime-white ornamental gable finials (double-curling ram's horns,
 *               repeating angular Čičmany hearts & pearl dot ridges along beam crests)
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface CicmanyOptions {
  /** Density multiplier for 3D sculpted medallions & gable finials (default 1.0). */
  density?: number;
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

export function buildCicmanyMesh(mol: Molecule, options: CicmanyOptions = {}): MeshData {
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
   * - `ss` (`SU.w`):
   *     0 = Timber log beam face (analytical SDF Čičmany painted band in GLSL!)
   *     1 = 3D raised lime-white ornamental stroke/bar/scroll/chevron relief
   *     2 = Dark timber backing plaque for diamond medallions & cross-stars
   *     3 = 3D raised lime-white pearl dot / bead accent
   * - `uVal` (`SU.y`, `RN.x`): true arc-length coordinate (in Å) along timber beams, or 0..1 on relief strokes
   * - `vVal` (`SU.z`): 0..1 across flat timber face (for crisp horizontal ornamental rows!)
   * - `bandKind` (`PH.y`): selects which traditional Čičmany border motif appears on this beam face (0..3)
   */
  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, bandKind: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, bandKind, uVal, vVal);
    EL.push(0.16, 0.12, 0.09, 0.04);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  let pieceCursor = 1;

  /** Emit a crisp flat-shaded quad (2 triangles) with clean UV coordinates. */
  const addFlatQuad = (
    p0: V, p1: V, p2: V, p3: V,
    u0: number, v0: number, u1: number, v1: number,
    ss: number, pid: number, ao: number, bandKind: number, comp: number, atomIdx: number,
  ) => {
    const cr = cross(sub(p1, p0), sub(p2, p0));
    const cl = len(cr);
    if (cl < 1e-6) return;
    const fn = mul(cr, 1 / cl);
    const tan = norm(sub(p1, p0));
    const i0 = pushV(p0, fn, tan, ss, u0, v0, pid, ao, bandKind, comp, atomIdx);
    const i1 = pushV(p1, fn, tan, ss, u1, v0, pid, ao, bandKind, comp, atomIdx);
    const i2 = pushV(p2, fn, tan, ss, u1, v1, pid, ao, bandKind, comp, atomIdx);
    const i3 = pushV(p3, fn, tan, ss, u0, v1, pid, ao, bandKind, comp, atomIdx);
    IDX.push(i0, i1, i2, i0, i2, i3);
  };

  /** Emit a crisp 3D raised lime-white relief polyline ribbon (optional dark timber backing flange so white strokes pop against white paper!). */
  const emitReliefStroke = (
    pts: V[], face: V, halfWidth: number, thickness: number,
    pid: number, comp: number, atomIdx: number, closed = false, withBacking = false,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const fDir = norm(face);
    const segMax = closed ? M : M - 1;
    const emitPass = (hw: number, zBot: number, zTop: number, ssCode: number, aoTop: number) => {
      for (let i = 0; i < segMax; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % M];
        const d = sub(b, a);
        const dl = len(d);
        if (dl < 1e-5) continue;
        const dir = mul(d, 1 / dl);
        const aExt = sub(a, mul(dir, hw * 0.70));
        const bExt = add(b, mul(dir, hw * 0.70));
        const side = norm(cross(fDir, dir));

        const fA0 = add(add(aExt, mul(side, -hw)), mul(fDir, zTop));
        const fA1 = add(add(aExt, mul(side, hw)), mul(fDir, zTop));
        const fB1 = add(add(bExt, mul(side, hw)), mul(fDir, zTop));
        const fB0 = add(add(bExt, mul(side, -hw)), mul(fDir, zTop));

        const bA0 = add(add(aExt, mul(side, -hw)), mul(fDir, zBot));
        const bA1 = add(add(aExt, mul(side, hw)), mul(fDir, zBot));
        const bB1 = add(add(bExt, mul(side, hw)), mul(fDir, zBot));
        const bB0 = add(add(bExt, mul(side, -hw)), mul(fDir, zBot));

        addFlatQuad(fA0, fB0, fB1, fA1, 0, 0, 1, 1, ssCode, pid, aoTop, 0, comp, atomIdx);
        addFlatQuad(bA1, bB1, bB0, bA0, 0, 0, 1, 1, ssCode, pid, 0.25, 0, comp, atomIdx);
        addFlatQuad(bA0, bB0, fB0, fA0, 0, 0, 1, 1, ssCode, pid, 0.18, 0, comp, atomIdx);
        addFlatQuad(fA1, fB1, bB1, bA1, 0, 0, 1, 1, ssCode, pid, 0.18, 0, comp, atomIdx);
        if (!closed) {
          if (i === 0) addFlatQuad(bA1, bA0, fA0, fA1, 0, 0, 1, 1, ssCode, pid, 0.18, 0, comp, atomIdx);
          if (i === segMax - 1) addFlatQuad(bB0, bB1, fB1, fB0, 0, 0, 1, 1, ssCode, pid, 0.18, 0, comp, atomIdx);
        }
      }
    };
    if (withBacking) {
      emitPass(halfWidth * 1.85, -thickness * 0.9, thickness * 0.15, 2, 0.14);
    }
    emitPass(halfWidth, 0, thickness, 1, 0.04);
  };

  /** Emit a crisp 3D raised lime-white pearl dot / bead (`ss = 3`). */
  const emitPearlDot = (center: V, radius: number, face: V, pid: number, comp: number, atomIdx: number) => {
    const w = norm(face);
    const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    const uAx = norm(cross(w, ref));
    const vAx = norm(cross(w, uAx));
    const LA = 4, LO = 8;
    const base = P.length / 3;
    const stride = LO + 1;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA;
      const phi = f * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(add(center, mul(radial, radius * sp)), mul(w, -cp * radius * 0.65));
        const nrm = norm(add(mul(radial, sp), mul(w, -cp)));
        pushV(pos, nrm, w, 3, f, j / LO, pid, 0.05, 0, comp, atomIdx);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  /** Helper: build a 2D-to-3D curling Čičmany ram's-horn spiral polyline! */
  const ramHornSpiral = (
    origin: V, uAx: V, vAx: V, startAngle: number, radius: number, curlSign: number, turns = 1.15,
  ): V[] => {
    const pts: V[] = [];
    const steps = 8;
    for (let k = 0; k <= steps; k++) {
      const f = k / steps;
      const ang = startAngle + f * Math.PI * 2 * turns * curlSign;
      const r = radius * (1 - 0.68 * f);
      // Center of spiral offset so k=0 starts cleanly at origin!
      const cOffX = -Math.cos(startAngle) * radius;
      const cOffY = -Math.sin(startAngle) * radius;
      const x = cOffX + Math.cos(ang) * r;
      const y = cOffY + Math.sin(ang) * r;
      pts.push(add(origin, add(mul(uAx, x), mul(vAx, y))));
    }
    return pts;
  };

  // =========================================================================
  // 1. HAND-HEWN SQUARED ČIČMANY TIMBER LOG BEAMS (`ss = 0`)
  //    Clean 4-sided chamfered rectangular beams with arc-length UVs on every flat face!
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);

  // 8-point chamfered square timber log cross-section: 4 proud broad flat painted faces + crisp narrow chamfers
  const hw = 0.38, ch = 0.31;
  const timberProfile: [number, number, boolean][] = [
    [-ch, hw, true], [ch, hw, false],
    [hw, ch, true], [hw, -ch, false],
    [ch, -hw, true], [-ch, -hw, false],
    [-hw, -ch, true], [-hw, ch, false],
  ];
  const TP = timberProfile.length;

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    const bandKind = tIdx % 4; // Cycles across authentic Čičmany border patterns (hearts, arrows, triple-bars, chevrons)

    if (nAt === 1) {
      const ai = trail.atoms[0];
      const c = posOf(ai);
      const r = 0.38;
      const corners: V[] = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        corners.push(add(c, add(add(mul(viewX, sx * r), mul(viewY, sy * r)), mul(viewZ, sz * r))));
      }
      const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6]];
      for (const [f0, f1, f2, f3] of faces) {
        addFlatQuad(corners[f0], corners[f1], corners[f2], corners[f3], 0, 0, 1, 1, 0, pid, 0.14, bandKind, comp, ai);
      }
      return;
    }

    const pts: { p: V; sArc: number; atomIdx: number }[] = [];
    const nSegs = trail.closed ? nAt : nAt - 1;
    let accArc = 0;
    for (let s = 0; s < nSegs; s++) {
      const a = trail.atoms[s], b = trail.atoms[(s + 1) % nAt];
      const pa = posOf(a), pb = posOf(b);
      const dLen = len(sub(pb, pa));
      pts.push({ p: pa, sArc: accArc, atomIdx: a });
      accArc += dLen;
    }
    if (!trail.closed) pts.push({ p: posOf(trail.atoms[nAt - 1]), sArc: accArc, atomIdx: trail.atoms[nAt - 1] });

    const M = pts.length;
    const rings: V[][] = [];
    for (let i = 0; i < M; i++) {
      const pPrev = trail.closed ? pts[(i - 1 + M) % M].p : pts[Math.max(0, i - 1)].p;
      const pNext = trail.closed ? pts[(i + 1) % M].p : pts[Math.min(M - 1, i + 1)].p;
      const tan = norm(sub(pNext, pPrev));
      // Align one broad flat face directly toward the camera (`viewZ`) so Čičmany geometric bands read razor-sharp!
      let faceZ = sub(viewZ, mul(tan, dot(viewZ, tan)));
      if (len(faceZ) < 0.20) faceZ = sub(viewY, mul(tan, dot(viewY, tan)));
      faceZ = norm(faceZ);
      const right = norm(cross(tan, faceZ));

      const ring: V[] = [];
      for (let j = 0; j < TP; j++) {
        const [bx, by] = timberProfile[j];
        ring.push(add(add(pts[i].p, mul(right, bx)), mul(faceZ, by)));
      }
      rings.push(ring);
    }

    const segMax = trail.closed ? M : M - 1;
    for (let i = 0; i < segMax; i++) {
      const i1 = (i + 1) % M;
      const r0 = rings[i], r1 = rings[i1];
      const u0 = pts[i].sArc;
      const u1 = i1 === 0 ? accArc : pts[i1].sArc;
      const ai = pts[i].atomIdx;
      for (let j = 0; j < TP; j++) {
        const j1 = (j + 1) % TP;
        const isMainFace = timberProfile[j][2];
        // Main flat faces carry v = 0..1 ornamental bands; narrow chamfer bevels carry solid timber (v = -1 sentinel)
        addFlatQuad(
          r0[j], r1[j], r1[j1], r0[j1],
          u0, isMainFace ? 0.0 : -0.5,
          u1, isMainFace ? 1.0 : -0.5,
          0, pid, isMainFace ? 0.12 : 0.28, bandKind, comp, ai,
        );
      }
    }

    // Timber log end-caps + crisp 3D raised double-curling Čičmany ram's-horn gable finial at open branch tips!
    if (!trail.closed) {
      for (const [r, endIdx, flip] of [[rings[0], 0, true], [rings[M - 1], M - 1, false]] as const) {
        const ai = pts[endIdx].atomIdx;
        const cPt = mul(r.reduce((acc, q) => add(acc, q), [0, 0, 0] as V), 1 / TP);
        for (let j = 0; j < TP; j++) {
          const j1 = (j + 1) % TP;
          const a = flip ? r[j1] : r[j];
          const b = flip ? r[j] : r[j1];
          const cr = cross(sub(a, cPt), sub(b, cPt));
          const cl = len(cr);
          if (cl < 1e-6) continue;
          const fn = mul(cr, 1 / cl);
          const tan = norm(sub(a, cPt));
          const i0 = pushV(cPt, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind, comp, ai);
          const i1 = pushV(a, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind, comp, ai);
          const i2 = pushV(b, fn, tan, 0, 0, -0.5, pid, 0.24, bandKind, comp, ai);
          IDX.push(i0, i1, i2);
        }

        // At true terminal atoms (degree 1), sculpt the iconic bottom-row Čičmany double ram's-horn cresting!
        if (nbrs[ai].length <= 1) {
          const prevPt = endIdx === 0 ? pts[1].p : pts[M - 2].p;
          const outDir = norm(sub(pts[endIdx].p, prevPt));
          let side = cross(outDir, viewZ);
          if (len(side) < 0.2) side = cross(outDir, viewY);
          side = norm(side);
          const face = norm(cross(side, outDir));
          const faceOut = dot(face, viewZ) >= 0 ? face : mul(face, -1);
          const finPid = pieceCursor++;
          const tipBase = add(pts[endIdx].p, mul(outDir, 0.04));
          // Twin outward curling ram's horns + central V-chevron crest + pearl dot (with dark timber backing so they pop cleanly!)
          for (const sgn of [-1, 1]) {
            const horn = ramHornSpiral(tipBase, side, outDir, sgn > 0 ? 0 : Math.PI, 0.26, sgn, 1.05);
            emitReliefStroke(horn, faceOut, 0.042, 0.06, finPid, comp, ai, false, true);
          }
          const vPts: V[] = [
            add(add(tipBase, mul(side, -0.19)), mul(outDir, 0.38)),
            add(tipBase, mul(outDir, 0.16)),
            add(add(tipBase, mul(side, 0.19)), mul(outDir, 0.38)),
          ];
          emitReliefStroke(vPts, faceOut, 0.036, 0.06, finPid, comp, ai, false, true);
          emitPearlDot(add(add(tipBase, mul(outDir, 0.34)), mul(faceOut, 0.03)), 0.055, faceOut, finPid, comp, ai);
        }
      }
    }
  });

  // =========================================================================
  // 2. 3D SCULPTED ČIČMANY RAM'S-HORN DIAMOND MEDALLIONS INSIDE RINGS (`ss = 1 & 2`)
  //    Directly sculpting Row 2 & Row 4 of the user's reference: dark timber lozenge,
  //    raised lime-white diamond frame, 4 corner ram's-horn scrolls, inner 4-arrow/X cross & dots!
  // =========================================================================
  const addCicmanyDiamondPlaque = (
    center: V, normalHint: V, radius: number, comp: number, atomIdx: number, variant: number,
  ) => {
    const face = norm(add(mul(viewZ, 0.78), mul(dot(normalHint, viewZ) >= 0 ? normalHint : mul(normalHint, -1), 0.22)));
    const ref: V = Math.abs(dot(face, viewY)) < 0.88 ? viewY : viewX;
    const uAx = norm(cross(ref, face));
    const vAx = norm(cross(face, uAx));
    const pid = pieceCursor++;

    // 1. Crisp beveled dark-timber diamond backing slab (`ss = 2`, solid front & back!)
    const thick = 0.14;
    const dR = radius * 0.96;
    const fPts: V[] = [
      add(add(center, mul(vAx, dR)), mul(face, thick)),
      add(add(center, mul(uAx, dR)), mul(face, thick)),
      add(add(center, mul(vAx, -dR)), mul(face, thick)),
      add(add(center, mul(uAx, -dR)), mul(face, thick)),
    ];
    const bPts: V[] = fPts.map((q) => sub(q, mul(face, thick * 2)));
    addFlatQuad(fPts[0], fPts[1], fPts[2], fPts[3], 0, 0, 1, 1, 2, pid, 0.08, 0, comp, atomIdx);
    addFlatQuad(bPts[3], bPts[2], bPts[1], bPts[0], 0, 0, 1, 1, 2, pid, 0.28, 0, comp, atomIdx);
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      addFlatQuad(bPts[k], bPts[k1], fPts[k1], fPts[k], 0, 0, 1, 1, 2, pid, 0.22, 0, comp, atomIdx);
    }

    // Emit crisp raised 3D lime-white Čičmany relief on BOTH front & back faces of the plaque!
    for (const sideS of [1, -1]) {
      const fS = mul(face, sideS);
      const lift = add(center, mul(fS, thick + 0.005));
      const relPid = pieceCursor++;
      const sw = radius * 0.058;
      const sh = 0.055;

      // Outer & inner concentric diamond borders
      const outerD: V[] = [
        add(lift, mul(vAx, radius * 0.80)),
        add(lift, mul(uAx, radius * 0.80)),
        add(lift, mul(vAx, -radius * 0.80)),
        add(lift, mul(uAx, -radius * 0.80)),
      ];
      emitReliefStroke(outerD, fS, sw, sh, relPid, comp, atomIdx, true);

      const innerD: V[] = [
        add(lift, mul(vAx, radius * 0.50)),
        add(lift, mul(uAx, radius * 0.50)),
        add(lift, mul(vAx, -radius * 0.50)),
        add(lift, mul(uAx, -radius * 0.50)),
      ];
      emitReliefStroke(innerD, fS, sw * 0.82, sh * 0.9, relPid, comp, atomIdx, true);

      // 4 twin curling 3D ram's-horn scrolls blooming from all 4 diamond corners! (Row 2 of reference!)
      const cornerDirs: [V, V][] = [
        [vAx, uAx],
        [uAx, mul(vAx, -1)],
        [mul(vAx, -1), mul(uAx, -1)],
        [mul(uAx, -1), vAx],
      ];
      for (const [outV, tanV] of cornerDirs) {
        const cornerPt = add(lift, mul(outV, radius * 0.80));
        for (const sgn of [-1, 1]) {
          const horn = ramHornSpiral(cornerPt, tanV, outV, sgn > 0 ? 0 : Math.PI, radius * 0.21, sgn, 1.0);
          emitReliefStroke(horn, fS, sw * 0.78, sh * 0.92, relPid, comp, atomIdx, false, true);
        }
      }

      // Row of raised 3D pearl dots tucked between outer & inner diamond frames (3 dots per edge!)
      for (let e = 0; e < 4; e++) {
        const a = outerD[e], b = outerD[(e + 1) % 4];
        const ia = innerD[e], ib = innerD[(e + 1) % 4];
        for (const t of [0.25, 0.5, 0.75]) {
          const pOut = add(mul(a, 1 - t), mul(b, t));
          const pIn = add(mul(ia, 1 - t), mul(ib, t));
          const midDot = add(mul(add(pOut, pIn), 0.5), mul(fS, sh * 0.4));
          emitPearlDot(midDot, radius * 0.044, fS, relPid, comp, atomIdx);
        }
      }

      // Interior sacred center motif: either classic X-cross or 4-way directional arrow star (Row 2 & Row 4!)
      if (variant % 2 === 0) {
        // 4-way arrow star (`↑ ↓ ← →`)
        for (const [dVec, pVec] of [[vAx, uAx], [mul(vAx, -1), uAx], [uAx, vAx], [mul(uAx, -1), vAx]] as [V, V][]) {
          const tip = add(lift, mul(dVec, radius * 0.34));
          emitReliefStroke([add(lift, mul(dVec, radius * 0.08)), tip], fS, sw * 0.72, sh, relPid, comp, atomIdx);
          emitReliefStroke([
            add(add(lift, mul(dVec, radius * 0.20)), mul(pVec, -radius * 0.11)),
            tip,
            add(add(lift, mul(dVec, radius * 0.20)), mul(pVec, radius * 0.11)),
          ], fS, sw * 0.68, sh, relPid, comp, atomIdx);
        }
      } else {
        // Bold centered X-cross + center pearl dot
        const d1 = norm(add(uAx, vAx)), d2 = norm(sub(uAx, vAx));
        emitReliefStroke([add(lift, mul(d1, -radius * 0.26)), add(lift, mul(d1, radius * 0.26))], fS, sw * 0.85, sh, relPid, comp, atomIdx);
        emitReliefStroke([add(lift, mul(d2, -radius * 0.26)), add(lift, mul(d2, radius * 0.26))], fS, sw * 0.85, sh, relPid, comp, atomIdx);
      }
      emitPearlDot(add(lift, mul(fS, sh * 0.5)), radius * 0.056, fS, relPid, comp, atomIdx);
    }
  };

  const plaqueCenters: V[] = [];
  mol.rings.forEach((ring, rIdx) => {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3 || rAt.length > 8) return;
    let ctr: V = [0, 0, 0];
    for (const ai of rAt) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAt.length);
    if (plaqueCenters.some((q) => len(sub(q, ctr)) < 1.45)) return;
    plaqueCenters.push(ctr);

    let avgR = 0;
    for (const ai of rAt) avgR += len(sub(posOf(ai), ctr));
    avgR /= rAt.length;
    const e1 = sub(posOf(rAt[0]), ctr), e2 = sub(posOf(rAt[1]), ctr);
    const rNorm = norm(cross(e1, e2));
    addCicmanyDiamondPlaque(ctr, rNorm, Math.min(1.12, Math.max(0.72, avgR * 0.84)), mol.atoms[rAt[0]].componentIndex, rAt[0], rIdx);
  });

  // =========================================================================
  // 3. 3D SCULPTED ČIČMANY DIAGONAL CROSS-STARS WITH SQUARE-SPIRAL HOOKS (`ss = 1 & 2`)
  //    Literally sculpting the iconic centerpiece cross from Row 4 of the reference image!
  // =========================================================================
  const addCicmanyCrossStar = (center: V, scale: number, comp: number, atomIdx: number) => {
    const face = viewZ;
    const uAx = viewX;
    const vAx = viewY;
    const pid = pieceCursor++;
    const thick = 0.11;
    const armLen = 0.86 * scale;
    const armW = 0.15 * scale;

    // 4 diagonal dark-timber arms (`×`) with raised chevron notches & 4 square-spiral quadrant hooks!
    const diags: [V, V][] = [
      [norm(add(uAx, vAx)), norm(sub(vAx, uAx))],
      [norm(sub(uAx, vAx)), norm(add(uAx, vAx))],
      [norm(mul(add(uAx, vAx), -1)), norm(sub(uAx, vAx))],
      [norm(sub(vAx, uAx)), norm(mul(add(uAx, vAx), -1))],
    ];

    for (const [dVec, pVec] of diags) {
      // Dark timber arm backing slab (`ss = 2`)
      const a0 = add(center, mul(pVec, -armW));
      const a1 = add(center, mul(pVec, armW));
      const b1 = add(add(center, mul(dVec, armLen)), mul(pVec, armW));
      const b0 = add(add(center, mul(dVec, armLen)), mul(pVec, -armW));
      const fa0 = add(a0, mul(face, thick)), fa1 = add(a1, mul(face, thick));
      const fb1 = add(b1, mul(face, thick)), fb0 = add(b0, mul(face, thick));
      const ba0 = sub(a0, mul(face, thick)), ba1 = sub(a1, mul(face, thick));
      const bb1 = sub(b1, mul(face, thick)), bb0 = sub(b0, mul(face, thick));
      addFlatQuad(fa0, fb0, fb1, fa1, 0, 0, 1, 1, 2, pid, 0.10, 0, comp, atomIdx);
      addFlatQuad(ba1, bb1, bb0, ba0, 0, 0, 1, 1, 2, pid, 0.28, 0, comp, atomIdx);
      addFlatQuad(ba0, bb0, fb0, fa0, 0, 0, 1, 1, 2, pid, 0.22, 0, comp, atomIdx);
      addFlatQuad(fa1, fb1, bb1, ba1, 0, 0, 1, 1, 2, pid, 0.22, 0, comp, atomIdx);
      addFlatQuad(bb0, bb1, fb1, fb0, 0, 0, 1, 1, 2, pid, 0.22, 0, comp, atomIdx);

      // Raised 3D lime-white notched arm border + interior V-chevrons on front & back!
      for (const sideS of [1, -1]) {
        const fS = mul(face, sideS);
        const lift = add(center, mul(fS, thick + 0.005));
        const sw = 0.036 * scale;
        const sh = 0.048;
        const tipNotch = add(lift, mul(dVec, armLen * 0.84));
        const outline: V[] = [
          add(add(lift, mul(dVec, armW * 0.8)), mul(pVec, -armW * 0.82)),
          add(add(lift, mul(dVec, armLen * 0.96)), mul(pVec, -armW * 0.82)),
          tipNotch,
          add(add(lift, mul(dVec, armLen * 0.96)), mul(pVec, armW * 0.82)),
          add(add(lift, mul(dVec, armW * 0.8)), mul(pVec, armW * 0.82)),
        ];
        emitReliefStroke(outline, fS, sw, sh, pieceCursor++, comp, atomIdx);
        // Two interior chevron ticks along each arm (exact Row 4 cross detail!)
        for (const f of [0.40, 0.64]) {
          emitReliefStroke([
            add(add(lift, mul(dVec, armLen * (f - 0.10))), mul(pVec, -armW * 0.72)),
            add(lift, mul(dVec, armLen * (f + 0.06))),
            add(add(lift, mul(dVec, armLen * (f - 0.10))), mul(pVec, armW * 0.72)),
          ], fS, sw * 0.85, sh, pieceCursor++, comp, atomIdx);
        }
      }
    }

    // 4 geometric square-spiral Greek-key hooks tucked into the 4 N/S/E/W quadrants! (Row 4 of reference!)
    const quads: [V, V][] = [[vAx, uAx], [mul(vAx, -1), mul(uAx, -1)], [uAx, mul(vAx, -1)], [mul(uAx, -1), vAx]];
    for (const [qOut, qSide] of quads) {
      const qBase = add(center, mul(qOut, 0.42 * scale));
      const rS = 0.16 * scale;
      const spiral: V[] = [
        add(qBase, mul(qSide, -rS)),
        add(add(qBase, mul(qOut, rS * 1.15)), mul(qSide, -rS)),
        add(add(qBase, mul(qOut, rS * 1.15)), mul(qSide, rS)),
        add(add(qBase, mul(qOut, rS * 0.18)), mul(qSide, rS)),
        add(add(qBase, mul(qOut, rS * 0.18)), mul(qSide, -rS * 0.35)),
        add(add(qBase, mul(qOut, rS * 0.72)), mul(qSide, -rS * 0.35)),
        add(add(qBase, mul(qOut, rS * 0.72)), mul(qSide, rS * 0.35)),
      ];
      emitReliefStroke(spiral, face, 0.032 * scale, 0.055, pieceCursor++, comp, atomIdx, false, true);
    }

    // Central raised pearl star dot
    emitPearlDot(add(center, mul(face, thick + 0.03)), 0.08 * scale, face, pieceCursor++, comp, atomIdx);
  };

  // Place sculpted 3D Čičmany cross-stars at prominent branch junctions & heteroatoms outside ring plaques!
  const crossLimit = Math.min(8, Math.max(3, Math.round(mol.heavyAtomCount * 0.13 * density)));
  const crossCands = mol.atoms
    .filter((a) => visible[a.index])
    .map((a) => {
      const p = posOf(a.index);
      const deg = nbrs[a.index].length;
      const score = (deg >= 3 ? 1.8 : 0.4) + (a.element !== 'C' ? 1.2 : 0) + len(sub(p, molCenter)) * 0.4 + hash(a.index * 53 + seed) * 0.5;
      return { atom: a, p, score };
    })
    .sort((a, b) => b.score - a.score);

  const crossPts: V[] = [];
  for (const cand of crossCands) {
    if (crossPts.length >= crossLimit) break;
    if (crossPts.some((q) => len(sub(q, cand.p)) < 2.5)) continue;
    if (plaqueCenters.some((q) => len(sub(q, cand.p)) < 1.65)) continue;
    crossPts.push(cand.p);
    addCicmanyCrossStar(cand.p, 0.82 + 0.18 * hash(cand.atom.index * 37 + seed), cand.atom.componentIndex, cand.atom.index);
  }

  // Tuck charming miniature Čičmany Ram's-Horn Diamond plaques along long open chains (like Rapamycin's top-left arc!)
  const allMedallions: V[] = [...plaqueCenters, ...crossPts];
  for (const a of mol.atoms) {
    if (!visible[a.index] || nbrs[a.index].length !== 2) continue;
    const p = posOf(a.index);
    if (allMedallions.some((q) => len(sub(q, p)) < 2.65)) continue;
    allMedallions.push(p);
    addCicmanyDiamondPlaque(p, viewZ, 0.68, a.componentIndex, a.index, allMedallions.length);
  }

  // Ensure acyclic small molecules still get a centerpiece Čičmany diamond plaque!
  if (plaqueCenters.length === 0 && mol.atoms.length > 0) {
    const midAtom = mol.atoms.find((a) => visible[a.index]) ?? mol.atoms[0];
    addCicmanyDiamondPlaque(molCenter, viewZ, 0.96, midAtom.componentIndex, midAtom.index, 0);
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
