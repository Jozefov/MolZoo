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

/** Lightweight mutable MeshData builder with exact MolArt shader attribute layout. */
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
    const rows = 5;
    const cols = 4;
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
// 1. DIM SUM: Stacked per-helix-turn dumplings + bamboo steamer beta-sheets + DNA dumpling rungs!
// =========================================================================
export function buildMacroDimSum(motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();
  const segs = motifs.lod < 0.6 ? 12 : 16;

  // Helper: emit ONE sculpted 3D dim sum piece oriented along `up` at `pos` with scale `R`
  const addDumpling = (pos: V3, uAx: V3, vAx: V3, up: V3, R: number, kind: number, entIdx: number) => {
    const pid = b.nextPiece();
    const k = ((kind % 6) + 6) % 6;
    if (k === 0) {
      // Xiao Long Bao: 14-pleat spiral twisted soup dumpling!
      const prof: [number, number, number, number][] = [
        [0.05 * R, -0.52 * R, 0.15, 0],
        [0.86 * R, -0.44 * R, 0.25, 0.1],
        [1.04 * R, -0.08 * R, 0.35, 0.3],
        [0.92 * R, 0.36 * R, 0.45, 0.6],
        [0.44 * R, 0.72 * R, 0.55, 0.85],
        [0.20 * R, 0.88 * R, 0.65, 1.0],
        [0.02 * R, 0.94 * R, 0.7, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [0, 0, 0, 0], (ang, pf) =>
        1 + 0.085 * Math.sin(ang * 14 + pf * 2.8) * Math.sin(pf * Math.PI),
      );
    } else if (k === 1) {
      // Siu Mai: corrugated golden open-top cup with glowing orange crab roe dome!
      const cupProf: [number, number, number, number][] = [
        [0.05 * R, -0.58 * R, 0.15, 0],
        [0.84 * R, -0.50 * R, 0.25, 0.1],
        [0.92 * R, 0.05 * R, 0.35, 0.5],
        [0.98 * R, 0.58 * R, 0.48, 0.9],
        [0.72 * R, 0.64 * R, 0.55, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, cupProf, segs, 2, pid, entIdx, [1, 0, 0, 0], (ang, pf) =>
        1 + 0.09 * Math.sin(ang * 12) * Math.pow(pf, 0.7),
      );
      const roeCtr = vAdd(pos, vMul(up, 0.60 * R));
      b.addSphere(roeCtr, 0.56 * R, 6, 10, 3, b.nextPiece(), entIdx, [0, 0, 0, 0]);
    } else if (k === 2) {
      // Jade Spinach Dumpling: translucent emerald plump bun with crimped crest!
      const prof: [number, number, number, number][] = [
        [0.05 * R, -0.48 * R, 0.15, 0],
        [0.96 * R, -0.30 * R, 0.28, 0.2],
        [1.06 * R, 0.14 * R, 0.42, 0.55],
        [0.68 * R, 0.62 * R, 0.55, 0.85],
        [0.03 * R, 0.78 * R, 0.65, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [2, 0, 0, 0], (ang, pf) =>
        (1 + 0.18 * Math.cos(ang * 2)) * (1 + 0.07 * Math.sin(ang * 10) * Math.sin(pf * Math.PI)),
      );
    } else if (k === 3) {
      // Char Siu Bao: pillowy snow-white bun with honey-glazed ruby BBQ pork peeking out top!
      const prof: [number, number, number, number][] = [
        [0.05 * R, -0.52 * R, 0.12, 0],
        [0.96 * R, -0.35 * R, 0.22, 0.2],
        [1.08 * R, 0.12 * R, 0.35, 0.55],
        [0.86 * R, 0.58 * R, 0.45, 0.85],
        [0.42 * R, 0.76 * R, 0.55, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [3, 0, 0, 0], (ang, pf) =>
        1 + 0.11 * Math.sin(ang * 3) * Math.pow(pf, 1.5),
      );
      b.addSphere(vAdd(pos, vMul(up, 0.62 * R)), 0.44 * R, 6, 10, 3, b.nextPiece(), entIdx, [1, 0, 0, 0]);
    } else if (k === 4) {
      // Har Gow: pearlescent crystal shrimp dumpling with 11 fine fan pleats!
      const prof: [number, number, number, number][] = [
        [0.05 * R, -0.46 * R, 0.15, 0],
        [0.94 * R, -0.28 * R, 0.28, 0.2],
        [1.04 * R, 0.16 * R, 0.40, 0.55],
        [0.72 * R, 0.58 * R, 0.52, 0.85],
        [0.03 * R, 0.74 * R, 0.65, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, prof, segs, 2, pid, entIdx, [4, 0, 0, 0], (ang, pf) =>
        (1 + 0.14 * Math.sin(ang * 2)) * (1 + 0.08 * Math.sin(ang * 11) * Math.sin(pf * Math.PI)),
      );
    } else {
      // Dan Tat: fluted golden puff-pastry egg tart with glossy yellow custard dome!
      const tartProf: [number, number, number, number][] = [
        [0.05 * R, -0.42 * R, 0.18, 0],
        [0.82 * R, -0.36 * R, 0.28, 0.2],
        [1.05 * R, 0.34 * R, 0.45, 0.85],
        [0.82 * R, 0.42 * R, 0.55, 1.0],
      ];
      b.addLathe(pos, uAx, vAx, up, tartProf, segs, 2, pid, entIdx, [6, 0, 0, 0], (ang, pf) =>
        1 + 0.06 * Math.sin(ang * 16) * pf,
      );
      b.addSphere(vAdd(pos, vMul(up, 0.30 * R)), 0.72 * R, 6, 12, 3, b.nextPiece(), entIdx, [2, 0, 0, 0]);
    }
  };

  // Helper: woven bamboo steamer collar ring around helix ends
  const addBambooRing = (pos: V3, uAx: V3, vAx: V3, wAx: V3, R: number, h: number, entIdx: number) => {
    const prof: [number, number, number, number][] = [
      [R * 0.90, -h, 0.2, 0],
      [R * 1.08, -h, 0.35, 0.2],
      [R * 1.10, h, 0.45, 0.8],
      [R * 0.90, h, 0.3, 1.0],
    ];
    b.addLathe(pos, uAx, vAx, wAx, prof, segs, 0, b.nextPiece(), entIdx, [0, 0, 0, 0]);
  };

  // ---- PROTEINS: Each α-helix IS a tight stacked tower of plump dim sum dumplings stuck together! ----
  const totalTurns = motifs.helices.reduce((s, h) => s + h.turns.length, 0);
  const turnStride = totalTurns > 150 ? 2 : 1;
  for (const hx of motifs.helices) {
    const baseKind = (hx.index + seed) % 6;
    const [u0, v0] = basisFromDir(hx.axisDir);
    // Woven bamboo steamer basket collar rings cradling the ends (and mid-tier on long helices)
    addBambooRing(hx.startPos, u0, v0, hx.axisDir, 2.95, 0.52, hx.entityIdx);
    addBambooRing(hx.endPos, u0, v0, hx.axisDir, 2.95, 0.52, hx.entityIdx);
    if (hx.length > 15) {
      addBambooRing(hx.center, u0, v0, hx.axisDir, 3.05, 0.42, hx.entityIdx);
    }

    // Subtle central rosewood skewer linking the stacked dumplings
    b.addTube([hx.startPos, hx.endPos], () => 0.34, 8, 1, b.nextPiece(), hx.entityIdx, { elem: [1, 0, 0, 0] });

    // Place tightly stacked plump dumplings right along the helix axis so every turn touches the next!
    const nStack = Math.max(hx.turns.length, Math.max(2, Math.round(hx.length / 3.6)));
    const step = turnStride;
    for (let ti = 0; ti < nStack; ti += step) {
      const f = nStack === 1 ? 0.5 : (ti + 0.5) / nStack;
      const pos = vLerp(hx.startPos, hx.endPos, f);
      const refTurn = hx.turns[Math.min(hx.turns.length - 1, Math.floor(f * hx.turns.length))];
      const dumR = step > 1 ? 2.95 : 2.62;
      addDumpling(pos, refTurn.radial, refTurn.binormal, hx.axisDir, dumR, baseKind + ti, hx.entityIdx);
    }
  }

  // ---- BETA-STRANDS: Woven bamboo steamer slat baskets packed with plump pleated dumplings! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, () => 1.05, 10, 0, b.nextPiece(), st.entityIdx, {
      elliptical: [1.55, 0.34],
      capEnds: true,
      hints,
      elem: [0, 0, 0, 0],
    });
    // Seat plump dim sum dumplings squarely along the outer face of each strand (e.g. GFP beta-barrel!)
    const nDum = Math.max(1, Math.min(3, Math.round(st.length / 5.5)));
    for (let d = 0; d < nDum; d++) {
      const k = Math.min(st.spine.length - 1, Math.floor(((d + 0.5) / nDum) * st.spine.length));
      const sp = st.spine[k];
      const outDir = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
      addDumpling(vAdd(sp.pos, vMul(outDir, 1.05)), sp.tan, sp.normal, outDir, 2.08, (st.index + d + seed) % 6, st.entityIdx);
    }
  }

  // ---- LOOPS: Sleek tapered rosewood chopsticks with 24k gold collar bands! ----
  for (const lp of motifs.loops) {
    const pts = lp.spine.map((s) => s.pos);
    if (pts.length < 2) continue;
    b.addTube(pts, () => 0.44, 8, 1, b.nextPiece(), lp.entityIdx, { elem: [1, 0, 0, 0], capEnds: true });
    const midSp = lp.spine[Math.floor(lp.spine.length * 0.5)];
    const [lu, lv] = basisFromDir(midSp.tan);
    b.addLathe(midSp.pos, lu, lv, midSp.tan, [[0.62, -0.52, 0.3, 0], [0.64, 0.52, 0.3, 1]], 10, 1, b.nextPiece(), lp.entityIdx, [2, 0, 0, 0]);
    if (lp.length > 18) {
      const count = Math.min(5, Math.floor(lp.length / 15));
      for (let c = 1; c <= count; c++) {
        const sp = lp.spine[Math.floor((c / (count + 1)) * (lp.spine.length - 1))];
        addDumpling(sp.pos, sp.normal, sp.binormal, sp.tan, 2.05, (lp.index + c) % 6, lp.entityIdx);
      }
    }
  }

  // ---- DNA / RNA: Woven bamboo steamer rails + plump dim sum dumplings on EVERY base-pair rung! ----
  for (const rl of motifs.rails) {
    const pts = rl.spine.map((s) => s.pos);
    b.addTube(pts, () => 0.72, 10, 0, b.nextPiece(), rl.entityIdx, { capEnds: true, elem: [0, 0, 0, 0] });
  }
  const bpStride = motifs.basePairs.length > 56 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStride) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.28, 6, 1, b.nextPiece(), bp.entityIdx, { elem: [1, 0, 0, 0] });
    const dumR = bp.isPaired ? 2.35 : 1.72;
    addDumpling(bp.mid, bp.dir, bp.binormal, bp.normal, dumR, (bp.isPurine ? 0 : 2) + (i % 4), bp.entityIdx);
  }

  return b.finish();
}

