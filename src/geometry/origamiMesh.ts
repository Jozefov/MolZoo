/**
 * Museum-Grade Japanese Origami Geometry Engine (Small Molecules + Macromolecules).
 *
 * Replaces 1990s low-poly flat-shaded shards and Z-fighting duplicate sheets with
 * authentic Kyoto-gallery curved-crease & sculptural Japanese Washi/Chiyogami paper craft:
 *   - Single-sheet watertight geometry (colored Chiyogami front vs luminous cream Washi
 *     reverse via `gl_FrontFacing` in GLSL -> ZERO Z-fighting, ZERO torn edges!).
 *   - Curved-crease paper panels: smooth curvature along paper bends paired with razor-sharp
 *     split-normal mountain/valley fold creases (Akira Yoshizawa / David Huffman craft!).
 *   - Signature sculpted 3D Orizuru Paper Cranes (`addOrigamiCrane3D`), 2-tier folded
 *     Kusudama Lotus Blossoms (`addOrigamiLotus3D`), Tomoko-Fuse spiral origami helices,
 *     and pleated accordion-fan nucleic-acid base-pair bridges.
 *
 * Atomic coordinates are read-only and never mutated.
 */
import { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';
import type { MacroMotifs, SpineSample } from './macroMotifs';

export interface OrigamiOptions {
  /** Base ribbon half-width in Angstroms (default 0.56). */
  width?: number;
  /** Depth of the V-pleat / mountain ridge in Angstroms (default 0.24). */
  pleatDepth?: number;
  /** Scale of sculpted cranes & folded wings (default 1.0). */
  wingScale?: number;
  /** Legacy option kept for API compatibility (single-sheet shader needs zero back-offset). */
  backOffset?: number;
  /** Include hydrogens (default false for clean folded architecture). */
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V3 = [number, number, number];
const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vMul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const vLerp = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const vDot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vCross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vLen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const vNorm = (a: V3): V3 => {
  const l = vLen(a);
  return l > 1e-7 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function basisFromDir(dir: V3, hint: V3 = [0, 1, 0]): [V3, V3, V3] {
  const w = vNorm(dir);
  let ref = Math.abs(vDot(w, hint)) > 0.92 ? ([1, 0, 0] as V3) : hint;
  if (Math.abs(vDot(w, ref)) > 0.92) ref = [0, 0, 1];
  const u = vNorm(vCross(ref, w));
  const v = vNorm(vCross(w, u));
  return [u, v, w];
}

function fairPts(pts: V3[], passes = 2, closed = false): V3[] {
  let cur = pts.map((p) => [p[0], p[1], p[2]] as V3);
  const n = cur.length;
  if (n < 3) return cur;
  for (let pass = 0; pass < passes; pass++) {
    const next: V3[] = cur.map((p) => [p[0], p[1], p[2]] as V3);
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const p0 = cur[(i - 1 + n) % n];
      const p1 = cur[i];
      const p2 = cur[(i + 1) % n];
      next[i] = [
        0.25 * p0[0] + 0.5 * p1[0] + 0.25 * p2[0],
        0.25 * p0[1] + 0.5 * p1[1] + 0.25 * p2[1],
        0.25 * p0[2] + 0.5 * p1[2] + 0.25 * p2[2],
      ];
    }
    cur = next;
  }
  return cur;
}

function upsampleCR(pts: V3[], subdiv = 2, closed = false): V3[] {
  const n = pts.length;
  if (n < 2 || subdiv <= 1) return pts;
  const out: V3[] = [];
  const segs = closed ? n : n - 1;
  const at = (idx: number): V3 => {
    if (closed) return pts[((idx % n) + n) % n];
    return pts[Math.max(0, Math.min(n - 1, idx))];
  };
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < subdiv; s++) {
      const t = s / subdiv;
      const t2 = t * t, t3 = t2 * t;
      const q: V3 = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        q[k] = 0.5 * (
          2 * p1[k] +
          (-p0[k] + p2[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
          (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
        );
      }
      out.push(q);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

// =========================================================================
// SINGLE-SHEET WATERTIGHT ORIGAMI BUILDER (Curved Panels + Crisp Creases!)
// =========================================================================
class OrigamiBuilder {
  P: number[] = [];
  N: number[] = [];
  SU: number[] = [];
  IN: number[] = [];
  TG: number[] = [];
  PH: number[] = [];
  EL: number[] = [];
  RN: number[] = [];
  CT: number[] = [];
  IDX: number[] = [];
  private pieceSeq = 1;
  private facetSeq = 1;

  nextPiece(): number {
    return this.pieceSeq++;
  }

  pushV(
    p: V3,
    n: V3,
    tan: V3,
    ss: number,
    tVal: number,
    across: number,
    pid: number,
    entIdx: number,
    faceSign: number,
    phys: [number, number, number, number],
    facetId: number,
    ctr: V3 = p,
  ): number {
    const idx = this.P.length / 3;
    this.P.push(p[0], p[1], p[2]);
    this.N.push(n[0], n[1], n[2]);
    this.SU.push(tVal, across, across, ss);
    this.IN.push(entIdx, 0, faceSign, facetId);
    this.TG.push(tan[0], tan[1], tan[2]);
    this.PH.push(phys[0], phys[1], phys[2], phys[3]);
    this.EL.push(0.5, 0.5, 0.5, 0);
    this.RN.push(tVal, pid);
    this.CT.push(ctr[0], ctr[1], ctr[2]);
    return idx;
  }

  /**
   * Emit one razor-crisp flat paper triangle (single-sheet, ZERO Z-fighting!).
   * `phys` per vertex encodes `[valleyAO, mountainRidge, valleySeam, 0]`.
   */
  addFlatTri(
    a: V3,
    b: V3,
    c: V3,
    ss: number,
    pid: number,
    entIdx: number,
    faceSign = 1,
    physA: [number, number, number, number] = [0.06, 0, 0, 0],
    physB: [number, number, number, number] = [0.06, 0, 0, 0],
    physC: [number, number, number, number] = [0.06, 0, 0, 0],
  ): void {
    const e1 = vSub(b, a);
    const e2 = vSub(c, a);
    const cr = vCross(e1, e2);
    const area2 = vLen(cr);
    if (area2 < 1e-6) return;
    const n = vMul(cr, 1 / area2);
    const tan = vNorm(e1);
    const fid = this.facetSeq++;
    const ctr: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const i0 = this.pushV(a, n, tan, ss, 0.0, 0.0, pid, entIdx, faceSign, physA, fid, ctr);
    const i1 = this.pushV(b, n, tan, ss, 0.5, 1.0, pid, entIdx, faceSign, physB, fid, ctr);
    const i2 = this.pushV(c, n, tan, ss, 1.0, 0.5, pid, entIdx, faceSign, physC, fid, ctr);
    this.IDX.push(i0, i1, i2);
  }

  /**
   * Emit one razor-crisp flat paper triangle oriented so its dyed front normal aligns with `outDir`!
   * Eliminates accidental inverted-winding white faces on cranes, lotuses, and bridges.
   */
  addFlatTriOutward(
    a: V3,
    b: V3,
    c: V3,
    outDir: V3,
    ss: number,
    pid: number,
    entIdx: number,
    faceSign = 1,
    physA: [number, number, number, number] = [0.06, 0, 0, 0],
    physB: [number, number, number, number] = [0.06, 0, 0, 0],
    physC: [number, number, number, number] = [0.06, 0, 0, 0],
  ): void {
    const cr = vCross(vSub(b, a), vSub(c, a));
    if (vDot(cr, outDir) < 0) {
      this.addFlatTri(a, c, b, ss, pid, entIdx, faceSign, physA, physC, physB);
    } else {
      this.addFlatTri(a, b, c, ss, pid, entIdx, faceSign, physA, physB, physC);
    }
  }

  /**
   * Emit one smooth curved-crease origami paper panel spanning between two parallel
   * crease polylines `edge0[0..M-1]` and `edge1[0..M-1]`.
   * Smoothly blends normals along the panel length while preserving a 100% razor-sharp
   * crease break against neighboring panels!
   */
  addCurvedPanel(
    edge0: V3[],
    edge1: V3[],
    ss: number,
    pid: number,
    entIdx: number,
    faceSign: number,
    phys0: [number, number, number, number],
    phys1: [number, number, number, number],
    closed = false,
    outRef?: V3[],
  ): void {
    const M = Math.min(edge0.length, edge1.length);
    if (M < 2) return;
    const segs = closed ? M : M - 1;
    // Check average winding alignment against optional `outRef` so dyed front ALWAYS faces outward!
    let alignSum = 0;
    const segNormals: V3[] = [];
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % M;
      const a = edge0[i], b = edge1[i], c = edge1[ni], d = edge0[ni];
      const n1 = vCross(vSub(b, a), vSub(c, a));
      const n2 = vCross(vSub(c, a), vSub(d, a));
      const avg = vAdd(n1, n2);
      const nrm = vLen(avg) > 1e-7 ? vNorm(avg) : ([0, 0, 1] as V3);
      segNormals.push(nrm);
      if (outRef && outRef[i]) alignSum += vDot(nrm, outRef[i]);
    }
    const flipWinding = outRef ? alignSum < 0 : false;
    if (flipWinding) {
      for (let i = 0; i < segNormals.length; i++) segNormals[i] = vMul(segNormals[i], -1);
    }

    const fid = this.facetSeq++;
    const vStart = this.P.length / 3;
    const count = closed ? M + 1 : M;
    for (let k = 0; k < count; k++) {
      const i = k % M;
      const prevS = closed ? (i - 1 + segs) % segs : Math.max(0, i - 1);
      const nextS = closed ? i % segs : Math.min(segs - 1, i);
      let n = vAdd(segNormals[prevS], segNormals[nextS]);
      n = vLen(n) > 1e-6 ? vNorm(n) : segNormals[nextS];
      const pPrev = edge0[closed ? (i - 1 + M) % M : Math.max(0, i - 1)];
      const pNext = edge0[closed ? (i + 1) % M : Math.min(M - 1, i + 1)];
      const tan = vNorm(vSub(pNext, pPrev));
      const tVal = k / Math.max(1, count - 1);
      this.pushV(edge0[i], n, tan, ss, tVal, 0.0, pid, entIdx, faceSign, phys0, fid);
      this.pushV(edge1[i], n, tan, ss, tVal, 1.0, pid, entIdx, faceSign, phys1, fid);
    }

    for (let k = 0; k < count - 1; k++) {
      const a0 = vStart + k * 2;
      const a1 = a0 + 1;
      const b0 = a0 + 2;
      const b1 = a0 + 3;
      if (flipWinding) {
        this.IDX.push(a0, b1, a1, a0, b0, b1);
      } else {
        this.IDX.push(a0, a1, b1, a0, b1, b0);
      }
    }
  }

  finish(): MeshData {
    return {
      positions: new Float32Array(this.P),
      normals: new Float32Array(this.N),
      surf: new Float32Array(this.SU),
      info: new Float32Array(this.IN),
      tangents: new Float32Array(this.TG),
      phys: new Float32Array(this.PH),
      elem: new Float32Array(this.EL),
      run: new Float32Array(this.RN),
      centers: new Float32Array(this.CT),
      indices: new Uint32Array(this.IDX),
      vertexCount: this.P.length / 3,
    };
  }
}

// =========================================================================
// SIGNATURE 3D ORIGAMI SCULPTURES (Shared by Small Mol & Macromolecules!)
// =========================================================================

/**
 * Iconic Sculpted 3D Traditional Japanese Orizuru (Paper Crane):
 * Inflated 4-facet diamond tent body + belly keel, gracefully arched 2-segment cambered
 * origami wings (dyed Chiyogami top + luminous cream Washi underside!), slender folded
 * V-trough neck + crisp bent head/beak, and slender upturned origami tail!
 */
export function addOrigamiCrane3D(
  b: OrigamiBuilder,
  ctr: V3,
  right: V3,
  up: V3,
  fwd: V3,
  scale: number,
  ss: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  const pt = (x: number, y: number, z: number): V3 =>
    vAdd(ctr, vAdd(vMul(right, x * scale), vAdd(vMul(up, y * scale), vMul(fwd, z * scale))));

  // ---- 1. Plump Inflated Origami Diamond Body (4 upper tent facets + 4 lower belly facets) ----
  const backPeak  = pt(0, 0.36, 0.02);
  const bellyKeel = pt(0, -0.22, 0.00);
  const chestPt   = pt(0, 0.04, 0.48);
  const rumpPt    = pt(0, 0.04, -0.48);
  const shL       = pt(-0.28, 0.06, 0.04);
  const shR       = pt( 0.28, 0.06, 0.04);

  const P_RIDGE: [number, number, number, number] = [0.02, 1.0, 0.0, 0];
  const P_MID:   [number, number, number, number] = [0.08, 0.2, 0.0, 0];
  const P_VAL:   [number, number, number, number] = [0.28, 0.0, 0.9, 0];

  const dirVec = (x: number, y: number, z: number): V3 =>
    vNorm(vAdd(vMul(right, x), vAdd(vMul(up, y), vMul(fwd, z))));

  // Upper inflated diamond back (all 4 facets guaranteed dyed Chiyogami outward!)
  b.addFlatTriOutward(backPeak, chestPt, shL, dirVec(-0.5, 0.7,  0.5), ss, pid, entIdx, 1, P_RIDGE, P_MID, P_VAL);
  b.addFlatTriOutward(backPeak, shR, chestPt, dirVec( 0.5, 0.7,  0.5), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_MID);
  b.addFlatTriOutward(backPeak, shL, rumpPt,  dirVec(-0.5, 0.7, -0.5), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_MID);
  b.addFlatTriOutward(backPeak, rumpPt, shR,  dirVec( 0.5, 0.7, -0.5), ss, pid, entIdx, 1, P_RIDGE, P_MID, P_VAL);
  // Lower faceted belly keel (dyed Chiyogami outward so belly never turns dull grey!)
  b.addFlatTriOutward(bellyKeel, shL, chestPt, dirVec(-0.5, -0.7,  0.5), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_MID);
  b.addFlatTriOutward(bellyKeel, chestPt, shR, dirVec( 0.5, -0.7,  0.5), ss, pid, entIdx, 1, P_RIDGE, P_MID, P_VAL);
  b.addFlatTriOutward(bellyKeel, rumpPt, shL,  dirVec(-0.5, -0.7, -0.5), ss, pid, entIdx, 1, P_RIDGE, P_MID, P_VAL);
  b.addFlatTriOutward(bellyKeel, shR, rumpPt,  dirVec( 0.5, -0.7, -0.5), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_MID);

  // ---- 2. Gracefully Arched 2-Segment Origami Wings (Dyed top + crisp warm cream Washi underside!) ----
  for (const sgn of [-1, 1]) {
    const wShF   = pt(sgn * 0.18, 0.08,  0.26);
    const wShB   = pt(sgn * 0.18, 0.08, -0.28);
    const wElbF  = pt(sgn * 0.88, 0.56,  0.08);
    const wElbB  = pt(sgn * 0.74, 0.34, -0.34);
    const wTip   = pt(sgn * 1.56, 0.40, -0.10);
    const wTrail = pt(sgn * 1.18, 0.22, -0.44);
    const upOutInner = dirVec(-sgn * 0.22, 0.94, 0.14);
    const upOutOuter = dirVec( sgn * 0.14, 0.95, 0.16);

    b.addFlatTriOutward(wShF, wShB, wElbF, upOutInner, ss, pid, entIdx, 1, P_VAL, P_VAL, P_RIDGE);
    b.addFlatTriOutward(wShB, wElbB, wElbF, upOutInner, ss, pid, entIdx, 1, P_VAL, P_MID, P_RIDGE);
    b.addFlatTriOutward(wElbF, wElbB, wTip, upOutOuter, ss, pid, entIdx, 1, P_RIDGE, P_MID, P_RIDGE);
    b.addFlatTriOutward(wElbB, wTrail, wTip, upOutOuter, ss, pid, entIdx, 1, P_MID, P_MID, P_RIDGE);
  }

  // ---- 3. Sculpted Folded V-Trough Origami Neck + Crisp Bent Head & Pointed Beak ----
  const neckBaseL = pt(-0.15, 0.02, 0.34);
  const neckBaseR = pt( 0.15, 0.02, 0.34);
  const neckSpine = pt( 0.00, 0.12, 0.52);
  const neckTopL  = pt(-0.07, 0.84, 0.76);
  const neckTopR  = pt( 0.07, 0.84, 0.76);
  const crownPt   = pt( 0.00, 0.96, 0.88);
  const beakTip   = pt( 0.00, 0.72, 1.24);

  b.addFlatTriOutward(neckSpine, neckBaseL, crownPt, dirVec(-0.7, 0.3, 0.6), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_RIDGE);
  b.addFlatTriOutward(neckBaseL, neckTopL, crownPt,  dirVec(-0.8, 0.2, 0.2), ss, pid, entIdx, 1, P_VAL, P_MID, P_RIDGE);
  b.addFlatTriOutward(neckSpine, crownPt, neckBaseR, dirVec( 0.7, 0.3, 0.6), ss, pid, entIdx, 1, P_RIDGE, P_RIDGE, P_VAL);
  b.addFlatTriOutward(neckBaseR, crownPt, neckTopR,  dirVec( 0.8, 0.2, 0.2), ss, pid, entIdx, 1, P_VAL, P_RIDGE, P_MID);
  // Crisp folded origami head & pointed beak
  b.addFlatTriOutward(crownPt, neckTopL, beakTip, dirVec(-0.7, 0.5, 0.3), ss, pid, entIdx, 1, P_RIDGE, P_MID, P_RIDGE);
  b.addFlatTriOutward(crownPt, beakTip, neckTopR, dirVec( 0.7, 0.5, 0.3), ss, pid, entIdx, 1, P_RIDGE, P_RIDGE, P_MID);

  // ---- 4. Sculpted Upturned Folded Origami Tail ----
  const tailBaseL = pt(-0.15, 0.02, -0.34);
  const tailBaseR = pt( 0.15, 0.02, -0.34);
  const tailSpine = pt( 0.00, 0.12, -0.52);
  const tailTip   = pt( 0.00, 0.86, -1.04);

  b.addFlatTriOutward(tailSpine, tailTip, tailBaseL, dirVec(-0.7, 0.3, -0.6), ss, pid, entIdx, 1, P_RIDGE, P_RIDGE, P_VAL);
  b.addFlatTriOutward(tailSpine, tailBaseR, tailTip, dirVec( 0.7, 0.3, -0.6), ss, pid, entIdx, 1, P_RIDGE, P_VAL, P_RIDGE);
}

/**
 * Authentic 2-Tier Sculpted Japanese Origami Lotus / Kusudama Blossom:
 * Outer tier of boat-folded cupped dyed origami petals (with crisp folded cream Washi rim cuffs)
 * + inner staggered crown tier in complementary Chiyogami + faceted Kinpaku gold jewel core!
 */
export function addOrigamiLotus3D(
  b: OrigamiBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  radius: number,
  ssOuter: number,
  ssInner: number,
  entIdx: number,
  petals = 6,
): void {
  const pid = b.nextPiece();
  const P_RIDGE: [number, number, number, number] = [0.02, 1.0, 0.0, 0];
  const P_MID:   [number, number, number, number] = [0.10, 0.1, 0.0, 0];
  const P_VAL:   [number, number, number, number] = [0.34, 0.0, 0.95, 0];

  // Outer tier: boat-folded cupped origami petals (dyed Chiyogami inside the cup, cream Washi underneath!)
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * Math.PI * 2;
    const dir = vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a)));
    const side = vAdd(vMul(uAx, -Math.sin(a)), vMul(vAx, Math.cos(a)));
    const pBase  = vAdd(ctr, vMul(dir, radius * 0.12));
    const pMidC  = vAdd(ctr, vAdd(vMul(dir, radius * 0.62), vMul(wAx, -radius * 0.06)));
    const pSideL = vAdd(ctr, vAdd(vMul(dir, radius * 0.56), vAdd(vMul(side, -radius * 0.35), vMul(wAx, radius * 0.20))));
    const pSideR = vAdd(ctr, vAdd(vMul(dir, radius * 0.56), vAdd(vMul(side,  radius * 0.35), vMul(wAx, radius * 0.20))));
    const pTip   = vAdd(ctr, vAdd(vMul(dir, radius * 1.08), vMul(wAx, radius * 0.26)));

    // Cupped interior faces upward (+wAx) in vibrant dyed Chiyogami; alternating subtle white-cuff folded tips!
    const petalFace = k % 2 === 0 ? 1 : 1;
    b.addFlatTriOutward(pBase, pMidC, pSideL, wAx, ssOuter, pid, entIdx, petalFace, P_VAL, P_VAL, P_RIDGE);
    b.addFlatTriOutward(pBase, pSideR, pMidC, wAx, ssOuter, pid, entIdx, petalFace, P_VAL, P_RIDGE, P_VAL);
    // Crisp folded-back outer petal tip: one facet shows dyed Chiyogami, paired facet flashes crisp cream Washi!
    b.addFlatTriOutward(pMidC, pTip, pSideL, wAx, ssOuter, pid, entIdx, 1, P_VAL, P_RIDGE, P_RIDGE);
    b.addFlatTriOutward(pMidC, pSideR, pTip, wAx, ssOuter, pid, entIdx, -1, P_VAL, P_RIDGE, P_RIDGE);
  }

  // Inner crown tier: smaller upright staggered folded petals in contrasting Chiyogami!
  const innerPid = b.nextPiece();
  for (let k = 0; k < petals; k++) {
    const a = ((k + 0.5) / petals) * Math.PI * 2;
    const dir = vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a)));
    const side = vAdd(vMul(uAx, -Math.sin(a)), vMul(vAx, Math.cos(a)));
    const pBase  = vAdd(ctr, vAdd(vMul(dir, radius * 0.08), vMul(wAx, radius * 0.04)));
    const pMidC  = vAdd(ctr, vAdd(vMul(dir, radius * 0.42), vMul(wAx, radius * 0.20)));
    const pSideL = vAdd(ctr, vAdd(vMul(dir, radius * 0.36), vAdd(vMul(side, -radius * 0.22), vMul(wAx, radius * 0.34))));
    const pSideR = vAdd(ctr, vAdd(vMul(dir, radius * 0.36), vAdd(vMul(side,  radius * 0.22), vMul(wAx, radius * 0.34))));
    const pTip   = vAdd(ctr, vAdd(vMul(dir, radius * 0.64), vMul(wAx, radius * 0.48)));

    b.addFlatTriOutward(pBase, pMidC, pSideL, wAx, ssInner, innerPid, entIdx, 1, P_VAL, P_VAL, P_RIDGE);
    b.addFlatTriOutward(pBase, pSideR, pMidC, wAx, ssInner, innerPid, entIdx, 1, P_VAL, P_RIDGE, P_VAL);
    b.addFlatTriOutward(pMidC, pTip, pSideL, wAx, ssInner, innerPid, entIdx, 1, P_VAL, P_RIDGE, P_RIDGE);
    b.addFlatTriOutward(pMidC, pSideR, pTip, wAx, ssInner, innerPid, entIdx, 1, P_VAL, P_RIDGE, P_RIDGE);
  }

  // Faceted Kinpaku gold-leaf origami diamond core (`ss = 3`) nestled in the lotus heart!
  const corePid = b.nextPiece();
  const coreApex = vAdd(ctr, vMul(wAx, radius * 0.38));
  const coreBase = vAdd(ctr, vMul(wAx, radius * 0.06));
  const coreR = radius * 0.22;
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2;
    const a1 = ((k + 1) / 5) * Math.PI * 2;
    const p0 = vAdd(coreBase, vAdd(vMul(uAx, Math.cos(a0) * coreR), vMul(vAx, Math.sin(a0) * coreR)));
    const p1 = vAdd(coreBase, vAdd(vMul(uAx, Math.cos(a1) * coreR), vMul(vAx, Math.sin(a1) * coreR)));
    b.addFlatTriOutward(coreApex, p0, p1, wAx, 3, corePid, entIdx, 1, P_RIDGE, P_MID, P_MID);
  }
}

