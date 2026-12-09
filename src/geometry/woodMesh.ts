/**
 * Real 3D Gnarled Driftwood & Branching Timber Sculpture Engine ("Carved Wood").
 *
 * Instead of painting wood wallpaper onto a smooth blob, this constructs an unmistakable
 * 3D wooden sculpture with physical structure growing OUT of the molecule:
 *   - `ss = 0`: Deeply furrowed, twisted gnarled bark limbs tracing the molecular flow trails
 *               + 35–55 branching wooden twigs & jagged snapped driftwood splinters jutting outward!
 *   - `ss = 1`: Exposed flat saw-cut timber log ends with true concentric annual tree rings!
 *   - `ss = 2`: Curling blond carpenter wood-shaving ribbons spiraling delicately off carved facets!
 *   - `ss = 3`: Tiered woody bracket fungi (Trametes turkey-tail shelf mushrooms) fanning off bark!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface WoodOptions {
  /** Base limb radius in Å (default 0.44). */
  limbRadius?: number;
  /** Number of branching gnarled driftwood twigs & splinters protruding outward (default 38). */
  twigs?: number;
  /** Number of curling carpenter wood shavings (default 14). */
  shavings?: number;
  /** Number of tiered woody shelf-bracket mushroom clusters (default 10). */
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
    pieceId: number, ao: number, comp: number, atomIdx: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, vVal, uVal, ss);
    EL.push(0.45, 0.30, 0.18, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /**
   * Build a deeply furrowed, twisted 3D gnarled tree-bark limb with real physical bark ridges,
   * knot bulges, recomputed 3D normals, AND optional flat saw-cut end-grain caps (`ss = 1`)
   * or jagged snapped driftwood splinter tips!
   */
  const addBarkLimb = (
    pts: V[],
    rStart: number,
    rEnd: number,
    segs: number,
    closed: boolean,
    endStyle: 'sawcut' | 'splinter' | 'taper',
    pieceId: number,
    comp: number,
    atomIdx: number,
    furrowDepth = 0.22,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    const stride = segs + 1;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    const ringCount = closed ? M + 1 : M;
    const twistRate = (hash(pieceId * 17 + seed) - 0.5) * 4.5;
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

      // Organic tree limb swell & gnarly knot nodes along the branch
      const knot = 1 + 0.14 * Math.sin(f * Math.PI * 5 + pieceId * 1.7) + 0.08 * Math.cos(f * Math.PI * 11 - pieceId);
      let r = (rStart * (1 - f) + rEnd * f) * knot;
      if (!closed && endStyle === 'taper' && si === M - 1) r = 0.014;

      ringCenters.push(pts[si]);
      ringTans.push(tan);
      ringUs.push(uAx);
      ringVs.push(vAx);
      ringRads.push(r);

      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const spiralAng = ang + f * twistRate;
        // Deep physical 3D longitudinal bark ridges & crevices!
        const groove1 = Math.sin(spiralAng * 6 + pieceId * 2.1);
        const groove2 = Math.cos(spiralAng * 11 - f * 4.0 + pieceId);
        const barkRidge = 1 + furrowDepth * (0.65 * groove1 + 0.35 * groove2);
        // Jagged snapped wood splinters at broken branch tips!
        let splinterPush = 0;
        if (!closed && endStyle === 'splinter' && si === M - 1) {
          const shard = (jj % 3 === 0 ? 1.0 : jj % 2 === 0 ? 0.35 : -0.35) * rStart * 1.35;
          splinterPush = shard;
        }
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(add(pts[si], mul(radial, r * barkRidge)), mul(tan, splinterPush));
        // Store deep bark groove shadow in ao so crevices darken naturally!
        const barkAO = Math.max(0, 0.5 - 0.5 * (0.65 * groove1 + 0.35 * groove2)) * 0.85;
        pushV(pos, radial, tan, 0, f, jj / segs, pieceId, barkAO, comp, atomIdx);
      }
    }

    const triStart = IDX.length;
    for (let ri = 0; ri < ringCount - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }

    // Recompute true crisp 3D normals across the furrowed bark geometry so sunlight rakes across every bark ridge!
    const vCount = ringCount * stride;
    const accN = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - base;
        accN[3 * li] += cx; accN[3 * li + 1] += cy; accN[3 * li + 2] += cz;
      }
    }
    for (let ri = 0; ri < ringCount; ri++) {
      const iA = ri * stride, iB = ri * stride + segs;
      for (let c = 0; c < 3; c++) {
        const s = accN[3 * iA + c] + accN[3 * iB + c];
        accN[3 * iA + c] = accN[3 * iB + c] = s;
      }
    }
    for (let li = 0; li < vCount; li++) {
      const l = Math.hypot(accN[3 * li], accN[3 * li + 1], accN[3 * li + 2]);
      if (l > 1e-6) {
        N[3 * (base + li)] = accN[3 * li] / l;
        N[3 * (base + li) + 1] = accN[3 * li + 1] / l;
        N[3 * (base + li) + 2] = accN[3 * li + 2] / l;
      }
    }

    // Exposed flat saw-cut timber cross-section cap (`ss = 1`) showing pale golden sapwood & concentric annual tree rings!
    if (!closed && endStyle === 'sawcut') {
      const addCutCap = (ri: number, flip: boolean) => {
        const ctr = ringCenters[ri];
        const capN = flip ? mul(ringTans[ri], -1) : ringTans[ri];
        const fU = ringUs[ri], fV = ringVs[ri];
        const rCap = ringRads[ri];
        const cVert = pushV(ctr, capN, fU, 1, 0.0, 0.0, pieceId, 0.1, comp, atomIdx); // u=0 = pith center!
        const rimBase = P.length / 3;
        for (let j = 0; j <= segs; j++) {
          const jj = j % segs;
          const ang = (jj / segs) * Math.PI * 2;
          const f = ri === 0 ? 0 : 1;
          const spA = ang + f * twistRate;
          const ridge = 1 + furrowDepth * (0.65 * Math.sin(spA * 6 + pieceId * 2.1) + 0.35 * Math.cos(spA * 11 - f * 4.0 + pieceId));
          const radial = add(mul(fU, Math.cos(ang)), mul(fV, Math.sin(ang)));
          const pos = add(ctr, mul(radial, rCap * ridge));
          pushV(pos, capN, fU, 1, 1.0, jj / segs, pieceId, 0.12, comp, atomIdx); // u=1 = outer sapwood bark ring!
        }
        for (let j = 0; j < segs; j++) {
          if (flip) IDX.push(cVert, rimBase + j + 1, rimBase + j);
          else IDX.push(cVert, rimBase + j, rimBase + j + 1);
        }
      };
      addCutCap(0, true);
      addCutCap(M - 1, false);
    }
  };

  /** Add a curling blond carpenter wood-shaving ribbon spiraling gracefully off the timber (`ss = 2`)! */
  const addWoodShaving = (origin: V, dir: V, upHint: V, scale: number, pieceId: number, comp: number, atomIdx: number) => {
    const fwd = norm(dir);
    let side = cross(fwd, upHint);
    if (len(side) < 0.1) side = cross(fwd, [1, 0, 0]);
    side = norm(side);
    const up = norm(cross(side, fwd));
    const steps = 16;
    const width = 0.22 * scale;

    for (const faceS of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        // Tightening logarithmic spiral curl like a freshly planed wood curl!
        const ang = f * Math.PI * 3.1;
        const spiralR = (0.48 - 0.30 * f) * scale;
        const spine = add(
          add(
            add(origin, mul(fwd, 0.12 * scale + Math.sin(ang) * spiralR)),
            mul(up, (1 - Math.cos(ang)) * spiralR * 0.92),
          ),
          mul(side, f * 0.28 * scale),
        );
        const radOut = norm(add(mul(fwd, Math.sin(ang)), mul(up, -Math.cos(ang))));
        const wCur = width * (0.4 + 0.6 * Math.sin(Math.pow(f, 0.6) * Math.PI * 0.9));
        const pL = add(spine, mul(side, -wCur * 0.5));
        const pR = add(spine, mul(side, wCur * 0.5));
        const nrm = mul(radOut, faceS);
        pushV(pL, nrm, fwd, 2, f, 0, pieceId, (1 - f) * 0.25, comp, atomIdx);
        pushV(pR, nrm, fwd, 2, f, 1, pieceId, (1 - f) * 0.25, comp, atomIdx);
      }
      for (let i = 0; i < steps; i++) {
        const r0 = base + i * 2;
        if (faceS > 0) IDX.push(r0, r0 + 1, r0 + 2, r0 + 1, r0 + 3, r0 + 2);
        else IDX.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
      }
    }
  };

  /** Add a tiered woody shelf-bracket fungus (Trametes turkey-tail wood mushroom, `ss = 3`)! */
  const addBracketFungus = (origin: V, outDir: V, rad: number, pieceId: number, comp: number, atomIdx: number) => {
    const up = viewY;
    let out = sub(outDir, mul(up, dot(outDir, up)));
    if (len(out) < 0.15) out = [1, 0, 0];
    out = norm(out);
    const side = norm(cross(up, out));
    const nAng = 12;
    const nRad = 4;
    const thick = 0.06 * rad;

    for (const sideS of [1, -1]) {
      const base = P.length / 3;
      for (let ir = 0; ir <= nRad; ir++) {
        const rf = ir / nRad;
        for (let ia = 0; ia <= nAng; ia++) {
          const af = ia / nAng;
          const ang = (af - 0.5) * Math.PI * 1.15;
          const dir = add(mul(out, Math.cos(ang)), mul(side, Math.sin(ang)));
          const scallop = 0.88 + 0.12 * Math.sin(af * Math.PI * 5);
          const dist = rad * rf * scallop;
          const wave = rf * rf * 0.12 * rad * Math.sin(af * Math.PI * 4 + pieceId);
          const p = add(add(origin, mul(dir, dist)), mul(up, wave + sideS * thick * (1 - 0.65 * rf)));
          const nrm = mul(up, sideS);
          pushV(p, nrm, dir, 3, rf, af, pieceId, sideS < 0 ? 0.55 : (1 - rf) * 0.35, comp, atomIdx);
        }
      }
      const stride = nAng + 1;
      for (let ir = 0; ir < nRad; ir++) {
        for (let ia = 0; ia < nAng; ia++) {
          const a0 = base + ir * stride + ia;
          if (sideS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
    }
  };

  // =========================================================================
  // 1. GNARLED FURROWED TREE-BARK LIMBS ALONG MOLECULAR FLOW TRAILS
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
      addBarkLimb(pts, limbR0 * 1.15, limbR0 * 0.95, 14, false, 'sawcut', pid, comp, a.index, 0.24);
      return;
    }

    const ctrl = trail.atoms.map(posOf);
    const nSegs = trail.closed ? nAt : nAt - 1;
    const SUB = 6;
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
      const p = catmullRom(getCtrl(seg - 1), getCtrl(seg), getCtrl(seg + 1), getCtrl(seg + 2), f);
      spine.push(p);
    }

    // Record spine anchors for protruding twigs, shavings, and shelf fungi!
    for (let i = 1; i < spine.length - 1; i += 3) {
      const tan = norm(sub(spine[(i + 1) % spine.length], spine[(i - 1 + spine.length) % spine.length]));
      anchors.push({ p: spine[i], tan, comp, atomIdx: trail.atoms[Math.min(nAt - 1, Math.floor(i / SUB))] });
    }

    // Main gnarled timber branch — alternate crisp saw-cut log ends & jagged snapped splinter tips!
    const isShort = !trail.closed && nAt === 2;
    const r0 = limbR0 * (isShort ? 0.78 : trail.closed ? 0.92 : 1.06);
    const r1 = limbR0 * (isShort ? 0.62 : trail.closed ? 0.92 : 0.76);
    const endStyle = hash(tIdx * 23 + seed) > 0.42 ? 'sawcut' : 'splinter';
    addBarkLimb(spine, r0, r1, 14, trail.closed, endStyle, pid, comp, trail.atoms[0], 0.22);
  });

  // =========================================================================
  // 2. GNARLED BRANCHING DRIFTWOOD TWIGS & FORKED OFFSHOOTS PROTRUDING OUT!
  // =========================================================================
  const nTwigs = options.twigs ?? Math.min(48, Math.max(16, Math.round(mol.heavyAtomCount * 0.72)));
  const twigPts: V[] = [];
  for (let k = 0; k < nTwigs * 3 && twigPts.length < nTwigs && anchors.length > 0; k++) {
    const anc = anchors[Math.floor(hash(k * 37 + seed * 73) * anchors.length)];
    if (twigPts.some((q) => len(sub(q, anc.p)) < 0.92)) continue;
    twigPts.push(anc.p);

    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(k * 53 + seed) * Math.PI * 2;
    const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    // Shoot outward and slightly upward like natural gnarled bonsai/driftwood branches!
    const dir0 = norm(add(add(mul(radial, 0.75), mul(anc.tan, 0.45)), mul(viewY, 0.28)));
    const [bu, bv] = basisFrom(dir0);
    const bLen = 1.15 + 1.45 * hash(k * 71 + seed);
    const rBase = 0.16 + 0.11 * hash(k * 83 + seed);
    const bend1 = (hash(k * 97 + seed) - 0.5) * 0.95;
    const bend2 = (hash(k * 107 + seed) - 0.5) * 0.95;

    const mainTwig: V[] = [];
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      // Gnarled zigzag bonsai kink along the wooden twig!
      const kink = Math.sin(f * Math.PI * 2.2 + k) * 0.18 * bLen * f;
      mainTwig.push(
        add(
          add(add(anc.p, mul(dir0, -0.14 + f * bLen)), mul(bu, bend1 * f * f * bLen + kink)),
          mul(bv, bend2 * f * f * bLen),
        ),
      );
    }
    const tipStyle = hash(k * 113 + seed) > 0.72 ? 'splinter' : 'taper';
    addBarkLimb(mainTwig, rBase, rBase * 0.24, 9, false, tipStyle, pid, anc.comp, anc.atomIdx, 0.18);

    // 1-2 secondary fine forked twigs branching off the main offshoot (authentic bonsai tree silhouette!)
    const nSub = 1 + (hash(k * 127 + seed) > 0.35 ? 1 : 0);
    for (let s = 0; s < nSub; s++) {
      const startPt = mainTwig[2 + (s % 3)];
      const sAng = ang + (s === 0 ? 1.15 : -1.25) + (hash(k * 139 + s) - 0.5) * 0.6;
      const sDir = norm(add(add(mul(dir0, 0.55), mul(bu, Math.cos(sAng) * 0.8)), mul(bv, Math.sin(sAng) * 0.8)));
      const sLen = bLen * (0.42 + 0.32 * hash(k * 149 + s));
      const subTwig: V[] = [];
      for (let i = 0; i <= 4; i++) {
        const f = i / 4;
        subTwig.push(add(add(startPt, mul(sDir, f * sLen)), mul(viewY, 0.18 * f * f * sLen)));
      }
      addBarkLimb(subTwig, rBase * 0.52, rBase * 0.12, 7, false, 'taper', pieceCursor++, anc.comp, anc.atomIdx, 0.14);
    }
  }

  // =========================================================================
  // 3. CURLING CARPENTER WOOD SHAVINGS SPIRALING OFF CARVED LIMBS (`ss = 2`)
  // =========================================================================
  const nShav = options.shavings ?? Math.min(16, Math.max(6, Math.round(mol.heavyAtomCount * 0.24)));
  for (let i = 0; i < nShav && anchors.length > 0; i++) {
    const anc = anchors[Math.floor(hash(i * 61 + seed * 131) * anchors.length)];
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(i * 43 + seed) * Math.PI * 2;
    const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    const orig = add(anc.p, mul(out, limbR0 * 0.82));
    addWoodShaving(orig, norm(add(anc.tan, mul(out, 0.55))), out, 0.78 + 0.45 * hash(i * 29 + seed), pieceCursor++, anc.comp, anc.atomIdx);
  }

  // =========================================================================
  // 4. TIERED WOODY BRACKET FUNGI (TRAMETES SHELF MUSHROOMS, `ss = 3`)
  // =========================================================================
  const nFungi = options.fungi ?? Math.min(12, Math.max(4, Math.round(mol.heavyAtomCount * 0.18)));
  const fungiPts: V[] = [];
  for (let k = 0; k < nFungi * 4 && fungiPts.length < nFungi && anchors.length > 0; k++) {
    const anc = anchors[Math.floor(hash(k * 89 + seed * 157) * anchors.length)];
    if (fungiPts.some((q) => len(sub(q, anc.p)) < 1.6)) continue;
    fungiPts.push(anc.p);
    const [uAx, vAx] = basisFrom(anc.tan);
    const ang = hash(k * 73 + seed) * Math.PI * 2;
    const out = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
    const baseOrig = add(anc.p, mul(out, limbR0 * 0.72));
    const tiers = 2 + (hash(k * 91 + seed) > 0.4 ? 1 : 0);
    for (let t = 0; t < tiers; t++) {
      const shelfOrig = add(baseOrig, mul(viewY, (t - 0.5) * 0.22));
      const rad = (0.42 + 0.26 * hash(k * 31 + t)) * (1 - t * 0.18);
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
