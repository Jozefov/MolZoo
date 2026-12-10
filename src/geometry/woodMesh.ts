/**
 * Museum-Grade Hand-Carved Hardwood & Japanese Joinery Sculpture ("Carved Wood").
 *
 * Replaces dated lumpy bark tubes with architectural Scandinavian / Japanese studio
 * woodcarving craftsmanship:
 *   - Crisp hand-chiseled slöjd gouge facets & beveled timber edges with sunlit bevel catchlights
 *   - True scale-normalized 3D solid-timber volumetric coordinates (`aFace.xyz`) so authentic
 *     cathedral growth rings, open oak pores, and medullary rays slice cleanly through every
 *     carved facet at identical crisp resolution across Small Molecules, Proteins, DNA, and RNA
 *   - Two-tone fine cabinetmaker joinery (`aFace.w`: Honey Oak / Hinoki, Warm Cherry, Oiled Walnut)
 *     with turned wooden mortise collars and cleanly sawn annual-ring end-grain caps
 *   - Steam-bent bentwood hardwood rails & helical coils, beveled beta-planks, and interlocking
 *     carved hardwood dovetail base-pair slats
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import {
  basisFromDir,
  type MacroMotifs,
  type V3,
  vAdd,
  vCross,
  vDot,
  vLen,
  vLerp,
  vMul,
  vNorm,
  vSub,
} from './macroMotifs';

export interface WoodOptions {
  /** Base limb / dowel radius in Å (default 0.36). */
  limbRadius?: number;
  /** Legacy option kept for config compatibility (unused in carved hardwood mode). */
  twigs?: number;
  /** Legacy option kept for config compatibility. */
  shavings?: number;
  /** Legacy option kept for config compatibility. */
  fungi?: number;
  /** Chisel facet sharpness 0..1 (default 0.72). */
  facetSharpness?: number;
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [V3, V3, V3];
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function fairCurvePts(pts: V3[], passes = 2): V3[] {
  if (pts.length < 3) return pts.slice();
  let cur = pts.slice();
  for (let p = 0; p < passes; p++) {
    const next: V3[] = [cur[0]];
    for (let i = 1; i < cur.length - 1; i++) {
      next.push([
        0.25 * cur[i - 1][0] + 0.5 * cur[i][0] + 0.25 * cur[i + 1][0],
        0.25 * cur[i - 1][1] + 0.5 * cur[i][1] + 0.25 * cur[i + 1][1],
        0.25 * cur[i - 1][2] + 0.5 * cur[i][2] + 0.25 * cur[i + 1][2],
      ]);
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

function catmullRom(p0: V3, p1: V3, p2: V3, p3: V3, f: number): V3 {
  const f2 = f * f;
  const f3 = f2 * f;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * f + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * f + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3),
    0.5 * (2 * p1[2] + (-p0[2] + p2[2]) * f + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * f2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * f3),
  ];
}

function subdivideCurve(pts: V3[], subPerSeg: number): V3[] {
  if (pts.length < 2) return pts.slice();
  const out: V3[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subPerSeg; s++) {
      out.push(catmullRom(p0, p1, p2, p3, s / subPerSeg));
    }
  }
  out.push(pts[n - 1]);
  return out;
}

function baseSpeciesSlot(letter: string): number {
  const c = letter.toUpperCase();
  if (c === 'A') return 0.0;   // Luminous Honey Oak
  if (c === 'T' || c === 'U') return 0.5;  // Warm Cherry
  if (c === 'G') return 1.0;   // Rich American Walnut
  return 0.22;                 // Golden Maple / Hinoki
}

function compSpeciesSlot(letter: string): number {
  const c = letter.toUpperCase();
  if (c === 'A') return 0.5;
  if (c === 'T' || c === 'U') return 0.0;
  if (c === 'G') return 0.22;
  return 1.0;
}