// =========================================================================
// 2. SPAGHETTI: 3-strand twirled spaghetti helices + ruffled lasagna sheets + meatballs & drips!
// =========================================================================
export function buildMacroSpaghetti(motifs: MacroMotifs, seed: number, viewY: V3): MeshData {
  const b = new MacroMeshBuilder();
  const grav = vMul(vNorm(viewY), -1);

  const addMeatball = (pos: V3, R: number, entIdx: number, salt: number) => {
    const pid = b.nextPiece();
    b.addSphere(pos, R, 9, 14, 1, pid, entIdx, [0, 0, 0, 0], (x, y, z) =>
      1 + 0.11 * Math.sin(x * 7 + salt) * Math.cos(y * 6 - salt) + 0.07 * Math.sin(z * 11 + salt * 2),
    );
    // Glossy crimson marinara blanket + bold gravity drips!
    const topPos = vAdd(pos, vMul(viewY, R * 0.45));
    b.addSphere(topPos, R * 0.90, 8, 12, 2, b.nextPiece(), entIdx, [0, 0, 0, 0]);
    for (let dr = 0; dr < 2; dr++) {
      const [ru, rv] = basisFromDir(viewY);
      const off = dr === 0 ? ([0, 0, 0] as V3) : vAdd(vMul(ru, R * 0.45), vMul(rv, R * 0.25));
      const dripStart = vAdd(vAdd(pos, off), vMul(grav, R * 0.55));
      const dripEnd = vAdd(dripStart, vMul(grav, R * (1.7 + 0.9 * hash1(salt * 19 + dr * 7))));
      b.addTube(
        [dripStart, vLerp(dripStart, dripEnd, 0.55), dripEnd],
        (f) => (f > 0.72 ? R * 0.36 : R * (0.34 * (1 - f * 0.58))),
        8,
        2,
        b.nextPiece(),
        entIdx,
        { capEnds: true },
      );
    }
    // Pair of lush bright-green cupped sweet basil leaves fanning beside the meatball!
    const [lu, lv] = basisFromDir(viewY);
    b.addLeaf(vAdd(pos, vMul(lu, R * 0.65)), vAdd(lu, vMul(viewY, 0.55)), viewY, R * 2.15, R * 0.92, 0.26, 3, b.nextPiece(), entIdx);
    b.addLeaf(vAdd(pos, vMul(lv, R * 0.65)), vAdd(lv, vMul(viewY, 0.45)), viewY, R * 1.85, R * 0.80, 0.24, 3, b.nextPiece(), entIdx);
    // Snowy Parmigiano crumbs atop marinara!
    for (let k = 0; k < 4; k++) {
      const a = k * 1.65 + salt;
      const off = vAdd(vMul(viewY, R * 1.05), vAdd(vMul(lu, Math.cos(a) * R * 0.55), vMul(lv, Math.sin(a) * R * 0.55)));
      b.addSphere(vAdd(pos, off), R * 0.20, 4, 6, 4, b.nextPiece(), entIdx);
    }
  };

  // ---- PROTEINS: Helices = 3 intertwined twirled golden spaghetti strands + rich marinara & meatballs! ----
  const strandCount = motifs.lod < 0.65 ? 2 : 3;
  for (const hx of motifs.helices) {
    for (let s = 0; s < strandCount; s++) {
      const ph = (s / strandCount) * Math.PI * 2;
      const pts: V3[] = hx.spine.map((sp, k) => {
        const tw = ph + k * 0.75;
        const r = 0.52;
        return vAdd(sp.pos, vAdd(vMul(sp.normal, Math.cos(tw) * r), vMul(sp.binormal, Math.sin(tw) * r)));
      });
      b.addTube(pts, () => 0.40, 8, 0, b.nextPiece(), hx.entityIdx, { capEnds: true });
    }
    // Drizzled glossy marinara sauce ribbon weaving along the outer helix face!
    if (hx.spine.length >= 3) {
      const saucePts = hx.spine.slice(0, Math.max(3, Math.floor(hx.spine.length * 0.65))).map((sp) =>
        vAdd(sp.pos, vMul(sp.normal, 0.62)),
      );
      b.addTube(saucePts, (f) => 0.52 * (0.65 + 0.55 * Math.sin(f * Math.PI)), 8, 2, b.nextPiece(), hx.entityIdx, { capEnds: true });
    }
    // Generous savory meatball drenched in marinara on every helix!
    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    const mbPos = vAdd(midT.axisPos, vMul(midT.radial, midT.radius * 0.92));
    addMeatball(mbPos, 2.25, hx.entityIdx, hx.index + seed);
  }

  // ---- BETA-STRANDS: Broad ruffled lasagna / pappardelle pasta ribbons + cherry tomatoes & basil! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, (f, ang) => 0.95 * (1 + 0.14 * Math.sin(f * 18) * Math.abs(Math.cos(ang))), 12, 0, b.nextPiece(), st.entityIdx, {
      elliptical: [1.55, 0.24],
      capEnds: true,
      hints,
    });
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    if (st.index % 2 === 0) {
      b.addSphere(vAdd(sp.pos, vMul(sp.binormal, 0.95)), 1.28, 7, 10, 5, b.nextPiece(), st.entityIdx);
    } else {
      b.addLeaf(vAdd(sp.pos, vMul(sp.binormal, 0.7)), sp.tan, sp.binormal, 2.8, 1.2, 0.25, 3, b.nextPiece(), st.entityIdx);
    }
  }
  // Place a hero braised meatball + marinara pool right on each whole beta-sheet center!
  for (const sh of motifs.sheets) {
    addMeatball(vAdd(sh.center, vMul(sh.normal, 1.5)), 2.55, sh.entityIdx, sh.sheetId * 7 + seed);
  }

  // ---- LOOPS: Twinned spaghetti strands with long hanging marinara drips! ----
  for (const lp of motifs.loops) {
    const pts = lp.spine.map((s) => s.pos);
    if (pts.length < 2) continue;
    b.addTube(pts, () => 0.42, 8, 0, b.nextPiece(), lp.entityIdx, { capEnds: true });
    if (lp.length > 10) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      const end = vAdd(sp.pos, vMul(grav, 3.6));
      b.addTube([sp.pos, vLerp(sp.pos, end, 0.6), end], (f) => (f > 0.72 ? 0.62 : 0.34), 8, 2, b.nextPiece(), lp.entityIdx, { capEnds: true });
    }
  }

  // ---- DNA / RNA: Twin twisted spaghetti rails + saucy meatball, basil & cherry-tomato rungs! ----
  for (const rl of motifs.rails) {
    for (let s = 0; s < 2; s++) {
      const ph = s * Math.PI;
      const pts = rl.spine.map((sp, k) =>
        vAdd(sp.pos, vAdd(vMul(sp.normal, Math.cos(ph + k * 0.6) * 0.45), vMul(sp.binormal, Math.sin(ph + k * 0.6) * 0.45))),
      );
      b.addTube(pts, () => 0.44, 8, 0, b.nextPiece(), rl.entityIdx, { capEnds: true });
    }
  }
  const bpStep = motifs.basePairs.length > 36 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.34, 7, 0, b.nextPiece(), bp.entityIdx);
    if (i % (bpStep * 2) === 0) {
      addMeatball(bp.mid, bp.isPaired ? 1.85 : 1.38, bp.entityIdx, i * 11 + seed);
    } else {
      b.addSphere(bp.mid, 1.22, 7, 10, 5, b.nextPiece(), bp.entityIdx);
      b.addLeaf(bp.mid, bp.dir, bp.normal, 2.3, 0.95, 0.24, 3, b.nextPiece(), bp.entityIdx);
    }
  }

  return b.finish();
}

