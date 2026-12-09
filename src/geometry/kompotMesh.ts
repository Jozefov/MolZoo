/**
 * Authentic Slavic Grandma's Kompót 3D Sculpture Engine ("Kompót" — Babičkin / Ukrainian-Slovak Kompót).
 *
 * Inspired by rows of sunlit 3-liter glass kompót jars packed with sour cherries & ruby syrup:
 *   - `ss = 0`: Bulbous 3-liter Slavic glass kompót jar bellies with local 3D coordinates packed
 *               into `aElem.xyz` so the fragment shader ray-marches real 3D refracted floating
 *               cherries, apricots or plums suspended inside glowing ruby syrup behind curved glass!
 *   - `ss = 4`: Thick clear green-tinted threaded glass jar necks with raised screw-ridge collars
 *   - `ss = 3`: Iconic crimped red-and-gold striped Slavic tin canning lids (zaváracie viečka)
 *               with real 3D 28-flute corrugated crimped rims & stamped vintage sunburst tops
 *   - `ss = 1`: Real 3D plump glossy sour cherries (with dimpled stem-pits) clustered along
 *               connecting syrup conduits & perched on open branch tips
 *   - `ss = 2`: Glistening ruby-syrup glass conduits linking the jars along the molecular skeleton
 *   - `ss = 5`: Curved woody cherry stems & fresh glossy green orchard cherry leaves
 *   - `ss = 6`: Sparkling trapped clear air bubbles & syrup droplets
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface KompotOptions {
  /** Maximum number of upright 3-liter glass kompót jars along rings & hubs (default auto-scaled). */
  jars?: number;
  /** Scale multiplier for jars & fruit clusters (default 1.0). */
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

