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

/**
 * Architectural 3D 8-Pointed Beveled Moravian / Bethlehem Champagne-Gold Star (`ss = 3`):
 * 4 tall crisp beveled cardinal rays + 4 secondary diagonal faceted rays + raised star jewel core!
 */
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
  const depth = R * 0.34;
  const frontApex = vAdd(ctr, vMul(wAx, depth));
  const backApex = vAdd(ctr, vMul(wAx, -depth));

  // 8-pointed Moravian star profile: alternating tall cardinal spikes (1.0), short valley (0.28), diagonal spikes (0.68), short valley (0.28)!
  const ring: V3[] = [];
  const N = 16;
  for (let i = 0; i < N; i++) {
    const ang = Math.PI * 0.5 + (i / N) * Math.PI * 2;
    const rad = i % 4 === 0 ? R * 1.05 : i % 4 === 2 ? R * 0.68 : R * 0.27;
    ring.push(vAdd(ctr, vAdd(vMul(uAx, Math.cos(ang) * rad), vMul(vAx, Math.sin(ang) * rad))));
  }
  for (let i = 0; i < N; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % N];
    pushFlatTri(b, frontApex, a, c, ss, pid, entIdx, 0.5, 0.5, [0.05, 0.9, 0, 0]);
    pushFlatTri(b, backApex, c, a, ss, pid, entIdx, 0.5, 0.5, [0.14, 0.6, 0, 0]);
  }
  // Sculpted 3D forward & back jewel spike rays along +wAx / -wAx + golden mount collar at base!
  b.addSphere(ctr, R * 0.24, 10, 14, ss, b.nextPiece(), entIdx);
  const collarBase = vAdd(ctr, vMul(vAx, -R * 0.96));
  const collarTop = vAdd(ctr, vMul(vAx, -R * 0.42));
  addSmoothTube(b, [collarBase, collarTop], (f) => R * (0.14 - 0.04 * f), 10, ss, b.nextPiece(), entIdx);
}

/**
 * Heirloom Hand-Blown Jewel-Glass Christmas Bauble (`ss = 1`) — alternates smooth mirror spheres
 * and 12-fluted vintage teardrop ornaments crowned with a scalloped gold cap & hanging eyelet (`ss = 3`)!
 */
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
  const isFluted = colorSlot > 0.35 && colorSlot < 0.72;
  const prof: [number, number, number, number][] = [];
  const rings = 16;
  for (let i = 0; i <= rings; i++) {
    const theta = (i / rings) * Math.PI;
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    // Vintage onion/teardrop silhouette for fluted baubles, classic sphere for smooth baubles
    const r = isFluted
      ? Math.max(0.01, Math.pow(s, 0.88) * R * (1.0 + 0.10 * Math.sin(theta * 2.0)))
      : Math.max(0.008, s * R);
    const z = isFluted ? -c * R * 1.14 : -c * R;
    const ao = 0.06 + 0.14 * Math.abs(c);
    prof.push([r, z, ao, colorSlot]);
  }
  const segs = 24;
  const vStart = b.P.length / 3;
  b.addLathe(
    ctr, uAx, vAx, wAx, prof, segs, 1, pid, entIdx, [0.5, 0.5, 0.5, 0],
    isFluted ? (ang, pf) => 0.95 + 0.09 * Math.sin(pf * Math.PI) * Math.abs(Math.cos(ang * 6.0)) : undefined,
    (ang, pf) => [
      0.06 + 0.12 * Math.abs(pf - 0.5) * 2 + (isFluted ? 0.16 * (1 - Math.abs(Math.cos(ang * 6.0))) : 0),
      pf,
      0,
      colorSlot,
    ],
  );
  for (let i = vStart; i < b.P.length / 3; i++) {
    b.SU[4 * i + 2] = colorSlot;
  }

  // Scalloped fluted antique-brass ornament crown cap + delicate hanging eyelet (`ss = 3`)
  const topZ = isFluted ? R * 1.10 : R * 0.94;
  const capProf: [number, number, number, number][] = [
    [R * 0.32, topZ - R * 0.10, 0.18, 0],
    [R * 0.35, topZ + R * 0.04, 0.10, 0],
    [R * 0.28, topZ + R * 0.22, 0.08, 0],
    [R * 0.18, topZ + R * 0.28, 0.06, 0],
    [0.01, topZ + R * 0.30, 0.06, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, capProf, 14, 3, b.nextPiece(), entIdx, [0.5, 0.5, 0.5, 0], (ang) => 1 + 0.07 * Math.cos(ang * 8));

  // Delicate golden hanging eyelet loop on top of the cap
  const ringC = vAdd(ctr, vMul(wAx, topZ + R * 0.36));
  const eyePts: V3[] = [];
  for (let k = 0; k <= 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    eyePts.push(vAdd(ringC, vAdd(vMul(uAx, Math.cos(a) * R * 0.14), vMul(wAx, Math.sin(a) * R * 0.14))));
  }
  addSmoothTube(b, eyePts, () => R * 0.035, 5, 3, b.nextPiece(), entIdx, { cap: false });
}

/** Lush 3-Whorl Swept Norway Spruce Bough Spray (`ss = 0`, 18 overlapping soft evergreen needles with frosted tips!). */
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
  // 3 staggered forward-swept whorls of fuller spruce needles (lush natural evergreen bough, zero sparse barbed wire!)
  for (let whorl = 0; whorl < 3; whorl++) {
    const blades = 6;
    const fwdBias = whorl === 0 ? 0.80 : whorl === 1 ? 0.66 : 0.54;
    const radBias = Math.sqrt(Math.max(0.05, 1.0 - fwdBias * fwdBias));
    const wShift = vMul(wAx, (whorl - 1) * len * 0.22);
    for (let k = 0; k < blades; k++) {
      const ang = ((k + whorl * 0.37) / blades) * Math.PI * 2 + (hash1(k * 23 + whorl * 17 + seed) - 0.5) * 0.30;
      const radial = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      const bladeDir = vNorm(vAdd(vMul(wAx, fwdBias), vMul(radial, radBias)));
      const side = vNorm(vCross(bladeDir, wAx));
      const L = len * (0.76 + 0.32 * hash1(k * 41 + whorl * 11 + seed));
      const hw = L * 0.16;
      const baseP = vAdd(origin, wShift);
      const p0 = vAdd(baseP, vMul(side, -hw * 0.72));
      const p1 = vAdd(baseP, vMul(side, hw * 0.72));
      // Graceful forward-arching natural spruce needle
      const mid = vAdd(baseP, vAdd(vMul(bladeDir, L * 0.55), vMul(wAx, L * 0.08)));
      const tip = vAdd(baseP, vAdd(vMul(bladeDir, L * 0.94), vMul(wAx, L * 0.22)));
      const p2 = vAdd(mid, vMul(side, -hw * 0.88));
      const p3 = vAdd(mid, vMul(side, hw * 0.88));
      const n = vNorm(vAdd(vMul(radial, 0.72), vMul(wAx, 0.68)));
      const base = b.P.length / 3;
      b.pushV(p0, n, bladeDir, 0, 0.0, 0, pid, entIdx, 1, [0.36, 0.0, 0, 0]);
      b.pushV(p1, n, bladeDir, 0, 0.0, 1, pid, entIdx, 1, [0.36, 0.0, 0, 0]);
      b.pushV(p2, n, bladeDir, 0, 0.55, 0, pid, entIdx, 1, [0.14, 0.55, 0, 0]);
      b.pushV(p3, n, bladeDir, 0, 0.55, 1, pid, entIdx, 1, [0.14, 0.55, 0, 0]);
      b.pushV(tip, n, bladeDir, 0, 1.0, 0.5, pid, entIdx, 1, [0.03, 1.0, 0, 0]);
      b.IDX.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
      b.IDX.push(base, base + 2, base + 1, base + 1, base + 2, base + 3, base + 2, base + 4, base + 3);
    }
  }
}

