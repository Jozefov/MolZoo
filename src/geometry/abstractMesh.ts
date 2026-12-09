/**
 * Abstract & Sculptural 3D geometry builders for MolArt.
 *
 * Breaks small molecules completely free from literal ball-and-stick geometry while
 * keeping atomic coordinates strictly immutable (read-only).
 *
 * Sculptural modes:
 *   - 'crystal' : Faceted hexagonal / bipyramidal mineral crystal prisms erupting from atoms & spanning bonds
 *   - 'origami' : Sharp creased folded-paper wings, diamond bond bridges, and pleated ring fans
 *   - 'balloon' : Over-inflated pillowy chambers with pinched seam grooves and puffed ring cushions
 *   - 'totem'   : Bold irregular carved slabs, cantilevered fins, asymmetric plates & calligraphic ribbon struts
 *   - 'bubbles' : Inflated overlapping soap-bubble spheres + curved gossamer ring films
 *   - 'ribbon'  : Sweeping twisted 3D painterly ribbons & tapered wave blades tracing the molecular graph
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

export type AbstractKind = 'crystal' | 'origami' | 'balloon' | 'totem' | 'bubbles' | 'ribbon';

export interface AbstractOptions {
  kind: AbstractKind;
  seed?: number;
  showHydrogens?: boolean;
  /** Intensity of sculptural exaggeration (default 1.0). */
  intensity?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const PHYS_SCALE = 2.4;

class MeshBuilder {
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

  push(
    pos: V, nrm: V, t: number, around: number, across: number, ss: number,
    comp: number, atomId: number, faceY: number, endFlag: number, tan: V,
    px: number, py: number, pz: number, pw: number,
    cpk: readonly [number, number, number], zNorm: number, runU: number, pieceId: number, ctr: V,
  ): number {
    this.P.push(pos[0], pos[1], pos[2]);
    this.N.push(nrm[0], nrm[1], nrm[2]);
    this.SU.push(t, around, across, ss);
    this.IN.push(comp, atomId, faceY, endFlag);
    this.TG.push(tan[0], tan[1], tan[2]);
    this.PH.push(px * PHYS_SCALE, py * PHYS_SCALE, pz * PHYS_SCALE, pw * PHYS_SCALE);
    this.EL.push(cpk[0], cpk[1], cpk[2], zNorm);
    this.RN.push(runU, pieceId);
    this.CT.push(ctr[0], ctr[1], ctr[2]);
    return this.P.length / 3 - 1;
  }

