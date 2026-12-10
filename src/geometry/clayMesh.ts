/**
 * Playful Hand-Sculpted Modeling Clay Geometry Engine (`clayMesh.ts`).
 *
 * Transforms Small Molecules, Proteins, DNA, RNA, and Complexes into tactile, cheerful
 * Aardman / Play-Doh stop-motion clay sculptures with REAL physical 3D human imprints:
 *   1. Physical 3D concave thumbprint & finger-squeeze scoops displaced directly into
 *      the mesh vertices, complete with pushed-up displaced clay rim lips and exact
 *      recomputed smooth normals.
 *   2. Continuous per-imprint oval `(u, v)` coordinates encoded in `aFace` so the shader
 *      renders crisp, seam-free concentric dermatoglyphic fingerprint whorls right inside
 *      each sculpted thumb depression.
 *   3. Hand-rolled Play-Doh coils with rhythmic two-finger pinch waists, squished clay
 *      joint collars, thumb-flattened beta-strand straps, and pinched twin-pillow DNA/RNA
 *      base-pair cushions.
 *
 * Atomic coordinates are read-only and never mutated.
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

export interface ClayOptions {
  /** Overall lump/coil thickness scale (default 1.0). */
  scale?: number;
  /** Depth of physical 3D thumbprint scoops (default 1.0). */
  imprintDepth?: number;
  showHydrogens?: boolean;
  seed?: number;
  artOn?: boolean;
  frameAxes?: [V3, V3, V3];
}

// Deterministic fast PRNG
function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// Smooth organic hand-molded wobble (low-frequency spherical noise, zero CAD perfection)
function clayWobble(x: number, y: number, z: number, seed: number): number {
  const w1 = Math.sin(x * 2.7 + seed * 1.3) * Math.cos(y * 2.5 - seed * 0.9) * Math.sin(z * 2.9 + seed * 0.7);
  const w2 = Math.sin(x * 5.3 - z * 4.7 + seed * 2.1) * Math.cos(y * 4.9 + x * 3.1 - seed * 1.4);
  return w1 * 0.65 + w2 * 0.35;
}

function baseLetterCode(letter: string): number {
  const c = letter.toUpperCase();
  if (c === 'A') return 0.0;
  if (c === 'T' || c === 'U') return 0.333;
  if (c === 'G') return 0.667;
  return 1.0;
}