/**
 * Curved-Crease Architectural Folded Washi Ribbon:
 * Smoothly bends along a faired spine while maintaining a razor-sharp central mountain spine
 * crease (`phys.y = 1`) and subtle upturned side paper wing flanges (ZERO flat-triangle jitter!).
 */
function addCurvedCreaseRibbon(
  b: OrigamiBuilder,
  spinePts: V3[],
  halfWidthFn: (f: number) => number,
  pleatHeightFn: (f: number) => number,
  ss: number,
  entIdx: number,
  opts: {
    closed?: boolean;
    faceSign?: number;
    viewZ?: V3;
    normals?: V3[];
    taperEnds?: boolean;
    arrowTip?: boolean;
    wPleat?: boolean;
  } = {},
): void {
  const M = spinePts.length;
  if (M < 2) return;
  const closed = !!opts.closed;
  const faceSign = opts.faceSign ?? 1;
  const viewZ: V3 = opts.viewZ ?? [0, 0, 1];
  const pid = b.nextPiece();

  const ridge: V3[] = [];
  const valL: V3[] = [];
  const valR: V3[] = [];
  const leftEdge: V3[] = [];
  const rightEdge: V3[] = [];
  const nVecs: V3[] = [];

  let curN: V3 = opts.normals?.[0] ?? viewZ;
  for (let i = 0; i < M; i++) {
    const pPrev = closed ? spinePts[(i - 1 + M) % M] : spinePts[Math.max(0, i - 1)];
    const pNext = closed ? spinePts[(i + 1) % M] : spinePts[Math.min(M - 1, i + 1)];
    const tan = vNorm(vSub(pNext, pPrev));

    if (opts.normals && opts.normals[i]) {
      const proj = vSub(opts.normals[i], vMul(tan, vDot(opts.normals[i], tan)));
      if (vLen(proj) > 1e-4) curN = vNorm(proj);
    } else {
      // Twist-minimized Bishop transport firmly favoring camera-facing dyed front (+viewZ)
      const projPrev = vSub(curN, vMul(tan, vDot(curN, tan)));
      if (vLen(projPrev) > 1e-4) curN = vNorm(projPrev);
      const camProj = vSub(viewZ, vMul(tan, vDot(viewZ, tan)));
      if (vLen(camProj) > 0.14) {
        const target = vNorm(camProj);
        curN = vNorm(vAdd(vMul(curN, 0.45), vMul(target, 0.55)));
      }
    }
    const bVec = vNorm(vCross(tan, curN));
    const nVec = vNorm(vCross(bVec, tan));
    nVecs.push(nVec);

    const f = i / Math.max(1, M - 1);
    let w = halfWidthFn(f);
    let h = pleatHeightFn(f);
    if (!closed && opts.taperEnds) {
      if (i === 0) { w *= 0.08; h *= 0.20; }
      else if (i === 1) { w *= 0.76; h *= 0.80; }
      if (i === M - 1) { w *= 0.06; h *= 0.16; }
      else if (i === M - 2 && !opts.arrowTip) { w *= 0.76; h *= 0.80; }
    }
    if (!closed && opts.arrowTip) {
      if (f > 0.82) {
        const af = (f - 0.82) / 0.18;
        w *= af < 0.25 ? 1.0 + af * 1.45 : Math.max(0.05, 1.36 * (1.0 - (af - 0.25) / 0.75));
        h *= Math.max(0.18, 1.0 - af * 0.78);
      }
    }

    const p = spinePts[i];
    if (opts.wPleat) {
      // Elegant ~26-degree architectural W-pleat dihedral: crisp sunlit vs shadowed origami facets, ZERO back-face striping!
      const hw = Math.min(h, w * 0.34);
      ridge.push(vAdd(p, vMul(nVec, hw * 0.92)));
      valL.push(vAdd(p, vAdd(vMul(bVec, -w * 0.56), vMul(nVec, -hw * 0.32))));
      valR.push(vAdd(p, vAdd(vMul(bVec,  w * 0.56), vMul(nVec, -hw * 0.32))));
      leftEdge.push(vAdd(p, vAdd(vMul(bVec, -w), vMul(nVec, hw * 0.20))));
      rightEdge.push(vAdd(p, vAdd(vMul(bVec,  w), vMul(nVec, hw * 0.20))));
    } else {
      // Crisp ~28-degree V-fold dihedral
      const hv = Math.min(h, w * 0.42);
      ridge.push(vAdd(p, vMul(nVec, hv)));
      leftEdge.push(vAdd(p, vAdd(vMul(bVec, -w), vMul(nVec, -hv * 0.38))));
      rightEdge.push(vAdd(p, vAdd(vMul(bVec,  w), vMul(nVec, -hv * 0.38))));
    }
  }

  const P_RIDGE: [number, number, number, number] = [0.02, 1.0, 0.0, 0];
  const P_VAL:   [number, number, number, number] = [0.30, 0.0, 1.0, 0];
  const P_EDGE:  [number, number, number, number] = [0.10, 0.45, 0.0, 0];

  if (opts.wPleat) {
    // 4-panel crisp W-pleated architectural Japanese origami ribbon (dyed front guaranteed toward +nVec!)
    b.addCurvedPanel(leftEdge, valL, ss, pid, entIdx, faceSign, P_EDGE, P_VAL, closed, nVecs);
    b.addCurvedPanel(valL, ridge, ss, pid, entIdx, faceSign, P_VAL, P_RIDGE, closed, nVecs);
    b.addCurvedPanel(ridge, valR, ss, pid, entIdx, faceSign, P_RIDGE, P_VAL, closed, nVecs);
    b.addCurvedPanel(valR, rightEdge, ss, pid, entIdx, faceSign, P_VAL, P_EDGE, closed, nVecs);
  } else {
    b.addCurvedPanel(leftEdge, ridge, ss, pid, entIdx, faceSign, P_EDGE, P_RIDGE, closed, nVecs);
    b.addCurvedPanel(ridge, rightEdge, ss, pid, entIdx, faceSign, P_RIDGE, P_EDGE, closed, nVecs);
  }
}