  tri(a: number, b: number, c: number) {
    this.IDX.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.IDX.push(a, b, c, a, c, d);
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

function basisFrom(dir: V, fallbackA: V, fallbackB: V): [V, V, V] {
  const w = norm(dir);
  const ref = Math.abs(dot(w, fallbackA)) < 0.9 ? fallbackA : fallbackB;
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

/** Add a sharp pointed hexagonal/polygonal crystal spire from base `p0` along `axis` of length `L` and radius `R`. */
function addCrystalPrism(
  mb: MeshBuilder,
  p0: V,
  axis: V,
  L: number,
  R: number,
  sides: number,
  t: number,
  ss: number,
  comp: number,
  atomId: number,
  cpk: readonly [number, number, number],
  zNorm: number,
  pieceId: number,
  viewZ: V,
  doubleTerminated = false,
) {
  const [uAx, vAx, wAx] = basisFrom(axis, [0, 1, 0], [1, 0, 0]);
  const tipFrac = doubleTerminated ? 0.25 : 0.0;
  const shoulder = doubleTerminated ? 0.72 : 0.68;
  const pBase = add(p0, mul(wAx, -L * tipFrac));
  const pLow = add(p0, mul(wAx, L * (doubleTerminated ? 0.12 : 0.0)));
  const pHi = add(p0, mul(wAx, L * shoulder));
  const pTip = add(p0, mul(wAx, L));
  const ctr = add(p0, mul(wAx, L * 0.45));

  const ring = (c: V, rad: number, frac: number, endF: number) => {
    const ids: number[] = [];
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const pos = add(c, mul(radial, rad));
      const dV = dot(radial, viewZ);
      const fy = dV >= 0 ? 0.7 + 0.3 * dV : -0.7 + 0.3 * dV;
      ids.push(mb.push(pos, radial, t + frac, j / sides, Math.cos(ang), ss, comp, atomId, fy, endF, wAx, t * 1.3 + frac * L, Math.sin(ang) * rad, rad * 2, (j / sides) * 6.28 * rad, cpk, zNorm, frac, pieceId, ctr));
    }
    return ids;
  };

  const rLow = ring(pLow, R * (doubleTerminated ? 0.92 : 1.0), 0.15, 0);
  const rHi = ring(pHi, R * 0.78, shoulder, 0);
  const tipIdx = mb.push(pTip, wAx, t + 1, 0.5, 0, ss, comp, atomId, 0.95, 1, wAx, t * 1.3 + L, 0, R, 0, cpk, zNorm, 1, pieceId, ctr);
  const baseIdx = mb.push(pBase, mul(wAx, -1), t, 0.5, 0, ss, comp, atomId, -0.95, 1, wAx, t * 1.3, 0, R, 0, cpk, zNorm, 0, pieceId, ctr);

  for (let j = 0; j < sides; j++) {
    const j1 = (j + 1) % sides;
    mb.quad(rLow[j], rLow[j1], rHi[j1], rHi[j]);
    mb.tri(rHi[j], rHi[j1], tipIdx);
    mb.tri(baseIdx, rLow[j1], rLow[j]);
  }
}

/** Add a creased folded-paper origami diamond/wing between two points or radiating from a node. */
function addOrigamiWing(
  mb: MeshBuilder,
  pA: V,
  pB: V,
  width: number,
  foldHeight: number,
  foldDir: V,
  t: number,
  ss: number,
  comp: number,
  atomId: number,
  cpk: readonly [number, number, number],
  zNorm: number,
  pieceId: number,
) {
  const dir = sub(pB, pA);
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len < 1e-4) return;
  const T = mul(dir, 1 / len);
  const nrm = norm(sub(foldDir, mul(T, dot(foldDir, T))));
  const side = norm(cross(T, nrm));
  const mid = add(pA, mul(dir, 0.48));
  const ctr = mid;
  const ridge = add(mid, mul(nrm, foldHeight));
  const left = add(mid, mul(side, width));
  const right = add(mid, mul(side, -width));
  const backRidge = add(mid, mul(nrm, -foldHeight * 0.45));

  const addTri = (a: V, b: V, c: V, faceY: number, endF: number) => {
    const fn = norm(cross(sub(b, a), sub(c, a)));
    const ia = mb.push(a, fn, t, 0, -1, ss, comp, atomId, faceY, endF, T, t * 1.4, -width, foldHeight, 0, cpk, zNorm, 0, pieceId, ctr);
    const ib = mb.push(b, fn, t + 0.5, 0.5, 0, ss, comp, atomId, faceY, endF, T, t * 1.4 + len * 0.5, 0, foldHeight, width, cpk, zNorm, 0.5, pieceId, ctr);
    const ic = mb.push(c, fn, t + 1, 1, 1, ss, comp, atomId, faceY, endF, T, t * 1.4 + len, width, foldHeight, width * 2, cpk, zNorm, 1, pieceId, ctr);
    mb.tri(ia, ib, ic);
  };

  // Top creased paper wings (two crisp triangular facets meeting at the central spine)
  addTri(pA, ridge, left, 0.95, 0);
  addTri(pA, right, ridge, 0.85, 0);
  addTri(ridge, pB, left, 0.92, 0);
  addTri(ridge, right, pB, 0.82, 0);
  // Underside paper fold so it's a solid folded prism
  addTri(pA, left, backRidge, -0.85, 0);
  addTri(pA, backRidge, right, -0.85, 0);
  addTri(backRidge, left, pB, -0.85, 0);
  addTri(backRidge, pB, right, -0.85, 0);
}

/** Add an inflated, organically lumpy / pinched pillow sphere (for Balloon, Bubbles, Totem). */
function addSculptedSphere(
  mb: MeshBuilder,
  ctr: V,
  rx: number,
  ry: number,
  rz: number,
  axX: V,
  axY: V,
  axZ: V,
  lat: number,
  lon: number,
  lumpAmp: number,
  lumpFreq: number,
  seed: number,
  t: number,
  ss: number,
  comp: number,
  atomId: number,
  cpk: readonly [number, number, number],
  zNorm: number,
  pieceId: number,
  viewZ: V,
) {
  const base = mb.P.length / 3;
  for (let i = 0; i <= lat; i++) {
    const v = i / lat;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const across = (v - 0.5) * 2;
    for (let j = 0; j <= lon; j++) {
      const u = j / lon;
      const th = u * Math.PI * 2;
      const ct = Math.cos(th), st = Math.sin(th);
      const lx = sp * ct, ly = cp, lz = sp * st;
      const lump =
        lumpAmp > 0
          ? 1 +
            lumpAmp *
              (0.55 * Math.sin(lx * lumpFreq + seed) * Math.cos(ly * lumpFreq - seed * 0.7) +
                0.45 * Math.sin(lz * (lumpFreq * 1.4) + seed * 1.9))
          : 1;
      const px = ctr[0] + (axX[0] * lx * rx + axY[0] * ly * ry + axZ[0] * lz * rz) * lump;
      const py = ctr[1] + (axX[1] * lx * rx + axY[1] * ly * ry + axZ[1] * lz * rz) * lump;
      const pz = ctr[2] + (axX[2] * lx * rx + axY[2] * ly * ry + axZ[2] * lz * rz) * lump;
      const nrm = norm([
        axX[0] * (lx / rx) + axY[0] * (ly / ry) + axZ[0] * (lz / rz),
        axX[1] * (lx / rx) + axY[1] * (ly / ry) + axZ[1] * (lz / rz),
        axX[2] * (lx / rx) + axY[2] * (ly / ry) + axZ[2] * (lz / rz),
      ]);
      const tan = norm([axX[0] * -st + axZ[0] * ct, axX[1] * -st + axZ[1] * ct, axX[2] * -st + axZ[2] * ct]);
      const dV = dot(nrm, viewZ);
      const fy = dV >= 0 ? 0.65 + 0.35 * dV : -0.65 + 0.35 * dV;
      const rAvg = (rx + ry + rz) / 3;
      mb.push(
        [px, py, pz], nrm, t, u, across, ss, comp, atomId, fy, 0, tan,
        t * 1.4 + (u - 0.5) * 3.14 * rAvg, (v - 0.5) * 3.14 * rAvg, rAvg * 2, u * 6.28 * rAvg,
        cpk, zNorm, u, pieceId, ctr,
      );
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a0 = base + i * stride + j;
      mb.quad(a0, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  }
}

/** Add a sweeping twisted sculptural ribbon / blade between pA and pB (for Ribbon & Totem modes). */
function addTwistedRibbon(
  mb: MeshBuilder,
  pA: V,
  pB: V,
  width: number,
  thick: number,
  twist: number,
  bow: number,
  tA: number,
  tB: number,
  ss: number,
  comp: number,
  atomId: number,
  cpk: readonly [number, number, number],
  zNorm: number,
  pieceId: number,
  viewZ: V,
) {
  const dir = sub(pB, pA);
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len < 1e-4) return;
  const T = mul(dir, 1 / len);
  const [u0, v0] = basisFrom(T, viewZ, [0, 1, 0]);
  const STEPS = 10, PROF = 10;
  const base = mb.P.length / 3;

  for (let i = 0; i <= STEPS; i++) {
    const f = i / STEPS;
    const swell = 0.55 + 0.75 * Math.sin(Math.PI * f);
    const wCur = width * swell;
    const hCur = thick * (0.7 + 0.4 * Math.sin(Math.PI * f));
    const arch = bow * Math.sin(Math.PI * f);
    const ctr = add(add(pA, mul(dir, f)), mul(u0, arch));
    const angT = (f - 0.5) * twist;
    const caT = Math.cos(angT), saT = Math.sin(angT);
    const e1 = add(mul(u0, caT), mul(v0, saT));
    const e2 = add(mul(u0, -saT), mul(v0, caT));
    const tVal = tA + (tB - tA) * f;
    for (let j = 0; j <= PROF; j++) {
      const u = j / PROF;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Superellipse flat ribbon cross-section
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.55) * wCur;
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.55) * hCur;
      const pos = add(add(ctr, mul(e1, sx)), mul(e2, sy));
      const nrm = norm(add(mul(e1, ca / Math.max(0.08, wCur)), mul(e2, sa / Math.max(0.08, hCur))));
      const faceY = Math.abs(sa) > 0.35 ? (sa >= 0 ? 0.9 : -0.9) : 0.15;
      mb.push(
        pos, nrm, tVal, u, ca, ss, comp, atomId, faceY, 0, T,
        (tA + f * len) * 1.2, ca * wCur, hCur * 2, u * 4 * wCur,
        cpk, zNorm, f, pieceId, ctr,
      );
    }
  }
  const stride = PROF + 1;
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < PROF; j++) {
      const a0 = base + i * stride + j;
      mb.quad(a0, a0 + stride, a0 + stride + 1, a0 + 1);
    }
  }
}