// =========================================================================
// 3. KOMPOT: Glass preserve-jar cylinder helices with crimped red-gold lids + cherry beta-sheets!
// =========================================================================
export function buildMacroKompot(motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();
  const segs = motifs.lod < 0.6 ? 14 : 20;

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

  // ---- PROTEINS: Each α-helix IS a curved/upright glass kompót preserve jar with crimped lid! ----
  for (const hx of motifs.helices) {
    const [u, v] = basisFromDir(hx.axisDir);
    const halfH = Math.max(2.4, Math.min(7.5, hx.length * 0.46));
    addJar(hx.center, u, v, hx.axisDir, 2.55, halfH, hx.entityIdx, (hx.index + seed) % 3);
  }

  // ---- BETA-STRANDS: Glistening ruby-syrup glass ribbons studded with plump 3D sour cherries & leaves! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, () => 0.85, 10, 2, b.nextPiece(), st.entityIdx, { elliptical: [1.35, 0.35], capEnds: true, hints });
    const step = Math.max(1, Math.floor(st.spine.length / 2));
    for (let k = Math.floor(step * 0.5); k < st.spine.length; k += step) {
      const sp = st.spine[k];
      const chPos = vAdd(sp.pos, vMul(sp.binormal, 1.05));
      b.addSphere(chPos, 1.15, 7, 10, 1, b.nextPiece(), st.entityIdx);
      b.addLeaf(chPos, sp.normal, sp.binormal, 1.9, 0.72, 0.22, 5, b.nextPiece(), st.entityIdx);
    }
  }

  // ---- LOOPS: Glistening ruby-syrup conduits + occasional orchard cherries! ----
  for (const lp of motifs.loops) {
    const pts = lp.spine.map((s) => s.pos);
    if (pts.length < 2) continue;
    b.addTube(pts, () => 0.48, 8, 2, b.nextPiece(), lp.entityIdx, { capEnds: true });
    if (lp.length > 16) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      b.addSphere(sp.pos, 1.22, 7, 10, 1, b.nextPiece(), lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Ruby-syrup glass rails + glossy cherry base-pairs + stem preserve jars! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), () => 0.62, 10, 2, b.nextPiece(), rl.entityIdx, { capEnds: true });
  }
  for (let i = 0; i < motifs.basePairs.length; i++) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.26, 6, 5, b.nextPiece(), bp.entityIdx);
    if (i % 5 === 2 && bp.isPaired) {
      const [u, v] = basisFromDir(bp.normal);
      addJar(bp.mid, u, v, bp.normal, 1.75, 2.25, bp.entityIdx, (i + seed) % 3);
    } else {
      b.addSphere(bp.mid, bp.isPaired ? 1.12 : 0.85, 7, 10, 1, b.nextPiece(), bp.entityIdx);
      if (i % 2 === 0) b.addLeaf(bp.mid, bp.dir, bp.normal, 1.65, 0.62, 0.2, 5, b.nextPiece(), bp.entityIdx);
    }
  }

  return b.finish();
}

