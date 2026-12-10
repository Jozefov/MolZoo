/**
 * 3D Holiday Sculptural Primitives & Small-Molecule Builders (`christmas`, `halloween`,
 * `valentine`, `easter`).
 *
 * Every sculptural primitive (3D 5-pointed star, hand-blown bauble, pine bough, ribbon bow,
 * ribbed glowing Jack-o'-Lantern, swooping bat, witch hat, parametric 3D plush heart,
 * multi-tier velvet rose, Cupid's arrow, ovoid hand-painted Easter egg, spring daisy,
 * sculpted plush bunny ears) is shared with `macroNativeHolidays.ts` so Small Molecules,
 * Proteins, DNA, RNA, and Complexes share one unmistakable sculptural language while each
 * modality controls its own exact Angstrom proportions and biological architecture.
 *
 * Atomic coordinates (`mol.coords`) are strictly read-only.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import {
  basisFromDir,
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
import { hash1, MacroMeshBuilder } from './macroNativeFoodFolkCraft';

export interface ChristmasOptions {
  showHydrogens?: boolean;
  ornamentDensity?: number;
  lightGlow?: number;
  seed?: number;
  frameAxes?: [V3, V3, V3];
}

export interface HalloweenOptions {
  showHydrogens?: boolean;
  pumpkinScale?: number;
  batCount?: number;
  seed?: number;
  frameAxes?: [V3, V3, V3];
}

export interface ValentineOptions {
  showHydrogens?: boolean;
  heartScale?: number;
  roseDensity?: number;
  seed?: number;
  frameAxes?: [V3, V3, V3];
}

export interface EasterOptions {
  showHydrogens?: boolean;
  eggScale?: number;
  flowerDensity?: number;
  seed?: number;
  frameAxes?: [V3, V3, V3];
}

// =========================================================================
// SHARED 3D HOLIDAY SCULPTURAL PRIMITIVES
// =========================================================================

function pushFlatTri(
  b: MacroMeshBuilder,
  p0: V3,
  p1: V3,
  p2: V3,
  ss: number,
  pid: number,
  entIdx: number,
  u = 0.5,
  across = 0.5,
  phys: [number, number, number, number] = [0.1, 0.5, 0, 0],
): void {
  const e1 = vSub(p1, p0);
  const e2 = vSub(p2, p0);
  const n = vNorm(vCross(e1, e2));
  const t = vNorm(e1);
  const fid = b.nextFacet();
  const base = b.P.length / 3;
  b.pushV(p0, n, t, ss, u, across, pid, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], fid, u);
  b.pushV(p1, n, t, ss, u, across, pid, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], fid, u);
  b.pushV(p2, n, t, ss, u, across, pid, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], fid, u);
  b.IDX.push(base, base + 1, base + 2);
}

/**
 * Continuous rounded-cap tube (`addSmoothTube`): maintains full radius right to `pts[0]` and
 * `pts[M-1]` with silky hemispherical dome caps (ZERO diamond pinch-offs!) and stamps true
 * Angstrom arc-length into `run.x` for crisp candy-cane swirls, wicker braids & bark grain.
 */
export function addSmoothTube(
  b: MacroMeshBuilder,
  pts: V3[],
  radiusFn: (f: number) => number,
  segs: number,
  ss: number,
  pid: number,
  entityIdx: number,
  opts: {
    elliptical?: [number, number];
    hints?: V3[];
    acrossFn?: (f: number, ang: number) => number;
    physFn?: (f: number, ang: number, arc: number) => [number, number, number, number];
    cap?: boolean;
  } = {},
): void {
  const M = pts.length;
  if (M < 2) return;
  const [ex, ey] = opts.elliptical ?? [1, 1];
  const doCap = opts.cap !== false;
  const capRings = doCap ? 4 : 0;
  const stride = segs + 1;

  const tans: V3[] = new Array(M);
  const uAxes: V3[] = new Array(M);
  const vAxes: V3[] = new Array(M);
  const arcs: number[] = new Array(M);
  let [uAx, vAx] = basisFromDir(vSub(pts[1], pts[0]), opts.hints?.[0]);
  let totalArc = 0;
  for (let i = 0; i < M; i++) {
    if (i > 0) totalArc += vLen(vSub(pts[i], pts[i - 1]));
    arcs[i] = totalArc;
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
    tans[i] = tan;
    uAxes[i] = uAx;
    vAxes[i] = vAx;
  }

  const vStart = b.P.length / 3;
  const triStart = b.IDX.length;
  let totalRings = 0;

  const emitRing = (ctr: V3, uA: V3, vA: V3, tan: V3, f: number, arcVal: number, rMul: number, zShift: number) => {
    const cPos = zShift !== 0 ? vAdd(ctr, vMul(tan, zShift)) : ctr;
    const baseR = Math.max(0.01, radiusFn(f));
    for (let j = 0; j <= segs; j++) {
      const ang = ((j % segs) / segs) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const r = Math.max(0.005, baseR * rMul);
      const off = vAdd(vMul(uA, ca * r * ex), vMul(vA, sa * r * ey));
      const nrm = vNorm(vAdd(vMul(uA, ca / Math.max(0.18, ex)), vMul(vA, sa / Math.max(0.18, ey))));
      const pos = vAdd(cPos, off);
      const across = opts.acrossFn ? opts.acrossFn(f, ang) : j / segs;
      const phys = opts.physFn ? opts.physFn(f, ang, arcVal) : ([0.14, 0.5, arcVal, 0] as [number, number, number, number]);
      b.pushV(pos, nrm, tan, ss, f, across, pid, entityIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, arcVal);
    }
    totalRings++;
  };

  if (doCap) {
    const r0 = radiusFn(0) * Math.min(ex, ey);
    for (let k = capRings; k >= 1; k--) {
      const th = (k / capRings) * Math.PI * 0.5;
      emitRing(pts[0], uAxes[0], vAxes[0], tans[0], 0, -Math.sin(th) * r0, k === capRings ? 0.004 : Math.cos(th), -Math.sin(th) * r0 * 0.85);
    }
  }
  for (let i = 0; i < M; i++) {
    emitRing(pts[i], uAxes[i], vAxes[i], tans[i], i / (M - 1), arcs[i], 1.0, 0);
  }
  if (doCap) {
    const r1 = radiusFn(1) * Math.min(ex, ey);
    for (let k = 1; k <= capRings; k++) {
      const th = (k / capRings) * Math.PI * 0.5;
      emitRing(pts[M - 1], uAxes[M - 1], vAxes[M - 1], tans[M - 1], 1, totalArc + Math.sin(th) * r1, k === capRings ? 0.004 : Math.cos(th), Math.sin(th) * r1 * 0.85);
    }
  }
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = vStart + i * stride + j;
      b.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  b.recomputeNormals(vStart, totalRings * stride, triStart, totalRings, stride);
}

/** Crisp faceted 3D 5-pointed Golden Bethlehem Star centered at `ctr` in plane `(uAx, vAx)` with depth along `wAx`. */
export function addStar3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  R: number,
  ss: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  const innerR = R * 0.43;
  const depth = R * 0.28;
  const frontApex = vAdd(ctr, vMul(wAx, depth));
  const backApex = vAdd(ctr, vMul(wAx, -depth));
  const ring: V3[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * 0.5 + (i / 10) * Math.PI * 2;
    const rad = i % 2 === 0 ? R : innerR;
    ring.push(vAdd(ctr, vAdd(vMul(uAx, Math.cos(ang) * rad), vMul(vAx, Math.sin(ang) * rad))));
  }
  for (let i = 0; i < 10; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % 10];
    pushFlatTri(b, frontApex, a, c, ss, pid, entIdx, 0.5, 0.5, [0.06, 0.8, 0, 0]);
    pushFlatTri(b, backApex, c, a, ss, pid, entIdx, 0.5, 0.5, [0.12, 0.6, 0, 0]);
  }
}