/** Add an extruded, sculpted, slightly irregular ring plaque / fan / cushion. */
function addRingSculpture(
  mb: MeshBuilder,
  mol: Molecule,
  ringIdx: number,
  kind: AbstractKind,
  seed: number,
  viewZ: V,
  viewX: V,
  viewY: V,
) {
  const ring = mol.rings[ringIdx];
  const ctr: V = [ring.center[0], ring.center[1], ring.center[2]];
  const n0: V = [ring.normal[0], ring.normal[1], ring.normal[2]];
  const nrm: V = dot(n0, viewZ) >= 0 ? n0 : mul(n0, -1);
  const [uAx, vAx] = basisFrom(nrm, viewX, viewY);
  const a0 = mol.atoms[ring.atoms[0]];
  const pieceId = ring.index + 1;

  if (kind === 'bubbles') {
    // Delicate thin shimmering soap-film disc stretched across the ring
    const segs = 20;
    const rad = ring.radius * 0.96;
    const bulge = 0.24 * (hash(ring.index * 7 + seed) - 0.5);
    const cTop = add(ctr, mul(nrm, bulge));
    const cIdx = mb.push(cTop, nrm, a0.t, 0.5, 0, 1, ring.componentIndex, a0.index, 0.95, 0, uAx, ring.index * 4, 0, 0.08, 0, a0.cpk, 0.06, 0.5, pieceId, ctr);
    for (let j = 0; j < segs; j++) {
      const u = j / segs, ang = u * Math.PI * 2;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const p = add(ctr, mul(radial, rad));
      mb.push(p, nrm, a0.t + u, u, Math.cos(ang), 1, ring.componentIndex, a0.index, 0.9, 0, uAx, ring.index * 4 + Math.cos(ang) * rad, Math.sin(ang) * rad, 0.08, u * 6.28 * rad, a0.cpk, 0.06, u, pieceId, ctr);
    }
    for (let j = 0; j < segs; j++) {
      mb.tri(cIdx, cIdx + 1 + j, cIdx + 1 + ((j + 1) % segs));
    }
    return;
  }

  if (kind === 'origami') {
    // Pleated origami rosette / star fan inside the ring!
    const peak = add(ctr, mul(nrm, 0.55 + 0.35 * hash(ring.index * 19 + seed)));
    const back = add(ctr, mul(nrm, -0.32));
    for (let i = 0; i < ring.atoms.length; i++) {
      const ia = ring.atoms[i], ib = ring.atoms[(i + 1) % ring.atoms.length];
      const pA: V = [mol.coords[3 * ia], mol.coords[3 * ia + 1], mol.coords[3 * ia + 2]];
      const pB: V = [mol.coords[3 * ib], mol.coords[3 * ib + 1], mol.coords[3 * ib + 2]];
      const mid = add(mul(add(pA, pB), 0.5), mul(sub(mul(add(pA, pB), 0.5), ctr), 0.22));
      const atom = mol.atoms[ia];
      const ss = ROLE_CODE[atom.role];
      for (const [x, y, z, fy] of [
        [pA, mid, peak, 0.95],
        [mid, pB, peak, 0.85],
        [mid, pA, back, -0.85],
        [pB, mid, back, -0.9],
      ] as [V, V, V, number][]) {
        const fn = norm(cross(sub(y, x), sub(z, x)));
        const k0 = mb.push(x, fn, atom.t, 0, -1, ss, ring.componentIndex, ia, fy, 0, uAx, ring.index * 3, 0, 0.4, 0, atom.cpk, atom.atomicNumber / 100, 0, pieceId, ctr);
        const k1 = mb.push(y, fn, atom.t + 0.5, 0.5, 0, ss, ring.componentIndex, ia, fy, 0, uAx, ring.index * 3 + 1, 0.5, 0.4, 1, atom.cpk, atom.atomicNumber / 100, 0.5, pieceId, ctr);
        const k2 = mb.push(z, fn, atom.t + 1, 1, 1, ss, ring.componentIndex, ia, fy, 0, uAx, ring.index * 3 + 2, 1, 0.4, 2, atom.cpk, atom.atomicNumber / 100, 1, pieceId, ctr);
        mb.tri(k0, k1, k2);
      }
    }
    return;
  }

  if (kind === 'balloon') {
    // Puffy pillow cushion filling the ring
    addSculptedSphere(
      mb, ctr, ring.radius * 0.95, ring.radius * 0.95, ring.radius * 0.48,
      uAx, vAx, nrm, 14, 22, 0.08, 3.0, seed + ring.index * 11,
      a0.t, 1, ring.componentIndex, a0.index, a0.cpk, a0.atomicNumber / 100, pieceId, viewZ,
    );
    return;
  }

  if (kind === 'totem' || kind === 'ribbon') {
    // Bold irregular sculptural slab / asymmetric organic cut-out medallion
    const segs = kind === 'totem' ? Math.max(5, ring.size) : 22;
    const thick = kind === 'totem' ? 0.34 : 0.22;
    const scale = kind === 'totem' ? 1.18 : 1.05;
    const profile: V[] = [];
    for (let j = 0; j < segs; j++) {
      const ang = (j / segs) * Math.PI * 2;
      const wobble = 0.85 + 0.38 * hash(ring.index * 41 + j * 7 + seed);
      const r = ring.radius * scale * wobble;
      profile.push(add(mul(uAx, Math.cos(ang) * r), mul(vAx, Math.sin(ang) * r)));
    }
    for (const side of [1, -1]) {
      const fn = mul(nrm, side);
      const cPos = add(ctr, mul(fn, thick));
      const cIdx = mb.push(cPos, fn, a0.t, 0.5, 0, 1, ring.componentIndex, a0.index, side, 0, uAx, ring.index * 5, 0, thick * 2, 0, a0.cpk, 0.06, 0.5, pieceId, ctr);
      for (let j = 0; j < segs; j++) {
        const u = j / segs;
        const p = add(cPos, profile[j]);
        mb.push(p, fn, a0.t + u * ring.size * 0.5, u, Math.cos(u * 6.28), 1, ring.componentIndex, a0.index, side, 0, uAx, ring.index * 5 + Math.cos(u * 6.28) * ring.radius, Math.sin(u * 6.28) * ring.radius, thick * 2, u * 6.28 * ring.radius, a0.cpk, 0.06, u, pieceId, ctr);
      }
      for (let j = 0; j < segs; j++) {
        const j1 = (j + 1) % segs;
        if (side > 0) mb.tri(cIdx, cIdx + 1 + j, cIdx + 1 + j1);
        else mb.tri(cIdx, cIdx + 1 + j1, cIdx + 1 + j);
      }
    }
    const rimBase = mb.P.length / 3;
    for (let j = 0; j <= segs; j++) {
      const jj = j % segs;
      const u = j / segs;
      const rn = norm(profile[jj]);
      for (const side of [1, -1]) {
        const pos = add(add(ctr, profile[jj]), mul(nrm, side * thick));
        mb.push(pos, rn, a0.t + u * 2, u, side, 1, ring.componentIndex, a0.index, 0, 1, uAx, ring.index * 5 + u * 6, side * thick, thick * 2, u * 6, a0.cpk, 0.06, u, pieceId, ctr);
      }
    }
    for (let j = 0; j < segs; j++) {
      const i0 = rimBase + j * 2;
      mb.quad(i0, i0 + 1, i0 + 3, i0 + 2);
    }
  }
}