/**
 * Luxury Pleated 3D Holiday Velvet Bow (wide pinched ribbon ears with soft fabric flare,
 * gathered satin center knot, and graceful flowing swallowtail ribbons; single-pass front normal
 * computation followed by clean back faces so normals never cancel out!).
 */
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
  // Gathered plush center knot pillow
  const kv0 = b.P.length / 3;
  b.addSphere(vAdd(ctr, vMul(wAx, scale * 0.07)), scale * 0.22, 10, 14, ss, pid, entIdx);
  for (let v = kv0; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.5;

  // Wide flared pleated satin-velvet bow loops (pinched narrow at knot, billowing wide at outer ear!)
  for (const sgn of [-1, 1]) {
    const NU = 18;
    const NV = 6;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    const grid: number[][] = [];
    for (let iu = 0; iu <= NU; iu++) {
      const f = iu / NU;
      const ang = f * Math.PI;
      const sinA = Math.sin(ang);
      const lx = sgn * sinA * (0.98 + 0.14 * Math.sin(ang * 2)) * scale;
      const ly = Math.sin(ang * 2.0) * 0.24 * scale + 0.06 * scale;
      const lz = sinA * 0.22 * scale * (0.35 + 0.65 * Math.cos(ang));
      const ribHalfH = scale * (0.14 + 0.26 * Math.pow(sinA, 0.75));
      const row: number[] = [];
      for (let iv = 0; iv <= NV; iv++) {
        const vf = iv / NV;
        const vOff = (vf - 0.5) * 2.0;
        const archZ = (1.0 - vOff * vOff) * scale * 0.08 * sinA;
        const pos = vAdd(
          ctr,
          vAdd(vMul(uAx, lx), vAdd(vMul(vAx, ly + vOff * ribHalfH), vMul(wAx, lz + archZ))),
        );
        row.push(b.pushV(pos, wAx, uAx, ss, f, vf, pid, entIdx, 1, [0.14 * (1 - sinA * 0.6), vf, f, vf]));
      }
      grid.push(row);
    }
    // Push ONLY front winding first so recomputeNormals yields true smooth outward fabric normals!
    for (let iu = 0; iu < NU; iu++) {
      for (let iv = 0; iv < NV; iv++) {
        const a = grid[iu][iv], b1 = grid[iu + 1][iv], c = grid[iu][iv + 1], d = grid[iu + 1][iv + 1];
        if (sgn > 0) b.IDX.push(a, b1, c, b1, d, c);
        else b.IDX.push(a, c, b1, b1, c, d);
      }
    }
    b.recomputeNormals(vStart, b.P.length / 3 - vStart, triStart);
    // Append back winding AFTER recomputeNormals (WebGL shader flips n for !gl_FrontFacing cleanly)
    for (let iu = 0; iu < NU; iu++) {
      for (let iv = 0; iv < NV; iv++) {
        const a = grid[iu][iv], b1 = grid[iu + 1][iv], c = grid[iu][iv + 1], d = grid[iu + 1][iv + 1];
        if (sgn > 0) b.IDX.push(a, c, b1, b1, c, d);
        else b.IDX.push(a, b1, c, b1, d, c);
      }
    }

    // Graceful flowing pleated ribbon tail with swallowtail V-notch!
    const tStart = b.P.length / 3;
    const tTri = b.IDX.length;
    const tGrid: number[][] = [];
    const TNU = 10, TNV = 4;
    for (let iu = 0; iu <= TNU; iu++) {
      const f = iu / TNU;
      const tx = sgn * (0.14 + 0.56 * f + 0.08 * Math.sin(f * Math.PI)) * scale;
      const ty = (-0.08 - 1.02 * f) * scale;
      const tz = (-0.02 + 0.14 * Math.sin(f * Math.PI * 1.4)) * scale;
      const tw = scale * (0.13 + 0.10 * f);
      const row: number[] = [];
      for (let iv = 0; iv <= TNV; iv++) {
        const vf = iv / TNV;
        const vOff = (vf - 0.5) * 2.0;
        const notch = f > 0.85 ? (1.0 - Math.abs(vOff)) * 0.16 * scale * ((f - 0.85) / 0.15) : 0;
        const pos = vAdd(
          ctr,
          vAdd(vMul(uAx, tx + vOff * tw * 0.85), vAdd(vMul(vAx, ty + notch - sgn * vOff * tw * 0.28), vMul(wAx, tz))),
        );
        row.push(b.pushV(pos, wAx, vAx, ss, f, vf, pid, entIdx, 1, [0.12 * (1 - f * 0.5), vf, f, vf]));
      }
      tGrid.push(row);
    }
    for (let iu = 0; iu < TNU; iu++) {
      for (let iv = 0; iv < TNV; iv++) {
        const a = tGrid[iu][iv], b1 = tGrid[iu + 1][iv], c = tGrid[iu][iv + 1], d = tGrid[iu + 1][iv + 1];
        b.IDX.push(a, c, b1, b1, c, d);
      }
    }
    b.recomputeNormals(tStart, b.P.length / 3 - tStart, tTri);
    for (let iu = 0; iu < TNU; iu++) {
      for (let iv = 0; iv < TNV; iv++) {
        const a = tGrid[iu][iv], b1 = tGrid[iu + 1][iv], c = tGrid[iu][iv + 1], d = tGrid[iu + 1][iv + 1];
        b.IDX.push(a, b1, c, b1, d, c);
      }
    }
  }
}

/**
 * Sculpted Botanical Frosted Cedar Pinecone (`ss = 6`, `across = 0.85`):
 * Tapered ovoid cedar core wrapped in 5 tight overlapping Fibonacci whorls of wide cupped woody scales
 * with frosted winter-snow tips (zero spiky bug-leg artifacts!).
 */
export function addPinecone3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upDir: V3,
  R: number,
  entIdx: number,
  seed = 7,
): void {
  const wAx = vNorm(upDir);
  const [uAx, vAx] = basisFromDir(wAx);
  // Sculpted ovoid pinecone core (wider bottom, gently tapered top)
  const coreProf: [number, number, number, number][] = [
    [0.01, -R * 1.15, 0.36, 0.05],
    [R * 0.56, -R * 0.88, 0.34, 0.12],
    [R * 0.78, -R * 0.28, 0.30, 0.18],
    [R * 0.72,  R * 0.34, 0.28, 0.22],
    [R * 0.44,  R * 0.86, 0.24, 0.28],
    [0.01,  R * 1.16, 0.20, 0.35],
  ];
  const cVs = b.P.length / 3;
  b.addLathe(ctr, uAx, vAx, wAx, coreProf, 14, 6, b.nextPiece(), entIdx);
  for (let v = cVs; v < b.P.length / 3; v++) {
    b.SU[4 * v + 2] = 0.85;
    b.PH[4 * v] = 0.44;
    b.PH[4 * v + 1] = 0.12;
  }

  // 5 tight imbricated Fibonacci tiers of wide, rounded, cupped cedar scales hugging the ovoid body!
  const tiers = [
    { z: -0.78, r: 0.54, n: 6, pitch: 0.48, w: 0.34, l: 0.46 },
    { z: -0.36, r: 0.72, n: 8, pitch: 0.62, w: 0.36, l: 0.50 },
    { z:  0.08, r: 0.72, n: 8, pitch: 0.74, w: 0.34, l: 0.48 },
    { z:  0.48, r: 0.56, n: 7, pitch: 0.88, w: 0.30, l: 0.42 },
    { z:  0.80, r: 0.32, n: 5, pitch: 1.06, w: 0.24, l: 0.34 },
  ];
  for (let ti = 0; ti < tiers.length; ti++) {
    const tr = tiers[ti];
    for (let k = 0; k < tr.n; k++) {
      const a = ((k + ti * 0.52) / tr.n) * Math.PI * 2 + seed * 0.3;
      const rDir = vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a)));
      const side = vNorm(vCross(wAx, rDir));
      // Cupped upward-hugging woody scale (stays close to cone silhouette, flares subtly at frosted tip!)
      const scaleDir = vNorm(vAdd(vMul(rDir, Math.cos(tr.pitch)), vMul(wAx, Math.sin(tr.pitch))));
      const outNrm = vNorm(vAdd(vMul(rDir, 0.82), vMul(wAx, 0.56)));
      const root = vAdd(ctr, vAdd(vMul(wAx, tr.z * R * 1.08), vMul(rDir, tr.r * R * 0.78)));
      const mid  = vAdd(root, vAdd(vMul(scaleDir, tr.l * R * 0.56), vMul(rDir, R * 0.14)));
      const lip  = vAdd(root, vAdd(vMul(scaleDir, tr.l * R), vMul(rDir, R * 0.22)));
      const hw = tr.w * R;
      const thick = R * 0.075;
      // 3D beveled chunky wood petal: front + rounded thick frosted outer rim!
      const p0 = vAdd(root, vMul(side, -hw * 0.62));
      const p1 = vAdd(root, vMul(side,  hw * 0.62));
      const p2 = vAdd(mid, vAdd(vMul(side, -hw), vMul(outNrm, thick * 0.5)));
      const p3 = vAdd(mid, vAdd(vMul(side,  hw), vMul(outNrm, thick * 0.5)));
      const p4 = vAdd(lip, vAdd(vMul(side, -hw * 0.52), vMul(outNrm, thick)));
      const p5 = vAdd(lip, vAdd(vMul(side,  hw * 0.52), vMul(outNrm, thick)));
      const pTip = vAdd(lip, vAdd(vMul(scaleDir, R * 0.08), vMul(outNrm, thick * 0.65)));
      const base = b.P.length / 3;
      const pid = b.nextPiece();
      b.pushV(p0, outNrm, scaleDir, 6, 0.0, 0.85, pid, entIdx, 1, [0.46, 0.04, 0, 0]);
      b.pushV(p1, outNrm, scaleDir, 6, 0.0, 0.85, pid, entIdx, 1, [0.46, 0.04, 0, 0]);
      b.pushV(p2, outNrm, scaleDir, 6, 0.5, 0.85, pid, entIdx, 1, [0.20, 0.52, 0, 0]);
      b.pushV(p3, outNrm, scaleDir, 6, 0.5, 0.85, pid, entIdx, 1, [0.20, 0.52, 0, 0]);
      b.pushV(p4, outNrm, scaleDir, 6, 0.9, 0.85, pid, entIdx, 1, [0.05, 0.92, 0, 0]);
      b.pushV(p5, outNrm, scaleDir, 6, 0.9, 0.85, pid, entIdx, 1, [0.05, 0.92, 0, 0]);
      b.pushV(pTip, outNrm, scaleDir, 6, 1.0, 0.85, pid, entIdx, 1, [0.02, 1.00, 0, 0]);
      b.IDX.push(
        base, base + 1, base + 2, base + 1, base + 3, base + 2,
        base + 2, base + 3, base + 4, base + 3, base + 5, base + 4,
        base + 4, base + 5, base + 6,
      );
      b.IDX.push(
        base, base + 2, base + 1, base + 1, base + 2, base + 3,
        base + 2, base + 4, base + 3, base + 3, base + 4, base + 5,
        base + 4, base + 6, base + 5,
      );
    }
  }
}

