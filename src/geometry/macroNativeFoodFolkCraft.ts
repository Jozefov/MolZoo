/**
 * Modality-Native 3D Redrawers for Food, Folk, and Craft/Architectural Styles
 * (`dimsum`, `spaghetti`, `kompot`, `slovakfolk`, `cicmany`, `mondrian`, `origami`, `balloon`).
 *
 * Instead of flattening proteins/DNA/RNA into small-molecule proxies, every builder constructs
 * world-space (1:1 Angstrom) 3D geometry directly from `MacroMotifs`:
 *   - Proteins: per-turn alpha-helix motifs, beta-strand / whole beta-sheet architecture, loops
 *   - DNA / RNA: double-helix rails and per-base-pair rungs
 *
 * Atomic coordinates (`mol.coords`) are never mutated.
 */
import type { MeshData } from './moleculeMesh';
export { buildMacroSlovakFolk, buildMacroCicmany } from './macroNativeSlovakHeritage';
import {
  basisFromDir,
  MacroMotifs,
  SpineSample,
  V3,
  vAdd,
  vCross,
  vDot,
  vLen,
  vLerp,
  vMul,
  vNorm,
  vSub,
} from './macroMotifs';

export function hash1(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/** Lightweight mutable MeshData builder with exact MolZoo shader attribute layout. */
export class MacroMeshBuilder {
  P: number[] = [];
  N: number[] = [];
  TG: number[] = [];
  SU: number[] = [];
  IN: number[] = [];
  PH: number[] = [];
  EL: number[] = [];
  RN: number[] = [];
  CT: number[] = [];
  FA: number[] = [];
  IDX: number[] = [];
  private pieceCounter = 1;
  private facetCounter = 1;

  nextPiece(): number {
    return this.pieceCounter++;
  }
  nextFacet(): number {
    return this.facetCounter++;
  }

  pushV(
    pos: V3,
    nrm: V3,
    tan: V3,
    ss: number,
    u: number,
    across: number,
    pid: number,
    entityIdx: number,
    faceY = 1,
    phys: [number, number, number, number] = [0, 0, 0, 0],
    elem: [number, number, number, number] = [0.5, 0.5, 0.5, 0],
    facet = 0,
    runX = u,
  ): number {
    const id = this.P.length / 3;
    this.P.push(pos[0], pos[1], pos[2]);
    this.N.push(nrm[0], nrm[1], nrm[2]);
    this.TG.push(tan[0], tan[1], tan[2]);
    this.SU.push(pid * 10, u, across, ss);
    this.IN.push(entityIdx, pid, faceY, 0);
    this.PH.push(phys[0], phys[1], phys[2], phys[3]);
    this.EL.push(elem[0], elem[1], elem[2], elem[3]);
    this.RN.push(runX, pid);
    this.CT.push(pos[0], pos[1], pos[2]);
    this.FA.push(facet);
    return id;
  }

  recomputeNormals(vStart: number, vCount: number, triStart: number, rings?: number, stride?: number): void {
    for (let i = vStart; i < vStart + vCount; i++) {
      this.N[3 * i] = 0;
      this.N[3 * i + 1] = 0;
      this.N[3 * i + 2] = 0;
    }
    for (let ti = triStart; ti < this.IDX.length; ti += 3) {
      const ia = this.IDX[ti], ib = this.IDX[ti + 1], ic = this.IDX[ti + 2];
      const ax = this.P[3 * ia], ay = this.P[3 * ia + 1], az = this.P[3 * ia + 2];
      const e1x = this.P[3 * ib] - ax, e1y = this.P[3 * ib + 1] - ay, e1z = this.P[3 * ib + 2] - az;
      const e2x = this.P[3 * ic] - ax, e2y = this.P[3 * ic + 1] - ay, e2z = this.P[3 * ic + 2] - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      this.N[3 * ia] += nx; this.N[3 * ia + 1] += ny; this.N[3 * ia + 2] += nz;
      this.N[3 * ib] += nx; this.N[3 * ib + 1] += ny; this.N[3 * ib + 2] += nz;
      this.N[3 * ic] += nx; this.N[3 * ic + 1] += ny; this.N[3 * ic + 2] += nz;
    }
    if (rings && stride && stride > 1) {
      const segs = stride - 1;
      for (let i = 0; i < rings; i++) {
        const a = vStart + i * stride;
        const b = a + segs;
        const sx = this.N[3 * a] + this.N[3 * b];
        const sy = this.N[3 * a + 1] + this.N[3 * b + 1];
        const sz = this.N[3 * a + 2] + this.N[3 * b + 2];
        this.N[3 * a] = sx; this.N[3 * a + 1] = sy; this.N[3 * a + 2] = sz;
        this.N[3 * b] = sx; this.N[3 * b + 1] = sy; this.N[3 * b + 2] = sz;
      }
    }
    for (let i = vStart; i < vStart + vCount; i++) {
      const l = Math.hypot(this.N[3 * i], this.N[3 * i + 1], this.N[3 * i + 2]) || 1;
      this.N[3 * i] /= l; this.N[3 * i + 1] /= l; this.N[3 * i + 2] /= l;
    }
  }

  addTube(
    pts: V3[],
    radiusFn: (f: number, ang: number) => number,
    segs: number,
    ss: number,
    pid: number,
    entityIdx: number,
    opts: {
      elem?: [number, number, number, number];
      acrossFn?: (f: number, ang: number) => number;
      physFn?: (f: number, ang: number, arc: number) => [number, number, number, number];
      runXFn?: (f: number, ang: number, arc: number) => number;
      capEnds?: boolean;
      elliptical?: [number, number];
      hints?: V3[];
    } = {},
  ): void {
    const M = pts.length;
    if (M < 2) return;
    const elem = opts.elem ?? [0.5, 0.5, 0.5, 0];
    const [ex, ey] = opts.elliptical ?? [1, 1];
    const vStart = this.P.length / 3;
    const triStart = this.IDX.length;
    const stride = segs + 1;
    let [uAx, vAx] = basisFromDir(vSub(pts[1], pts[0]), opts.hints?.[0]);
    let arc = 0;

    for (let i = 0; i < M; i++) {
      if (i > 0) arc += vLen(vSub(pts[i], pts[i - 1]));
      const f = i / (M - 1);
      const tan = vNorm(
        i === 0 ? vSub(pts[1], pts[0]) : i === M - 1 ? vSub(pts[M - 1], pts[M - 2]) : vSub(pts[i + 1], pts[i - 1]),
      );
      if (opts.hints?.[i]) {
        const h = opts.hints[i];
        const proj = vSub(h, vMul(tan, vDot(h, tan)));
        if (vLen(proj) > 1e-4) {
          const cand = vNorm(proj);
          uAx = vDot(cand, uAx) < 0 ? vMul(cand, -1) : cand;
          vAx = vNorm(vCross(tan, uAx));
        }
      } else {
        const proj = vSub(uAx, vMul(tan, vDot(uAx, tan)));
        if (vLen(proj) > 1e-4) {
          uAx = vNorm(proj);
          vAx = vNorm(vCross(tan, uAx));
        } else {
          [uAx, vAx] = basisFromDir(tan);
        }
      }
      const isCap = !!opts.capEnds && (i === 0 || i === M - 1);
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const r = isCap ? 0.015 : Math.max(0.01, radiusFn(f, ang));
        const offset = vAdd(vMul(uAx, ca * r * ex), vMul(vAx, sa * r * ey));
        const nrm = vNorm(vAdd(vMul(uAx, ca / Math.max(0.15, ex)), vMul(vAx, sa / Math.max(0.15, ey))));
        const pos = vAdd(pts[i], offset);
        const across = opts.acrossFn ? opts.acrossFn(f, ang) : j / segs;
        const phys = opts.physFn ? opts.physFn(f, ang, arc) : ([arc, (j / segs - 0.5) * 2, f, 0] as [number, number, number, number]);
        const runX = opts.runXFn ? opts.runXFn(f, ang, arc) : arc;
        this.pushV(pos, nrm, tan, ss, f, across, pid, entityIdx, 1, phys, elem, 0, runX);
      }
    }
    for (let i = 0; i < M - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a = vStart + i * stride + j;
        this.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    this.recomputeNormals(vStart, M * stride, triStart, M, stride);
  }

  /** Emit a surface of revolution around `(ctr, uAx, vAx, wAx)` given `[(r, z, ao, aux), ...]`. */
  addLathe(
    ctr: V3,
    uAx: V3,
    vAx: V3,
    wAx: V3,
    prof: [number, number, number, number][],
    segs: number,
    ss: number,
    pid: number,
    entityIdx: number,
    elem: [number, number, number, number] = [0, 0, 0, 0],
    radialMod?: (ang: number, pf: number) => number,
    physOverride?: (ang: number, pf: number, r: number, z: number) => [number, number, number, number],
  ): void {
    const M = prof.length;
    const stride = segs + 1;
    const vStart = this.P.length / 3;
    const triStart = this.IDX.length;
    for (let i = 0; i < M; i++) {
      const pf = i / Math.max(1, M - 1);
      const [r0, z0, ao, aux] = prof[i];
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const mod = radialMod ? radialMod(ang, pf) : 1.0;
        const r = Math.max(0.002, r0 * mod);
        const radial = vAdd(vMul(uAx, ca), vMul(vAx, sa));
        const pos = vAdd(ctr, vAdd(vMul(radial, r), vMul(wAx, z0)));
        const tan = vAdd(vMul(uAx, -sa), vMul(vAx, ca));
        const phys = physOverride
          ? physOverride(ang, pf, r, z0)
          : ([ao, aux, pf, j / segs] as [number, number, number, number]);
        this.pushV(pos, radial, tan, ss, pf, j / segs, pid, entityIdx, 1, phys, elem);
      }
    }
    for (let i = 0; i < M - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a = vStart + i * stride + j;
        this.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    this.recomputeNormals(vStart, M * stride, triStart, M, stride);
  }

  /** Emit a crisp oriented 3D box (hard faceted normals) centered at `ctr` with half-extents `(hx, hy, hz)`. */
  addBox(
    ctr: V3,
    uAx: V3,
    vAx: V3,
    wAx: V3,
    hx: number,
    hy: number,
    hz: number,
    ss: number,
    pid: number,
    entityIdx: number,
    across: number,
    elem: [number, number, number, number] = [0.5, 0.5, 0.5, 0],
  ): void {
    const corner = (sx: number, sy: number, sz: number): V3 =>
      vAdd(ctr, vAdd(vMul(uAx, sx * hx), vAdd(vMul(vAx, sy * hy), vMul(wAx, sz * hz))));
    const faces: { pts: V3[]; nrm: V3; tan: V3; faceY: number }[] = [
      { pts: [corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)], nrm: wAx, tan: uAx, faceY: 1 },
      { pts: [corner(1, -1, -1), corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1)], nrm: vMul(wAx, -1), tan: vMul(uAx, -1), faceY: 1 },
      { pts: [corner(1, -1, 1), corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1)], nrm: uAx, tan: vMul(wAx, -1), faceY: 0 },
      { pts: [corner(-1, -1, -1), corner(-1, -1, 1), corner(-1, 1, 1), corner(-1, 1, -1)], nrm: vMul(uAx, -1), tan: wAx, faceY: 0 },
      { pts: [corner(-1, 1, 1), corner(1, 1, 1), corner(1, 1, -1), corner(-1, 1, -1)], nrm: vAx, tan: uAx, faceY: 0 },
      { pts: [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)], nrm: vMul(vAx, -1), tan: uAx, faceY: 0 },
    ];
    const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const f of faces) {
      const fid = this.nextFacet();
      const base = this.P.length / 3;
      for (let k = 0; k < 4; k++) {
        this.pushV(f.pts[k], f.nrm, f.tan, ss, uvs[k][0], across, pid, entityIdx, f.faceY, [uvs[k][0] * hx * 2, uvs[k][1] * hy * 2, 0, 0], elem, fid);
      }
      this.IDX.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  /** Emit a double-sided flat faceted quad (for origami paper folds, petals, and plaques). */
  addPaperQuad(
    p0: V3,
    p1: V3,
    p2: V3,
    p3: V3,
    ss: number,
    pid: number,
    entityIdx: number,
    across: number,
    backOffset = 0.06,
    elem: [number, number, number, number] = [0.5, 0.5, 0.5, 0],
  ): void {
    const nrm = vNorm(vCross(vSub(p1, p0), vSub(p2, p0)));
    const tan = vNorm(vSub(p1, p0));
    const fidF = this.nextFacet();
    const bF = this.P.length / 3;
    const pts = [p0, p1, p2, p3];
    const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let k = 0; k < 4; k++) {
      this.pushV(pts[k], nrm, tan, ss, uvs[k][0], across, pid, entityIdx, 1, [uvs[k][0], uvs[k][1], 0, 0], elem, fidF);
    }
    this.IDX.push(bF, bF + 1, bF + 2, bF, bF + 2, bF + 3);

    const fidB = this.nextFacet();
    const bB = this.P.length / 3;
    const invN = vMul(nrm, -1);
    const off = vMul(invN, backOffset);
    for (let k = 0; k < 4; k++) {
      this.pushV(vAdd(pts[k], off), invN, tan, ss, uvs[k][0], across, pid, entityIdx, -1, [uvs[k][0], uvs[k][1], 0, 0], elem, fidB);
    }
    this.IDX.push(bB, bB + 2, bB + 1, bB, bB + 3, bB + 2);
  }

  /** Emit a small sphere (for meatballs, cherries, crab roe, berries, dots). */
  addSphere(
    ctr: V3,
    radius: number,
    lat: number,
    lon: number,
    ss: number,
    pid: number,
    entityIdx: number,
    elem: [number, number, number, number] = [0, 0, 0, 0],
    bumpFn?: (x: number, y: number, z: number) => number,
  ): void {
    const vStart = this.P.length / 3;
    const triStart = this.IDX.length;
    const stride = lon + 1;
    for (let i = 0; i <= lat; i++) {
      const v = i / lat;
      const phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= lon; j++) {
        const u = j / lon;
        const th = u * Math.PI * 2;
        const dx = sp * Math.cos(th), dy = cp, dz = sp * Math.sin(th);
        const r = radius * (bumpFn ? bumpFn(dx, dy, dz) : 1.0);
        const pos: V3 = [ctr[0] + dx * r, ctr[1] + dy * r, ctr[2] + dz * r];
        const tan: V3 = [-Math.sin(th), 0, Math.cos(th)];
        this.pushV(pos, [dx, dy, dz], tan, ss, v, u, pid, entityIdx, 1, [0.3 + 0.4 * v, 0.2, v, u], elem);
      }
    }
    for (let i = 0; i < lat; i++) {
      for (let j = 0; j < lon; j++) {
        const a = vStart + i * stride + j;
        this.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    if (bumpFn) this.recomputeNormals(vStart, (lat + 1) * stride, triStart, lat + 1, stride);
  }

  /** Emit a sculpted 3D cupped leaf/petal along `(origin, dir, up, side)`. */
  addLeaf(
    origin: V3,
    dir: V3,
    up: V3,
    length: number,
    width: number,
    cup: number,
    ss: number,
    pid: number,
    entityIdx: number,
    elem: [number, number, number, number] = [0, 0, 0, 0],
  ): void {
    const fwd = vNorm(dir);
    const side = vNorm(vCross(fwd, up));
    const nUp = vNorm(vCross(side, fwd));
    const rows = 10;
    const cols = 8;
    const vStart = this.P.length / 3;
    const triStart = this.IDX.length;
    for (let i = 0; i <= rows; i++) {
      const f = i / rows;
      const w = width * Math.sin(Math.pow(f, 0.72) * Math.PI);
      const arch = Math.sin(f * Math.PI) * length * 0.14;
      for (let j = 0; j <= cols; j++) {
        const s = (j / cols) * 2 - 1;
        const cOff = (1 - s * s) * cup * w;
        const pos = vAdd(
          origin,
          vAdd(vMul(fwd, f * length), vAdd(vMul(side, s * w), vMul(nUp, arch - cOff))),
        );
        this.pushV(pos, nUp, fwd, ss, f, j / cols, pid, entityIdx, 1, [f, Math.abs(s), 0.3, 0], elem);
      }
    }
    const stride = cols + 1;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = vStart + i * stride + j;
        this.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    this.recomputeNormals(vStart, (rows + 1) * stride, triStart);
  }

  finish(): MeshData {
    return {
      positions: new Float32Array(this.P),
      normals: new Float32Array(this.N),
      tangents: new Float32Array(this.TG),
      surf: new Float32Array(this.SU),
      info: new Float32Array(this.IN),
      phys: new Float32Array(this.PH),
      elem: new Float32Array(this.EL),
      run: new Float32Array(this.RN),
      centers: new Float32Array(this.CT),
      facet: new Float32Array(this.FA),
      indices: new Uint32Array(this.IDX),
      vertexCount: this.P.length / 3,
    };
  }
}

