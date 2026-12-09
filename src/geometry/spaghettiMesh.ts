/**
 * Photorealistic Italian Spaghetti & Meatballs ("Spaghetti al Pomodoro e Polpette") 3D Sculpture Engine.
 *
 * Transforms the molecular graph into an appetizing, ultra-detailed Italian culinary sculpture:
 *   - `ss = 0`: Smooth intertwined bundles of 5-7 glossy al-dente semolina spaghetti strands
 *               winding organically along every molecular trail with silky gravity-draped ends
 *               and golden tomato-emulsion + marinara clinging near meatballs & forks!
 *   - `ss = 1`: Craggy, hand-rolled, pan-seared Italian beef & pork meatballs (polpette) nestled
 *               at ring centers and major hubs, with irregular minced-meat lumps & savory golden-brown crust.
 *   - `ss = 2`: Thick slow-simmered San Marzano marinara tomato sauce ladled in chunky scalloped pools
 *               over meatballs & noodle forks, oozing seamlessly into viscous gravity-pulled drips
 *               (`-viewY`) with pinched necks, plump hanging teardrops & mid-air falling droplets!
 *   - `ss = 3`: Lush cupped, quilted Italian sweet basil leaves (basilico) tucked asymmetrically
 *               beside meatballs and through spaghetti forks (facing the viewer!).
 *   - `ss = 4`: Generous freshly grated Parmigiano-Reggiano curls & snowy crumbs sitting visibly
 *               right atop the glossy marinara sauce and pasta!
 *   - `ss = 5`: Glossy roasted cherry tomatoes (pomodorini) accenting exposed outer branches.
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface SpaghettiOptions {
  /** Number of intertwined spaghetti strands per molecular trail (default 5). */
  strands?: number;
  /** Scale multiplier for meatballs, sauce drips & garnish (default 1.0). */
  scale?: number;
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

function basisFrom(dir: V, hint?: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = hint && Math.abs(dot(w, norm(hint))) < 0.92 ? norm(hint) : (Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0]);
  const u = norm(cross(ref, w));
  const v = norm(cross(w, u));
  return [u, v, w];
}

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

