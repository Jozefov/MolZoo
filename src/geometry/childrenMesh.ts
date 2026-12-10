/**
 * 3D Hand-Drawn Children's Colored-Pencil & Marker Sculpture Engine ("Children Drawing").
 *
 * Every motif is genuinely sculpted in full 3D volume and anchored directly at the molecule's
 * real 3D coordinates (zero detached flat wallpaper plane!):
 *   - Chemical bonds become slim hand-wobbled colored-pencil trails paired with delicate
 *     graphite sketch lines, cleanly clipped outside every 3D motif so bonds connect right up
 *     to each piece without ever piercing through faces, houses, or bows from any 3D angle.
 *   - Chemical rings and well-spaced 3D hubs host full 3D storybook sculptures:
 *       * Plump 3D cherry-red marker bow with sculpted pillow loops, knot & waving ribbon tails
 *       * Real 3D peach-and-tangerine house with sloped orange roof, 3D chimney & curly smoke,
 *         sky-blue crossbar windows on front/back/gables, brown door & sculpted green grass hill
 *       * 3D spiky-haired smiling figures with plump peach heads, 3D crown of radiating pencil
 *         hair wisps, stick arms, and vertical pencil legs with L-shaped feet
 *       * 3D scalloped apple trees with flared brown trunks, multi-puff white canopies framed
 *         by view-adaptive green marker outlines, studded with real 3D crimson red apple spheres
 *       * 3D blue-jersey soccer player on a grass hill kicking a full 3D pencil-sketched soccer ball
 *       * 3D 5-petal violet & magenta-pink marker flowers, 3D puffy sky-blue clouds, 3D sunny
 *         yellow sun with radiating rays, and 3D tall brown-cone pale-green puff tree
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import type { MacroMotifs } from './macroMotifs';

export interface ChildrenOptions {
  /** Overall scale multiplier for sculpted 3D motifs (default 1.0). */
  scale?: number;
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
  /** When provided, draws directly in 1:1 Angstrom space on true biological Protein/DNA/RNA motifs! */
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