// =========================================================================
// 4. SLOVAK FOLK: Embroidered folk β-sheet tapestries + blooming tulip/rose α-helices!
// =========================================================================
export function buildMacroSlovakFolk(motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();

  // Helper: authentic 3D blooming Slovak Folk tulip & embracing leaf plumes!
  const addFolkTulip = (ctr: V3, dir: V3, faceN: V3, R: number, entIdx: number, variant: number) => {
    const fwd = vNorm(dir);
    const nrm = vNorm(vSub(faceN, vMul(fwd, vDot(faceN, fwd))));
    const side = vNorm(vCross(fwd, nrm));
    // Central cobalt/crimson heart petal (`ss = 1`)
    b.addLeaf(ctr, fwd, nrm, R * 1.45, R * 0.56, -0.18, 1, b.nextPiece(), entIdx, [0.1, variant % 3, 0, 0]);
    // Two sweeping outer scarlet flame petals (`ss = 1`)
    for (const sgn of [-1, 1]) {
      const wingDir = vNorm(vAdd(fwd, vMul(side, sgn * 0.68)));
      b.addLeaf(ctr, wingDir, nrm, R * 1.32, R * 0.44, -0.14, 1, b.nextPiece(), entIdx, [0.5, variant % 3, 0, 0]);
      // Feathered emerald leaf plume embracing the base (`ss = 3`)
      const leafDir = vNorm(vAdd(vMul(fwd, 0.35), vMul(side, sgn * 1.05)));
      b.addLeaf(ctr, leafDir, nrm, R * 1.15, R * 0.34, 0.16, 3, b.nextPiece(), entIdx);
    }
    // Golden dotted scalloped rosette heart (`ss = 2`)
    b.addSphere(vAdd(ctr, vMul(fwd, R * 0.32)), R * 0.36, 6, 10, 2, b.nextPiece(), entIdx, [variant % 3, 0, 0, 0]);
    // Dancing painted folk berries above the tulip (`ss = 4`)
    for (let k = -1; k <= 1; k++) {
      const dotPos = vAdd(ctr, vAdd(vMul(fwd, R * 1.65), vMul(side, k * R * 0.42)));
      b.addSphere(dotPos, R * 0.16, 5, 7, 4, b.nextPiece(), entIdx, [(k + 2) * 0.3, 0, 0, 0]);
    }
  };

  // ---- PROTEINS: Whole β-sheets become embroidered folk tapestries with blooming tulips & Vajnory roses! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, () => 0.92, 10, 0, b.nextPiece(), st.entityIdx, { elliptical: [1.42, 0.28], capEnds: true, hints });
    // Embroider every alternating β-strand with an outward-facing Slovak folk tulip or Vajnory rose
    // (crucial for curved β-barrels like GFP where strands wrap 360 degrees around the fold!)
    if (st.index % 2 === 0) {
      const sp = st.spine[Math.floor(st.spine.length * 0.5)];
      const outN = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
      if (st.index % 4 === 0) {
        addFolkTulip(vAdd(sp.pos, vMul(outN, 0.85)), sp.tan, outN, 2.95, st.entityIdx, st.index + seed);
      } else {
        b.addSphere(vAdd(sp.pos, vMul(outN, 0.95)), 1.75, 8, 12, 2, b.nextPiece(), st.entityIdx);
        b.addLeaf(vAdd(sp.pos, vMul(outN, 0.75)), sp.tan, outN, 3.1, 1.1, 0.2, 3, b.nextPiece(), st.entityIdx);
        b.addLeaf(vAdd(sp.pos, vMul(outN, 0.75)), vMul(sp.tan, -1), outN, 3.1, 1.1, 0.2, 3, b.nextPiece(), st.entityIdx);
      }
    }
  }
  for (const sh of motifs.sheets) {
    // Grand embroidered folk tulip & Vajnory rose medallions blooming across the WHOLE beta-sheet!
    const numBlooms = Math.min(4, Math.max(2, Math.round(sh.strands.length * 0.75)));
    for (let k = 0; k < numBlooms; k++) {
      const st = sh.strands[Math.min(sh.strands.length - 1, Math.floor(((k + 0.5) / numBlooms) * sh.strands.length))];
      const sp = st.spine[Math.floor(st.spine.length * 0.5)];
      const outN = vDot(vSub(sp.pos, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
      addFolkTulip(vAdd(sp.pos, vMul(outN, 1.0)), sp.tan, outN, 3.65, sh.entityIdx, sh.sheetId + k + seed);
      // Mirror folk tulip blooming in opposite direction for classic symmetrical Slovak folk motif!
      addFolkTulip(vAdd(sp.pos, vMul(outN, 1.0)), vMul(sp.tan, -1), outN, 2.85, sh.entityIdx, sh.sheetId + k + 2 + seed);
    }
  }

  // ---- ALPHA-HELICES: Flowing painted vine ribbon bursting with large folk tulips & Vajnory roses! ----
  for (const hx of motifs.helices) {
    b.addTube(hx.spine.map((s) => s.pos), () => 0.72, 10, 0, b.nextPiece(), hx.entityIdx, { elliptical: [1.32, 0.38], capEnds: true });
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const pos = vAdd(t.caPos, vMul(t.radial, 0.85));
      if (ti % 2 === 0) {
        addFolkTulip(pos, t.radial, t.binormal, 2.95, hx.entityIdx, hx.index + ti);
      } else {
        // Plump swirled Vajnory rose medallion + sweeping emerald leaf plumes
        b.addSphere(pos, 1.85, 8, 12, 2, b.nextPiece(), hx.entityIdx);
        b.addLeaf(pos, t.binormal, t.radial, 3.2, 1.15, 0.22, 3, b.nextPiece(), hx.entityIdx);
        b.addLeaf(pos, vMul(t.binormal, -1), t.radial, 3.0, 1.05, 0.22, 3, b.nextPiece(), hx.entityIdx);
      }
    }
  }

  // ---- LOOPS: Calligraphic folk vine stems with dancing painted berries ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.44, 8, 0, b.nextPiece(), lp.entityIdx, { capEnds: true });
    if (lp.length > 12) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      b.addSphere(vAdd(sp.pos, vMul(sp.normal, 0.8)), 0.52, 5, 8, 4, b.nextPiece(), lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Embroidered folk vine rails + tulip & rose medallions on base-pair rungs! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), () => 0.64, 10, 0, b.nextPiece(), rl.entityIdx, { capEnds: true });
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.28, 6, 0, b.nextPiece(), bp.entityIdx);
    if (i % (bpStep * 2) === 0) {
      addFolkTulip(bp.mid, bp.dir, bp.normal, 1.48, bp.entityIdx, i + seed);
    } else {
      b.addSphere(bp.mid, 0.92, 7, 10, 2, b.nextPiece(), bp.entityIdx);
      b.addLeaf(bp.mid, bp.binormal, bp.normal, 1.65, 0.52, 0.16, 3, b.nextPiece(), bp.entityIdx);
    }
  }

  return b.finish();
}