/** Hand-blown glossy glass Christmas bauble (`ss = 1`) crowned with a golden cap & hanging ring (`ss = 3`). */
export function addBauble3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upHint: V3,
  R: number,
  colorSlot: number,
  entIdx: number,
): void {
  const [uAx, vAx, wAx] = basisFromDir(upHint);
  const pid = b.nextPiece();
  const prof: [number, number, number, number][] = [];
  const rings = 10;
  for (let i = 0; i <= rings; i++) {
    const theta = (i / rings) * Math.PI;
    const r = Math.max(0.008, Math.sin(theta) * R);
    const z = -Math.cos(theta) * R;
    const ao = 0.08 + 0.16 * Math.abs(Math.cos(theta));
    prof.push([r, z, ao, colorSlot]);
  }
  b.addLathe(ctr, uAx, vAx, wAx, prof, 14, 1, pid, entIdx, [0.5, 0.5, 0.5, 0], undefined, (_ang, pf) => [
    0.08 + 0.14 * Math.abs(pf - 0.5) * 2,
    pf,
    0,
    colorSlot,
  ]);
  // Stamp `across = colorSlot` cleanly on bauble vertices so shader picks ruby/emerald/gold/cobalt!
  const vEnd = b.SU.length / 4;
  const vCount = (rings + 1) * 15;
  for (let i = Math.max(0, vEnd - vCount); i < vEnd; i++) {
    b.SU[4 * i + 2] = colorSlot;
  }

  // Brushed gold crown cap (`ss = 3`) on top of the bauble
  const capProf: [number, number, number, number][] = [
    [R * 0.30, R * 0.86, 0.18, 0],
    [R * 0.32, R * 1.14, 0.10, 0],
    [R * 0.22, R * 1.22, 0.08, 0],
    [0.01, R * 1.24, 0.08, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, capProf, 10, 3, b.nextPiece(), entIdx);
}

/** Layered evergreen pine-needle tuft bristling outward (`ss = 0`). */
export function addPineTuft3D(
  b: MacroMeshBuilder,
  origin: V3,
  dir: V3,
  outHint: V3,
  len: number,
  entIdx: number,
  seed: number,
): void {
  const [uAx, vAx, wAx] = basisFromDir(dir, outHint);
  const pid = b.nextPiece();
  const blades = 5;
  for (let k = 0; k < blades; k++) {
    const ang = (k / blades) * Math.PI * 2 + hash1(k * 23 + seed) * 0.5;
    const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
    const bladeDir = vNorm(vAdd(vMul(wAx, 0.55), vMul(radial, 0.85)));
    const side = vNorm(vCross(bladeDir, wAx));
    const L = len * (0.78 + 0.36 * hash1(k * 41 + seed));
    const hw = L * 0.17;
    const p0 = vAdd(origin, vMul(side, -hw));
    const p1 = vAdd(origin, vMul(side, hw));
    const mid = vAdd(origin, vMul(bladeDir, L * 0.55));
    const tip = vAdd(origin, vMul(bladeDir, L));
    const p2 = vAdd(mid, vMul(side, -hw * 0.65));
    const p3 = vAdd(mid, vMul(side, hw * 0.65));
    const n = vNorm(vCross(vSub(p1, p0), vSub(tip, p0)));
    const base = b.P.length / 3;
    b.pushV(p0, n, bladeDir, 0, 0.0, 0, pid, entIdx, 1, [0.35, 0.0, 0, 0]);
    b.pushV(p1, n, bladeDir, 0, 0.0, 1, pid, entIdx, 1, [0.35, 0.0, 0, 0]);
    b.pushV(p2, n, bladeDir, 0, 0.55, 0, pid, entIdx, 1, [0.18, 0.55, 0, 0]);
    b.pushV(p3, n, bladeDir, 0, 0.55, 1, pid, entIdx, 1, [0.18, 0.55, 0, 0]);
    b.pushV(tip, n, bladeDir, 0, 1.0, 0.5, pid, entIdx, 1, [0.06, 1.0, 0, 0]);
    b.IDX.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
}

/** Sculpted 3D holiday ribbon bow (silky 14-sided looped ears + plush knot + graceful flowing tails). */
export function addRibbonBow3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  scale: number,
  ss: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  // Central plush knot (smooth 10x14 sphere)
  const kv0 = b.P.length / 3;
  b.addSphere(ctr, scale * 0.25, 10, 14, ss, pid, entIdx);
  for (let v = kv0; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.62;
  // Left & right sculpted satin ribbon loops
  for (const sgn of [-1, 1]) {
    const loopPts: V3[] = [];
    for (let k = 0; k <= 16; k++) {
      const f = k / 16;
      const ang = f * Math.PI * 2;
      const lx = sgn * (0.54 - 0.46 * Math.cos(ang)) * scale;
      const ly = Math.sin(ang) * 0.36 * scale + 0.10 * scale;
      const lz = Math.sin(ang * 0.5) * 0.18 * scale;
      loopPts.push(vAdd(ctr, vAdd(vMul(uAx, lx), vAdd(vMul(vAx, ly), vMul(wAx, lz)))));
    }
    addSmoothTube(b, loopPts, () => scale * 0.155, 14, ss, b.nextPiece(), entIdx, {
      elliptical: [1.65, 0.36],
      acrossFn: () => 0.62,
      cap: false,
    });
    // Graceful trailing ribbon tail
    const t0 = ctr;
    const t1 = vAdd(ctr, vAdd(vMul(uAx, sgn * scale * 0.38), vMul(vAx, -scale * 0.52)));
    const t2 = vAdd(ctr, vAdd(vMul(uAx, sgn * scale * 0.58), vAdd(vMul(vAx, -scale * 0.96), vMul(wAx, scale * 0.12))));
    addSmoothTube(b, [t0, t1, t2], (f) => scale * (0.14 + 0.03 * f), 12, ss, b.nextPiece(), entIdx, {
      elliptical: [1.6, 0.34],
      acrossFn: () => 0.62,
    });
  }
}

/**
 * Ribbed 10-lobed 3D Jack-o'-Lantern Pumpkin (`ss = 1`) with curled woody stem (`ss = 3`)
 * and fiery glowing carved triangular eyes, nose, and jagged grin (`ss = 2`) facing `faceDir`!
 */
export function addPumpkin3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upHint: V3,
  faceDir: V3,
  R: number,
  entIdx: number,
): void {
  const wAx = vNorm(upHint);
  const fProj = vSub(faceDir, vMul(wAx, vDot(faceDir, wAx)));
  const fAx = vLen(fProj) > 1e-4 ? vNorm(fProj) : basisFromDir(wAx)[0];
  const rAx = vNorm(vCross(wAx, fAx));

  // 10-lobed oblate ribbed pumpkin lathe (`ss = 1`)
  const prof: [number, number, number, number][] = [];
  const rings = 12;
  for (let i = 0; i <= rings; i++) {
    const theta = (i / rings) * Math.PI;
    // Slight top/bottom dimple typical of real pumpkins
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const r = Math.max(0.01, s * R * 1.12);
    const dimple = Math.pow(Math.abs(c), 4.0) * 0.18 * R;
    const z = (-c * 0.84 * R) + (c > 0 ? dimple : -dimple);
    prof.push([r, z, 0.12, 0.5]);
  }
  const ribs = 10;
  b.addLathe(
    ctr,
    rAx,
    fAx,
    wAx,
    prof,
    24,
    1,
    b.nextPiece(),
    entIdx,
    [0.5, 0.5, 0.5, 0],
    (ang, pf) => 1.0 + 0.10 * Math.sin(pf * Math.PI) * Math.abs(Math.cos(ang * ribs * 0.5)),
    (ang, pf) => {
      const ribCrest = Math.abs(Math.cos(ang * ribs * 0.5));
      const ao = 0.08 + 0.34 * (1.0 - ribCrest) + 0.18 * Math.abs(pf - 0.5) * 2;
      return [ao, ribCrest, pf, 0];
    },
  );

  // Curled woody stem (`ss = 3`) rising out of the top dimple
  const stemPts: V3[] = [
    vAdd(ctr, vMul(wAx, R * 0.62)),
    vAdd(ctr, vAdd(vMul(wAx, R * 0.98), vMul(rAx, R * 0.08))),
    vAdd(ctr, vAdd(vMul(wAx, R * 1.24), vAdd(vMul(rAx, R * 0.24), vMul(fAx, -R * 0.08)))),
    vAdd(ctr, vAdd(vMul(wAx, R * 1.34), vMul(rAx, R * 0.42))),
  ];
  addSmoothTube(b, stemPts, (f) => R * (0.19 * (1 - 0.42 * f)), 7, 3, b.nextPiece(), entIdx);

  // Glowing carved Jack-o'-Lantern face (`ss = 2`) mounted cleanly on the front surface facing `fAx`!
  const surfPt = (rx: number, wz: number, lift = 1.05): V3 => {
    const y2 = Math.max(0.25, 1.0 - rx * rx * 0.65 - wz * wz * 0.85);
    const fy = Math.sqrt(y2) * R * 1.15 * lift;
    return vAdd(ctr, vAdd(vMul(rAx, rx * R), vAdd(vMul(wAx, wz * R), vMul(fAx, fy))));
  };
  const facePid = b.nextPiece();
  // Left slanted glowing eye triangle
  pushFlatTri(b, surfPt(-0.52, 0.14), surfPt(-0.16, 0.10), surfPt(-0.32, 0.40), 2, facePid, entIdx);
  // Right slanted glowing eye triangle
  pushFlatTri(b, surfPt(0.16, 0.10), surfPt(0.52, 0.14), surfPt(0.32, 0.40), 2, facePid, entIdx);
  // Glowing triangular nose
  pushFlatTri(b, surfPt(-0.12, -0.08), surfPt(0.12, -0.08), surfPt(0.0, 0.08), 2, facePid, entIdx);
  // Curved jagged glowing toothy grin (5 segments!)
  const grinPts: [number, number][] = [
    [-0.58, -0.14],
    [-0.36, -0.36],
    [-0.14, -0.28],
    [0.0, -0.40],
    [0.14, -0.28],
    [0.36, -0.36],
    [0.58, -0.14],
  ];
  for (let i = 0; i < grinPts.length - 1; i++) {
    const [x0, y0] = grinPts[i];
    const [x1, y1] = grinPts[i + 1];
    const p0 = surfPt(x0, y0);
    const p1 = surfPt(x1, y1);
    const p2 = surfPt(x0 * 0.94, y0 - 0.15);
    const p3 = surfPt(x1 * 0.94, y1 - 0.15);
    pushFlatTri(b, p0, p1, p3, 2, facePid, entIdx);
    pushFlatTri(b, p0, p3, p2, 2, facePid, entIdx);
  }
}

/** Sculpted 3D swooping Halloween bat (`ss = 4`) with plump body, pointed ears & scalloped wings. */
export function addBat3D(
  b: MacroMeshBuilder,
  ctr: V3,
  right: V3,
  up: V3,
  fwd: V3,
  span: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  // Plump dark body + head
  b.addSphere(ctr, span * 0.11, 6, 8, 4, pid, entIdx);
  const head = vAdd(ctr, vMul(up, span * 0.11));
  b.addSphere(head, span * 0.075, 5, 7, 4, pid, entIdx);
  // Two tiny pointed bat ears
  for (const sgn of [-1, 1]) {
    const e0 = vAdd(head, vMul(right, sgn * span * 0.02));
    const e1 = vAdd(head, vMul(right, sgn * span * 0.07));
    const eTip = vAdd(head, vAdd(vMul(right, sgn * span * 0.06), vMul(up, span * 0.11)));
    pushFlatTri(b, e0, e1, eTip, 4, pid, entIdx);
    pushFlatTri(b, e1, e0, eTip, 4, pid, entIdx);
  }
  // Sweeping scalloped 3D bat wings (left & right, slightly angled forward for dynamic swoop!)
  for (const sgn of [-1, 1]) {
    const pt = (rx: number, uy: number, fz: number): V3 =>
      vAdd(ctr, vAdd(vMul(right, sgn * rx * span), vAdd(vMul(up, uy * span), vMul(fwd, fz * span))));
    const shoulder = pt(0.06, 0.06, 0.0);
    const wrist = pt(0.28, 0.22, 0.08);
    const wingTip = pt(0.56, 0.08, 0.14);
    const finger1 = pt(0.42, -0.14, 0.06);
    const finger2 = pt(0.24, -0.16, 0.02);
    const hip = pt(0.05, -0.10, -0.02);
    const tris: [V3, V3, V3][] = [
      [shoulder, wrist, finger2],
      [shoulder, finger2, hip],
      [wrist, wingTip, finger1],
      [wrist, finger1, finger2],
    ];
    for (const [p0, p1, p2] of tris) {
      pushFlatTri(b, p0, p1, p2, 4, pid, entIdx);
      pushFlatTri(b, p0, p2, p1, 4, pid, entIdx);
    }
  }
}

/** Iconic crooked Witch's Hat (`ss = 4` midnight velvet brim & cone + `ss = 2` glowing amber band). */
export function addWitchHat3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  scale: number,
  entIdx: number,
): void {
  // Gently curved storybook brim (`ss = 4`)
  const brimProf: [number, number, number, number][] = [
    [0.01, -scale * 0.02, 0.22, 0],
    [scale * 0.50, -scale * 0.02, 0.16, 0],
    [scale * 0.92, scale * 0.02, 0.12, 0],
    [scale * 1.22, scale * 0.12, 0.08, 0],
    [scale * 1.18, scale * 0.17, 0.10, 0],
    [scale * 0.50, scale * 0.11, 0.18, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, brimProf, 18, 4, b.nextPiece(), entIdx, [0.5, 0.5, 0.5, 0], (ang) => 1 + 0.06 * Math.sin(ang * 3));

  // Glowing golden-amber hat band seated snugly on the brim (`ss = 2`)
  const bandProf: [number, number, number, number][] = [
    [scale * 0.53, scale * 0.07, 0.08, 0],
    [scale * 0.51, scale * 0.27, 0.08, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, bandProf, 16, 2, b.nextPiece(), entIdx);

  // Tall crooked curving witch cone seated cleanly on top of the brim (cap: false so zero lump pokes underneath!)
  const conePts: V3[] = [
    vAdd(ctr, vMul(wAx, scale * 0.10)),
    vAdd(ctr, vAdd(vMul(wAx, scale * 0.58), vMul(uAx, scale * 0.04))),
    vAdd(ctr, vAdd(vMul(wAx, scale * 1.08), vMul(uAx, scale * 0.22))),
    vAdd(ctr, vAdd(vMul(wAx, scale * 1.50), vMul(uAx, scale * 0.54))),
  ];
  addSmoothTube(b, conePts, (f) => Math.max(0.02, scale * 0.50 * Math.pow(1 - f * 0.96, 0.95)), 14, 4, b.nextPiece(), entIdx, { cap: false });
}

/**
 * Genuine plump 3D parametric sculpted Plush Velvet Heart (`ss = 1`).
 * Uses the exact heart curve `(16 sin³t, 13 cos t - 5 cos 2t - 2 cos 3t - cos 4t)` inflated
 * across 5 smooth domed rings on both front and back faces so it catches curved velvet & studio highlights!
 */
export function addHeart3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  scale: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  const segs = 24;
  const rings = 5;
  const thick = scale * 0.42;
  const vStart = b.P.length / 3;
  const triStart = b.IDX.length;

  const heartXY = (ang: number): [number, number] => {
    const s = Math.sin(ang);
    const x = 16 * s * s * s;
    const y = 13 * Math.cos(ang) - 5 * Math.cos(2 * ang) - 2 * Math.cos(3 * ang) - Math.cos(4 * ang);
    return [(x / 16) * scale, ((y + 2.2) / 16) * scale];
  };

  // Build closed front-dome -> rim -> back-dome grid (`2 * rings + 1` rings × `segs + 1` columns)
  const totalRings = rings * 2 + 1;
  const stride = segs + 1;
  for (let ri = 0; ri < totalRings; ri++) {
    // phi runs from 0 (front apex) -> PI/2 (rim equator) -> PI (back apex)
    const phi = (ri / (totalRings - 1)) * Math.PI;
    const radMul = ri === 0 || ri === totalRings - 1 ? 0.012 : Math.sin(phi);
    const zVal = Math.cos(phi) * thick;
    const ao = 0.08 + 0.16 * Math.pow(1 - Math.abs(Math.cos(phi)), 2.0);
    for (let j = 0; j <= segs; j++) {
      const ang = ((j % segs) / segs) * Math.PI * 2;
      const [hx, hy] = heartXY(ang);
      const pos = vAdd(ctr, vAdd(vMul(uAx, hx * radMul), vAdd(vMul(vAx, hy * radMul), vMul(wAx, zVal))));
      const nrm = vNorm(vAdd(vMul(uAx, hx * radMul), vAdd(vMul(vAx, hy * radMul), vMul(wAx, zVal * 1.6))));
      b.pushV(pos, nrm, uAx, 1, ri / (totalRings - 1), j / segs, pid, entIdx, 1, [ao, 0.5, 0, 0]);
    }
  }
  for (let ri = 0; ri < totalRings - 1; ri++) {
    for (let j = 0; j < segs; j++) {
      const a = vStart + ri * stride + j;
      b.IDX.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  b.recomputeNormals(vStart, totalRings * stride, triStart, totalRings, stride);
}

/** Multi-tiered blooming 3D Crimson Velvet Rose (`ss = 2` petals + lush rosebud core + `ss = 5` sage calyx leaves). */
export function addRose3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  R: number,
  entIdx: number,
  seed: number,
): void {
  const pid = b.nextPiece();
  // Lush tightly-furled dark crimson rosebud core in the center (ZERO hollow center hole!)
  b.addSphere(vAdd(ctr, vMul(wAx, R * 0.28)), R * 0.34, 7, 10, 2, pid, entIdx);
  // 3 concentric spiral tiers of rounded cupped velvet petals
  const tiers: { count: number; rad: number; h: number; tilt: number; pW: number }[] = [
    { count: 5, rad: R * 0.24, h: R * 0.60, tilt: 0.34, pW: R * 0.38 },
    { count: 7, rad: R * 0.52, h: R * 0.64, tilt: 0.68, pW: R * 0.46 },
    { count: 9, rad: R * 0.80, h: R * 0.56, tilt: 1.02, pW: R * 0.52 },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const tr = tiers[ti];
    for (let k = 0; k < tr.count; k++) {
      const ang = (k / tr.count) * Math.PI * 2 + ti * 0.55 + hash1(k * 17 + ti * 31 + seed) * 0.25;
      const radDir = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      const sideDir = vAdd(vMul(uAx, -Math.sin(ang)), vMul(vAx, Math.cos(ang)));
      const baseP = vAdd(ctr, vMul(radDir, tr.rad * 0.55));
      const midP = vAdd(baseP, vAdd(vMul(wAx, tr.h * 0.58), vMul(radDir, tr.rad * 0.55 * tr.tilt)));
      const tipP = vAdd(baseP, vAdd(vMul(wAx, tr.h * 0.92), vMul(radDir, tr.rad * 0.98 * tr.tilt)));

      const p0 = vAdd(baseP, vMul(sideDir, -tr.pW * 0.42));
      const p1 = vAdd(baseP, vMul(sideDir, tr.pW * 0.42));
      const p2 = vAdd(midP, vAdd(vMul(sideDir, -tr.pW * 0.68), vMul(radDir, tr.pW * 0.14)));
      const p3 = vAdd(midP, vAdd(vMul(sideDir, tr.pW * 0.68), vMul(radDir, tr.pW * 0.14)));
      const p4 = vAdd(tipP, vMul(sideDir, -tr.pW * 0.36));
      const p5 = vAdd(tipP, vMul(sideDir, tr.pW * 0.36));
      const n = vNorm(vAdd(vMul(wAx, 0.5), vMul(radDir, 0.85)));
      const base = b.P.length / 3;
      b.pushV(p0, n, sideDir, 2, 0.0, 0.2, pid, entIdx, 1, [0.35, 0, 0, 0]);
      b.pushV(p1, n, sideDir, 2, 0.0, 0.8, pid, entIdx, 1, [0.35, 0, 0, 0]);
      b.pushV(p2, n, sideDir, 2, 0.55, 0.1, pid, entIdx, 1, [0.16, 0.5, 0, 0]);
      b.pushV(p3, n, sideDir, 2, 0.55, 0.9, pid, entIdx, 1, [0.16, 0.5, 0, 0]);
      b.pushV(p4, n, sideDir, 2, 1.0, 0.2, pid, entIdx, 1, [0.06, 1.0, 0, 0]);
      b.pushV(p5, n, sideDir, 2, 1.0, 0.8, pid, entIdx, 1, [0.06, 1.0, 0, 0]);
      // Double-sided cupped velvet petal
      b.IDX.push(
        base, base + 1, base + 2, base + 1, base + 3, base + 2,
        base + 2, base + 3, base + 4, base + 3, base + 5, base + 4,
        base, base + 2, base + 1, base + 1, base + 2, base + 3,
        base + 2, base + 4, base + 3, base + 3, base + 4, base + 5,
      );
    }
  }
  // 4 sage-emerald calyx leaves (`ss = 5`, `across = 0.2`) tucked behind the bloom
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + 0.4;
    const dir = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
    const side = vAdd(vMul(uAx, -Math.sin(ang)), vMul(vAx, Math.cos(ang)));
    const a = vAdd(ctr, vAdd(vMul(wAx, -R * 0.08), vMul(dir, R * 0.42)));
    const tip = vAdd(ctr, vAdd(vMul(wAx, -R * 0.14), vMul(dir, R * 1.28)));
    const l = vAdd(vLerp(a, tip, 0.45), vMul(side, -R * 0.28));
    const r = vAdd(vLerp(a, tip, 0.45), vMul(side, R * 0.28));
    pushFlatTri(b, a, r, tip, 5, pid, entIdx, 0.5, 0.2);
    pushFlatTri(b, a, tip, l, 5, pid, entIdx, 0.5, 0.2);
    pushFlatTri(b, a, tip, r, 5, pid, entIdx, 0.5, 0.2);
    pushFlatTri(b, a, l, tip, 5, pid, entIdx, 0.5, 0.2);
  }
}

/** Brushed rose-gold Cupid's Arrow (`ss = 3`) with sculpted mini-heart arrowhead & twin fletching feathers. */
export function addCupidArrow3D(
  b: MacroMeshBuilder,
  start: V3,
  end: V3,
  upHint: V3,
  radius: number,
  entIdx: number,
): void {
  const dir = vNorm(vSub(end, start));
  const [uAx, vAx] = basisFromDir(dir, upHint);
  const pid = b.nextPiece();
  // Sleek gleaming rose-gold arrow shaft
  addSmoothTube(b, [start, vLerp(start, end, 0.5), end], () => radius * 1.15, 8, 3, pid, entIdx);
  // Sculpted mini 3D rose-gold heart arrowhead pointing along `dir`!
  const headCtr = vSub(end, vMul(dir, radius * 2.8));
  const hs = radius * 4.6;
  const vStart = b.P.length / 3;
  // Build heart with its pointed tip pointing forward along `+dir` (so heart's -vAx points along `dir`!)
  addHeart3D(b, headCtr, uAx, vMul(dir, -1), vAx, hs, entIdx);
  // Recode heart arrowhead to brushed rose-gold (`ss = 3`)!
  for (let v = vStart; v < b.P.length / 3; v++) b.SU[4 * v + 3] = 3;
  // Tail fletching feathers (2 crossed rose-gold feather vanes!)
  const fStart = vAdd(start, vMul(dir, radius * 1.0));
  const fEnd = vAdd(start, vMul(dir, radius * 10.5));
  for (const ax of [uAx, vAx]) {
    for (const sgn of [-1, 1]) {
      const a = fStart;
      const d = fEnd;
      const pOuter0 = vAdd(fStart, vAdd(vMul(ax, sgn * radius * 3.8), vMul(dir, -radius * 1.5)));
      const pOuter1 = vAdd(fEnd, vMul(ax, sgn * radius * 2.4));
      pushFlatTri(b, a, pOuter0, pOuter1, 3, pid, entIdx);
      pushFlatTri(b, a, pOuter1, d, 3, pid, entIdx);
      pushFlatTri(b, a, pOuter1, pOuter0, 3, pid, entIdx);
      pushFlatTri(b, a, d, pOuter1, 3, pid, entIdx);
    }
  }
}

/** True smooth 3D arched spring sprout leaf (`ss = 2`, curved blade + midrib arch, ZERO flat triangles!). */
export function addSpringLeaf3D(
  b: MacroMeshBuilder,
  root: V3,
  dir: V3,
  upHint: V3,
  len: number,
  width: number,
  entIdx: number,
): void {
  const fwd = vNorm(dir);
  let side = vCross(fwd, upHint);
  if (vLen(side) < 1e-4) side = vCross(fwd, [0, 1, 0]);
  if (vLen(side) < 1e-4) side = vCross(fwd, [1, 0, 0]);
  side = vNorm(side);
  const up = vNorm(vCross(side, fwd));
  const pid = b.nextPiece();
  const nSeg = 5;
  const pts: V3[] = [];
  for (let i = 0; i <= nSeg; i++) {
    const f = i / nSeg;
    const arch = Math.sin(f * Math.PI) * len * 0.20 - f * f * len * 0.08;
    pts.push(vAdd(root, vAdd(vMul(fwd, f * len), vMul(up, arch))));
  }
  addSmoothTube(b, pts, (f) => {
    const w = Math.sin(Math.pow(f, 0.72) * Math.PI);
    return Math.max(0.012 * width, width * 0.48 * w);
  }, 8, 2, pid, entIdx, {
    elliptical: [1.65, 0.24],
    hints: pts.map(() => side),
    acrossFn: (f) => f,
  });
}

/** True asymmetric ovoid 3D Hand-Painted Pastel Kraslice Easter Egg (`ss = 1`, high-res 18x24 Faberge ovoid!). */
export function addEasterEgg3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upAxis: V3,
  R: number,
  colorSlot: number,
  entIdx: number,
): void {
  const [uAx, vAx, wAx] = basisFromDir(upAxis);
  const pid = b.nextPiece();
  const rings = 18;
  const segs = 24;
  const prof: [number, number, number, number][] = [];
  for (let i = 0; i <= rings; i++) {
    const f = i / rings; // 0 = plump bottom pole, 1 = tapered top pole
    const theta = f * Math.PI;
    // Authentic hen-egg ovoid asymmetry: wider lower belly, gently tapered upper apex
    const asym = 1.0 - 0.16 * Math.cos(theta);
    const r = Math.max(0.006, Math.sin(theta) * R * 0.78 * asym);
    const z = -Math.cos(theta) * R * 1.08;
    const ao = 0.06 + 0.14 * Math.abs(Math.cos(theta));
    prof.push([r, z, ao, colorSlot]);
  }
  const vStart = b.P.length / 3;
  b.addLathe(ctr, uAx, vAx, wAx, prof, segs, 1, pid, entIdx, [0.5, 0.5, 0.5, 0], undefined, (ang, pf) => [
    0.06 + 0.12 * Math.abs(pf - 0.5) * 2,
    Math.cos(ang),
    Math.sin(ang),
    colorSlot,
  ]);
  const vEnd = b.P.length / 3;
  for (let i = vStart; i < vEnd; i++) {
    b.SU[4 * i + 2] = colorSlot;
  }
}