/**
 * Miniature Luxury 3D-Tilted Wrapped Christmas Gift Box:
 * Rotated playfully in 3D so 2-3 faces catch light, sculpted slightly overhanging lid with dark shadow reveal,
 * crossed champagne-gold satin bands, and a crisp miniature pleated gold bow on top!
 */
export function addGiftBox3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  size: number,
  entIdx: number,
  seed = 7,
): void {
  // Playful 3D yaw + slight tilt so gift parcels read as genuine 3D boxes instead of flat orthographic squares!
  const yaw = 0.44 + (hash1(seed * 19) - 0.5) * 0.40;
  const pitch = 0.20 + (hash1(seed * 37) - 0.5) * 0.14;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const u1 = vNorm(vAdd(vMul(uAx, cy), vMul(vAx, sy)));
  const v1 = vNorm(vAdd(vMul(uAx, -sy), vMul(vAx, cy)));
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const vRot = vNorm(vAdd(vMul(v1, cp), vMul(wAx, sp)));
  const wRot = vNorm(vAdd(vMul(v1, -sp), vMul(wAx, cp)));
  const uRot = u1;

  const hs = size * 0.48;
  // Main crimson velvet gift box body (`ss = 5`, `across = 0.5`)
  const bodyCtr = vAdd(ctr, vMul(wRot, -hs * 0.14));
  b.addBox(bodyCtr, uRot, vRot, wRot, hs * 0.94, hs * 0.94, hs * 0.74, 5, b.nextPiece(), entIdx, 0.5);
  // Distinct slightly overhanging sculpted luxury gift-box lid!
  const lidCtr = vAdd(ctr, vMul(wRot, hs * 0.72));
  b.addBox(lidCtr, uRot, vRot, wRot, hs * 1.04, hs * 1.04, hs * 0.22, 5, b.nextPiece(), entIdx, 0.5);

  // Crossed gleaming 18k champagne-gold satin ribbons wrapping body + lid (`ss = 3`)
  b.addBox(bodyCtr, uRot, vRot, wRot, hs * 0.99, hs * 0.21, hs * 0.77, 3, b.nextPiece(), entIdx, 0.5);
  b.addBox(bodyCtr, uRot, vRot, wRot, hs * 0.21, hs * 0.99, hs * 0.77, 3, b.nextPiece(), entIdx, 0.5);
  b.addBox(lidCtr, uRot, vRot, wRot, hs * 1.08, hs * 0.23, hs * 0.26, 3, b.nextPiece(), entIdx, 0.5);
  b.addBox(lidCtr, uRot, vRot, wRot, hs * 0.23, hs * 1.08, hs * 0.26, 3, b.nextPiece(), entIdx, 0.5);

  // Crisp pleated champagne-gold satin mini-bow perched neatly on top of the lid!
  const topC = vAdd(ctr, vMul(wRot, hs * 0.98));
  addRibbonBow3D(b, topC, uRot, wRot, vRot, size * 0.44, 3, entIdx);
}

/** Glossy Scalloped 3-Leaf Winter Holly Sprig (`ss = 0`) cradling 3 Ruby-Lacquer Holly Berries (`ss = 6`, `across = 0.15`)! */
export function addHollyCluster3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  scale: number,
  entIdx: number,
): void {
  // 3 glossy curved dark-holly leaves radiating behind the ruby berries
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.35;
    const dir = vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a)));
    const side = vNorm(vCross(wAx, dir));
    const L = scale * 1.15;
    const hw = scale * 0.44;
    const p0 = vAdd(ctr, vMul(wAx, -scale * 0.08));
    const pMidL = vAdd(p0, vAdd(vMul(dir, L * 0.45), vAdd(vMul(side, -hw), vMul(wAx, scale * 0.12))));
    const pMidR = vAdd(p0, vAdd(vMul(dir, L * 0.45), vAdd(vMul(side,  hw), vMul(wAx, scale * 0.12))));
    const pMidC = vAdd(p0, vAdd(vMul(dir, L * 0.50), vMul(wAx, scale * 0.02)));
    const pTip  = vAdd(p0, vAdd(vMul(dir, L), vMul(wAx, -scale * 0.08)));
    const pid = b.nextPiece();
    const base = b.P.length / 3;
    b.pushV(p0, wAx, dir, 0, 0, 0.5, pid, entIdx, 1, [0.22, 0.1, 0, 0]);
    b.pushV(pMidL, wAx, dir, 0, 0.5, 0.0, pid, entIdx, 1, [0.10, 0.72, 0, 0]);
    b.pushV(pMidC, wAx, dir, 0, 0.5, 0.5, pid, entIdx, 1, [0.18, 0.35, 0, 0]);
    b.pushV(pMidR, wAx, dir, 0, 0.5, 1.0, pid, entIdx, 1, [0.10, 0.72, 0, 0]);
    b.pushV(pTip, wAx, dir, 0, 1.0, 0.5, pid, entIdx, 1, [0.05, 0.95, 0, 0]);
    b.IDX.push(base, base + 1, base + 2, base, base + 2, base + 3, base + 1, base + 4, base + 2, base + 2, base + 4, base + 3);
    b.IDX.push(base, base + 2, base + 1, base, base + 3, base + 2, base + 1, base + 2, base + 4, base + 2, base + 3, base + 4);
  }
  // Trio of plump mirror-glossy ruby holly berries nestled in the center!
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const bp = vAdd(ctr, vAdd(vMul(uAx, Math.cos(a) * scale * 0.24), vAdd(vMul(vAx, Math.sin(a) * scale * 0.24), vMul(wAx, scale * 0.22))));
    const vs = b.P.length / 3;
    b.addSphere(bp, scale * 0.24, 8, 12, 6, b.nextPiece(), entIdx);
    for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.15;
  }
}