/** Mutable MeshData builder with true 3D solid-timber coordinates (`aFace`) and bevel-sharp carved normals. */
class WoodBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  tan: number[] = [];
  ctr: number[] = [];
  surf: number[] = [];
  info: number[] = [];
  elem: number[] = [];
  run: number[] = [];
  phys: number[] = [];
  face: number[] = [];
  idx: number[] = [];
  private pieceCounter = 1;

  // Solid-timber block frame for scale-normalized volumetric wood grain
  origin: V3;
  axisX: V3;
  axisY: V3;
  axisZ: V3;
  invScale: number;

  constructor(origin: V3, axes: [V3, V3, V3], scaleRadius: number) {
    this.origin = origin;
    // Slight diagonal grain angle (~16 deg) so cathedral arches slice naturally across both horizontal & vertical limbs!
    const a = 0.28;
    const ca = Math.cos(a), sa = Math.sin(a);
    this.axisX = vNorm(vAdd(vMul(axes[0], ca), vMul(axes[1], sa)));
    this.axisY = vNorm(vAdd(vMul(axes[0], -sa), vMul(axes[1], ca)));
    this.axisZ = vNorm(axes[2]);
    this.invScale = 1.0 / Math.max(4.5, scaleRadius * 0.44);
  }

  nextPiece(): number {
    return this.pieceCounter++;
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get indexCount(): number {
    return this.idx.length;
  }

  /** Project 3D position into normalized solid-timber coordinates `(gx, gy, gz)` + species slot `w`. */
  timberCoord(p: V3, species: number, pieceOffset = 0): [number, number, number, number] {
    const dx = p[0] - this.origin[0];
    const dy = p[1] - this.origin[1];
    const dz = p[2] - this.origin[2];
    const gx = (dx * this.axisY[0] + dy * this.axisY[1] + dz * this.axisY[2]) * this.invScale + pieceOffset * 0.73;
    const gy = (dx * this.axisZ[0] + dy * this.axisZ[1] + dz * this.axisZ[2]) * this.invScale - pieceOffset * 0.41;
    const gz = (dx * this.axisX[0] + dy * this.axisX[1] + dz * this.axisX[2]) * this.invScale + pieceOffset * 0.29;
    return [gx, gy, gz, species];
  }

  /** Add a vertex using explicit local/volumetric timber coordinates `(gx, gy, gz)` + species slot. */
  addVertTimber(
    p: V3,
    n: V3,
    t: V3,
    c: V3,
    surf: [number, number, number, number],
    info: [number, number, number, number],
    elem: [number, number, number, number],
    run: [number, number],
    phys: [number, number, number, number],
    tc: [number, number, number, number],
  ): number {
    const id = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.tan.push(t[0], t[1], t[2]);
    this.ctr.push(c[0], c[1], c[2]);
    this.surf.push(surf[0], surf[1], surf[2], surf[3]);
    this.info.push(info[0], info[1], info[2], info[3]);
    this.elem.push(elem[0], elem[1], elem[2], elem[3]);
    this.run.push(run[0], run[1]);
    this.phys.push(phys[0], phys[1], phys[2], phys[3]);
    this.face.push(tc[0], tc[1], tc[2], tc[3]);
    return id;
  }

  addVert(
    p: V3,
    n: V3,
    t: V3,
    c: V3,
    surf: [number, number, number, number],
    info: [number, number, number, number],
    elem: [number, number, number, number],
    run: [number, number],
    phys: [number, number, number, number],
    species: number,
    pieceOffset = 0,
  ): number {
    const id = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.tan.push(t[0], t[1], t[2]);
    this.ctr.push(c[0], c[1], c[2]);
    this.surf.push(surf[0], surf[1], surf[2], surf[3]);
    this.info.push(info[0], info[1], info[2], info[3]);
    this.elem.push(elem[0], elem[1], elem[2], elem[3]);
    this.run.push(run[0], run[1]);
    this.phys.push(phys[0], phys[1], phys[2], phys[3]);
    const tc = this.timberCoord(p, species, pieceOffset);
    this.face.push(tc[0], tc[1], tc[2], tc[3]);
    return id;
  }

  addTri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  recomputeNormalsRange(startV: number, endV: number, startI: number, endI: number) {
    const count = endV - startV;
    if (count <= 0) return;
    const acc = new Float32Array(count * 3);
    for (let t = startI; t < endI; t += 3) {
      const ia = this.idx[t], ib = this.idx[t + 1], ic = this.idx[t + 2];
      const ax = this.pos[3 * ia], ay = this.pos[3 * ia + 1], az = this.pos[3 * ia + 2];
      const bx = this.pos[3 * ib], by = this.pos[3 * ib + 1], bz = this.pos[3 * ib + 2];
      const cx = this.pos[3 * ic], cy = this.pos[3 * ic + 1], cz = this.pos[3 * ic + 2];
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const fnx = aby * acz - abz * acy;
      const fny = abz * acx - abx * acz;
      const fnz = abx * acy - aby * acx;
      for (const vi of [ia, ib, ic]) {
        if (vi >= startV && vi < endV) {
          const k = (vi - startV) * 3;
          acc[k] += fnx; acc[k + 1] += fny; acc[k + 2] += fnz;
        }
      }
    }
    for (let i = startV; i < endV; i++) {
      const k = (i - startV) * 3;
      const l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]);
      if (l > 1e-8) {
        this.nrm[3 * i] = acc[k] / l;
        this.nrm[3 * i + 1] = acc[k + 1] / l;
        this.nrm[3 * i + 2] = acc[k + 2] / l;
      }
    }
  }

  toMeshData(): MeshData {
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      tangents: new Float32Array(this.tan),
      centers: new Float32Array(this.ctr),
      surf: new Float32Array(this.surf),
      info: new Float32Array(this.info),
      elem: new Float32Array(this.elem),
      run: new Float32Array(this.run),
      phys: new Float32Array(this.phys),
      face: new Float32Array(this.face),
      indices: new Uint32Array(this.idx),
      vertexCount: this.pos.length / 3,
    };
  }
}

/**
 * Hand-whittled Scandinavian slöjd wooden sphere: subtly scalloped flat-gouge facets
 * with crisp sunlit chisel bevels and smooth flowing 3D cathedral wood grain!
 */
function addCarvedWoodSphere(
  b: WoodBuilder,
  center: V3,
  radius: number,
  species: number,
  opts: {
    lat?: number;
    lon?: number;
    seed: number;
    entityIdx?: number;
    atomIdx?: number;
    tVal?: number;
    ss?: number;
    elem?: [number, number, number, number];
    pieceOffset?: number;
  },
) {
  const lat = opts.lat ?? 12;
  const lon = opts.lon ?? 16;
  const pid = b.nextPiece();
  const entityIdx = opts.entityIdx ?? 0;
  const atomIdx = opts.atomIdx ?? 0;
  const tVal = opts.tVal ?? 0.5;
  const ss = opts.ss ?? 0;
  const elem: [number, number, number, number] = opts.elem ?? [0.5, 0.35, 0.2, 0.06];
  const pOff = opts.pieceOffset ?? (hash1(opts.seed * 3.1) * 4.0);

  // Subtle slöjd knife-cut planar facets: clamp radial projection onto 14 icosahedral-like gouge planes!
  const startV = b.vertexCount;
  const startI = b.indexCount;
  for (let i = 0; i <= lat; i++) {
    const v = i / lat;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi), cosP = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const u = j / lon;
      const theta = u * Math.PI * 2;
      const dx = sinP * Math.cos(theta);
      const dy = cosP;
      const dz = sinP * Math.sin(theta);

      // Gentle hand-whittled gouge scallops (subtle crisp plane cuts, never bumpy bark!)
      const facetWave =
        Math.abs(Math.sin(theta * 4.0 + opts.seed)) * 0.032 +
        Math.abs(Math.cos(phi * 3.0 - opts.seed * 0.7)) * 0.024;
      const r = radius * (1.015 - facetWave);
      // Bevel ridge catchlight where adjacent knife cuts meet!
      const bevel = Math.min(1, Math.pow(1.0 - Math.min(1, facetWave / 0.048), 3.0) * 0.75);

      const pos: V3 = [center[0] + dx * r, center[1] + dy * r, center[2] + dz * r];
      const nrm = vNorm([dx, dy, dz]);
      const tan = vNorm([-Math.sin(theta), 0, Math.cos(theta)]);
      b.addVert(
        pos,
        nrm,
        tan,
        center,
        [tVal, u, v, ss],
        [entityIdx, atomIdx, 0, 0],
        elem,
        [v, pid],
        [0.04, bevel, 0, 0],
        species,
        pOff,
      );
    }
  }
  const stride = lon + 1;
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = startV + i * stride + j;
      const b1 = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (i > 0) b.addTri(a, b1, c);
      if (i < lat - 1) b.addTri(b1, d, c);
    }
  }
  b.recomputeNormalsRange(startV, b.vertexCount, startI, b.indexCount);
}