/** High-res 10-petal sculpted 3D cupped Spring Daisy (`ss = 4`, smooth curved petals + tufted golden pollen dome, ZERO flat triangles!). */
export function addDaisy3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  R: number,
  petalTone: number,
  entIdx: number,
): void {
  const pid = b.nextPiece();
  // Tufted golden pollen cushion dome (`across = 0.88`, high-res 10x14!)
  const vStart = b.P.length / 3;
  b.addSphere(vAdd(ctr, vMul(wAx, R * 0.16)), R * 0.30, 10, 14, 4, pid, entIdx);
  for (let i = vStart; i < b.P.length / 3; i++) b.SU[4 * i + 2] = 0.88;

  // 10 lush, smoothly curved 3D cupped petals radiating cleanly around the golden cushion
  const nPetals = 10;
  for (let k = 0; k < nPetals; k++) {
    const ang = (k / nPetals) * Math.PI * 2 + (k % 2) * 0.04;
    const dir = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
    const side = vAdd(vMul(uAx, -Math.sin(ang)), vMul(vAx, Math.cos(ang)));
    const liftMul = (k % 2 === 0 ? 1.0 : 0.72);
    const pts: V3[] = [
      vAdd(ctr, vAdd(vMul(dir, R * 0.22), vMul(wAx, R * 0.04))),
      vAdd(ctr, vAdd(vMul(dir, R * 0.52), vMul(wAx, R * 0.15 * liftMul))),
      vAdd(ctr, vAdd(vMul(dir, R * 0.82), vMul(wAx, R * 0.14 * liftMul))),
      vAdd(ctr, vAdd(vMul(dir, R * 1.06), vMul(wAx, R * 0.04 * liftMul))),
    ];
    addSmoothTube(b, pts, (f) => {
      const profile = Math.sin(Math.pow(f, 0.68) * Math.PI);
      return Math.max(0.015 * R, R * 0.165 * (0.28 + 0.72 * profile));
    }, 8, 4, pid, entIdx, {
      elliptical: [1.45, 0.30],
      hints: pts.map(() => side),
      acrossFn: () => petalTone,
    });
  }
}