// =========================================================================
// 1. DIM SUM: Stacked jumbo per-helix-turn dumplings + circular bamboo steamer baskets on DNA & beta-sheets!
// =========================================================================
/** Smooth C2 Catmull-Rom curve subdivision so spaghetti strands & bamboo canes are silky (zero 90s kinks!). */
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

// =========================================================================
// 1. DIM SUM: Photorealistic Cantonese Steamer Baskets (white perforated
//    parchment liner + woven bamboo double-band rim + 36-seg hand-pleated
//    Xiao Long Bao, Siu Mai with crab-roe clusters, Har Gow, Jade Spinach,
//    Char Siu Bao & Dan Tat egg tarts) + silky bamboo canes & porcelain saucers!
// =========================================================================
export function buildMacroDimSum(motifs: MacroMotifs, seed: number, frameAxes?: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const segs = motifs.lod < 0.55 ? 24 : 36;
  const mS = Math.max(0.88, Math.min(1.36, motifs.radius / 18.0));
  const basketR = Math.max(3.35, Math.min(5.6, motifs.radius * 0.195));
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];
  const viewX: V3 = frameAxes ? vNorm(frameAxes[0]) : [1, 0, 0];
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];

  // Helper: smooth radial disc (`ss = 5` perforated steamer parchment or `ss = 3` glossy Dan Tat egg custard mirror!)
  const addDisc = (
    ctr: V3, uAx: V3, vAx: V3, wAx: V3, R: number, dome: number, dSegs: number, rings: number,
    ss: number, entIdx: number, elemBase: [number, number, number, number],
  ) => {
    const pid = b.nextPiece();
    const stride = dSegs + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    for (let i = 0; i <= rings; i++) {
      const rf = i / rings;
      for (let j = 0; j <= dSegs; j++) {
        const ang = ((j % dSegs) / dSegs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rad = vAdd(vMul(uAx, ca), vMul(vAx, sa));
        const pos = vAdd(ctr, vAdd(vMul(rad, Math.max(0.002, R * rf)), vMul(wAx, dome * (1 - rf * rf))));
        b.pushV(pos, wAx, rad, ss, rf, j / dSegs, pid, entIdx, 1, [0.32 * rf * rf, 0.5, 0, 0], [elemBase[0], ca * rf, sa * rf, elemBase[3]]);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < dSegs; j++) {
      const a0 = vStart + i * stride + j;
      b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    b.recomputeNormals(vStart, (rings + 1) * stride, triStart, rings + 1, stride);
  };

  // Helper: emit ONE silky high-res (12-station x 36-seg!) sculpted Cantonese dim sum piece!
  const addDumpling = (pos: V3, uAx: V3, vAx: V3, up: V3, R: number, kind: number, entIdx: number) => {
    const pid = b.nextPiece();
    const k = ((kind % 6) + 6) % 6;
    if (k === 0) {
      // Xiao Long Bao: 16-pleat silky translucent spiral soup dumpling with pinched top crown!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 12; s++) {
        const pf = s / 12;
        const r = pf < 0.08 ? 0.04 + pf * 8.5 : pf < 0.72 ? Math.sin(Math.pow(pf, 0.78) * Math.PI * 0.92) * 1.06 : 0.42 * (1 - (pf - 0.72) / 0.28) + 0.04;
        const z = (-0.42 + pf * 1.32) * R;
        prof.push([Math.max(0.02, r) * R, z, 0.48 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [0, 0, 0, 0], (ang, pf) =>
        1 + 0.085 * Math.sin(ang * 16 + pf * 3.4) * Math.sin(pf * Math.PI),
      );
    } else if (k === 1) {
      // Siu Mai: delicate pleated golden wrapper cup + savory pork filling (fType=0) + glistening orange crab-roe pearl cluster (fType=1)!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 10; s++) {
        const pf = s / 10;
        const r = pf === 0 ? 0.04 : 0.78 + 0.22 * Math.sin(pf * Math.PI * 0.85) + 0.06 * pf;
        prof.push([r * R, (-0.48 + pf * 1.04) * R, 0.42 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [1, 0, 0, 0], (ang, pf) =>
        1 + 0.095 * Math.sin(ang * 14) * Math.pow(pf, 0.65),
      );
      // Savory golden-pink minced pork & shrimp top (`ss=3, fType=0`)
      addDisc(vAdd(pos, vMul(up, 0.50 * R)), uAx, vAx, up, 0.82 * R, 0.14 * R, 20, 4, 3, entIdx, [0, 0, 0, 0]);
      // Cluster of 7 glistening translucent orange tobiko/crab-roe pearls (`ss=3, fType=1`)!
      for (let rIdx = 0; rIdx < 7; rIdx++) {
        const ra = (rIdx / 6) * Math.PI * 2;
        const rr = rIdx === 0 ? 0 : 0.24 * R;
        const rPos = vAdd(pos, vAdd(vAdd(vMul(uAx, Math.cos(ra) * rr), vMul(vAx, Math.sin(ra) * rr)), vMul(up, (rIdx === 0 ? 0.66 : 0.61) * R)));
        b.addSphere(rPos, 0.14 * R, 8, 12, 3, b.nextPiece(), entIdx, [1, 0, 0, 0]);
      }
    } else if (k === 2) {
      // Jade Spinach Dumpling: silky emerald translucent crescent bun with 12 pleated ribs!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 10; s++) {
        const pf = s / 10;
        const r = Math.sin(Math.pow(pf, 0.68) * Math.PI) * 1.04;
        prof.push([Math.max(0.03, r) * R, (-0.38 + pf * 1.12) * R, 0.42 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [2, 0, 0, 0], (ang, pf) =>
        (1 + 0.20 * Math.cos(ang * 2)) * (1 + 0.07 * Math.sin(ang * 12) * Math.sin(pf * Math.PI)),
      );
    } else if (k === 3) {
      // Char Siu Bao: pillowy snow-white steamed bun with 3-petal split crown revealing crimson-mahogany BBQ pork (`fType=2`)!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 11; s++) {
        const pf = s / 11;
        const r = pf < 0.86 ? Math.sin(Math.pow(pf, 0.65) * Math.PI * 0.94) * 1.08 : 0.44;
        prof.push([Math.max(0.03, r) * R, (-0.42 + pf * 1.18) * R, 0.36 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [3, 0, 0, 0], (ang, pf) =>
        1 + 0.13 * Math.sin(ang * 3) * Math.pow(pf, 1.8),
      );
      b.addSphere(vAdd(pos, vMul(up, 0.56 * R)), 0.38 * R, 10, 16, 3, b.nextPiece(), entIdx, [2, 0, 0, 0]);
    } else if (k === 4) {
      // Har Gow: pearlescent crystal shrimp dumpling with 12 crisp fan pleats!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 10; s++) {
        const pf = s / 10;
        const r = Math.sin(Math.pow(pf, 0.72) * Math.PI) * 1.04;
        prof.push([Math.max(0.03, r) * R, (-0.36 + pf * 1.08) * R, 0.44 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [4, 0, 0, 0], (ang, pf) =>
        (1 + 0.18 * Math.sin(ang * 2)) * (1 + 0.08 * Math.sin(ang * 12) * Math.sin(pf * Math.PI)),
      );
    } else {
      // Dan Tat: fluted 18-ridge golden puff-pastry tart shell + silky caramelized egg custard mirror (`ss=3, fType=3`)!
      const prof: [number, number, number, number][] = [];
      for (let s = 0; s <= 8; s++) {
        const pf = s / 8;
        const r = pf === 0 ? 0.04 : 0.76 + 0.28 * pf;
        prof.push([r * R, (-0.38 + pf * 0.78) * R, 0.38 * (1 - pf), pf]);
      }
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [6, 0, 0, 0], (ang, pf) =>
        1 + 0.065 * Math.sin(ang * 18) * pf,
      );
      addDisc(vAdd(pos, vMul(up, 0.34 * R)), uAx, vAx, up, 0.90 * R, 0.06 * R, 24, 5, 3, entIdx, [3, 0, 0, 0]);
    }
  };

  // Helper: authentic woven bamboo steamer basket with double-banded rattan rim + perforated white parchment liner (`ss=5`) + 4 tidy bite-sized dumplings!
  const addSteamerBasket = (ctr: V3, faceDir: V3, R: number, baseKind: number, entIdx: number) => {
    const wAx = vNorm(faceDir);
    const [uAx, vAx] = basisFromDir(wAx);
    const wallH = R * 0.38;
    // Double-banded woven bamboo rim (`ss = 0`)
    const rimProf: [number, number, number, number][] = [
      [0.05 * R, -wallH * 0.78, 0.45, 0],
      [0.92 * R, -wallH * 0.78, 0.40, 0.12],
      [1.06 * R, -wallH * 0.70, 0.25, 0.22],
      [1.09 * R, -wallH * 0.20, 0.18, 0.45],
      [1.06 * R,  wallH * 0.20, 0.18, 0.62],
      [1.10 * R,  wallH * 0.65, 0.15, 0.80],
      [1.02 * R,  wallH * 0.78, 0.12, 0.88],
      [0.92 * R,  wallH * 0.76, 0.24, 0.93],
      [0.90 * R, -wallH * 0.32, 0.52, 1.0],
    ];
    b.addLathe(ctr, uAx, vAx, wAx, rimProf, segs, 0, b.nextPiece(), entIdx, [0, 0, 0, 0]);
    // Authentic crinkled white perforated parchment steamer liner disc (`ss = 5`!)
    addDisc(vAdd(ctr, vMul(wAx, -wallH * 0.24)), uAx, vAx, wAx, R * 0.89, 0.02 * R, 24, 5, 5, entIdx, [0, 0, 0, 0]);
    // 4 neatly arranged, distinct bite-sized dumplings nestled cleanly inside the parchment liner!
    const isFour = baseKind % 2 === 0;
    const count = isFour ? 4 : 3;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + baseKind * 0.6;
      const off = vAdd(vMul(uAx, Math.cos(a) * R * (isFour ? 0.44 : 0.40)), vMul(vAx, Math.sin(a) * R * (isFour ? 0.44 : 0.40)));
      const dPos = vAdd(ctr, vAdd(off, vMul(wAx, wallH * 0.08)));
      addDumpling(dPos, uAx, vAx, wAx, R * (isFour ? 0.34 : 0.39), baseKind + (k % 2 === 0 ? 0 : 1), entIdx);
    }
  };

  // Helper: small glazed Cantonese Ming porcelain soy/chili saucer (`ss = 4`)
  const addPorcelainSaucer = (ctr: V3, faceDir: V3, R: number, entIdx: number) => {
    const wAx = vNorm(faceDir);
    const [uAx, vAx] = basisFromDir(wAx);
    const prof: [number, number, number, number][] = [
      [0.04 * R, -0.22 * R, 0.35, 0],
      [0.62 * R, -0.22 * R, 0.25, 0.3],
      [1.00 * R,  0.14 * R, 0.12, 0.85],
      [0.92 * R,  0.18 * R, 0.14, 0.95],
      [0.58 * R, -0.10 * R, 0.30, 1.0],
    ];
    b.addLathe(ctr, uAx, vAx, wAx, prof, 24, 4, b.nextPiece(), entIdx, [0, 0, 0, 0]);
    // Glossy soy/chili glaze pool (`ss = 3, fType = 2`)
    addDisc(vAdd(ctr, vMul(wAx, -0.02 * R)), uAx, vAx, wAx, 0.68 * R, 0.02 * R, 18, 3, 3, entIdx, [2, 0, 0, 0]);
  };

  // ---- PROTEINS: Silky Catmull-Rom bamboo canes + camera-facing parchment-lined steamer baskets! ----
  const placedBaskets: V3[] = [];
  const tryBasket = (pos: V3, face: V3, R: number, kind: number, entIdx: number, minGap = R * 1.95) => {
    if (placedBaskets.some((q) => vLen(vSub(q, pos)) < minGap)) return false;
    placedBaskets.push(pos);
    addSteamerBasket(pos, face, R, kind, entIdx);
    return true;
  };

  for (const hx of motifs.helices) {
    const smoothHx = smoothCatmull(hx.spine.map((s) => s.pos), 2);
    b.addTube(smoothHx, (f) => 0.72 * mS * (1 + 0.10 * Math.pow(Math.sin(f * Math.PI * 5), 8)), 14, 0, b.nextPiece(), hx.entityIdx, {
      capEnds: true, elem: [0, 0, 0, 0], physFn: (f, ang) => [0.12 + 0.10 * Math.max(0, -Math.sin(ang)), 0, f, 0],
    });
    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    const face = vNorm(vAdd(vMul(viewZ, 1.8), vMul(midT.radial, 0.35)));
    if (!tryBasket(vAdd(hx.center, vMul(viewZ, 0.95 * mS)), face, basketR * 0.94, hx.index + seed, hx.entityIdx, basketR * 1.72)) {
      addPorcelainSaucer(vAdd(midT.caPos, vMul(midT.radial, 1.2 * mS)), face, basketR * 0.42, hx.entityIdx);
    }
  }
  for (const st of motifs.strands) {
    const pts = smoothCatmull(st.spine.map((s) => s.pos), 2);
    b.addTube(pts, () => 0.88 * mS, 12, 0, b.nextPiece(), st.entityIdx, {
      elliptical: [1.50, 0.34], capEnds: true, elem: [0, 0, 0, 0], physFn: (f, ang) => [0.14 + 0.08 * Math.max(0, -Math.sin(ang)), 0, f, 0],
    });
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    const face = vNorm(vAdd(outN, vMul(viewZ, 1.75)));
    tryBasket(vAdd(sh.center, vMul(face, 1.4 * mS)), face, basketR * 1.05, sh.sheetId * 2 + seed, sh.entityIdx, basketR * 1.70);
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const smoothLp = smoothCatmull(lp.spine.map((s) => s.pos), 2);
    b.addTube(smoothLp, () => 0.44 * mS, 10, 1, b.nextPiece(), lp.entityIdx, {
      elem: [1, 0, 0, 0], capEnds: true, physFn: (f) => [0.12, 0, f, 0],
    });
    if (lp.length > 14 && lp.index % 2 === 0) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      addPorcelainSaucer(vAdd(sp.pos, vMul(viewZ, 0.6 * mS)), viewZ, basketR * 0.40, lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Silky Catmull-Rom bamboo rails with realistic internodes + parchment-lined steamer baskets! ----
  for (const rl of motifs.rails) {
    const smoothRail = smoothCatmull(rl.spine.map((s) => s.pos), 2);
    b.addTube(smoothRail, (f) => 0.74 * mS * (1 + 0.12 * Math.pow(Math.sin(f * Math.PI * 8), 10)), 16, 0, b.nextPiece(), rl.entityIdx, {
      capEnds: true, elem: [0, 0, 0, 0], physFn: (f, ang) => [0.12 + 0.10 * Math.max(0, -Math.sin(ang)), 0, f, 0],
    });
  }
  const bpStride = motifs.basePairs.length > 56 ? 2 : 1;
  const nBaskets = Math.min(5, Math.max(3, Math.round(motifs.basePairs.length / 3.5)));
  const basketIdxs = new Set<number>();
  if (motifs.basePairs.length > 0) {
    for (let k = 0; k < nBaskets; k++) {
      basketIdxs.add(Math.min(motifs.basePairs.length - 1, Math.floor(((k + 0.5) / nBaskets) * motifs.basePairs.length)));
    }
  }
  for (let i = 0; i < motifs.basePairs.length; i += bpStride) {
    const bp = motifs.basePairs[i];
    // Sleek lacquered rosewood chopstick rung (`ss = 1`, `elem[0] = 1`)
    b.addTube([bp.pA, bp.pB], () => 0.28 * mS, 10, 1, b.nextPiece(), bp.entityIdx, {
      elem: [1, 0, 0, 0], physFn: (f) => [0.10, 0, f, 0],
    });
    if (basketIdxs.has(i)) {
      const face = vNorm(vAdd(vMul(viewZ, 1.85), vAdd(vMul(bp.normal, 0.30), vMul(viewY, 0.12))));
      tryBasket(vAdd(bp.mid, vMul(viewZ, 1.15 * mS)), face, basketR * 0.96, i + seed, bp.entityIdx, basketR * 1.65);
    } else if (i % 3 === 0) {
      addPorcelainSaucer(vAdd(bp.mid, vMul(viewZ, 0.45 * mS)), viewZ, basketR * 0.38, bp.entityIdx);
    }
  }
  void viewX;

  const res = b.finish();
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  for (let i = 0; i < res.vertexCount; i++) res.info[4 * i] = baseEnt;
  return res;
}

// =========================================================================
// 2. SPAGHETTI: 1:1 photorealistic Italian trattoria rebuild matching
//    small-molecule `spaghettiMesh.ts`! Gleaming al-dente golden semolina
//    noodle bundles glistening with tomato-oil emulsion (`elem.x = sauceProx`,
//    clean `ao` in `phys.x`), craggy 20x28 pan-seared beef meatballs with
//    `searMask` + 14x26 scalloped ladled marinara caps, seamless lathe
//    viscous dripping teardrops, 12x10 cupped & quilted camera-facing
//    Genovese sweet basil leaves, roasted cherry tomatoes, and grated Parmesan!
// =========================================================================
export function buildMacroSpaghetti(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
): MeshData {
  const b = new MacroMeshBuilder();
  const viewX = vNorm(frameAxes[0]);
  const viewY = vNorm(frameAxes[1]);
  const viewZ = vNorm(frameAxes[2]);
  const grav = vMul(viewY, -1);
  const mS = Math.max(0.86, Math.min(1.36, motifs.radius / 18.0));
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // -------------------------------------------------------------------------
  // 1) Plan well-spaced Meatball & Marinara Sauce Pool hubs FIRST so every
  //    al-dente spaghetti noodle strand receives authentic proximity-based
  //    tomato-oil emulsion & marinara sheen (`elem.x = sauceProx`)!
  // -------------------------------------------------------------------------
  interface MacroMeatball {
    pos: V3;
    R: number;
    entIdx: number;
    salt: number;
  }
  const meatballs: MacroMeatball[] = [];
  const tryMeatball = (pos: V3, R: number, entIdx: number, salt: number, minGap = R * 1.92) => {
    if (meatballs.some((m) => vLen(vSub(m.pos, pos)) < Math.max(minGap, (m.R + R) * 1.02))) return false;
    meatballs.push({ pos, R, entIdx, salt });
    return true;
  };

  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    const p = vAdd(sh.center, vAdd(vMul(outN, 1.35 * mS), vMul(viewZ, 0.75 * mS)));
    tryMeatball(p, 2.35 * mS, sh.entityIdx, sh.sheetId * 37 + seed);
  }
  for (const hx of motifs.helices) {
    if (hx.turns.length === 0) continue;
    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    const p = vAdd(midT.axisPos, vAdd(vMul(midT.radial, midT.radius * 0.72), vMul(viewZ, 0.65 * mS)));
    tryMeatball(p, 2.18 * mS, hx.entityIdx, hx.index * 43 + seed);
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  const nDnaMeatballs = Math.min(7, Math.max(3, Math.round(motifs.basePairs.length / 3.2)));
  const dnaMbSet = new Set<number>();
  if (motifs.basePairs.length > 0) {
    for (let k = 0; k < nDnaMeatballs; k++) {
      dnaMbSet.add(Math.min(motifs.basePairs.length - 1, Math.floor(((k + 0.5) / nDnaMeatballs) * motifs.basePairs.length)));
    }
  }
  for (const bi of dnaMbSet) {
    const bp = motifs.basePairs[bi];
    const p = vAdd(bp.mid, vMul(viewZ, 0.55 * mS));
    tryMeatball(p, (bp.isPaired ? 2.12 : 1.65) * mS, bp.entityIdx, bi * 31 + seed, 3.2 * mS);
  }

  const sauceAt = (p: V3): number => {
    let best = 0.14; // gentle golden olive-oil tomato sheen everywhere
    for (const mb of meatballs) {
      const d = vLen(vSub(p, mb.pos)) / Math.max(0.8, mb.R * 2.35);
      if (d < 1.0) {
        const s = Math.pow(1.0 - d, 1.35) * 0.94;
        if (s > best) best = s;
      }
    }
    return Math.min(1.0, best);
  };

  // -------------------------------------------------------------------------
  // 2) Authentic 1:1 `spaghettiMesh.ts` Geometry Primitives
  // -------------------------------------------------------------------------

  /** Rounded hemispherical-capped glossy al-dente semolina noodle (`ss = 0`, real `ao` & `sauceProx`!). */
  const addNoodleTube = (pts: V3[], radius: number, segs: number, entIdx: number) => {
    const M = pts.length;
    if (M < 2) return;
    const pid = b.nextPiece();
    const fullPts: V3[] = [];
    const fullR: number[] = [];
    const fullF: number[] = [];
    const t0 = vNorm(vSub(pts[1], pts[0]));
    fullPts.push(vSub(pts[0], vMul(t0, radius * 0.85))); fullR.push(radius * 0.14); fullF.push(0);
    fullPts.push(vSub(pts[0], vMul(t0, radius * 0.30))); fullR.push(radius * 0.84); fullF.push(0.01);
    for (let i = 0; i < M; i++) {
      fullPts.push(pts[i]);
      fullR.push(radius);
      fullF.push(i / Math.max(1, M - 1));
    }
    const t1 = vNorm(vSub(pts[M - 1], pts[M - 2]));
    fullPts.push(vAdd(pts[M - 1], vMul(t1, radius * 0.30))); fullR.push(radius * 0.84); fullF.push(0.99);
    fullPts.push(vAdd(pts[M - 1], vMul(t1, radius * 0.85))); fullR.push(radius * 0.14); fullF.push(1);

    const K = fullPts.length;
    const stride = segs + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    let [uAx, vAx] = basisFromDir(vSub(fullPts[1], fullPts[0]));

    for (let i = 0; i < K; i++) {
      const prev = fullPts[Math.max(0, i - 1)];
      const nxt = fullPts[Math.min(K - 1, i + 1)];
      const tan = vNorm(vSub(nxt, prev));
      const proj = vSub(uAx, vMul(tan, vDot(uAx, tan)));
      if (vLen(proj) > 1e-4) {
        uAx = vNorm(proj);
        vAx = vNorm(vCross(tan, uAx));
      } else {
        [uAx, vAx] = basisFromDir(tan);
      }
      const r = fullR[i];
      const f = fullF[i];
      const baseSauce = sauceAt(fullPts[i]);
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const pos = vAdd(fullPts[i], vMul(radial, r));
        const upBias = 0.5 + 0.5 * vDot(radial, viewY);
        const sauce = Math.min(1, baseSauce * (0.78 + 0.42 * upBias));
        const ao = Math.max(0, -vDot(radial, viewY) * 0.22);
        b.pushV(pos, radial, tan, 0, f, j / segs, pid, entIdx, 1, [ao, sauce, f, j / segs], [sauce, upBias, 0, 0], 0, f);
      }
    }
    for (let i = 0; i < K - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a0 = vStart + i * stride + j;
        b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    b.recomputeNormals(vStart, K * stride, triStart, K, stride);
  };

  /** Organic chunky glossy marinara sauce glob (`ss = 2`, clean AO!) nestled on noodle intersections. */
  const addSauceGlob = (ctr: V3, rx: number, ry: number, rz: number, sd: number, entIdx: number) => {
    const pid = b.nextPiece();
    const LA = 10, LO = 16;
    const stride = LO + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    for (let i = 0; i <= LA; i++) {
      const phi = (i / LA) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const th = ((j % LO) / LO) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const w = 1.0 + 0.16 * Math.sin(th * 3 + phi * 4 + sd) + 0.08 * Math.cos(th * 5 - sd);
        const pos = vAdd(ctr, vAdd(vAdd(vMul(viewX, sp * ct * rx * w), vMul(viewZ, sp * st * rz * w)), vMul(viewY, cp * ry * w)));
        const nrm = vNorm(vAdd(vAdd(vMul(viewX, sp * ct), vMul(viewZ, sp * st)), vMul(viewY, cp)));
        b.pushV(pos, nrm, viewX, 2, i / LA, j / LO, pid, entIdx, 1, [Math.max(0, -cp * 0.24), 0, i / LA, j / LO], [0, 0.42, 0, 0]);
      }
    }
    for (let i = 0; i < LA; i++) {
      for (let j = 0; j < LO; j++) {
        const a0 = vStart + i * stride + j;
        b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    b.recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);
  };

  /** Seamless lathe viscous gravity-pulled marinara drip + detached falling teardrop pearl (`ss = 2`)! */
  const addSauceDrip = (origin: V3, dripLen: number, neckR: number, withDrop: boolean, seedOff: number, entIdx: number) => {
    const [uAx, vAx, wAx] = basisFromDir(grav, viewX); // +wAx points straight DOWN
    const prof: [number, number, number, number][] = [
      [0.006, -neckR * 1.45, 0.28, 0],
      [neckR * 1.15, -neckR * 1.15, 0.22, 0],
      [neckR * 1.65, -neckR * 0.35, 0.16, 0],
      [neckR * 1.38, dripLen * 0.12, 0.14, 0],
      [neckR * 0.72, dripLen * 0.34, 0.10, 0],
      [neckR * 0.44, dripLen * 0.56, 0.08, 0],
      [neckR * 0.66, dripLen * 0.72, 0.08, 0],
      [neckR * 1.18, dripLen * 0.86, 0.06, 0],
      [neckR * 0.96, dripLen * 0.95, 0.10, 0],
      [neckR * 0.46, dripLen * 0.99, 0.16, 0],
      [0.006, dripLen * 1.01, 0.22, 0],
    ];
    b.addLathe(origin, uAx, vAx, wAx, prof, 14, 2, b.nextPiece(), entIdx, [0, 1, 0, 0],
      (ang, pf) => 1.0 + 0.08 * Math.sin(ang * 3 + seedOff) * Math.sin(pf * Math.PI));
    if (withDrop) {
      const gap = dripLen + neckR * (2.5 + 1.8 * hash1(seedOff * 37 + seed));
      const dropR = neckR * (1.02 + 0.28 * hash1(seedOff * 53 + seed));
      const dropCtr = vAdd(origin, vMul(grav, gap));
      const dProf: [number, number, number, number][] = [
        [0.004, -dropR * 1.65, 0.12, 0],
        [dropR * 0.38, -dropR * 1.05, 0.10, 0],
        [dropR * 0.86, -dropR * 0.30, 0.06, 0],
        [dropR * 1.04, dropR * 0.25, 0.06, 0],
        [dropR * 0.80, dropR * 0.76, 0.12, 0],
        [0.004, dropR * 1.02, 0.20, 0],
      ];
      b.addLathe(dropCtr, uAx, vAx, wAx, dProf, 14, 2, b.nextPiece(), entIdx, [0, 1, 0, 0]);
    }
  };

  /** Lush 12x10 cupped & quilted camera-facing Genovese Sweet Basil Leaf (`ss = 3`, true midrib in `elem.x`!) */
  const addBasilLeaf = (stemBase: V3, leafDir: V3, faceNormal: V3, leafLen: number, leafW: number, entIdx: number) => {
    const pid = b.nextPiece();
    const wL = vNorm(leafDir);
    let uL = vCross(faceNormal, wL);
    if (vLen(uL) < 1e-4) uL = vCross(viewY, wL);
    if (vLen(uL) < 1e-4) uL = vCross(viewX, wL);
    uL = vNorm(uL);
    const vL = vNorm(vCross(wL, uL));
    const NU = 12, NV = 10;
    const stride = NV + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    for (let i = 0; i <= NU; i++) {
      const uf = i / NU;
      const widthEnv = Math.sin(Math.pow(uf, 0.75) * Math.PI) * (1.0 - 0.12 * uf);
      const archY = Math.sin(uf * Math.PI) * leafLen * 0.20 - uf * uf * leafLen * 0.12;
      for (let j = 0; j <= NV; j++) {
        const vf = j / NV;
        const s = vf * 2 - 1;
        const lx = s * leafW * 0.5 * widthEnv;
        const cupCurl = (1.0 - s * s) * (-leafW * 0.16 * widthEnv) + s * s * leafW * 0.08 * widthEnv;
        const midrib = Math.exp(-s * s * 28.0) * (-leafW * 0.048);
        const quilt = Math.sin(uf * Math.PI * 5.0 - Math.abs(s) * 2.2) * (1.0 - s * s) * Math.sin(uf * Math.PI) * leafW * 0.060;
        const pos = vAdd(stemBase, vAdd(vAdd(vMul(wL, uf * leafLen), vMul(uL, lx)), vMul(vL, archY + cupCurl + midrib + quilt)));
        const ao = (1.0 - uf) * 0.18 + Math.exp(-s * s * 24.0) * 0.20;
        b.pushV(pos, vL, wL, 3, uf, vf, pid, entIdx, 1, [ao, Math.abs(s), uf, vf], [Math.exp(-s * s * 24.0), quilt / Math.max(0.01, leafW), 0, 0]);
      }
    }
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a0 = vStart + i * stride + j;
        b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    b.recomputeNormals(vStart, (NU + 1) * stride, triStart);
  };

  /** Craggy 20x28 pan-seared Italian meatball (`ss = 1`, `searMask` + `topGlaze`) + 14x26 scalloped marinara cap + drips + basil + Parmesan! */
  const emitMeatball = (mb: MacroMeatball) => {
    const pid = b.nextPiece();
    const LA = 20, LO = 28;
    const stride = LO + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    const r0 = mb.R;
    const sd = mb.salt + seed * 19;

    const bumpAt = (dx: number, dy: number, dz: number) => {
      const n1 = Math.sin(dx * 5.6 + sd) * Math.cos(dy * 6.0 - sd * 0.7) * Math.sin(dz * 5.8 + sd * 0.3);
      const n2 = Math.sin((dx + dy) * 12.8 + sd * 1.3) * Math.cos((dy - dz) * 13.4 + sd);
      const n3 = Math.cos(dx * 22.0 - dz * 20.0 + sd * 0.5) * Math.sin(dy * 21.0 + sd);
      return 1.0 + 0.095 * n1 + 0.068 * n2 + 0.036 * n3;
    };

    for (let i = 0; i <= LA; i++) {
      const phi = (i / LA) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const th = ((j % LO) / LO) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const dir = vAdd(vAdd(vMul(viewX, sp * ct), vMul(viewZ, sp * st)), vMul(viewY, cp));
        const bm = bumpAt(sp * ct, cp, sp * st);
        const r = r0 * bm;
        const pos = vAdd(mb.pos, vAdd(vAdd(vMul(viewX, sp * ct * r * 1.04), vMul(viewZ, sp * st * r * 1.02)), vMul(viewY, cp * r * 0.92)));
        const tan = vNorm(vAdd(vMul(viewX, -st), vMul(viewZ, ct)));
        const searMask = Math.max(0, Math.min(1, (bm - 0.95) * 4.8));
        const ao = Math.min(0.84, Math.max(0, -cp * 0.42 + 0.20) + Math.max(0, (1.01 - bm) * 4.0));
        b.pushV(pos, dir, tan, 1, i / LA, j / LO, pid, mb.entIdx, 1, [ao, searMask, i / LA, j / LO], [searMask, Math.max(0, cp), 0, 0]);
      }
    }
    for (let i = 0; i < LA; i++) {
      for (let j = 0; j < LO; j++) {
        const a0 = vStart + i * stride + j;
        b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    b.recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);

    // 14x26 Scalloped ladled chunky marinara sauce cap (`ss = 2`) with oozing front drip tongues!
    const capPid = b.nextPiece();
    const cLA = 14, cLO = 26;
    const cStride = cLO + 1;
    const cStart = b.P.length / 3;
    const cTri = b.IDX.length;
    for (let i = 0; i <= cLA; i++) {
      const f = i / cLA;
      for (let j = 0; j <= cLO; j++) {
        const th = ((j % cLO) / cLO) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const tongueWave = Math.sin(th * 3 + sd) * 0.19 + Math.cos(th * 5 - sd * 0.6) * 0.11;
        const skirtDrop = 0.56 + tongueWave;
        const phi = f * Math.PI * skirtDrop;
        const sp = Math.sin(phi), cp = Math.cos(phi);
        const bm = bumpAt(sp * ct, cp, sp * st);
        const rimRoll = Math.sin(Math.min(1, (1 - f) * 4.2) * Math.PI * 0.5);
        const chunky = 0.042 * Math.sin(th * 7 + f * 10 + sd) * Math.cos(th * 11 - f * 8);
        const thick = r0 * (0.075 * rimRoll + 0.036 * (1 - f) + chunky * rimRoll);
        const r = r0 * bm + thick;
        const pos = vAdd(mb.pos, vAdd(vAdd(vMul(viewX, sp * ct * r * 1.04), vMul(viewZ, sp * st * r * 1.02)), vMul(viewY, cp * r * 0.92)));
        const dir = vNorm(vAdd(vAdd(vMul(viewX, sp * ct), vMul(viewZ, sp * st)), vMul(viewY, cp)));
        const tan = vNorm(vAdd(vMul(viewX, -st), vMul(viewZ, ct)));
        b.pushV(pos, dir, tan, 2, f, j / cLO, capPid, mb.entIdx, 1, [(1 - rimRoll) * 0.26, chunky, f, j / cLO], [1 - rimRoll, 0, 0, 0]);
      }
    }
    for (let i = 0; i < cLA; i++) {
      for (let j = 0; j < cLO; j++) {
        const a0 = cStart + i * cStride + j;
        b.IDX.push(a0, a0 + 1, a0 + cStride, a0 + 1, a0 + cStride + 1, a0 + cStride);
      }
    }
    b.recomputeNormals(cStart, (cLA + 1) * cStride, cTri, cLA + 1, cStride);

    // 2 glossy viscous marinara sauce drips hanging straight off the front scalloped tongues!
    for (let k = 0; k < 2; k++) {
      const th = Math.PI * (0.28 + k * 0.44) + (hash1(mb.salt + k * 23 + seed) - 0.5) * 0.25;
      const dOrigin = vAdd(mb.pos, vAdd(vAdd(vMul(viewX, Math.cos(th) * r0 * 0.88), vMul(viewZ, Math.sin(th) * r0 * 0.96)), vMul(viewY, -r0 * 0.14)));
      addSauceDrip(dOrigin, r0 * (1.28 + 0.65 * hash1(mb.salt + k * 41)), r0 * 0.155, k === 0, mb.salt + k * 13, mb.entIdx);
    }

    // 2 lush cupped & quilted camera-facing Genovese sweet basil leaves!
    const topBase = vAdd(mb.pos, vAdd(vMul(viewY, r0 * 0.86), vMul(viewZ, r0 * 0.42)));
    const bDir1 = vNorm(vAdd(vAdd(vMul(viewX, 0.72), vMul(viewY, 0.58)), vMul(viewZ, 0.35)));
    const bDir2 = vNorm(vAdd(vAdd(vMul(viewX, -0.68), vMul(viewY, 0.62)), vMul(viewZ, 0.30)));
    addBasilLeaf(topBase, bDir1, viewZ, r0 * 1.48, r0 * 0.82, mb.entIdx);
    addBasilLeaf(topBase, bDir2, viewZ, r0 * 1.24, r0 * 0.70, mb.entIdx);

    // Snowy grated Parmigiano-Reggiano crumbs & curls (`ss = 4`) dusted over the red marinara cap!
    for (let k = 0; k < 10; k++) {
      const a = hash1(mb.salt + k * 17 + 3) * Math.PI * 2;
      const rad = (0.14 + 0.62 * hash1(mb.salt + k * 29 + 7)) * r0;
      const domeY = Math.sqrt(Math.max(0.05, r0 * r0 * 1.15 - rad * rad));
      const cPos = vAdd(mb.pos, vAdd(vAdd(vMul(viewX, Math.cos(a) * rad), vMul(viewZ, Math.sin(a) * rad)), vMul(viewY, domeY * 0.94)));
      b.addSphere(cPos, r0 * (0.065 + 0.045 * hash1(mb.salt + k * 43)), 6, 8, 4, b.nextPiece(), mb.entIdx);
    }
  };

  // Emit all planned meatballs
  for (const mb of meatballs) emitMeatball(mb);

  // -------------------------------------------------------------------------
  // 3) PROTEINS: 4-Strand Glossy Braided Al-Dente Spaghetti Bundles for
  //    BOTH Helices AND Beta-Strands (ZERO flat 90s cardboard planks!) + Loops!
  // -------------------------------------------------------------------------
  const strandCount = motifs.lod < 0.6 ? 3 : 4;
  for (const hx of motifs.helices) {
    const smoothSp = smoothCatmull(hx.spine.map((s) => s.pos), 2);
    for (let s = 0; s < strandCount; s++) {
      const ph = (s / strandCount) * Math.PI * 2;
      const pts: V3[] = smoothSp.map((p, k) => {
        const refSp = hx.spine[Math.min(hx.spine.length - 1, Math.floor((k / Math.max(1, smoothSp.length - 1)) * (hx.spine.length - 1)))];
        const tw = ph + k * 0.44;
        const r = 0.56 * mS;
        return vAdd(p, vAdd(vMul(refSp.normal, Math.cos(tw) * r), vMul(refSp.binormal, Math.sin(tw) * r)));
      });
      addNoodleTube(pts, 0.36 * mS, 12, hx.entityIdx);
    }
    if (smoothSp.length >= 4) {
      const midP = smoothSp[Math.floor(smoothSp.length * 0.5)];
      addSauceGlob(vAdd(midP, vMul(viewZ, 0.35 * mS)), 1.05 * mS, 0.72 * mS, 0.85 * mS, hx.index * 19 + seed, hx.entityIdx);
    }
  }

  // Beta-strands: 3-strand parallel glossy spaghetti ribbon bundles (NOT cardboard planks!) + cherry tomatoes & basil!
  for (const st of motifs.strands) {
    const smoothSt = smoothCatmull(st.spine.map((s) => s.pos), 2);
    for (let s = -1; s <= 1; s++) {
      const pts: V3[] = smoothSt.map((p, k) => {
        const refSp = st.spine[Math.min(st.spine.length - 1, Math.floor((k / Math.max(1, smoothSt.length - 1)) * (st.spine.length - 1)))];
        const wave = Math.sin(k * 0.55 + s * 1.4) * 0.16 * mS;
        return vAdd(p, vAdd(vMul(refSp.binormal, s * 0.54 * mS), vMul(refSp.normal, wave)));
      });
      addNoodleTube(pts, 0.34 * mS, 12, st.entityIdx);
    }
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    if (st.index % 2 === 0) {
      // Glossy roasted cherry tomato (`ss = 5`)
      b.addSphere(vAdd(sp.pos, vMul(viewZ, 0.95 * mS)), 1.15 * mS, 14, 20, 5, b.nextPiece(), st.entityIdx);
    } else {
      addBasilLeaf(vAdd(sp.pos, vMul(viewZ, 0.65 * mS)), vNorm(vAdd(sp.tan, vMul(viewY, 0.45))), viewZ, 2.7 * mS, 1.45 * mS, st.entityIdx);
    }
  }

  // Loops: Twin intertwined glossy spaghetti strands + occasional chunky sauce glob & hanging teardrop!
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const smoothLp = smoothCatmull(lp.spine.map((s) => s.pos), 2);
    for (let s = 0; s < 2; s++) {
      const pts: V3[] = smoothLp.map((p, k) => {
        const refSp = lp.spine[Math.min(lp.spine.length - 1, Math.floor((k / Math.max(1, smoothLp.length - 1)) * (lp.spine.length - 1)))];
        const tw = s * Math.PI + k * 0.5;
        return vAdd(p, vAdd(vMul(refSp.normal, Math.cos(tw) * 0.26 * mS), vMul(refSp.binormal, Math.sin(tw) * 0.26 * mS)));
      });
      addNoodleTube(pts, 0.30 * mS, 10, lp.entityIdx);
    }
    if (lp.length > 8 && lp.index % 2 === 0) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      addSauceGlob(sp.pos, 0.85 * mS, 0.65 * mS, 0.78 * mS, lp.index * 23 + seed, lp.entityIdx);
      addSauceDrip(sp.pos, 3.2 * mS, 0.28 * mS, true, lp.index * 17 + seed, lp.entityIdx);
    }
  }

  // -------------------------------------------------------------------------
  // 4) DNA / RNA: 4-Strand Glossy Al-Dente Spaghetti Helix Rails + Chunky
  //    Marinara Globs + Hanging Sauce Teardrops + Seared Meatballs & Cherry Tomatoes!
  // -------------------------------------------------------------------------
  const dnaStrands = motifs.lod < 0.6 ? 3 : 4;
  for (const rl of motifs.rails) {
    const smoothRail = smoothCatmull(rl.spine.map((s) => s.pos), 3);
    for (let s = 0; s < dnaStrands; s++) {
      const ph = (s / dnaStrands) * Math.PI * 2;
      const pts = smoothRail.map((p, k) => {
        const refSp = rl.spine[Math.min(rl.spine.length - 1, Math.floor((k / Math.max(1, smoothRail.length - 1)) * (rl.spine.length - 1)))];
        const tw = ph + k * 0.32;
        return vAdd(p, vAdd(vMul(refSp.normal, Math.cos(tw) * 0.52 * mS), vMul(refSp.binormal, Math.sin(tw) * 0.52 * mS)));
      });
      addNoodleTube(pts, 0.36 * mS, 12, rl.entityIdx);
    }
    const dStep = Math.max(3, Math.floor(rl.spine.length / 5));
    for (let k = 2; k < rl.spine.length - 1; k += dStep) {
      const sp = rl.spine[k];
      addSauceGlob(vAdd(sp.pos, vMul(viewZ, 0.35 * mS)), 0.92 * mS, 0.68 * mS, 0.82 * mS, k * 19 + seed, rl.entityIdx);
      addSauceDrip(sp.pos, (2.8 + 1.8 * hash1(k * 17 + seed)) * mS, 0.26 * mS, k % 2 === 0, k * 13 + seed, rl.entityIdx);
    }
  }
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    // Twin glossy golden spaghetti strands weaving across each base-pair rung!
    const midOff = vAdd(bp.mid, vMul(viewY, 0.22 * mS));
    addNoodleTube([bp.pA, midOff, bp.pB], 0.32 * mS, 10, bp.entityIdx);
    addNoodleTube([bp.pA, vSub(bp.mid, vMul(viewY, 0.22 * mS)), bp.pB], 0.28 * mS, 10, bp.entityIdx);
    if (!dnaMbSet.has(i) && i % 2 === 0) {
      // Glossy roasted cherry tomato + quilted Genovese basil leaf on alternate rungs!
      b.addSphere(vAdd(bp.mid, vMul(viewZ, 0.45 * mS)), 1.08 * mS, 14, 20, 5, b.nextPiece(), bp.entityIdx);
      addBasilLeaf(vAdd(bp.mid, vMul(viewY, 0.45 * mS)), vNorm(vAdd(bp.dir, vMul(viewY, 0.5))), viewZ, 2.45 * mS, 1.32 * mS, bp.entityIdx);
    }
  }

  const res = b.finish();
  for (let i = 0; i < res.vertexCount; i++) res.info[4 * i] = baseEnt;
  return res;
}

// =========================================================================
// 3. KOMPOT: JUMBO upright glass preserve jars with crimped lids + glossy ruby-syrup ribbons & twin cherries!
// =========================================================================
export function buildMacroKompot(motifs: MacroMotifs, seed: number, frameAxes?: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const segs = motifs.lod < 0.6 ? 18 : 26;
  const mS = Math.max(0.88, Math.min(1.36, motifs.radius / 18.0));
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];

  // Helper: authentic Slavic kompót glass jar along `(ctr, uAx, vAx, wAx)` with half-height `H` and radius `R`
  const addJar = (ctr: V3, uAx: V3, vAx: V3, wAx: V3, R: number, H: number, entIdx: number, flavor: number) => {
    const pid = b.nextPiece();
    const bellyProf: [number, number, number, number][] = [
      [0.12 * R, -H, 0.15, flavor],
      [0.88 * R, -H * 0.92, 0.25, flavor],
      [1.04 * R, -H * 0.35, 0.35, flavor],
      [1.04 * R, H * 0.38, 0.35, flavor],
      [0.84 * R, H * 0.78, 0.28, flavor],
      [0.64 * R, H * 0.88, 0.22, flavor],
    ];
    // Pack local normalized jar coordinates in `elem.xyz` so the shader ray-marches real cherries/plums inside!
    b.addLathe(ctr, uAx, vAx, wAx, bellyProf, segs, 0, pid, entIdx, [0, 0, 0, flavor], undefined, (ang, pf, r, z) => [
      (r / Math.max(0.1, R)) * Math.cos(ang),
      z / Math.max(0.1, H),
      (r / Math.max(0.1, R)) * Math.sin(ang),
      flavor,
    ]);
    // Also mirror local coords into EL so kompót shader's `s.elem` reads exact 3D jar-interior coordinates
    const vCount = bellyProf.length * (segs + 1);
    const vStart = b.P.length / 3 - vCount;
    for (let k = vStart; k < vStart + vCount; k++) {
      b.EL[4 * k] = b.PH[4 * k];
      b.EL[4 * k + 1] = b.PH[4 * k + 1];
      b.EL[4 * k + 2] = b.PH[4 * k + 2];
      b.EL[4 * k + 3] = flavor;
    }

    // Green-tinted glass jar neck (`ss = 4`)
    const neckProf: [number, number, number, number][] = [
      [0.64 * R, H * 0.86, 0.2, 0],
      [0.68 * R, H * 0.96, 0.3, 0.5],
      [0.64 * R, H * 1.04, 0.25, 1],
    ];
    b.addLathe(ctr, uAx, vAx, wAx, neckProf, segs, 4, b.nextPiece(), entIdx);

    // Iconic crimped red-and-gold Slavic tin canning lid (`ss = 3`)!
    const lidProf: [number, number, number, number][] = [
      [0.74 * R, H * 0.96, 0.35, 0],
      [0.76 * R, H * 1.12, 0.45, 0.6],
      [0.68 * R, H * 1.18, 0.50, 0.85],
      [0.04 * R, H * 1.19, 0.52, 1.0],
    ];
    b.addLathe(ctr, uAx, vAx, wAx, lidProf, segs, 3, b.nextPiece(), entIdx, [0, 0, 0, 0], (ang, pf) =>
      pf < 0.7 ? 1 + 0.045 * Math.sin(ang * 20) : 1.0,
    );
  };

  // ---- PROTEINS: Upright JUMBO glass kompót preserve jars standing boldly on helices & beta-sheets! ----
  const [upU, upV] = basisFromDir(viewY);
  for (const hx of motifs.helices) {
    const jarR = 2.45 * mS;
    const halfH = Math.max(2.95 * mS, Math.min(5.2 * mS, hx.length * 0.42));
    addJar(vAdd(hx.center, vMul(viewZ, 0.65 * mS)), upU, upV, viewY, jarR, halfH, hx.entityIdx, (hx.index + seed) % 3);
  }

  // ---- BETA-STRANDS & SHEETS: Thick glistening ruby-syrup ribbons studded with twin sour cherries + hero sheet jars! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, () => 0.98 * mS, 10, 2, b.nextPiece(), st.entityIdx, { elliptical: [1.40, 0.42], capEnds: true, hints });
    const step = Math.max(1, Math.floor(st.spine.length / 2));
    for (let k = Math.floor(step * 0.5); k < st.spine.length; k += step) {
      const sp = st.spine[k];
      const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
      const chPos = vAdd(sp.pos, vMul(outB, 1.15 * mS));
      b.addSphere(chPos, 1.32 * mS, 8, 12, 1, b.nextPiece(), st.entityIdx);
      b.addLeaf(chPos, sp.normal, outB, 2.5 * mS, 0.96 * mS, 0.24, 5, b.nextPiece(), st.entityIdx);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addJar(vAdd(sh.center, vMul(outN, 1.6 * mS)), upU, upV, viewY, 2.55 * mS, 3.35 * mS, sh.entityIdx, (sh.sheetId + seed) % 3);
  }

  // ---- LOOPS: Lush ruby-syrup conduits + plump orchard cherry clusters! ----
  for (const lp of motifs.loops) {
    const pts = lp.spine.map((s) => s.pos);
    if (pts.length < 2) continue;
    b.addTube(pts, () => 0.62 * mS, 8, 2, b.nextPiece(), lp.entityIdx, { capEnds: true });
    if (lp.length > 10) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      b.addSphere(sp.pos, 1.45 * mS, 8, 10, 1, b.nextPiece(), lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Thick ruby-syrup double helix + 5-7 JUMBO upright glass kompót jars + twin cherries & leaves! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), () => 0.96 * mS, 10, 2, b.nextPiece(), rl.entityIdx, { capEnds: true });
  }
  const jarEvery = Math.max(2, Math.floor(motifs.basePairs.length / 5));
  for (let i = 0; i < motifs.basePairs.length; i++) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.36 * mS, 6, 5, b.nextPiece(), bp.entityIdx);
    if (i % jarEvery === 1) {
      addJar(vAdd(bp.mid, vMul(viewZ, 0.85 * mS)), upU, upV, viewY, 2.25 * mS, 3.05 * mS, bp.entityIdx, (i + seed) % 3);
    } else {
      b.addSphere(bp.mid, (bp.isPaired ? 1.48 : 1.15) * mS, 8, 12, 1, b.nextPiece(), bp.entityIdx);
      b.addLeaf(bp.mid, bp.dir, viewY, 2.55 * mS, 0.98 * mS, 0.24, 5, b.nextPiece(), bp.entityIdx);
    }
  }

  const res = b.finish();
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  for (let i = 0; i < res.vertexCount; i++) res.info[4 * i] = baseEnt;
  return res;
}