// =========================================================================
// 5. CICMANY: Charred-spruce log timber β-sheet planks & α-helix beams with 3D white chalk diamonds!
// =========================================================================
export function buildMacroCicmany(motifs: MacroMotifs): MeshData {
  const b = new MacroMeshBuilder();

  // Helper: authentic 3D beveled Čičmany diamond plaque (baraní kosoštvorec) + lime-white pearl dots!
  const addCicmanyDiamond = (ctr: V3, uAx: V3, vAx: V3, nrm: V3, R: number, entIdx: number) => {
    const d1 = vNorm(vAdd(uAx, vAx));
    const d2 = vNorm(vSub(uAx, vAx));
    // Dark charred backing diamond (`ss = 2`)
    b.addBox(ctr, d1, d2, nrm, R * 0.92, R * 0.92, 0.24, 2, b.nextPiece(), entIdx, 0.5);
    // Crisp raised lime-white diamond border frame (`ss = 1`)
    const barT = R * 0.16;
    const barZ = 0.34;
    for (const sgn of [-1, 1]) {
      b.addBox(vAdd(ctr, vMul(d1, sgn * R * 0.80)), d1, d2, nrm, barT, R * 0.92, barZ, 1, b.nextPiece(), entIdx, 0.5);
      b.addBox(vAdd(ctr, vMul(d2, sgn * R * 0.80)), d1, d2, nrm, R * 0.92, barT, barZ, 1, b.nextPiece(), entIdx, 0.5);
    }
    // Central white 4-point cross-star & corner pearl dots (`ss = 3`)
    b.addBox(ctr, uAx, vAx, nrm, R * 0.55, barT * 0.85, barZ * 1.05, 3, b.nextPiece(), entIdx, 0.5);
    b.addBox(ctr, uAx, vAx, nrm, barT * 0.85, R * 0.55, barZ * 1.05, 3, b.nextPiece(), entIdx, 0.5);
    for (const ax of [uAx, vMul(uAx, -1), vAx, vMul(vAx, -1)]) {
      b.addSphere(vAdd(ctr, vAdd(vMul(ax, R * 1.28), vMul(nrm, 0.18))), R * 0.17, 5, 7, 3, b.nextPiece(), entIdx);
    }
  };

  // ---- PROTEINS: Beta-strands = chamfered dark charred-spruce timber planks with white chalk diamonds! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    const hints = st.spine.map((s) => s.normal);
    b.addTube(pts, () => 0.95, 8, 0, b.nextPiece(), st.entityIdx, {
      elliptical: [1.45, 0.36],
      capEnds: true,
      hints,
      physFn: (_f, ang, arc) => [arc * 0.42, ((ang / (Math.PI * 2)) - 0.5) * 2.2, 0, 0],
    });
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
    addCicmanyDiamond(vAdd(sp.pos, vMul(outB, 0.55)), sp.tan, sp.normal, outB, 1.95, st.entityIdx);
  }

  // ---- ALPHA-HELICES: Hand-hewn charred timber beams with white chalk bands & ram's-horn crests! ----
  for (const hx of motifs.helices) {
    b.addTube(hx.spine.map((s) => s.pos), () => 0.82, 8, 0, b.nextPiece(), hx.entityIdx, {
      elliptical: [1.22, 0.65],
      capEnds: true,
      physFn: (_f, ang, arc) => [arc * 0.46, ((ang / (Math.PI * 2)) - 0.5) * 2.4, 0, 0],
    });
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const pos = vAdd(t.caPos, vMul(t.radial, 0.80));
      if (ti % 2 === 0) {
        addCicmanyDiamond(pos, t.axisDir, t.binormal, t.radial, 1.55, hx.entityIdx);
      } else {
        b.addSphere(pos, 0.55, 5, 7, 3, b.nextPiece(), hx.entityIdx);
      }
    }
  }

  // ---- LOOPS: Slender dark timber rails with white chalk pearl dots ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.44, 6, 0, b.nextPiece(), lp.entityIdx, {
      capEnds: true,
      physFn: (_f, ang, arc) => [arc * 0.5, ((ang / (Math.PI * 2)) - 0.5) * 2.0, 0, 0],
    });
  }

  // ---- DNA / RNA: Charred timber double-helix rails + 3D white Čičmany diamonds on base pairs! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), () => 0.68, 8, 0, b.nextPiece(), rl.entityIdx, {
      capEnds: true,
      physFn: (_f, ang, arc) => [arc * 0.45, ((ang / (Math.PI * 2)) - 0.5) * 2.2, 0, 0],
    });
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.34, 6, 0, b.nextPiece(), bp.entityIdx);
    addCicmanyDiamond(bp.mid, bp.dir, bp.binormal, bp.normal, bp.isPaired ? 1.85 : 1.32, bp.entityIdx);
  }

  return b.finish();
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

  // ---- DNA / RNA: V-pleated origami double-helix rails + folded diamond paper-bird base-pair rungs! ----
  for (const rl of motifs.rails) {
    addPleatedStrip(rl.spine, 0.88, 0.52, 0, rl.entityIdx, 0.45);
  }
  for (const bp of motifs.basePairs) {
    const halfL = bp.length * 0.46;
    const peak = vAdd(bp.mid, vMul(bp.normal, 0.95));
    const pL = vAdd(bp.mid, vMul(bp.dir, -halfL));
    const pR = vAdd(bp.mid, vMul(bp.dir, halfL));
    const pF = vAdd(bp.mid, vMul(bp.binormal, 1.35));
    const pB = vAdd(bp.mid, vMul(bp.binormal, -1.35));
    const pid = b.nextPiece();
    b.addPaperQuad(pL, pF, pR, peak, bp.isPurine ? 2 : 1, pid, bp.entityIdx, 0.5, backOff);
    b.addPaperQuad(pL, peak, pR, pB, bp.isPurine ? 2 : 1, pid, bp.entityIdx, 0.5, backOff);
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

  // ---- BETA-STRANDS: Sleek glossy stretched anodized balloon tubes pinched at ends! ----
  for (const st of motifs.strands) {
    const pts = st.spine.map((s) => s.pos);
    b.addTube(
      pts,
      (f) => {
        const edge = Math.min(f, 1 - f) * 2;
        return 1.18 * (0.24 + 0.76 * Math.pow(Math.min(1, edge * 2.4), 0.4));
      },
      segs,
      1.85,
      b.nextPiece(),
      st.entityIdx,
      { acrossFn: (f) => Math.max(0, 1 - Math.min(f, 1 - f) * 6.0) },
    );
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

  // ---- DNA / RNA: Pinched glossy balloon rails + plump sausage-balloon base-pair rungs! ----
  for (const rl of motifs.rails) {
    const step = Math.max(1, Math.floor(rl.spine.length / Math.max(4, Math.round(rl.length / 5.5))));
    for (let i = 0; i < rl.spine.length - 1; i += step) {
      const j = Math.min(rl.spine.length - 1, i + step);
      addBalloonLink(rl.spine[i].pos, rl.spine[j].pos, 1.02, rl.index % 2 === 0 ? 0.15 : 1.85, rl.entityIdx);
    }
  }
  for (let i = 0; i < motifs.basePairs.length; i++) {
    const bp = motifs.basePairs[i];
    addBalloonLink(bp.pA, bp.pB, bp.isPaired ? 0.88 : 0.72, bp.isPurine ? 0.35 : 1.65, bp.entityIdx);
  }

  return b.finish();
}