/** Playful pair of velvety sculpted 3D Plush Bunny Ears (`ss = 3`: 16-sided snow-white outer plush + blush-pink inner ear!). */
export function addBunnyEars3D(
  b: MacroMeshBuilder,
  baseCtr: V3,
  right: V3,
  up: V3,
  fwd: V3,
  height: number,
  entIdx: number,
): void {
  for (let earIdx = 0; earIdx < 2; earIdx++) {
    const sgn = earIdx === 0 ? -1 : 1;
    const floppy = earIdx === 1; // Right ear bends playfully forward!
    const root = vAdd(baseCtr, vMul(right, sgn * height * 0.19));
    const pts: V3[] = [];
    const steps = 12;
    for (let k = 0; k <= steps; k++) {
      const f = k / steps;
      const spread = sgn * (0.14 * f + 0.06 * f * f) * height;
      const bendFwd = floppy && f > 0.50 ? Math.pow((f - 0.50) / 0.50, 1.65) * height * 0.38 : f * height * 0.04;
      const yDrop = floppy && f > 0.60 ? Math.pow((f - 0.60) / 0.40, 1.75) * height * 0.17 : 0;
      pts.push(vAdd(root, vAdd(vMul(right, spread), vAdd(vMul(up, f * height - yDrop), vMul(fwd, bendFwd)))));
    }
    // Velvety snow-white plush outer ear (`across = 0.10`, 16-sided silky contour!)
    addSmoothTube(b, pts, (f) => height * (0.065 + 0.115 * Math.sin(Math.pow(f, 0.76) * Math.PI)), 16, 3, b.nextPiece(), entIdx, {
      elliptical: [1.34, 0.52],
      hints: pts.map(() => right),
      acrossFn: () => 0.10,
    });
    // Soft blush-pink inner ear velvet (`across = 0.88`) cleanly seated in front of white plush
    const innerPts = pts.slice(1, steps).map((p) => vAdd(p, vMul(fwd, height * 0.090)));
    addSmoothTube(b, innerPts, (f) => height * (0.036 + 0.066 * Math.sin(f * Math.PI)), 12, 3, b.nextPiece(), entIdx, {
      elliptical: [1.08, 0.24],
      hints: innerPts.map(() => right),
      acrossFn: () => 0.88,
    });
  }
}