/**
 * Crisp Accordion-Pleated Origami Fan / Diamond Bridge for DNA & RNA Base-Pair Rungs!
 * Spans cleanly from rail to rail with a sharp central diamond fold crest & zero Z-fighting!
 */
function addOrigamiFanBridge(
  b: OrigamiBuilder,
  pA: V3,
  pB: V3,
  normalIn: V3,
  binormal: V3,
  viewZ: V3,
  wingW: number,
  ridgeH: number,
  ss: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  // Aim dyed diamond crest cleanly toward viewer hemisphere so bridges gleam in Chiyogami!
  const normal = vDot(normalIn, viewZ) < 0 ? vMul(normalIn, -1) : normalIn;
  const mid = vLerp(pA, pB, 0.5);
  const qA = vLerp(pA, pB, 0.22);
  const qB = vLerp(pA, pB, 0.78);

  const peak  = vAdd(mid, vMul(normal, ridgeH));
  const keel  = vAdd(mid, vMul(normal, -ridgeH * 0.48));
  const wingF = vAdd(mid, vAdd(vMul(binormal,  wingW), vMul(normal, -ridgeH * 0.16)));
  const wingB = vAdd(mid, vAdd(vMul(binormal, -wingW), vMul(normal, -ridgeH * 0.16)));
  const shAF  = vAdd(qA, vAdd(vMul(binormal,  wingW * 0.52), vMul(normal, ridgeH * 0.16)));
  const shAB  = vAdd(qA, vAdd(vMul(binormal, -wingW * 0.52), vMul(normal, ridgeH * 0.16)));
  const shBF  = vAdd(qB, vAdd(vMul(binormal,  wingW * 0.52), vMul(normal, ridgeH * 0.16)));
  const shBB  = vAdd(qB, vAdd(vMul(binormal, -wingW * 0.52), vMul(normal, ridgeH * 0.16)));

  const P_RIDGE: [number, number, number, number] = [0.02, 1.0, 0.0, 0];
  const P_MID:   [number, number, number, number] = [0.10, 0.2, 0.0, 0];
  const P_VAL:   [number, number, number, number] = [0.28, 0.0, 0.9, 0];

  // Crisp 8-facet symmetrical origami diamond bridge anchored directly at pA and pB!
  b.addFlatTriOutward(pA, shAF, peak,    normal, ss, pid, entIdx, 1, P_VAL, P_MID, P_RIDGE);
  b.addFlatTriOutward(pA, peak, shAB,    normal, ss, pid, entIdx, 1, P_VAL, P_RIDGE, P_MID);
  b.addFlatTriOutward(shAF, wingF, peak, normal, ss, pid, entIdx, 1, P_MID, P_RIDGE, P_RIDGE);
  b.addFlatTriOutward(shAB, peak, wingB, normal, ss, pid, entIdx, 1, P_MID, P_RIDGE, P_RIDGE);

  b.addFlatTriOutward(pB, peak, shBF,    normal, ss, pid, entIdx, 1, P_VAL, P_RIDGE, P_MID);
  b.addFlatTriOutward(pB, shBB, peak,    normal, ss, pid, entIdx, 1, P_VAL, P_MID, P_RIDGE);
  b.addFlatTriOutward(shBF, peak, wingF, normal, ss, pid, entIdx, 1, P_MID, P_RIDGE, P_RIDGE);
  b.addFlatTriOutward(shBB, wingB, peak, normal, ss, pid, entIdx, 1, P_MID, P_RIDGE, P_RIDGE);

  // Delicate cream-Washi underside pleated keel ribs (gives clean 3D depth when rotated!)
  const negN = vMul(normal, -1);
  b.addFlatTriOutward(keel, pA, shAF, negN, ss, pid, entIdx, -1, P_RIDGE, P_VAL, P_MID);
  b.addFlatTriOutward(keel, shBF, pB, negN, ss, pid, entIdx, -1, P_RIDGE, P_MID, P_VAL);
}