/** Warm Honey-Amber Glowing Fairy-Light Bulb seated in a tiny Brushed-Brass Socket (`ss = 3` + `ss = 4`)! */
export function addFairyBulb3D(
  b: MacroMeshBuilder,
  baseCtr: V3,
  outDir: V3,
  R: number,
  entIdx: number,
): void {
  const wAx = vNorm(outDir);
  const [uAx, vAx] = basisFromDir(wAx);
  const sockProf: [number, number, number, number][] = [
    [R * 0.58, -R * 0.14, 0.20, 0],
    [R * 0.62, R * 0.34, 0.12, 0],
    [R * 0.48, R * 0.44, 0.10, 0],
  ];
  b.addLathe(baseCtr, uAx, vAx, wAx, sockProf, 12, 3, b.nextPiece(), entIdx);
  const bulbProf: [number, number, number, number][] = [
    [R * 0.42, R * 0.42, 0, 1],
    [R * 0.96, R * 0.88, 0, 1],
    [R * 1.06, R * 1.38, 0, 1],
    [R * 0.68, R * 1.92, 0, 1],
    [0.01, R * 2.18, 0, 1],
  ];
  b.addLathe(baseCtr, uAx, vAx, wAx, bulbProf, 14, 4, b.nextPiece(), entIdx);
}

/**
 * Ribbed 10-lobed 3D Jack-o'-Lantern Pumpkin (`ss = 1`) with curled woody stem (`ss = 3`)
 * and fiery glowing carved triangular eyes, nose, and jagged grin (`ss = 2`) facing `faceDir`!
 */
/**
 * High-res 12-ribbed carved heirloom Jack-o'-Lantern (`ss = 1` skin, `ss = 3` woody stem,
 * spiral curling tendril & warm carved flesh bevel, `ss = 2` recessed molten candlelight face!).
 */
export function addPumpkin3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upHint: V3,
  faceDir: V3,
  R: number,
  entIdx: number,
  seed = 7,
): void {
  const wAx = vNorm(upHint);
  const fProj = vSub(faceDir, vMul(wAx, vDot(faceDir, wAx)));
  const fAx = vLen(fProj) > 1e-4 ? vNorm(fProj) : basisFromDir(wAx)[0];
  const rAx = vNorm(vCross(wAx, fAx));

  // 12-lobed heirloom oblate ribbed pumpkin lathe (`ss = 1`) with organic stem/base dimples & gentle asymmetry!
  const prof: [number, number, number, number][] = [];
  const rings = 18;
  const squash = 0.80 + 0.08 * hash1(seed * 13.7);
  for (let i = 0; i <= rings; i++) {
    const theta = (i / rings) * Math.PI;
    const s = Math.sin(theta);
    const c = Math.cos(theta);
    const r = Math.max(0.015, Math.pow(s, 0.92) * R * 1.14);
    const dimple = Math.pow(Math.abs(c), 3.6) * 0.22 * R;
    const z = (-c * squash * R) + (c > 0 ? dimple : -dimple);
    prof.push([r, z, 0.10, 0.5]);
  }
  const ribs = 12;
  const asymPhase = hash1(seed * 7.1) * Math.PI * 2;
  b.addLathe(
    ctr,
    rAx,
    fAx,
    wAx,
    prof,
    36,
    1,
    b.nextPiece(),
    entIdx,
    [0.5, 0.5, 0.5, 0],
    (ang, pf) => {
      const lobe = Math.pow(Math.abs(Math.cos(ang * ribs * 0.5)), 0.78);
      const organic = 1.0 + 0.035 * Math.sin(ang * 2.0 + asymPhase) + 0.02 * Math.cos(ang * 3.0 - asymPhase);
      return organic * (0.94 + 0.14 * Math.sin(pf * Math.PI) * lobe);
    },
    (ang, pf) => {
      const ribCrest = Math.pow(Math.abs(Math.cos(ang * ribs * 0.5)), 0.85);
      const ao = 0.06 + 0.36 * (1.0 - ribCrest) + 0.16 * Math.abs(pf - 0.5) * 2;
      return [ao, ribCrest, pf, 0];
    },
  );

  // Flared gnarled 5-fluted woody pumpkin stem (`ss = 3`) + graceful curling spiral autumn vine tendril!
  const stemLean = (hash1(seed * 19.3) - 0.5) * 0.32;
  const stemPts: V3[] = [
    vAdd(ctr, vMul(wAx, R * (squash - 0.24))),
    vAdd(ctr, vAdd(vMul(wAx, R * (squash + 0.08)), vMul(rAx, R * 0.06))),
    vAdd(ctr, vAdd(vMul(wAx, R * (squash + 0.36)), vAdd(vMul(rAx, R * (0.20 + stemLean)), vMul(fAx, -R * 0.06)))),
    vAdd(ctr, vAdd(vMul(wAx, R * (squash + 0.52)), vMul(rAx, R * (0.38 + stemLean)))),
  ];
  addSmoothTube(b, stemPts, (f) => R * (0.26 * Math.pow(1 - f * 0.62, 1.3) + (f < 0.2 ? 0.08 * (1 - f / 0.2) : 0)), 9, 3, b.nextPiece(), entIdx);

  // Delicate curly spiral vine tendril sprouting beside the stem!
  const tendrilPts: V3[] = [];
  const tDir = vNorm(vAdd(vMul(rAx, -0.78), vMul(fAx, 0.58)));
  const tSide = vNorm(vCross(wAx, tDir));
  const tBase = vAdd(ctr, vAdd(vMul(wAx, R * (squash - 0.04)), vMul(tDir, R * 0.18)));
  for (let k = 0; k <= 14; k++) {
    const f = k / 14;
    const spAng = f * Math.PI * 3.8;
    const spR = R * (0.08 + 0.14 * f) * (1.0 - 0.35 * f);
    tendrilPts.push(
      vAdd(
        tBase,
        vAdd(
          vMul(tDir, f * R * 0.78),
          vAdd(vMul(wAx, Math.sin(spAng) * spR + R * 0.18 * Math.sin(f * Math.PI)), vMul(tSide, Math.cos(spAng) * spR)),
        ),
      ),
    );
  }
  addSmoothTube(b, tendrilPts, (f) => R * 0.042 * (1.0 - 0.45 * f), 6, 3, b.nextPiece(), entIdx);

  // Recessed carved Jack-o'-Lantern face with charred-umber bevel cavity (`ss = 3`, `phys.y = 1.0`)
  // and bright molten candlelight core (`ss = 2`), sitting cleanly OUTSIDE the ribbed outer shell so ZERO clipping!
  const surfPt = (rx: number, wz: number, lift = 1.08): V3 => {
    const zFrac = Math.max(-0.92, Math.min(0.92, wz / Math.max(0.62, squash)));
    const theta = Math.acos(-zFrac);
    const sinT = Math.sin(theta);
    // Exact outer ribbed lathe envelope at this latitude (accounting for sin^0.92, organic wobble, and rib crest)
    const maxLatR = Math.pow(Math.max(0.08, sinT), 0.92) * R * 1.14 * 1.14;
    const xPos = rx * R * 0.96;
    const fy = Math.sqrt(Math.max(0.06 * R * R, maxLatR * maxLatR - xPos * xPos)) * lift;
    return vAdd(ctr, vAdd(vMul(rAx, xPos), vAdd(vMul(wAx, wz * R), vMul(fAx, fy))));
  };

  /** Push a crisp carved Jack-o'-Lantern cutout: dark charred bevel rim (`ss = 3`) + molten glowing core (`ss = 2`)! */
  const pushCarvedPoly = (pts2D: [number, number][]) => {
    if (pts2D.length < 3) return;
    let cx = 0, cy = 0;
    for (const [x, y] of pts2D) { cx += x; cy += y; }
    cx /= pts2D.length; cy /= pts2D.length;
    const rimPid = b.nextPiece();
    const glowPid = b.nextPiece();

    const coreCtr = surfPt(cx, cy, 1.092);
    const coreVs: number[] = [];
    const rimOuterVs: number[] = [];
    const rimInnerVs: number[] = [];
    const cId = b.pushV(coreCtr, fAx, rAx, 2, 0.5, 0.5, glowPid, entIdx, 1, [0.0, 1.0, 0.5, 0.5]);

    for (let i = 0; i < pts2D.length; i++) {
      const [px, py] = pts2D[i];
      const ix = cx + (px - cx) * 0.78;
      const iy = cy + (py - cy) * 0.78;
      const ox = cx + (px - cx) * 1.14;
      const oy = cy + (py - cy) * 1.14;
      const pInner = surfPt(ix, iy, 1.086);
      const pOuter = surfPt(ox, oy, 1.045);
      const rimN = vNorm(vAdd(vMul(fAx, 0.72), vAdd(vMul(rAx, cx - px), vMul(wAx, cy - py))));
      coreVs.push(b.pushV(pInner, fAx, rAx, 2, i / pts2D.length, 0.5, glowPid, entIdx, 1, [0.05, 0.8, 0.5, 0.5]));
      rimInnerVs.push(b.pushV(pInner, rimN, rAx, 3, i / pts2D.length, 0.5, rimPid, entIdx, 1, [0.18, 1.0, 0.5, 0.5]));
      rimOuterVs.push(b.pushV(pOuter, rimN, rAx, 3, i / pts2D.length, 0.5, rimPid, entIdx, 1, [0.06, 1.0, 0.5, 0.5]));
    }
    for (let i = 0; i < pts2D.length; i++) {
      const inx = (i + 1) % pts2D.length;
      b.IDX.push(cId, coreVs[i], coreVs[inx]);
      b.IDX.push(cId, coreVs[inx], coreVs[i]);
      b.IDX.push(rimOuterVs[i], rimInnerVs[i], rimInnerVs[inx]);
      b.IDX.push(rimOuterVs[i], rimInnerVs[inx], rimOuterVs[inx]);
      b.IDX.push(rimOuterVs[i], rimInnerVs[inx], rimInnerVs[i]);
      b.IDX.push(rimOuterVs[i], rimOuterVs[inx], rimInnerVs[inx]);
    }
  };

  // 3 expressive hand-carved Jack-o'-Lantern faces (bold, crisp, unmistakable from every distance!)
  const variant = Math.floor(hash1(seed * 23.7) * 3);
  if (variant === 0) {
    // Classic mischievous slanted eyes + triangular nose + wide toothy grin
    pushCarvedPoly([[-0.56, 0.12], [-0.14, 0.08], [-0.30, 0.42]]);
    pushCarvedPoly([[0.14, 0.08], [0.56, 0.12], [0.30, 0.42]]);
    pushCarvedPoly([[-0.11, -0.07], [0.11, -0.07], [0.0, 0.12]]);
    pushCarvedPoly([[-0.56, -0.10], [-0.34, -0.38], [-0.05, -0.40], [-0.05, -0.22], [-0.26, -0.20], [-0.44, -0.08]]);
    pushCarvedPoly([[0.05, -0.40], [0.34, -0.38], [0.56, -0.10], [0.44, -0.08], [0.26, -0.20], [0.05, -0.22]]);
  } else if (variant === 1) {
    // Cheeky happy crescent-arch eyes + wide spooky smile
    pushCarvedPoly([[-0.54, 0.08], [-0.34, 0.22], [-0.14, 0.10], [-0.22, 0.36], [-0.44, 0.36]]);
    pushCarvedPoly([[0.14, 0.10], [0.34, 0.22], [0.54, 0.08], [0.44, 0.36], [0.22, 0.36]]);
    pushCarvedPoly([[-0.10, -0.05], [0.10, -0.05], [0.0, 0.11]]);
    pushCarvedPoly([[-0.54, -0.12], [-0.32, -0.38], [0.0, -0.42], [0.32, -0.38], [0.54, -0.12], [0.28, -0.22], [0.0, -0.20], [-0.28, -0.22]]);
  } else {
    // Surprised storybook O-mouth + bold arched eyes
    pushCarvedPoly([[-0.54, 0.10], [-0.16, 0.06], [-0.20, 0.34], [-0.42, 0.40]]);
    pushCarvedPoly([[0.16, 0.06], [0.54, 0.10], [0.42, 0.40], [0.20, 0.34]]);
    pushCarvedPoly([[-0.10, -0.06], [0.10, -0.06], [0.0, 0.10]]);
    const oPts: [number, number][] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      oPts.push([Math.cos(a) * 0.26, -0.28 + Math.sin(a) * 0.17]);
    }
    pushCarvedPoly(oPts);
  }
}