// =========================================================================
// SMALL-MOLECULE HELPER: Clean Atom/Bond/Ring Frame Extraction
// =========================================================================
interface SmallMolContext {
  atoms: number[];
  coords: (i: number) => V3;
  center: V3;
  radius: number;
  viewX: V3;
  viewY: V3;
  viewZ: V3;
  ringAtomSet: Set<number>;
  ringFrames: { ctr: V3; r: number; u: V3; v: V3; n: V3; atoms: number[] }[];
  bonds: { a: number; b: number; inRing: boolean }[];
}

function analyzeSmallMol(mol: Molecule, showH: boolean, frameAxes?: [V3, V3, V3]): SmallMolContext {
  const atoms: number[] = [];
  for (let i = 0; i < mol.atoms.length; i++) {
    if (showH || mol.atoms[i].isHeavy) atoms.push(i);
  }
  const coords = (i: number): V3 => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];
  let cx = 0, cy = 0, cz = 0;
  for (const i of atoms) {
    const p = coords(i);
    cx += p[0]; cy += p[1]; cz += p[2];
  }
  const cnt = Math.max(1, atoms.length);
  const center: V3 = [cx / cnt, cy / cnt, cz / cnt];
  let radius = 2.5;
  for (const i of atoms) radius = Math.max(radius, vLen(vSub(coords(i), center)));

  const viewX: V3 = frameAxes ? vNorm(frameAxes[0]) : [1, 0, 0];
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];

  const atomSet = new Set(atoms);
  const ringAtomSet = new Set<number>();
  const ringFrames: SmallMolContext['ringFrames'] = [];
  for (const ring of mol.rings) {
    const rAtoms = ring.atoms.filter((ai) => atomSet.has(ai));
    if (rAtoms.length < 3) continue;
    for (const ai of rAtoms) ringAtomSet.add(ai);
    let rx = 0, ry = 0, rz = 0;
    for (const ai of rAtoms) {
      const p = coords(ai);
      rx += p[0]; ry += p[1]; rz += p[2];
    }
    const rCtr: V3 = [rx / rAtoms.length, ry / rAtoms.length, rz / rAtoms.length];
    let avgR = 0;
    for (const ai of rAtoms) avgR += vLen(vSub(coords(ai), rCtr));
    avgR /= rAtoms.length;
    const e1 = vSub(coords(rAtoms[0]), rCtr);
    const e2 = vSub(coords(rAtoms[Math.floor(rAtoms.length / 3)]), rCtr);
    let n = vCross(e1, e2);
    if (vLen(n) < 1e-4) n = viewZ;
    n = vNorm(n);
    if (vDot(n, viewZ) < 0) n = vMul(n, -1);
    const [u, v] = basisFromDir(n, viewX);
    ringFrames.push({ ctr: rCtr, r: Math.max(0.95, avgR), u, v, n, atoms: rAtoms });
  }

  const bonds: SmallMolContext['bonds'] = [];
  for (const bd of mol.bonds) {
    if (!atomSet.has(bd.a) || !atomSet.has(bd.b)) continue;
    bonds.push({ a: bd.a, b: bd.b, inRing: ringAtomSet.has(bd.a) && ringAtomSet.has(bd.b) });
  }
  return { atoms, coords, center, radius, viewX, viewY, viewZ, ringAtomSet, ringFrames, bonds };
}