function complementBaseCode(letter: string): number {
  const c = letter.toUpperCase();
  if (c === 'A') return 0.333;
  if (c === 'T' || c === 'U') return 0.0;
  if (c === 'G') return 1.0;
  return 0.667;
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

/** Mutable MeshData builder with `aFace` support and exact sculpted-normal recomputation. */
class ClayBuilder {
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

  nextPiece(): number {
    return this.pieceCounter++;
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  get indexCount(): number {
    return this.idx.length;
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
    face: [number, number, number, number] = [0, 0, 0, 1],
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
    this.face.push(face[0], face[1], face[2], face[3]);
    return id;
  }

  addTri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  /**
   * Stamp a physical 3D concave human thumbprint scoop into vertices `[startV..endV)`:
   *   - Indents an oval thumb-pad depression inward along `-dir`
   *   - Pushes a soft displaced clay rim lip outward around the edge of the thumb press
   *   - Writes exact continuous oval `(u, v, seed)` coordinates into `aFace` so the shader
   *     draws seamless concentric dermatoglyphic fingerprint whorls inside the depression!
   */
  stampThumbprint(
    startV: number,
    endV: number,
    center: V3,
    dir: V3,
    radU: number,
    radV: number,
    depth: number,
    seed: number,
    twist = 0,
  ) {
    const nDir = vNorm(dir);
    const [bU0, bV0] = basisFromDir(nDir);
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    const bU: V3 = [
      bU0[0] * ct + bV0[0] * st,
      bU0[1] * ct + bV0[1] * st,
      bU0[2] * ct + bV0[2] * st,
    ];
    const bV: V3 = [
      -bU0[0] * st + bV0[0] * ct,
      -bU0[1] * st + bV0[1] * ct,
      -bU0[2] * st + bV0[2] * ct,
    ];
    const invU = 1 / Math.max(0.05, radU);
    const invV = 1 / Math.max(0.05, radV);
    const maxR = Math.max(radU, radV) * 1.48;
    const maxR2 = maxR * maxR;

    for (let i = startV; i < endV; i++) {
      const px = this.pos[3 * i];
      const py = this.pos[3 * i + 1];
      const pz = this.pos[3 * i + 2];
      const dx = px - center[0];
      const dy = py - center[1];
      const dz = pz - center[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > maxR2) continue;

      // Only indent the face pointing generally toward the pressing thumb
      const nx = this.nrm[3 * i];
      const ny = this.nrm[3 * i + 1];
      const nz = this.nrm[3 * i + 2];
      const facing = nx * nDir[0] + ny * nDir[1] + nz * nDir[2];
      if (facing < 0.08) continue;
      const faceFade = Math.min(1, (facing - 0.08) / 0.35);

      const u = (dx * bU[0] + dy * bU[1] + dz * bU[2]) * invU;
      const v = (dx * bV[0] + dy * bV[1] + dz * bV[2]) * invV;
      // Slightly organic oval edge so thumb pad feels human, not geometric
      const ang = Math.atan2(v, u);
      const rRaw = Math.hypot(u, v);
      const r = rRaw / (1.0 + 0.06 * Math.sin(ang * 2.0 + seed) + 0.04 * Math.cos(ang * 3.0 - seed));
      if (r >= 1.42) continue;

      let disp = 0;
      let signedDepth = 0;
      if (r < 0.90) {
        // Concave human thumb-pad scoop pushing clay inward
        const q = 1.0 - (r / 0.90) * (r / 0.90);
        const scoop = Math.pow(Math.max(0, q), 1.45);
        // Subtle physical ridge wave right inside the scoop
        const microRipple = Math.sin(r * 22.0 + Math.sin(ang * 2.0 + seed) * 0.5) * 0.045 * scoop;
        disp -= depth * (scoop + microRipple);
        signedDepth = scoop;
      }
      // Raised displaced clay rim lip squished outward around the thumb edge!
      const rimDist = (r - 1.02) / 0.22;
      const rim = Math.exp(-rimDist * rimDist);
      disp += depth * 0.34 * rim;
      if (r >= 0.85) signedDepth -= 0.42 * rim;

      disp *= faceFade;
      this.pos[3 * i] = px + nDir[0] * disp;
      this.pos[3 * i + 1] = py + nDir[1] * disp;
      this.pos[3 * i + 2] = pz + nDir[2] * disp;

      // Keep the dominant thumbprint coordinates if overlapping
      const prevStrength = Math.abs(this.phys[4 * i + 2]);
      const curStrength = Math.abs(signedDepth * faceFade);
      if (curStrength >= prevStrength * 0.72 || this.face[4 * i + 2] === 0) {
        this.phys[4 * i + 2] = Math.max(-0.5, Math.min(1.0, signedDepth * faceFade));
        this.face[4 * i] = u;
        this.face[4 * i + 1] = v;
        this.face[4 * i + 2] = seed;
      }
    }
  }

  /** Recompute area-weighted smooth vertex normals & tangents after 3D clay sculpting. */
  recomputeNormalsRange(startV: number, endV: number, startI: number, endI: number) {
    const count = endV - startV;
    if (count <= 0) return;
    const acc = new Float32Array(count * 3);
    for (let t = startI; t < endI; t += 3) {
      const ia = this.idx[t];
      const ib = this.idx[t + 1];
      const ic = this.idx[t + 2];
      const ax = this.pos[3 * ia], ay = this.pos[3 * ia + 1], az = this.pos[3 * ia + 2];
      const bx = this.pos[3 * ib], by = this.pos[3 * ib + 1], bz = this.pos[3 * ib + 2];
      const cx = this.pos[3 * ic], cy = this.pos[3 * ic + 1], cz = this.pos[3 * ic + 2];
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const fnx = aby * acz - abz * acy;
      const fny = abz * acx - abx * acz;
      const fnz = abx * acy - aby * acx;
      if (ia >= startV && ia < endV) {
        const k = (ia - startV) * 3;
        acc[k] += fnx; acc[k + 1] += fny; acc[k + 2] += fnz;
      }
      if (ib >= startV && ib < endV) {
        const k = (ib - startV) * 3;
        acc[k] += fnx; acc[k + 1] += fny; acc[k + 2] += fnz;
      }
      if (ic >= startV && ic < endV) {
        const k = (ic - startV) * 3;
        acc[k] += fnx; acc[k + 1] += fny; acc[k + 2] += fnz;
      }
    }
    for (let i = startV; i < endV; i++) {
      const k = (i - startV) * 3;
      const nx = acc[k], ny = acc[k + 1], nz = acc[k + 2];
      const l = Math.hypot(nx, ny, nz);
      if (l > 1e-8) {
        const ux = nx / l, uy = ny / l, uz = nz / l;
        this.nrm[3 * i] = ux;
        this.nrm[3 * i + 1] = uy;
        this.nrm[3 * i + 2] = uz;
        // Re-orthogonalize tangent
        const tx = this.tan[3 * i], ty = this.tan[3 * i + 1], tz = this.tan[3 * i + 2];
        const d = tx * ux + ty * uy + tz * uz;
        let rx = tx - ux * d, ry = ty - uy * d, rz = tz - uz * d;
        const rl = Math.hypot(rx, ry, rz);
        if (rl > 1e-5) {
          this.tan[3 * i] = rx / rl;
          this.tan[3 * i + 1] = ry / rl;
          this.tan[3 * i + 2] = rz / rl;
        }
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
 * Hand-rolled clay lump (softly lumpy Play-Doh ball) with optional two-finger squeeze
 * and 1–2 real 3D concave thumbprint indentations!
 */
function addClayBall(
  b: ClayBuilder,
  center: V3,
  radius: number,
  colorSlot: number,
  opts: {
    lat?: number;
    lon?: number;
    seed: number;
    entityIdx?: number;
    atomIdx?: number;
    tVal?: number;
    ss?: number;
    elem?: [number, number, number, number];
    wobbleAmp?: number;
    squeezeDir?: V3;
    squeezeAmt?: number;
    thumbDirs?: V3[];
    thumbScale?: number;
    thumbDepth?: number;
    tag?: number;
  },
) {
  const lat = opts.lat ?? 14;
  const lon = opts.lon ?? 22;
  const wobbleAmp = opts.wobbleAmp ?? 0.085;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;
  const sqDir = opts.squeezeDir ? vNorm(opts.squeezeDir) : null;
  const sqAmt = opts.squeezeAmt ?? 0;
  const elem: [number, number, number, number] = opts.elem ?? [0.5, 0, 0.5, 0];
  const entityIdx = opts.entityIdx ?? 0;
  const atomIdx = opts.atomIdx ?? 0;
  const tVal = opts.tVal ?? 0.5;
  const ss = opts.ss ?? 0;
  const tag = opts.tag ?? 1;

  for (let i = 0; i <= lat; i++) {
    const v = i / lat;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let j = 0; j <= lon; j++) {
      const u = j / lon;
      const theta = u * Math.PI * 2;
      let dx = sinP * Math.cos(theta);
      let dy = cosP;
      let dz = sinP * Math.sin(theta);

      // Gentle hand-rolled clay irregularity
      const w = 1.0 + wobbleAmp * clayWobble(dx, dy, dz, opts.seed);
      let px = dx * radius * w;
      let py = dy * radius * w;
      let pz = dz * radius * w;

      // Volume-preserving two-finger squeeze flattening
      let pinchW = 0;
      if (sqDir && sqAmt > 0.001) {
        const proj = px * sqDir[0] + py * sqDir[1] + pz * sqDir[2];
        const comp = 1.0 - sqAmt;
        const bulge = 1.0 / Math.sqrt(Math.max(0.45, comp));
        const tx = px - sqDir[0] * proj;
        const ty = py - sqDir[1] * proj;
        const tz = pz - sqDir[2] * proj;
        px = tx * bulge + sqDir[0] * proj * comp;
        py = ty * bulge + sqDir[1] * proj * comp;
        pz = tz * bulge + sqDir[2] * proj * comp;
        pinchW = Math.min(1, Math.abs(dx * sqDir[0] + dy * sqDir[1] + dz * sqDir[2]) * sqAmt * 2.2);
      }

      const pos: V3 = [center[0] + px, center[1] + py, center[2] + pz];
      const nrm = vNorm([px, py, pz]);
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
        [0.06, colorSlot, 0, pinchW],
        [0, 0, 0, tag],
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

  const endV = b.vertexCount;
  const endI = b.indexCount;
  if (opts.thumbDirs && opts.thumbDirs.length > 0) {
    const tScale = opts.thumbScale ?? 0.68;
    const tDepth = opts.thumbDepth ?? radius * 0.24;
    for (let ti = 0; ti < opts.thumbDirs.length; ti++) {
      const td = vNorm(opts.thumbDirs[ti]);
      const surfCenter = vAdd(center, vMul(td, radius * 0.96));
      const twist = (hash1(opts.seed * 7.3 + ti * 13.7) - 0.5) * 1.6;
      b.stampThumbprint(
        startV,
        endV,
        surfCenter,
        td,
        radius * tScale * 0.82,
        radius * tScale * 1.12,
        tDepth,
        opts.seed * 3.1 + ti * 19.3 + 2.5,
        twist,
      );
    }
  }
  b.recomputeNormalsRange(startV, endV, startI, endI);
}

/**
 * Plump thumb-pressed Play-Doh pancake medallion / clay button with a deep centered
 * human thumbprint scoop pressed into BOTH front and back faces!
 */
function addThumbPressedMedallion(
  b: ClayBuilder,
  center: V3,
  normal: V3,
  radius: number,
  thickness: number,
  colorSlot: number,
  opts: {
    seed: number;
    entityIdx?: number;
    resIdx?: number;
    tVal?: number;
    ss?: number;
    elem?: [number, number, number, number];
    radSegs?: number;
    rings?: number;
    imprintDepth?: number;
    aspect?: number;
    tag?: number;
  },
) {
  const nDir = vNorm(normal);
  const [bU, bV] = basisFromDir(nDir);
  const radSegs = opts.radSegs ?? 24;
  const rings = opts.rings ?? 8;
  const aspect = opts.aspect ?? 1.0;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;
  const entityIdx = opts.entityIdx ?? 0;
  const resIdx = opts.resIdx ?? 0;
  const tVal = opts.tVal ?? 0.5;
  const ss = opts.ss ?? 1;
  const elem: [number, number, number, number] = opts.elem ?? [0.5, 0, 0.5, 0];
  const tag = opts.tag ?? 1;

  // Build closed superellipsoid clay pancake (smooth pillowed edge, fine radial resolution on faces for crisp thumb scoop!)
  const totalLat = rings * 2;
  for (let i = 0; i <= totalLat; i++) {
    const frac = i / totalLat; // 0 = front center, 0.5 = equator rim, 1.0 = back center
    const phi = frac * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    // Pillowed profile: fuller near rim like squished clay!
    const rProfile = Math.pow(sinP, 0.72);
    const zProfile = Math.sign(cosP) * Math.pow(Math.abs(cosP), 0.52);

    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const theta = u * Math.PI * 2;
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);
      // Organic hand-squished contour wobble around the perimeter
      const edgeWobble = 1.0 + 0.065 * Math.sin(theta * 3.0 + opts.seed) + 0.04 * Math.cos(theta * 5.0 - opts.seed * 1.7);
      const ru = ca * radius * aspect * rProfile * edgeWobble;
      const rv = sa * radius * rProfile * edgeWobble;
      const rz = zProfile * thickness * 0.5 * (1.0 + 0.05 * Math.sin(theta * 2.0 + opts.seed));

      const pos: V3 = [
        center[0] + bU[0] * ru + bV[0] * rv + nDir[0] * rz,
        center[1] + bU[1] * ru + bV[1] * rv + nDir[1] * rz,
        center[2] + bU[2] * ru + bV[2] * rv + nDir[2] * rz,
      ];
      const nrm = vNorm([
        bU[0] * ca * sinP + bV[0] * sa * sinP + nDir[0] * cosP * 2.2,
        bU[1] * ca * sinP + bV[1] * sa * sinP + nDir[1] * cosP * 2.2,
        bU[2] * ca * sinP + bV[2] * sa * sinP + nDir[2] * cosP * 2.2,
      ]);
      const tan = vNorm([
        -bU[0] * sa + bV[0] * ca,
        -bU[1] * sa + bV[1] * ca,
        -bU[2] * sa + bV[2] * ca,
      ]);
      b.addVert(
        pos,
        nrm,
        tan,
        center,
        [tVal, u, frac, ss],
        [entityIdx, resIdx, 0, 0],
        elem,
        [frac, pid],
        [0.05, colorSlot, 0, 0.25 * Math.pow(sinP, 2)],
        [0, 0, 0, tag],
      );
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < totalLat; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = startV + i * stride + j;
      const b1 = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (i > 0) b.addTri(a, b1, c);
      if (i < totalLat - 1) b.addTri(b1, d, c);
    }
  }

  const endV = b.vertexCount;
  const endI = b.indexCount;
  const impD = (opts.imprintDepth ?? 1.0) * Math.min(thickness * 0.42, radius * 0.28);
  const twist = (hash1(opts.seed * 5.7) - 0.5) * 1.4;
  // Front thumbprint scoop
  b.stampThumbprint(
    startV,
    endV,
    vAdd(center, vMul(nDir, thickness * 0.48)),
    nDir,
    radius * 0.62 * aspect,
    radius * 0.80,
    impD,
    opts.seed * 2.9 + 4.1,
    twist,
  );
  // Back thumbprint scoop (opposite side so rotating 360° reveals human thumbprints everywhere!)
  b.stampThumbprint(
    startV,
    endV,
    vSub(center, vMul(nDir, thickness * 0.48)),
    vMul(nDir, -1),
    radius * 0.60 * aspect,
    radius * 0.78,
    impD * 0.92,
    opts.seed * 4.3 + 9.7,
    -twist * 0.8,
  );
  b.recomputeNormalsRange(startV, endV, startI, endI);
}

/**
 * Hand-rolled Play-Doh clay coil / sausage with rounded capped ends, organic rolling waves,
 * rhythmic two-finger pinch waists, and optional 3D thumbprint indentations along the coil!
 */
function addClayCoil(
  b: ClayBuilder,
  pts: V3[],
  baseRadius: number,
  colorSlot: number,
  opts: {
    radSegs?: number;
    seed: number;
    entityIdx?: number;
    ss?: number;
    elem?: [number, number, number, number];
    radiusFn?: (f: number) => number;
    pinchFreq?: number;
    pinchAmt?: number;
    capEnds?: boolean;
    flareEnds?: number;
    thumbSpots?: { idx: number; dir: V3; radU: number; radV: number; depth: number; seed: number }[];
    tag?: number;
  },
) {
  if (pts.length < 2) return;
  const radSegs = opts.radSegs ?? 14;
  const pinchFreq = opts.pinchFreq ?? 0;
  const pinchAmt = opts.pinchAmt ?? 0;
  const flareEnds = opts.flareEnds ?? 0;
  const capEnds = opts.capEnds !== false;
  const entityIdx = opts.entityIdx ?? 0;
  const ss = opts.ss ?? 0;
  const elem: [number, number, number, number] = opts.elem ?? [0.5, 0, 0.5, 0];
  const tag = opts.tag ?? 1;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;

  // Build parallel-transport frames along the curve
  const nPts = pts.length;
  const tans: V3[] = [];
  for (let i = 0; i < nPts; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(nPts - 1, i + 1)];
    tans.push(vNorm(vSub(next, prev)));
  }
  const us: V3[] = [];
  const vs: V3[] = [];
  const [u0, v0] = basisFromDir(tans[0]);
  us.push(u0);
  vs.push(v0);
  for (let i = 1; i < nPts; i++) {
    const t = tans[i];
    const pu = us[i - 1];
    const proj = vDot(pu, t);
    let nu = vSub(pu, vMul(t, proj));
    if (vLen(nu) < 1e-4) {
      [nu] = basisFromDir(t);
    } else {
      nu = vNorm(nu);
    }
    us.push(nu);
    vs.push(vNorm(vCross(t, nu)));
  }

  // Ring builder including optional soft hemisphere clay caps
  interface RingSpec {
    center: V3;
    u: V3;
    v: V3;
    tan: V3;
    rU: number;
    rV: number;
    f: number;
    pinch: number;
    capOffset: number;
    capNormalScale: number;
  }
  const rings: RingSpec[] = [];

  const evalRadii = (i: number): { rU: number; rV: number; pinch: number } => {
    const f = i / Math.max(1, nPts - 1);
    let r = opts.radiusFn ? opts.radiusFn(f) : baseRadius;
    // Soft hand-rolled rolling-pin variation
    r *= 1.0 + 0.065 * Math.sin(f * Math.PI * 5.0 + opts.seed) + 0.035 * Math.cos(f * Math.PI * 9.0 - opts.seed * 1.7);
    // Flared squished clay ends where coil presses onto a ball or backbone
    if (flareEnds > 0) {
      const endProx = Math.max(Math.exp(-f * f * 38.0), Math.exp(-(1 - f) * (1 - f) * 38.0));
      r *= 1.0 + flareEnds * endProx;
    }
    // Rhythmic two-finger pinch squeezes (squish along U, bulge slightly along V!)
    let rU = r;
    let rV = r;
    let pinch = 0;
    if (pinchFreq > 0 && pinchAmt > 0) {
      const pWave = Math.sin(f * Math.PI * pinchFreq + opts.seed * 1.3);
      const pSq = Math.pow(Math.max(0, pWave), 2.2);
      const squeeze = 1.0 - pinchAmt * pSq;
      const bulge = 1.0 + pinchAmt * 0.52 * pSq;
      rU = r * squeeze;
      rV = r * bulge;
      pinch = pSq * pinchAmt * 2.0;
    }
    return { rU, rV, pinch };
  };

  if (capEnds) {
    const { rU, rV } = evalRadii(0);
    const capR = (rU + rV) * 0.5;
    for (const [kR, kZ] of [[0.04, -0.92], [0.58, -0.68], [0.88, -0.32]]) {
      rings.push({
        center: vAdd(pts[0], vMul(tans[0], kZ * capR * 0.72)),
        u: us[0], v: vs[0], tan: tans[0],
        rU: rU * kR, rV: rV * kR, f: 0, pinch: 0, capOffset: kZ, capNormalScale: 1,
      });
    }
  }

  for (let i = 0; i < nPts; i++) {
    const f = i / Math.max(1, nPts - 1);
    const { rU, rV, pinch } = evalRadii(i);
    rings.push({
      center: pts[i],
      u: us[i], v: vs[i], tan: tans[i],
      rU, rV, f, pinch, capOffset: 0, capNormalScale: 0,
    });
  }

  if (capEnds) {
    const last = nPts - 1;
    const { rU, rV } = evalRadii(last);
    const capR = (rU + rV) * 0.5;
    for (const [kR, kZ] of [[0.88, 0.32], [0.58, 0.68], [0.04, 0.92]]) {
      rings.push({
        center: vAdd(pts[last], vMul(tans[last], kZ * capR * 0.72)),
        u: us[last], v: vs[last], tan: tans[last],
        rU: rU * kR, rV: rV * kR, f: 1, pinch: 0, capOffset: kZ, capNormalScale: 1,
      });
    }
  }

  for (let ri = 0; ri < rings.length; ri++) {
    const rg = rings[ri];
    for (let j = 0; j <= radSegs; j++) {
      const angFrac = j / radSegs;
      const th = angFrac * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      // Slight angular clay lumpiness
      const lump = 1.0 + 0.045 * Math.sin(th * 3.0 + rg.f * 8.0 + opts.seed);
      const ox = (rg.u[0] * ca * rg.rU + rg.v[0] * sa * rg.rV) * lump;
      const oy = (rg.u[1] * ca * rg.rU + rg.v[1] * sa * rg.rV) * lump;
      const oz = (rg.u[2] * ca * rg.rU + rg.v[2] * sa * rg.rV) * lump;
      const pos: V3 = [rg.center[0] + ox, rg.center[1] + oy, rg.center[2] + oz];
      const nrm = vNorm([
        ox + rg.tan[0] * rg.capOffset * rg.rU * 1.2,
        oy + rg.tan[1] * rg.capOffset * rg.rU * 1.2,
        oz + rg.tan[2] * rg.capOffset * rg.rU * 1.2,
      ]);
      b.addVert(
        pos,
        nrm,
        rg.tan,
        rg.center,
        [rg.f, angFrac, 0.5, ss],
        [entityIdx, ri, 0, 0],
        elem,
        [rg.f, pid],
        [0.06, colorSlot, 0, rg.pinch],
        [0, 0, 0, tag],
      );
    }
  }

  const stride = radSegs + 1;
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let j = 0; j < radSegs; j++) {
      const a = startV + ri * stride + j;
      const b1 = a + 1;
      const c = a + stride;
      const d = c + 1;
      b.addTri(a, c, b1);
      b.addTri(b1, c, d);
    }
  }

  const endV = b.vertexCount;
  const endI = b.indexCount;
  if (opts.thumbSpots && opts.thumbSpots.length > 0) {
    for (const ts of opts.thumbSpots) {
      const idx = Math.max(0, Math.min(nPts - 1, ts.idx));
      const p = pts[idx];
      const d = vNorm(ts.dir);
      const surfP = vAdd(p, vMul(d, baseRadius * 0.94));
      b.stampThumbprint(
        startV,
        endV,
        surfP,
        d,
        ts.radU,
        ts.radV,
        ts.depth,
        ts.seed,
        (hash1(ts.seed * 3.7) - 0.5) * 1.3,
      );
    }
  }
  b.recomputeNormalsRange(startV, endV, startI, endI);
}

/**
 * Tiny squished Play-Doh collar / joint bead pressed around where two clay pieces meet.
 */
function addClayCollar(
  b: ClayBuilder,
  center: V3,
  axis: V3,
  majorR: number,
  tubeR: number,
  colorSlot: number,
  seed: number,
  entityIdx = 0,
  ss = 0,
  elem: [number, number, number, number] = [0.5, 0, 0.5, 0],
) {
  const w = vNorm(axis);
  const [u, v] = basisFromDir(w);
  const segU = 14;
  const segV = 8;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;

  for (let i = 0; i <= segU; i++) {
    const fu = i / segU;
    const th = fu * Math.PI * 2;
    const ca = Math.cos(th), sa = Math.sin(th);
    const wob = 1.0 + 0.09 * Math.sin(th * 3.0 + seed);
    const rDir: V3 = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
    const tDir: V3 = [-u[0] * sa + v[0] * ca, -u[1] * sa + v[1] * ca, -u[2] * sa + v[2] * ca];
    const ringC = vAdd(center, vMul(rDir, majorR * wob));
    for (let j = 0; j <= segV; j++) {
      const fv = j / segV;
      const ph = fv * Math.PI * 2;
      const cp = Math.cos(ph), sp = Math.sin(ph);
      const tr = tubeR * (1.0 + 0.08 * Math.cos(th * 4.0 - seed));
      const nrm = vNorm([
        rDir[0] * cp + w[0] * sp * 1.25,
        rDir[1] * cp + w[1] * sp * 1.25,
        rDir[2] * cp + w[2] * sp * 1.25,
      ]);
      const pos: V3 = [
        ringC[0] + rDir[0] * cp * tr + w[0] * sp * tr * 0.78,
        ringC[1] + rDir[1] * cp * tr + w[1] * sp * tr * 0.78,
        ringC[2] + rDir[2] * cp * tr + w[2] * sp * tr * 0.78,
      ];
      b.addVert(
        pos,
        nrm,
        tDir,
        center,
        [fu, fv, 0.5, ss],
        [entityIdx, 0, 0, 0],
        elem,
        [fu, pid],
        [0.10, colorSlot, 0, 0.55],
        [0, 0, 0, 2],
      );
    }
  }
  const stride = segV + 1;
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = startV + i * stride + j;
      const b1 = a + 1;
      const c = a + stride;
      const d = c + 1;
      b.addTri(a, c, b1);
      b.addTri(b1, c, d);
    }
  }
  b.recomputeNormalsRange(startV, b.vertexCount, startI, b.indexCount);
}