// =========================================================================
// 1. SMALL-MOLECULE ORIGAMI (`buildOrigamiMesh`)
// =========================================================================
export function buildOrigamiMesh(mol: Molecule, options: OrigamiOptions = {}): MeshData {
  const b = new OrigamiBuilder();
  const width0 = options.width ?? 0.56;
  const pleat0 = options.pleatDepth ?? 0.24;
  const wingScale = options.wingScale ?? 1.0;
  const seed = options.seed ?? 11;
  const viewX: V3 = options.frameAxes?.[0] ?? [1, 0, 0];
  const viewY: V3 = options.frameAxes?.[1] ?? [0, 1, 0];
  const viewZ: V3 = options.frameAxes?.[2] ?? [0, 0, 1];

  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;
  const posOf = (i: number): V3 => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  // Compute molecule centroid & radius for proportional crane / lotus scaling
  let cx = 0, cy = 0, cz = 0, cnt = 0;
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    cx += p[0]; cy += p[1]; cz += p[2]; cnt++;
  }
  const center: V3 = cnt > 0 ? [cx / cnt, cy / cnt, cz / cnt] : [0, 0, 0];
  let molR = 2.5;
  let apexPos: V3 = center;
  let bestY = -Infinity;
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    molR = Math.max(molR, vLen(vSub(p, center)));
    const yProj = vDot(vSub(p, center), viewY);
    if (yProj > bestY) { bestY = yProj; apexPos = p; }
  }

  // ---- 1. Continuous Curved-Crease Japanese Washi Ribbons along Molecular Trails ----
  const trails = extractFlowTrails(mol, visible);
  trails.forEach((trail, trailIdx) => {
    const comp = trail.componentIndex;
    const ss = trailIdx % 2 === 0 ? 0 : 1; // Alternating Vermilion Washi & Indigo Asanoha Chiyogami!

    if (trail.atoms.length === 1) {
      const c = posOf(trail.atoms[0]);
      addOrigamiLotus3D(b, c, viewX, viewY, viewZ, width0 * 1.6, 0, 1, comp, 6);
      return;
    }

    const rawPts = trail.atoms.map((ai) => posOf(ai));
    const smoothPts = rawPts.length >= 3
      ? upsampleCR(fairPts(rawPts, 1, trail.closed), 2, trail.closed)
      : [rawPts[0], vLerp(rawPts[0], rawPts[1], 0.5), rawPts[1]];

    const wMul = trail.closed ? 0.80 : trail.atoms.length === 2 ? 0.64 : 0.98;
    addCurvedCreaseRibbon(
      b,
      smoothPts,
      (f) => width0 * wMul * (0.88 + 0.16 * Math.sin(f * Math.PI)),
      () => pleat0 * (trail.closed ? 0.92 : 1.12),
      ss,
      comp,
      {
        closed: trail.closed,
        viewZ,
        taperEnds: !trail.closed,
        arrowTip: !trail.closed && trail.atoms.length >= 4,
        wPleat: trail.atoms.length >= 4,
      },
    );
  });

  // ---- 2. Layered 2-Tier Folded Origami Lotus / Kusudama Rosettes inside Chemical Rings ----
  const placedLotuses: V3[] = [];
  mol.rings.forEach((ring, rIdx) => {
    const rAtoms = ring.atoms.filter((idx) => visible[idx]);
    if (rAtoms.length < 3 || rAtoms.length > 9) return;
    let ctr: V3 = [0, 0, 0];
    for (const ai of rAtoms) ctr = vAdd(ctr, posOf(ai));
    ctr = vMul(ctr, 1 / rAtoms.length);
    if (placedLotuses.some((p) => vLen(vSub(p, ctr)) < 1.55)) return;
    placedLotuses.push(ctr);

    let rn: V3 = [0, 0, 0];
    for (let i = 0; i < rAtoms.length; i++) {
      const a = vSub(posOf(rAtoms[i]), ctr);
      const c = vSub(posOf(rAtoms[(i + 1) % rAtoms.length]), ctr);
      rn = vAdd(rn, vCross(a, c));
    }
    if (vLen(rn) < 1e-4) rn = viewZ;
    rn = vNorm(rn);
    if (vDot(rn, viewZ) < 0) rn = vMul(rn, -1);

    let avgR = 0;
    for (const ai of rAtoms) avgR += vLen(vSub(posOf(ai), ctr));
    avgR /= rAtoms.length;
    const [uAx, vAx] = basisFromDir(rn, viewX);

    const ssOuter = rIdx % 2 === 0 ? 1 : 0;
    const ssInner = rIdx % 2 === 0 ? 2 : 1;
    // Slight normal lift so folded lotus petals crown the ring cleanly without Z-fighting
    const lotusCtr = vAdd(ctr, vMul(rn, 0.22));
    addOrigamiLotus3D(
      b,
      lotusCtr,
      uAx,
      vAx,
      rn,
      Math.max(0.82, Math.min(1.52, avgR * 0.96)),
      ssOuter,
      ssInner,
      mol.atoms[rAtoms[0]].componentIndex,
      Math.min(6, Math.max(5, rAtoms.length)),
    );
  });

  // ---- 3. Hero Sculpted 3D Orizuru Paper Crane(s) Seated Snugly on the Sculpture ----
  // Graceful 3/4 gliding pose pitched ~26 deg toward viewer so BOTH dyed arched wings, diamond body & beak shine!
  const craneYaw = 0.52;
  const baseFwd = vNorm(vAdd(vMul(viewX, Math.cos(craneYaw)), vMul(viewZ, Math.sin(craneYaw))));
  const craneUp = vNorm(vAdd(vMul(viewY, 0.88), vMul(viewZ, 0.47)));
  const craneRight = vNorm(vCross(craneUp, baseFwd));
  const craneFwd = vNorm(vCross(craneRight, craneUp));
  const craneSc = Math.max(1.12, Math.min(1.90, molR * 0.23)) * wingScale;
  const heroPos = vAdd(apexPos, vAdd(vMul(viewY, craneSc * 0.16), vMul(viewZ, craneSc * 0.14)));
  addOrigamiCrane3D(b, heroPos, craneRight, craneUp, craneFwd, craneSc, 2, 0);

  // Add a second smaller companion Indigo-Asanoha crane perched snugly on a distant outer terminal branch!
  if (mol.heavyAtomCount >= 18) {
    let bestPeer: V3 | null = null;
    let bestScore = -Infinity;
    for (const a of mol.atoms) {
      if (!visible[a.index]) continue;
      const p = posOf(a.index);
      const dHero = vLen(vSub(p, apexPos));
      if (dHero < molR * 0.85) continue;
      const dCtr = vLen(vSub(p, center));
      const sc = dCtr + dHero * 0.35 - Math.abs(vDot(vSub(p, center), viewZ)) * 0.4;
      if (sc > bestScore) { bestScore = sc; bestPeer = p; }
    }
    if (bestPeer) {
      const peerYaw = -2.38 + (hash1(seed * 7) - 0.5) * 0.22;
      const pBaseFwd = vNorm(vAdd(vMul(viewX, Math.cos(peerYaw)), vMul(viewZ, Math.sin(peerYaw))));
      const pUp = vNorm(vAdd(vMul(viewY, 0.94), vMul(viewZ, 0.34)));
      const pRight = vNorm(vCross(pUp, pBaseFwd));
      const pFwd = vNorm(vCross(pRight, pUp));
      const peerSc = craneSc * 0.72;
      addOrigamiCrane3D(b, vAdd(bestPeer, vMul(viewY, peerSc * 0.18)), pRight, pUp, pFwd, peerSc, 1, 0);
    }
  }

  return b.finish();
}