/**
 * Hand-planed chamfered hardwood timber beam / steam-bent bentwood rail with crisp beveled
 * octagonal/rectangular faces (distinct sunlit chisel bevels!) and cleanly sawn annual-ring end-grain caps!
 */
function addCarvedTimberBeam(
  b: WoodBuilder,
  pts: V3[],
  rU0: number,
  rV0: number,
  species: number,
  opts: {
    sides?: number;
    seed: number;
    entityIdx?: number;
    ss?: number;
    elem?: [number, number, number, number];
    radiusFn?: (f: number) => [number, number];
    endCaps?: boolean;
    squareBevel?: boolean;
    gougeScallop?: number;
    pieceOffset?: number;
    customFrames?: { u: V3; v: V3; tan: V3 }[];
  },
) {
  if (pts.length < 2) return;
  const nPts = pts.length;
  const sides = opts.sides ?? 8;
  const pid = b.nextPiece();
  const entityIdx = opts.entityIdx ?? 0;
  const ss = opts.ss ?? 0;
  const elem: [number, number, number, number] = opts.elem ?? [0.5, 0.35, 0.2, 0.06];
  const pOff = opts.pieceOffset ?? (hash1(opts.seed * 4.7) * 5.0);
  const gougeAmp = opts.gougeScallop ?? 0;

  // Build parallel-transport or provided frames
  const tans: V3[] = [];
  const us: V3[] = [];
  const vs: V3[] = [];
  if (opts.customFrames && opts.customFrames.length === nPts) {
    for (let i = 0; i < nPts; i++) {
      tans.push(opts.customFrames[i].tan);
      us.push(opts.customFrames[i].u);
      vs.push(opts.customFrames[i].v);
    }
  } else {
    for (let i = 0; i < nPts; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(nPts - 1, i + 1)];
      tans.push(vNorm(vSub(next, prev)));
    }
    const [u0, v0] = basisFromDir(tans[0]);
    us.push(u0);
    vs.push(v0);
    for (let i = 1; i < nPts; i++) {
      const t = tans[i];
      const pu = us[i - 1];
      let nu = vSub(pu, vMul(t, vDot(pu, t)));
      if (vLen(nu) < 1e-4) [nu] = basisFromDir(t);
      else nu = vNorm(nu);
      us.push(nu);
      vs.push(vNorm(vCross(t, nu)));
    }
  }

  // Generate clean chamfered cross-section profile (either 8-point chamfered architectural plank or N-sided hand-planed dowel)
  const profile: { x: number; y: number; nx: number; ny: number; bevel: number }[] = [];
  if (opts.squareBevel) {
    // Crisp 8-vertex chamfered hardwood architectural plank (flat top/bottom/sides + 45-deg beveled corners!)
    const ch = 0.24;
    const raw: [number, number, number][] = [
      [1 - ch,  1.0,    0.85],
      [1.0,     1 - ch, 0.95],
      [1.0,    -(1 - ch), 0.95],
      [1 - ch, -1.0,    0.85],
      [-(1 - ch), -1.0, 0.85],
      [-1.0,   -(1 - ch), 0.95],
      [-1.0,    1 - ch, 0.95],
      [-(1 - ch), 1.0,  0.85],
    ];
    for (let k = 0; k < raw.length; k++) {
      const [x, y, bev] = raw[k];
      const l = Math.hypot(x, y) || 1;
      profile.push({ x, y, nx: x / l, ny: y / l, bevel: bev });
    }
  } else {
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2 + Math.PI / sides;
      profile.push({ x: Math.cos(ang), y: Math.sin(ang), nx: Math.cos(ang), ny: Math.sin(ang), bevel: 0.72 });
    }
  }

  // Compute cumulative arc length along the timber beam so steam-bent wood grain ALWAYS flows lengthwise!
  const cumLen = new Float32Array(nPts);
  for (let i = 1; i < nPts; i++) {
    cumLen[i] = cumLen[i - 1] + vLen(vSub(pts[i], pts[i - 1]));
  }
  const refThick = Math.max(0.32, (rU0 + rV0) * 0.5);
  const pithX = 0.55 + (hash1(opts.seed * 7.3) - 0.5) * 0.65;
  const pithY = -0.45 + (hash1(opts.seed * 11.9) - 0.5) * 0.65;

  const nProf = profile.length;
  // Split vertices per facet strip so each hand-planed face gets CRISP architectural bevel shading (72% flat + 28% smooth!)
  for (let k = 0; k < nProf; k++) {
    const kn = (k + 1) % nProf;
    const pA = profile[k];
    const pB = profile[kn];
    // Outward normal of this planed timber facet in local (u, v) space
    const ex = pB.x - pA.x;
    const ey = pB.y - pA.y;
    const fnLen = Math.hypot(ex, ey) || 1;
    let fnX = ey / fnLen;
    let fnY = -ex / fnLen;
    if (fnX * (pA.x + pB.x) + fnY * (pA.y + pB.y) < 0) {
      fnX = -fnX;
      fnY = -fnY;
    }

    const baseV = b.vertexCount;
    for (let i = 0; i < nPts; i++) {
      const f = i / Math.max(1, nPts - 1);
      const [ru, rv] = opts.radiusFn ? opts.radiusFn(f) : [rU0, rV0];
      const scallop = gougeAmp > 0 ? 1.0 - gougeAmp * Math.abs(Math.sin(f * Math.PI * 10.0 + k * 0.8 + opts.seed)) : 1.0;
      const rU = ru * scallop;
      const rV = rv * scallop;
      // Lengthwise grain coordinate `gz` with gentle 8-degree natural timber runout -> authentic cathedral arches along the plank!
      const gz = (cumLen[i] / (refThick * 2.8)) + pOff;

      for (const [endIdx, ptP] of [[0, pA], [1, pB]] as const) {
        const ox = us[i][0] * ptP.x * rU + vs[i][0] * ptP.y * rV;
        const oy = us[i][1] * ptP.x * rU + vs[i][1] * ptP.y * rV;
        const oz = us[i][2] * ptP.x * rU + vs[i][2] * ptP.y * rV;
        const pos: V3 = [pts[i][0] + ox, pts[i][1] + oy, pts[i][2] + oz];

        const flatN: V3 = [
          us[i][0] * fnX / Math.max(0.15, rU) + vs[i][0] * fnY / Math.max(0.15, rV),
          us[i][1] * fnX / Math.max(0.15, rU) + vs[i][1] * fnY / Math.max(0.15, rV),
          us[i][2] * fnX / Math.max(0.15, rU) + vs[i][2] * fnY / Math.max(0.15, rV),
        ];
        const smoothN: V3 = [
          us[i][0] * ptP.nx / Math.max(0.15, rU) + vs[i][0] * ptP.ny / Math.max(0.15, rV),
          us[i][1] * ptP.nx / Math.max(0.15, rU) + vs[i][1] * ptP.ny / Math.max(0.15, rV),
          us[i][2] * ptP.nx / Math.max(0.15, rU) + vs[i][2] * ptP.ny / Math.max(0.15, rV),
        ];
        const nrm = vNorm(vLerp(vNorm(smoothN), vNorm(flatN), 0.72));

        const isChamferStrip = opts.squareBevel && (k % 2 === 1);
        const bevelWeight = isChamferStrip ? 0.92 : (endIdx === 0 || endIdx === 1 ? ptP.bevel * 0.45 : 0.0);

        const gx = (ptP.x * (rU / refThick)) * 0.58 + pithX + gz * 0.14;
        const gy = (ptP.y * (rV / refThick)) * 0.58 + pithY + Math.sin(gz * 0.7) * 0.10;

        b.addVertTimber(
          pos,
          nrm,
          tans[i],
          pts[i],
          [f, (k + endIdx) / nProf, isChamferStrip ? 1.0 : 0.2, ss],
          [entityIdx, i, 0, 0],
          elem,
          [f, pid],
          [0.05, bevelWeight, 0.0, 0.0],
          [gx, gy, gz, species],
        );
      }
    }

    for (let i = 0; i < nPts - 1; i++) {
      const a0 = baseV + i * 2;
      const a1 = a0 + 1;
      const b0 = a0 + 2;
      const b1 = a0 + 3;
      b.addTri(a0, b0, a1);
      b.addTri(a1, b0, b1);
    }
  }

  // Cleanly sawn annual-ring end-grain caps (`phys.z = 1.0` -> crisp tight concentric annual rings!)
  if (opts.endCaps !== false) {
    for (const [ri, flip] of [[0, true], [nPts - 1, false]] as const) {
      const f = ri === 0 ? 0 : 1;
      const [rU, rV] = opts.radiusFn ? opts.radiusFn(f) : [rU0, rV0];
      const capN = flip ? vMul(tans[ri], -1) : tans[ri];
      const gz = (cumLen[ri] / (refThick * 2.8)) + pOff;
      const ctrIdx = b.addVertTimber(
        pts[ri],
        capN,
        us[ri],
        pts[ri],
        [f, 0.5, 0.0, ss],
        [entityIdx, ri, 0, 0],
        elem,
        [0, pid],
        [0.04, 0.15, 1.0, 0],
        [0.08, -0.05, gz, species],
      );
      const ringIds: number[] = [];
      for (let k = 0; k < nProf; k++) {
        const ptP = profile[k];
        const pos: V3 = [
          pts[ri][0] + us[ri][0] * ptP.x * rU + vs[ri][0] * ptP.y * rV,
          pts[ri][1] + us[ri][1] * ptP.x * rU + vs[ri][1] * ptP.y * rV,
          pts[ri][2] + us[ri][2] * ptP.x * rU + vs[ri][2] * ptP.y * rV,
        ];
        ringIds.push(
          b.addVertTimber(
            pos,
            capN,
            us[ri],
            pts[ri],
            [f, k / nProf, 1.0, ss],
            [entityIdx, ri, 0, 0],
            elem,
            [1.0, pid],
            [0.06, 0.85, 1.0, 0],
            [ptP.x * 0.72 + 0.08, ptP.y * 0.72 - 0.05, gz, species],
          ),
        );
      }
      for (let k = 0; k < nProf; k++) {
        const kn = (k + 1) % nProf;
        if (flip) b.addTri(ctrIdx, ringIds[kn], ringIds[k]);
        else b.addTri(ctrIdx, ringIds[k], ringIds[kn]);
      }
    }
  }
}