/**
 * Hand-flattened Play-Doh clay strap (for protein beta-strands!) with buttery-smooth
 * Catmull-Rom subdivided spine, thick pillowed edges, pinched clay arrowhead, and
 * overlapping 3D thumbprint scoops pressed along the strap!
 */
function addClayStrap(
  b: ClayBuilder,
  rawSpine: { pos: V3; tan: V3; normal: V3; binormal: V3; t: number }[],
  halfWidth: number,
  halfThick: number,
  colorSlot: number,
  opts: {
    seed: number;
    entityIdx: number;
    elem: [number, number, number, number];
    imprintDepth: number;
    radSegs?: number;
  },
) {
  if (rawSpine.length < 2) return;
  // Subdivide & smooth the beta-strand spine so curves are silky soft Play-Doh (zero sharp polygon bends!)
  const rawPts = fairCurvePts(rawSpine.map((s) => s.pos), 1);
  const subStep = rawSpine.length < 8 ? 3 : 2;
  const smoothPts = subdivideCurve(rawPts, subStep);
  const spine: { pos: V3; tan: V3; normal: V3; binormal: V3; t: number }[] = [];
  for (let i = 0; i < smoothPts.length; i++) {
    const f = i / Math.max(1, smoothPts.length - 1);
    const srcF = f * (rawSpine.length - 1);
    const i0 = Math.min(rawSpine.length - 1, Math.floor(srcF));
    const i1 = Math.min(rawSpine.length - 1, i0 + 1);
    const frac = srcF - i0;
    const prev = smoothPts[Math.max(0, i - 1)];
    const next = smoothPts[Math.min(smoothPts.length - 1, i + 1)];
    const tan = vNorm(vSub(next, prev));
    const rawN = vNorm(vLerp(rawSpine[i0].normal, rawSpine[i1].normal, frac));
    // Re-orthogonalize normal & binormal to smooth tangent
    const bin = vNorm(vCross(tan, rawN));
    const nrm = vNorm(vCross(bin, tan));
    spine.push({
      pos: smoothPts[i],
      tan,
      normal: nrm,
      binormal: bin,
      t: rawSpine[i0].t * (1 - frac) + rawSpine[i1].t * frac,
    });
  }
  const radSegs = opts.radSegs ?? 16;
  const pid = b.nextPiece();
  const startV = b.vertexCount;
  const startI = b.indexCount;
  const nPts = spine.length;

  // Build rounded pillowed cross-section along the strand + soft pinched clay arrowhead at tip
  const buildRing = (s: { pos: V3; tan: V3; normal: V3; binormal: V3; t: number }, idx: number, wMul: number, tMul: number, zOff: number) => {
    const f = idx / Math.max(1, nPts - 1);
    const wob = 1.0 + 0.06 * Math.sin(f * Math.PI * 4.5 + opts.seed);
    const hw = halfWidth * wMul * wob;
    const ht = halfThick * tMul * (1.0 + 0.05 * Math.cos(f * Math.PI * 5.0 - opts.seed));
    const ctr = vAdd(s.pos, vMul(s.tan, zOff));

    for (let j = 0; j <= radSegs; j++) {
      const angFrac = j / radSegs;
      const th = angFrac * Math.PI * 2;
      const ca = Math.cos(th);
      const sa = Math.sin(th);
      // Superellipse (squircle) clay strap: flat thumb-pressed broad face + soft rounded edges!
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.72);
      const ox = s.binormal[0] * sx * hw + s.normal[0] * sy * ht;
      const oy = s.binormal[1] * sx * hw + s.normal[1] * sy * ht;
      const oz = s.binormal[2] * sx * hw + s.normal[2] * sy * ht;
      const pos: V3 = [ctr[0] + ox, ctr[1] + oy, ctr[2] + oz];
      const nrm = vNorm([
        s.binormal[0] * ca / Math.max(0.2, hw) + s.normal[0] * sa / Math.max(0.2, ht) + s.tan[0] * (zOff !== 0 ? Math.sign(zOff) * 1.4 : 0),
        s.binormal[1] * ca / Math.max(0.2, hw) + s.normal[1] * sa / Math.max(0.2, ht) + s.tan[1] * (zOff !== 0 ? Math.sign(zOff) * 1.4 : 0),
        s.binormal[2] * ca / Math.max(0.2, hw) + s.normal[2] * sa / Math.max(0.2, ht) + s.tan[2] * (zOff !== 0 ? Math.sign(zOff) * 1.4 : 0),
      ]);
      b.addVert(
        pos,
        nrm,
        s.tan,
        ctr,
        [s.t, angFrac, Math.abs(ca), 2],
        [opts.entityIdx, idx, 0, f > 0.78 ? 1 : 0],
        opts.elem,
        [f, pid],
        [0.06, colorSlot, 0, 0.2],
        [0, 0, 0, 1],
      );
    }
  };

  // Start rounded clay cap
  buildRing(spine[0], 0, 0.08, 0.12, -halfThick * 0.85);
  buildRing(spine[0], 0, 0.74, 0.78, -halfThick * 0.32);

  let ringCount = 2;
  for (let i = 0; i < nPts; i++) {
    const f = i / Math.max(1, nPts - 1);
    let wMul = 1.0;
    let tMul = 1.0;
    // Soft hand-pinched clay arrowhead on last 25% of beta strand
    if (f > 0.70 && f < 0.82) {
      const k = (f - 0.70) / 0.12;
      wMul = 1.0 + 0.34 * Math.sin(k * Math.PI * 0.5);
    } else if (f >= 0.82) {
      const k = (f - 0.82) / 0.18;
      wMul = Math.max(0.18, 1.34 * (1.0 - k * 0.86));
      tMul = Math.max(0.45, 1.0 - k * 0.45);
    }
    buildRing(spine[i], i, wMul, tMul, 0);
    ringCount++;
  }

  // End pinched clay tip cap
  const last = spine[nPts - 1];
  buildRing(last, nPts - 1, 0.06, 0.14, halfThick * 0.75);
  ringCount++;

  const stride = radSegs + 1;
  for (let ri = 0; ri < ringCount - 1; ri++) {
    for (let j = 0; j < radSegs; j++) {
      const a = startV + ri * stride + j;
      const b1 = a + 1;
      const c = a + stride;
      const d = c + 1;
      b.addTri(a, c, b1);
      b.addTri(b1, c, d);
    }
  }

  const endV = b.vertexCount;
  const endI = b.indexCount;
  // Press a joyful chain of human thumbprint scoops along BOTH faces of the flattened clay strap!
  const step = Math.max(2, Math.round(nPts / 4));
  for (let i = Math.floor(step * 0.5); i < nPts - 1; i += step) {
    const s = spine[i];
    const tSeed = opts.seed * 4.1 + i * 7.3 + 1.9;
    const radU = halfWidth * 0.82;
    const radV = halfWidth * 1.15;
    const d = opts.imprintDepth * halfThick * 0.52;
    // Front face thumbprint
    b.stampThumbprint(startV, endV, vAdd(s.pos, vMul(s.normal, halfThick * 0.92)), s.normal, radU, radV, d, tSeed, 0.25);
    // Back face thumbprint (slightly offset)
    b.stampThumbprint(startV, endV, vSub(s.pos, vMul(s.normal, halfThick * 0.92)), vMul(s.normal, -1), radU * 0.94, radV * 0.96, d * 0.9, tSeed + 11.4, -0.35);
  }
  b.recomputeNormalsRange(startV, endV, startI, endI);
}