// =========================================================================
// 2. MACROMOLECULAR ORIGAMI (`buildMacroOrigami`: Proteins, DNA, RNA, Complexes)
// =========================================================================

function highestMotifPt(motifs: MacroMotifs, viewY: V3): V3 {
  let best = motifs.center;
  let bestY = -Infinity;
  const check = (p: V3) => {
    const y = vDot(vSub(p, motifs.center), viewY);
    if (y > bestY) { bestY = y; best = p; }
  };
  for (const h of motifs.helices) for (const s of h.spine) check(s.pos);
  for (const st of motifs.strands) for (const s of st.spine) check(s.pos);
  for (const l of motifs.loops) for (const s of l.spine) check(s.pos);
  for (const r of motifs.rails) for (const s of r.spine) check(s.pos);
  return best;
}

function pickBalancedMacroAnchors(
  motifs: MacroMotifs,
  viewZ: V3,
  minDist: number,
  maxCount: number,
): { pos: V3; ent: number; idx: number }[] {
  const byEnt = new Map<number, { pos: V3; ent: number; score: number }[]>();
  const addC = (pos: V3, ent: number) => {
    const rel = vSub(pos, motifs.center);
    const score = vDot(rel, viewZ) * 0.55 + vLen(rel) * 0.45;
    let arr = byEnt.get(ent);
    if (!arr) { arr = []; byEnt.set(ent, arr); }
    arr.push({ pos, ent, score });
  };
  for (const lp of motifs.loops) {
    if (lp.spine.length >= 4) addC(lp.spine[Math.floor(lp.spine.length * 0.5)].pos, lp.entityIdx);
  }
  for (const hx of motifs.helices) {
    if (hx.spine.length >= 4) {
      addC(hx.spine[Math.floor(hx.spine.length * 0.33)].pos, hx.entityIdx);
      addC(hx.spine[Math.floor(hx.spine.length * 0.67)].pos, hx.entityIdx);
    }
  }
  for (const rl of motifs.rails) {
    const step = Math.max(4, Math.floor(rl.spine.length / 5));
    for (let i = step; i < rl.spine.length - 2; i += step) addC(rl.spine[i].pos, rl.entityIdx);
  }

  const buckets = [...byEnt.values()];
  for (const arr of buckets) arr.sort((a, b) => b.score - a.score);
  const interleaved: { pos: V3; ent: number }[] = [];
  let more = true;
  for (let row = 0; more; row++) {
    more = false;
    for (const arr of buckets) {
      if (row < arr.length) { interleaved.push(arr[row]); more = true; }
    }
  }

  const chosen: { pos: V3; ent: number; idx: number }[] = [];
  for (const cand of interleaved) {
    if (chosen.length >= maxCount) break;
    if (chosen.some((p) => vLen(vSub(p.pos, cand.pos)) < minDist)) continue;
    chosen.push({ pos: cand.pos, ent: cand.ent, idx: chosen.length });
  }
  return chosen;
}