/**
 * Turned cabinetmaker wooden joinery collar / walnut inlay ring neatly seated around a timber joint!
 */
function addWoodJoineryCollar(
  b: WoodBuilder,
  center: V3,
  axis: V3,
  majorR: number,
  tubeR: number,
  species: number,
  entityIdx = 0,
  ss = 0,
  elem: [number, number, number, number] = [0.5, 0.35, 0.2, 0.06],
) {
  const w = vNorm(axis);
  const [u, v] = basisFromDir(w);
  const segU = 16;
  const segV = 8;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;

  for (let i = 0; i <= segU; i++) {
    const fu = i / segU;
    const th = fu * Math.PI * 2;
    const ca = Math.cos(th), sa = Math.sin(th);
    const rDir: V3 = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
    const tDir: V3 = [-u[0] * sa + v[0] * ca, -u[1] * sa + v[1] * ca, -u[2] * sa + v[2] * ca];
    const ringC = vAdd(center, vMul(rDir, majorR));
    for (let j = 0; j <= segV; j++) {
      const fv = j / segV;
      const ph = fv * Math.PI * 2;
      const cp = Math.cos(ph), sp = Math.sin(ph);
      const pos: V3 = [
        ringC[0] + rDir[0] * cp * tubeR + w[0] * sp * tubeR * 0.88,
        ringC[1] + rDir[1] * cp * tubeR + w[1] * sp * tubeR * 0.88,
        ringC[2] + rDir[2] * cp * tubeR + w[2] * sp * tubeR * 0.88,
      ];
      const nrm = vNorm([rDir[0] * cp + w[0] * sp, rDir[1] * cp + w[1] * sp, rDir[2] * cp + w[2] * sp]);
      b.addVert(
        pos,
        nrm,
        tDir,
        center,
        [fu, fv, 0.8, ss],
        [entityIdx, 0, 0, 0],
        elem,
        [fu, pid],
        [0.08, 0.55, 0, 0],
        species,
        1.7,
      );
    }
  }
  const stride = segV + 1;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = startV + i * stride + j;
      const b1 = a + 1, c = a + stride, d = c + 1;
      b.addTri(a, c, b1);
      b.addTri(b1, c, d);
    }
  }
  b.recomputeNormalsRange(startV, b.vertexCount, startI, b.indexCount);
}