// =========================================================================
// 6. MONDRIAN: PURE De Stijl Architectural Redraw (0% curved noodles, 0% backdrop canvas!)
// =========================================================================
export function buildMacroMondrian(motifs: MacroMotifs, seed: number, frameAxes: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const [axX, axY, axZ] = frameAxes;
  const tones = [0.12, 0.38, 0.62, 0.88]; // Red, Blue, Yellow, Off-White

  // Helper: strictly 90-degree framed Mondrian cuboid aligned to principal axes (axX, axY, axZ)
  const addFramedBlock = (ctr: V3, hx: number, hy: number, hz: number, tone: number, entIdx: number) => {
    const pid = b.nextPiece();
    b.addBox(ctr, axX, axY, axZ, hx, hy, hz, 4, pid, entIdx, tone);
    // Bold jet-black De Stijl structural frame edges (`ss = 3`)!
    const t = Math.max(0.22, Math.min(0.42, Math.min(hx, hy, hz) * 0.24));
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.addBox(vAdd(ctr, vAdd(vMul(axY, sy * hy), vMul(axZ, sz * hz))), axX, axY, axZ, hx + t, t, t, 3, b.nextPiece(), entIdx, 0);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.addBox(vAdd(ctr, vAdd(vMul(axX, sx * hx), vMul(axZ, sz * hz))), axX, axY, axZ, t, hy + t, t, 3, b.nextPiece(), entIdx, 0);
      }
    }
  };

  // Helper: 90-degree Manhattan-routed orthogonal jet-black steel rod connecting point A -> point B
  const addManhattanRod = (a: V3, c: V3, rad: number, entIdx: number) => {
    const d = vSub(c, a);
    const dx = vDot(d, axX), dy = vDot(d, axY);
    const p1 = vAdd(a, vMul(axX, dx));
    const p2 = vAdd(p1, vMul(axY, dy));
    const segs: [V3, V3][] = [[a, p1], [p1, p2], [p2, c]];
    for (const [s0, s1] of segs) {
      const l = vLen(vSub(s1, s0));
      if (l < 0.25) continue;
      const mid = vLerp(s0, s1, 0.5);
      const dir = vNorm(vSub(s1, s0));
      const [u, v] = basisFromDir(dir);
      b.addBox(mid, u, v, dir, rad, rad, l * 0.5 + rad, 3, b.nextPiece(), entIdx, 0);
    }
  };

  // ---- PROTEINS: Each α-helix = stacked De Stijl primary-colored cuboid blocks! ----
  for (const hx of motifs.helices) {
    const nBlocks = Math.max(1, Math.min(4, Math.round(hx.length / 5.5)));
    for (let k = 0; k < nBlocks; k++) {
      const f0 = k / nBlocks;
      const f1 = (k + 1) / nBlocks;
      const p0 = vLerp(hx.startPos, hx.endPos, f0);
      const p1 = vLerp(hx.startPos, hx.endPos, f1);
      const mid = vLerp(p0, p1, 0.5);
      const d = vSub(p1, p0);
      const hxSize = Math.max(1.55, Math.abs(vDot(d, axX)) * 0.52);
      const hySize = Math.max(1.55, Math.abs(vDot(d, axY)) * 0.52);
      const hzSize = Math.max(1.45, Math.abs(vDot(d, axZ)) * 0.52);
      const tone = tones[(hx.index + k + seed) % tones.length];
      addFramedBlock(mid, hxSize, hySize, hzSize, tone, hx.entityIdx);
    }
  }

  // ---- BETA-STRANDS: Crisp flat De Stijl primary-color slabs with black mullions! ----
  for (const st of motifs.strands) {
    const d = vSub(st.endPos, st.startPos);
    const hxSize = Math.max(1.25, Math.abs(vDot(d, axX)) * 0.5);
    const hySize = Math.max(1.25, Math.abs(vDot(d, axY)) * 0.5);
    const hzSize = Math.max(0.65, Math.abs(vDot(d, axZ)) * 0.45);
    const tone = tones[(st.index + st.sheetId + 1 + seed) % tones.length];
    addFramedBlock(st.center, hxSize, hySize, hzSize, tone, st.entityIdx);
  }

  // ---- LOOPS: Strictly 90-degree orthogonal jet-black De Stijl structural rods! ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const step = Math.max(1, Math.floor(lp.spine.length / Math.max(2, Math.min(6, Math.round(lp.length / 5.5)))));
    let prev = lp.spine[0].pos;
    for (let k = step; k < lp.spine.length; k += step) {
      addManhattanRod(prev, lp.spine[k].pos, 0.34, lp.entityIdx);
      prev = lp.spine[k].pos;
    }
    addManhattanRod(prev, lp.spine[lp.spine.length - 1].pos, 0.34, lp.entityIdx);
    // Occasional primary-color square accent block on long disordered loops (e.g. AlphaFold p53!)
    if (lp.length > 20) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      addFramedBlock(sp.pos, 1.4, 1.4, 1.1, tones[(lp.index + seed) % 3], lp.entityIdx);
    }
  }

  // ---- DNA / RNA: 90-degree Manhattan black rails + primary-color Mondrian base-pair tiles! ----
  for (const rl of motifs.rails) {
    const step = Math.max(1, Math.floor(rl.spine.length / Math.max(4, Math.min(18, rl.spine.length))));
    let prev = rl.spine[0].pos;
    for (let k = step; k < rl.spine.length; k += step) {
      addManhattanRod(prev, rl.spine[k].pos, 0.38, rl.entityIdx);
      prev = rl.spine[k].pos;
    }
    addManhattanRod(prev, rl.spine[rl.spine.length - 1].pos, 0.38, rl.entityIdx);
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    const tone =
      bp.oneLetter === 'A'
        ? 0.12
        : bp.oneLetter === 'G'
          ? 0.38
          : bp.oneLetter === 'T' || bp.oneLetter === 'U'
            ? 0.62
            : tones[(i + seed) % 3];
    // Strictly 90-degree axis-aligned De Stijl primary Red/Blue/Yellow framed block bridging each base pair!
    const d = vSub(bp.pB, bp.pA);
    const hxSize = Math.max(1.45, Math.min(3.4, Math.abs(vDot(d, axX)) * 0.44));
    const hySize = Math.max(1.45, Math.min(3.4, Math.abs(vDot(d, axY)) * 0.44));
    const hzSize = Math.max(1.15, Math.min(2.4, Math.abs(vDot(d, axZ)) * 0.42));
    addFramedBlock(bp.mid, hxSize, hySize, hzSize, tone, bp.entityIdx);
  }

  return b.finish();
}