// ============================================================================
// 1) SMALL MOLECULES & LIGANDS: `buildClayMesh`
// ============================================================================

export function buildClayMesh(mol: Molecule, opts: ClayOptions = {}): MeshData {
  const b = new ClayBuilder();
  const seed = opts.seed ?? 7;
  const artOn = !!opts.artOn;
  const showH = !!opts.showHydrogens;
  const scale = (opts.scale ?? 1.0) * (artOn ? 1.12 : 1.0);
  const impScale = (opts.imprintDepth ?? 1.0) * (artOn ? 1.25 : 1.0);
  const camDir: V3 = opts.frameAxes ? vNorm(opts.frameAxes[2]) : [0, 0, 1];
  const camUp: V3 = opts.frameAxes ? vNorm(opts.frameAxes[1]) : [0, 1, 0];

  const nAtoms = mol.atoms.length;
  const coords = mol.coords;
  const atomPos = (idx: number): V3 => [coords[3 * idx], coords[3 * idx + 1], coords[3 * idx + 2]];

  // Compute molecule centroid for outward thumb directions
  let cx = 0, cy = 0, cz = 0, cCount = 0;
  for (let i = 0; i < nAtoms; i++) {
    if (!showH && mol.atoms[i].element === 'H') continue;
    cx += coords[3 * i]; cy += coords[3 * i + 1]; cz += coords[3 * i + 2];
    cCount++;
  }
  const molCenter: V3 = cCount > 0 ? [cx / cCount, cy / cCount, cz / cCount] : [0, 0, 0];

  // Degree & ring membership per atom
  const deg = new Int32Array(nAtoms);
  for (const bond of mol.bonds) {
    if (!showH && (mol.atoms[bond.a].element === 'H' || mol.atoms[bond.b].element === 'H')) continue;
    deg[bond.a]++;
    deg[bond.b]++;
  }

  // Clean, joyful Play-Doh color assignment (4 distinct bright clay sticks: 0, 0.333, 0.667, 1.0)
  // Heteroatoms get warm vivid coral/sunny accents, each ring gets its own stick color, chains alternate cleanly!
  const atomRingIdx = new Int32Array(nAtoms).fill(-1);
  for (let ri = 0; ri < mol.rings.length; ri++) {
    for (const ai of mol.rings[ri].atoms) {
      if (atomRingIdx[ai] < 0) atomRingIdx[ai] = ri;
    }
  }
  const atomColorSlot = new Float32Array(nAtoms);
  for (let i = 0; i < nAtoms; i++) {
    const a = mol.atoms[i];
    const el = a.element;
    if (el === 'O' || el === 'S') {
      atomColorSlot[i] = 0.0; // Coral-red primary clay stick
    } else if (el === 'N' || el === 'P') {
      atomColorSlot[i] = 0.667; // Sky-cobalt secondary clay stick
    } else if (el === 'F' || el === 'Cl' || el === 'Br' || el === 'I') {
      atomColorSlot[i] = 1.0; // Pistachio-mint clay stick
    } else if (atomRingIdx[i] >= 0) {
      const rSlot = [0.333, 0.667, 1.0, 0.0][(atomRingIdx[i] + Math.floor(seed)) % 4];
      atomColorSlot[i] = rSlot;
    } else {
      // Backbone carbon clay stick grouped smoothly in 3-atom chunks so color zones look hand-pressed!
      const chunk = Math.floor(i / 3) + Math.floor(seed);
      atomColorSlot[i] = [0.333, 0.667, 1.0, 0.0][Math.abs(chunk) % 4];
    }
  }

  // Adaptive resolution so giant natural products stay super fast while hero molecules are silky smooth
  const heavyCount = cCount || 1;
  const ballLat = heavyCount > 90 ? 10 : heavyCount > 45 ? 12 : 16;
  const ballLon = heavyCount > 90 ? 16 : heavyCount > 45 ? 20 : 26;
  const coilSegs = heavyCount > 90 ? 10 : 14;

  // ---- A) Chemical Rings: Plump Thumb-Pressed Play-Doh Pancake Medallions! ----
  for (let ri = 0; ri < mol.rings.length; ri++) {
    const ring = mol.rings[ri];
    if (ring.atoms.length < 3 || ring.atoms.length > 8) continue;
    const pts = ring.atoms.map(atomPos);
    let rcx = 0, rcy = 0, rcz = 0;
    for (const p of pts) { rcx += p[0]; rcy += p[1]; rcz += p[2]; }
    const rc: V3 = [rcx / pts.length, rcy / pts.length, rcz / pts.length];

    // Best-fit ring plane normal (oriented toward camera so front thumbprint faces viewer)
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < pts.length; k++) {
      const a = vSub(pts[k], rc);
      const c2 = vSub(pts[(k + 1) % pts.length], rc);
      const cr = vCross(a, c2);
      nx += cr[0]; ny += cr[1]; nz += cr[2];
    }
    let rn: V3 = Math.hypot(nx, ny, nz) > 1e-4 ? vNorm([nx, ny, nz]) : camDir;
    if (vDot(rn, camDir) < 0) rn = vMul(rn, -1);

    let avgR = 0;
    for (const p of pts) avgR += vLen(vSub(p, rc));
    avgR /= pts.length;

    // Pick contrasting Play-Doh stick color for the ring medallion!
    const ringSlot = [0.333, 0.0, 0.667, 1.0][(ri + 1 + Math.floor(seed)) % 4];
    const medR = Math.max(0.85, avgR * 0.94) * scale;
    const medThick = Math.max(0.68, avgR * 0.56) * scale;

    addThumbPressedMedallion(b, rc, rn, medR, medThick, ringSlot, {
      seed: seed * 3.1 + ri * 17.3 + 5.0,
      entityIdx: 0,
      resIdx: ri,
      tVal: (ri + 0.5) / Math.max(1, mol.rings.length),
      ss: 1,
      elem: [0.5, 0, 0.5, 0],
      radSegs: heavyCount > 80 ? 18 : 26,
      rings: heavyCount > 80 ? 6 : 9,
      imprintDepth: impScale * 1.18,
    });
  }

  // ---- B) Bonds: Plump Hand-Rolled Play-Doh Sausages with Pinched Waists & Squished Collars! ----
  for (let bi = 0; bi < mol.bonds.length; bi++) {
    const bond = mol.bonds[bi];
    const a = mol.atoms[bond.a];
    const a2 = mol.atoms[bond.b];
    if (!showH && (a.element === 'H' || a2.element === 'H')) continue;
    const pA = atomPos(bond.a);
    const pB = atomPos(bond.b);
    const span = vLen(vSub(pB, pA));
    if (span < 0.2) continue;

    const dir = vNorm(vSub(pB, pA));
    const [bU] = basisFromDir(dir);
    // Subtle hand-curved bend along the clay sausage so it feels soft & handmade
    const bendAmt = (hash1(bi * 11.3 + seed) - 0.5) * 0.14 * span;
    const mid = vAdd(vLerp(pA, pB, 0.5), vMul(bU, bendAmt));
    const pts: V3[] = [];
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const om = 1 - u;
      pts.push([
        om * om * pA[0] + 2 * om * u * mid[0] + u * u * pB[0],
        om * om * pA[1] + 2 * om * u * mid[1] + u * u * pB[1],
        om * om * pA[2] + 2 * om * u * mid[2] + u * u * pB[2],
      ]);
    }
    const isHBond = a.element === 'H' || a2.element === 'H';
    const bondR = (isHBond ? 0.28 : bond.order >= 2 ? 0.52 : 0.46) * scale;
    const slot = atomColorSlot[bond.a];

    addClayCoil(b, pts, bondR, slot, {
      radSegs: coilSegs,
      seed: seed * 1.9 + bi * 5.7,
      entityIdx: a.componentIndex ?? 0,
      ss: a.role === 'ring' ? 1 : 0,
      elem: [0.5, 0, 0.5, a.atomicNumber / 100],
      pinchFreq: 1.0,
      pinchAmt: artOn ? 0.28 : 0.20,
      capEnds: false,
      flareEnds: 0.30,
    });

    // If two different Play-Doh colors meet across this bond, press a cute squished clay seam collar!
    if (!isHBond && Math.abs(atomColorSlot[bond.a] - atomColorSlot[bond.b]) > 0.1 && bi % 2 === 0) {
      const collarPos = vLerp(pA, pB, 0.56);
      addClayCollar(
        b,
        collarPos,
        dir,
        bondR * 0.90,
        bondR * 0.22,
        atomColorSlot[bond.b],
        seed + bi * 3.1,
        a.componentIndex ?? 0,
        0,
      );
    }
  }

  // ---- C) Atoms: Lumpy Hand-Rolled Play-Doh Balls with Natural Variety of Thumb Scoops & Finger Pinches! ----
  for (let i = 0; i < nAtoms; i++) {
    const a = mol.atoms[i];
    if (!showH && a.element === 'H') continue;
    const p = atomPos(i);
    const isH = a.element === 'H';
    const isHetero = a.element !== 'C' && a.element !== 'H';
    const isTerminal = deg[i] <= 1;

    // Plump hand-rolled Play-Doh balls
    const baseR = isH
      ? 0.38
      : isHetero
        ? (isTerminal ? 0.84 : 0.74)
        : (isTerminal ? 0.78 : atomRingIdx[i] >= 0 ? 0.60 : 0.68);
    const r = baseR * scale;

    // Natural varied human hand-press angles (avoid identical centered bullseyes on every ball!)
    const outDir = vLen(vSub(p, molCenter)) > 0.2 ? vNorm(vSub(p, molCenter)) : camDir;
    const sideJit = vMul(vCross(camDir, camUp), (hash1(i * 13.7 + seed) - 0.5) * 0.75);
    const upJit = vMul(camUp, (hash1(i * 29.3 + seed) - 0.5) * 0.65);
    const frontThumbDir = vNorm(vAdd(vAdd(vMul(camDir, 0.64), vMul(outDir, 0.56)), vAdd(sideJit, upJit)));
    const backThumbDir = vNorm(vAdd(vMul(camDir, -0.62), vMul(outDir, 0.52)));

    // Selective hero thumbprints (~45% of prominent/terminal lumps) so smooth palm-rolled lumps &
    // two-finger-pinched lumps contrast naturally with thumb-squeezed lumps!
    const stampHero = !isH && ((isTerminal && hash1(i * 7.1 + seed) > 0.30) || (isHetero && hash1(i * 11.3 + seed) > 0.45));
    const thumbDirs: V3[] = stampHero
      ? (isTerminal ? [frontThumbDir, backThumbDir] : [frontThumbDir])
      : [];

    // Two-finger squeeze flattening on balls without a front thumbprint (squeezed between thumb & forefinger!)
    const squeezeAxis = vNorm(vAdd(vCross(outDir, camUp), vMul(camDir, (hash1(i * 5.9 + seed) - 0.5) * 0.6)));
    const squeezeAmt = isH ? 0.04 : (!stampHero ? (artOn ? 0.32 : 0.24) : (artOn ? 0.16 : 0.10));

    addClayBall(b, p, r, atomColorSlot[i], {
      lat: isH ? 8 : ballLat,
      lon: isH ? 12 : ballLon,
      seed: seed * 2.3 + i * 9.1,
      entityIdx: a.componentIndex ?? 0,
      atomIdx: i,
      tVal: a.t,
      ss: ROLE_CODE[a.role] ?? 0,
      elem: [0.5, 0, 0.5, a.atomicNumber / 100],
      wobbleAmp: artOn ? 0.13 : 0.09,
      squeezeDir: squeezeAxis,
      squeezeAmt,
      thumbDirs,
      thumbScale: isTerminal ? 0.94 : 0.82,
      thumbDepth: r * (isTerminal ? 0.38 : 0.30) * impScale,
    });
  }

  return b.toMeshData();
}