/**
 * Stepped-bevel carved hardwood ring medallion (for chemical rings in Small Molecules!).
 */
function addCarvedWoodMedallion(
  b: WoodBuilder,
  center: V3,
  normal: V3,
  radius: number,
  thickness: number,
  species: number,
  seed: number,
  entityIdx = 0,
  resIdx = 0,
  tVal = 0.5,
) {
  const nDir = vNorm(normal);
  const [bU, bV] = basisFromDir(nDir);
  const segs = 18;
  const pid = b.nextPiece();
  const pOff = hash1(seed * 2.9) * 4.5;
  const halfT = thickness * 0.5;
  const bevR = radius * 0.84;
  const elem: [number, number, number, number] = [0.5, 0.35, 0.2, 0.06];

  // Build stepped beveled wooden coin: flat inner carved face with lengthwise wood grain + 45-deg chamfered rim!
  for (const side of [1, -1]) {
    const faceN = vMul(nDir, side);
    const zFace = side * halfT;
    const zBev = side * halfT * 0.62;
    const ctrIdx = b.addVertTimber(
      vAdd(center, vMul(nDir, zFace)),
      faceN, bU, center,
      [tVal, 0.5, 0, 1], [entityIdx, resIdx, 0, 0], elem, [0, pid],
      [0.04, 0.0, 0.0, 0], [0.55, 0.15 * side, pOff, species],
    );
    const innerRing: number[] = [];
    const outerRing: number[] = [];
    for (let k = 0; k < segs; k++) {
      const ang = (k / segs) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rDir: V3 = [bU[0] * ca + bV[0] * sa, bU[1] * ca + bV[1] * sa, bU[2] * ca + bV[2] * sa];
      const pIn = vAdd(vAdd(center, vMul(rDir, bevR)), vMul(nDir, zFace));
      const pOut = vAdd(vAdd(center, vMul(rDir, radius)), vMul(nDir, zBev));
      const bevN = vNorm(vAdd(vMul(faceN, 0.72), vMul(rDir, 0.69)));
      innerRing.push(
        b.addVertTimber(
          pIn, faceN, bU, center, [tVal, k / segs, 0.8, 1], [entityIdx, resIdx, 0, 0], elem, [0.8, pid],
          [0.05, 0.85, 0, 0], [0.55 + sa * 0.55, 0.15 * side, pOff + ca * 0.75, species],
        ),
      );
      outerRing.push(
        b.addVertTimber(
          pOut, bevN, bU, center, [tVal, k / segs, 1.0, 1], [entityIdx, resIdx, 0, 0], elem, [1.0, pid],
          [0.08, 0.95, 0, 0], [0.55 + sa * 0.65, 0.08 * side, pOff + ca * 0.88, species],
        ),
      );
    }
    for (let k = 0; k < segs; k++) {
      const kn = (k + 1) % segs;
      if (side > 0) {
        b.addTri(ctrIdx, innerRing[k], innerRing[kn]);
        b.addTri(innerRing[k], outerRing[k], outerRing[kn]);
        b.addTri(innerRing[k], outerRing[kn], innerRing[kn]);
      } else {
        b.addTri(ctrIdx, innerRing[kn], innerRing[k]);
        b.addTri(innerRing[k], outerRing[kn], outerRing[k]);
        b.addTri(innerRing[k], innerRing[kn], outerRing[kn]);
      }
    }
  }
}

// ============================================================================
// 1) SMALL MOLECULES & LIGANDS: `buildWoodMesh`
// ============================================================================