function highestAtom(ctx: SmallMolContext): V3 {
  let best = ctx.center;
  let bestY = -Infinity;
  for (const ai of ctx.atoms) {
    const p = ctx.coords(ai);
    const y = vDot(vSub(p, ctx.center), ctx.viewY);
    if (y > bestY) { bestY = y; best = p; }
  }
  return best;
}

// =========================================================================
// 1. SMALL-MOLECULE CHRISTMAS (`buildChristmasMesh`)
// =========================================================================
export function buildChristmasMesh(mol: Molecule, opts: ChristmasOptions = {}): MeshData {
  const b = new MacroMeshBuilder();
  const seed = opts.seed ?? 7;
  const ctx = analyzeSmallMol(mol, !!opts.showHydrogens, opts.frameAxes);
  const dens = opts.ornamentDensity ?? 1.0;

  // Bonds: continuous lush evergreen pine-garland boughs + alternating peppermint candy-cane branches!
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const mid = vLerp(pA, pB, 0.5);
    const isCandy = !bd.inRing && i % 3 === 0;
    const rad = isCandy ? 0.26 : 0.22;
    addSmoothTube(b, [pA, mid, pB], () => rad, 9, isCandy ? 2 : 0, b.nextPiece(), 0, {
      physFn: () => [0.14, 0.45, 0, 0],
    });
    if (!isCandy) {
      const dir = vNorm(vSub(pB, pA));
      addPineTuft3D(b, vLerp(pA, pB, 0.35), dir, ctx.viewZ, 0.68 * Math.min(1.25, dens), 0, seed + i * 19);
      addPineTuft3D(b, vLerp(pA, pB, 0.72), vMul(dir, -1), ctx.viewY, 0.64 * Math.min(1.25, dens), 0, seed + i * 37);
    }
  }

  // Chemical rings: festive wreath holly berries + miniature crimson velvet bow on top rings!
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    // Glossy hanging bauble nestled right inside prominent rings!
    const baubleR = Math.min(0.74, rf.r * 0.56) * Math.min(1.18, dens);
    addBauble3D(b, rf.ctr, ctx.viewY, baubleR, (ri * 0.29 + 0.08) % 1, 0);
    // Cluster of 3 glossy crimson holly berries on ring edge
    if (ri % 2 === 0) {
      const edge = vAdd(rf.ctr, vAdd(vMul(rf.u, rf.r * 0.92), vMul(rf.n, 0.32)));
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const bp = vAdd(edge, vAdd(vMul(rf.u, Math.cos(a) * 0.22), vMul(rf.v, Math.sin(a) * 0.22)));
        const vs = b.P.length / 3;
        b.addSphere(bp, 0.19, 6, 8, 6, b.nextPiece(), 0);
        for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.2;
      }
    }
    if (ri === 0 || (dens > 1.1 && ri === 2)) {
      const bowPos = vAdd(rf.ctr, vAdd(vMul(rf.v, -rf.r * 0.88), vMul(ctx.viewZ, 0.35)));
      addRibbonBow3D(b, bowPos, ctx.viewX, ctx.viewY, ctx.viewZ, Math.min(1.05, rf.r * 0.72), 5, 0);
    }
  }

  // Heteroatoms & outer nodes: warm glowing fairy lights (`ss = 4`) + mini baubles (`ss = 1`)
  for (let idx = 0; idx < ctx.atoms.length; idx++) {
    const ai = ctx.atoms[idx];
    const atom = mol.atoms[ai];
    const p = ctx.coords(ai);
    if (atom.element !== 'C') {
      if (idx % 2 === 0) {
        addBauble3D(b, p, ctx.viewY, 0.44 * Math.min(1.2, dens), (idx * 0.37 + 0.12) % 1, 0);
      } else {
        b.addSphere(p, 0.32, 7, 10, 4, b.nextPiece(), 0);
      }
    } else if (idx % 3 === 0) {
      b.addSphere(vAdd(p, vMul(ctx.viewZ, 0.28)), 0.20, 6, 8, 4, b.nextPiece(), 0);
    }
  }

  // Iconic 3D Golden Bethlehem Star crowning the highest point of the molecule!
  const apex = highestAtom(ctx);
  const starR = Math.max(0.82, Math.min(1.65, ctx.radius * 0.19)) * Math.min(1.18, dens);
  const starPos = vAdd(apex, vMul(ctx.viewY, starR * 1.18));
  addStar3D(b, starPos, ctx.viewX, ctx.viewY, ctx.viewZ, starR, 3, 0);

  return b.finish();
}