// =========================================================================
// 7. ORIGAMI: Accordion-pleated paper bellows helices + folded crane-wing β-strands + white paper reverse!
// =========================================================================
export function buildMacroOrigami(motifs: MacroMotifs): MeshData {
  const b = new MacroMeshBuilder();
  const backOff = 0.085;

  // Helper: V-pleated folded origami ribbon strip along a spine (sharp angular mountain ridge + crisp white back!)
  const addPleatedStrip = (spine: SpineSample[], halfW: number, pleatH: number, ss: number, entIdx: number, zigzag = 0.42) => {
    const pid = b.nextPiece();
    const step = spine.length > 24 ? 2 : 1;
    const pts: SpineSample[] = [];
    for (let i = 0; i < spine.length; i += step) pts.push(spine[i]);
    if (pts[pts.length - 1] !== spine[spine.length - 1]) pts.push(spine[spine.length - 1]);
    if (pts.length < 2) return;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], c = pts[i + 1];
      const altA = (i % 2 === 0 ? 1 : -1) * zigzag;
      const altC = ((i + 1) % 2 === 0 ? 1 : -1) * zigzag;
      const midA = vAdd(a.pos, vMul(a.binormal, pleatH * (1 + altA * 0.45)));
      const midC = vAdd(c.pos, vMul(c.binormal, pleatH * (1 + altC * 0.45)));
      const lA = vAdd(a.pos, vAdd(vMul(a.normal, -halfW), vMul(a.binormal, -pleatH * 0.55)));
      const rA = vAdd(a.pos, vAdd(vMul(a.normal, halfW), vMul(a.binormal, -pleatH * 0.55)));
      const lC = vAdd(c.pos, vAdd(vMul(c.normal, -halfW), vMul(c.binormal, -pleatH * 0.55)));
      const rC = vAdd(c.pos, vAdd(vMul(c.normal, halfW), vMul(c.binormal, -pleatH * 0.55)));
      b.addPaperQuad(lA, midA, midC, lC, ss, pid, entIdx, 0.25, backOff);
      b.addPaperQuad(midA, rA, rC, midC, ss, pid, entIdx, 0.75, backOff);
    }
  };

  // ---- PROTEINS: Helices = Sharp hexagonal accordion-pleated origami paper bellows! ----
  for (const hx of motifs.helices) {
    const pid = b.nextPiece();
    const N = hx.turns.length;
    const sides = 6;
    const R = 2.45;
    for (let ti = 0; ti < N; ti++) {
      const t = hx.turns[ti];
      const h = Math.max(1.4, hx.length / Math.max(1, N) * 0.52);
      const basePos = vAdd(t.axisPos, vMul(t.axisDir, -h));
      const topPos = vAdd(t.axisPos, vMul(t.axisDir, h));
      const midPos = t.axisPos;
      for (let s = 0; s < sides; s++) {
        const a0 = (s / sides) * Math.PI * 2 + ti * 0.52;
        const a1 = ((s + 1) / sides) * Math.PI * 2 + ti * 0.52;
        const aM = (a0 + a1) * 0.5;
        const rad = (a: number, radLen: number): V3 => vAdd(vMul(t.radial, Math.cos(a) * radLen), vMul(t.binormal, Math.sin(a) * radLen));
        // Alternating accordion mountain/valley diamond pleats around each helix turn!
        const pB0 = vAdd(basePos, rad(a0, R * 0.78));
        const pB1 = vAdd(basePos, rad(a1, R * 0.78));
        const pM0 = vAdd(midPos, rad(a0, R * 1.15));
        const pM1 = vAdd(midPos, rad(aM, R * 1.24));
        const pT0 = vAdd(topPos, rad(a0, R * 0.78));
        const pT1 = vAdd(topPos, rad(a1, R * 0.78));
        b.addPaperQuad(pB0, pB1, pM1, pM0, 1, pid, hx.entityIdx, 0.5, backOff);
        b.addPaperQuad(pM0, pM1, pT1, pT0, 1, pid, hx.entityIdx, 0.5, backOff);
      }
    }
  }

  // ---- BETA-STRANDS: Crisp V-pleated Japanese kami paper darts with turned-back white collar lapels! ----
  for (const st of motifs.strands) {
    addPleatedStrip(st.spine, 1.38, 0.78, 2, st.entityIdx, 0.35);
    // Turned-back origami crane-wing lapel at the C-terminal end showing crisp bright white underside!
    const tip = st.spine[st.spine.length - 1];
    const p0 = vAdd(tip.pos, vMul(tip.normal, -1.6));
    const p1 = vAdd(tip.pos, vMul(tip.normal, 1.6));
    const p2 = vAdd(tip.pos, vAdd(vMul(tip.tan, 2.2), vMul(tip.binormal, 1.1)));
    const p3 = vAdd(tip.pos, vAdd(vMul(tip.tan, 0.6), vMul(tip.binormal, 1.65)));
    b.addPaperQuad(p0, p1, p2, p3, 2, b.nextPiece(), st.entityIdx, 0.5, backOff);
  }

  // ---- LOOPS: Crisp zig-zag folded paper ribbons ----
  for (const lp of motifs.loops) {
    addPleatedStrip(lp.spine, 0.68, 0.42, 0, lp.entityIdx, 0.55);
  }

  // ---- DNA / RNA: Crisp pleated Japanese kami double-helix rails + folded origami crane-wing rungs! ----
  const oS = Math.max(0.88, Math.min(1.32, motifs.radius / 18.0));
  for (const rl of motifs.rails) {
    addPleatedStrip(rl.spine, 1.38 * oS, 0.85 * oS, 0, rl.entityIdx, 0.55);
  }
  for (let bi = 0; bi < motifs.basePairs.length; bi++) {
    const bp = motifs.basePairs[bi];
    const halfL = bp.length * 0.50;
    const wingLift = 1.65 * oS;
    const peak = vAdd(bp.mid, vMul(bp.normal, wingLift));
    const pL = vAdd(bp.mid, vMul(bp.dir, -halfL));
    const pR = vAdd(bp.mid, vMul(bp.dir, halfL));
    const pF = vAdd(bp.mid, vAdd(vMul(bp.binormal, 2.25 * oS), vMul(bp.normal, 0.45 * oS)));
    const pB = vAdd(bp.mid, vAdd(vMul(bp.binormal, -2.25 * oS), vMul(bp.normal, 0.45 * oS)));
    const pid = b.nextPiece();
    b.addPaperQuad(pL, pF, pR, peak, bp.isPurine ? 2 : 1, pid, bp.entityIdx, 0.5, backOff);
    b.addPaperQuad(pL, peak, pR, pB, bp.isPurine ? 2 : 1, pid, bp.entityIdx, 0.5, backOff);
    // Soaring upturned folded paper crane wing tips every 3rd base pair!
    if (bi % 3 === 1) {
      const tipF = vAdd(pF, vAdd(vMul(bp.normal, 2.4 * oS), vMul(bp.binormal, 1.35 * oS)));
      const tipB = vAdd(pB, vAdd(vMul(bp.normal, 2.4 * oS), vMul(bp.binormal, -1.35 * oS)));
      b.addPaperQuad(pL, pF, tipF, peak, 1, b.nextPiece(), bp.entityIdx, 0.5, backOff);
      b.addPaperQuad(pR, peak, tipB, pB, 2, b.nextPiece(), bp.entityIdx, 0.5, backOff);
    }
  }

  return b.finish();
}