export function buildWoodMesh(mol: Molecule, options: WoodOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const axes: [V3, V3, V3] = options.frameAxes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const camDir = vNorm(axes[2]);

  const nAtoms = mol.atoms.length;
  const coords = mol.coords;
  const posOf = (i: number): V3 => [coords[3 * i], coords[3 * i + 1], coords[3 * i + 2]];

  // Centroid & scale radius for uniform volumetric wood grain density
  let cx = 0, cy = 0, cz = 0, cnt = 0;
  for (let i = 0; i < nAtoms; i++) {
    if (!showH && mol.atoms[i].element === 'H') continue;
    cx += coords[3 * i]; cy += coords[3 * i + 1]; cz += coords[3 * i + 2];
    cnt++;
  }
  const molCtr: V3 = cnt > 0 ? [cx / cnt, cy / cnt, cz / cnt] : [0, 0, 0];
  let maxR = 4.0;
  for (let i = 0; i < nAtoms; i++) {
    if (!showH && mol.atoms[i].element === 'H') continue;
    const d = vLen(vSub(posOf(i), molCtr));
    if (d > maxR) maxR = d;
  }

  const b = new WoodBuilder(molCtr, axes, maxR);
  const heavyCount = cnt || 1;
  const sLat = heavyCount > 85 ? 8 : 11;
  const sLon = heavyCount > 85 ? 12 : 16;

  // Two-tone cabinetmaker wood species per atom:
  //   Carbon = Luminous Honey Oak / Maple (0.0)
  //   Oxygen / Nitrogen = Rich Hand-Oiled American Walnut (1.0)
  //   Sulfur / Phosphorus / Halogens = Warm Golden Cherry (0.48)
  const atomSpecies = new Float32Array(nAtoms);
  for (let i = 0; i < nAtoms; i++) {
    const el = mol.atoms[i].element;
    atomSpecies[i] = el === 'O' || el === 'N' ? 1.0 : el === 'C' || el === 'H' ? 0.0 : 0.48;
  }

  // ---- A) Chemical Rings: Stepped-Bevel Carved Hardwood Medallion Inlays ----
  for (let ri = 0; ri < mol.rings.length; ri++) {
    const ring = mol.rings[ri];
    if (ring.atoms.length < 3 || ring.atoms.length > 8) continue;
    const pts = ring.atoms.map(posOf);
    let rcx = 0, rcy = 0, rcz = 0;
    for (const p of pts) { rcx += p[0]; rcy += p[1]; rcz += p[2]; }
    const rc: V3 = [rcx / pts.length, rcy / pts.length, rcz / pts.length];
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < pts.length; k++) {
      const cr = vCross(vSub(pts[k], rc), vSub(pts[(k + 1) % pts.length], rc));
      nx += cr[0]; ny += cr[1]; nz += cr[2];
    }
    let rn: V3 = Math.hypot(nx, ny, nz) > 1e-4 ? vNorm([nx, ny, nz]) : camDir;
    if (vDot(rn, camDir) < 0) rn = vMul(rn, -1);
    let avgR = 0;
    for (const p of pts) avgR += vLen(vSub(p, rc));
    avgR /= pts.length;

    // Alternating Warm Cherry & Rich Walnut carved inlay medallions inside Honey Oak rings!
    const medSpecies = ri % 2 === 0 ? 0.50 : 1.0;
    addCarvedWoodMedallion(
      b, rc, rn, Math.max(0.75, avgR * 0.82), Math.max(0.42, avgR * 0.34),
      medSpecies, seed + ri * 17.3, 0, ri, (ri + 0.5) / Math.max(1, mol.rings.length),
    );
  }

  // ---- B) Bonds: Crisp Hand-Planed 8-Sided Chamfered Hardwood Dowels + Turned Mortise Collars ----
  const baseBondR = Math.min(0.42, Math.max(0.28, (options.limbRadius ?? 0.44) * 0.78));
  for (let bi = 0; bi < mol.bonds.length; bi++) {
    const bond = mol.bonds[bi];
    const a = mol.atoms[bond.a];
    const a2 = mol.atoms[bond.b];
    if (!showH && (a.element === 'H' || a2.element === 'H')) continue;
    const pA = posOf(bond.a);
    const pB = posOf(bond.b);
    if (vLen(vSub(pB, pA)) < 0.2) continue;

    const isHBond = a.element === 'H' || a2.element === 'H';
    const r0 = isHBond ? baseBondR * 0.58 : bond.order >= 2 ? baseBondR * 1.15 : baseBondR;
    const pts: V3[] = [pA, vLerp(pA, pB, 0.33), vLerp(pA, pB, 0.67), pB];
    const sp = atomSpecies[bond.a] > 0.5 && atomSpecies[bond.b] > 0.5 ? 1.0 : 0.0;

    addCarvedTimberBeam(b, pts, r0, r0, sp, {
      sides: 8,
      seed: seed + bi * 5.3,
      entityIdx: a.componentIndex ?? 0,
      ss: a.role === 'ring' ? 1 : 0,
      elem: [0.5, 0.35, 0.2, a.atomicNumber / 100],
      radiusFn: (f) => {
        // Gentle cabinetmaker waist taper toward bond center
        const taper = 1.0 - 0.14 * Math.sin(f * Math.PI);
        return [r0 * taper, r0 * taper];
      },
      endCaps: false,
      pieceOffset: hash1(bi * 7.1 + seed) * 3.0,
    });

    // Contrasting turned wooden mortise collar where Walnut & Honey Oak join!
    if (!isHBond && Math.abs(atomSpecies[bond.a] - atomSpecies[bond.b]) > 0.3) {
      const dir = vNorm(vSub(pB, pA));
      const cPos = vLerp(pA, pB, 0.5);
      addWoodJoineryCollar(b, cPos, dir, r0 * 0.96, r0 * 0.22, 1.0 - sp, a.componentIndex ?? 0, 0);
    }
  }

  // ---- C) Atoms: Hand-Whittled Slöjd Multi-Faceted Hardwood Spheres ----
  for (let i = 0; i < nAtoms; i++) {
    const a = mol.atoms[i];
    if (!showH && a.element === 'H') continue;
    const p = posOf(i);
    const isH = a.element === 'H';
    const isHetero = a.element !== 'C' && a.element !== 'H';
    const r = isH ? 0.34 : isHetero ? 0.68 : 0.58;

    addCarvedWoodSphere(b, p, r, atomSpecies[i], {
      lat: isH ? 6 : sLat,
      lon: isH ? 8 : sLon,
      seed: seed + i * 11.7,
      entityIdx: a.componentIndex ?? 0,
      atomIdx: i,
      tVal: a.t,
      ss: ROLE_CODE[a.role] ?? 0,
      elem: [0.5, 0.35, 0.2, a.atomicNumber / 100],
      pieceOffset: hash1(i * 5.9 + seed) * 4.0,
    });
  }

  return b.toMeshData();
}

// ============================================================================
// 2) PROTEINS, DNA, RNA & COMPLEXES: `buildMacroWood`
// ============================================================================