// =========================================================================
// 2. SMALL-MOLECULE HALLOWEEN (`buildHalloweenMesh`)
// =========================================================================
export function buildHalloweenMesh(mol: Molecule, opts: HalloweenOptions = {}): MeshData {
  const b = new MacroMeshBuilder();
  const seed = opts.seed ?? 7;
  const ctx = analyzeSmallMol(mol, !!opts.showHydrogens, opts.frameAxes);
  const pScale = opts.pumpkinScale ?? 1.0;
  const batMul = opts.batCount ?? 1.0;

  // Bonds: continuous twisted gnarled midnight deadwood branches (`ss = 0`)
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const dir = vNorm(vSub(pB, pA));
    const [uAx, vAx] = basisFromDir(dir, ctx.viewZ);
    const k1 = (hash1(i * 31 + seed) - 0.5) * 0.22;
    const k2 = (hash1(i * 59 + seed) - 0.5) * 0.22;
    const m1 = vAdd(vLerp(pA, pB, 0.34), vAdd(vMul(uAx, k1), vMul(vAx, k2)));
    const m2 = vAdd(vLerp(pA, pB, 0.68), vAdd(vMul(uAx, -k2), vMul(vAx, k1)));
    addSmoothTube(b, [pA, m1, m2, pB], (f) => 0.22 + 0.05 * Math.sin(f * Math.PI * 3), 8, 0, b.nextPiece(), 0, {
      physFn: () => [0.22, 0.4, 0, 0],
    });
  }

  // Gossamer silver cobweb threads (`ss = 5`) strung cleanly across nearby non-bonded ring/branch spans
  for (let i = 0; i < ctx.atoms.length; i += 2) {
    const pA = ctx.coords(ctx.atoms[i]);
    let bestP: V3 | null = null;
    let bestD = 3.8;
    for (let j = i + 2; j < ctx.atoms.length; j++) {
      const pB = ctx.coords(ctx.atoms[j]);
      const d = vLen(vSub(pB, pA));
      if (d > 2.2 && d < bestD) { bestD = d; bestP = pB; }
    }
    if (bestP) {
      const sag = vAdd(vLerp(pA, bestP, 0.5), vMul(ctx.viewY, -0.22));
      b.addTube([pA, sag, bestP], () => 0.045, 5, 5, b.nextPiece(), 0);
    }
  }

  // Carved Glowing 3D Jack-o'-Lantern Pumpkins nested inside prominent rings (or center for acyclic molecules!)
  const pumpkinSpots: { pos: V3; r: number }[] = [];
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    if (pumpkinSpots.some((ps) => vLen(vSub(ps.pos, rf.ctr)) < 2.2)) continue;
    pumpkinSpots.push({ pos: rf.ctr, r: Math.max(0.68, Math.min(1.02, rf.r * 0.68)) * pScale });
    if (pumpkinSpots.length >= 5) break;
  }
  if (pumpkinSpots.length === 0) {
    pumpkinSpots.push({ pos: ctx.center, r: Math.max(0.85, Math.min(1.25, ctx.radius * 0.34)) * pScale });
  }
  for (const ps of pumpkinSpots) {
    addPumpkin3D(b, ps.pos, ctx.viewY, ctx.viewZ, ps.r, 0);
  }

  // Heteroatoms: luminous cauldron-lime & spectral-violet magic orbs (`ss = 6`)
  for (let i = 0; i < ctx.atoms.length; i++) {
    const ai = ctx.atoms[i];
    if (mol.atoms[ai].element === 'C') continue;
    const p = ctx.coords(ai);
    if (pumpkinSpots.some((ps) => vLen(vSub(ps.pos, p)) < ps.r * 0.85)) continue;
    const vs = b.P.length / 3;
    b.addSphere(p, 0.38, 7, 10, 6, b.nextPiece(), 0);
    for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = i % 2 === 0 ? 0.15 : 0.85;
  }

  // Jaunty crooked Witch's Hat perched on the highest pumpkin or apex!
  const topSpot = highestAtom(ctx);
  const hatScale = Math.max(0.75, Math.min(1.35, ctx.radius * 0.18)) * pScale;
  addWitchHat3D(b, vAdd(topSpot, vMul(ctx.viewY, hatScale * 0.35)), ctx.viewX, ctx.viewZ, ctx.viewY, hatScale, 0);

  // 2-3 sculpted 3D Flying Bats cleanly spaced inside the viewport arc (ZERO edge clipping!)
  const nBats = Math.max(2, Math.round(2.6 * batMul));
  const batSpan = Math.max(1.15, Math.min(2.1, ctx.radius * 0.28));
  for (let k = 0; k < nBats; k++) {
    const frac = nBats === 1 ? 0.5 : k / (nBats - 1);
    const ang = 0.42 + frac * (Math.PI - 0.84);
    const dist = ctx.radius * (0.90 + 0.10 * ((k % 2) === 0 ? 1 : 0));
    const bx = Math.cos(ang) * dist * 1.02;
    const by = Math.sin(ang) * dist * 0.92 + ctx.radius * 0.12;
    const bz = (hash1(k * 47 + seed) - 0.5) * ctx.radius * 0.25;
    const batPos = vAdd(ctx.center, vAdd(vMul(ctx.viewX, bx), vAdd(vMul(ctx.viewY, by), vMul(ctx.viewZ, bz))));
    const tilt = (0.5 - frac) * 0.45;
    const bRight = vNorm(vAdd(vMul(ctx.viewX, Math.cos(tilt)), vMul(ctx.viewY, Math.sin(tilt))));
    const bUp = vNorm(vAdd(vMul(ctx.viewX, -Math.sin(tilt)), vMul(ctx.viewY, Math.cos(tilt))));
    addBat3D(b, batPos, bRight, bUp, ctx.viewZ, batSpan * (0.88 + 0.18 * (k % 2)), 0);
  }

  return b.finish();
}