/**
 * Laika / Pixar sculpted 3D anatomical Halloween Bat (`ss = 4` plush midnight velvet body &
 * smoothly curved billowing scalloped wings with bony tubular finger spars + `ss = 2` amber eyes!).
 */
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
  const pt = (rx: number, uy: number, fz: number): V3 =>
    vAdd(ctr, vAdd(vMul(right, rx * span), vAdd(vMul(up, uy * span), vMul(fwd, fz * span))));

  // Plump sculpted furry torso & rounded head
  b.addSphere(ctr, span * 0.095, 10, 14, 4, pid, entIdx);
  b.addSphere(pt(0, -0.055, -0.01), span * 0.070, 8, 12, 4, pid, entIdx);
  const head = pt(0, 0.095, 0.025);
  b.addSphere(head, span * 0.068, 9, 12, 4, pid, entIdx);

  // Two sculpted 3D conical bat ears + tiny glowing golden eyes (`ss = 2`)
  for (const sgn of [-1, 1]) {
    const earBase = vAdd(head, vAdd(vMul(right, sgn * span * 0.036), vMul(up, span * 0.042)));
    const earTip = vAdd(head, vAdd(vMul(right, sgn * span * 0.062), vAdd(vMul(up, span * 0.125), vMul(fwd, span * 0.015))));
    addSmoothTube(b, [earBase, vLerp(earBase, earTip, 0.5), earTip], (f) => span * 0.024 * (1 - 0.82 * f), 6, 4, b.nextPiece(), entIdx);
    const eyeP = vAdd(head, vAdd(vMul(right, sgn * span * 0.028), vAdd(vMul(up, span * 0.012), vMul(fwd, span * 0.058))));
    b.addSphere(eyeP, span * 0.015, 5, 7, 2, b.nextPiece(), entIdx);
  }

  // Sweeping anatomical 3D curved wings: tubular bony arm + 3 radiating finger spars + curved billowing leather bays!
  for (const sgn of [-1, 1]) {
    const pS = (rx: number, uy: number, fz: number): V3 => pt(sgn * rx, uy, fz);
    const shoulder = pS(0.06, 0.04, 0.01);
    const elbow    = pS(0.18, 0.14, 0.05);
    const wrist    = pS(0.32, 0.20, 0.10);
    const tipOuter = pS(0.56, 0.05, 0.15);
    const tipMid   = pS(0.42, -0.15, 0.09);
    const tipInner = pS(0.24, -0.16, 0.04);
    const hip      = pS(0.05, -0.09, -0.01);

    // Tubular anatomical leading-edge wing arm & finger bone spars
    addSmoothTube(b, [shoulder, elbow, wrist, tipOuter], (f) => span * (0.022 * (1 - 0.55 * f)), 6, 4, b.nextPiece(), entIdx);
    addSmoothTube(b, [wrist, vLerp(wrist, tipMid, 0.5), tipMid], (f) => span * (0.014 * (1 - 0.5 * f)), 5, 4, b.nextPiece(), entIdx);
    addSmoothTube(b, [wrist, vLerp(wrist, tipInner, 0.5), tipInner], (f) => span * (0.013 * (1 - 0.5 * f)), 5, 4, b.nextPiece(), entIdx);

    // 3 Smoothly curved billowing 3D wing membrane bays with arched scalloped trailing crescent edges!
    const addBay = (topA: V3, topB: V3, botA: V3, botB: V3, archUp: number, billowFwd: number) => {
      const bayPid = b.nextPiece();
      const NU = 5, NV = 4;
      const vStart = b.P.length / 3;
      const triStart = b.IDX.length;
      const grid: number[][] = [];
      for (let iu = 0; iu <= NU; iu++) {
        const u = iu / NU;
        const topP = vLerp(topA, topB, u);
        // Scalloped upward crescent cutout along bottom trailing edge of every bat wing bay!
        const scallop = Math.sin(u * Math.PI) * archUp * span;
        const botP = vAdd(vLerp(botA, botB, u), vMul(up, scallop));
        const row: number[] = [];
        for (let iv = 0; iv <= NV; iv++) {
          const v = iv / NV;
          const baseP = vLerp(topP, botP, v);
          // Smooth aerodynamic pillow billow so light rolls across curved bat wing leather!
          const billow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * billowFwd * span;
          const pos = vAdd(baseP, vMul(fwd, billow));
          row.push(b.pushV(pos, fwd, right, 4, u, v, bayPid, entIdx, 1, [0.16 * (1 - Math.sin(u * Math.PI) * 0.5), 0.5, u, v]));
        }
        grid.push(row);
      }
      for (let iu = 0; iu < NU; iu++) {
        for (let iv = 0; iv < NV; iv++) {
          const a = grid[iu][iv], b1 = grid[iu + 1][iv], c = grid[iu][iv + 1], d = grid[iu + 1][iv + 1];
          b.IDX.push(a, b1, c, b1, d, c);
          b.IDX.push(a, c, b1, b1, c, d);
        }
      }
      b.recomputeNormals(vStart, b.P.length / 3 - vStart, triStart);
    };

    addBay(shoulder, wrist, hip, tipInner, 0.055, -0.032);
    addBay(wrist, vLerp(wrist, tipOuter, 0.45), tipInner, tipMid, 0.060, -0.028);
    addBay(vLerp(wrist, tipOuter, 0.45), tipOuter, tipMid, tipOuter, 0.045, -0.022);
  }
}