export function buildSpaghettiMesh(mol: Molecule, options: SpaghettiOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const scGlobal = options.scale ?? 1.0;
  const strandCount = Math.max(3, Math.min(8, options.strands ?? 5));
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const gravDown: V = mul(viewY, -1);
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

  let pieceCursor = 1;
  const pushV = (
    p: V, n: V, t: V, ss: number, u: number, v: number, pid: number, ao: number, aux: number,
    comp: number, atomIdx: number, elem: [number, number, number, number] = [0, 0, 0, 0],
  ) => {
    P.push(p[0], p[1], p[2]);
    N.push(n[0], n[1], n[2]);
    TG.push(t[0], t[1], t[2]);
    SU.push(comp * 10, u, v, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, aux, u, v);
    EL.push(elem[0], elem[1], elem[2], elem[3]);
    RN.push(u, pid);
    CT.push(p[0], p[1], p[2]);
  };

  /** Recompute smooth vertex normals across emitted triangles (seam-safe). */
  const recomputeNormals = (vStart: number, vCount: number, triStart: number, rings?: number, stride?: number) => {
    for (let i = vStart; i < vStart + vCount; i++) {
      N[3 * i] = 0; N[3 * i + 1] = 0; N[3 * i + 2] = 0;
    }
    for (let ti = triStart; ti < IDX.length; ti += 3) {
      const ia = IDX[ti], ib = IDX[ti + 1], ic = IDX[ti + 2];
      const ax = P[3 * ia], ay = P[3 * ia + 1], az = P[3 * ia + 2];
      const e1x = P[3 * ib] - ax, e1y = P[3 * ib + 1] - ay, e1z = P[3 * ib + 2] - az;
      const e2x = P[3 * ic] - ax, e2y = P[3 * ic + 1] - ay, e2z = P[3 * ic + 2] - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      N[3 * ia] += nx; N[3 * ia + 1] += ny; N[3 * ia + 2] += nz;
      N[3 * ib] += nx; N[3 * ib + 1] += ny; N[3 * ib + 2] += nz;
      N[3 * ic] += nx; N[3 * ic + 1] += ny; N[3 * ic + 2] += nz;
    }
    if (rings && stride && stride > 1) {
      const segs = stride - 1;
      for (let i = 0; i < rings; i++) {
        const a = vStart + i * stride;
        const b = a + segs;
        const sx = N[3 * a] + N[3 * b], sy = N[3 * a + 1] + N[3 * b + 1], sz = N[3 * a + 2] + N[3 * b + 2];
        N[3 * a] = sx; N[3 * a + 1] = sy; N[3 * a + 2] = sz;
        N[3 * b] = sx; N[3 * b + 1] = sy; N[3 * b + 2] = sz;
      }
    }
    for (let i = vStart; i < vStart + vCount; i++) {
      const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1;
      N[3 * i] /= l; N[3 * i + 1] /= l; N[3 * i + 2] /= l;
    }
  };

  /** Emit a smooth rounded spaghetti noodle strand with hemispherical end caps. */
  const addNoodleTube = (
    pts: V[], radius: number, segs: number, closed: boolean, ss: number, pid: number,
    comp: number, atomIdx: number, sauceAt: (p: V, f: number) => number,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const fullPts: V[] = [];
    const fullR: number[] = [];
    const fullF: number[] = [];
    if (!closed) {
      const tStart = norm(sub(pts[1], pts[0]));
      fullPts.push(sub(pts[0], mul(tStart, radius * 0.85)));
      fullR.push(radius * 0.14);
      fullF.push(0);
      fullPts.push(sub(pts[0], mul(tStart, radius * 0.30)));
      fullR.push(radius * 0.84);
      fullF.push(0.01);
    }
    for (let i = 0; i < M; i++) {
      fullPts.push(pts[i]);
      fullR.push(radius);
      fullF.push(i / Math.max(1, M - 1));
    }
    if (!closed) {
      const tEnd = norm(sub(pts[M - 1], pts[M - 2]));
      fullPts.push(add(pts[M - 1], mul(tEnd, radius * 0.30)));
      fullR.push(radius * 0.84);
      fullF.push(0.99);
      fullPts.push(add(pts[M - 1], mul(tEnd, radius * 0.85)));
      fullR.push(radius * 0.14);
      fullF.push(1);
    }

    const K = fullPts.length;
    const stride = segs + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    let [uAx, vAx] = basisFrom(sub(fullPts[1], fullPts[0]));

    for (let i = 0; i < K; i++) {
      const prev = fullPts[closed ? (i - 1 + K) % K : Math.max(0, i - 1)];
      const nxt = fullPts[closed ? (i + 1) % K : Math.min(K - 1, i + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      const r = fullR[i];
      const f = fullF[i];
      const baseSauce = sauceAt(fullPts[i], f);
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(fullPts[i], mul(radial, r));
        const upBias = 0.5 + 0.5 * dot(radial, viewY);
        const sauce = Math.min(1, baseSauce * (0.76 + 0.44 * upBias));
        const ao = Math.max(0, -dot(radial, viewY) * 0.24);
        pushV(pos, radial, tan, ss, f, j / segs, pid, ao, sauce, comp, atomIdx, [sauce, upBias, 0, 0]);
      }
    }
    const ringPairs = closed ? K : K - 1;
    for (let i = 0; i < ringPairs; i++) {
      const iNxt = (i + 1) % K;
      for (let j = 0; j < segs; j++) {
        const a0 = vStart + i * stride + j;
        const b0 = vStart + iNxt * stride + j;
        IDX.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    }
    recomputeNormals(vStart, K * stride, triStart, K, stride);
  };

  /** Emit a surface of revolution around `(ctr, uAx, vAx, wAx)`. */
  const addLathe = (
    ctr: V, uAx: V, vAx: V, wAx: V,
    prof: [number, number, number, number][],
    segs: number, ss: number, pid: number, comp: number, atomIdx: number,
    elem: [number, number, number, number],
    wobble?: (ang: number, pf: number) => number,
  ) => {
    const M = prof.length;
    const stride = segs + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    for (let i = 0; i < M; i++) {
      const pf = i / Math.max(1, M - 1);
      const [r0, z0, ao, aux] = prof[i];
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const mod = wobble ? wobble(ang, pf) : 1.0;
        const r = Math.max(0.002, r0 * mod);
        const radial = add(mul(uAx, ca), mul(vAx, sa));
        const pos = add(ctr, add(mul(radial, r), mul(wAx, z0)));
        const tan = add(mul(uAx, -sa), mul(vAx, ca));
        pushV(pos, radial, tan, ss, pf, j / segs, pid, ao, aux, comp, atomIdx, elem);
      }
    }
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < segs; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, M * stride, triStart, M, stride);
  };

  /** Emit an organic chunky glossy marinara sauce glob/saddle wrapping a noodle junction! */
  const addSauceGlob = (ctr: V, rx: number, ry: number, rz: number, sd: number, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    const LA = 10, LO = 16;
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    for (let i = 0; i <= LA; i++) {
      const phi = (i / LA) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const th = ((j % LO) / LO) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const w = 1.0 + 0.16 * Math.sin(th * 3 + phi * 4 + sd) + 0.08 * Math.cos(th * 5 - sd);
        const pos = add(ctr, add(add(mul(viewX, sp * ct * rx * w), mul(viewZ, sp * st * rz * w)), mul(viewY, cp * ry * w)));
        const nrm = norm(add(add(mul(viewX, sp * ct), mul(viewZ, sp * st)), mul(viewY, cp)));
        pushV(pos, nrm, viewX, 2, i / LA, j / LO, pid, Math.max(0, -cp * 0.25), 0, comp, atomIdx, [0, 0.4, 0, 0]);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);
  };

  // =========================================================================
  // 1. PLAN MEATBALL LOCATIONS (at chemical rings & major branch hubs!)
  // =========================================================================
  interface MeatballSite {
    center: V;
    radius: number;
    comp: number;
    atomIdx: number;
    seedId: number;
  }

  const meatballs: MeatballSite[] = [];
  const sortedRings = [...mol.rings].sort((a, b) => b.size - a.size || a.index - b.index);
  for (const ring of sortedRings) {
    const c: V = [ring.center[0], ring.center[1], ring.center[2]];
    const rM = Math.max(0.76, Math.min(1.16, ring.radius * 0.65)) * scGlobal;
    const pos = add(c, mul(viewZ, 0.22 * scGlobal));
    if (meatballs.some((m) => len(sub(m.center, pos)) < (m.radius + rM) * 0.96)) continue;
    meatballs.push({ center: pos, radius: rM, comp: ring.componentIndex, atomIdx: ring.atoms[0] ?? 0, seedId: meatballs.length * 43 + 17 });
  }

  const minMeatballs = Math.min(5, Math.max(2, Math.floor(mol.heavyAtomCount / 14)));
  if (meatballs.length < minMeatballs) {
    const hubs = mol.atoms
      .filter((a) => visible[a.index] && a.isHeavy && a.degree >= 2)
      .sort((a, b) => b.degree - a.degree || a.index - b.index);
    for (const a of hubs) {
      if (meatballs.length >= minMeatballs) break;
      const p = add(posOf(a.index), mul(viewZ, 0.18 * scGlobal));
      const rM = 0.88 * scGlobal;
      if (meatballs.some((m) => len(sub(m.center, p)) < (m.radius + rM) * 1.15)) continue;
      meatballs.push({ center: p, radius: rM, comp: a.componentIndex, atomIdx: a.index, seedId: meatballs.length * 59 + 31 });
    }
  }

  /** Sculpt a craggy, hand-rolled pan-seared Italian meatball (`ss = 1`) + chunky ladled marinara sauce cap (`ss = 2`)! */
  const addMeatball = (mb: MeatballSite) => {
    const pid = pieceCursor++;
    const LA = 24, LO = 32;
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const r0 = mb.radius;
    const sd = mb.seedId + seed * 19;

    // Chunky, organic hand-rolled ground-beef surface displacement (authentic crumbly sear lumps!)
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
        const dir = add(add(mul(viewX, sp * ct), mul(viewZ, sp * st)), mul(viewY, cp));
        const b = bumpAt(sp * ct, cp, sp * st);
        const r = r0 * b;
        const pos = add(mb.center, add(add(mul(viewX, sp * ct * r * 1.04), mul(viewZ, sp * st * r * 1.02)), mul(viewY, cp * r * 0.92)));
        const tan = norm(add(mul(viewX, -st), mul(viewZ, ct)));
        const searMask = Math.max(0, Math.min(1, (b - 0.95) * 4.8));
        const ao = Math.max(0, -cp * 0.45 + 0.22) + Math.max(0, (1.01 - b) * 4.2);
        pushV(pos, dir, tan, 1, i / LA, j / LO, pid, Math.min(0.86, ao), searMask, mb.comp, mb.atomIdx, [searMask, Math.max(0, cp), 0, 0]);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);

    // LADLED CHUNKY MARINARA SAUCE CAP hugging the upper & front dome with thick oozing drip tongues!
    const capPid = pieceCursor++;
    const cLA = 16, cLO = 30;
    const cStride = cLO + 1;
    const cStart = P.length / 3;
    const cTri = IDX.length;
    const dripAngles: number[] = [];
    for (let i = 0; i <= cLA; i++) {
      const f = i / cLA;
      for (let j = 0; j <= cLO; j++) {
        const th = ((j % cLO) / cLO) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        // Deep scalloped tongues dripping partway down the front & sides of the meatball
        const tongueWave = Math.sin(th * 3 + sd) * 0.19 + Math.cos(th * 5 - sd * 0.6) * 0.11;
        const skirtDrop = 0.56 + tongueWave;
        const phi = f * Math.PI * skirtDrop;
        const sp = Math.sin(phi), cp = Math.cos(phi);
        const b = bumpAt(sp * ct, cp, sp * st);
        const rimRoll = Math.sin(Math.min(1, (1 - f) * 4.2) * Math.PI * 0.5);
        const chunky = 0.042 * Math.sin(th * 7 + f * 10 + sd) * Math.cos(th * 11 - f * 8);
        const thick = r0 * (0.075 * rimRoll + 0.036 * (1 - f) + chunky * rimRoll);
        const r = r0 * b + thick;
        const pos = add(mb.center, add(add(mul(viewX, sp * ct * r * 1.04), mul(viewZ, sp * st * r * 1.02)), mul(viewY, cp * r * 0.92)));
        const dir = norm(add(add(mul(viewX, sp * ct), mul(viewZ, sp * st)), mul(viewY, cp)));
        const tan = norm(add(mul(viewX, -st), mul(viewZ, ct)));
        pushV(pos, dir, tan, 2, f, j / cLO, capPid, (1 - rimRoll) * 0.28, chunky, mb.comp, mb.atomIdx, [1 - rimRoll, 0, 0, 0]);
      }
    }
    for (let i = 0; i < cLA; i++) for (let j = 0; j < cLO; j++) {
      const a0 = cStart + i * cStride + j;
      IDX.push(a0, a0 + 1, a0 + cStride, a0 + 1, a0 + cStride + 1, a0 + cStride);
    }
    recomputeNormals(cStart, (cLA + 1) * cStride, cTri, cLA + 1, cStride);

    // Find the lowest front/side tongue angles so hanging drips connect RIGHT into the red sauce tongues!
    for (let k = 0; k < 2; k++) {
      const baseTh = Math.PI * (0.28 + k * 0.44) + (hash(mb.seedId + k * 23 + seed) - 0.5) * 0.25;
      dripAngles.push(baseTh);
    }
    return dripAngles;
  };

  /**
   * Sculpt a luscious, SEAMLESS gravity-pulled MARINARA SAUCE DRIP (`ss = 2`):
   *   - Smooth rounded dome root tucked inside the meatball/sauce glob (ZERO flat funnel tops!)
   *   - Viscous stretched neck -> plump heavy glossy teardrop -> optional falling droplet below!
   */
  const addSauceDrip = (
    origin: V, dripLen: number, neckR: number, withFallingDrop: boolean, seedOff: number,
    comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const [uAx, vAx, wAx] = basisFrom(gravDown, viewX); // +wAx points straight DOWNWARD!
    // Rounded closed dome root (z < 0) swelling organically into the sauce pool -> smooth meniscus -> hanging teardrop!
    const prof: [number, number, number, number][] = [
      [0.004, -neckR * 1.45, 0.30, 0],
      [neckR * 1.15, -neckR * 1.15, 0.24, 0],
      [neckR * 1.65, -neckR * 0.35, 0.18, 0], // plush rounded sauce meniscus hugging the source!
      [neckR * 1.38, dripLen * 0.12, 0.16, 0],
      [neckR * 0.74, dripLen * 0.34, 0.12, 0],
      [neckR * 0.46, dripLen * 0.56, 0.08, 0], // stretched glossy viscous thread
      [neckR * 0.66, dripLen * 0.72, 0.08, 0],
      [neckR * 1.16, dripLen * 0.86, 0.06, 0], // plump heavy tomato teardrop bulb!
      [neckR * 0.98, dripLen * 0.95, 0.10, 0],
      [neckR * 0.46, dripLen * 0.99, 0.16, 0],
      [0.004, dripLen * 1.01, 0.22, 0],
    ];
    addLathe(
      origin, uAx, vAx, wAx, prof, 14, 2, pid, comp, atomIdx, [0, 1, 0, 0],
      (ang, pf) => 1.0 + 0.08 * Math.sin(ang * 3 + seedOff) * Math.sin(pf * Math.PI),
    );

    if (withFallingDrop) {
      const gap = dripLen + neckR * (2.6 + 2.0 * hash(seedOff * 37 + seed));
      const dropR = neckR * (1.02 + 0.30 * hash(seedOff * 53 + seed));
      const dropCtr = add(origin, mul(gravDown, gap));
      const dProf: [number, number, number, number][] = [
        [0.003, -dropR * 1.65, 0.12, 0],
        [dropR * 0.38, -dropR * 1.05, 0.10, 0],
        [dropR * 0.86, -dropR * 0.30, 0.06, 0],
        [dropR * 1.04, dropR * 0.25, 0.06, 0],
        [dropR * 0.80, dropR * 0.76, 0.12, 0],
        [0.003, dropR * 1.02, 0.20, 0],
      ];
      addLathe(dropCtr, uAx, vAx, wAx, dProf, 14, 2, pieceCursor++, comp, atomIdx, [0, 1, 0, 0]);
    }
  };

  /** Sculpt a lush, camera-facing cupped & quilted SWEET BASIL LEAF (`ss = 3`)! */
  const addBasilLeaf = (
    stemBase: V, leafDir: V, faceNormal: V, leafLen: number, leafW: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const wL = norm(leafDir);
    const uL = norm(cross(faceNormal, wL));
    const vL = norm(cross(wL, uL)); // faces cleanly toward `faceNormal` (camera / light)!
    const NU = 12, NV = 10;
    const stride = NV + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;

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
        const pos = add(stemBase, add(add(mul(wL, uf * leafLen), mul(uL, lx)), mul(vL, archY + cupCurl + midrib + quilt)));
        const ao = (1.0 - uf) * 0.20 + Math.exp(-s * s * 24.0) * 0.22;
        pushV(pos, vL, wL, 3, uf, vf, pid, ao, Math.abs(s), comp, atomIdx, [Math.exp(-s * s * 24.0), quilt / Math.max(0.01, leafW), 0, 0]);
      }
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (NU + 1) * stride, triStart);
  };

  /** Emit a visible curled Parmigiano-Reggiano cheese shaving / crumb (`ss = 4`). */
  const addParmesanFlake = (
    ctr: V, uAx: V, vAx: V, wAx: V, rX: number, rY: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const base = P.length / 3;
    const pts: [number, number, number][] = [
      [-1, -0.6, 0.35], [0, -1, 0.10], [1, -0.5, 0.40],
      [-0.9, 0.6, 0.30], [0, 0.1, -0.05], [0.95, 0.7, 0.35],
    ];
    for (const [sx, sy, sz] of pts) {
      const p = add(ctr, add(add(mul(uAx, sx * rX), mul(vAx, sy * rY)), mul(wAx, sz * rX)));
      pushV(p, wAx, uAx, 4, sx * 0.5 + 0.5, sy * 0.5 + 0.5, pid, 0.06, 0, comp, atomIdx, [0, 0, 0, 0]);
    }
    IDX.push(base, base + 1, base + 4, base, base + 4, base + 3, base + 1, base + 2, base + 5, base + 1, base + 5, base + 4);
    recomputeNormals(base, 6, IDX.length - 12);
  };

  /** Emit a glossy roasted cherry tomato (pomodorino, `ss = 5`) with tiny star green calyx! */
  const addCherryTomato = (ctr: V, rT: number, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    const [uAx, vAx, wAx] = basisFrom(norm(add(viewY, mul(viewZ, 0.45))), viewX);
    const prof: [number, number, number, number][] = [
      [0.004, -rT * 0.92, 0.45, 0],
      [rT * 0.65, -rT * 0.78, 0.32, 0],
      [rT * 1.02, -rT * 0.18, 0.14, 0],
      [rT * 1.00, rT * 0.35, 0.08, 0],
      [rT * 0.62, rT * 0.80, 0.12, 0],
      [0.004, rT * 0.90, 0.24, 0],
    ];
    addLathe(ctr, uAx, vAx, wAx, prof, 16, 5, pid, comp, atomIdx, [0, 0, 0, 0]);
    const topP = add(ctr, mul(wAx, rT * 0.86));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const d = norm(add(add(mul(uAx, Math.cos(a)), mul(vAx, Math.sin(a))), mul(wAx, 0.28)));
      addBasilLeaf(topP, d, wAx, rT * 0.52, rT * 0.16, comp, atomIdx);
    }
  };

  // =========================================================================
  // 2. BUILD SILKY INTERTWINED AL-DENTE SPAGHETTI BUNDLES ALONG EVERY TRAIL!
  //    Every open noodle drapes smoothly downward under gravity (zero stiff horizontal sticks!)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  const sauceProximity = (p: V, f: number): number => {
    let s = 0.26;
    for (const mb of meatballs) {
      const d = len(sub(p, mb.center));
      const prox = Math.max(0, 1.0 - d / (mb.radius * 3.4));
      s = Math.max(s, prox * prox * 1.25);
    }
    const splash = 0.5 + 0.5 * Math.sin(p[0] * 1.3 + p[1] * 1.1 + f * 8.0 + seed);
    return Math.min(1.0, s + splash * 0.18);
  };

  interface DripCandidate { p: V; comp: number; atomIdx: number; score: number }
  const dripCandidates: DripCandidate[] = [];

  trails.forEach((trail, tIdx) => {
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      const c = posOf(trail.atoms[0]);
      const pts: V[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 4;
        const r = 0.52 + 0.14 * Math.sin(a * 1.5);
        pts.push(add(c, add(mul(viewX, Math.cos(a) * r), mul(viewY, Math.sin(a) * r))));
      }
      addNoodleTube(pts, 0.095 * scGlobal, 10, false, 0, pieceCursor++, comp, trail.atoms[0], sauceProximity);
      return;
    }

    const ctrl = trail.atoms.map(posOf);
    const nSegs = trail.closed ? nAt : nAt - 1;
    const SUB = 8;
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

    const framesU: V[] = [];
    const framesV: V[] = [];
    let [uAx, vAx] = basisFrom(sub(spine[1], spine[0]));
    for (let i = 0; i < spine.length; i++) {
      const prev = spine[trail.closed ? (i - 1 + spine.length) % spine.length : Math.max(0, i - 1)];
      const nxt = spine[trail.closed ? (i + 1) % spine.length : Math.min(spine.length - 1, i + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      framesU.push(uAx);
      framesV.push(vAx);

      if (i % 6 === 3) {
        const yHeight = dot(spine[i], viewY);
        dripCandidates.push({
          p: spine[i],
          comp,
          atomIdx: trail.atoms[Math.min(nAt - 1, Math.floor(i / SUB))],
          score: -yHeight * 0.35 + sauceProximity(spine[i], i / spine.length) * 2.2,
        });
      }
    }

    const nStr = trail.closed ? strandCount : Math.max(4, strandCount - 1);
    for (let st = 0; st < nStr; st++) {
      const phase0 = (st / nStr) * Math.PI * 2 + hash(tIdx * 31 + st * 17 + seed) * 0.6;
      const twistRate = (1.15 + 0.50 * hash(tIdx * 47 + st * 13 + seed)) * (st % 2 === 0 ? 1 : -1);
      const bundleR = (0.14 + 0.14 * hash(tIdx * 71 + st * 29 + seed)) * scGlobal;
      const sagAmp = (st === nStr - 1 ? 0.32 : 0.14 * hash(st * 83 + tIdx + seed)) * scGlobal;
      const noodleR = (0.088 + 0.015 * hash(st * 19 + tIdx * 11 + seed)) * scGlobal;

      const pts: V[] = [];
      for (let i = 0; i < spine.length; i++) {
        const f = i / Math.max(1, spine.length - 1);
        const ang = phase0 + f * Math.PI * 2 * twistRate;
        const looseWave = 1.0 + 0.28 * Math.sin(f * Math.PI * 3.0 + st * 2.1);
        const off = add(mul(framesU[i], Math.cos(ang) * bundleR * looseWave), mul(framesV[i], Math.sin(ang) * bundleR * looseWave));
        const sag = mul(gravDown, sagAmp * Math.sin(f * Math.PI) * (0.6 + 0.4 * Math.sin(f * Math.PI * 2 + st)));
        pts.push(add(add(spine[i], off), sag));
      }

      // Gracefully curve EVERY open spaghetti end downward under gravity (soft wet-pasta drape!)
      if (!trail.closed && spine.length >= 3) {
        const tip = pts[pts.length - 1];
        const tipTan = norm(sub(tip, pts[pts.length - 2]));
        const sideWiggle = mul(viewX, (hash(tIdx * 97 + st * 41 + seed) - 0.5) * 0.36 * scGlobal);
        const tailLen = (st < 2 ? 0.65 + 0.55 * hash(tIdx * 61 + st * 23 + seed) : 0.28 + 0.22 * hash(tIdx * 37 + st * 19)) * scGlobal;
        const p1 = add(tip, add(mul(tipTan, tailLen * 0.36), mul(gravDown, tailLen * 0.34)));
        const p2 = add(p1, add(mul(gravDown, tailLen * 0.56), sideWiggle));
        const p3 = add(p2, add(mul(gravDown, tailLen * 0.38), mul(sideWiggle, -0.45)));
        pts.push(p1, p2, p3);
      }

      addNoodleTube(pts, noodleR, 10, trail.closed, 0, pieceCursor++, comp, trail.atoms[0], sauceProximity);
    }
  });

  // =========================================================================
  // 3. SCULPT MEATBALLS, SIDE-TUCKED BASIL LEAVES, VISIBLE PARMESAN & SEAMLESS DRIPS!
  // =========================================================================
  const dripOrigins: V[] = [];

  for (const mb of meatballs) {
    const dripAngles = addMeatball(mb);

    // Seamless marinara sauce drips hanging straight down from rounded sauce pools on lower meatball rim!
    dripAngles.forEach((th, d) => {
      const sideOff = add(mul(viewX, Math.cos(th) * mb.radius * 0.52), mul(viewZ, Math.sin(th) * mb.radius * 0.56));
      const dStart = add(add(mb.center, sideOff), mul(gravDown, mb.radius * 0.66));
      // Small rounded sauce bulge bridging the drip collar cleanly into the meatball's red marinara coat
      addSauceGlob(add(dStart, mul(viewY, mb.radius * 0.14)), mb.radius * 0.22, mb.radius * 0.24, mb.radius * 0.22, mb.seedId + d * 17, mb.comp, mb.atomIdx);
      const dLen = (0.72 + 0.80 * hash(mb.seedId * 17 + d * 41 + seed)) * scGlobal;
      const dNeck = (0.092 + 0.036 * hash(mb.seedId * 23 + d * 59 + seed)) * scGlobal;
      const hasDrop = d === 0 || hash(mb.seedId + d * 71 + seed) > 0.40;
      addSauceDrip(dStart, dLen, dNeck, hasDrop, mb.seedId + d * 19, mb.comp, mb.atomIdx);
      dripOrigins.push(dStart);
    });

    // Two lush camera-facing sweet basil leaves tucked ASYMMETRICALLY along the shoulder of each meatball
    // (breaks any "tomato stem" silhouette and shows off the quilted emerald basil blade!)
    const sideSign = mb.seedId % 2 === 0 ? 1 : -1;
    const basilAnchor = add(
      mb.center,
      add(add(mul(viewX, sideSign * mb.radius * 0.55), mul(viewY, mb.radius * 0.48)), mul(viewZ, mb.radius * 0.68)),
    );
    for (let b = 0; b < 2; b++) {
      const spreadDir = norm(
        add(
          add(mul(viewX, sideSign * (b === 0 ? 0.78 : 0.25)), mul(viewY, b === 0 ? 0.45 : 0.82)),
          mul(viewZ, 0.35),
        ),
      );
      const faceCam = norm(add(mul(viewZ, 0.85), mul(viewY, 0.52)));
      const lLen = (0.82 + 0.22 * b) * mb.radius;
      addBasilLeaf(basilAnchor, spreadDir, faceCam, lLen, lLen * 0.56, mb.comp, mb.atomIdx);
    }

    // Generous, clearly visible freshly grated Parmigiano-Reggiano curls & crumbs ON TOP of the marinara cap!
    const nParm = 18;
    for (let k = 0; k < nParm; k++) {
      const th = hash(mb.seedId * 11 + k * 29 + seed) * Math.PI * 2;
      const ph = hash(mb.seedId * 17 + k * 37 + seed) * Math.PI * 0.42;
      const sp = Math.sin(ph), cp = Math.cos(ph);
      const dir = norm(add(add(mul(viewX, sp * Math.cos(th)), mul(viewZ, sp * Math.sin(th))), mul(viewY, cp)));
      const pPos = add(mb.center, mul(dir, mb.radius * 1.19));
      const [pu, pv, pw] = basisFrom(dir, viewX);
      const sz = (0.075 + 0.060 * hash(k * 53 + mb.seedId)) * scGlobal;
      addParmesanFlake(pPos, pu, pv, pw, sz, sz * 0.62, mb.comp, mb.atomIdx);
    }
  }

  // Extra glossy marinara sauce globs & seamless gravity drips hanging from lower spaghetti loops!
  dripCandidates.sort((a, b) => b.score - a.score);
  let extraDrips = 0;
  for (const cand of dripCandidates) {
    if (extraDrips >= 8) break;
    if (dripOrigins.some((o) => len(sub(o, cand.p)) < 1.45 * scGlobal)) continue;
    extraDrips++;
    dripOrigins.push(cand.p);
    // Chunky spoonful of marinara clinging right around the spaghetti knot above the drip!
    addSauceGlob(cand.p, 0.26 * scGlobal, 0.22 * scGlobal, 0.26 * scGlobal, extraDrips * 31 + seed, cand.comp, cand.atomIdx);
    const blobPos = add(cand.p, mul(gravDown, 0.14 * scGlobal));
    const dLen = (0.66 + 0.90 * hash(extraDrips * 43 + seed)) * scGlobal;
    const dNeck = (0.086 + 0.036 * hash(extraDrips * 61 + seed)) * scGlobal;
    addSauceDrip(blobPos, dLen, dNeck, extraDrips % 2 === 1, extraDrips * 79 + seed, cand.comp, cand.atomIdx);

    // Scatter visible parmesan shavings right onto the sauced pasta knot
    for (let k = 0; k < 4; k++) {
      const off: V = [
        (hash(extraDrips * 31 + k * 13 + seed) - 0.5) * 0.52,
        0.16 + 0.18 * hash(extraDrips * 17 + k * 29),
        0.24 + 0.22 * hash(extraDrips * 23 + k * 37),
      ];
      const [pu, pv, pw] = basisFrom(viewZ, viewY);
      const sz = (0.068 + 0.045 * hash(k * 71 + extraDrips)) * scGlobal;
      addParmesanFlake(add(cand.p, off), pu, pv, pw, sz, sz * 0.58, cand.comp, cand.atomIdx);
    }
  }

  // Glossy roasted cherry tomatoes (pomodorini) accenting exposed outer side-chain tips
  const tomPts: V[] = [];
  for (const a of mol.atoms) {
    if (!visible[a.index] || !a.isHeavy) continue;
    if (tomPts.length >= 4) break;
    if (a.degree !== 1 || (a.element !== 'O' && a.element !== 'N')) continue;
    const p = posOf(a.index);
    if (meatballs.some((m) => len(sub(m.center, p)) < m.radius * 1.55)) continue;
    if (tomPts.some((q) => len(sub(q, p)) < 2.4 * scGlobal)) continue;
    tomPts.push(p);
    addCherryTomato(p, 0.35 * scGlobal, a.componentIndex, a.index);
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
