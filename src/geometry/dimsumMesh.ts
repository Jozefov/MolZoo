/**
 * Authentic Cantonese Dim Sum ("Yum Cha" / 飲茶) 3D Culinary Sculpture Engine.
 *
 * Every chemical ring becomes a genuine woven Cantonese bamboo steamer basket (蒸籠)
 * arranged rim-to-rim facing the viewer and filled with a DIFFERENT sculpted 3D dim sum dish:
 *   0. Xiao Long Bao (小籠包)      - 18-pleat spiral twisted soup dumplings on parchment
 *   1. Siu Mai (燒賣)              - Corrugated golden open-top pork-shrimp cups with orange crab roe
 *   2. Jade Spinach Dumplings      - Translucent emerald crescent dumplings with 9 crimped fan pleats
 *   3. Char Siu Bao (叉燒包)       - Pillowy snow-white buns with 3-petal bloom revealing honey BBQ pork
 *   4. Har Gow (蝦餃)              - Pearlescent crystal shrimp bonnets with 11 pleats & rosy shrimp blush
 *   5. Black Truffle Dumplings     - Satin-obsidian pleated crescent dumplings flecked with 24k gold leaf
 *   6. Dan Tat (蛋撻)              - Fluted flaky golden puff-pastry egg tarts with glossy custard domes
 *   7. Glazed Pai Guat (排骨)      - White porcelain dish of glossy braised ribs, red chili & scallions
 *   8. Lo Mai Gai (糯米雞)         - Folded steamed sage-olive lotus-leaf sticky-rice pillow parcels
 *
 * Connecting chemical bonds become sleek tapered dark-rosewood chopsticks (筷子) clipped cleanly
 * outside every bamboo basket rim (never piercing through the food!), accented with 24k gold collar
 * bands and selective miniature porcelain dipping saucers (chili oil, dark soy, ginger vinegar).
 *
 * Material channels (`ss`, strictly uniform per submesh for zero triangle-boundary seams):
 *   ss = 0 : Woven bamboo steamer walls & recessed slatted grates
 *   ss = 1 : Rattan rim hoops (elem.x = 0), rosewood chopsticks (elem.x = 1), gold bands (elem.x = 2)
 *   ss = 2 : Dumpling dough, crystal skins, steamed buns, egg-tart crusts & lotus leaves (elem.x = 0..7)
 *   ss = 3 : Fillings, crab roe, char siu glaze, egg custard, braised ribs, chili oil & scallions (elem.x = 0..6)
 *   ss = 4 : Glazed white Cantonese porcelain bowls & dipping saucers (with subtle cobalt rim band)
 *   ss = 5 : Crinkled white perforated parchment steamer paper liner
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface DimSumOptions {
  /** Scale multiplier for bamboo steamers and dim sum pieces (default 1.0). */
  scale?: number;
  /** Extra bamboo steamers placed on large macrocycles / acyclic hubs when rings are sparse (default 2). */
  extraBaskets?: number;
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