// =========================================================================
// 8. BALLOON: Twisted Jeff Koons balloon-animal sausage links per helix turn + pinched knots!
// =========================================================================
export function buildMacroBalloon(motifs: MacroMotifs): MeshData {
  const b = new MacroMeshBuilder();
  const segs = motifs.lod < 0.6 ? 14 : 20;

  // Helper: plump glossy sausage-balloon chamber pinched tightly at both ends (`pinchMask` -> `across`)!
  const addBalloonLink = (pA: V3, pB: V3, R: number, ss: number, entIdx: number) => {
    const d = vSub(pB, pA);
    const L = vLen(d);
    if (L < 0.4) return;
    const steps = 10;
    const pts: V3[] = [];
    for (let i = 0; i <= steps; i++) pts.push(vLerp(pA, pB, i / steps));
    b.addTube(
      pts,
      (f) => {
        const edge = Math.min(f, 1 - f) * 2; // 0 at knot, 1 at center
        const inflate = Math.pow(Math.min(1, edge * 2.2), 0.42);
        return R * (0.22 + 0.78 * inflate);
      },
      segs,
      ss,
      b.nextPiece(),
      entIdx,
      {
        acrossFn: (f) => {
          const edge = Math.min(f, 1 - f) * 2;
          return Math.max(0, 1 - edge * 3.2); // tight radial foil crinkle near twist knots!
        },
      },
    );
  };

  // ---- PROTEINS: Each α-helix = spiraling chain of pinched Koons balloon-animal sausage links! ----
  for (const hx of motifs.helices) {
    const nPts = hx.spine.length;
    const step = Math.max(2, Math.round(nPts / Math.max(2, hx.turns.length * 2)));
    for (let i = 0; i < nPts - 1; i += step) {
      const j = Math.min(nPts - 1, i + step);
      addBalloonLink(hx.spine[i].pos, hx.spine[j].pos, 1.38, 0.25 + (hx.index % 2) * 1.4, hx.entityIdx);
    }
  }

  // ---- BETA-STRANDS: Plump pinched Jeff Koons sausage-balloon link chains + flower loops! ----
  const bSProt = Math.max(1.18, Math.min(1.85, motifs.radius / 12.2));
  for (const st of motifs.strands) {
    const nPts = st.spine.length;
    const step = Math.max(2, Math.floor(nPts / Math.max(2, Math.round(st.length / 4.2))));
    for (let i = 0; i < nPts - 1; i += step) {
      const j = Math.min(nPts - 1, i + step);
      addBalloonLink(st.spine[i].pos, st.spine[j].pos, 1.28 * bSProt, st.index % 2 === 0 ? 1.85 : 0.20, st.entityIdx);
    }
  }

  // ---- LOOPS: Pinched glossy balloon tubes + cute tied balloon nozzle tail at termini! ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = lp.spine.map((s) => s.pos);
    b.addTube(
      pts,
      (f) => 0.72 * (0.35 + 0.65 * Math.sin(f * Math.PI * Math.max(1, Math.round(lp.length / 8))) * 0.3 + 0.65),
      14,
      0.95,
      b.nextPiece(),
      lp.entityIdx,
      { capEnds: true },
    );
    // Cute flared tied balloon nozzle on first/last loop
    if (lp.index === 0 || lp.index === motifs.loops.length - 1) {
      const tip = lp.spine[lp.index === 0 ? 0 : lp.spine.length - 1];
      const outDir = lp.index === 0 ? vMul(tip.tan, -1) : tip.tan;
      const [u, v] = basisFromDir(outDir);
      const prof: [number, number, number, number][] = [
        [0.24, 0, 0.8, 0],
        [0.14, 0.45, 1.0, 0.4],
        [0.48, 0.92, 0.5, 0.85],
        [0.54, 1.02, 0.4, 1.0],
      ];
      b.addLathe(tip.pos, u, v, outDir, prof, 14, 0.1, b.nextPiece(), lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Plump pinched Jeff Koons balloon-animal rails + twisted balloon flowers! ----
  const bS = Math.max(0.90, Math.min(1.36, motifs.radius / 18.0));
  const addBalloonFlower = (ctr: V3, axis: V3, R: number, entIdx: number) => {
    const [u, v] = basisFromDir(axis);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const out = vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a)));
      addBalloonLink(ctr, vAdd(ctr, vMul(out, R * 1.45)), R * 0.48, k % 2 === 0 ? 0.15 : 1.85, entIdx);
    }
    b.addSphere(ctr, R * 0.46, 8, 12, 1.0, b.nextPiece(), entIdx);
  };
  for (const rl of motifs.rails) {
    const step = Math.max(1, Math.floor(rl.spine.length / Math.max(4, Math.round(rl.length / 5.5))));
    for (let i = 0; i < rl.spine.length - 1; i += step) {
      const j = Math.min(rl.spine.length - 1, i + step);
      addBalloonLink(rl.spine[i].pos, rl.spine[j].pos, 1.28 * bS, rl.index % 2 === 0 ? 0.15 : 1.85, rl.entityIdx);
    }
  }
  for (let i = 0; i < motifs.basePairs.length; i++) {
    const bp = motifs.basePairs[i];
    addBalloonLink(bp.pA, bp.pB, (bp.isPaired ? 1.15 : 0.92) * bS, bp.isPurine ? 0.35 : 1.65, bp.entityIdx);
    if (i % 4 === 2) addBalloonFlower(bp.mid, bp.normal, 1.85 * bS, bp.entityIdx);
  }

  return b.finish();
}