/** Build an abstract sculptural 3D display mesh from an immutable Molecule. */
export function buildAbstractMesh(mol: Molecule, options: AbstractOptions): MeshData {
  const kind = options.kind;
  const seed = options.seed ?? 7;
  const intensity = options.intensity ?? 1.0;
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const viewX: V = options.frameAxes?.[0] ?? [1, 0, 0];
  const viewY: V = options.frameAxes?.[1] ?? [0, 1, 0];
  const viewZ: V = options.frameAxes?.[2] ?? [0, 0, 1];

  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;

  // Centroid for radial outward growth (crystals, wings, totems)
  let cx = 0, cy = 0, cz = 0, cnt = 0;
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    cx += mol.coords[3 * a.index]; cy += mol.coords[3 * a.index + 1]; cz += mol.coords[3 * a.index + 2]; cnt++;
  }
  const center: V = cnt ? [cx / cnt, cy / cnt, cz / cnt] : [0, 0, 0];
  const posOf = (idx: number): V => [mol.coords[3 * idx], mol.coords[3 * idx + 1], mol.coords[3 * idx + 2]];

  const atomRing = new Int32Array(mol.atoms.length).fill(-1);
  for (const ring of mol.rings) for (const a of ring.atoms) if (atomRing[a] === -1) atomRing[a] = ring.index;

  const mb = new MeshBuilder();

  // ---------- 1. Rings ----------
  for (let ri = 0; ri < mol.rings.length; ri++) {
    if (mol.rings[ri].atoms.every((a) => visible[a])) {
      addRingSculpture(mb, mol, ri, kind, seed, viewZ, viewX, viewY);
    }
  }

  // ---------- 2. Atoms ----------
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    const ss = ROLE_CODE[a.role];
    const zNorm = a.atomicNumber / 100;
    const pieceId = atomRing[a.index] >= 0 ? atomRing[a.index] + 1 : a.componentIndex + 100 + Math.floor(a.t / 3);
    const outDir = norm(sub(p, center));
    const h1 = hash(a.index * 13.7 + seed * 3.1);
    const h2 = hash(a.index * 29.3 + seed * 5.7);
    const h3 = hash(a.index * 53.1 + seed * 1.9);

    if (kind === 'crystal') {
      // Sharp crystal cluster: 1 primary spire + 1-2 secondary side crystals erupting outward!
      const nSpikes = a.role === 'hetero' ? 3 : a.inRing ? 2 : 2;
      for (let k = 0; k < nSpikes; k++) {
        const hk = hash(a.index * 71 + k * 19 + seed);
        const jitter: V = [
          (hash(a.index * 11 + k * 3 + seed) - 0.5) * 1.4,
          (hash(a.index * 17 + k * 5 + seed) - 0.5) * 1.4,
          (hash(a.index * 23 + k * 7 + seed) - 0.5) * 1.4,
        ];
        const axis = norm(add(outDir, jitter));
        const len = (k === 0 ? 1.15 + 0.95 * hk : 0.65 + 0.55 * hk) * intensity * (a.role === 'hetero' ? 1.25 : 0.95);
        const rad = (k === 0 ? 0.34 + 0.16 * h2 : 0.22 + 0.12 * hk) * intensity;
        addCrystalPrism(mb, add(p, mul(axis, -0.22)), axis, len, rad, 6, a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ, true);
      }
    } else if (kind === 'origami') {
      // Folded triangular paper fin / crane wing perched on heteroatoms & outer nodes
      if (a.role === 'hetero' || a.degree <= 1 || h1 > 0.55) {
        const wingDir = norm(add(outDir, [(h1 - 0.5) * 0.8, (h2 - 0.5) * 0.8, (h3 - 0.5) * 0.8]));
        const tip = add(p, mul(wingDir, (0.95 + 0.75 * h2) * intensity));
        const foldN = norm(add(viewZ, [h1 - 0.5, h2 - 0.5, 0.3]));
        addOrigamiWing(mb, add(p, mul(wingDir, -0.25)), tip, (0.48 + 0.28 * h3) * intensity, 0.26 * intensity, foldN, a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId);
      }
    } else if (kind === 'balloon') {
      // Over-inflated pillowy balloon chambers (wildly puffed heteroatoms, subtly elongated rings)
      const baseR = (a.role === 'hetero' ? 0.95 : a.inRing ? 0.68 : 0.78) * (0.85 + 0.35 * h1) * intensity;
      const [uAx, vAx, wAx] = basisFrom(add(outDir, [h1 - 0.5, h2 - 0.5, h3 - 0.5]), viewX, viewY);
      addSculptedSphere(
        mb, p, baseR * (1.0 + 0.25 * h2), baseR * (0.92 + 0.18 * h3), baseR * 0.88,
        uAx, vAx, wAx, 16, 24, 0.09, 3.5, seed + a.index * 5,
        a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ,
      );
    } else if (kind === 'bubbles') {
      // Giant floating soap bubbles of wildly varying radii, plus tiny satellite foam bubbles!
      const rMain = (a.role === 'hetero' ? 1.15 : a.inRing ? 0.78 : 0.92) * (0.72 + 0.62 * h1) * intensity;
      addSculptedSphere(
        mb, p, rMain, rMain, rMain, viewX, viewY, viewZ, 18, 28, 0.03, 2.0, seed + a.index,
        a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ,
      );
      if (h2 > 0.45) {
        const satDir = norm([h1 - 0.5, h2 - 0.5, h3 - 0.5]);
        const satR = rMain * (0.28 + 0.24 * h3);
        const satP = add(p, mul(satDir, rMain * 0.82 + satR * 0.65));
        addSculptedSphere(
          mb, satP, satR, satR, satR, viewX, viewY, viewZ, 12, 18, 0, 1, seed,
          a.t + 0.3, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ,
        );
      }
    } else if (kind === 'totem') {
      // Bold irregular organic sculptures: oversized discs, carved oblate stones, asymmetrical pods
      const rBase = (a.role === 'hetero' ? 0.78 : 0.48) * (0.75 + 0.65 * h1) * intensity;
      const flat = a.role === 'hetero' ? 0.45 : 0.65;
      addSculptedSphere(
        mb, p, rBase * (0.85 + 0.45 * h2), rBase * (1.25 - 0.35 * h3), rBase * flat,
        viewX, viewY, viewZ, 10, 14, 0.16, 2.8, seed + a.index * 9,
        a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ,
      );
    } else if (kind === 'ribbon') {
      // Expressive flat calligraphic discs / splashes on key heteroatoms and terminal groups
      if (a.role === 'hetero' || a.degree <= 1) {
        const r = (0.58 + 0.38 * h1) * intensity;
        addSculptedSphere(
          mb, p, r * 1.15, r * 0.85, r * 0.32,
          viewX, viewY, viewZ, 12, 18, 0.14, 3.2, seed + a.index * 7,
          a.t, ss, a.componentIndex, a.index, a.cpk, zNorm, pieceId, viewZ,
        );
      }
    }
  }

  // ---------- 3. Bonds ----------
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    const pA = posOf(b.a), pB = posOf(b.b);
    const atomA = mol.atoms[b.a], atomB = mol.atoms[b.b];
    const dir = sub(pB, pA);
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    if (len < 1e-4) continue;
    const hb = hash(b.index * 37 + seed * 7.3);
    const owner = atomA.role === 'hetero' ? atomA : atomB;
    const ss = ROLE_CODE[owner.role];
    const pieceId = atomRing[owner.index] >= 0 ? atomRing[owner.index] + 1 : owner.componentIndex + 200 + Math.floor(owner.t / 3);

    if (kind === 'crystal') {
      // Faceted hexagonal crystal bar bridging atoms
      addCrystalPrism(mb, pA, dir, len, (0.20 + 0.08 * hb) * intensity, 6, atomA.t, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId, viewZ, false);
    } else if (kind === 'origami') {
      // Folded creased paper diamond bridge
      const foldDir = norm(add(viewZ, [(hb - 0.5) * 0.6, (hash(b.index * 19 + seed) - 0.5) * 0.6, 0.4]));
      addOrigamiWing(mb, pA, pB, (0.32 + 0.14 * hb) * intensity, (0.18 + 0.08 * hb) * intensity, foldDir, atomA.t, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId);
    } else if (kind === 'balloon') {
      // Pinched balloon-animal sausage link between puffed atom chambers
      const mid = mul(add(pA, pB), 0.5);
      const [uAx, vAx, wAx] = basisFrom(dir, viewZ, viewY);
      addSculptedSphere(
        mb, mid, 0.34 * intensity, 0.34 * intensity, len * 0.52,
        uAx, vAx, wAx, 10, 16, 0.06, 4.0, seed + b.index * 13,
        (atomA.t + atomB.t) * 0.5, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId, viewZ,
      );
    } else if (kind === 'bubbles') {
      // Small joining soap bubble at midpoint of long/chain bonds
      if (!b.inRing) {
        const mid = mul(add(pA, pB), 0.5);
        const r = 0.46 * intensity;
        addSculptedSphere(
          mb, mid, r, r, r, viewX, viewY, viewZ, 12, 18, 0.02, 2, seed,
          (atomA.t + atomB.t) * 0.5, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId, viewZ,
        );
      }
    } else if (kind === 'totem') {
      // Broad carved sculptural strut with slight twist
      addTwistedRibbon(
        mb, pA, pB, (0.36 + 0.18 * hb) * intensity, 0.14 * intensity,
        (hb - 0.5) * 1.4, (hb - 0.5) * 0.25,
        atomA.t, atomB.t, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId, viewZ,
      );
    } else if (kind === 'ribbon') {
      // Sweeping, undulating calligraphic ribbon blade!
      addTwistedRibbon(
        mb, pA, pB, (0.48 + 0.24 * hb) * intensity, 0.11 * intensity,
        (hb - 0.5) * 2.4, (hash(b.index * 59 + seed) - 0.5) * 0.55 * intensity,
        atomA.t, atomB.t, ss, b.componentIndex, owner.index, owner.cpk, owner.atomicNumber / 100, pieceId, viewZ,
      );
    }
  }

  return mb.finish();
}