/**
 * High-res Draped Midnight-Velvet Witch's Hat (`ss = 4` organic wavy brim + wrinkled crooked cone,
 * `ss = 7` burnished autumn-copper hatband + crisp 3D hammered antique-brass buckle!).
 */
export function addWitchHat3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  wAx: V3,
  scale: number,
  entIdx: number,
): void {
  // Organic ruffled wavy velvet brim (`ss = 4`)
  const brimProf: [number, number, number, number][] = [
    [0.02, -scale * 0.02, 0.22, 0],
    [scale * 0.48, -scale * 0.01, 0.16, 0],
    [scale * 0.88, scale * 0.02, 0.12, 0],
    [scale * 1.18, scale * 0.08, 0.08, 0],
    [scale * 1.24, scale * 0.13, 0.08, 0],
    [scale * 1.16, scale * 0.17, 0.10, 0],
    [scale * 0.82, scale * 0.12, 0.12, 0],
    [scale * 0.48, scale * 0.11, 0.18, 0],
  ];
  b.addLathe(
    ctr, uAx, vAx, wAx, brimProf, 28, 4, b.nextPiece(), entIdx, [0.5, 0.5, 0.5, 0],
    (ang, pf) => 1.0 + 0.09 * Math.sin(ang * 3.0 + 0.4) * Math.sin(pf * Math.PI),
  );

  // Burnished autumn-copper satin hatband (`ss = 7`) snugly wrapping the crown base
  const bandProf: [number, number, number, number][] = [
    [scale * 0.52, scale * 0.08, 0.08, 0],
    [scale * 0.54, scale * 0.18, 0.06, 0],
    [scale * 0.50, scale * 0.28, 0.08, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, bandProf, 24, 7, b.nextPiece(), entIdx);

  // Crisp 3D hammered antique-brass rectangular buckle mounted on the front (`vAx`) of the hatband!
  const bCtr = vAdd(ctr, vAdd(vMul(vAx, scale * 0.55), vMul(wAx, scale * 0.18)));
  const bw = scale * 0.17, bh = scale * 0.12, bt = scale * 0.035;
  const c00 = vAdd(bCtr, vAdd(vMul(uAx, -bw), vMul(wAx, -bh)));
  const c10 = vAdd(bCtr, vAdd(vMul(uAx,  bw), vMul(wAx, -bh)));
  const c11 = vAdd(bCtr, vAdd(vMul(uAx,  bw), vMul(wAx,  bh)));
  const c01 = vAdd(bCtr, vAdd(vMul(uAx, -bw), vMul(wAx,  bh)));
  addSmoothTube(b, [c00, c10, c11, c01, c00], () => bt, 6, 7, b.nextPiece(), entIdx, { cap: false });

  // Tall wrinkled crooked midnight-velvet steeple with graceful S-bend & sculpted fabric pinch creases!
  const coneCtrl: V3[] = [
    vAdd(ctr, vMul(wAx, scale * 0.12)),
    vAdd(ctr, vAdd(vMul(wAx, scale * 0.52), vMul(uAx, scale * 0.02))),
    vAdd(ctr, vAdd(vMul(wAx, scale * 0.96), vMul(uAx, scale * 0.14))),
    vAdd(ctr, vAdd(vMul(wAx, scale * 1.32), vMul(uAx, scale * 0.36))),
    vAdd(ctr, vAdd(vMul(wAx, scale * 1.48), vAdd(vMul(uAx, scale * 0.66), vMul(vAx, scale * 0.10)))),
  ];
  const conePts: V3[] = [];
  for (let i = 0; i < 16; i++) {
    const f = i / 15;
    const seg = Math.min(coneCtrl.length - 2, Math.floor(f * (coneCtrl.length - 1)));
    const lf = f * (coneCtrl.length - 1) - seg;
    const p0 = coneCtrl[Math.max(0, seg - 1)];
    const p1 = coneCtrl[seg];
    const p2 = coneCtrl[seg + 1];
    const p3 = coneCtrl[Math.min(coneCtrl.length - 1, seg + 2)];
    const f2 = lf * lf, f3 = f2 * lf;
    conePts.push([
      0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * lf + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3),
      0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * lf + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3),
      0.5 * (2 * p1[2] + (-p0[2] + p2[2]) * lf + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * f2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * f3),
    ]);
  }
  addSmoothTube(
    b,
    conePts,
    (f) => {
      // Sculpted soft fabric accordion creases around the crooked bend!
      const wrinkle = 1.0 + 0.08 * Math.sin(f * Math.PI * 5.0) * Math.sin(f * Math.PI);
      return Math.max(0.02, scale * 0.51 * Math.pow(1 - f * 0.96, 0.92) * wrinkle);
    },
    18,
    4,
    b.nextPiece(),
    entIdx,
    { cap: false },
  );
}

/** Melting Ivory Beeswax Pillar Candle (`ss = 5` dripping wax + `ss = 7` brass saucer + `ss = 2` glowing flame!). */
export function addCandle3D(
  b: MacroMeshBuilder,
  baseCtr: V3,
  upDir: V3,
  R: number,
  H: number,
  entIdx: number,
  seed = 7,
): void {
  const wAx = vNorm(upDir);
  const [uAx, vAx] = basisFromDir(wAx);

  // Tiny hammered antique-brass candle saucer (`ss = 7`)
  const saucerProf: [number, number, number, number][] = [
    [0.01, -R * 0.14, 0.14, 0],
    [R * 1.15, -R * 0.12, 0.10, 0],
    [R * 1.38, R * 0.08, 0.06, 0],
    [R * 1.24, R * 0.14, 0.08, 0],
    [R * 0.92, R * 0.02, 0.16, 0],
  ];
  b.addLathe(baseCtr, uAx, vAx, wAx, saucerProf, 14, 7, b.nextPiece(), entIdx);

  // Melted ivory wax pillar (`ss = 5`, `phys.y` warms smoothly toward glowing candle flame!)
  const waxProf: [number, number, number, number][] = [
    [R * 0.96, R * 0.02, 0.12, 0.05],
    [R * 0.94, H * 0.45, 0.08, 0.22],
    [R * 0.97, H * 0.88, 0.06, 0.72],
    [R * 0.90, H * 1.00, 0.04, 0.95],
    [R * 0.42, H * 0.90, 0.10, 1.00],
    [0.02, H * 0.88, 0.12, 1.00],
  ];
  const waxVs = b.P.length / 3;
  b.addLathe(
    baseCtr, uAx, vAx, wAx, waxProf, 16, 5, b.nextPiece(), entIdx, [0.5, 0.5, 0.5, 0],
    (ang, pf) => 1.0 + 0.06 * Math.sin(ang * 3.0 + seed) * pf,
  );
  for (let v = waxVs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.25;

  // 3 sculpted melting wax drip trails cascading down the candle side!
  for (let d = 0; d < 3; d++) {
    const a = (d / 3) * Math.PI * 2 + seed * 1.3;
    const rDir = vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a)));
    const dripLen = H * (0.34 + 0.34 * hash1(seed * 11 + d * 7));
    const pTop = vAdd(baseCtr, vAdd(vMul(wAx, H * 0.94), vMul(rDir, R * 0.96)));
    const pMid = vAdd(baseCtr, vAdd(vMul(wAx, H * 0.94 - dripLen * 0.55), vMul(rDir, R * 1.04)));
    const pBot = vAdd(baseCtr, vAdd(vMul(wAx, H * 0.94 - dripLen), vMul(rDir, R * 1.02)));
    const dVs = b.P.length / 3;
    addSmoothTube(b, [pTop, pMid, pBot], (f) => R * (0.14 + 0.10 * Math.pow(f, 1.8)), 6, 5, b.nextPiece(), entIdx);
    for (let v = dVs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.22;
  }

  // Sculpted glowing teardrop candle flame (`ss = 2`) rising above the wax cup!
  const flameProf: [number, number, number, number][] = [
    [0.01, H * 0.98, 0, 1],
    [R * 0.42, H * 1.16, 0, 1],
    [R * 0.36, H * 1.42, 0, 1],
    [R * 0.14, H * 1.72, 0, 1],
    [0.01, H * 1.92, 0, 1],
  ];
  b.addLathe(baseCtr, uAx, vAx, wAx, flameProf, 12, 2, b.nextPiece(), entIdx);
}