export function buildDimSumMesh(mol: Molecule, options: DimSumOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const scGlobal = options.scale ?? 1.0;
  const extraBaskets = options.extraBaskets ?? 2;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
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

  /** Recompute crisp smooth vertex normals from emitted triangles (seam-safe). */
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

  /** Emit a surface of revolution around `(ctr, uAx, vAx, wAx)` given profile `[(r, z, ao, aux), ...]`. */
  const addLathe = (
    ctr: V, uAx: V, vAx: V, wAx: V,
    prof: [number, number, number, number][],
    segs: number, ss: number, pid: number, comp: number, atomIdx: number,
    elem: [number, number, number, number],
    radialMod?: (ang: number, pf: number) => number,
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
        const mod = radialMod ? radialMod(ang, pf) : 1.0;
        const r = Math.max(0.0005, r0 * mod);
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

  /** Emit a flat or slightly domed circular disc facing `+wAx`. */
  const addDisc = (
    ctr: V, uAx: V, vAx: V, wAx: V,
    radius: number, dome: number, segs: number, rings: number,
    ss: number, pid: number, aoEdge: number, aux: number, comp: number, atomIdx: number,
    elem: [number, number, number, number],
    ripple?: (ang: number, rf: number) => number,
  ) => {
    const stride = segs + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    for (let i = 0; i <= rings; i++) {
      const rf = i / rings;
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const r = Math.max(0.0005, radius * rf);
        const z = dome * (1 - rf * rf) + (ripple ? ripple(ang, rf) : 0);
        const radial = add(mul(uAx, ca), mul(vAx, sa));
        const pos = add(ctr, add(mul(radial, r), mul(wAx, z)));
        pushV(pos, wAx, radial, ss, rf, j / segs, pid, aoEdge * rf * rf, aux, comp, atomIdx, [elem[0], ca * rf, sa * rf, elem[3]]);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (rings + 1) * stride, triStart, rings + 1, stride);
  };

  /** Emit a smooth ellipsoid / droplet / roe pearl / braised morsel. */
  const addEllipsoid = (
    ctr: V, uAx: V, vAx: V, wAx: V, rx: number, ry: number, rz: number,
    la: number, lo: number, ss: number, pid: number, aoBase: number, aux: number,
    comp: number, atomIdx: number, elem: [number, number, number, number],
  ) => {
    const stride = lo + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    for (let i = 0; i <= la; i++) {
      const phi = (i / la) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= lo; j++) {
        const th = ((j % lo) / lo) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const pos = add(ctr, add(add(mul(uAx, sp * ct * rx), mul(vAx, sp * st * ry)), mul(wAx, cp * rz)));
        const nrm = norm(add(add(mul(uAx, sp * ct / Math.max(0.01, rx)), mul(vAx, sp * st / Math.max(0.01, ry))), mul(wAx, cp / Math.max(0.01, rz))));
        const tan = norm(add(mul(uAx, -st), mul(vAx, ct)));
        const ao = aoBase * Math.max(0, -cp * 0.75 + 0.25);
        pushV(pos, nrm, tan, ss, i / la, j / lo, pid, ao, aux, comp, atomIdx, elem);
      }
    }
    for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (la + 1) * stride, triStart, la + 1, stride);
  };

  /** Emit a rounded pillowy folded rectangular box (authentic folded Lo Mai Gai lotus parcel!). */
  const addRoundedPillow = (
    ctr: V, uAx: V, vAx: V, wAx: V, hx: number, hy: number, hz: number,
    ss: number, pid: number, comp: number, atomIdx: number, elem: [number, number, number, number],
  ) => {
    const la = 12, lo = 20;
    const stride = lo + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const sgnPow = (x: number, p: number) => Math.sign(x) * Math.pow(Math.abs(x), p);
    for (let i = 0; i <= la; i++) {
      const phi = (i / la) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= lo; j++) {
        const th = ((j % lo) / lo) * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        // Superquadric rounded rectangular cushion with crisp folded crease seam across the top!
        const lx = sgnPow(sp * ct, 0.55) * hx;
        const ly = sgnPow(sp * st, 0.55) * hy;
        let lz = sgnPow(cp, 0.65) * hz;
        // Overlapping diagonal leaf fold seam across the upper face
        const topMask = Math.max(0, cp);
        const foldStep = Math.tanh((lx / Math.max(0.01, hx) + 0.12 * ly / Math.max(0.01, hy)) * 7.0);
        lz += topMask * hz * 0.14 * foldStep;
        const foldShadow = topMask * Math.exp(-Math.pow((lx / Math.max(0.01, hx) + 0.12 * ly / Math.max(0.01, hy)) * 5.0, 2));
        const pos = add(ctr, add(add(mul(uAx, lx), mul(vAx, ly)), mul(wAx, lz)));
        const ao = Math.max(0, -cp * 0.55 + 0.20) + foldShadow * 0.45;
        pushV(pos, wAx, uAx, ss, i / la, j / lo, pid, ao, foldShadow, comp, atomIdx, elem);
      }
    }
    for (let i = 0; i < la; i++) for (let j = 0; j < lo; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (la + 1) * stride, triStart, la + 1, stride);
  };

  /** Emit an oriented rectangular box (bamboo slats, straw ribbon ties). */
  const addBox = (
    ctr: V, uAx: V, vAx: V, wAx: V, hx: number, hy: number, hz: number,
    ss: number, pid: number, ao: number, aux: number, comp: number, atomIdx: number,
    elem: [number, number, number, number],
  ) => {
    const faces: { n: V; t: V; c: [number, number, number][] }[] = [
      { n: wAx, t: uAx, c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
      { n: mul(wAx, -1), t: uAx, c: [[-1, 1, -1], [1, 1, -1], [1, -1, -1], [-1, -1, -1]] },
      { n: uAx, t: vAx, c: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
      { n: mul(uAx, -1), t: vAx, c: [[-1, 1, -1], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1]] },
      { n: vAx, t: uAx, c: [[1, 1, -1], [-1, 1, -1], [-1, 1, 1], [1, 1, 1]] },
      { n: mul(vAx, -1), t: uAx, c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
    ];
    for (const f of faces) {
      const base = P.length / 3;
      const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
      f.c.forEach(([sx, sy, sz], k) => {
        const p = add(ctr, add(add(mul(uAx, sx * hx), mul(vAx, sy * hy)), mul(wAx, sz * hz)));
        pushV(p, f.n, f.t, ss, uvs[k][0], uvs[k][1], pid, ao, aux, comp, atomIdx, elem);
      });
      IDX.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  /** Emit a smooth tapered tube along points (lacquered rosewood chopsticks & gold collars). */
  const addTube = (
    pts: V[], radii: number[], segs: number, ss: number, pid: number,
    comp: number, atomIdx: number, elem: [number, number, number, number], aux = 0,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const stride = segs + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    for (let i = 0; i < M; i++) {
      const pf = i / (M - 1);
      const tan = norm(sub(pts[Math.min(M - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      const r = radii[i];
      for (let j = 0; j <= segs; j++) {
        const ang = ((j % segs) / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[i], mul(radial, r));
        pushV(pos, radial, tan, ss, pf, j / segs, pid, 0.10, aux, comp, atomIdx, elem);
      }
    }
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < segs; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, M * stride, triStart, M, stride);
  };

  // =========================================================================
  // 1. AUTHENTIC CANTONESE BAMBOO STEAMER BASKET (蒸籠) BUILDER
  //    - Stepped double-ply laminated bamboo rim (outer sleeve + recessed inner lip!)
  //    - Twin woven dark-rattan binding hoops wrapping the outer cylinder
  //    - Deep dark-shadowed slatted bamboo bottom grate + soft crinkled parchment
  // =========================================================================
  const addBambooSteamer = (
    ctr: V, uAx: V, vAx: V, wAx: V, R: number, hasParchment: boolean,
    comp: number, atomIdx: number,
  ) => {
    const wallT = R * 0.095;
    const hRim = R * 0.42;
    const hBot = -R * 0.34;
    const hFloor = -R * 0.14;
    const rIn = R - wallT;
    const pid = pieceCursor++;

    // Stepped double-ply bamboo steamer rim profile (outer ply + subtle inner stacking shoulder!)
    const wallProf: [number, number, number, number][] = [
      [rIn * 0.96, hFloor, 0.86, 0.0],
      [rIn, hFloor + R * 0.05, 0.72, 0.0],
      [rIn, hRim - R * 0.11, 0.34, 0.05],
      [rIn + wallT * 0.34, hRim - R * 0.08, 0.20, 0.25], // authentic inner stacking shoulder groove!
      [rIn + wallT * 0.38, hRim - R * 0.01, 0.06, 0.45],
      [R - wallT * 0.14, hRim, 0.04, 0.45],
      [R, hRim - R * 0.03, 0.14, 0.25],
      [R * 1.01, (hRim + hBot) * 0.5, 0.26, 0.10],
      [R * 0.99, hBot + R * 0.05, 0.42, 0.0],
      [R * 0.92, hBot, 0.62, 0.0],
      [0.01, hBot, 0.78, 0.0],
    ];
    addLathe(ctr, uAx, vAx, wAx, wallProf, 38, 0, pid, comp, atomIdx, [0, 0, 0, 0]);

    // Twin woven dark-rattan binding hoops wrapping top rim & lower base (ss = 1, elem.x = 0)
    const hoopPid = pieceCursor++;
    for (const [hz, hr] of [[hRim - R * 0.075, R * 1.022], [hBot + R * 0.09, R * 1.018]]) {
      const hT = R * 0.038;
      const hoopProf: [number, number, number, number][] = [
        [R * 0.988, hz - hT, 0.46, 0],
        [hr, hz - hT * 0.62, 0.18, 0],
        [hr + R * 0.010, hz, 0.06, 0],
        [hr, hz + hT * 0.62, 0.18, 0],
        [R * 0.988, hz + hT, 0.44, 0],
      ];
      addLathe(ctr, uAx, vAx, wAx, hoopProf, 36, 1, hoopPid, comp, atomIdx, [0, 0, 0, 0]);
    }

    // Slatted bamboo interior grate bars with deep toasted dark spaces between them (ss = 0, elem.x = 1)
    const slatPid = pieceCursor++;
    const nSlats = 7;
    const slatFloor = add(ctr, mul(wAx, hFloor));
    for (let s = 0; s < nSlats; s++) {
      const frac = ((s + 0.5) / nSlats) * 2 - 1;
      const yOff = frac * rIn * 0.85;
      const halfSpan = Math.sqrt(Math.max(0.02, rIn * rIn - yOff * yOff)) * 0.96;
      addBox(
        add(slatFloor, mul(vAx, yOff)), uAx, vAx, wAx,
        halfSpan, rIn * 0.078, R * 0.026,
        0, slatPid, 0.62, 0.0, comp, atomIdx, [1, 0, 0, 0],
      );
    }

    // Soft crinkled perforated parchment liner resting gently on the slats (ss = 5)
    if (hasParchment) {
      const pCtr = add(ctr, mul(wAx, hFloor + R * 0.034));
      addDisc(
        pCtr, uAx, vAx, wAx, rIn * 0.92, R * 0.012, 32, 6,
        5, pieceCursor++, 0.46, 0, comp, atomIdx, [0, 0, 0, 0],
        (ang, rf) => R * 0.028 * rf * rf * (Math.sin(ang * 9 + 0.6) * 0.60 + Math.cos(ang * 15) * 0.40),
      );
    }

    return add(ctr, mul(wAx, hFloor + R * 0.042));
  };

  // =========================================================================
  // 2. NINE AUTHENTIC 3D SCULPTED CANTONESE DIM SUM DISHES!
  // =========================================================================

  /** Dish 0: XIAO LONG BAO (小籠包) — Plump ivory soup dumpling with 18 razor-crisp spiral pleats! */
  const addXiaoLongBao = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rDum: number, rotOff: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const LA = 20, LO = 40;
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const hDum = rDum * 1.16;

    for (let i = 0; i <= LA; i++) {
      const f = i / LA;
      const baseBulge = Math.sin(Math.pow(f, 0.72) * Math.PI * 0.90);
      const neckPinch = Math.exp(-Math.pow((f - 0.80) / 0.10, 2)) * 0.24;
      const topButton = f > 0.82 ? Math.sin(((f - 0.82) / 0.18) * Math.PI) * 0.16 : 0;
      const closeCap = f > 0.92 ? 1.0 - (f - 0.92) / 0.08 : 1.0;
      const rProf = rDum * Math.max(0.003, (0.04 + 0.96 * baseBulge - neckPinch + topButton) * closeCap);
      const zProf = hDum * (Math.pow(f, 0.80) * 0.90 + (f > 0.82 ? Math.sin(((f - 0.82) / 0.18) * Math.PI * 0.65) * 0.12 : 0));
      const pleatEnv = Math.sin(Math.min(1, f * 1.08) * Math.PI) * (0.28 + 0.72 * Math.pow(f, 0.60));

      for (let j = 0; j <= LO; j++) {
        const ang = ((j % LO) / LO) * Math.PI * 2 + rotOff;
        const spiralPhase = ang * 18 + f * 5.2;
        const pleat = Math.pow(0.5 + 0.5 * Math.sin(spiralPhase), 1.45) - 0.36;
        const r = Math.max(0.003, rProf * (1.0 + pleat * 0.16 * pleatEnv));
        const z = zProf + pleat * rDum * 0.058 * pleatEnv;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(baseCtr, add(mul(radial, r), mul(wAx, z)));
        const tan = add(mul(uAx, -Math.sin(ang)), mul(vAx, Math.cos(ang)));
        const crownPinchAO = Math.exp(-Math.pow((f - 0.86) / 0.07, 2)) * 0.34;
        const ao = Math.pow(1 - f, 1.45) * 0.60 + Math.max(0, -pleat) * 0.74 * pleatEnv + crownPinchAO;
        pushV(pos, radial, tan, 2, f, j / LO, pid, ao, 0, comp, atomIdx, [0, Math.min(1, Math.max(0, -pleat) * pleatEnv * 1.25 + crownPinchAO * 0.6), (1 - f) * 0.85, 0]);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);
  };

  /** Dish 1: SIU MAI (燒賣) — Plump golden pleated egg-wrapper cup with warm pork-shrimp crown & orange tobiko! */
  const addSiuMai = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rCup: number, rotOff: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const hCup = rCup * 1.32;
    const cupProf: [number, number, number, number][] = [
      [rCup * 0.01, 0, 0.72, 0],
      [rCup * 0.78, hCup * 0.04, 0.62, 0],
      [rCup * 0.90, hCup * 0.36, 0.34, 0],
      [rCup * 1.00, hCup * 0.74, 0.16, 0],
      [rCup * 1.06, hCup * 0.98, 0.08, 0],
      [rCup * 0.88, hCup * 0.96, 0.24, 0],
      [rCup * 0.78, hCup * 0.78, 0.42, 0],
    ];
    addLathe(
      baseCtr, uAx, vAx, wAx, cupProf, 32, 2, pid, comp, atomIdx, [5, 0.38, 0, 0],
      (ang, pf) => 1.0 + 0.095 * Math.sin(pf * Math.PI) * Math.sin(ang * 13 + rotOff),
    );

    // Warm golden-pink minced pork & shrimp filling mound (ss = 3, elem.x = 0)
    const fillCtr = add(baseCtr, mul(wAx, hCup * 0.88));
    addDisc(
      fillCtr, uAx, vAx, wAx, rCup * 0.86, rCup * 0.30, 22, 5,
      3, pieceCursor++, 0.28, 0, comp, atomIdx, [0, 0, 0, 0],
      (ang, rf) => rCup * 0.085 * Math.sin(ang * 6 + rotOff) * Math.cos(rf * 7.5),
    );

    // Generous jewel cluster of bright vermilion-orange crab roe (tobiko / 蟹籽) crowning the top!
    const roePid = pieceCursor++;
    const roeBase = add(baseCtr, mul(wAx, hCup * 1.12));
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI * 2 + rotOff;
      const rr = k === 0 ? 0 : rCup * (k % 2 === 0 ? 0.26 : 0.16);
      const pR = add(roeBase, add(add(mul(uAx, Math.cos(a) * rr), mul(vAx, Math.sin(a) * rr)), mul(wAx, k === 0 ? rCup * 0.07 : 0.02 * rCup)));
      addEllipsoid(pR, uAx, vAx, wAx, rCup * 0.135, rCup * 0.135, rCup * 0.115, 6, 8, 3, roePid, 0.12, 0, comp, atomIdx, [1, 0, 0, 0]);
    }
    // Crisp emerald sweet-pea garnish nestled beside the roe
    addEllipsoid(
      add(roeBase, add(mul(uAx, rCup * 0.34), mul(vAx, rCup * 0.14))),
      uAx, vAx, wAx, rCup * 0.12, rCup * 0.09, rCup * 0.07, 5, 8, 3, pieceCursor++, 0.10, 0, comp, atomIdx, [6, 0, 0, 0],
    );
  };

  /**
   * Crescent Half-Moon Pleated Cantonese Dumpling:
   *   - Har Gow (doughType = 1, crystal translucent white with rosy coral shrimp blush)
   *   - Jade Spinach Dumpling (doughType = 2, vibrant translucent emerald green)
   *   - Black Truffle Dumpling (doughType = 3, satin obsidian with 24k gold flecks)
   */
  const addCrescentDumpling = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, lenD: number, doughType: number, nPleats: number,
    comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const NU = 30, NV = 20;
    const stride = NV + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const wHalf = lenD * 0.48;
    const hPeak = lenD * 0.58;

    for (let i = 0; i <= NU; i++) {
      const uf = i / NU;
      const s = uf * 2 - 1;
      const env = Math.pow(Math.max(0.001, 1 - s * s), 0.52);
      const spineX = s * lenD * 0.62;
      const spineY = -lenD * 0.26 * (1 - s * s);
      const pleatWave = Math.sin(uf * Math.PI * nPleats) * env;

      for (let j = 0; j <= NV; j++) {
        const vf = j / NV;
        const theta = vf * Math.PI * 2;
        const ct = Math.cos(theta), st = Math.sin(theta);

        let ly = ct * wHalf * env;
        let lz = (0.5 + 0.5 * st) * hPeak * env;
        const finMask = Math.pow(Math.max(0, st), 2.8);
        ly *= 1.0 - 0.66 * finMask;
        const sidePleat = Math.pow(Math.max(0, st + 0.18), 1.35) * (1.0 - 0.30 * finMask);
        const pleatDisp = Math.sin(uf * Math.PI * nPleats + ly * 2.5) * env;
        ly += pleatWave * lenD * 0.062 * finMask + pleatDisp * lenD * 0.042 * sidePleat;
        lz += finMask * lenD * 0.14 * env + Math.abs(pleatWave) * lenD * 0.036 * finMask;
        if (st < -0.55) lz *= 0.25;

        const pos = add(baseCtr, add(add(mul(uAx, spineX), mul(vAx, spineY + ly)), mul(wAx, Math.max(0.002, lz))));
        const nApprox = norm(add(mul(vAx, ct), mul(wAx, st)));
        const ao = Math.pow(1 - Math.max(0, st), 1.4) * 0.52 + Math.max(0, -pleatDisp) * 0.58 * sidePleat;
        const coreBlush = Math.exp(-(s * s * 1.35)) * (1.0 - finMask * 0.72);
        pushV(pos, nApprox, uAx, 2, uf, vf, pid, ao, 0, comp, atomIdx, [doughType, Math.max(0, -pleatDisp) * sidePleat, coreBlush, finMask]);
      }
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (NU + 1) * stride, triStart, NU + 1, stride);
  };

  /** Dish 3: CHAR SIU BAO (叉燒包) — Pillowy snow-white steamed cloud bun with soft 3-petal bloom & deeply tucked BBQ pork! */
  const addCharSiuBao = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rBun: number, rotOff: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    const LA = 20, LO = 36;
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const hBun = rBun * 1.16;

    for (let i = 0; i <= LA; i++) {
      const f = i / LA;
      const baseR = rBun * Math.sin(Math.pow(f, 0.76) * Math.PI * 0.94);
      const baseZ = hBun * (0.5 - 0.5 * Math.cos(f * Math.PI * 0.96));
      for (let j = 0; j <= LO; j++) {
        const ang = ((j % LO) / LO) * Math.PI * 2 + rotOff;
        // Authentic soft 3-lobe steamed bloom with delicate secondary dough folds
        const lobe3 = Math.cos(ang * 3);
        const softFold = 0.045 * Math.cos(ang * 9 + 0.5) * Math.sin(f * Math.PI);
        const topZone = Math.pow(Math.max(0, (f - 0.36) / 0.64), 1.45);
        const splitCleft = Math.pow(Math.max(0, -lobe3), 1.5) * topZone;
        const petalCurl = Math.max(0, lobe3) * topZone;
        const r = Math.max(0.008, baseR * (1.0 + 0.16 * petalCurl - 0.28 * splitCleft + softFold) + (f > 0.84 ? rBun * 0.16 * petalCurl : 0));
        const z = baseZ + rBun * 0.16 * petalCurl - rBun * 0.30 * splitCleft;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(baseCtr, add(mul(radial, r), mul(wAx, z)));
        const tan = add(mul(uAx, -Math.sin(ang)), mul(vAx, Math.cos(ang)));
        const ao = Math.pow(1 - f, 1.4) * 0.52 + splitCleft * 0.78;
        pushV(pos, radial, tan, 2, f, j / LO, pid, ao, 0, comp, atomIdx, [4, splitCleft, 0, 0]);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);

    // Subtle recessed dark-mahogany honey-glazed Char Siu filling tucked snugly inside the split!
    addEllipsoid(
      add(baseCtr, mul(wAx, hBun * 0.72)), uAx, vAx, wAx,
      rBun * 0.25, rBun * 0.25, rBun * 0.18, 8, 12,
      3, pieceCursor++, 0.45, 0, comp, atomIdx, [2, 0, 0, 0],
    );
  };

  /** Dish 6: DAN TAT (蛋撻) — Crisp toasted fluted puff-pastry tart cup with mirror-gloss custard dome! */
  const addEggTart = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rTart: number, comp: number, atomIdx: number,
  ) => {
    const hTart = rTart * 0.66;
    const shellProf: [number, number, number, number][] = [
      [rTart * 0.01, 0, 0.62, 0],
      [rTart * 0.72, 0.01, 0.52, 0],
      [rTart * 0.90, hTart * 0.48, 0.24, 0],
      [rTart * 1.06, hTart * 0.96, 0.06, 0],
      [rTart * 0.94, hTart * 1.04, 0.06, 0],
      [rTart * 0.82, hTart * 0.86, 0.24, 0],
    ];
    addLathe(
      baseCtr, uAx, vAx, wAx, shellProf, 36, 2, pieceCursor++, comp, atomIdx, [6, 0.32, 0, 0],
      (ang, pf) => 1.0 + 0.058 * Math.sin(pf * Math.PI) * Math.cos(ang * 22),
    );
    addDisc(
      add(baseCtr, mul(wAx, hTart * 0.88)), uAx, vAx, wAx,
      rTart * 0.84, rTart * 0.14, 24, 5,
      3, pieceCursor++, 0.14, 0, comp, atomIdx, [3, 0, 0, 0],
    );
  };

  /** Dish 7: GLAZED PAI GUAT / BRAISED RIBS IN CANTON PORCELAIN SAUCER (排骨 / 鳳爪) */
  const addPorcelainBraisedDish = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rBowl: number, seedOff: number, comp: number, atomIdx: number,
  ) => {
    const hBowl = rBowl * 0.38;
    const bowlProf: [number, number, number, number][] = [
      [rBowl * 0.01, 0, 0.48, 0],
      [rBowl * 0.72, 0.01, 0.36, 0],
      [rBowl * 0.96, hBowl * 0.72, 0.14, 0],
      [rBowl * 1.02, hBowl, 0.04, 1.0],
      [rBowl * 0.93, hBowl * 0.96, 0.08, 1.0],
      [rBowl * 0.74, hBowl * 0.30, 0.26, 0],
      [rBowl * 0.01, hBowl * 0.22, 0.34, 0],
    ];
    addLathe(baseCtr, uAx, vAx, wAx, bowlProf, 30, 4, pieceCursor++, comp, atomIdx, [0, 0, 0, 0]);
    addDisc(
      add(baseCtr, mul(wAx, hBowl * 0.42)), uAx, vAx, wAx,
      rBowl * 0.80, rBowl * 0.04, 22, 3,
      3, pieceCursor++, 0.20, 0, comp, atomIdx, [4, 0, 0, 0],
    );
    const meatPid = pieceCursor++;
    for (let k = 0; k < 8; k++) {
      const a = (k / 7) * Math.PI * 2 + seedOff * 0.7;
      const dist = k === 0 ? 0.05 * rBowl : rBowl * (0.35 + 0.15 * hash(k * 19 + seedOff));
      const cM = add(
        baseCtr,
        add(add(mul(uAx, Math.cos(a) * dist), mul(vAx, Math.sin(a) * dist)), mul(wAx, hBowl * (k === 0 ? 0.78 : 0.56))),
      );
      const [mu, mv, mw] = basisFrom(norm(add(wAx, mul(add(mul(uAx, Math.cos(a + 0.8)), mul(vAx, Math.sin(a + 0.8))), 0.35))));
      addEllipsoid(cM, mu, mv, mw, rBowl * 0.26, rBowl * 0.17, rBowl * 0.15, 7, 10, 3, meatPid, 0.22, 0, comp, atomIdx, [4, 0, 0, 0]);
    }
    const garnPid = pieceCursor++;
    for (let g = 0; g < 9; g++) {
      const a = g * 2.39996 + seedOff;
      const dist = rBowl * (0.12 + 0.46 * Math.sqrt(g / 9));
      const cG = add(baseCtr, add(add(mul(uAx, Math.cos(a) * dist), mul(vAx, Math.sin(a) * dist)), mul(wAx, hBowl * 0.90)));
      const isChili = g % 3 === 0;
      addEllipsoid(
        cG, uAx, vAx, wAx,
        rBowl * (isChili ? 0.095 : 0.080), rBowl * 0.055, rBowl * 0.044,
        5, 8, 3, garnPid, 0.08, 0, comp, atomIdx, [isChili ? 5 : 6, 0, 0, 0],
      );
    }
  };

  /** Dish 8: LO MAI GAI (糯米雞) — Two crisp folded rectangular steamed lotus-leaf pillow parcels nestled naturally! */
  const addLotusParcels = (
    baseCtr: V, uAx: V, vAx: V, wAx: V, rBasket: number, rotOff: number, comp: number, atomIdx: number,
  ) => {
    const pid = pieceCursor++;
    for (const side of [-1, 1]) {
      const a = rotOff + side * 0.14;
      const ca = Math.cos(a), sa = Math.sin(a);
      const pu = add(mul(uAx, ca), mul(vAx, sa));
      const pv = add(mul(uAx, -sa), mul(vAx, ca));
      const pCtr = add(baseCtr, add(add(mul(pu, side * rBasket * 0.34), mul(pv, side * rBasket * 0.08)), mul(wAx, rBasket * 0.19)));
      addRoundedPillow(
        pCtr, pu, pv, wAx,
        rBasket * 0.30, rBasket * 0.50, rBasket * 0.17,
        2, pid, comp, atomIdx, [7, 0.3, 0, 0],
      );
      addBox(pCtr, pu, pv, wAx, rBasket * 0.31, rBasket * 0.024, rBasket * 0.18, 0, pieceCursor++, 0.18, 0, comp, atomIdx, [0, 0, 0, 0]);
    }
  };

  /** Populate a bamboo steamer basket with one of 9 iconic Cantonese dim sum dishes! */
  const fillSteamerWithDish = (
    floorCtr: V, uAx: V, vAx: V, wAx: V, rIn: number, dishType: number, basketSeed: number,
    comp: number, atomIdx: number,
  ) => {
    const rotBase = hash(basketSeed * 31 + seed) * Math.PI * 2;
    const dish = ((dishType % 9) + 9) % 9;

    if (dish === 0) {
      // XIAO LONG BAO (6 plump spiral-pleated soup dumplings: 1 center + 5 packed ring)
      const rD = rIn * 0.31;
      addXiaoLongBao(floorCtr, uAx, vAx, wAx, rD, rotBase, comp, atomIdx);
      for (let k = 0; k < 5; k++) {
        const a = rotBase + (k / 5) * Math.PI * 2;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.57), mul(vAx, Math.sin(a) * rIn * 0.57)));
        addXiaoLongBao(p, uAx, vAx, wAx, rD * 0.96, a + 0.5, comp, atomIdx);
      }
    } else if (dish === 1) {
      // SIU MAI (4 generous golden open-top pork & shrimp cups with vivid orange tobiko)
      const rC = rIn * 0.39;
      for (let k = 0; k < 4; k++) {
        const a = rotBase + (k / 4) * Math.PI * 2;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.45), mul(vAx, Math.sin(a) * rIn * 0.45)));
        addSiuMai(p, uAx, vAx, wAx, rC, a, comp, atomIdx);
      }
    } else if (dish === 2) {
      // JADE SPINACH CRESCENT DUMPLINGS (4 lush emerald crescents nestled organically around cozy center!)
      const lenD = rIn * 0.64;
      for (let k = 0; k < 4; k++) {
        const a = rotBase + (k / 4) * Math.PI * 2 + (hash(basketSeed + k * 13) - 0.5) * 0.18;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.39), mul(vAx, Math.sin(a) * rIn * 0.39)));
        const yaw = a + 0.38;
        const du = norm(add(mul(uAx, -Math.sin(yaw)), mul(vAx, Math.cos(yaw))));
        const dv = norm(cross(wAx, du));
        addCrescentDumpling(p, du, dv, wAx, lenD, 2, 9, comp, atomIdx);
      }
    } else if (dish === 3) {
      // CHAR SIU BAO (3 pillowy snow-white blooming BBQ pork buns nestled tight!)
      const rB = rIn * 0.47;
      for (let k = 0; k < 3; k++) {
        const a = rotBase + (k / 3) * Math.PI * 2;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.44), mul(vAx, Math.sin(a) * rIn * 0.44)));
        addCharSiuBao(p, uAx, vAx, wAx, rB, a + 0.3, comp, atomIdx);
      }
    } else if (dish === 4) {
      // HAR GOW (4 translucent crystal shrimp dumplings blushing rosy coral inside, tucked organically!)
      const lenD = rIn * 0.64;
      for (let k = 0; k < 4; k++) {
        const a = rotBase + (k / 4) * Math.PI * 2 + (hash(basketSeed + k * 17) - 0.5) * 0.18;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.39), mul(vAx, Math.sin(a) * rIn * 0.39)));
        const yaw = a + 0.38;
        const du = norm(add(mul(uAx, -Math.sin(yaw)), mul(vAx, Math.cos(yaw))));
        const dv = norm(cross(wAx, du));
        addCrescentDumpling(p, du, dv, wAx, lenD, 1, 11, comp, atomIdx);
      }
    } else if (dish === 5) {
      // BLACK TRUFFLE / SQUID-INK DUMPLINGS (4 satin-obsidian pleated crescents with 24k gold flecks!)
      const lenD = rIn * 0.64;
      for (let k = 0; k < 4; k++) {
        const a = rotBase + (k / 4) * Math.PI * 2 + (hash(basketSeed + k * 23) - 0.5) * 0.18;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.39), mul(vAx, Math.sin(a) * rIn * 0.39)));
        const yaw = a + 0.38;
        const du = norm(add(mul(uAx, -Math.sin(yaw)), mul(vAx, Math.cos(yaw))));
        const dv = norm(cross(wAx, du));
        addCrescentDumpling(p, du, dv, wAx, lenD, 3, 10, comp, atomIdx);
      }
    } else if (dish === 6) {
      // DAN TAT — CANTONESE EGG TARTS (4 golden fluted pastry cups for wide baskets, 3 for compact!)
      const nT = rIn > 1.55 * scGlobal ? 4 : 3;
      const rT = rIn * (nT === 4 ? 0.39 : 0.43);
      for (let k = 0; k < nT; k++) {
        const a = rotBase + (k / nT) * Math.PI * 2;
        const p = add(floorCtr, add(mul(uAx, Math.cos(a) * rIn * 0.46), mul(vAx, Math.sin(a) * rIn * 0.46)));
        addEggTart(p, uAx, vAx, wAx, rT, comp, atomIdx);
      }
    } else if (dish === 7) {
      // GLAZED PAI GUAT / BRAISED RIBS IN PORCELAIN SAUCER
      addPorcelainBraisedDish(floorCtr, uAx, vAx, wAx, rIn * 0.90, basketSeed, comp, atomIdx);
    } else {
      // LO MAI GAI — TWO FOLDED RECTANGULAR LOTUS LEAF STICKY RICE PARCELS
      addLotusParcels(floorCtr, uAx, vAx, wAx, rIn, rotBase, comp, atomIdx);
    }
  };

  // =========================================================================
  // 3. MAP EVERY CHEMICAL RING TO A NON-OVERLAPPING BAMBOO STEAMER BASKET!
  //    Screen-plane + 3D separation guarantees baskets sit rim-to-rim like a
  //    genuine overhead yum-cha banquet, never burying one dish inside another!
  // =========================================================================
  interface BasketSite {
    center: V;
    normal: V;
    radius: number;
    comp: number;
    atomIdx: number;
    atoms: Set<number>;
    isRing: boolean;
  }

  const dist2D = (a: V, b: V) => {
    const d = sub(a, b);
    return Math.hypot(dot(d, viewX), dot(d, viewY));
  };

  const baskets: BasketSite[] = [];
  const sortedRings = [...mol.rings].sort((a, b) => b.size - a.size || a.index - b.index);

  for (const ring of sortedRings) {
    const c: V = [ring.center[0], ring.center[1], ring.center[2]];
    let n: V = norm([ring.normal[0], ring.normal[1], ring.normal[2]]);
    if (dot(n, viewZ) < 0) n = mul(n, -1);
    // Gentle 3D tilt following ring conformation while facing viewer cleanly
    const wAx = norm(add(mul(n, 0.24), mul(viewZ, 0.97)));

    let rad = Math.max(1.30, Math.min(2.10, ring.radius * 1.12)) * scGlobal;
    let center: V = [...c];
    let skip = false;

    // Resolve overlaps in screen-plane (viewX, viewY) so fused rings kiss rim-to-rim!
    for (let iter = 0; iter < 3 && !skip; iter++) {
      for (const prev of baskets) {
        const dScreen = dist2D(center, prev.center);
        const minSep = (rad + prev.radius) * 0.98;
        if (dScreen < 0.85 * scGlobal && len(sub(center, prev.center)) < 1.35 * scGlobal) {
          // Tiny fused ring completely nested inside an adjacent macro-ring -> merge its atoms into prev
          for (const ai of ring.atoms) prev.atoms.add(ai);
          skip = true;
          break;
        }
        if (dScreen < minSep) {
          const diff = sub(center, prev.center);
          const dx = dot(diff, viewX), dy = dot(diff, viewY);
          const dl = Math.hypot(dx, dy) || 1;
          const dir2D = add(mul(viewX, dx / dl), mul(viewY, dy / dl));
          const need = minSep - dScreen;
          const push = Math.min(0.65 * scGlobal, need * 0.80);
          center = add(center, mul(dir2D, push));
          const rem = minSep - dist2D(center, prev.center);
          if (rem > 0) rad = Math.max(1.08 * scGlobal, rad - rem * 0.72);
        }
      }
    }
    if (skip) continue;
    // Final strict check so no basket ever overlaps on top of another basket's food!
    if (baskets.some((prev) => dist2D(center, prev.center) < (rad + prev.radius) * 0.88)) {
      continue;
    }

    baskets.push({
      center,
      normal: wAx,
      radius: rad,
      comp: ring.componentIndex,
      atomIdx: ring.atoms[0] ?? 0,
      atoms: new Set(ring.atoms),
      isRing: true,
    });
  }

  // For acyclic molecules or sparse macrocycles, add extra signature steamers on well-spaced hubs!
  const targetMinBaskets = Math.max(baskets.length, Math.min(6, Math.max(2, Math.floor(mol.heavyAtomCount / 11)) + extraBaskets));
  if (baskets.length < targetMinBaskets) {
    const heavy = mol.atoms.filter((a) => visible[a.index] && a.isHeavy);
    const candidates = [...heavy].sort((a, b) => b.degree - a.degree || a.index - b.index);
    for (const a of candidates) {
      if (baskets.length >= targetMinBaskets) break;
      const p = posOf(a.index);
      const rad = 1.46 * scGlobal;
      if (baskets.some((b) => dist2D(b.center, p) < (b.radius + rad) * 1.02)) continue;
      const tilt = norm(add(mul(viewZ, 0.96), mul(norm(sub(p, baskets[0]?.center ?? [0, 0, 0])), 0.22)));
      baskets.push({
        center: p,
        normal: tilt,
        radius: rad,
        comp: a.componentIndex,
        atomIdx: a.index,
        atoms: new Set([a.index]),
        isRing: false,
      });
    }
  }

  // Hero dish sequence: Xiao Long Bao in the largest centerpiece ring at default seed=42,
  // followed by Siu Mai, Jade Dumplings, Char Siu Bao, Har Gow, Black Truffle, Dan Tat, Braised Ribs, Lo Mai Gai!
  const dishOrder = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const offsetSeed = (((seed - 42) % dishOrder.length) + dishOrder.length) % dishOrder.length;
  baskets.forEach((b, bi) => {
    const dishType = dishOrder[(bi + offsetSeed) % dishOrder.length];
    const [uAx, vAx, wAx] = basisFrom(b.normal, viewY);
    const hasParchment = dishType !== 7;
    const floorCtr = addBambooSteamer(b.center, uAx, vAx, wAx, b.radius, hasParchment, b.comp, b.atomIdx);
    const rIn = b.radius * 0.895;
    fillSteamerWithDish(floorCtr, uAx, vAx, wAx, rIn, dishType, bi * 71 + 13, b.comp, b.atomIdx);
  });

  // =========================================================================
  // 4. CONNECTING CHEMICAL BACKBONE: SLEEK ROSEWOOD CHOPSTICKS CLIPPED CLEANLY
  //    AT OUTER BASKET RIMS (ZERO RODS EVER PIERCING OR CROSSING OVER THE FOOD!)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  const insideAnyBasket = (p: V, pad = 1.05) =>
    baskets.some((b) => {
      if (len(sub(p, b.center)) < b.radius * pad) return true;
      // Also prevent any forward-protruding substituent stick from floating in front of a basket's open mouth!
      const d2 = dist2D(p, b.center);
      const dz = dot(sub(p, b.center), viewZ);
      return d2 < b.radius * pad && dz > -b.radius * 0.65;
    });

  /** Clip segment `[pa, pb]` so it stops gracefully right at the outer rim of any bamboo basket! */
  const clipOutsideBaskets = (pa: V, pb: V): [V, V] | null => {
    const d = sub(pb, pa);
    const L = len(d);
    if (L < 0.15) return null;
    const steps = 20;
    let firstOut = -1, lastOut = -1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = add(pa, mul(d, t));
      if (!insideAnyBasket(pt, 1.04)) {
        if (firstOut < 0) firstOut = t;
        lastOut = t;
      }
    }
    if (firstOut < 0 || lastOut - firstOut < 0.12) return null;
    const t0 = Math.max(0, firstOut - 0.02);
    const t1 = Math.min(1, lastOut + 0.02);
    return [add(pa, mul(d, t0)), add(pa, mul(d, t1))];
  };

  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    // Skip any bond whose two atoms belong to the same bamboo basket ring
    if (baskets.some((bk) => bk.atoms.has(b.a) && bk.atoms.has(b.b))) continue;
    const clipped = clipOutsideBaskets(posOf(b.a), posOf(b.b));
    if (!clipped) continue;
    const [qa, qb] = clipped;
    const dir = sub(qb, qa);
    const d = len(dir);
    if (d < 0.25) continue;
    const wD = norm(dir);
    const mid = mul(add(qa, qb), 0.5);
    const rRod = (b.order >= 2 ? 0.125 : 0.105) * scGlobal;
    const pid = pieceCursor++;
    // Sleek lacquered dark-rosewood chopstick link (ss = 1, elem.x = 1)
    addTube(
      [qa, add(qa, mul(wD, d * 0.35)), add(qa, mul(wD, d * 0.65)), qb],
      [rRod * 1.04, rRod, rRod, rRod * 0.96],
      10, 1, pid, b.componentIndex, b.a, [1, 0, 0, 0],
    );
    if (b.order === 2 && !b.inRing) {
      const [bu] = basisFrom(wD, viewZ);
      const off = mul(bu, 0.20 * scGlobal);
      addTube(
        [add(qa, off), add(qb, off)],
        [rRod * 0.78, rRod * 0.75],
        8, 1, pieceCursor++, b.componentIndex, b.b, [1, 0, 0, 0],
      );
    }
    if (d > 1.15) {
      addTube(
        [add(mid, mul(wD, -0.08 * scGlobal)), add(mid, mul(wD, 0.08 * scGlobal))],
        [rRod * 1.14, rRod * 1.14],
        10, 1, pieceCursor++, b.componentIndex, b.a, [2, 0, 0, 0],
      );
    }
  }

  // Selective, tasteful miniature Canton porcelain dipping saucers (at most 5 per molecule!)
  // alternating fiery chili oil & dark soy sauce with floating emerald scallion rings.
  const garnishPts: V[] = [];
  let dipCount = 0;
  for (const a of mol.atoms) {
    if (!visible[a.index] || !a.isHeavy) continue;
    const p = posOf(a.index);
    if (insideAnyBasket(p, 1.18)) continue;
    if (garnishPts.some((q) => dist2D(q, p) < 2.15 * scGlobal)) continue;

    const isDip = (a.element === 'O' || a.element === 'N') && a.degree === 1 && dipCount < 5;
    if (isDip) {
      dipCount++;
      garnishPts.push(p);
      const [uAx, vAx, wAx] = basisFrom(viewZ, viewY);
      const rDip = 0.54 * scGlobal;
      const hDip = rDip * 0.42;
      const dipProf: [number, number, number, number][] = [
        [rDip * 0.01, -hDip * 0.5, 0.45, 0],
        [rDip * 0.68, -hDip * 0.45, 0.34, 0],
        [rDip * 0.96, hDip * 0.35, 0.14, 0],
        [rDip * 1.02, hDip * 0.52, 0.04, 1.0],
        [rDip * 0.90, hDip * 0.48, 0.08, 1.0],
        [rDip * 0.72, -hDip * 0.15, 0.24, 0],
        [rDip * 0.01, -hDip * 0.22, 0.30, 0],
      ];
      addLathe(p, uAx, vAx, wAx, dipProf, 22, 4, pieceCursor++, a.componentIndex, a.index, [0, 0, 0, 0]);
      const isChili = dipCount % 2 === 1;
      addDisc(
        add(p, mul(wAx, hDip * 0.16)), uAx, vAx, wAx,
        rDip * 0.80, rDip * 0.02, 18, 3,
        3, pieceCursor++, 0.14, 0, a.componentIndex, a.index, [isChili ? 5 : 4, 0, 0, 0],
      );
      addEllipsoid(
        add(p, add(mul(uAx, rDip * 0.15), mul(wAx, hDip * 0.24))),
        uAx, vAx, wAx, rDip * 0.15, rDip * 0.13, rDip * 0.05,
        5, 8, 3, pieceCursor++, 0.08, 0, a.componentIndex, a.index, [6, 0, 0, 0],
      );
    } else if (a.degree >= 2) {
      // Smooth rounded lacquered rosewood joint bead connecting exposed chopsticks cleanly
      const [uAx, vAx, wAx] = basisFrom(viewZ, viewY);
      const rJ = 0.145 * scGlobal;
      addEllipsoid(p, uAx, vAx, wAx, rJ, rJ, rJ, 6, 10, 1, pieceCursor++, 0.14, 0, a.componentIndex, a.index, [1, 0, 0, 0]);
    }
  }

  if (P.length === 0 && trails.length > 0) {
    const [uAx, vAx, wAx] = basisFrom(viewZ, viewY);
    const c = posOf(0);
    const floorCtr = addBambooSteamer(c, uAx, vAx, wAx, 1.8 * scGlobal, true, 0, 0);
    fillSteamerWithDish(floorCtr, uAx, vAx, wAx, 1.58 * scGlobal, 0, seed, 0, 0);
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