export function buildChildrenMesh(mol: Molecule, options: ChildrenOptions = {}): MeshData {
  const scaleOpt = options.scale ?? 1.0;
  const seed = options.seed ?? 0;
  const axes = options.frameAxes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const viewX: V = norm(axes[0]);
  const viewY: V = norm(axes[1]);
  const viewZ: V = norm(axes[2]);

  const POS: number[] = [];
  const NRM: number[] = [];
  const TAN: number[] = [];
  const CTR: number[] = [];
  const SURF: number[] = []; // x = localDirX/u2, y = localDirY/v2, z = across(v), w = ss
  const INFO: number[] = []; // x = chain, y = pieceId, z = atom, w = molLen
  const RUN: number[] = [];  // x = u, y = aux
  const PHYS: number[] = []; // x = localDirZ / ao, y = aux, z = edgeDist, w = variant
  const IDX: number[] = [];

  const molLen = Math.max(1, mol.atoms.length);
  let pieceCursor = 1;

  const pushV = (
    p: V,
    n: V,
    t: V,
    c: V,
    ss: number,
    u: number,
    v: number,
    aux: number,
    edgeDist: number,
    variant: number,
    pid: number,
    lx = 0,
    ly = 0,
    lz = 1,
  ): number => {
    const id = POS.length / 3;
    POS.push(p[0], p[1], p[2]);
    NRM.push(n[0], n[1], n[2]);
    TAN.push(t[0], t[1], t[2]);
    CTR.push(c[0], c[1], c[2]);
    SURF.push(lx, ly, v, ss);
    INFO.push(0, pid, pid % molLen, molLen);
    RUN.push(u, aux);
    PHYS.push(lz, aux, edgeDist, variant);
    return id;
  };

  /** Local 3D coordinates around `c` aligned with the molecule's principal basis (`viewX, viewY, viewZ`). */
  const at = (c: V, lx: number, ly: number, lz = 0): V => [
    c[0] + viewX[0] * lx + viewY[0] * ly + viewZ[0] * lz,
    c[1] + viewX[1] * lx + viewY[1] * ly + viewZ[1] * lz,
    c[2] + viewX[2] * lx + viewY[2] * ly + viewZ[2] * lz,
  ];

  const dirLocal = (dx: number, dy: number, dz: number): V =>
    norm([
      viewX[0] * dx + viewY[0] * dy + viewZ[0] * dz,
      viewX[1] * dx + viewY[1] * dy + viewZ[1] * dz,
      viewX[2] * dx + viewY[2] * dy + viewZ[2] * dz,
    ]);

  // =========================================================================
  // TRUE 3D HAND-DRAWN SCULPTURAL PRIMITIVES
  // =========================================================================

  /** Smooth 3D hand-wobbled colored-pencil / graphite stroke tube along any 3D polyline. */
  const addStroke3D = (
    pts: V[],
    rStart: number,
    rEnd: number,
    ss: number,
    aux: number,
    variant: number,
    pid: number,
    segs = 7,
    wobble = 0.0,
  ) => {
    if (pts.length < 2) return;
    const wPts: V[] = pts.map((p, idx) => {
      if (wobble <= 0 || idx === 0 || idx === pts.length - 1) return p;
      const f = idx / (pts.length - 1);
      const wx = (Math.sin(f * 13.7 + pid * 2.3) * 0.65 + Math.cos(f * 23.1 + pid * 1.1) * 0.35) * wobble;
      const wy = (Math.cos(f * 15.3 + pid * 3.7) * 0.65 + Math.sin(f * 27.4 + pid * 0.7) * 0.35) * wobble;
      const wz = Math.sin(f * 17.9 + pid * 4.1) * wobble * 0.55;
      return add(p, add(add(mul(viewX, wx), mul(viewY, wy)), mul(viewZ, wz)));
    });

    const rings: number[][] = [];
    const ringCtrs: V[] = [];
    for (let i = 0; i < wPts.length; i++) {
      const p = wPts[i];
      const u = i / (wPts.length - 1);
      const fwd = i === 0
        ? norm(sub(wPts[1], wPts[0]))
        : i === wPts.length - 1
          ? norm(sub(wPts[i], wPts[i - 1]))
          : norm(sub(wPts[i + 1], wPts[i - 1]));
      const ref: V = Math.abs(dot(fwd, viewZ)) < 0.92 ? viewZ : viewY;
      const b1 = norm(cross(ref, fwd));
      const b2 = norm(cross(fwd, b1));
      const rBase = rStart + (rEnd - rStart) * u;
      const rVar = rBase * (0.91 + 0.18 * Math.sin(u * 11.3 + pid * 1.7));
      const ring: number[] = [];
      for (let j = 0; j < segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const n = norm(add(mul(b1, Math.cos(ang)), mul(b2, Math.sin(ang))));
        const pos = add(p, mul(n, rVar));
        ring.push(pushV(pos, n, fwd, p, ss, u, j / segs, aux, 0.5, variant, pid));
      }
      rings.push(ring);
      ringCtrs.push(p);
    }

    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let j = 0; j < segs; j++) {
        const jn = (j + 1) % segs;
        IDX.push(r0[j], r1[j], r1[jn], r0[j], r1[jn], r0[jn]);
      }
    }

    const firstFwd = norm(sub(wPts[1], wPts[0]));
    const lastFwd = norm(sub(wPts[wPts.length - 1], wPts[wPts.length - 2]));
    const sc = pushV(add(ringCtrs[0], mul(firstFwd, -rStart * 0.65)), mul(firstFwd, -1), viewX, ringCtrs[0], ss, 0, 0.5, aux, 0.8, variant, pid);
    const ec = pushV(add(ringCtrs[ringCtrs.length - 1], mul(lastFwd, rEnd * 0.65)), lastFwd, viewX, ringCtrs[ringCtrs.length - 1], ss, 1, 0.5, aux, 0.8, variant, pid);
    for (let j = 0; j < segs; j++) {
      const jn = (j + 1) % segs;
      IDX.push(sc, rings[0][jn], rings[0][j]);
      IDX.push(ec, rings[rings.length - 1][j], rings[rings.length - 1][jn]);
    }
  };

  /**
   * Sculpt a true 3D hand-wobbled ellipsoid/sphere centered at local `(ox, oy, oz)` around `anchor`.
   * Stores local unit sphere coordinates `(lx, ly, lz)` in `(SURF.x, SURF.y, PHYS.x)` so the shader
   * can draw crisp 3D faces, soccer ball seams, and markers cleanly from EVERY 360-degree angle!
   */
  const addEllipsoid3D = (
    anchor: V,
    ox: number, oy: number, oz: number,
    rx: number, ry: number, rz: number,
    ss: number,
    aux: number,
    variant: number,
    pid: number,
    latSegs = 14,
    lonSegs = 22,
    wobble = 0.035,
    rotZ = 0,
  ) => {
    const cz = Math.cos(rotZ), sz = Math.sin(rotZ);
    const cWorld = at(anchor, ox, oy, oz);
    const grid: number[][] = [];
    for (let i = 0; i <= latSegs; i++) {
      const v = i / latSegs; // 0 = bottom (-Y), 1 = top (+Y)
      const phi = (v - 0.5) * Math.PI;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const row: number[] = [];
      for (let j = 0; j <= lonSegs; j++) {
        const u = j / lonSegs;
        const theta = u * Math.PI * 2;
        const lx0 = cp * Math.sin(theta);
        const ly0 = sp;
        const lz0 = cp * Math.cos(theta);
        const wob = 1 + wobble * (Math.sin(theta * 3 + pid * 1.7) * Math.cos(phi * 2) * 0.6 + Math.cos(theta * 5 - pid) * 0.4);
        const px = lx0 * rx * wob;
        const py = ly0 * ry * wob;
        const pz = lz0 * rz * wob;
        const rpx = px * cz - py * sz;
        const rpy = px * sz + py * cz;
        const pos = at(anchor, ox + rpx, oy + rpy, oz + pz);
        const nx0 = lx0 / Math.max(0.05, rx);
        const ny0 = ly0 / Math.max(0.05, ry);
        const nz0 = lz0 / Math.max(0.05, rz);
        const rnx = nx0 * cz - ny0 * sz;
        const rny = nx0 * sz + ny0 * cz;
        const n = dirLocal(rnx, rny, nz0);
        const edgeD = Math.min(1, Math.hypot(lx0, ly0));
        row.push(pushV(pos, n, viewX, cWorld, ss, 0.5 + lx0 * 0.5, 0.5 + ly0 * 0.5, aux, edgeD, variant, pid, lx0, ly0, lz0));
      }
      grid.push(row);
    }
    for (let i = 0; i < latSegs; i++) {
      for (let j = 0; j < lonSegs; j++) {
        const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
        IDX.push(a, b, c, a, c, d);
      }
    }
  };

  /** Add a single flat 3D quad face (with exact `[0..1]` UVs) for 3D house walls, roofs, windows, and jersey panels. */
  const addQuad3D = (
    p0: V, p1: V, p2: V, p3: V,
    ss: number, aux: number, variant: number, pid: number,
  ) => {
    const n = norm(cross(sub(p1, p0), sub(p3, p0)));
    const t = norm(sub(p1, p0));
    const c = mul(add(add(p0, p1), add(p2, p3)), 0.25);
    const i0 = pushV(p0, n, t, c, ss, 0, 0, aux, 1, variant, pid);
    const i1 = pushV(p1, n, t, c, ss, 1, 0, aux, 1, variant, pid);
    const i2 = pushV(p2, n, t, c, ss, 1, 1, aux, 1, variant, pid);
    const i3 = pushV(p3, n, t, c, ss, 0, 1, aux, 1, variant, pid);
    IDX.push(i0, i1, i2, i0, i2, i3);
  };

  /** Add a single flat 3D triangle face (for house gables & attic windows). */
  const addTri3D = (
    p0: V, p1: V, p2: V,
    ss: number, aux: number, variant: number, pid: number,
  ) => {
    const n = norm(cross(sub(p1, p0), sub(p2, p0)));
    const t = norm(sub(p1, p0));
    const c = mul(add(add(p0, p1), p2), 1 / 3);
    const i0 = pushV(p0, n, t, c, ss, 0, 0, aux, 1, variant, pid);
    const i1 = pushV(p1, n, t, c, ss, 1, 0, aux, 1, variant, pid);
    const i2 = pushV(p2, n, t, c, ss, 0.5, 1, aux, 1, variant, pid);
    IDX.push(i0, i1, i2);
  };

  /** Add a true 3D box centered at `(ox, oy, oz)` with size `(sx, sy, sz)` and optional pencil-sketched edges! */
  const addBox3D = (
    anchor: V,
    ox: number, oy: number, oz: number,
    sx: number, sy: number, sz: number,
    ss: number, aux: number, variant: number, pid: number,
    edgeR = 0,
    tiltZ = 0,
  ) => {
    const cz = Math.cos(tiltZ), szT = Math.sin(tiltZ);
    const pt = (x: number, y: number, z: number): V => {
      const rx = x * cz - y * szT;
      const ry = x * szT + y * cz;
      return at(anchor, ox + rx, oy + ry, oz + z);
    };
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const fbl = pt(-hx, -hy,  hz), fbr = pt( hx, -hy,  hz), ftr = pt( hx,  hy,  hz), ftl = pt(-hx,  hy,  hz);
    const bbl = pt(-hx, -hy, -hz), bbr = pt( hx, -hy, -hz), btr = pt( hx,  hy, -hz), btl = pt(-hx,  hy, -hz);
    addQuad3D(fbl, fbr, ftr, ftl, ss, aux, variant, pid); // +Z front
    addQuad3D(bbr, bbl, btl, btr, ss, aux, variant, pid); // -Z back
    addQuad3D(fbr, bbr, btr, ftr, ss, aux, variant * 0.85, pid); // +X right
    addQuad3D(bbl, fbl, ftl, btl, ss, aux, variant * 0.72, pid); // -X left
    addQuad3D(ftl, ftr, btr, btl, ss, aux, variant, pid); // +Y top
    addQuad3D(bbl, bbr, fbr, fbl, ss, aux, variant, pid); // -Y bottom
    if (edgeR > 0) {
      const edges: [V, V][] = [
        [fbl, fbr], [fbr, ftr], [ftr, ftl], [ftl, fbl],
        [bbl, bbr], [bbr, btr], [btr, btl], [btl, bbl],
        [fbl, bbl], [fbr, bbr], [ftr, btr], [ftl, btl],
      ];
      for (const [a, b] of edges) addStroke3D([a, b], edgeR, edgeR, 1, 0, variant, pieceCursor++, 5, edgeR * 0.35);
    }
  };

  /** Add a tapered 3D cylinder/frustum along Y (for tree trunks, cone tree, soccer limbs). */
  const addFrustum3D = (
    anchor: V,
    ox: number, y0: number, y1: number, oz: number,
    r0: number, r1: number,
    ss: number, aux: number, variant: number, pid: number,
    segs = 14,
  ) => {
    const cWorld = at(anchor, ox, (y0 + y1) * 0.5, oz);
    const bot: number[] = [];
    const top: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const wob = 1 + 0.04 * Math.sin(a * 3 + pid);
      const n = dirLocal(ca, 0.15, sa);
      bot.push(pushV(at(anchor, ox + ca * r0 * wob, y0, oz + sa * r0 * wob), n, viewY, cWorld, ss, u, 0, aux, 0.8, variant, pid, ca, -1, sa));
      top.push(pushV(at(anchor, ox + ca * r1 * wob, y1, oz + sa * r1 * wob), n, viewY, cWorld, ss, u, 1, aux, 0.8, variant, pid, ca,  1, sa));
    }
    for (let i = 0; i < segs; i++) {
      IDX.push(bot[i], bot[i + 1], top[i + 1], bot[i], top[i + 1], top[i]);
    }
    const bc = pushV(at(anchor, ox, y0, oz), mul(viewY, -1), viewX, cWorld, ss, 0.5, 0, aux, 0.2, variant, pid);
    const tc = pushV(at(anchor, ox, y1, oz), viewY, viewX, cWorld, ss, 0.5, 1, aux, 0.2, variant, pid);
    for (let i = 0; i < segs; i++) {
      IDX.push(bc, bot[i + 1], bot[i]);
      IDX.push(tc, top[i], top[i + 1]);
    }
  };

  // =========================================================================
  // BESPOKE TRUE 3D STORYBOOK MOTIFS (LOOK GREAT FROM EVERY 360° ANGLE!)
  // =========================================================================

  /** 1. Plump 3D Cherry-Red Marker Bow (`ss = 3`) with sculpted pillow loops, knot & 3D waving ribbon tails! */
  const addBow3D = (anchor: V, s: number) => {
    const pid = pieceCursor++;
    // Two plump 3D sculpted bow pillow loops (symmetric front & back!)
    for (const side of [-1, 1]) {
      const segLat = 16, segLon = 24;
      const grid: number[][] = [];
      const cLoop = at(anchor, side * 0.56 * s, 0.03 * s, 0);
      for (let i = 0; i <= segLat; i++) {
        const v = i / segLat;
        const phi = (v - 0.5) * Math.PI;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const row: number[] = [];
        for (let j = 0; j <= segLon; j++) {
          const u = j / segLon;
          const th = u * Math.PI * 2;
          const lx0 = cp * Math.sin(th);
          const ly0 = sp;
          const lz0 = cp * Math.cos(th);
          // Pinch toward center knot (side * lx0 < 0), puff wide on outer lobe!
          const pinch = 0.72 + 0.34 * (0.5 + 0.5 * side * lx0);
          const px = side * 0.54 * s + lx0 * 0.58 * s * (0.94 + 0.14 * side * lx0);
          const py = 0.02 * s + ly0 * 0.45 * s * pinch;
          const pz = lz0 * 0.26 * s * pinch;
          const pos = at(anchor, px, py, pz);
          const n = dirLocal(lx0 / 0.58, ly0 / 0.45, lz0 / 0.26);
          row.push(pushV(pos, n, viewX, cLoop, 3, 0.5 + lx0 * 0.5, 0.5 + ly0 * 0.5, 0, Math.hypot(lx0, ly0), side > 0 ? 0.7 : 0.3, pieceCursor, lx0, ly0, lz0));
        }
        grid.push(row);
      }
      pieceCursor++;
      for (let i = 0; i < segLat; i++) {
        for (let j = 0; j < segLon; j++) {
          const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
          IDX.push(a, b, c, a, c, d);
        }
      }
    }
    // Plump 3D central bow knot
    addEllipsoid3D(anchor, 0, 0.01 * s, 0, 0.22 * s, 0.24 * s, 0.28 * s, 3, 1, 0.5, pid, 12, 18, 0.04);

    // Two graceful 3D wavy red marker ribbon tails emerging straight from the knot!
    for (const side of [-1, 1]) {
      const tailPts: V[] = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12;
        const tx = side * (0.04 + Math.pow(f, 1.12) * 0.74 + Math.sin(f * Math.PI * 2.2) * 0.13 * f) * s;
        const ty = (-0.06 - f * 1.06) * s;
        const tz = Math.sin(f * Math.PI * 1.6) * 0.14 * s * side;
        tailPts.push(at(anchor, tx, ty, tz));
      }
      addStroke3D(tailPts, 0.088 * s, 0.052 * s, 3, 2, side > 0 ? 0.8 : 0.2, pieceCursor++, 8, 0.012 * s);
    }
  };

  /**
   * 2. Real 3D Cozy Peach & Tangerine Little House (`ss = 2`):
   *    Full 3D peach cottage with pitched tangerine gabled roof, 3D brick chimney + curling
   *    black smoke spiral, sky-blue crossbar windows on BOTH front AND back walls, triangular
   *    gable attic windows, brown front door, sitting on a lush 3D green grass mound!
   */
  const addHouse3D = (anchor: V, s: number) => {
    const lineR = 0.016 * s;
    const hw = 0.78 * s;   // half width (X)
    const hh = 0.42 * s;   // wall half height (Y)
    const hd = 0.56 * s;   // half depth (Z)
    const wallY = -0.14 * s;
    const roofPeakY = wallY + hh + 0.66 * s;
    const eaveY = wallY + hh;

    // Slight charming 3/4 architectural yaw (~22 deg) so both gable & side wall show even straight-on!
    const yaw = 0.36;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const hAt = (x: number, y: number, z: number): V =>
      at(anchor, x * cy + z * sy, y, -x * sy + z * cy);

    // 3D sculpted yellow-green grass hillock underneath (`aux = 4`)
    addEllipsoid3D(anchor, 0, wallY - hh - 0.08 * s, 0, 1.12 * s, 0.22 * s, 0.92 * s, 2, 4, 0.3, pieceCursor++, 12, 22, 0.06);

    // 3D peach cottage walls (`aux = 0`)
    const fbl = hAt(-hw, wallY - hh,  hd), fbr = hAt( hw, wallY - hh,  hd), ftr = hAt( hw, eaveY,  hd), ftl = hAt(-hw, eaveY,  hd);
    const bbl = hAt(-hw, wallY - hh, -hd), bbr = hAt( hw, wallY - hh, -hd), btr = hAt( hw, eaveY, -hd), btl = hAt(-hw, eaveY, -hd);
    const pidW = pieceCursor++;
    addQuad3D(fbl, fbr, ftr, ftl, 2, 0, 0.72, pidW); // Front side wall
    addQuad3D(bbr, bbl, btl, btr, 2, 0, 0.65, pidW); // Back side wall
    addQuad3D(bbl, fbl, ftl, btl, 2, 0, 0.22, pidW); // Left gable wall (brighter peach!)
    addQuad3D(fbr, bbr, btr, ftr, 2, 0, 0.35, pidW); // Right gable wall
    addQuad3D(bbl, bbr, fbr, fbl, 2, 0, 0.50, pidW); // Bottom

    // Left & Right peach triangular gable peaks (`aux = 0`)
    const peakL = hAt(-hw, roofPeakY, 0);
    const peakR = hAt( hw, roofPeakY, 0);
    addTri3D(btl, ftl, peakL, 2, 0, 0.20, pieceCursor++);
    addTri3D(ftr, btr, peakR, 2, 0, 0.28, pieceCursor++);

    // 3D pitched tangerine-orange roof slopes (`aux = 1`, with cozy overhanging eaves!)
    const rOvX = 0.08 * s, rOvZ = 0.11 * s, rOvY = 0.06 * s;
    const rfFL = hAt(-hw - rOvX, eaveY - rOvY,  hd + rOvZ);
    const rfFR = hAt( hw + rOvX, eaveY - rOvY,  hd + rOvZ);
    const rfBL = hAt(-hw - rOvX, eaveY - rOvY, -hd - rOvZ);
    const rfBR = hAt( hw + rOvX, eaveY - rOvY, -hd - rOvZ);
    const rPkL = hAt(-hw - rOvX, roofPeakY + 0.04 * s, 0);
    const rPkR = hAt( hw + rOvX, roofPeakY + 0.04 * s, 0);
    const pidR = pieceCursor++;
    addQuad3D(rfFL, rfFR, rPkR, rPkL, 2, 1, 0.52, pidR); // Front orange slope
    addQuad3D(rfBR, rfBL, rPkL, rPkR, 2, 1, 0.45, pidR); // Back orange slope
    // Roof underside eaves so looking from below stays solid orange
    addQuad3D(rfFR, rfFL, rPkL, rPkR, 2, 1, 0.35, pidR);
    addQuad3D(rfBL, rfBR, rPkR, rPkL, 2, 1, 0.35, pidR);

    // Hand-drawn graphite corner & roofline pencil edges around the 3D house!
    const houseEdges: [V, V][] = [
      [fbl, fbr], [fbr, ftr], [ftr, ftl], [ftl, fbl],
      [bbl, bbr], [bbr, btr], [btr, btl], [btl, bbl],
      [fbl, bbl], [fbr, bbr], [ftl, peakL], [btl, peakL],
      [ftr, peakR], [btr, peakR], [rPkL, rPkR],
      [rfFL, rfFR], [rfBL, rfBR], [rfFL, rPkL], [rfFR, rPkR], [rfBL, rPkL], [rfBR, rPkR],
    ];
    for (const [a, b] of houseEdges) addStroke3D([a, b], lineR, lineR, 1, 0, 0.5, pieceCursor++, 5, lineR * 0.3);

    // 3D brick chimney (`aux = 5`) rising out of the roof + 3D curly black smoke spiral (`ss = 1`)!
    const chX = 0.24 * s, chZ = 0.14 * s, chW = 0.24 * s;
    const chY0 = eaveY + 0.20 * s, chY1 = roofPeakY + 0.26 * s;
    const cPts = (x: number, y: number, z: number) => hAt(chX + x, y, chZ + z);
    const c0 = cPts(-chW * 0.5, chY0,  chW * 0.5), c1 = cPts( chW * 0.5, chY0,  chW * 0.5);
    const c2 = cPts( chW * 0.5, chY1,  chW * 0.5), c3 = cPts(-chW * 0.5, chY1,  chW * 0.5);
    const c4 = cPts(-chW * 0.5, chY0, -chW * 0.5), c5 = cPts( chW * 0.5, chY0, -chW * 0.5);
    const c6 = cPts( chW * 0.5, chY1, -chW * 0.5), c7 = cPts(-chW * 0.5, chY1, -chW * 0.5);
    const pidC = pieceCursor++;
    addQuad3D(c0, c1, c2, c3, 2, 5, 0.5, pidC);
    addQuad3D(c5, c4, c7, c6, 2, 5, 0.5, pidC);
    addQuad3D(c1, c5, c6, c2, 2, 5, 0.4, pidC);
    addQuad3D(c4, c0, c3, c7, 2, 5, 0.4, pidC);
    addQuad3D(c3, c2, c6, c7, 2, 5, 0.3, pidC);
    // Curly 3D charcoal smoke rising from chimney
    const smokePts: V[] = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      smokePts.push(hAt(chX + Math.sin(f * Math.PI * 2.2) * 0.11 * s, chY1 + 0.02 * s + f * 0.46 * s, chZ + Math.cos(f * Math.PI * 2.2) * 0.07 * s));
    }
    addStroke3D(smokePts, 0.042 * s, 0.022 * s, 1, 1, 0.2, pieceCursor++, 6, 0.008 * s);

    // Helper for slightly proud 3D sky-blue crossbar windows & brown door on ANY house wall!
    const addWallWindow = (wallSide: 'front' | 'back' | 'left' | 'right', u0: number, u1: number, v0: number, v1: number, isDoor = false) => {
      const out = 0.03 * s;
      const aux = isDoor ? 3 : 2;
      let q0: V, q1: V, q2: V, q3: V;
      if (wallSide === 'front') {
        q0 = hAt(u0, v0, hd + out); q1 = hAt(u1, v0, hd + out); q2 = hAt(u1, v1, hd + out); q3 = hAt(u0, v1, hd + out);
      } else if (wallSide === 'back') {
        q0 = hAt(u1, v0, -hd - out); q1 = hAt(u0, v0, -hd - out); q2 = hAt(u0, v1, -hd - out); q3 = hAt(u1, v1, -hd - out);
      } else if (wallSide === 'left') {
        q0 = hAt(-hw - out, v0, u0); q1 = hAt(-hw - out, v0, u1); q2 = hAt(-hw - out, v1, u1); q3 = hAt(-hw - out, v1, u0);
      } else {
        q0 = hAt(hw + out, v0, u1); q1 = hAt(hw + out, v0, u0); q2 = hAt(hw + out, v1, u0); q3 = hAt(hw + out, v1, u1);
      }
      addQuad3D(q0, q1, q2, q3, 2, aux, 0.5, pieceCursor++);
      const rW = lineR * 0.85;
      addStroke3D([q0, q1], rW, rW, 1, 0, 0.5, pieceCursor++, 5, 0);
      addStroke3D([q1, q2], rW, rW, 1, 0, 0.5, pieceCursor++, 5, 0);
      addStroke3D([q2, q3], rW, rW, 1, 0, 0.5, pieceCursor++, 5, 0);
      addStroke3D([q3, q0], rW, rW, 1, 0, 0.5, pieceCursor++, 5, 0);
    };

    // Windows on FRONT, BACK, LEFT GABLE, and RIGHT GABLE — looks complete from EVERY 360° camera angle!
    addWallWindow('front', -0.44 * s, 0.04 * s, wallY - 0.08 * s, wallY + 0.28 * s, false);
    addWallWindow('front',  0.22 * s, 0.60 * s, wallY - 0.08 * s, wallY + 0.28 * s, false);
    addWallWindow('back',  -0.46 * s, 0.02 * s, wallY - 0.08 * s, wallY + 0.28 * s, false);
    addWallWindow('back',   0.20 * s, 0.58 * s, wallY - 0.08 * s, wallY + 0.28 * s, false);
    // Left gable: cute brown front door + blue square window + triangular attic window!
    addWallWindow('left', -0.40 * s, -0.06 * s, wallY - hh + 0.02 * s, wallY + 0.02 * s, true);
    addWallWindow('left',  0.06 * s,  0.42 * s, wallY - 0.06 * s, wallY + 0.28 * s, false);
    addWallWindow('right', -0.26 * s, 0.26 * s, wallY - 0.06 * s, wallY + 0.28 * s, false);
    // Cute triangular blue attic windows on BOTH left & right gables!
    const atL0 = hAt(-hw - 0.03 * s, eaveY + 0.14 * s, -0.16 * s);
    const atL1 = hAt(-hw - 0.03 * s, eaveY + 0.14 * s,  0.16 * s);
    const atL2 = hAt(-hw - 0.03 * s, eaveY + 0.42 * s,  0);
    addTri3D(atL0, atL1, atL2, 2, 2, 0.5, pieceCursor++);
    const atR0 = hAt(hw + 0.03 * s, eaveY + 0.14 * s,  0.16 * s);
    const atR1 = hAt(hw + 0.03 * s, eaveY + 0.14 * s, -0.16 * s);
    const atR2 = hAt(hw + 0.03 * s, eaveY + 0.42 * s,  0);
    addTri3D(atR0, atR1, atR2, 2, 2, 0.5, pieceCursor++);
  };

  /**
   * 3. 3D Spiky-Haired Peach-Faced Smiling Kid (`ss = 4` plump 3D head + `ss = 1` 3D hair crown, stick arms & L-legs):
   *    Plump 3D peach sphere/oval head with expressive hand-drawn face on front (and cute smiling
   *    expression visible across wide angles), 22 real 3D spiky graphite hair wisps radiating
   *    around the entire upper hemisphere, 3D stick arms, and vertical pencil legs with L-shaped feet!
   */
  const addKid3D = (anchor: V, s: number, variantIdx: number) => {
    const pid = pieceCursor++;
    const lineR = 0.017 * s;
    const headY = 0.22 * s;
    const rx = (variantIdx % 2 === 0 ? 0.56 : 0.48) * s;
    const ry = (variantIdx % 2 === 0 ? 0.46 : 0.54) * s;
    const rz = 0.40 * s;

    // 3D plump peach colored-pencil head (`ss = 4`)
    addEllipsoid3D(anchor, 0, headY, 0, rx, ry, rz, 4, variantIdx % 2, hash(pid * 11), pid, 16, 26, 0.04, variantIdx % 2 === 0 ? 0.04 : -0.04);

    // 22 delicate 3D spiky graphite-pencil hair wisps across the ENTIRE upper 3D crown of the head!
    const nCrown = 14;
    for (let k = 0; k < nCrown; k++) {
      const f = k / (nCrown - 1);
      const ang = Math.PI * (0.08 + f * 0.84) + (hash(pid * 13 + k * 7) - 0.5) * 0.08;
      const spikeLen = (0.20 + 0.24 * hash(pid * 29 + k * 19)) * s;
      const zSpread = (hash(pid * 37 + k * 11) - 0.5) * 0.34;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const p0 = at(anchor, dx * rx * 0.88, headY + dy * ry * 0.88, zSpread * rz);
      const p1 = at(anchor, dx * (rx + spikeLen), headY + dy * (ry + spikeLen), zSpread * (rz + spikeLen * 0.7));
      addStroke3D([p0, p1], lineR * 0.88, lineR * 0.52, 1, 0, f, pieceCursor++, 5, 0.012 * s);
    }
    // Additional front/back crown wisps so top-down & side views also have authentic spiky 3D hair!
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.4;
      const lat = 0.78 + 0.16 * hash(k * 23 + pid);
      const rLat = Math.sqrt(Math.max(0.02, 1 - lat * lat));
      const spikeLen = (0.18 + 0.18 * hash(k * 43 + pid)) * s;
      const p0 = at(anchor, Math.cos(a) * rLat * rx * 0.88, headY + lat * ry * 0.88, Math.sin(a) * rLat * rz * 0.88);
      const p1 = at(anchor, Math.cos(a) * rLat * (rx + spikeLen), headY + lat * (ry + spikeLen), Math.sin(a) * rLat * (rz + spikeLen));
      addStroke3D([p0, p1], lineR * 0.85, lineR * 0.50, 1, 0, k / 8, pieceCursor++, 5, 0.01 * s);
    }

    // 3D stick arms sticking cheerfully out left & right
    for (const side of [-1, 1]) {
      const armY = headY - 0.04 * s;
      addStroke3D(
        [at(anchor, side * rx * 0.86, armY, 0), at(anchor, side * (rx + 0.36 * s), armY + (side > 0 ? 0.05 : -0.04) * s, 0.04 * s)],
        lineR * 0.92, lineR * 0.78, 1, 0, side > 0 ? 0.8 : 0.2, pieceCursor++, 5, 0.012 * s,
      );
    }

    // Two slender vertical 3D graphite-pencil legs descending into cute L-shaped feet!
    for (const side of [-1, 1]) {
      const lx = side * rx * 0.58;
      const lyTop = headY - ry * 0.68;
      const lyBot = -0.82 * s;
      const footDir = variantIdx % 2 === 0 ? 1 : side;
      addStroke3D(
        [
          at(anchor, lx, lyTop, 0),
          at(anchor, lx + side * 0.02 * s, (lyTop + lyBot) * 0.5, 0),
          at(anchor, lx, lyBot, 0),
          at(anchor, lx + footDir * 0.28 * s, lyBot + 0.015 * s, 0.03 * s),
        ],
        lineR * 0.96, lineR * 0.84, 1, 0, side > 0 ? 0.6 : 0.3, pieceCursor++, 6, 0.01 * s,
      );
    }
  };

  /**
   * 4. 3D Scalloped Green-Outlined Apple Tree (`ss = 5`):
   *    Real 3D flared brown tree trunk on a 3D grass tuft, topped by a fluffy 3D cluster of
   *    8 overlapping cloud puffs (rendered with view-adaptive green marker rim & crisp white
   *    paper interior!) studded all around with real 3D crimson-red apple spheres (`aux = 2`)!
   */
  const addAppleTree3D = (anchor: V, s: number) => {
    // 3D green grass base tuft
    addEllipsoid3D(anchor, 0, -0.92 * s, 0, 0.56 * s, 0.14 * s, 0.48 * s, 2, 4, 0.6, pieceCursor++, 10, 16, 0.06);
    // 3D flared warm-brown trunk (`ss = 5, aux = 0`)
    addFrustum3D(anchor, 0, -0.92 * s, 0.08 * s, 0, 0.34 * s, 0.16 * s, 5, 0, 0.5, pieceCursor++, 16);

    // 3D bubbly scalloped crown made of 8 overlapping plump puffs (`ss = 5, aux = 1`)
    const cy = 0.44 * s;
    const puffs: [number, number, number, number][] = [
      [ 0.00,  0.04,  0.00, 0.52],
      [-0.42,  0.02,  0.14, 0.38],
      [ 0.42,  0.04,  0.12, 0.38],
      [-0.24,  0.34,  0.10, 0.36],
      [ 0.26,  0.32,  0.12, 0.36],
      [-0.28, -0.22,  0.14, 0.33],
      [ 0.28, -0.20,  0.14, 0.33],
      [ 0.00,  0.08, -0.22, 0.40],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [px, py, pz, pr] = puffs[i];
      addEllipsoid3D(anchor, px * s, cy + py * s, pz * s, pr * s, pr * 0.92 * s, pr * 0.85 * s, 5, 1, i / puffs.length, pieceCursor++, 12, 18, 0.04);
    }

    // Real 3D little crimson red apples (`aux = 2`) & tiny green leaf dots (`aux = 3`) nestled on BOTH front & back of the canopy!
    const appleDirs: [number, number, number][] = [
      [-0.30,  0.22,  0.46], [ 0.24,  0.26,  0.48], [ 0.02,  0.02,  0.54],
      [-0.40, -0.06,  0.42], [ 0.40, -0.04,  0.42], [-0.14, -0.22,  0.44],
      [ 0.20, -0.18,  0.46], [-0.16,  0.34,  0.38],
      // Back hemisphere apples so 360° rotation is equally rich!
      [-0.28,  0.18, -0.44], [ 0.28,  0.20, -0.44], [ 0.00, -0.04, -0.50],
      [-0.32, -0.16, -0.40], [ 0.30, -0.14, -0.40],
    ];
    for (let i = 0; i < appleDirs.length; i++) {
      const [ax, ay, az] = appleDirs[i];
      addEllipsoid3D(anchor, ax * s, cy + ay * s, az * s, 0.068 * s, 0.065 * s, 0.065 * s, 5, 2, i / appleDirs.length, pieceCursor++, 8, 12, 0.05);
    }
    const greenDots: [number, number, number][] = [
      [-0.14,  0.16,  0.52], [ 0.16,  0.10,  0.52], [-0.26, -0.12,  0.46],
      [ 0.08, -0.26,  0.42], [ 0.34,  0.16,  0.44],
      [-0.12,  0.12, -0.48], [ 0.16, -0.10, -0.48],
    ];
    for (let i = 0; i < greenDots.length; i++) {
      const [gx, gy, gz] = greenDots[i];
      addEllipsoid3D(anchor, gx * s, cy + gy * s, gz * s, 0.042 * s, 0.042 * s, 0.042 * s, 5, 3, i / greenDots.length, pieceCursor++, 7, 10, 0.05);
    }
  };

  /**
   * 5. 3D Blue-Jersey Soccer Player (`ss = 6`) + Full 3D Graphite-Sketched Soccer Ball (`ss = 7`):
   *    Energetic 3D standing/kicking figure on a 3D grass hillock with royal-blue colored-pencil
   *    jersey & shorts, tiny red/white chest crest, peach 3D head/arms/legs, pencil sneakers,
   *    and a genuine 3D spherical graphite-pencil soccer ball with 3D pentagon seams!
   */
  const addSoccerPlayer3D = (anchor: V, s: number) => {
    const lineR = 0.015 * s;
    // 3D green grass strip under shoes & soccer ball (`ss = 2, aux = 4`)
    addEllipsoid3D(anchor, -0.28 * s, -0.96 * s, 0, 1.02 * s, 0.14 * s, 0.56 * s, 2, 4, 0.5, pieceCursor++, 10, 20, 0.06);

    // 3D royal-blue jersey torso (`ss = 6, aux = 0`, energetic kick lean!)
    addBox3D(anchor, 0.02 * s, 0.09 * s, 0, 0.50 * s, 0.58 * s, 0.28 * s, 6, 0, 0.4, pieceCursor++, lineR, -0.16);
    // 3D blue jersey sleeves
    addBox3D(anchor, -0.24 * s, 0.25 * s, 0, 0.22 * s, 0.20 * s, 0.22 * s, 6, 0, 0.2, pieceCursor++, lineR * 0.8, 0.55);
    addBox3D(anchor,  0.32 * s, 0.20 * s, 0, 0.22 * s, 0.20 * s, 0.22 * s, 6, 0, 0.8, pieceCursor++, lineR * 0.8, -0.35);
    // 3D blue shorts legs
    addBox3D(anchor, -0.18 * s, -0.32 * s, 0, 0.24 * s, 0.34 * s, 0.24 * s, 6, 0, 0.3, pieceCursor++, lineR * 0.8, -0.24);
    addBox3D(anchor,  0.09 * s, -0.33 * s, 0, 0.22 * s, 0.34 * s, 0.24 * s, 6, 0, 0.7, pieceCursor++, lineR * 0.8,  0.08);

    // 3D peach outstretched arms & kicking legs (`ss = 6, aux = 1`)
    addStroke3D([at(anchor, -0.28 * s, 0.24 * s, 0), at(anchor, -0.66 * s, -0.12 * s, 0.06 * s)], 0.072 * s, 0.056 * s, 6, 1, 0.2, pieceCursor++, 8, 0.008 * s);
    addStroke3D([at(anchor,  0.34 * s, 0.18 * s, 0), at(anchor,  0.42 * s, -0.20 * s, 0.04 * s)], 0.072 * s, 0.056 * s, 6, 1, 0.8, pieceCursor++, 8, 0.008 * s);
    addStroke3D([at(anchor, -0.24 * s, -0.44 * s, 0), at(anchor, -0.44 * s, -0.90 * s, 0.04 * s)], 0.078 * s, 0.062 * s, 6, 1, 0.3, pieceCursor++, 8, 0.008 * s);
    addStroke3D([at(anchor,  0.10 * s, -0.44 * s, 0), at(anchor,  0.15 * s, -0.90 * s, -0.02 * s)], 0.078 * s, 0.062 * s, 6, 1, 0.7, pieceCursor++, 8, 0.008 * s);

    // 3D friendly peach oval head (`ss = 6, aux = 2`)
    addEllipsoid3D(anchor, 0.12 * s, 0.64 * s, 0, 0.24 * s, 0.29 * s, 0.24 * s, 6, 2, 0.5, pieceCursor++, 14, 22, 0.03, -0.08);

    // 3D pencil sneakers (`ss = 6, aux = 3`)
    addEllipsoid3D(anchor, -0.46 * s, -0.92 * s, 0.06 * s, 0.12 * s, 0.06 * s, 0.14 * s, 6, 3, 0.2, pieceCursor++, 8, 12, 0.04);
    addEllipsoid3D(anchor,  0.17 * s, -0.92 * s, 0.02 * s, 0.12 * s, 0.06 * s, 0.14 * s, 6, 3, 0.8, pieceCursor++, 8, 12, 0.04);

    // Full 3D white graphite-pencil soccer ball (`ss = 7`) right beside the kicking foot!
    addEllipsoid3D(anchor, -0.88 * s, -0.74 * s, 0.06 * s, 0.28 * s, 0.28 * s, 0.28 * s, 7, 0, 0.5, pieceCursor++, 16, 24, 0.03);
  };

  /** 6. Standalone 3D Graphite-Pencil Soccer Ball (`ss = 7`). */
  const addSoccerBall3D = (anchor: V, s: number) => {
    addEllipsoid3D(anchor, 0, 0, 0, 0.42 * s, 0.42 * s, 0.42 * s, 7, 0, 0.5, pieceCursor++, 16, 24, 0.03);
  };

  /**
   * 7. 3D 5-Petal Violet-Purple (`colorIdx = 0`) or Magenta-Pink (`colorIdx = 1`) Marker Flower (`ss = 8`):
   *    5 real 3D plump marker-rimmed petals around a 3D sunny-yellow dome center, optionally on a green stem with 3D leaves!
   */
  const addFlower3D = (anchor: V, s: number, colorIdx: number, withStem: boolean) => {
    const pid = pieceCursor++;
    if (withStem) {
      addStroke3D([at(anchor, 0, 0, 0), at(anchor, 0.03 * s, -0.64 * s, 0)], 0.046 * s, 0.042 * s, 8, 2, 0.3, pieceCursor++, 6, 0.015 * s);
      addEllipsoid3D(anchor, -0.18 * s, -0.54 * s, 0.02 * s, 0.19 * s, 0.11 * s, 0.08 * s, 8, 2, 0.6, pieceCursor++, 9, 14, 0.05, 0.42);
      addEllipsoid3D(anchor,  0.19 * s, -0.52 * s, -0.02 * s, 0.19 * s, 0.11 * s, 0.08 * s, 8, 2, 0.8, pieceCursor++, 9, 14, 0.05, -0.40);
    }
    const rot = hash(pid * 23) * Math.PI * 2;
    for (let k = 0; k < 5; k++) {
      const a = rot + (k / 5) * Math.PI * 2;
      const px = Math.cos(a) * 0.25 * s;
      const py = Math.sin(a) * 0.25 * s;
      addEllipsoid3D(anchor, px, py, 0, 0.19 * s, 0.17 * s, 0.12 * s, 8, colorIdx % 2, k / 5, pieceCursor++, 10, 16, 0.04, a);
    }
    // Plump 3D sunny-yellow / white flower center dot (`aux = 3`)
    addEllipsoid3D(anchor, 0, 0, 0, 0.13 * s, 0.13 * s, 0.15 * s, 8, 3, colorIdx % 2, pid, 10, 14, 0.03);
  };

  /**
   * 8. 3D Puffy Scalloped Sky-Blue Cloud (`ss = 9`):
   *    Multi-puff 3D cumulus cluster whose view-angle Fresnel rim creates the authentic
   *    hand-drawn sky-blue outline & crisp white drawing-paper interior from EVERY 360° angle!
   */
  const addCloud3D = (anchor: V, s: number) => {
    const puffs: [number, number, number, number, number][] = [
      [-0.52, -0.04,  0.00, 0.30, 0.24],
      [-0.22,  0.10,  0.06, 0.34, 0.28],
      [ 0.12,  0.14,  0.04, 0.36, 0.30],
      [ 0.46,  0.02, -0.02, 0.30, 0.24],
      [ 0.00, -0.10, -0.06, 0.42, 0.24],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [px, py, pz, rx, ry] = puffs[i];
      addEllipsoid3D(anchor, px * s, py * s, pz * s, rx * s, ry * s, ry * 0.85 * s, 9, 0, i / puffs.length, pieceCursor++, 11, 16, 0.04);
    }
  };

  /**
   * 9. 3D Lemon-Yellow Sun with Radiating Alternating Pencil Rays (`ss = 10`, `aux = 0, 1`).
   */
  const addSun3D = (anchor: V, s: number) => {
    const rSun = 0.46 * s;
    addEllipsoid3D(anchor, 0, 0, 0, rSun, rSun * 0.96, rSun * 0.82, 10, 0, 0.5, pieceCursor++, 14, 20, 0.04);
    const nRays = 12;
    for (let k = 0; k < nRays; k++) {
      const a = (k / nRays) * Math.PI * 2 + 0.15;
      const rayLen = (k % 2 === 0 ? 0.46 : 0.26) * s;
      const p0 = at(anchor, Math.cos(a) * rSun * 0.88, Math.sin(a) * rSun * 0.88, 0);
      const p1 = at(anchor, Math.cos(a) * (rSun + rayLen), Math.sin(a) * (rSun + rayLen), Math.sin(k * 1.7) * 0.08 * s);
      addStroke3D([p0, p1], 0.040 * s, 0.022 * s, 10, 1, k / nRays, pieceCursor++, 6, 0.012 * s);
    }
  };

  /**
   * 10. 3D Tall Brown Cone & Pale-Yellow-Green Fluffy Puff Tree (`ss = 10`, `aux = 2, 3`).
   */
  const addConeTree3D = (anchor: V, s: number) => {
    addFrustum3D(anchor, 0, -0.82 * s, 0.18 * s, 0, 0.18 * s, 0.30 * s, 10, 2, 0.5, pieceCursor++, 16);
    const cy = 0.42 * s;
    const puffs: [number, number, number, number][] = [
      [ 0.00,  0.04,  0.00, 0.34],
      [-0.22, -0.04,  0.10, 0.24],
      [ 0.22, -0.02,  0.10, 0.24],
      [ 0.00,  0.20,  0.06, 0.24],
      [ 0.00,  0.00, -0.14, 0.26],
    ];
    for (let i = 0; i < puffs.length; i++) {
      const [px, py, pz, pr] = puffs[i];
      addEllipsoid3D(anchor, px * s, cy + py * s, pz * s, pr * s, pr * 0.88 * s, pr * 0.88 * s, 10, 3, i / puffs.length, pieceCursor++, 11, 16, 0.05);
    }
  };

  // =========================================================================
  // MACROMOLECULAR NATIVE PATH (1:1 Angstrom Proteins, DNA, RNA & Complexes!)
  // =========================================================================
  if (options.macroMotifs) {
    const motifs = options.macroMotifs;
    const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
    const lodSc = Math.max(0.75, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
    const motifScale = Math.max(2.35, Math.min(5.8, motifs.radius * (motifs.radius > 22 ? 0.184 : 0.168))) * scaleOpt;
    const minHeroSep2D = motifScale * 2.25;
    const screenDist2D = (a: V, b: V): number => {
      const d = sub(a, b);
      return Math.hypot(dot(d, viewX), dot(d, viewY));
    };

    const fairCurve = (pts: V[], passes: number): V[] => {
      if (pts.length < 3 || passes <= 0) return pts;
      let cur = pts;
      for (let p = 0; p < passes; p++) {
        const next: V[] = [cur[0]];
        for (let i = 1; i < cur.length - 1; i++) {
          const a = cur[i - 1], m = cur[i], c = cur[i + 1];
          next.push([
            0.25 * a[0] + 0.5 * m[0] + 0.25 * c[0],
            0.25 * a[1] + 0.5 * m[1] + 0.25 * c[1],
            0.25 * a[2] + 0.5 * m[2] + 0.25 * c[2],
          ]);
        }
        next.push(cur[cur.length - 1]);
        cur = next;
      }
      return cur;
    };

    const upsampleCR = (pts: V[], subPerSeg: number): V[] => {
      const n = pts.length;
      if (n < 2 || subPerSeg <= 1) return pts;
      const out: V[] = [];
      for (let i = 0; i < n - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(n - 1, i + 2)];
        for (let s = 0; s < subPerSeg; s++) {
          const f = s / subPerSeg;
          const f2 = f * f, f3 = f2 * f;
          const c = (a: number, b: number, d: number, e: number) =>
            0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
          out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])]);
        }
      }
      out.push(pts[n - 1]);
      return out;
    };

    // 1) Draw TRUE biological hand-drawn colored-pencil skeleton (DNA/RNA double helix + Protein helices/sheets/loops!)
    const railR = Math.max(0.68, Math.min(1.12, motifScale * 0.24)) * lodSc;
    const railSnaps: { raw: V; smooth: V }[] = [];
    const anchorPool: { pos: V; x: number; y: number; z: number; isMid?: boolean }[] = [];
    const addAnchor = (p: V, isMid = false) => {
      const rel = sub(p, motifs.center);
      anchorPool.push({ pos: p, x: dot(rel, viewX), y: dot(rel, viewY), z: dot(rel, viewZ), isMid });
    };

    // DNA & RNA rails: silky faired hand-drawn colored-pencil double-helix strokes + sketchy graphite contour!
    for (let ri = 0; ri < motifs.rails.length; ri++) {
      const rl = motifs.rails[ri];
      if (rl.spine.length < 2) continue;
      const rawPts = rl.spine.map((s) => s.pos as V);
      const faired = fairCurve(rawPts, 2);
      for (let i = 0; i < rawPts.length; i++) {
        railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
        if (i % 2 === 0) addAnchor(faired[i]);
      }
      const smoothPts = upsampleCR(faired, motifs.lod < 0.55 ? 1 : 2);
      if (motifs.rails.length === 1 && smoothPts.length >= 16) {
        // Single-strand folds (G-quadruplex, tRNA, ribozyme): playful multi-crayon segments!
        const nChunks = Math.min(6, Math.max(3, Math.round(smoothPts.length / 18)));
        const chunkLen = Math.ceil((smoothPts.length - 1) / nChunks);
        const paletteCycle = [0, 2, 1, 3, 4];
        for (let ci = 0; ci < nChunks; ci++) {
          const s0 = ci * chunkLen;
          const s1 = Math.min(smoothPts.length - 1, (ci + 1) * chunkLen);
          if (s1 <= s0) continue;
          const seg = smoothPts.slice(s0, s1 + 1);
          addStroke3D(seg, railR, railR, 0, paletteCycle[ci % paletteCycle.length], hash(ri * 37 + ci * 13 + seed), pieceCursor++, 10, railR * 0.18);
        }
      } else {
        const colSlot = ri % 3 === 0 ? 0 : ri % 3 === 1 ? 2 : 1; // cherry-red, sky-blue, tree-green!
        addStroke3D(smoothPts, railR, railR, 0, colSlot, hash(ri * 37 + seed), pieceCursor++, 10, railR * 0.18);
      }
      const offPts = smoothPts.map((p) => add(p, add(mul(viewX, railR * 0.55), mul(viewY, -railR * 0.42))));
      addStroke3D(offPts, railR * 0.20, railR * 0.20, 1, 0, hash(ri * 53 + seed), pieceCursor++, 6, railR * 0.14);
    }

    const snapRail = (p: V): V => {
      let bestD2 = 16.0, best = p;
      for (const rs of railSnaps) {
        const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
      }
      return best;
    };

    // DNA & RNA base-pair rungs: playful alternating crayon rungs connecting rails cleanly!
    const rungR = railR * 0.46;
    const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
    const flowerMidSpots: V[] = [];
    for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
      const bp = motifs.basePairs[bi];
      const pA = snapRail(bp.pA as V);
      const colSlot = [1, 3, 4, 2][bi % 4];
      if (bp.isPaired) {
        const pB = snapRail(bp.pB as V);
        const pts: V[] = [pA, add(mul(pA, 0.5), mul(bp.mid as V, 0.5)), bp.mid as V, add(mul(bp.mid as V, 0.5), mul(pB, 0.5)), pB];
        addStroke3D(pts, rungR, rungR, 0, colSlot, hash(bi * 29 + seed), pieceCursor++, 7, rungR * 0.24);
        flowerMidSpots.push(bp.mid as V);
        addAnchor(bp.mid as V, true);
      } else {
        const pts: V[] = [pA, add(mul(pA, 0.5), mul(bp.pB as V, 0.5)), bp.pB as V];
        addStroke3D(pts, rungR * 0.85, rungR * 0.85, 0, colSlot, hash(bi * 29 + seed), pieceCursor++, 6, rungR * 0.22);
        flowerMidSpots.push(bp.pB as V);
        addAnchor(bp.pB as V, true);
      }
    }

    // Protein alpha-helices: lush coiled colored-pencil spirals + sketchy graphite outline!
    for (const hx of motifs.helices) {
      if (hx.spine.length < 2) continue;
      const faired = fairCurve(hx.spine.map((s) => s.pos as V), 1);
      const smoothPts = upsampleCR(faired, motifs.lod < 0.55 ? 1 : 2);
      const colSlot = hx.index % 3 === 0 ? 0 : hx.index % 3 === 1 ? 3 : 1;
      const hR = railR * 1.04;
      addStroke3D(smoothPts, hR, hR, 0, colSlot, hash(hx.index * 41 + seed), pieceCursor++, 9, hR * 0.16);
      const offPts = smoothPts.map((p) => add(p, add(mul(viewX, hR * 0.55), mul(viewY, -hR * 0.42))));
      addStroke3D(offPts, hR * 0.20, hR * 0.20, 1, 0, hash(hx.index * 61 + seed), pieceCursor++, 5, hR * 0.12);
      for (const t of hx.turns) {
        addAnchor(t.caPos as V);
        flowerMidSpots.push(t.caPos as V);
      }
    }

    // Protein beta-strands: crisp hand-colored dual-stroke crayon ribbons + graphite edge!
    for (const st of motifs.strands) {
      if (st.spine.length < 2) continue;
      const pts = fairCurve(st.spine.map((s) => s.pos as V), 1);
      const colSlot = st.index % 2 === 0 ? 2 : 4; // sky-blue & violet marker ribbons!
      const sR = railR * 0.64;
      const leftPts = pts.map((p, i) => add(p, mul(st.spine[Math.min(i, st.spine.length - 1)].binormal as V, sR * 0.68)));
      const rightPts = pts.map((p, i) => add(p, mul(st.spine[Math.min(i, st.spine.length - 1)].binormal as V, -sR * 0.68)));
      addStroke3D(leftPts, sR, sR * 0.85, 0, colSlot, hash(st.index * 23 + seed), pieceCursor++, 7, sR * 0.15);
      addStroke3D(rightPts, sR, sR * 0.85, 0, colSlot, hash(st.index * 29 + seed), pieceCursor++, 7, sR * 0.15);
      addStroke3D(pts, sR * 0.24, sR * 0.24, 1, 0, hash(st.index * 47 + seed), pieceCursor++, 5, sR * 0.14);
      addAnchor(st.center as V);
      addAnchor(pts[0]);
      addAnchor(pts[pts.length - 1]);
      flowerMidSpots.push(st.center as V);
    }

    // Protein loops: playful slim hand-wobbled colored-pencil trails connecting the fold continuously!
    for (const lp of motifs.loops) {
      if (lp.spine.length < 2) continue;
      const pts = fairCurve(lp.spine.map((s) => s.pos as V), 1);
      const colSlot = [1, 2, 0, 3, 4][lp.index % 5];
      const lR = railR * 0.56;
      addStroke3D(pts, lR, lR, 0, colSlot, hash(lp.index * 19 + seed), pieceCursor++, 7, lR * 0.20);
      if (pts.length >= 2) {
        const mp = pts[Math.floor(pts.length * 0.5)];
        addAnchor(mp);
        flowerMidSpots.push(mp);
      }
    }

    // 2) Select well-spaced 3D hero storybook slots anchored DIRECTLY on real biological backbone points!
    const picked: typeof anchorPool = [];
    const byOut = [...anchorPool].sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y));
    // First reserve a central point for the red marker bow
    const centerCand = [...anchorPool].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    if (centerCand) picked.push(centerCand);
    for (const c of byOut) {
      if (picked.length >= 6) break;
      if (picked.every((s) => screenDist2D(s.pos, c.pos) >= minHeroSep2D)) {
        picked.push(c);
      }
    }

    const remaining = [...picked];
    const takeBest = (scoreFn: (p: (typeof anchorPool)[number]) => number) => {
      if (remaining.length === 0) return null;
      let bestIdx = 0, bestScore = -Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const sc = scoreFn(remaining[i]);
        if (sc > bestScore) { bestScore = sc; bestIdx = i; }
      }
      return remaining.splice(bestIdx, 1)[0];
    };

    const clipZones: { pos: V; r: number; r2D: number }[] = [];
    const isFree = (p: V, r: number): boolean =>
      clipZones.every((z) => screenDist2D(z.pos, p) >= z.r2D + r * 0.85);

    const placeHero = (
      cand: (typeof anchorPool)[number] | null,
      rMult: number,
      drawFn: (pos: V) => void,
    ) => {
      if (!cand) return;
      // Nudge slightly forward toward viewer so storybook characters sit cleanly ON the front of the helix/fold!
      const pos = add(cand.pos, mul(viewZ, motifScale * 0.34));
      clipZones.push({ pos, r: motifScale * rMult, r2D: motifScale * rMult * 0.94 });
      drawFn(pos);
    };

    const bowBoost = motifs.radius > 22 ? motifScale * 0.65 : motifScale * 0.38;
    placeHero(takeBest((p) => -Math.hypot(p.x, p.y)), 1.05, (p) => addBow3D(add(p, mul(viewZ, bowBoost)), motifScale * 1.12));
    placeHero(takeBest((p) => -p.x * 1.1 + p.y * 1.0), 1.15, (p) => addHouse3D(p, motifScale * 1.02));
    placeHero(takeBest((p) => p.x * 1.15 + p.y * 0.95), 1.05, (p) => addKid3D(p, motifScale * 1.00, 0));
    placeHero(takeBest((p) => -p.x * 0.95 - p.y * 1.05), 1.12, (p) => addSoccerPlayer3D(p, motifScale * 1.04));
    placeHero(takeBest((p) => p.x * 0.45 - p.y * 1.0), 1.08, (p) => addAppleTree3D(p, motifScale * 1.00));
    placeHero(takeBest((p) => p.x * 0.95 - p.y * 0.35), 1.00, (p) => addKid3D(p, motifScale * 0.90, 1));

    // Cone-puff tree on a free lower-right real backbone anchor
    const lowerRight = [...anchorPool].sort((a, b) => (b.x * 0.9 - b.y) - (a.x * 0.9 - a.y));
    for (const c of lowerRight) {
      const p = add(c.pos, mul(viewZ, motifScale * 0.25));
      if (isFree(p, motifScale * 0.65)) {
        clipZones.push({ pos: p, r: motifScale * 0.62, r2D: motifScale * 0.60 });
        addConeTree3D(p, motifScale * 0.84);
        break;
      }
    }

    // Sunny yellow 3D Sun perched on an upper-left backbone peak
    const upperLeft = [...anchorPool].sort((a, b) => (-b.x * 0.85 + b.y * 1.15) - (-a.x * 0.85 + a.y * 1.15));
    for (const c of upperLeft) {
      const p = add(c.pos, add(mul(viewY, motifScale * 0.36), mul(viewZ, motifScale * 0.22)));
      if (isFree(p, motifScale * 0.56)) {
        clipZones.push({ pos: p, r: motifScale * 0.54, r2D: motifScale * 0.52 });
        addSun3D(p, motifScale * 0.82);
        break;
      }
    }

    // 2 Puffy sky-blue clouds resting right atop the highest real structural crests!
    const topPts = [...anchorPool].sort((a, b) => b.y - a.y);
    let clouds = 0;
    for (const c of topPts) {
      if (clouds >= 2) break;
      const p = add(c.pos, mul(viewY, motifScale * 0.52));
      if (isFree(p, motifScale * 0.58)) {
        clipZones.push({ pos: p, r: motifScale * 0.56, r2D: motifScale * 0.56 });
        addCloud3D(p, motifScale * (clouds === 0 ? 0.80 : 0.72));
        clouds++;
      }
    }

    // 5-Petal Violet & Pink Marker Flowers blooming right along DNA base pairs & protein loops!
    const fSpots = flowerMidSpots.length >= 6 ? flowerMidSpots : anchorPool.map((a) => a.pos);
    let fCount = 0;
    for (let i = 0; i < fSpots.length && fCount < 11; i++) {
      const p = add(fSpots[i], mul(viewZ, motifScale * 0.22));
      const fScale = motifScale * (0.62 + 0.18 * hash(i * 19 + seed));
      if (!isFree(p, fScale * 0.44)) continue;
      clipZones.push({ pos: p, r: fScale * 0.38, r2D: fScale * 0.42 });
      addFlower3D(p, fScale, fCount % 2, fCount % 3 === 1);
      fCount++;
    }

    // Stamp baseEnt on all vertices so multi-subunit tinting never shifts storybook colors!
    const vertexCount = POS.length / 3;
    for (let i = 0; i < vertexCount; i++) INFO[4 * i] = baseEnt;
    return {
      positions: new Float32Array(POS),
      normals: new Float32Array(NRM),
      tangents: new Float32Array(TAN),
      centers: new Float32Array(CTR),
      surf: new Float32Array(SURF),
      info: new Float32Array(INFO),
      elem: new Float32Array(vertexCount * 4),
      run: new Float32Array(RUN),
      phys: new Float32Array(PHYS),
      indices: new Uint32Array(IDX),
      vertexCount,
    };
  }

  // =========================================================================
  // ANALYZE MOLECULE & ANCHOR ALL 3D MOTIFS DIRECTLY ON REAL 3D ATOM/RING POSITIONS!
  // =========================================================================
  const heavyAtoms = mol.atoms.filter((a) => a.isHeavy);
  const atoms = heavyAtoms.length > 0 ? heavyAtoms : mol.atoms;
  if (atoms.length === 0) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      tangents: new Float32Array(0),
      centers: new Float32Array(0),
      surf: new Float32Array(0),
      info: new Float32Array(0),
      elem: new Float32Array(0),
      run: new Float32Array(0),
      phys: new Float32Array(0),
      indices: new Uint32Array(0),
      vertexCount: 0,
    };
  }

  const posOf = (idx: number): V => [mol.coords[3 * idx], mol.coords[3 * idx + 1], mol.coords[3 * idx + 2]];

  const atomDeg = new Int32Array(mol.atoms.length);
  for (const b of mol.bonds) {
    if (mol.atoms[b.a].isHeavy && mol.atoms[b.b].isHeavy) {
      atomDeg[b.a]++;
      atomDeg[b.b]++;
    }
  }

  let molCtr: V = [0, 0, 0];
  for (const a of atoms) molCtr = add(molCtr, posOf(a.index));
  molCtr = mul(molCtr, 1 / atoms.length);

  let radius = 0;
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const a of atoms) {
    const p = posOf(a.index);
    const rel = sub(p, molCtr);
    radius = Math.max(radius, len(rel));
    const px = dot(rel, viewX), py = dot(rel, viewY);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  radius = Math.max(2.5, radius);

  const motifScale = Math.max(0.86, Math.min(1.48, radius * 0.168)) * scaleOpt;
  const minHeroSep2D = motifScale * 2.15;

  const screenDist2D = (a: V, b: V): number => {
    const d = sub(a, b);
    return Math.hypot(dot(d, viewX), dot(d, viewY));
  };

  // 1) Select well-spaced 3D hero slots directly on the molecule's real 3D rings + spread-out 3D hubs!
  //    Enforce 2D view-plane separation as well as 3D separation so no two sculptures overlap or hide faces.
  interface HeroSlot {
    pos: V;
    x: number;
    y: number;
    clipR: number;
    ringAtomSet?: Set<number>;
    kind: 'bow' | 'house' | 'kid' | 'appletree' | 'soccer' | 'kid2';
  }
  const ringCands = mol.rings.map((r) => {
    const pos: V = [r.center[0], r.center[1], r.center[2]];
    const rel = sub(pos, molCtr);
    return {
      pos,
      x: dot(rel, viewX),
      y: dot(rel, viewY),
      distCtr: Math.hypot(dot(rel, viewX), dot(rel, viewY)),
      ringR: r.radius,
      ringAtoms: new Set<number>(r.atoms),
    };
  });
  ringCands.sort((a, b) => a.distCtr - b.distCtr);

  const picked: { pos: V; x: number; y: number; ringR: number; ringAtoms?: Set<number> }[] = [];
  for (const rc of ringCands) {
    if (picked.length >= 6) break;
    if (picked.every((s) => screenDist2D(s.pos, rc.pos) >= minHeroSep2D)) {
      picked.push({ pos: rc.pos, x: rc.x, y: rc.y, ringR: rc.ringR, ringAtoms: rc.ringAtoms });
    }
  }

  const atomCands = atoms
    .map((a) => {
      const pos = posOf(a.index);
      const rel = sub(pos, molCtr);
      return { pos, x: dot(rel, viewX), y: dot(rel, viewY), deg: atomDeg[a.index], distOut: Math.hypot(dot(rel, viewX), dot(rel, viewY)) };
    })
    .sort((a, b) => b.distOut - a.distOut || b.deg - a.deg);

  const targetHeroes = Math.min(6, Math.max(3, Math.round(radius * 0.65)));
  for (const ac of atomCands) {
    if (picked.length >= targetHeroes) break;
    if (picked.every((s) => screenDist2D(s.pos, ac.pos) >= minHeroSep2D * 0.96)) {
      picked.push({ pos: ac.pos, x: ac.x, y: ac.y, ringR: 0.9 });
    }
  }

  const remaining = [...picked];
  const takeBest = (scoreFn: (p: { pos: V; x: number; y: number; ringR: number; ringAtoms?: Set<number> }) => number) => {
    if (remaining.length === 0) return null;
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const sc = scoreFn(remaining[i]);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return remaining.splice(bestIdx, 1)[0];
  };

  const heroSlots: HeroSlot[] = [];
  const makeSlot = (
    raw: { pos: V; x: number; y: number; ringR: number; ringAtoms?: Set<number> } | null,
    rMult: number,
    kind: HeroSlot['kind'],
  ) => {
    if (!raw) return;
    heroSlots.push({
      pos: raw.pos,
      x: raw.x,
      y: raw.y,
      clipR: Math.max(motifScale * rMult, raw.ringR + 0.35),
      ringAtomSet: raw.ringAtoms,
      kind,
    });
  };

  makeSlot(takeBest((p) => -Math.hypot(p.x, p.y)), 1.05, 'bow');
  makeSlot(takeBest((p) => -p.x * 1.1 + p.y * 1.0), 1.15, 'house');
  makeSlot(takeBest((p) => p.x * 1.15 + p.y * 0.95), 1.05, 'kid');
  makeSlot(takeBest((p) => -p.x * 0.95 - p.y * 1.05), 1.12, 'soccer');
  makeSlot(takeBest((p) => p.x * 0.35 - p.y * 1.0), 1.08, 'appletree');
  makeSlot(takeBest((p) => p.x * 1.0 - p.y * 0.45), 1.00, 'kid2');

  // Count how many rings share each atom so we only hide ring-internal bonds on outer/unfused rings
  // (like Taxol's 3 phenyl rings), keeping compact fused-ring bridges cleanly connected!
  const atomRingCount = new Int32Array(mol.atoms.length);
  for (const r of mol.rings) for (const ai of r.atoms) atomRingCount[ai]++;

  // Only hide internal bonds of rings that are mostly non-fused (<= 2 shared bridgehead atoms)
  const heroRingSets: Set<number>[] = heroSlots
    .filter((h) => h.ringAtomSet && [...h.ringAtomSet].filter((ai) => atomRingCount[ai] > 1).length <= 2)
    .map((h) => h.ringAtomSet!);

  // Track 3D + 2D exclusion zones: `r` is the tight physical sculpture radius for flush bond contact,
  // `r2D` is the visual clearance radius so flowers/clouds never hide faces or the bow!
  const clipZones: { pos: V; r: number; r2D: number; bondClipR: number }[] = heroSlots.map((h) => ({
    pos: h.pos,
    r: h.clipR,
    r2D: h.clipR * 0.94,
    bondClipR: h.kind === 'bow' ? motifScale * 0.82 : motifScale * 0.64,
  }));

  const isFree = (p: V, r: number): boolean =>
    clipZones.every((z) => len(sub(z.pos, p)) >= z.r + r * 0.7 && screenDist2D(z.pos, p) >= z.r2D + r * 0.85);

  // =========================================================================
  // 2) SCULPT HERO 3D MOTIFS RIGHT AT THEIR REAL 3D MOLECULAR POSITIONS!
  // =========================================================================
  for (const slot of heroSlots) {
    if (slot.kind === 'bow') addBow3D(slot.pos, motifScale * 1.12);
    else if (slot.kind === 'house') addHouse3D(slot.pos, motifScale * 1.06);
    else if (slot.kind === 'kid') addKid3D(slot.pos, motifScale * 1.04, 0);
    else if (slot.kind === 'soccer') addSoccerPlayer3D(slot.pos, motifScale * 1.10);
    else if (slot.kind === 'appletree') addAppleTree3D(slot.pos, motifScale * 1.04);
    else addKid3D(slot.pos, motifScale * 0.94, 1);
  }

  // 3) Anchor secondary 3D motifs (Cone-Puff Tree, 5-Petal Flowers, Clouds, Sun) directly onto real 3D peripheral atoms!
  const lowerRightAtoms = [...atoms]
    .map((a) => {
      const pos = posOf(a.index);
      const rel = sub(pos, molCtr);
      return { pos, score: dot(rel, viewX) * 0.9 - dot(rel, viewY) * 1.0 };
    })
    .sort((a, b) => b.score - a.score);

  for (const cand of lowerRightAtoms) {
    if (isFree(cand.pos, motifScale * 0.65)) {
      clipZones.push({ pos: cand.pos, r: motifScale * 0.64, r2D: motifScale * 0.62, bondClipR: motifScale * 0.34 });
      addConeTree3D(cand.pos, motifScale * 0.86);
      break;
    }
  }

  if (!heroSlots.some((s) => s.kind === 'soccer')) {
    for (const cand of lowerRightAtoms) {
      if (isFree(cand.pos, motifScale * 0.50)) {
        clipZones.push({ pos: cand.pos, r: motifScale * 0.48, r2D: motifScale * 0.46, bondClipR: motifScale * 0.32 });
        addSoccerBall3D(cand.pos, motifScale * 0.80);
        break;
      }
    }
  }

  // Anchor Sunny Yellow 3D Sun on an upper-left exposed heavy atom!
  const upperLeftAtoms = [...atoms]
    .map((a) => {
      const pos = posOf(a.index);
      const rel = sub(pos, molCtr);
      return { pos, score: -dot(rel, viewX) * 0.85 + dot(rel, viewY) * 1.15 };
    })
    .sort((a, b) => b.score - a.score);
  for (const cand of upperLeftAtoms) {
    if (isFree(cand.pos, motifScale * 0.58)) {
      clipZones.push({ pos: cand.pos, r: motifScale * 0.56, r2D: motifScale * 0.54, bondClipR: motifScale * 0.36 });
      addSun3D(cand.pos, motifScale * 0.84);
      break;
    }
  }

  // Anchor 2 Puffy 3D Sky-Blue Clouds right onto the topmost 3D heavy atoms!
  const topAtoms = [...atoms]
    .map((a) => {
      const pos = posOf(a.index);
      const rel = sub(pos, molCtr);
      return { pos, y: dot(rel, viewY) };
    })
    .sort((a, b) => b.y - a.y);
  let cloudCount = 0;
  for (const cand of topAtoms) {
    if (cloudCount >= 2) break;
    const cPos = add(cand.pos, mul(viewY, motifScale * 0.42));
    if (isFree(cPos, motifScale * 0.58)) {
      clipZones.push({ pos: cPos, r: motifScale * 0.56, r2D: motifScale * 0.56, bondClipR: motifScale * 0.28 });
      addCloud3D(cPos, motifScale * (cloudCount === 0 ? 0.80 : 0.72));
      cloudCount++;
    }
  }

  // 5-Petal 3D Violet & Magenta-Pink Marker Flowers blooming directly on exposed & terminal 3D atoms!
  const flowerCands = [...atoms].sort((a, b) => atomDeg[a.index] - atomDeg[b.index] || hash(a.index * 53 + seed) - 0.5);
  let flowerCount = 0;
  for (const a of flowerCands) {
    if (flowerCount >= 11) break;
    const p = posOf(a.index);
    const fScale = motifScale * (0.68 + 0.22 * hash(a.index * 19 + seed));
    if (!isFree(p, fScale * 0.46)) continue;
    clipZones.push({ pos: p, r: fScale * 0.36, r2D: fScale * 0.42, bondClipR: fScale * 0.24 });
    addFlower3D(p, fScale, flowerCount % 2, flowerCount % 3 === 1);
    flowerCount++;
  }

  // =========================================================================
  // 4) HAND-DRAWN COLORED-PENCIL MOLECULAR BONDS (CLIPPED FLUSH AT EACH 3D MOTIF SURFACE!)
  // =========================================================================
  /** Subtract tight physical motif spheres from segment (pa -> pb) so bonds connect flush without floating gaps! */
  const clipOutsideMotifs = (pa: V, pb: V): [number, number][] => {
    const d = sub(pb, pa);
    const L2 = dot(d, d);
    if (L2 < 1e-6) return [];
    let intervals: [number, number][] = [[0, 1]];
    for (const z of clipZones) {
      const rClip = z.bondClipR;
      const oc = sub(pa, z.pos);
      const bCoef = dot(oc, d);
      const cCoef = dot(oc, oc) - rClip * rClip;
      const disc = bCoef * bCoef - L2 * cCoef;
      if (disc <= 0) continue;
      const sDisc = Math.sqrt(disc);
      const t0 = (-bCoef - sDisc) / L2;
      const t1 = (-bCoef + sDisc) / L2;
      if (t1 <= 0 || t0 >= 1) continue;
      const next: [number, number][] = [];
      for (const [a, b] of intervals) {
        if (t1 <= a || t0 >= b) next.push([a, b]);
        else {
          if (t0 > a) next.push([a, t0]);
          if (t1 < b) next.push([t1, b]);
        }
      }
      intervals = next;
      if (intervals.length === 0) break;
    }
    return intervals.filter(([a, b]) => (b - a) * Math.sqrt(L2) > 0.14);
  };

  const drawnAtoms = new Set<number>();
  const bondR = Math.max(0.095, Math.min(0.140, motifScale * 0.098));
  for (let bi = 0; bi < mol.bonds.length; bi++) {
    const b = mol.bonds[bi];
    if (!mol.atoms[b.a].isHeavy || !mol.atoms[b.b].isHeavy) continue;
    // Skip bonds completely internal to a ring already transformed into a 3D hero sculpture (no cage of sticks!)
    if (heroRingSets.some((rs) => rs.has(b.a) && rs.has(b.b))) continue;
    const pa = posOf(b.a);
    const pb = posOf(b.b);
    const vis = clipOutsideMotifs(pa, pb);
    if (vis.length === 0) continue;

    const elA = mol.atoms[b.a].element;
    const elB = mol.atoms[b.b].element;
    let colorSlot = 0; // cherry red marker
    if (elA === 'O' || elB === 'O') colorSlot = 0;
    else if (elA === 'N' || elB === 'N') colorSlot = 2; // sky blue
    else if (b.order >= 2 || b.isAromatic) colorSlot = 3; // tangerine orange
    else colorSlot = (bi % 3 === 0) ? 1 : (bi % 5 === 0) ? 4 : 0; // grass green / violet / red

    for (const [t0, t1] of vis) {
      if (t0 < 0.05) drawnAtoms.add(b.a);
      if (t1 > 0.95) drawnAtoms.add(b.b);
      const p0 = add(mul(pa, 1 - t0), mul(pb, t0));
      const p1 = add(mul(pa, 1 - t1), mul(pb, t1));
      const steps = 4;
      const pts: V[] = [];
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        pts.push(add(mul(p0, 1 - f), mul(p1, f)));
      }
      const pid = pieceCursor++;
      addStroke3D(pts, bondR, bondR, 0, colorSlot, hash(bi * 31 + seed), pid, 8, bondR * 0.34);
      if (bi % 2 === 0) {
        const offPts = pts.map((p) => add(p, add(mul(viewX, bondR * 0.65), mul(viewY, -bondR * 0.45))));
        addStroke3D(offPts, bondR * 0.22, bondR * 0.22, 1, 0, hash(bi * 47 + seed), pieceCursor++, 5, bondR * 0.22);
      }
    }
  }

  // Soft 3D crayon bead joints only at visible drawn bond endpoints outside hero motifs (zero stray dots!)
  for (let ai = 0; ai < atoms.length; ai++) {
    const a = atoms[ai];
    if (!drawnAtoms.has(a.index)) continue;
    const p = posOf(a.index);
    if (!clipZones.every((z) => len(sub(z.pos, p)) >= z.bondClipR)) continue;
    const colSlot = a.element === 'O' ? 0 : a.element === 'N' ? 2 : (ai % 3 === 0 ? 1 : 0);
    addEllipsoid3D(p, 0, 0, 0, bondR * 1.15, bondR * 1.15, bondR * 1.15, 0, colSlot, hash(ai * 29), pieceCursor++, 8, 12, 0.06);
  }

  const vertexCount = POS.length / 3;
  return {
    positions: new Float32Array(POS),
    normals: new Float32Array(NRM),
    tangents: new Float32Array(TAN),
    centers: new Float32Array(CTR),
    surf: new Float32Array(SURF),
    info: new Float32Array(INFO),
    elem: new Float32Array(vertexCount * 4),
    run: new Float32Array(RUN),
    phys: new Float32Array(PHYS),
    indices: new Uint32Array(IDX),
    vertexCount,
  };
}