function basisFrom(dir: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

export function buildKompotMesh(mol: Molecule, options: KompotOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const scGlobal = options.scale ?? 1.0;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  const nbrs: number[][] = Array.from({ length: mol.atoms.length }, () => []);
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    nbrs[b.a].push(b.b);
    nbrs[b.b].push(b.a);
  }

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

  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, aux: number, comp: number, atomIdx: number,
    localCoord: [number, number, number, number] = [0.75, 0.12, 0.18, 1.0],
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, aux, uVal, vVal);
    EL.push(localCoord[0], localCoord[1], localCoord[2], localCoord[3]);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  const recomputeNormals = (vStart: number, vCount: number, triStart: number, ringCount = 0, stride = 0) => {
    const acc = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - vStart;
        if (li >= 0 && li < vCount) {
          acc[3 * li] += cx; acc[3 * li + 1] += cy; acc[3 * li + 2] += cz;
        }
      }
    }
    if (ringCount > 0 && stride > 1) {
      const segs = stride - 1;
      for (let ri = 0; ri < ringCount; ri++) {
        const iA = ri * stride, iB = ri * stride + segs;
        for (let c = 0; c < 3; c++) {
          const s = acc[3 * iA + c] + acc[3 * iB + c];
          acc[3 * iA + c] = acc[3 * iB + c] = s;
        }
      }
    }
    for (let li = 0; li < vCount; li++) {
      const l = Math.hypot(acc[3 * li], acc[3 * li + 1], acc[3 * li + 2]);
      if (l > 1e-6) {
        N[3 * (vStart + li)] = acc[3 * li] / l;
        N[3 * (vStart + li) + 1] = acc[3 * li + 1] / l;
        N[3 * (vStart + li) + 2] = acc[3 * li + 2] / l;
      }
    }
  };

  let pieceCursor = 1;

  /**
   * Build an authentic upright 3-liter Slavic Glass Kompót Jar (`ss = 0` glass belly with
   * ray-traced interior cherries, `ss = 4` thick pale-green threaded glass neck, `ss = 3`
   * iconic 28-flute crimped red-and-gold striped tin canning lid!).
   */
  const addKompotJar = (center: V, radius: number, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    // Stand proudly upright along `viewY` with a tiny playful hand-placed tilt (like Babka's carpet lineup!)
    const tiltX = (hash(pid * 29 + seed) - 0.5) * 0.16;
    const tiltZ = (hash(pid * 41 + seed) - 0.5) * 0.14;
    const jUp = norm(add(add(viewY, mul(viewX, tiltX)), mul(viewZ, tiltZ)));
    const jX = norm(cross(jUp, viewZ));
    const jZ = norm(cross(jX, jUp));
    const H = radius * 1.48; // Authentic chubby 3L jar proportion!

    // 1. BULBOUS GLASS JAR BELLY (`ss = 0`, normalized local coordinates in `aElem.xyz` for interior cherry ray-marching!)
    //    Profile: (yFrac in [-1..+0.78], rFrac)
    const bellyProf: [number, number][] = [
      [-1.00, 0.02], [-0.98, 0.58], [-0.90, 0.80], [-0.74, 0.94],
      [-0.45, 1.00], [-0.10, 1.01], [0.22, 0.98], [0.46, 0.88],
      [0.64, 0.72], [0.76, 0.58],
    ];
    const segs = 28;
    const stride = segs + 1;
    const bStart = P.length / 3;
    const bTriStart = IDX.length;
    for (let ri = 0; ri < bellyProf.length; ri++) {
      const [yf, rf] = bellyProf[ri];
      const uH = (yf + 1.0) / 1.76; // 0 = bottom glass, 1 = jar shoulder
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const radial = add(mul(jX, ca), mul(jZ, sa));
        // Horizontal tangent around the jar (used directly by GLSL to build exact jar-local refraction frame!)
        const tan = norm(add(mul(jX, -sa), mul(jZ, ca)));
        const pos = add(add(center, mul(jUp, yf * H)), mul(radial, rf * radius));
        // Store normalized jar-local 3D point (lx, ly, lz) in EL so GLSL ray-marches floating cherries inside!
        const localPt: [number, number, number, number] = [ca * rf, yf, sa * rf, pid % 19];
        pushV(pos, radial, tan, 0, uH, jj / segs, pid, (1 - uH) * 0.25, 0, comp, atomIdx, localPt);
      }
    }
    for (let ri = 0; ri < bellyProf.length - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = bStart + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    recomputeNormals(bStart, bellyProf.length * stride, bTriStart, bellyProf.length, stride);

    // 2. THICK PALE-GREEN THREADED SODA-LIME GLASS NECK (`ss = 4`)
    const neckProf: [number, number][] = [
      [0.75, 0.58], [0.80, 0.62], [0.84, 0.57], [0.89, 0.63], [0.93, 0.58], [0.97, 0.62],
    ];
    const nStart = P.length / 3;
    const nTriStart = IDX.length;
    for (let ri = 0; ri < neckProf.length; ri++) {
      const [yf, rf] = neckProf[ri];
      const uN = ri / (neckProf.length - 1);
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const radial = add(mul(jX, ca), mul(jZ, sa));
        const tan = norm(add(mul(jX, -sa), mul(jZ, ca)));
        const pos = add(add(center, mul(jUp, yf * H)), mul(radial, rf * radius));
        pushV(pos, radial, tan, 4, uN, jj / segs, pid, 0.14, 0, comp, atomIdx);
      }
    }
    for (let ri = 0; ri < neckProf.length - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = nStart + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    recomputeNormals(nStart, neckProf.length * stride, nTriStart, neckProf.length, stride);

    // 3. ICONIC CRIMPED RED-AND-GOLD STRIPED TIN CANNING LID ("Zaváracie viečko", `ss = 3`)!
    //    Real 3D 28-flute corrugated crimped skirt + rolled bead + flat vintage-stamped top!
    const lidSegs = 56; // 2 vertices per crimp flute -> 28 razor-crisp red/gold crimps!
    const lStride = lidSegs + 1;
    const lidProf: { y: number; r: number; crimp: number; part: number }[] = [
      { y: 0.92, r: 0.65, crimp: 0.045, part: 0.0 }, // lower flared crimp edge
      { y: 0.97, r: 0.69, crimp: 0.048, part: 0.25 }, // crimped skirt belly
      { y: 1.03, r: 0.67, crimp: 0.036, part: 0.50 }, // upper rolled bead
      { y: 1.06, r: 0.62, crimp: 0.008, part: 0.72 }, // lid shoulder rim
      { y: 1.05, r: 0.54, crimp: 0.0, part: 0.84 },   // recessed top step
      { y: 1.065, r: 0.28, crimp: 0.0, part: 0.94 },  // gently domed tin center
      { y: 1.07, r: 0.01, crimp: 0.0, part: 1.00 },   // center pole
    ];
    const lStart = P.length / 3;
    const lTriStart = IDX.length;
    const lidPid = pieceCursor++;
    for (let ri = 0; ri < lidProf.length; ri++) {
      const lp = lidProf[ri];
      for (let j = 0; j <= lidSegs; j++) {
        const jj = j % lidSegs;
        const ang = (jj / lidSegs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const flute = Math.sin(ang * 28.0);
        const rCur = (lp.r + lp.crimp * flute) * radius;
        const radial = add(mul(jX, ca), mul(jZ, sa));
        const tan = norm(add(mul(jX, -sa), mul(jZ, ca)));
        const pos = add(add(center, mul(jUp, lp.y * H)), mul(radial, rCur));
        const nHint = lp.part > 0.70 ? jUp : radial;
        // aux = 0 on crimped striped skirt, 1 on stamped flat top!
        pushV(pos, nHint, tan, 3, lp.part, jj / lidSegs, lidPid, lp.part < 0.5 ? 0.14 - flute * 0.10 : 0.05, lp.part > 0.70 ? 1.0 : 0.0, comp, atomIdx);
      }
    }
    for (let ri = 0; ri < lidProf.length - 1; ri++) {
      for (let j = 0; j < lidSegs; j++) {
        const a0 = lStart + ri * lStride + j;
        IDX.push(a0, a0 + 1, a0 + lStride, a0 + 1, a0 + lStride + 1, a0 + lStride);
      }
    }
    recomputeNormals(lStart, lidProf.length * lStride, lTriStart, lidProf.length, lStride);
  };

  /** Plump glossy 3D sour cherry (`ss = 1`) with dimpled top stem-pit + curved stem & fresh green leaf (`ss = 5`)! */
  const addCherry = (center: V, radius: number, upDir: V, withStem: boolean, withLeaf: boolean, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    const [uAx, vAx, wAx] = basisFrom(upDir);
    const LA = 10, LO = 14;
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const shadeVar = hash(pid * 37 + seed);
    for (let i = 0; i <= LA; i++) {
      const f = i / LA; // 0 = bottom plump curve, 1 = dimpled top stem pit
      const phi = f * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      // Iconic heart-dimpled sour cherry silhouette!
      const dimple = f > 0.72 ? Math.pow((f - 0.72) / 0.28, 2) * 0.28 : 0;
      const heartSwell = 1 + 0.08 * Math.sin(f * Math.PI);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(
          add(center, mul(radial, radius * sp * heartSwell)),
          mul(wAx, (-cp - dimple) * radius * 0.94),
        );
        const nrm = norm(add(mul(radial, sp), mul(wAx, -cp)));
        pushV(pos, nrm, wAx, 1, f, j / LO, pid, dimple * 2.2, shadeVar, comp, atomIdx);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);

    // Graceful curved cherry stem (`ss = 5`, aux = 0)
    if (withStem) {
      const sPts: V[] = [];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const p = add(
          add(center, mul(wAx, radius * (0.68 + t * 1.45))),
          mul(uAx, t * t * radius * 0.75),
        );
        sPts.push(p);
      }
      const stBase = P.length / 3;
      const stSegs = 6, stStride = stSegs + 1;
      for (let ri = 0; ri < sPts.length; ri++) {
        const tan = norm(sub(sPts[Math.min(sPts.length - 1, ri + 1)], sPts[Math.max(0, ri - 1)]));
        const [su, sv] = basisFrom(tan);
        const sr = radius * (0.075 - 0.02 * (ri / 6));
        for (let j = 0; j <= stSegs; j++) {
          const ang = (j / stSegs) * Math.PI * 2;
          const radial = add(mul(su, Math.cos(ang)), mul(sv, Math.sin(ang)));
          pushV(add(sPts[ri], mul(radial, sr)), radial, tan, 5, ri / 6, j / stSegs, pid, 0.20, 0.0, comp, atomIdx);
        }
      }
      for (let ri = 0; ri < sPts.length - 1; ri++) for (let j = 0; j < stSegs; j++) {
        const a0 = stBase + ri * stStride + j;
        IDX.push(a0, a0 + 1, a0 + stStride, a0 + 1, a0 + stStride + 1, a0 + stStride);
      }

      // Fresh dark-green cherry leaf sprouting near top of stem (`ss = 5`, aux = 1.0)!
      if (withLeaf) {
        const lOrig = sPts[5];
        const lDir = norm(add(mul(uAx, 0.82), mul(vAx, 0.45)));
        const lSide = norm(cross(lDir, wAx));
        const lUp = norm(cross(lSide, lDir));
        const lLen = radius * 1.65, lWid = radius * 0.85;
        for (const sgn of [1, -1]) {
          const lb = P.length / 3;
          const p0 = lOrig;
          const p1 = add(add(lOrig, mul(lDir, lLen * 0.45)), add(mul(lSide, -lWid * 0.5), mul(lUp, lWid * 0.14)));
          const p2 = add(add(lOrig, mul(lDir, lLen * 0.45)), mul(lUp, lWid * 0.04));
          const p3 = add(add(lOrig, mul(lDir, lLen * 0.45)), add(mul(lSide, lWid * 0.5), mul(lUp, lWid * 0.14)));
          const p4 = add(add(lOrig, mul(lDir, lLen)), mul(lUp, -lLen * 0.12));
          const nl = mul(lUp, sgn);
          pushV(p0, nl, lDir, 5, 0.0, 0.5, pid, 0.30, 1.0, comp, atomIdx);
          pushV(p1, nl, lDir, 5, 0.45, 0.0, pid, 0.12, 1.0, comp, atomIdx);
          pushV(p2, nl, lDir, 5, 0.45, 0.5, pid, 0.22, 1.0, comp, atomIdx);
          pushV(p3, nl, lDir, 5, 0.45, 1.0, pid, 0.12, 1.0, comp, atomIdx);
          pushV(p4, nl, lDir, 5, 1.0, 0.5, pid, 0.05, 1.0, comp, atomIdx);
          if (sgn > 0) IDX.push(lb, lb + 1, lb + 2, lb, lb + 2, lb + 3, lb + 1, lb + 4, lb + 2, lb + 2, lb + 4, lb + 3);
          else IDX.push(lb, lb + 2, lb + 1, lb, lb + 3, lb + 2, lb + 1, lb + 2, lb + 4, lb + 2, lb + 3, lb + 4);
        }
      }
    }
  };

  /** Sparkling clear syrup droplet / air bubble (`ss = 6`). */
  const addBubble = (center: V, radius: number, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    const LA = 6, LO = 10;
    const stride = LO + 1;
    const base = P.length / 3;
    for (let i = 0; i <= LA; i++) {
      const phi = (i / LA) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const ang = (j / LO) * Math.PI * 2;
        const nrm: V = [Math.cos(ang) * sp, -cp, Math.sin(ang) * sp];
        pushV(add(center, mul(nrm, radius)), nrm, [1, 0, 0], 6, i / LA, j / LO, pid, 0.0, 0, comp, atomIdx);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  // =========================================================================
  // 1. GLISTENING RUBY-SYRUP GLASS CONDUITS ALONG MOLECULAR FLOW TRAILS (`ss = 2`)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  trails.forEach((trail) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      addKompotJar(posOf(trail.atoms[0]), 0.92 * scGlobal, comp, trail.atoms[0]);
      return;
    }

    const ctrl = trail.atoms.map(posOf);
    const nSegs = trail.closed ? nAt : nAt - 1;
    const SUB = 5;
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

    const segs = 12;
    const stride = segs + 1;
    const ringCount = trail.closed ? spine.length + 1 : spine.length;
    const base = P.length / 3;
    const triStart = IDX.length;
    let [uAx, vAx] = basisFrom(sub(spine[1], spine[0]));
    for (let ri = 0; ri < ringCount; ri++) {
      const si = ri % spine.length;
      const f = si / Math.max(1, spine.length - 1);
      const prev = trail.closed ? spine[(si - 1 + spine.length) % spine.length] : spine[Math.max(0, si - 1)];
      const nxt = trail.closed ? spine[(si + 1) % spine.length] : spine[Math.min(spine.length - 1, si + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      // Sleek undulating glossy ruby-syrup glass conduit
      const rad = (0.21 + 0.03 * Math.sin(f * Math.PI * 10 + pid)) * scGlobal;
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        pushV(add(spine[si], mul(radial, rad)), radial, tan, 2, f * spine.length * 0.2, jj / segs, pid, 0.12, 0, comp, trail.atoms[0]);
      }
    }
    for (let ri = 0; ri < ringCount - 1; ri++) for (let j = 0; j < segs; j++) {
      const a0 = base + ri * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(base, ringCount * stride, triStart, ringCount, stride);
  });

  // =========================================================================
  // 2. UPRIGHT 3-LITER SLAVIC GLASS KOMPÓT JARS AT RINGS & MAJOR HUBS!
  //    Packed with ray-traced floating cherries & topped with red-and-gold striped lids!
  // =========================================================================
  const jarLimit = options.jars ?? Math.min(8, Math.max(3, Math.round(mol.heavyAtomCount * 0.14)));
  const jarCenters: V[] = [];

  // Ring centers make natural grand jar pedestals!
  for (const ring of mol.rings) {
    if (jarCenters.length >= jarLimit) break;
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3 || rAt.length > 8) continue;
    let ctr: V = [0, 0, 0];
    for (const ai of rAt) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAt.length);
    if (jarCenters.some((q) => len(sub(q, ctr)) < 2.65)) continue;
    jarCenters.push(ctr);
    const jRad = (0.98 + 0.16 * hash(jarCenters.length * 37 + seed)) * scGlobal;
    addKompotJar(ctr, jRad, mol.atoms[rAt[0]].componentIndex, rAt[0]);
  }

  // Prominent heteroatom / branch hubs also get upright kompót jars if well-spaced!
  const hubCands = mol.atoms
    .filter((a) => visible[a.index])
    .map((a) => ({ atom: a, p: posOf(a.index), sc: (nbrs[a.index].length >= 3 ? 2 : 0) + (a.element !== 'C' ? 1.2 : 0) + hash(a.index * 53 + seed) }))
    .sort((a, b) => b.sc - a.sc);

  for (const cand of hubCands) {
    if (jarCenters.length >= jarLimit) break;
    if (jarCenters.some((q) => len(sub(q, cand.p)) < 2.95)) continue;
    jarCenters.push(cand.p);
    const jRad = (0.86 + 0.16 * hash(cand.atom.index * 47 + seed)) * scGlobal;
    addKompotJar(cand.p, jRad, cand.atom.componentIndex, cand.atom.index);
  }

  // =========================================================================
  // 3. PLUMP GLOSSY 3D SOUR CHERRIES (WITH STEMS & GREEN LEAVES) + SYRUP BUBBLES!
  //    Populating open chains, branch tips & tumbling gracefully beside the jars!
  // =========================================================================
  const cherryPts: V[] = [];
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    if (jarCenters.some((q) => len(sub(q, p)) < 1.25)) continue;
    if (cherryPts.some((q) => len(sub(q, p)) < 0.92)) continue;
    const deg = nbrs[a.index].length;
    if (deg !== 1 && hash(a.index * 71 + seed) < 0.35) continue;
    cherryPts.push(p);
    const rCh = (deg === 1 ? 0.44 : 0.38) * (0.88 + 0.26 * hash(a.index * 23 + seed)) * scGlobal;
    const upTilt = norm(add(viewY, [(hash(a.index * 13 + seed) - 0.5) * 0.65, 0.25, (hash(a.index * 29 + seed) - 0.5) * 0.65]));
    addCherry(p, rCh, upTilt, deg === 1 || hash(a.index * 43 + seed) > 0.55, deg === 1 && hash(a.index * 59 + seed) > 0.38, a.componentIndex, a.index);

    // Pair a tiny sparkling syrup bubble next to some cherries!
    if (hash(a.index * 89 + seed) > 0.62) {
      const bOff: V = [(hash(a.index * 11) - 0.5) * 0.7, 0.45 + 0.35 * hash(a.index * 17), 0.35];
      addBubble(add(p, bOff), (0.09 + 0.06 * hash(a.index * 31)) * scGlobal, a.componentIndex, a.index);
    }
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
