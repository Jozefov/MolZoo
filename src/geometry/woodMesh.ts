/**
 * Photorealistic Gnarled Driftwood & Hand-Carved Timber Sculpture ("Carved Wood").
 *
 * Crafted for Cinema4D / Megascans weathered-wood & sculpture realism (zero smooth clay tubes or spiky needles!):
 *   - `ss = 0`: High-resolution deeply fissured ancient oak bark limbs with irregular bark plates,
 *               longitudinal drying checks, exposed hand-carved heartwood ridges & natural forked
 *               blunt/splintered gnarled bonsai branches
 *   - `ss = 1`: Exposed saw-cut timber cross-sections with concentric annual rings, radial medullary rays & drying cracks
 *   - `ss = 2`: Ultra-thin translucent freshly-planed carpenter wood-shaving curls spiraling off carved ridges
 *   - `ss = 3`: High-res ruffled Trametes turkey-tail woody bracket fungi fanning from bark crevices
 *   - `ss = 4`: Sparse micro-tufts of velvety dark bark-crevice moss & pale lichen tucked into deep forks
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface WoodOptions {
  /** Base limb radius in Å (default 0.44). */
  limbRadius?: number;
  /** Number of gnarled forked bonsai branches & broken snags protruding outward (default 34). */
  twigs?: number;
  /** Number of curling carpenter wood shavings (default 14). */
  shavings?: number;
  /** Number of tiered woody shelf-bracket mushroom clusters (default 12). */
  fungi?: number;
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

/** Deterministic craggy broken oak-bark plate profile with transverse bark plate breaks (zero smooth parallel churro flutes!). */
function barkPlate(ang: number, along: number, pid: number): number {
  const plateBreak = Math.sin(along * 4.8 + Math.cos(ang * 3 + pid) * 2.4);
  const a1 = Math.sin(ang * 7 + along * 1.4 + plateBreak * 0.7 + pid * 1.7);
  const a2 = Math.cos(ang * 13 - along * 5.2 + pid * 3.1);
  const a3 = Math.sin(ang * 19 + along * 9.5 - pid * 0.9);
  const raw = 0.44 * a1 + 0.34 * a2 + 0.22 * a3;
  // Jagged bark plates separated by deep sharp fissures + occasional transverse bark cracks!
  const plate = raw > -0.10 ? 0.28 + 0.72 * Math.tanh((raw + 0.10) * 2.1) : -1.0 + 0.55 * (raw + 1.0);
  const crossCrack = plateBreak < -0.72 ? -0.35 : 0;
  return Math.max(-1, plate + crossCrack);
}