/** Corked Glowing Apothecary Potion Flask (`ss = 6` emerald/amethyst glass + `ss = 7` brass collar + `ss = 3` cork!). */
export function addPotionVial3D(
  b: MacroMeshBuilder,
  ctr: V3,
  upDir: V3,
  R: number,
  entIdx: number,
  isAmethyst: boolean,
): void {
  const wAx = vNorm(upDir);
  const [uAx, vAx] = basisFromDir(wAx);

  // Round blown-glass potion bulb (`ss = 6`)
  const vs = b.P.length / 3;
  b.addSphere(ctr, R, 10, 14, 6, b.nextPiece(), entIdx);
  for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = isAmethyst ? 0.85 : 0.15;

  // Antique brass neck collar (`ss = 7`) + short glass neck + flared glass lip (`ss = 5`)
  const neckProf: [number, number, number, number][] = [
    [R * 0.42, R * 0.84, 0.12, 0],
    [R * 0.46, R * 1.00, 0.08, 0],
    [R * 0.38, R * 1.10, 0.10, 0],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, neckProf, 12, 7, b.nextPiece(), entIdx);

  // Tapered rustic cork stopper (`ss = 3`)
  const corkProf: [number, number, number, number][] = [
    [R * 0.28, R * 1.06, 0.12, 0.1],
    [R * 0.35, R * 1.38, 0.06, 0.1],
    [0.01, R * 1.40, 0.08, 0.1],
  ];
  b.addLathe(ctr, uAx, vAx, wAx, corkProf, 10, 3, b.nextPiece(), entIdx);
}

/** Authentic Radial Spoked & Concentric Catenary Silver Spiderweb (`ss = 5`, `across = 0.90` silver silk). */
export function addSpiderWeb3D(
  b: MacroMeshBuilder,
  ctr: V3,
  uAx: V3,
  vAx: V3,
  radius: number,
  entIdx: number,
  seed = 7,
): void {
  const spokes = 8;
  const rings = 4;
  const silkR = Math.max(0.022, radius * 0.016);
  const dirs: V3[] = [];
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + (hash1(seed * 7 + k * 13) - 0.5) * 0.14;
    dirs.push(vAdd(vMul(uAx, Math.cos(a)), vMul(vAx, Math.sin(a))));
  }
  const vs0 = b.P.length / 3;
  // Radial spokes
  for (let k = 0; k < spokes; k++) {
    const pEnd = vAdd(ctr, vMul(dirs[k], radius * (0.90 + 0.16 * hash1(seed * 19 + k))));
    addSmoothTube(b, [ctr, pEnd], () => silkR, 5, 5, b.nextPiece(), entIdx, { cap: false });
  }
  // Concentric sagging catenary silk rings
  for (let r = 1; r <= rings; r++) {
    const rr = radius * (r / (rings + 0.3));
    for (let k = 0; k < spokes; k++) {
      const kn = (k + 1) % spokes;
      const pA = vAdd(ctr, vMul(dirs[k], rr));
      const pB = vAdd(ctr, vMul(dirs[kn], rr));
      const mid = vLerp(vLerp(pA, pB, 0.5), ctr, 0.14);
      addSmoothTube(b, [pA, mid, pB], () => silkR * 0.85, 4, 5, b.nextPiece(), entIdx, { cap: false });
    }
  }
  for (let v = vs0; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.92;
}