// =========================================================================
// 3. SMALL-MOLECULE VALENTINE (`buildValentineMesh`)
// =========================================================================
export function buildValentineMesh(mol: Molecule, opts: ValentineOptions = {}): MeshData {
  const b = new MacroMeshBuilder();
  const seed = opts.seed ?? 7;
  const ctx = analyzeSmallMol(mol, !!opts.showHydrogens, opts.frameAxes);
  const hScale = opts.heartScale ?? 1.0;
  const rDens = opts.roseDensity ?? 1.0;

  // Bonds: continuous flowing blush-satin silk ribbons (`ss = 0`) & rose-gold chains (`ss = 3`)
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const mid = vAdd(vLerp(pA, pB, 0.5), vMul(ctx.viewZ, (hash1(i * 19 + seed) - 0.5) * 0.12));
    const isGold = !bd.inRing && i % 3 === 1;
    addSmoothTube(b, [pA, mid, pB], () => (isGold ? 0.16 : 0.22), 8, isGold ? 3 : 0, b.nextPiece(), 0, {
      elliptical: isGold ? [1, 1] : [1.38, 0.58],
    });
  }

  // Chemical rings: alternating plump sculpted 3D Plush Ruby Hearts (`ss = 1`) & Crimson Velvet Roses (`ss = 2`)!
  const placed: V3[] = [];
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    if (placed.some((p) => vLen(vSub(p, rf.ctr)) < 1.9)) continue;
    placed.push(rf.ctr);
    const sc = Math.max(0.75, Math.min(1.18, rf.r * 0.78)) * hScale;
    if (ri % 2 === 0) {
      addHeart3D(b, rf.ctr, ctx.viewX, ctx.viewY, ctx.viewZ, sc, 0);
    } else {
      addRose3D(b, vAdd(rf.ctr, vMul(ctx.viewZ, 0.15)), ctx.viewX, ctx.viewY, ctx.viewZ, sc * 0.92 * Math.min(1.2, rDens), 0, seed + ri * 17);
    }
  }
  if (placed.length === 0) {
    addHeart3D(b, ctx.center, ctx.viewX, ctx.viewY, ctx.viewZ, Math.max(0.95, Math.min(1.5, ctx.radius * 0.36)) * hScale, 0);
  }

  // Heteroatoms: glossy Belgian dark-chocolate truffles (`ss = 4`) & lustrous pink freshwater pearls (`ss = 5`, `across = 0.85`)
  for (let i = 0; i < ctx.atoms.length; i++) {
    const ai = ctx.atoms[i];
    const atom = mol.atoms[ai];
    const p = ctx.coords(ai);
    if (placed.some((pl) => vLen(vSub(pl, p)) < 0.72)) continue;
    if (atom.element !== 'C') {
      if (i % 3 === 0) {
        b.addSphere(p, 0.36, 8, 10, 4, b.nextPiece(), 0);
      } else {
        const vs = b.P.length / 3;
        b.addSphere(p, 0.30, 7, 10, 5, b.nextPiece(), 0);
        for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.85;
      }
    } else if (i % 4 === 0 && rDens > 0.9) {
      const vs = b.P.length / 3;
      b.addSphere(vAdd(p, vMul(ctx.viewZ, 0.22)), 0.19, 6, 8, 5, b.nextPiece(), 0);
      for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.85;
    }
  }

  // Signature Rose-Gold Cupid's Arrow sweeping diagonally across the silhouette!
  const arrowDir = vNorm(vAdd(vMul(ctx.viewX, 0.82), vMul(ctx.viewY, 0.56)));
  const span = ctx.radius * 1.08;
  const aStart = vAdd(ctx.center, vAdd(vMul(arrowDir, -span), vMul(ctx.viewZ, -0.35)));
  const aEnd = vAdd(ctx.center, vAdd(vMul(arrowDir, span), vMul(ctx.viewZ, 0.55)));
  addCupidArrow3D(b, aStart, aEnd, ctx.viewZ, Math.max(0.095, Math.min(0.15, ctx.radius * 0.020)), 0);

  return b.finish();
}

// =========================================================================
// 4. SMALL-MOLECULE EASTER (`buildEasterMesh`)
// =========================================================================
export function buildEasterMesh(mol: Molecule, opts: EasterOptions = {}): MeshData {
  const b = new MacroMeshBuilder();
  const seed = opts.seed ?? 7;
  const ctx = analyzeSmallMol(mol, !!opts.showHydrogens, opts.frameAxes);
  const eScale = opts.eggScale ?? 1.0;
  const fDens = opts.flowerDensity ?? 1.0;

  // Bonds: silky spring-meadow vine stems (`ss = 2`) & champagne-ivory silk cords (`ss = 0`) + sculpted 3D sprout leaves
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const mid = vLerp(pA, pB, 0.5);
    const stemSS = bd.inRing ? 0 : 2;
    addSmoothTube(b, [pA, mid, pB], () => (bd.inRing ? 0.22 : 0.20), 12, stemSS, b.nextPiece(), 0, {
      physFn: () => [0.14, 0.5, 0, 0],
    });
    if (i % 2 === 0) {
      const dir = vNorm(vSub(pB, pA));
      const [uAx] = basisFromDir(dir, ctx.viewZ);
      const leafDir = vNorm(vAdd(vMul(uAx, i % 4 === 0 ? 1.0 : -1.0), vMul(ctx.viewY, 0.55)));
      addSpringLeaf3D(b, mid, leafDir, ctx.viewZ, 0.62, 0.26, 0);
    }
  }

  // Chemical rings: hand-painted glossy 3D Pastel Kraslice Easter Eggs (`ss = 1`) cycling all 5 pastel glazes!
  const eggSpots: V3[] = [];
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    if (eggSpots.some((p) => vLen(vSub(p, rf.ctr)) < 1.85)) continue;
    eggSpots.push(rf.ctr);
    const tilt = (hash1(ri * 37 + seed) - 0.5) * 0.45;
    const up = vNorm(vAdd(vMul(ctx.viewY, Math.cos(tilt)), vMul(ctx.viewX, Math.sin(tilt))));
    const eggR = Math.max(0.68, Math.min(1.06, rf.r * 0.72)) * eScale;
    addEasterEgg3D(b, rf.ctr, up, eggR, ((ri * 0.20 + 0.08) % 1), 0);
  }
  if (eggSpots.length === 0) {
    addEasterEgg3D(b, ctx.center, ctx.viewY, Math.max(0.88, Math.min(1.3, ctx.radius * 0.34)) * eScale, 0.10, 0);
  }

  // Heteroatoms: blooming spring daisies (`ss = 4`) & miniature pastel eggs (`ss = 1`)
  for (let i = 0; i < ctx.atoms.length; i++) {
    const ai = ctx.atoms[i];
    if (mol.atoms[ai].element === 'C') continue;
    const p = ctx.coords(ai);
    if (eggSpots.some((e) => vLen(vSub(e, p)) < 0.75)) continue;
    if (i % 2 === 0) {
      addDaisy3D(b, vAdd(p, vMul(ctx.viewZ, 0.16)), ctx.viewX, ctx.viewY, ctx.viewZ, 0.56 * Math.min(1.25, fDens), (i % 3) * 0.28 + 0.1, 0);
    } else {
      addEasterEgg3D(b, p, ctx.viewY, 0.40 * eScale, ((i * 0.23 + 0.3) % 1), 0);
    }
  }

  // Playful pair of sculpted 3D Plush Bunny Ears + Pastel Satin Bow crowning the top!
  const apex = highestAtom(ctx);
  const earH = Math.max(1.55, Math.min(3.1, ctx.radius * 0.34)) * eScale;
  addBunnyEars3D(b, vAdd(apex, vMul(ctx.viewY, 0.18)), ctx.viewX, ctx.viewY, ctx.viewZ, earH, 0);
  addRibbonBow3D(b, vAdd(apex, vAdd(vMul(ctx.viewY, 0.28), vMul(ctx.viewZ, 0.32))), ctx.viewX, ctx.viewY, ctx.viewZ, earH * 0.34, 5, 0);

  return b.finish();
}