export function buildWoodMesh(mol: Molecule, options: WoodOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const limbR0 = options.limbRadius ?? 0.44;
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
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

  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, aux: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, aux, uVal, vVal);
    EL.push(0.45, 0.30, 0.18, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Recompute smooth true 3D normals over a submesh range (optionally sewing periodic seam). */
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

  /**
   * High-resolution deeply fissured oak-bark & hand-carved driftwood limb (`ss = 0`):
   *   - Irregular flat-topped bark plates & sharp longitudinal fissures (not smooth clay!)
   *   - Exposed pale hand-carved chisel gouge flats (`aux = 1`) on selected timber crests
   *   - Authentic saw-cut end-grain caps (`ss = 1`) OR jagged lightning-split wood shards!
   */
  const addBarkLimb = (
    pts: V[],
    rStart: number,
    rEnd: number,
    segs: number,
    closed: boolean,
    endStyle: 'sawcut' | 'splinter' | 'blunt',
    pieceId: number,
    comp: number,
    atomIdx: number,
    furrowDepth = 0.24,
    allowCarvedFlats = false,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    const stride = segs + 1;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    const ringCount = closed ? M + 1 : M;
    const twistRate = (hash(pieceId * 17 + seed) - 0.5) * 3.8;
    const carvePhase = hash(pieceId * 43 + seed) * Math.PI * 2;
    const ringCenters: V[] = [];
    const ringTans: V[] = [];
    const ringUs: V[] = [];
    const ringVs: V[] = [];
    const ringRads: number[] = [];

    for (let ri = 0; ri < ringCount; ri++) {
      const si = ri % M;
      const f = si / Math.max(1, M - 1);
      const prev = closed ? pts[(si - 1 + M) % M] : pts[Math.max(0, si - 1)];
      const nxt = closed ? pts[(si + 1) % M] : pts[Math.min(M - 1, si + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }

      // Organic gnarly timber swell, collar flare at base & burl knots
      const baseFlare = !closed ? Math.pow(1 - f, 3.0) * 0.28 : 0;
      const knot = 1 + 0.14 * Math.sin(f * Math.PI * 5 + pieceId * 1.7) + 0.09 * Math.cos(f * Math.PI * 11 - pieceId) + baseFlare;
      let r = (rStart * (1 - f) + rEnd * f) * knot;
      if (!closed && endStyle === 'blunt' && si === M - 1) r = Math.max(0.032, rEnd * 0.62);

      ringCenters.push(pts[si]);
      ringTans.push(tan);
      ringUs.push(uAx);
      ringVs.push(vAx);
      ringRads.push(r);

      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const spiralAng = ang + f * twistRate;
        const bp = barkPlate(spiralAng, f * Math.max(4, M * 0.32), pieceId);

        // Occasional smooth chisel-carved exposed heartwood strip along the limb face!
        const carvedMask = allowCarvedFlats
          ? Math.max(0, Math.sin(ang - carvePhase) - 0.68) / 0.32 * Math.sin(f * Math.PI)
          : 0;
        const carved = Math.min(1, carvedMask * 1.6);
        const effFurrow = furrowDepth * (1 - carved * 0.90);
        const barkRad = r * (1 + effFurrow * bp - carved * 0.10);

        let splinterPush = 0;
        if (!closed && endStyle === 'splinter' && si >= M - 2) {
          const tipFac = si === M - 1 ? 1.0 : 0.35;
          const shard = ((jj % 4 === 0 ? 1.0 : jj % 2 === 0 ? 0.25 : -0.35) + (hash(pieceId * 31 + jj) - 0.5) * 0.4) * rEnd * 1.45 * tipFac;
          splinterPush = shard;
        }
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(add(pts[si], mul(radial, barkRad)), mul(tan, splinterPush));
        // Deep near-black crevice occlusion inside bark cracks, bright clean surface on carved flats!
        const barkAO = Math.min(0.96, Math.max(0.04, (0.50 - 0.50 * bp) * (1 - carved * 0.80)));
        pushV(pos, radial, tan, 0, f * Math.max(1, M * 0.14), jj / segs, pieceId, barkAO, carved, comp, atomIdx);
      }
    }

    const triStart = IDX.length;
    for (let ri = 0; ri < ringCount - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    recomputeNormals(base, ringCount * stride, triStart, ringCount, stride);

    // Saw-cut or blunt broken timber cross-section cap (`ss = 1`) showing pale heartwood & annual rings!
    if (!closed && (endStyle === 'sawcut' || endStyle === 'blunt')) {
      const addCutCap = (ri: number, flip: boolean) => {
        const ctr = ringCenters[ri];
        const capN = flip ? mul(ringTans[ri], -1) : ringTans[ri];
        const fU = ringUs[ri], fV = ringVs[ri];
        const rCap = ringRads[ri];
        const cVert = pushV(ctr, capN, fU, 1, 0.0, 0.0, pieceId, 0.12, 0, comp, atomIdx);
        const rimBase = P.length / 3;
        for (let j = 0; j <= segs; j++) {
          const jj = j % segs;
          const ang = (jj / segs) * Math.PI * 2;
          const f = ri === 0 ? 0 : 1;
          const bp = barkPlate(ang + f * twistRate, f * 3.5, pieceId);
          const radial = add(mul(fU, Math.cos(ang)), mul(fV, Math.sin(ang)));
          const pos = add(ctr, mul(radial, rCap * (1 + furrowDepth * bp)));
          pushV(pos, capN, fU, 1, 1.0, jj / segs, pieceId, 0.14, 0, comp, atomIdx);
        }
        for (let j = 0; j < segs; j++) {
          if (flip) IDX.push(cVert, rimBase + j + 1, rimBase + j);
          else IDX.push(cVert, rimBase + j, rimBase + j + 1);
        }
      };
      if (endStyle === 'sawcut') addCutCap(0, true);
      addCutCap(M - 1, false);
    }
  };

  /** Ultra-thin gracefully curling freshly-planed carpenter wood-shaving ribbon (`ss = 2`) with recomputed normals! */
  const addWoodShaving = (origin: V, dir: V, upHint: V, scale: number, pieceId: number, comp: number, atomIdx: number) => {
    const fwd = norm(dir);
    let side = cross(fwd, upHint);
    if (len(side) < 0.1) side = cross(fwd, [1, 0, 0]);
    side = norm(side);
    const up = norm(cross(side, fwd));
    const steps = 20;
    const width = 0.16 * scale;

    for (const faceS of [1, -1]) {
      const vStart = P.length / 3;
      const triStart = IDX.length;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const ang = f * Math.PI * 3.4;
        const spiralR = (0.38 - 0.25 * f) * scale;
        const spine = add(
          add(
            add(origin, mul(fwd, 0.08 * scale + Math.sin(ang) * spiralR)),
            mul(up, (1 - Math.cos(ang)) * spiralR * 0.90),
          ),
          mul(side, f * 0.26 * scale),
        );
        const radOut = norm(add(mul(fwd, Math.sin(ang)), mul(up, -Math.cos(ang))));
        const wCur = width * (0.28 + 0.72 * Math.sin(Math.pow(f, 0.55) * Math.PI * 0.92));
        const pL = add(spine, mul(side, -wCur * 0.5));
        const pR = add(spine, mul(side, wCur * 0.5));
        pushV(pL, mul(radOut, faceS), fwd, 2, f, 0, pieceId, (1 - f) * 0.28, 0, comp, atomIdx);
        pushV(pR, mul(radOut, faceS), fwd, 2, f, 1, pieceId, (1 - f) * 0.28, 0, comp, atomIdx);
      }
      for (let i = 0; i < steps; i++) {
        const r0 = vStart + i * 2;
        if (faceS > 0) IDX.push(r0, r0 + 1, r0 + 2, r0 + 1, r0 + 3, r0 + 2);
        else IDX.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
      }
      recomputeNormals(vStart, (steps + 1) * 2, triStart);
    }
  };

  /** High-res ruffled Trametes turkey-tail woody bracket fungus (`ss = 3`) with recomputed curved 3D normals! */
  const addBracketFungus = (origin: V, outDir: V, rad: number, pieceId: number, comp: number, atomIdx: number) => {
    const up = viewY;
    let out = sub(outDir, mul(up, dot(outDir, up)));
    if (len(out) < 0.15) out = [1, 0, 0];
    out = norm(out);
    const side = norm(cross(up, out));
    const nAng = 16;
    const nRad = 6;
    const thick = 0.055 * rad;

    for (const sideS of [1, -1]) {
      const vStart = P.length / 3;
      const triStart = IDX.length;
      for (let ir = 0; ir <= nRad; ir++) {
        const rf = ir / nRad;
        for (let ia = 0; ia <= nAng; ia++) {
          const af = ia / nAng;
          const ang = (af - 0.5) * Math.PI * 1.18;
          const dir = add(mul(out, Math.cos(ang)), mul(side, Math.sin(ang)));
          const scallop = 0.86 + 0.14 * Math.sin(af * Math.PI * 6 + pieceId) + 0.06 * Math.cos(af * Math.PI * 11);
          const dist = rad * rf * scallop;
          const wave = rf * rf * 0.16 * rad * Math.sin(af * Math.PI * 5 + pieceId) - rf * rf * 0.06 * rad;
          const p = add(add(origin, mul(dir, dist)), mul(up, wave + sideS * thick * (1 - 0.72 * rf)));
          const ao = sideS < 0 ? 0.72 : (1 - rf) * 0.45;
          pushV(p, mul(up, sideS), dir, 3, rf, af, pieceId, ao, sideS > 0 ? 1 : 0, comp, atomIdx);
        }
      }
      const stride = nAng + 1;
      for (let ir = 0; ir < nRad; ir++) {
        for (let ia = 0; ia < nAng; ia++) {
          const a0 = vStart + ir * stride + ia;
          if (sideS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
      recomputeNormals(vStart, (nRad + 1) * stride, triStart);
    }
  };

  /** Tiny delicate velvet bark-crevice moss & pale lichen micro-tuft (`ss = 4`) tucked into gnarled forks! */
  const addBarkMossCrevice = (origin: V, outDir: V, pieceId: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(outDir);
    const tone = hash(pieceId * 37 + seed);
    for (let k = 0; k < 14; k++) {
      const ang = (k / 14) * Math.PI * 2 + hash(pieceId * 19 + k);
      const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const root = add(origin, mul(rad, 0.14 * Math.sqrt(hash(pieceId * 29 + k))));
      const grow = norm(add(mul(wAx, 0.65), mul(rad, 0.75)));
      const side = norm(cross(grow, wAx));
      const bLen = 0.10 + 0.10 * hash(pieceId * 41 + k);
      const bWid = 0.024;
      const tip = add(root, mul(grow, bLen));
      const b = P.length / 3;
      pushV(add(root, mul(side, -bWid)), wAx, grow, 4, 0, tone, pieceId, 0.72, tone, comp, atomIdx);
      pushV(add(root, mul(side, bWid)), wAx, grow, 4, 0, tone, pieceId, 0.72, tone, comp, atomIdx);
      pushV(tip, wAx, grow, 4, 1, tone, pieceId, 0.05, tone, comp, atomIdx);
      IDX.push(b, b + 1, b + 2, b, b + 2, b + 1);
    }
  };

  // =========================================================================
  // 1. HIGH-RES GNARLED FISSURED OAK BARK & CARVED TIMBER LIMBS (`ss = 0 & 1`)
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  let pieceCursor = 1;
  interface BranchAnchor { p: V; tan: V; comp: number; atomIdx: number }
  const anchors: BranchAnchor[] = [];

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      const a = mol.atoms[trail.atoms[0]];
      const c = posOf(a.index);
      const pts: V[] = [sub(c, mul(viewY, 0.55)), c, add(c, mul(viewY, 0.55))];
      addBarkLimb(pts, limbR0 * 1.15, limbR0 * 0.95, 20, false, 'sawcut', pid, comp, a.index, 0.24, true);
      return;
    }

    const ctrl = trail.atoms.map(posOf);
    const nSegs = trail.closed ? nAt : nAt - 1;
    const SUB = 9;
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

    for (let i = 1; i < spine.length - 1; i += 3) {
      const tan = norm(sub(spine[(i + 1) % spine.length], spine[(i - 1 + spine.length) % spine.length]));
      anchors.push({ p: spine[i], tan, comp, atomIdx: trail.atoms[Math.min(nAt - 1, Math.floor(i / SUB))] });
    }

    const isShort = !trail.closed && nAt === 2;
    const r0 = limbR0 * (isShort ? 0.80 : trail.closed ? 0.94 : 1.06);
    const r1 = limbR0 * (isShort ? 0.64 : trail.closed ? 0.94 : 0.78);
    const endStyle = hash(tIdx * 23 + seed) > 0.40 ? 'sawcut' : 'splinter';
    addBarkLimb(spine, r0, r1, 22, trail.closed, endStyle, pid, comp, trail.atoms[0], 0.22, true);
  });

  // =========================================================================
  // 2. CROOKED GNARLED BONSAI DEADWOOD BRANCHES & BROKEN SNAGS (ZERO NEEDLE SPIKES!)
  // =========================================================================
  const nTwigs = options.twigs ?? Math.min(36, Math.max(14, Math.round(mol.heavyAtomCount * 0.54)));
  const twigPts: V[] = [];
  for (let k = 0; k < nTwigs * 3 && twigPts.length < nTwigs && anchors.length > 0; k++) {
    const anc = anchors[Math.floor(hash(k * 37 + seed * 73) * anchors.length)];
    if (twigPts.some((q) => len(sub(q, anc.p)) < 1.08)) continue;
    twigPts.push(anc.p);

    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(k * 53 + seed) * Math.PI * 2;
    const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    // Organic 45° gnarled bonsai offshoot angle
    const dir0 = norm(add(add(mul(radial, 0.72), mul(anc.tan, 0.52)), mul(viewY, 0.28)));
    const [bu, bv] = basisFrom(dir0);
    const bLen = 0.85 + 1.10 * hash(k * 71 + seed);
    const rBase = 0.16 + 0.09 * hash(k * 83 + seed);
    const bend1 = (hash(k * 97 + seed) - 0.5) * 1.15;
    const bend2 = (hash(k * 107 + seed) - 0.5) * 1.15;

    const mainTwig: V[] = [];
    for (let i = 0; i <= 7; i++) {
      const f = i / 7;
      // Natural crooked gnarled bonsai wood bend!
      const kink = Math.sin(f * Math.PI * 2.4 + k) * 0.22 * bLen * f;
      mainTwig.push(
        add(
          add(add(anc.p, mul(dir0, -0.10 + f * bLen)), mul(bu, bend1 * f * f * bLen + kink)),
          mul(bv, bend2 * f * f * bLen),
        ),
      );
    }
    const tipStyle = hash(k * 113 + seed) > 0.55 ? 'splinter' : 'blunt';
    addBarkLimb(mainTwig, rBase, rBase * 0.36, 12, false, tipStyle, pid, anc.comp, anc.atomIdx, 0.20, false);

    // Forked secondary gnarled branchlet with blunt broken end (never a sharp needle!)
    const nSub = 1 + (hash(k * 127 + seed) > 0.48 ? 1 : 0);
    for (let s = 0; s < nSub; s++) {
      const startPt = mainTwig[3 + (s % 3)];
      const sAng = ang + (s === 0 ? 1.05 : -1.15) + (hash(k * 139 + s) - 0.5) * 0.5;
      const sDir = norm(add(add(mul(dir0, 0.52), mul(bu, Math.cos(sAng) * 0.82)), mul(bv, Math.sin(sAng) * 0.82)));
      const sLen = bLen * (0.42 + 0.26 * hash(k * 149 + s));
      const subTwig: V[] = [];
      for (let i = 0; i <= 5; i++) {
        const f = i / 5;
        subTwig.push(add(add(startPt, mul(sDir, f * sLen)), mul(viewY, 0.20 * f * f * sLen)));
      }
      addBarkLimb(subTwig, rBase * 0.54, rBase * 0.24, 9, false, 'blunt', pieceCursor++, anc.comp, anc.atomIdx, 0.16, false);
    }

    // Tuck velvet dark bark-crevice moss & pale lichen in ~45% of gnarled branch collars for forest macro realism!
    if (k % 2 === 0) {
      addBarkMossCrevice(add(anc.p, mul(radial, limbR0 * 0.86)), norm(add(radial, viewY)), pieceCursor++, anc.comp, anc.atomIdx);
    }
  }

  // =========================================================================
  // 3. SUBTLE TIGHTLY-TUCKED CARPENTER WOOD SHAVINGS (`ss = 2`)
  // =========================================================================
  const nShav = options.shavings ?? Math.min(7, Math.max(3, Math.round(mol.heavyAtomCount * 0.10)));
  for (let i = 0; i < nShav && anchors.length > 0; i++) {
    const anc = anchors[Math.floor(hash(i * 61 + seed * 131) * anchors.length)];
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(i * 43 + seed) * Math.PI * 2;
    const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    const orig = add(anc.p, mul(out, limbR0 * 0.78));
    addWoodShaving(orig, norm(add(anc.tan, mul(out, 0.45))), out, 0.56 + 0.24 * hash(i * 29 + seed), pieceCursor++, anc.comp, anc.atomIdx);
  }

  // =========================================================================
  // 4. PROMINENT PHOTOREALISTIC TRAMETES TURKEY-TAIL SHELF FUNGI (`ss = 3`)
  // =========================================================================
  const nFungi = options.fungi ?? Math.min(16, Math.max(6, Math.round(mol.heavyAtomCount * 0.26)));
  const fungiPts: V[] = [];
  for (let k = 0; k < nFungi * 4 && fungiPts.length < nFungi && anchors.length > 0; k++) {
    const anc = anchors[Math.floor(hash(k * 89 + seed * 157) * anchors.length)];
    if (fungiPts.some((q) => len(sub(q, anc.p)) < 1.45)) continue;
    fungiPts.push(anc.p);
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(k * 73 + seed) * Math.PI * 2;
    const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    const baseOrig = add(anc.p, mul(out, limbR0 * 0.74));
    const tiers = 2 + (hash(k * 91 + seed) > 0.30 ? 1 : 0);
    for (let t = 0; t < tiers; t++) {
      const shelfOrig = add(baseOrig, mul(viewY, (t - 0.5) * 0.22));
      const rad = (0.56 + 0.32 * hash(k * 31 + t)) * (1 - t * 0.15);
      addBracketFungus(shelfOrig, out, rad, pieceCursor++, anc.comp, anc.atomIdx);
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