/** Cute Laika-Style Billowing Velvet-Linen Mini Ghost (`ss = 5` wavy sheet + `ss = 4` expressive dark eyes!). */
export function addMiniGhost3D(
  b: MacroMeshBuilder,
  ctr: V3,
  right: V3,
  up: V3,
  fwd: V3,
  scale: number,
  entIdx: number,
  seed = 7,
): void {
  const prof: [number, number, number, number][] = [
    [0.02, scale * 0.86, 0.04, 0.25],
    [scale * 0.34, scale * 0.78, 0.05, 0.20],
    [scale * 0.52, scale * 0.52, 0.06, 0.15],
    [scale * 0.54, scale * 0.18, 0.08, 0.12],
    [scale * 0.62, -scale * 0.26, 0.10, 0.10],
    [scale * 0.72, -scale * 0.68, 0.12, 0.08],
    [scale * 0.56, -scale * 0.72, 0.22, 0.05],
    [0.02, -scale * 0.45, 0.30, 0.05],
  ];
  const gVs = b.P.length / 3;
  b.addLathe(
    ctr, right, fwd, up, prof, 24, 5, b.nextPiece(), entIdx, [0.5, 0.5, 0.5, 0],
    (ang, pf) => 1.0 + 0.16 * Math.pow(Math.max(0, pf - 0.30) / 0.70, 1.5) * Math.sin(ang * 6.0 + seed),
  );
  for (let v = gVs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.14;

  // Cute expressive dark oval eyes (`ss = 4`)
  for (const sgn of [-1, 1]) {
    const eyeP = vAdd(ctr, vAdd(vMul(right, sgn * scale * 0.17), vAdd(vMul(up, scale * 0.44), vMul(fwd, scale * 0.49))));
    b.addSphere(eyeP, scale * 0.085, 6, 8, 4, b.nextPiece(), entIdx);
  }
}

/** Forged Antique-Brass Gothic Ring Collar (`ss = 7`) wrapping wrought-iron joints! */
export function addGothicCollar3D(
  b: MacroMeshBuilder,
  ctr: V3,
  axis: V3,
  majorR: number,
  tubeR: number,
  entIdx: number,
): void {
  const w = vNorm(axis);
  const [u, v] = basisFromDir(w);
  const pts: V3[] = [];
  for (let k = 0; k <= 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    pts.push(vAdd(ctr, vAdd(vMul(u, Math.cos(a) * majorR), vMul(v, Math.sin(a) * majorR))));
  }
  addSmoothTube(b, pts, () => tubeR, 6, 7, b.nextPiece(), entIdx, { cap: false });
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

  // Bonds: lush feathery evergreen spruce garlands + select glossy peppermint candy-cane accents!
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const mid = vLerp(pA, pB, 0.5);
    const isCandy = !bd.inRing && i % 4 === 0;
    const rad = isCandy ? 0.27 : 0.21;
    addSmoothTube(b, [pA, mid, pB], () => rad, 10, isCandy ? 2 : 0, b.nextPiece(), 0, {
      physFn: () => [0.14, 0.40, 0, 0],
    });
    if (!isCandy) {
      const dir = vNorm(vSub(pB, pA));
      addPineTuft3D(b, vLerp(pA, pB, 0.25), dir, ctx.viewZ, 0.82 * Math.min(1.22, dens), 0, seed + i * 19);
      addPineTuft3D(b, vLerp(pA, pB, 0.75), vMul(dir, -1), ctx.viewY, 0.78 * Math.min(1.22, dens), 0, seed + i * 37);
    }
  }

  // Chemical rings: alternating Heirloom Fluted Jewel Baubles, 3D Tilted Luxury Gift Boxes, Layered Pinecones & Holly Sprigs!
  const placed: V3[] = [];
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    if (placed.some((p) => vLen(vSub(p, rf.ctr)) < 1.9)) continue;
    placed.push(rf.ctr);
    const rSc = Math.min(0.84, rf.r * 0.62) * Math.min(1.18, dens);
    if (ri % 3 === 1) {
      addGiftBox3D(b, rf.ctr, ctx.viewX, ctx.viewZ, ctx.viewY, rSc * 1.48, 0, seed + ri * 29);
    } else if (ri % 3 === 2) {
      addPinecone3D(b, rf.ctr, ctx.viewY, rSc * 0.90, 0, seed + ri * 17);
    } else {
      addBauble3D(b, rf.ctr, ctx.viewY, rSc, (ri * 0.31 + 0.10) % 1, 0);
    }
    // Glossy 3-leaf winter holly sprig + ruby berry cluster on ring shoulder!
    const edge = vAdd(rf.ctr, vAdd(vMul(rf.u, rf.r * 0.88), vMul(ctx.viewZ, 0.30)));
    addHollyCluster3D(b, edge, ctx.viewX, ctx.viewY, ctx.viewZ, Math.min(0.56, rf.r * 0.38), 0);
  }

  // Heteroatoms & outer nodes: warm Edison amber fairy bulbs in brass sockets + heirloom mini jewel baubles!
  let hetCnt = 0;
  for (let idx = 0; idx < ctx.atoms.length; idx++) {
    const ai = ctx.atoms[idx];
    const atom = mol.atoms[ai];
    const p = ctx.coords(ai);
    if (placed.some((pl) => vLen(vSub(pl, p)) < 1.10)) continue;
    if (atom.element !== 'C') {
      placed.push(p);
      if (hetCnt % 2 === 0) {
        const out = vLen(vSub(p, ctx.center)) > 0.2 ? vNorm(vSub(p, ctx.center)) : ctx.viewY;
        addFairyBulb3D(b, p, vNorm(vAdd(out, vMul(ctx.viewY, 0.65))), 0.32 * Math.min(1.15, dens), 0);
      } else {
        addBauble3D(b, p, ctx.viewY, 0.48 * Math.min(1.18, dens), (hetCnt * 0.29 + 0.12) % 1, 0);
      }
      hetCnt++;
    }
  }

  // Crown the apex snugly with our 8-Pointed Beveled Moravian Champagne-Gold Star + Pleated Crimson Velvet Bow!
  const apex = highestAtom(ctx);
  const starR = Math.max(0.95, Math.min(1.75, ctx.radius * 0.20)) * Math.min(1.18, dens);
  const starPos = vAdd(apex, vMul(ctx.viewY, starR * 1.02));
  addStar3D(b, starPos, ctx.viewX, ctx.viewY, ctx.viewZ, starR, 3, 0);
  addRibbonBow3D(b, vAdd(apex, vAdd(vMul(ctx.viewY, starR * 0.14), vMul(ctx.viewZ, 0.32))), ctx.viewX, ctx.viewY, ctx.viewZ, starR * 0.68, 5, 0);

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

  // Bonds: forged gothic wrought-iron & twisted ebony briar rods (`ss = 0`) + antique brass collars (`ss = 7`)!
  for (let i = 0; i < ctx.bonds.length; i++) {
    const bd = ctx.bonds[i];
    const pA = ctx.coords(bd.a), pB = ctx.coords(bd.b);
    const dir = vNorm(vSub(pB, pA));
    const [uAx, vAx] = basisFromDir(dir, ctx.viewZ);
    const k1 = (hash1(i * 31 + seed) - 0.5) * 0.14;
    const k2 = (hash1(i * 59 + seed) - 0.5) * 0.14;
    const m1 = vAdd(vLerp(pA, pB, 0.34), vAdd(vMul(uAx, k1), vMul(vAx, k2)));
    const m2 = vAdd(vLerp(pA, pB, 0.68), vAdd(vMul(uAx, -k2), vMul(vAx, k1)));
    addSmoothTube(b, [pA, m1, m2, pB], (f) => 0.20 + 0.03 * Math.sin(f * Math.PI * 2), 10, 0, b.nextPiece(), 0, {
      physFn: () => [0.16, 0.4, 0, 0],
    });
    if (!bd.inRing && i % 3 === 0) {
      addGothicCollar3D(b, vLerp(pA, pB, 0.5), dir, 0.23, 0.055, 0);
    }
  }

  // Carved 12-ribbed Heirloom Jack-o'-Lanterns nested in prominent rings + authentic Radial Silver Spiderwebs!
  const pumpkinSpots: { pos: V3; r: number }[] = [];
  for (let ri = 0; ri < ctx.ringFrames.length; ri++) {
    const rf = ctx.ringFrames[ri];
    if (pumpkinSpots.some((ps) => vLen(vSub(ps.pos, rf.ctr)) < 2.2)) continue;
    if (ri < 4) {
      pumpkinSpots.push({ pos: rf.ctr, r: Math.max(0.76, Math.min(1.12, rf.r * 0.74)) * pScale });
    } else {
      // Secondary ring gets a delicate radial silver spiderweb!
      addSpiderWeb3D(b, rf.ctr, ctx.viewX, ctx.viewY, rf.r * 0.94, 0, seed + ri * 17);
    }
  }
  if (pumpkinSpots.length === 0) {
    pumpkinSpots.push({ pos: ctx.center, r: Math.max(0.88, Math.min(1.25, ctx.radius * 0.34)) * pScale });
  }
  for (let pi = 0; pi < pumpkinSpots.length; pi++) {
    const ps = pumpkinSpots[pi];
    addPumpkin3D(b, ps.pos, ctx.viewY, ctx.viewZ, ps.r, 0, seed + pi * 31);
  }

  // Authentic Radial Silver Spiderwebs tucked gracefully across 2 outer concave arches
  if (ctx.ringFrames.length > 0 && ctx.ringFrames.length <= 4) {
    const wRf = ctx.ringFrames[ctx.ringFrames.length - 1];
    addSpiderWeb3D(b, vAdd(wRf.ctr, vMul(ctx.viewZ, -0.35)), ctx.viewX, ctx.viewY, wRf.r * 1.12, 0, seed + 41);
  }

  // Heteroatoms: alternating Melting Ivory Beeswax Candles (`addCandle3D`) & Corked Glowing Apothecary Potion Vials (`addPotionVial3D`)!
  const placedDecor: V3[] = pumpkinSpots.map((p) => p.pos);
  let decorIdx = 0;
  for (let i = 0; i < ctx.atoms.length; i++) {
    const ai = ctx.atoms[i];
    if (mol.atoms[ai].element === 'C') continue;
    const p = ctx.coords(ai);
    if (placedDecor.some((pl) => vLen(vSub(pl, p)) < 1.25)) continue;
    placedDecor.push(p);
    if (decorIdx % 3 === 0) {
      addCandle3D(b, p, ctx.viewY, 0.24 * pScale, 0.72 * pScale, 0, seed + i * 19);
    } else if (decorIdx % 3 === 1) {
      addPotionVial3D(b, p, ctx.viewY, 0.34 * pScale, 0, (decorIdx % 2) === 1);
    } else {
      addMiniGhost3D(b, vAdd(p, vMul(ctx.viewY, 0.22)), ctx.viewX, ctx.viewY, ctx.viewZ, 0.42 * pScale, 0, seed + i * 29);
    }
    decorIdx++;
  }

  // Buckled Midnight-Velvet Witch's Hat SEATED SNUGLY on the highest atom/pumpkin (ZERO floating gap!)
  const topSpot = highestAtom(ctx);
  const hatScale = Math.max(0.85, Math.min(1.42, ctx.radius * 0.19)) * pScale;
  const hatPos = vAdd(topSpot, vMul(ctx.viewY, 0.04));
  addWitchHat3D(b, hatPos, ctx.viewX, ctx.viewZ, ctx.viewY, hatScale, 0);

  // 2-3 Sculpted Anatomical 3D Bats flying organically at varied heights, scales & banking angles (zero hat collision!)
  const nBats = Math.max(2, Math.round(2.4 * batMul));
  const batSpan = Math.max(1.35, Math.min(2.35, ctx.radius * 0.30));
  const batLayout: [number, number, number, number][] = [
    [-0.86, 0.72, 0.24, 1.08],
    [ 0.88, 0.56, -0.32, 0.86],
    [-0.18, 0.96, 0.14, 0.94],
    [ 0.34, 0.88, -0.22, 0.80],
  ];
  for (let k = 0; k < Math.min(nBats, batLayout.length); k++) {
    const [fx, fy, tilt, sc] = batLayout[k];
    let batPos = vAdd(
      ctx.center,
      vAdd(vMul(ctx.viewX, fx * ctx.radius), vAdd(vMul(ctx.viewY, fy * ctx.radius), vMul(ctx.viewZ, (k % 2 === 0 ? 0.22 : -0.15) * ctx.radius))),
    );
    if (vLen(vSub(batPos, hatPos)) < hatScale * 2.8) {
      batPos = vAdd(batPos, vAdd(vMul(ctx.viewX, fx > 0 ? -hatScale * 2.9 : hatScale * 2.9), vMul(ctx.viewY, hatScale * 1.45)));
    }
    const bRight = vNorm(vAdd(vMul(ctx.viewX, Math.cos(tilt)), vMul(ctx.viewY, Math.sin(tilt))));
    const bUp = vNorm(vAdd(vMul(ctx.viewX, -Math.sin(tilt)), vMul(ctx.viewY, Math.cos(tilt))));
    addBat3D(b, batPos, bRight, bUp, ctx.viewZ, batSpan * sc, 0);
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