// ============================================================================
// 2) PROTEINS, DNA, RNA & COMPLEXES: `buildMacroClay`
// ============================================================================

export function buildMacroClay(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData {
  const b = new ClayBuilder();
  const lodScale = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.14 : 1.0;
  const impScale = artOn ? 1.28 : 1.05;
  const camDir = vNorm(frameAxes[2]);
  const coilSegs = motifs.lod < 0.48 ? 10 : motifs.lod < 0.72 ? 13 : 16;

  // ---- 1) PROTEIN ALPHA-HELICES: Chunky Hand-Rolled Play-Doh Coils with Finger Pinches & 3D Thumbprints! ----
  for (let hi = 0; hi < motifs.helices.length; hi++) {
    const h = motifs.helices[hi];
    if (h.spine.length < 2) continue;
    const rawPts = h.spine.map((s) => s.pos);
    const subStep = motifs.lod < 0.5 ? 2 : 3;
    const smoothPts = subdivideCurve(rawPts, subStep);
    const helixR = 1.48 * lodScale * artMul;
    const colorSlot = [0.0, 0.333, 0.667, 1.0][(hi + h.entityIdx) % 4];
    const elem: [number, number, number, number] = [0.5, 1.0, 0.85, 0.2];

    // Stamp real 3D human thumbprint scoops on outward/front-facing turns of the helix!
    const thumbSpots: { idx: number; dir: V3; radU: number; radV: number; depth: number; seed: number }[] = [];
    const nS = smoothPts.length;
    const thumbStep = Math.max(4, Math.round(nS / Math.max(2, h.turns.length + 1)));
    for (let si = Math.floor(thumbStep * 0.5); si < nS - 2; si += thumbStep) {
      const p = smoothPts[si];
      const out = vSub(p, h.center);
      const outNorm = vLen(out) > 0.2 ? vNorm(out) : camDir;
      const pressDir = vNorm(vAdd(vMul(outNorm, 0.68), vMul(camDir, 0.50)));
      thumbSpots.push({
        idx: si,
        dir: pressDir,
        radU: helixR * 1.04,
        radV: helixR * 1.42,
        depth: helixR * 0.46 * impScale,
        seed: seed * 3.1 + hi * 17.9 + si * 2.3 + 3.0,
      });
    }

    addClayCoil(b, smoothPts, helixR, colorSlot, {
      radSegs: coilSegs,
      seed: seed + hi * 11.7,
      entityIdx: h.entityIdx,
      ss: 1,
      elem,
      pinchFreq: Math.max(2, h.turns.length * 1.6),
      pinchAmt: artOn ? 0.26 : 0.18,
      capEnds: true,
      thumbSpots,
    });
  }

  // ---- 2) PROTEIN BETA-STRANDS: Plump Buttery-Smooth Hand-Flattened Play-Doh Clay Straps + Thumbprint Dimples! ----
  for (let si = 0; si < motifs.strands.length; si++) {
    const st = motifs.strands[si];
    if (st.spine.length < 2) continue;
    const strandSlot = [0.667, 1.0, 0.333, 0.0][(si + st.entityIdx) % 4];
    const elem: [number, number, number, number] = [0.5, 1.0, 0.88, -0.1];
    addClayStrap(
      b,
      st.spine,
      1.42 * lodScale * artMul,
      0.76 * lodScale * artMul,
      strandSlot,
      {
        seed: seed * 2.1 + si * 13.7,
        entityIdx: st.entityIdx,
        elem,
        imprintDepth: impScale * 1.42,
        radSegs: motifs.lod < 0.5 ? 14 : 18,
      },
    );
  }

  // ---- 3) PROTEIN LOOPS: Plump Hand-Rolled Play-Doh Worms + Cute Pressed Clay Bead Joints! ----
  for (let li = 0; li < motifs.loops.length; li++) {
    const lp = motifs.loops[li];
    if (lp.spine.length < 2) continue;
    const rawPts = lp.spine.map((s) => s.pos);
    const faired = fairCurvePts(rawPts, 2);
    const smoothPts = subdivideCurve(faired, motifs.lod < 0.5 ? 2 : 3);
    const loopR = 0.90 * lodScale * artMul;
    const loopSlot = [0.333, 1.0, 0.0, 0.667][(li + lp.entityIdx) % 4];
    const elem: [number, number, number, number] = [0.5, 1.0, 0.65, -0.4];

    addClayCoil(b, smoothPts, loopR, loopSlot, {
      radSegs: Math.max(10, coilSegs - 2),
      seed: seed + li * 7.1,
      entityIdx: lp.entityIdx,
      ss: 0,
      elem,
      pinchFreq: Math.max(1.5, smoothPts.length * 0.16),
      pinchAmt: artOn ? 0.20 : 0.14,
      capEnds: true,
    });

    // Cute pinched Play-Doh bead joint at loop midpoints on longer loops
    if (smoothPts.length >= 8 && li % 2 === 0) {
      const midP = smoothPts[Math.floor(smoothPts.length * 0.5)];
      const beadSlot = [0.0, 0.667, 0.333, 1.0][(li + 2) % 4];
      addClayBall(b, midP, loopR * 1.32, beadSlot, {
        lat: 12,
        lon: 16,
        seed: seed + li * 19.3,
        entityIdx: lp.entityIdx,
        ss: 0,
        elem,
        thumbDirs: [camDir],
        thumbScale: 0.82,
        thumbDepth: loopR * 0.36 * impScale,
        tag: 3,
      });
    }
  }

  // ---- 4) DNA & RNA BACKBONE RAILS: Faired Thick Hand-Rolled Play-Doh Snakes with Finger Pinches & Thumbprints! ----
  const railBaseR = 1.44 * lodScale * artMul;
  const railSnaps: { raw: V3; smooth: V3 }[] = [];

  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const fairedPts = fairCurvePts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) {
      railSnaps.push({ raw: rawPts[i], smooth: fairedPts[i] });
    }
    const subStep = motifs.lod < 0.5 ? 2 : 3;
    const smoothPts = subdivideCurve(fairedPts, subStep);
    const railElem: [number, number, number, number] = [0.5, rail.isRna ? 3.0 : 2.0, 0.5, 0];

    // Compute rail centroid for outward thumbprints
    let rcx = 0, rcy = 0, rcz = 0;
    for (const p of smoothPts) { rcx += p[0]; rcy += p[1]; rcz += p[2]; }
    const railCtr: V3 = [rcx / smoothPts.length, rcy / smoothPts.length, rcz / smoothPts.length];

    // For single-strand long RNA (e.g. tRNA), segment into cheerful multi-color Play-Doh clay sections pressed together!
    const isLongSingleRna = rail.isRna && motifs.rails.length === 1 && smoothPts.length > 36;
    const segCount = isLongSingleRna ? 4 : 1;
    for (let seg = 0; seg < segCount; seg++) {
      const iStart = seg === 0 ? 0 : Math.max(0, Math.floor((seg / segCount) * smoothPts.length) - 1);
      const iEnd = seg === segCount - 1 ? smoothPts.length : Math.min(smoothPts.length, Math.floor(((seg + 1) / segCount) * smoothPts.length) + 1);
      const segPts = smoothPts.slice(iStart, iEnd);
      if (segPts.length < 2) continue;
      const railSlot = [0.667, 0.0, 0.333, 1.0][(ri + seg + rail.entityIdx) % 4];

      const thumbSpots: { idx: number; dir: V3; radU: number; radV: number; depth: number; seed: number }[] = [];
      const step = Math.max(4, Math.round(segPts.length / Math.max(3, Math.round((rail.spine.length / segCount) * 0.65))));
      for (let si = Math.floor(step * 0.5); si < segPts.length - 2; si += step) {
        const p = segPts[si];
        const out = vSub(p, railCtr);
        const outN = vLen(out) > 0.2 ? vNorm(out) : camDir;
        const pressDir = vNorm(vAdd(vMul(outN, 0.65), vMul(camDir, 0.55)));
        thumbSpots.push({
          idx: si,
          dir: pressDir,
          radU: railBaseR * 0.94,
          radV: railBaseR * 1.28,
          depth: railBaseR * 0.38 * impScale,
          seed: seed * 2.7 + ri * 23.1 + seg * 17.3 + si * 3.1 + 4.5,
        });
      }

      addClayCoil(b, segPts, railBaseR, railSlot, {
        radSegs: coilSegs,
        seed: seed + ri * 15.3 + seg * 9.7,
        entityIdx: rail.entityIdx,
        ss: 0,
        elem: railElem,
        pinchFreq: Math.max(3, (rail.spine.length / segCount) * 0.8),
        pinchAmt: artOn ? 0.24 : 0.16,
        capEnds: true,
        thumbSpots,
      });

      // Squished clay seam collar where two clay colors join along a multi-color RNA snake
      if (seg > 0 && segPts.length >= 2) {
        const tan = vNorm(vSub(segPts[1], segPts[0]));
        addClayCollar(b, segPts[0], tan, railBaseR * 0.92, railBaseR * 0.26, railSlot, seed + seg * 11.1, rail.entityIdx, 0, railElem);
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

  // ---- 5) DNA & RNA BASE-PAIR RUNGS: Continuous Solid Hand-Squished Twin Play-Doh Pillows (ZERO Gaps!) ----
  const bpStep = motifs.basePairs.length > 260 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const codeA = baseLetterCode(bp.oneLetter);
    const codeB = complementBaseCode(bp.oneLetter);
    const isRnaVal = bp.isRna ? 3.0 : 2.0;
    const tightScale = Math.min(1.0, Math.max(0.72, bp.length / 13.4)) * lodScale * artMul;
    const tVal = bi / Math.max(1, motifs.basePairs.length - 1);

    if (bp.isPaired) {
      const anchorA = snapToFairedRail(bp.pA);
      const anchorB = snapToFairedRail(bp.pB);
      const chord = vSub(anchorB, anchorA);
      const chordLen = Math.max(3.5, vLen(chord));
      const dir = vNorm(chord);
      // Dock cleanly inside BOTH backbone snakes (inset slightly so rounded caps never poke out the far side!)
      const railInset = Math.min(chordLen * 0.14, railBaseR * 0.42);
      const dockA = vAdd(anchorA, vMul(dir, railInset));
      const dockB = vSub(anchorB, vMul(dir, railInset));
      const midP = vLerp(dockA, dockB, 0.5);
      const halfSpan = chordLen * 0.5;
      const pillR = Math.max(0.95, Math.min(1.38, halfSpan * 0.26)) * tightScale;

      // Orient broad flat face of each clay pillow toward camera/groove so thumbprints are unmistakably clear
      let faceN = vNorm(bp.normal);
      if (Math.abs(vDot(faceN, dir)) > 0.78) {
        [faceN] = basisFromDir(dir);
      }
      if (vDot(faceN, camDir) < 0) faceN = vMul(faceN, -1);

      // Build Half A: continuous plump clay pillow from dockA all the way past midP (+overlap so they squish together!)
      const endA = vAdd(midP, vMul(dir, pillR * 0.16));
      const ptsA: V3[] = [];
      for (let s = 0; s <= 10; s++) ptsA.push(vLerp(dockA, endA, s / 10));
      addClayCoil(b, ptsA, pillR, codeA, {
        radSegs: motifs.lod < 0.5 ? 10 : 14,
        seed: seed * 1.7 + bi * 11.3,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, codeA, 0],
        // Plump cushioned profile: docked smoothly in rail -> swells into juicy clay pillow -> pinches at center join!
        radiusFn: (f) => {
          const swell = 0.74 + 0.54 * Math.sin(Math.min(1, f) * Math.PI);
          const centerPinch = f > 0.82 ? 1.0 - 0.24 * ((f - 0.82) / 0.18) : 1.0;
          return pillR * swell * centerPinch;
        },
        pinchFreq: 0,
        capEnds: true,
        thumbSpots: [{
          idx: 6,
          dir: faceN,
          radU: pillR * 1.18,
          radV: pillR * 1.52,
          depth: pillR * 0.46 * impScale,
          seed: seed * 2.1 + bi * 11.3 + 2.5,
        }],
      });

      // Build Half B: contrasting plump clay pillow from midP (-overlap) solidly into dockB!
      const startB = vSub(midP, vMul(dir, pillR * 0.16));
      const ptsB: V3[] = [];
      for (let s = 0; s <= 10; s++) ptsB.push(vLerp(startB, dockB, s / 10));
      addClayCoil(b, ptsB, pillR, codeB, {
        radSegs: motifs.lod < 0.5 ? 10 : 14,
        seed: seed * 2.3 + bi * 13.7,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, codeB, 0],
        radiusFn: (f) => {
          const swell = 0.74 + 0.54 * Math.sin(Math.min(1, f) * Math.PI);
          const centerPinch = f < 0.18 ? 1.0 - 0.24 * ((0.18 - f) / 0.18) : 1.0;
          return pillR * swell * centerPinch;
        },
        pinchFreq: 0,
        capEnds: true,
        thumbSpots: [{
          idx: 4,
          dir: faceN,
          radU: pillR * 1.18,
          radV: pillR * 1.52,
          depth: pillR * 0.46 * impScale,
          seed: seed * 2.9 + bi * 13.7 + 7.5,
        }],
      });
    } else {
      // Unpaired RNA/DNA loop base: plump thumb-squished clay paddle sticking cleanly out of the backbone snake!
      const anchorA = snapToFairedRail(bp.pA);
      const out = vSub(bp.pB, anchorA);
      const outLen = Math.max(3.2, Math.min(5.6, vLen(out)));
      const dir = vLen(out) > 0.2 ? vNorm(out) : camDir;
      const dockA = vAdd(anchorA, vMul(dir, Math.min(outLen * 0.16, railBaseR * 0.36)));
      const tipP = vAdd(anchorA, vMul(dir, outLen * 0.74));
      let faceN = vNorm(bp.normal);
      if (vDot(faceN, camDir) < 0) faceN = vMul(faceN, -1);

      const petalR = Math.min(1.48, outLen * 0.36) * tightScale;
      const stemPts: V3[] = [];
      for (let s = 0; s <= 6; s++) stemPts.push(vLerp(dockA, tipP, s / 6));
      addClayCoil(b, stemPts, petalR * 0.62, codeA, {
        radSegs: 10,
        seed: seed + bi * 4.3,
        entityIdx: bp.entityIdx,
        ss: 2,
        elem: [0.5, isRnaVal, codeA, 0],
        radiusFn: (f) => petalR * (0.58 + 0.48 * f),
        capEnds: true,
      });
      addThumbPressedMedallion(b, tipP, faceN, petalR, petalR * 0.96, codeA, {
        seed: seed * 1.9 + bi * 17.1 + 3.0,
        entityIdx: bp.entityIdx,
        resIdx: bi,
        tVal,
        ss: 2,
        elem: [0.5, isRnaVal, codeA, 0],
        radSegs: motifs.lod < 0.5 ? 14 : 18,
        rings: motifs.lod < 0.5 ? 5 : 6,
        imprintDepth: impScale * 1.24,
        aspect: 1.18,
      });
    }
  }

  return b.toMeshData();
}