export function buildMacroOrigami(
  motifs: MacroMotifs,
  seed = 11,
  frameAxes: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  artOn = false,
): MeshData {
  const b = new OrigamiBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const lodSc = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.14 : 1.0;
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // ---- 1. PROTEINS: Tomoko-Fuse Spiral Curved-Crease Origami Helices! ----
  // Replaces disconnected 1994 soccer-ball beads with sleek coiled Japanese Washi ribbons
  // whose razor-sharp mountain spine faces radially outward & luminous cream Washi gleams inside!
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const rawPts = hx.spine.map((s: SpineSample) => s.pos);
    const pts = upsampleCR(fairPts(rawPts, 1), 2);
    // Compute smooth radial-outward normal at each coil point from the helix axis line!
    const axisStart = hx.turns[0]?.axisPos ?? rawPts[0];
    const axisDir = hx.turns[0]?.axisDir ?? vNorm(vSub(rawPts[rawPts.length - 1], rawPts[0]));
    const radNormals: V3[] = pts.map((p) => {
      const rel = vSub(p, axisStart);
      const rad = vSub(rel, vMul(axisDir, vDot(rel, axisDir)));
      return vLen(rad) > 0.1 ? vNorm(rad) : viewZ;
    });
    const ss = hx.index % 3 === 0 ? 0 : 1; // Rich Indigo Asanoha coils with Vermilion accent helices!
    addCurvedCreaseRibbon(
      b,
      pts,
      (f) => 1.56 * lodSc * artMul * (0.86 + 0.16 * Math.sin(f * Math.PI)),
      () => 0.72 * lodSc * artMul,
      ss,
      hx.entityIdx,
      { normals: radNormals, taperEnds: true },
    );
  }

  // ---- 2. BETA-STRANDS: Crisp W-Pleated Crane-Vermilion Washi Ribbons with Origami Dart Arrowheads! ----
  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const rawPts = st.spine.map((s) => s.pos);
    const pts = upsampleCR(fairPts(rawPts, 2), 2);
    const rawN = st.spine.map((s) => s.binormal);
    // Align each beta-strand's broad dyed face consistently toward viewer/outward so strands gleam in Vermilion!
    let avgN: V3 = [0, 0, 0];
    for (const rn of rawN) avgN = vAdd(avgN, rn);
    const midP = rawPts[Math.floor(rawPts.length * 0.5)];
    const preferDir = vNorm(vAdd(vMul(viewZ, 0.75), vMul(vNorm(vSub(midP, motifs.center)), 0.35)));
    const flipN = vDot(avgN, preferDir) < 0 ? -1 : 1;
    const nrms: V3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const u = (i / Math.max(1, pts.length - 1)) * (rawN.length - 1);
      const i0 = Math.floor(u), i1 = Math.min(rawN.length - 1, i0 + 1);
      nrms.push(vMul(vNorm(vLerp(rawN[i0], rawN[i1], u - i0)), flipN));
    }
    addCurvedCreaseRibbon(
      b,
      pts,
      (f) => 1.54 * lodSc * artMul * (0.90 + 0.12 * Math.sin(f * Math.PI)),
      () => 0.64 * lodSc * artMul,
      0, // Iconic Crane Vermilion Washi beta-strands!
      st.entityIdx,
      { normals: nrms, arrowTip: true, wPleat: true },
    );
  }

  // ---- 3. LOOPS: Slender Folded Two-Tone Origami Paper Cords ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(lp.spine.map((s) => s.pos), 2), 1);
    addCurvedCreaseRibbon(
      b,
      pts,
      () => 0.64 * lodSc,
      () => 0.34 * lodSc,
      lp.index % 2 === 0 ? 1 : 0,
      lp.entityIdx,
      { viewZ },
    );
  }

  // ---- 4. DNA & RNA: Architectural W-Pleated Washi Helix Rails + Accordion-Fan Diamond Rungs! ----
  const singleStrandNA = motifs.rails.length === 1;
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  const oS = Math.max(0.92, Math.min(1.36, motifs.radius / 20.0)) * lodSc;

  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    // Double-strand DNA: Strand 0 = Vermilion Washi, Strand 1 = Indigo Asanoha Chiyogami!
    // Single-strand RNA (tRNA): Indigo Asanoha Chiyogami backbone so Vermilion cranes & lotuses pop!
    const railSs = singleStrandNA ? 1 : (ri % 2 === 0 ? 0 : 1);
    addCurvedCreaseRibbon(
      b,
      smoothPts,
      () => 1.54 * oS * artMul,
      () => 0.72 * oS * artMul,
      railSs,
      rail.entityIdx,
      { viewZ, taperEnds: true, wPleat: true },
    );
  }

  const snapRail = (p: V3): V3 => {
    let bestD2 = 18.0, best = p;
    for (const rs of railSnaps) {
      const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
    }
    return best;
  };

  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.68, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      const ssRung = bp.isPurine ? 2 : 1;
      addOrigamiFanBridge(b, pA, pB, bp.normal, bp.binormal, viewZ, 2.05 * oS * tight, 1.12 * oS * tight, ssRung, bp.entityIdx);
    } else {
      // Unpaired RNA base: anchored folded Washi paper stem connecting pA -> bp.pB + miniature folded lotus bud (ZERO floating buds!)
      const stemPts = [pA, vLerp(pA, bp.pB, 0.5), bp.pB];
      addCurvedCreaseRibbon(b, stemPts, () => 0.42 * oS * tight, () => 0.22 * oS * tight, 0, bp.entityIdx, { viewZ });
      const dir = vNorm(vSub(bp.pB, pA));
      const lotusN = vDot(bp.normal, viewZ) < 0 ? vMul(bp.normal, -1) : bp.normal;
      const [uAx, vAx] = basisFromDir(lotusN, dir);
      addOrigamiLotus3D(b, bp.pB, uAx, vAx, lotusN, 1.15 * oS * tight, 0, 2, bp.entityIdx, 5);
    }
  }

  // ---- 5. Senbazuru Gallery Composition: Hero Apex Origami Crane Seated Snugly + Companion Cranes & Lotuses! ----
  const apex = highestMotifPt(motifs, viewY);
  const heroSc = Math.max(3.1, Math.min(6.2, motifs.radius * 0.195)) * artMul;
  const craneYaw = 0.52;
  const cBaseFwd = vNorm(vAdd(vMul(viewX, Math.cos(craneYaw)), vMul(viewZ, Math.sin(craneYaw))));
  const cUp = vNorm(vAdd(vMul(viewY, 0.88), vMul(viewZ, 0.47)));
  const cRight = vNorm(vCross(cUp, cBaseFwd));
  const cFwd = vNorm(vCross(cRight, cUp));
  addOrigamiCrane3D(b, vAdd(apex, vAdd(vMul(viewY, heroSc * 0.16), vMul(viewZ, heroSc * 0.16))), cRight, cUp, cFwd, heroSc, 2, baseEnt);

  // Evenly balanced companion Origami Cranes & 2-Tier Kusudama Lotuses across protein subunits / nucleic arms!
  const anchorR = Math.max(2.2, Math.min(4.0, motifs.radius * 0.115)) * lodSc * artMul;
  const anchors = pickBalancedMacroAnchors(motifs, viewZ, anchorR * 3.1, motifs.hasProtein ? 8 : 5);
  for (let ai = 0; ai < anchors.length; ai++) {
    const an = anchors[ai];
    if (vLen(vSub(an.pos, apex)) < heroSc * 1.55) continue;
    if (ai % 2 === 0) {
      // Sculpted 2-tier Kusudama Lotus Blossom facing gently outward toward camera
      const outN = vNorm(vAdd(vMul(viewZ, 0.72), vMul(vNorm(vSub(an.pos, motifs.center)), 0.48)));
      const [lu, lv] = basisFromDir(outN, viewX);
      addOrigamiLotus3D(b, vAdd(an.pos, vMul(outN, anchorR * 0.30)), lu, lv, outN, anchorR * 0.96, ai % 4 === 0 ? 1 : 0, 2, an.ent, 6);
    } else {
      // Companion soaring Orizuru Paper Crane seated snugly on outer turn!
      const yaw = (ai % 4 === 1 ? -2.36 : 0.64) + (hash1(seed + ai * 17) - 0.5) * 0.24;
      const pBaseFwd = vNorm(vAdd(vMul(viewX, Math.cos(yaw)), vMul(viewZ, Math.sin(yaw))));
      const pUp = vNorm(vAdd(vMul(viewY, 0.94), vMul(viewZ, 0.34)));
      const pRight = vNorm(vCross(pUp, pBaseFwd));
      const pFwd = vNorm(vCross(pRight, pUp));
      const pSc = heroSc * 0.68;
      const outOff = vNorm(vAdd(vSub(an.pos, motifs.center), vMul(viewY, 0.5)));
      addOrigamiCrane3D(b, vAdd(an.pos, vMul(outOff, pSc * 0.22)), pRight, pUp, pFwd, pSc, ai % 3 === 0 ? 1 : 2, an.ent);
    }
  }

  return b.finish();
}