export function buildMacroWood(
  motifs: MacroMotifs,
  seed: number,
  frameAxes?: [V3, V3, V3],
): MeshData {
  const axes: [V3, V3, V3] = frameAxes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const b = new WoodBuilder(motifs.center, axes, motifs.radius);
  const mS = Math.max(0.84, Math.min(1.26, motifs.radius / 18.4));
  const lodScale = Math.max(0.78, Math.min(1.0, 0.74 + 0.26 * motifs.lod));
  const camDir = vNorm(axes[2]);

  // ---- 1) PROTEIN ALPHA-HELICES: Hand-Chiseled Sculptural Hardwood Helical Ribbons ----
  for (let hi = 0; hi < motifs.helices.length; hi++) {
    const hx = motifs.helices[hi];
    if (hx.spine.length < 2) continue;
    const rawPts = fairCurvePts(hx.spine.map((s) => s.pos), 1);
    const smoothPts = subdivideCurve(rawPts, motifs.lod < 0.55 ? 2 : 3);
    // Alternate luminous Honey Oak (0.0) & warm Golden Cherry (0.45) across helices!
    const sp = (hi + hx.entityIdx) % 3 === 0 ? 0.45 : (hi + hx.entityIdx) % 3 === 1 ? 0.0 : 0.88;
    const elem: [number, number, number, number] = [0.5, 1.0, 0.86, 0.2];
    const rW = 1.32 * lodScale * mS;
    const rT = 0.72 * lodScale * mS;

    addCarvedTimberBeam(b, smoothPts, rW, rT, sp, {
      squareBevel: true,
      seed: seed + hi * 13.7,
      entityIdx: hx.entityIdx,
      ss: 1,
      elem,
      gougeScallop: 0.055,
      endCaps: true,
      pieceOffset: hi * 1.9 + seed * 0.3,
    });

    // Turned dark walnut joinery collar cleanly marking helix start!
    if (smoothPts.length >= 2) {
      const tan0 = vNorm(vSub(smoothPts[1], smoothPts[0]));
      addWoodJoineryCollar(b, smoothPts[0], tan0, rT * 1.15, rT * 0.26, sp > 0.5 ? 0.0 : 1.0, hx.entityIdx, 1, elem);
    }
  }

  // ---- 2) PROTEIN BETA-STRANDS: Crisp Chamfered Architectural Hardwood Planks + Carved Spearhead ----
  for (let si = 0; si < motifs.strands.length; si++) {
    const st = motifs.strands[si];
    if (st.spine.length < 2) continue;
    const rawPts = fairCurvePts(st.spine.map((s) => s.pos), 1);
    const subStep = st.spine.length < 8 ? 3 : 2;
    const smoothPts = subdivideCurve(rawPts, subStep);
    const frames: { u: V3; v: V3; tan: V3 }[] = [];
    for (let i = 0; i < smoothPts.length; i++) {
      const f = i / Math.max(1, smoothPts.length - 1);
      const srcF = f * (st.spine.length - 1);
      const i0 = Math.min(st.spine.length - 1, Math.floor(srcF));
      const i1 = Math.min(st.spine.length - 1, i0 + 1);
      const frac = srcF - i0;
      const prev = smoothPts[Math.max(0, i - 1)];
      const next = smoothPts[Math.min(smoothPts.length - 1, i + 1)];
      const tan = vNorm(vSub(next, prev));
      const rawN = vNorm(vLerp(st.spine[i0].normal, st.spine[i1].normal, frac));
      const bin = vNorm(vCross(tan, rawN));
      const nrm = vNorm(vCross(bin, tan));
      frames.push({ u: bin, v: nrm, tan });
    }

    // Contrast beta-sheets in Rich American Walnut (1.0) & Luminous Honey Oak (0.0)
    const sp = (si + st.entityIdx) % 2 === 0 ? 1.0 : 0.0;
    const elem: [number, number, number, number] = [0.5, 1.0, 0.88, -0.1];
    const hw = 1.38 * lodScale * mS;
    const ht = 0.48 * lodScale * mS;

    addCarvedTimberBeam(b, smoothPts, hw, ht, sp, {
      squareBevel: true,
      seed: seed + si * 19.3,
      entityIdx: st.entityIdx,
      ss: 2,
      elem,
      customFrames: frames,
      radiusFn: (f) => {
        if (f > 0.72 && f < 0.82) {
          const k = (f - 0.72) / 0.10;
          return [hw * (1.0 + 0.36 * k), ht];
        }
        if (f >= 0.82) {
          const k = (f - 0.82) / 0.18;
          return [Math.max(0.18 * mS, hw * 1.36 * (1.0 - k * 0.88)), ht * (1.0 - k * 0.35)];
        }
        return [hw, ht];
      },
      endCaps: true,
      pieceOffset: si * 2.3 + 4.1,
    });
  }

  // ---- 3) PROTEIN LOOPS: Sleek Steam-Bent Scandinavian Bentwood Dowels ----
  for (let li = 0; li < motifs.loops.length; li++) {
    const lp = motifs.loops[li];
    if (lp.spine.length < 2) continue;
    const smoothPts = subdivideCurve(fairCurvePts(lp.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 2 : 3);
    const loopR = 0.62 * lodScale * mS;
    const sp = (li + lp.entityIdx) % 2 === 0 ? 0.20 : 0.52;
    const elem: [number, number, number, number] = [0.5, 1.0, 0.68, -0.4];

    addCarvedTimberBeam(b, smoothPts, loopR, loopR, sp, {
      sides: 8,
      seed: seed + li * 7.7,
      entityIdx: lp.entityIdx,
      ss: 0,
      elem,
      endCaps: true,
      pieceOffset: li * 1.3,
    });
  }

  // ---- 4) DNA & RNA BACKBONE RAILS: Steam-Bent Architectural Hardwood Double-Helix Rails ----
  const railR = 1.24 * lodScale * mS;
  const railSnaps: { raw: V3; smooth: V3 }[] = [];

  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const fairedPts = fairCurvePts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) {
      railSnaps.push({ raw: rawPts[i], smooth: fairedPts[i] });
    }
    const smoothPts = subdivideCurve(fairedPts, motifs.lod < 0.5 ? 2 : 3);
    const railElem: [number, number, number, number] = [0.5, rail.isRna ? 3.0 : 2.0, 0.5, 0];

    // Strand 0 = Luminous Honey Oak (0.0), Strand 1 = Rich Hand-Oiled Walnut (1.0);
    // Long single-strand RNA cleanly alternates Honey Oak & Cherry-Walnut segments with turned collars!
    const isLongSingleRna = rail.isRna && motifs.rails.length === 1 && smoothPts.length > 36;
    const segCount = isLongSingleRna ? 3 : 1;
    for (let seg = 0; seg < segCount; seg++) {
      const i0 = seg === 0 ? 0 : Math.max(0, Math.floor((seg / segCount) * smoothPts.length) - 1);
      const i1 = seg === segCount - 1 ? smoothPts.length : Math.min(smoothPts.length, Math.floor(((seg + 1) / segCount) * smoothPts.length) + 1);
      const segPts = smoothPts.slice(i0, i1);
      if (segPts.length < 2) continue;
      const sp = isLongSingleRna ? [0.0, 0.50, 1.0][seg % 3] : (ri % 2 === 0 ? 0.0 : 1.0);

      addCarvedTimberBeam(b, segPts, railR, railR * 0.88, sp, {
        sides: 10,
        seed: seed + ri * 17.3 + seg * 7.1,
        entityIdx: rail.entityIdx,
        ss: 0,
        elem: railElem,
        endCaps: true,
        pieceOffset: ri * 3.1 + seg * 2.2,
      });

      if (seg > 0 && segPts.length >= 2) {
        const tan = vNorm(vSub(segPts[1], segPts[0]));
        addWoodJoineryCollar(b, segPts[0], tan, railR * 0.96, railR * 0.22, sp > 0.5 ? 0.0 : 1.0, rail.entityIdx, 0, railElem);
      }
    }
  }

  const snapToFairedRail = (p: V3): V3 => {
    let bestD2 = 16.0;
    let bestP = p;
    for (let i = 0; i < railSnaps.length; i++) {
      const r = railSnaps[i].raw;
      const dx = r[0] - p[0], dy = r[1] - p[1], dz = r[2] - p[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestP = railSnaps[i].smooth;
      }
    }
    return bestP;
  };

  // ---- 5) DNA & RNA BASE-PAIR RUNGS: Precision Interlocking Carved Hardwood Joinery Slats ----
  const bpStep = motifs.basePairs.length > 260 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const spA = baseSpeciesSlot(bp.oneLetter);
    const spB = compSpeciesSlot(bp.oneLetter);
    const isRnaVal = bp.isRna ? 3.0 : 2.0;
    const tightScale = Math.min(1.0, Math.max(0.72, bp.length / 13.4)) * lodScale * mS;

    if (bp.isPaired) {
      const anchorA = snapToFairedRail(bp.pA);
      const anchorB = snapToFairedRail(bp.pB);
      const chord = vSub(anchorB, anchorA);
      const chordLen = Math.max(3.5, vLen(chord));
      const dir = vNorm(chord);
      const inset = Math.min(chordLen * 0.14, railR * 0.45);
      const dockA = vAdd(anchorA, vMul(dir, inset));
      const dockB = vSub(anchorB, vMul(dir, inset));
      const midP = vLerp(dockA, dockB, 0.5);

      let faceN = vNorm(bp.normal);
      if (Math.abs(vDot(faceN, dir)) > 0.78) [faceN] = basisFromDir(dir);
      if (vDot(faceN, camDir) < 0) faceN = vMul(faceN, -1);
      const sideAx = vNorm(vCross(dir, faceN));
      const nrmAx = vNorm(vCross(sideAx, dir));

      const slatW = 1.05 * tightScale;
      const slatT = 0.56 * tightScale;
      const ptsA: V3[] = [dockA, vLerp(dockA, midP, 0.5), midP];
      const ptsB: V3[] = [midP, vLerp(midP, dockB, 0.5), dockB];
      const framesA = ptsA.map(() => ({ u: sideAx, v: nrmAx, tan: dir }));
      const framesB = ptsB.map(() => ({ u: sideAx, v: nrmAx, tan: dir }));

      addCarvedTimberBeam(b, ptsA, slatW, slatT, spA, {
        squareBevel: true,
        seed: seed + bi * 11.3,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, spA, 0],
        customFrames: framesA,
        radiusFn: (f) => {
          const swell = 0.72 + 0.34 * Math.sin(f * Math.PI * 0.78);
          return [slatW * swell, slatT * (0.85 + 0.18 * Math.sin(f * Math.PI))];
        },
        endCaps: true,
        pieceOffset: bi * 1.1,
      });

      addCarvedTimberBeam(b, ptsB, slatW, slatT, spB, {
        squareBevel: true,
        seed: seed + bi * 13.7,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, spB, 0],
        customFrames: framesB,
        radiusFn: (f) => {
          const swell = 0.72 + 0.34 * Math.sin((1 - f) * Math.PI * 0.78);
          return [slatW * swell, slatT * (0.85 + 0.18 * Math.sin(f * Math.PI))];
        },
        endCaps: true,
        pieceOffset: bi * 1.1 + 2.3,
      });

      // Turned contrasting hardwood joinery collar cleanly gripping the center dovetail seam!
      addWoodJoineryCollar(b, midP, dir, slatT * 1.16, slatT * 0.24, spA > 0.5 ? 0.0 : 1.0, bp.entityIdx, 2, [0.5, isRnaVal, spA, 0]);
    } else {
      // Unpaired RNA base: crisp chisel-carved wooden paddle / kokeshi tab!
      const anchorA = snapToFairedRail(bp.pA);
      const out = vSub(bp.pB, anchorA);
      const outLen = Math.max(3.0, Math.min(5.4, vLen(out)));
      const dir = vLen(out) > 0.2 ? vNorm(out) : camDir;
      const dockA = vAdd(anchorA, vMul(dir, Math.min(outLen * 0.15, railR * 0.38)));
      const tipP = vAdd(anchorA, vMul(dir, outLen * 0.76));

      let faceN = vNorm(bp.normal);
      if (Math.abs(vDot(faceN, dir)) > 0.78) [faceN] = basisFromDir(dir);
      const sideAx = vNorm(vCross(dir, faceN));
      const nrmAx = vNorm(vCross(sideAx, dir));
      const pts: V3[] = [dockA, vLerp(dockA, tipP, 0.45), vLerp(dockA, tipP, 0.80), tipP];
      const frames = pts.map(() => ({ u: sideAx, v: nrmAx, tan: dir }));
      const pw = 1.02 * tightScale;
      const pt = 0.52 * tightScale;

      addCarvedTimberBeam(b, pts, pw, pt, spA, {
        squareBevel: true,
        seed: seed + bi * 9.7,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, spA, 0],
        customFrames: frames,
        radiusFn: (f) => {
          const wMul = 0.55 + 0.62 * Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.72);
          return [pw * wMul, pt * (0.82 + 0.22 * f)];
        },
        endCaps: true,
        pieceOffset: bi * 1.7,
      });
    }
  }

  return b.toMeshData();
}
