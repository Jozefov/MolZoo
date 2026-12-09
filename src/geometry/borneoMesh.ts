/**
 * "Borneo Burn" — Poignant Ecological Statement Sculpture (Malaysian / Bornean Rainforest Burn).
 *
 * Transforms the molecule into the last standing burned rainforest tree, with a solitary sad
 * Bornean orangutan clinging to its scorched branches:
 *   - `ss = 0`: Scorched ash-grey & blackened charred rainforest tree skeleton tracing the
 *               molecular graph, erupting into lacy 3-level recursive spindly deadwood twigs,
 *               plus an abandoned woven orangutan stick nest tucked into an upper fork!
 *   - `ss = 1`: Deep smoldering ember fissures glowing softly inside the lower charred trunks
 *   - `ss = 2`: Shrivelled, curled burnt-brown dead leaves clinging stubbornly to bare upper twigs
 *   - `ss = 3`: Anatomically sculpted Bornean orangutan body (hunched torso, tucked clinging legs,
 *               long outstretched gripping arms, hands/feet, downcast sorrowful face with brow
 *               ridge, dark eyes, broad nose & gentle muzzle)
 *   - `ss = 4`: 3,400+ real 3D long shaggy rust-copper orangutan fur strands draping downward
 *               from the shoulders, hanging in signature long fringes beneath the outstretched arms,
 *               framing the downcast face and covering the hunched back & tucked thighs!
 *   - `ss = 5`: Floating glowing orange peat-fire embers & drifting pale ash flakes
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface BorneoOptions {
  /** Density multiplier for delicate recursive deadwood twigs (default 1.0). */
  canopyDensity?: number;
  /** Number of shaggy 3D orangutan fur strands (default 3400). */
  furStrands?: number;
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

export function buildBorneoMesh(mol: Molecule, options: BorneoOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const canopyDensity = options.canopyDensity ?? 1.0;
  const furStrands = options.furStrands ?? 3400;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  let molCenter: V = [0, 0, 0];
  let visCount = 0;
  let minY = Infinity, maxY = -Infinity;
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const p = posOf(a.index);
    molCenter = add(molCenter, p);
    const py = dot(p, viewY);
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    visCount++;
  }
  if (visCount > 0) molCenter = mul(molCenter, 1 / visCount);
  const ySpan = Math.max(2.0, maxY - minY);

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
    extra: [number, number, number, number] = [0.25, 0.22, 0.20, 0.0],
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomIdx, 1, 0);
    PH.push(ao, aux, uVal, vVal);
    EL.push(extra[0], extra[1], extra[2], extra[3]);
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

  /** Scorched ash-grey & blackened charred branch tube (`ss = 0`, `aux` = char intensity 0..1 higher near bottom!). */
  const addScorchedBranch = (
    pts: V[], rStart: number, rEnd: number, segs: number, closed: boolean,
    pieceId: number, comp: number, atomIdx: number, furrow = 0.16,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    const triStart = IDX.length;
    const stride = segs + 1;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    const ringCount = closed ? M + 1 : M;
    const twist = (hash(pieceId * 19 + seed) - 0.5) * 3.0;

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

      const rCur = (rStart * (1 - f) + rEnd * f) * (1 + 0.08 * Math.sin(f * Math.PI * 5 + pieceId));
      // Lower parts of the tree are deeply blackened charcoal with subtle smoldering ember cracks;
      // upper wispy branches are pale bleached ash-grey (matching the Borneo burn photo!)
      const hNorm = Math.max(0, Math.min(1, (dot(pts[si], viewY) - minY) / ySpan));
      const charAmt = Math.max(0, Math.min(1, 1.0 - hNorm * 0.92));

      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const sa = ang + f * twist;
        const ridge = 0.6 * Math.sin(sa * 6 + pieceId) + 0.4 * Math.cos(sa * 11 - f * 5);
        const rad = rCur * (1 + furrow * ridge);
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[si], mul(radial, rad));
        const ao = Math.min(0.95, Math.max(0.05, 0.48 - 0.45 * ridge));
        pushV(pos, radial, tan, 0, f * Math.max(1, M * 0.25), jj / segs, pieceId, ao, charAmt, comp, atomIdx);
      }
    }
    for (let ri = 0; ri < ringCount - 1; ri++) for (let j = 0; j < segs; j++) {
      const a0 = base + ri * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
    recomputeNormals(base, ringCount * stride, triStart, ringCount, stride);
  };

  /** Emit a single shrivelled, curled burnt-brown dead leaf clinging to a scorched twig (`ss = 2`). */
  const addBurntLeaf = (origin: V, dir: V, scale: number, pid: number, comp: number, atomIdx: number) => {
    const d0 = norm(add(dir, mul(viewY, -0.75)));
    const side = norm(cross(d0, Math.abs(d0[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0]));
    const curlN = norm(cross(side, d0));
    const l = 0.28 * scale, w = 0.11 * scale;
    const p0 = origin;
    const p1 = add(add(origin, mul(d0, l * 0.45)), add(mul(side, -w), mul(curlN, w * 0.6)));
    const p2 = add(add(origin, mul(d0, l * 0.50)), add(mul(side, w * 0.8), mul(curlN, w * 0.7)));
    const p3 = add(add(origin, mul(d0, l)), mul(curlN, -w * 0.4));
    for (const sgn of [1, -1]) {
      const b = P.length / 3;
      const n = mul(curlN, sgn);
      pushV(p0, n, d0, 2, 0.0, 0.5, pid, 0.45, 0, comp, atomIdx);
      pushV(p1, n, d0, 2, 0.5, 0.0, pid, 0.22, 0, comp, atomIdx);
      pushV(p2, n, d0, 2, 0.5, 1.0, pid, 0.22, 0, comp, atomIdx);
      pushV(p3, n, d0, 2, 1.0, 0.5, pid, 0.12, 0, comp, atomIdx);
      if (sgn > 0) IDX.push(b, b + 1, b + 3, b, b + 3, b + 2);
      else IDX.push(b, b + 3, b + 1, b, b + 2, b + 3);
    }
  };

  /** Recursive delicate lacy burned deadwood canopy (Level 0 bough -> Level 1 twigs -> Level 2 hair-fine tips!). */
  const addDeadTwigTree = (
    origin: V, dir: V, length: number, radius: number, depth: number,
    comp: number, atomIdx: number, kSeed: number,
  ) => {
    const pid = pieceCursor++;
    const d0 = norm(dir);
    const [uAx, vAx] = basisFrom(d0);
    const steps = depth === 0 ? 5 : 4;
    const pts: V[] = [];
    const bendU = (hash(kSeed * 31 + seed) - 0.5) * 0.75;
    const bendV = (hash(kSeed * 47 + seed) - 0.5) * 0.65;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const kink = Math.sin(f * Math.PI * 2.1 + kSeed) * 0.12 * length * f;
      // Graceful upward curve toward the smoky sky like real Bornean canopy branches!
      const p = add(
        add(add(origin, mul(d0, f * length)), add(mul(uAx, bendU * f * f * length + kink), mul(vAx, bendV * f * f * length))),
        mul(viewY, 0.18 * f * f * length),
      );
      pts.push(p);
    }
    const segs = depth === 0 ? 8 : depth === 1 ? 6 : 4;
    addScorchedBranch(pts, radius, depth >= 2 ? 0.009 : radius * 0.42, segs, false, pid, comp, atomIdx, depth === 0 ? 0.14 : 0.04);

    if (depth >= 2) {
      // Occasional stubborn shrivelled burnt leaf clinging to bare dead twig tips!
      if (hash(kSeed * 83 + seed) > 0.64) {
        addBurntLeaf(pts[pts.length - 1], d0, 0.78 + 0.45 * hash(kSeed * 97), pid, comp, atomIdx);
      }
      return;
    }

    // Fork into 2–3 lacy delicate sub-branches!
    const forks = depth === 0 ? 3 : 2;
    for (let fk = 0; fk < forks; fk++) {
      const stIdx = Math.min(steps - 1, 1 + Math.floor((fk + 0.5) / forks * (steps - 1)));
      const stPt = pts[stIdx];
      const spAng = fk * 2.15 + hash(kSeed * 61 + fk * 19 + seed) * 1.1;
      const spread = depth === 0 ? 0.65 : 0.78;
      const fDir = norm(add(
        add(mul(d0, 0.68), mul(viewY, 0.34)),
        add(mul(uAx, Math.cos(spAng) * spread), mul(vAx, Math.sin(spAng) * spread)),
      ));
      addDeadTwigTree(
        stPt,
        fDir,
        length * (0.56 + 0.22 * hash(kSeed * 71 + fk)),
        radius * 0.48,
        depth + 1,
        comp,
        atomIdx,
        kSeed * 13 + fk * 7 + 1,
      );
    }
  };

  /** Authentic abandoned woven orangutan stick nest tucked into an upper burned fork (right side of reference photo!). */
  const addAbandonedNest = (center: V, radius: number, comp: number, atomIdx: number) => {
    const pid = pieceCursor++;
    const nSticks = 56;
    for (let k = 0; k < nSticks; k++) {
      const ang = (k / nSticks) * Math.PI * 2 + hash(k * 23 + seed) * 0.6;
      const layer = (k % 4) / 3; // bowl base -> woven rim
      const rRing = radius * (0.42 + 0.62 * layer) * (0.85 + 0.30 * hash(k * 53 + seed));
      const yOff = (layer - 0.55) * radius * 0.52 + (hash(k * 37 + seed) - 0.5) * radius * 0.16;
      const dir = norm(add(mul(viewX, -Math.sin(ang)), mul(viewZ, Math.cos(ang))));
      const rad = add(mul(viewX, Math.cos(ang)), mul(viewZ, Math.sin(ang)));
      const mid = add(add(center, mul(rad, rRing)), mul(viewY, yOff));
      const stickLen = radius * (1.05 + 0.72 * hash(k * 71 + seed));
      const p0 = sub(mid, mul(dir, stickLen * 0.5));
      const p2 = add(mid, mul(dir, stickLen * 0.5));
      const p1 = add(mid, mul(rad, 0.14 * radius));
      addScorchedBranch([p0, p1, p2], 0.036, 0.016, 5, false, pid + k, comp, atomIdx, 0.06);
    }
  };

  // =========================================================================
  // 1. BURNED MOLECULAR TREE SKELETON (`ss = 0`) + LACY RECURSIVE DEAD CANOPY
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  interface LimbNode { p: V; tan: V; comp: number; atomIdx: number }
  const limbNodes: LimbNode[] = [];

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;
    if (nAt === 1) {
      const a = mol.atoms[trail.atoms[0]];
      const c = posOf(a.index);
      addScorchedBranch([sub(c, mul(viewY, 0.7)), c, add(c, mul(viewY, 0.8))], 0.30, 0.16, 12, false, pid, comp, a.index, 0.18);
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

    for (let i = 1; i < spine.length - 1; i += 2) {
      const tan = norm(sub(spine[(i + 1) % spine.length], spine[(i - 1 + spine.length) % spine.length]));
      limbNodes.push({ p: spine[i], tan, comp, atomIdx: trail.atoms[Math.min(nAt - 1, Math.floor(i / SUB))] });
    }

    // Slender, skeletal scorched rainforest tree limbs (not thick chunky logs!)
    const r0 = trail.closed ? 0.28 : 0.34;
    const r1 = trail.closed ? 0.28 : 0.16;
    addScorchedBranch(spine, r0, r1, 14, trail.closed, pid, comp, trail.atoms[0], 0.18);

    // Extend delicate upward-reaching skeletal branches from open trail ends!
    if (!trail.closed && nAt >= 2) {
      const tipP = spine[spine.length - 1];
      const tipDir = norm(add(sub(tipP, spine[spine.length - 2]), mul(viewY, 0.55)));
      addDeadTwigTree(tipP, tipDir, 1.55 + 0.55 * hash(tIdx * 37 + seed), 0.13, 0, comp, trail.atoms[nAt - 1], tIdx * 101 + 7);
    }
  });

  // Pick the most prominent central-upper branch node as the orangutan's clinging perch!
  const perchNode = limbNodes
    .map((n) => {
      const dCenter = len(sub(n.p, molCenter));
      const yBonus = dot(sub(n.p, molCenter), viewY) * 0.35;
      return { n, sc: -dCenter * 0.85 + yBonus };
    })
    .sort((a, b) => b.sc - a.sc)[0];

  // Reserve a clean sightline zone around the orangutan's grieving head so no dead canopy twig crosses its face!
  const orgScale = Math.min(1.58, Math.max(1.05, ySpan * 0.145));
  const orgTorsoPreview = perchNode ? add(add(perchNode.n.p, mul(viewZ, 0.92 * orgScale)), mul(viewY, 0.18 * orgScale)) : null;
  const orgHeadGuard = orgTorsoPreview ? add(orgTorsoPreview, mul(viewY, 0.85 * orgScale)) : null;

  // Sprout lacy 3-level dead canopy branches reaching upward & outward across the scorched molecule!
  const nCanopy = Math.min(34, Math.max(14, Math.round(mol.heavyAtomCount * 0.52 * canopyDensity)));
  const canopyPts: V[] = [];
  for (let k = 0; k < nCanopy * 3 && canopyPts.length < nCanopy && limbNodes.length > 0; k++) {
    const node = limbNodes[Math.floor(hash(k * 41 + seed * 73) * limbNodes.length)];
    if (canopyPts.some((q) => len(sub(q, node.p)) < 1.15)) continue;
    // Keep the immediate front-face sightline of the orangutan clear of stray crossing twigs!
    if (orgHeadGuard && len(sub(node.p, orgHeadGuard)) < 1.55 * orgScale) continue;
    canopyPts.push(node.p);
    const outVec = norm(sub(node.p, molCenter));
    const upBias = dot(node.p, viewY) > dot(molCenter, viewY) ? 0.85 : 0.35;
    const dir = norm(add(add(mul(outVec, 0.72), mul(viewY, upBias)), [(hash(k * 17) - 0.5) * 0.45, 0, (hash(k * 29) - 0.5) * 0.45]));
    const bLen = 1.25 + 0.95 * hash(k * 59 + seed);
    addDeadTwigTree(node.p, dir, bLen, 0.11 + 0.04 * hash(k * 67), 0, node.comp, node.atomIdx, k * 37 + 19);
  }

  // Place ONE abandoned woven orangutan twig nest on the upper-right side of the burned canopy!
  const rightUpper = limbNodes
    .map((n) => ({ n, sc: dot(n.p, viewX) * 1.1 + dot(n.p, viewY) * 0.85 }))
    .sort((a, b) => b.sc - a.sc)[0];
  if (rightUpper) {
    addAbandonedNest(add(rightUpper.n.p, mul(viewY, 0.35)), 0.72, rightUpper.n.comp, rightUpper.n.atomIdx);
  }

  // =========================================================================
  // 2. THE SOLITARY SAD BORNEAN ORANGUTAN CLINGING TO THE BURNED MOLECULE TREE!
  //    Anatomical 3D ape body (`ss = 3`) + 3,400+ long shaggy rust-copper fur strands (`ss = 4`)
  //    Posing directly after the heartbreaking photo:
  //      - Hunched vulnerable torso & tucked gripping legs clinging to a prominent branch
  //      - Long shaggy left arm reaching HIGH UP to clutch an upper burned limb
  //      - Long shaggy right arm reaching OUTWARD across open air to grip a neighbor branch
  //      - Soulful downcast Bornean orangutan head with sculpted brow, dark eyes, nose & muzzle!
  // =========================================================================
  interface FurTri { a: V; b: V; c: V; na: V; nb: V; nc: V; fa: V; fb: V; fc: V; lScale: number; area: number }
  const furTris: FurTri[] = [];

  /** Smooth anatomical organic tube for ape limbs/torso, recording continuous surface triangles for seamless fur! */
  const addApeLimb = (
    pts: V[], radii: number[], segs: number, pid: number, comp: number, atomIdx: number,
    furLengthScale: number, limbDrop = 0.65, skinTip = false, isArmFringe = false,
  ) => {
    const M = pts.length;
    const base = P.length / 3;
    const triStart = IDX.length;
    const stride = segs + 1;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));
    const ringPos: V[][] = [];
    const ringNrm: V[][] = [];
    const ringFlow: V[][] = [];
    const ringFurred: boolean[][] = [];

    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const prev = pts[Math.max(0, i - 1)];
      const nxt = pts[Math.min(M - 1, i + 1)];
      const tan = norm(sub(nxt, prev));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(tan);
      }
      const r = radii[i];
      const rp: V[] = [], rn: V[] = [], rf: V[] = [];
      const rB: boolean[] = [];
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(pts[i], mul(radial, r));
        const isBare = skinTip && f > 0.85 ? 1.0 : 0.0;
        pushV(pos, radial, tan, 3, f, jj / segs, pid, 0.22, isBare, comp, atomIdx);
        const underArm = isArmFringe ? Math.max(0, -dot(radial, viewY)) : 0;
        const flowDir = norm(add(add(mul(radial, 0.30), mul(tan, 0.35)), mul(viewY, -limbDrop - underArm * 0.65)));
        rp.push(pos); rn.push(radial); rf.push(flowDir); rB.push(isBare < 0.5 && furLengthScale > 0);
      }
      ringPos.push(rp); ringNrm.push(rn); ringFlow.push(rf); ringFurred.push(rB);
    }
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < segs; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      if (ringFurred[i][j] && ringFurred[i + 1][j]) {
        const p00 = ringPos[i][j], p01 = ringPos[i][j + 1], p10 = ringPos[i + 1][j], p11 = ringPos[i + 1][j + 1];
        const n00 = ringNrm[i][j], n01 = ringNrm[i][j + 1], n10 = ringNrm[i + 1][j], n11 = ringNrm[i + 1][j + 1];
        const f00 = ringFlow[i][j], f01 = ringFlow[i][j + 1], f10 = ringFlow[i + 1][j], f11 = ringFlow[i + 1][j + 1];
        const underArm = isArmFringe ? Math.max(0, -dot(n00, viewY)) : 0;
        const lSc = furLengthScale * (0.58 + underArm * 1.05);
        const ar1 = len(cross(sub(p01, p00), sub(p10, p00))) * 0.5;
        const ar2 = len(cross(sub(p11, p01), sub(p10, p01))) * 0.5;
        if (ar1 > 1e-6) furTris.push({ a: p00, b: p01, c: p10, na: n00, nb: n01, nc: n10, fa: f00, fb: f01, fc: f10, lScale: lSc, area: ar1 });
        if (ar2 > 1e-6) furTris.push({ a: p01, b: p11, c: p10, na: n01, nb: n11, nc: n10, fa: f01, fb: f11, fc: f10, lScale: lSc, area: ar2 });
      }
    }
    recomputeNormals(base, M * stride, triStart, M, stride);
  };

  /** Sculpted, deeply soulful & heartbroken Bornean Orangutan Head (`ss = 3`, `aux = 2.0` activates expressive sad face!) */
  const addOrangutanHead = (
    headCenter: V, lookDir: V, upDir: V, rHead: number, pid: number, comp: number, atomIdx: number,
  ) => {
    const fwd = norm(lookDir);
    let side = cross(fwd, upDir);
    if (len(side) < 0.1) side = cross(fwd, viewX);
    side = norm(side);
    const up = norm(cross(side, fwd));

    const LA = 20, LO = 28; // Higher facial resolution for expressive sad brow, drooping eyelids & pouting muzzle!
    const stride = LO + 1;
    const vStart = P.length / 3;
    const triStart = IDX.length;
    const hPos: V[][] = [], hNrm: V[][] = [], hFlow: V[][] = [], hFur: boolean[][] = [];

    for (let i = 0; i <= LA; i++) {
      const phi = (i / LA) * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      const rp: V[] = [], rn: V[] = [], rf: V[] = [];
      const rB: boolean[] = [];
      for (let j = 0; j <= LO; j++) {
        const theta = ((j % LO) / LO) * Math.PI * 2;
        const ct = Math.cos(theta), st = Math.sin(theta);
        let lx = st * sp * 0.90;
        let ly = cp * 1.04;
        let lz = ct * sp * 0.94;

        const frontMask = Math.max(0, ct);
        // 1. Classic oblique grief brow: inner brows pinched upward toward nose bridge, outer brows drooping heavily!
        const sadBrowY = 0.27 - 0.26 * Math.abs(lx);
        const browBand = Math.exp(-Math.pow((ly - sadBrowY) / 0.11, 2)) * Math.exp(-Math.pow(lx / 0.62, 2)) * frontMask;
        lz += browBand * 0.24;
        // 2. Deep soulful recessed eye sockets beneath the grieving brow
        const eyeL = Math.exp(-((lx + 0.24) * (lx + 0.24) + (ly - 0.06) * (ly - 0.06)) / 0.022) * frontMask;
        const eyeR = Math.exp(-((lx - 0.24) * (lx - 0.24) + (ly - 0.06) * (ly - 0.06)) / 0.022) * frontMask;
        lz -= (eyeL + eyeR) * 0.16;
        // 3. Soft rounded orangutan nose bridge & protruding pouting sad muzzle/lower lip!
        const noseBridge = Math.exp(-Math.pow(lx / 0.12, 2)) * Math.exp(-Math.pow((ly + 0.06) / 0.18, 2)) * frontMask;
        lz += noseBridge * 0.12;
        const muzzle = Math.exp(-Math.pow((ly + 0.34) / 0.25, 2)) * Math.exp(-Math.pow(lx / 0.46, 2)) * frontMask;
        const lowerLip = Math.exp(-Math.pow((ly + 0.44) / 0.10, 2)) * Math.exp(-Math.pow(lx / 0.28, 2)) * frontMask;
        lz += muzzle * 0.40 + lowerLip * 0.10;
        // 4. Soft subtle Bornean cheek contours framing the grieving face
        const cheekPad = Math.exp(-Math.pow((Math.abs(lx) - 0.64) / 0.22, 2)) * Math.exp(-Math.pow((ly + 0.04) / 0.44, 2)) * Math.max(0, ct + 0.25);
        lx += Math.sign(lx) * cheekPad * 0.18;
        lz += cheekPad * 0.11;

        const pos = add(
          headCenter,
          add(add(mul(side, lx * rHead), mul(up, ly * rHead)), mul(fwd, lz * rHead)),
        );
        const dirN = norm(add(add(mul(side, lx), mul(up, ly)), mul(fwd, lz)));
        // Generous unobstructed facial oval for fur exclusion; ALL head vertices pass aux=2.0
        // so the fragment shader blends face-to-undercoat smoothly per-pixel with zero triangle seam!
        const isFace = frontMask > 0.26 && ly < 0.42 && Math.abs(lx) < 0.68 ? 1.0 : 0.0;
        pushV(pos, dirN, up, 3, i / LA, j / LO, pid, (eyeL + eyeR) * 0.72, 2.0, comp, atomIdx, [lx, ly, frontMask, isFace]);
        const awayFromFace = norm(add(add(mul(fwd, -0.45), mul(side, Math.sign(lx || 1) * 0.65)), mul(viewY, ly > 0.38 ? 0.20 : -0.60)));
        rp.push(pos); rn.push(dirN); rf.push(awayFromFace); rB.push(isFace < 0.5);
      }
      hPos.push(rp); hNrm.push(rn); hFlow.push(rf); hFur.push(rB);
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = vStart + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      if (hFur[i][j] && hFur[i + 1][j]) {
        const p00 = hPos[i][j], p01 = hPos[i][j + 1], p10 = hPos[i + 1][j], p11 = hPos[i + 1][j + 1];
        const ar1 = len(cross(sub(p01, p00), sub(p10, p00))) * 0.5;
        const ar2 = len(cross(sub(p11, p01), sub(p10, p01))) * 0.5;
        if (ar1 > 1e-6) furTris.push({ a: p00, b: p01, c: p10, na: hNrm[i][j], nb: hNrm[i][j + 1], nc: hNrm[i + 1][j], fa: hFlow[i][j], fb: hFlow[i][j + 1], fc: hFlow[i + 1][j], lScale: 0.72, area: ar1 * 1.4 });
        if (ar2 > 1e-6) furTris.push({ a: p01, b: p11, c: p10, na: hNrm[i][j + 1], nb: hNrm[i + 1][j + 1], nc: hNrm[i + 1][j], fa: hFlow[i][j + 1], fb: hFlow[i + 1][j + 1], fc: hFlow[i + 1][j], lScale: 0.72, area: ar2 * 1.4 });
      }
    }
    recomputeNormals(vStart, (LA + 1) * stride, triStart, LA + 1, stride);
  };

  /** Sculpt a clinging dark ape hand/foot with curled gripping fingers wrapped around a branch! */
  const addGrippingHand = (palmPos: V, gripAxis: V, scale: number, pid: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(gripAxis);
    for (let fg = 0; fg < 4; fg++) {
      const off = (fg - 1.5) * 0.075 * scale;
      const fBase = add(palmPos, mul(wAx, off));
      const fPts: V[] = [];
      for (let k = 0; k <= 4; k++) {
        const a = (k / 4) * Math.PI * 1.15;
        fPts.push(add(fBase, add(mul(uAx, Math.cos(a) * 0.16 * scale), mul(vAx, Math.sin(a) * 0.16 * scale))));
      }
      addApeLimb(fPts, [0.042 * scale, 0.038 * scale, 0.034 * scale, 0.028 * scale, 0.022 * scale], 6, pid, comp, atomIdx, 0, 0, true);
    }
  };

  if (perchNode) {
    const orgPid = pieceCursor++;
    const comp = perchNode.n.comp;
    const atomIdx = perchNode.n.atomIdx;
    // Generous focal presence so the grieving orangutan & its sad face are unmistakably clear!
    const sc = orgScale;
    const torsoCtr = orgTorsoPreview!;

    // Root the vertical climbing branch seamlessly back into the molecular skeleton below (zero floating cut stump!)
    const lowerAnchor = limbNodes
      .filter((n) => dot(sub(n.p, torsoCtr), viewY) < -0.5)
      .sort((a, b) => len(sub(a.p, torsoCtr)) - len(sub(b.p, torsoCtr)))[0];
    const gripPoleBot = lowerAnchor ? lowerAnchor.p : add(add(torsoCtr, mul(viewX, -0.46 * sc)), mul(viewY, -1.65 * sc));
    const gripPoleMid = add(add(torsoCtr, mul(viewX, -0.48 * sc)), mul(viewY, 0.45 * sc));
    const gripPoleTop = add(add(torsoCtr, mul(viewX, -0.56 * sc)), mul(viewY, 2.75 * sc));
    addScorchedBranch([gripPoleBot, add(add(torsoCtr, mul(viewX, -0.46 * sc)), mul(viewY, -0.95 * sc)), gripPoleMid, gripPoleTop], 0.15 * sc, 0.07 * sc, 10, false, pieceCursor++, comp, atomIdx, 0.16);
    addDeadTwigTree(gripPoleTop, norm(add(viewY, mul(viewX, -0.35))), 1.25 * sc, 0.07 * sc, 1, comp, atomIdx, 991);

    // 1. SLUMPED, HEAVILY HUNCHED GRIEVING ORANGUTAN TORSO (curled protectively forward in sorrow!)
    const hipPos = add(torsoCtr, mul(viewY, -0.52 * sc));
    const shldrCtr = add(add(torsoCtr, mul(viewY, 0.56 * sc)), add(mul(viewX, 0.06 * sc), mul(viewZ, 0.12 * sc)));
    addApeLimb(
      [
        add(hipPos, mul(viewY, -0.20 * sc)),
        hipPos,
        add(torsoCtr, mul(viewZ, 0.10 * sc)),
        add(add(torsoCtr, mul(viewY, 0.34 * sc)), mul(viewZ, 0.14 * sc)),
        shldrCtr,
        add(shldrCtr, mul(viewY, 0.14 * sc)),
      ],
      [0.24 * sc, 0.46 * sc, 0.55 * sc, 0.54 * sc, 0.50 * sc, 0.28 * sc],
      14, orgPid, comp, atomIdx, 1.0, 0.92, false,
    );

    // 2. DEEPLY BOWED, SORROWFUL BORNEAN ORANGUTAN HEAD (tilted tenderly sideways & bowed down gazing at the burning forest!)
    const headPos = add(add(shldrCtr, mul(viewY, 0.24 * sc)), add(mul(viewX, 0.12 * sc), mul(viewZ, 0.36 * sc)));
    const sadLook = norm(add(add(mul(viewZ, 0.94), mul(viewY, -0.34)), mul(viewX, 0.14)));
    // Slight poignant sideways head tilt (`+0.16 * viewX`) — universal mammalian posture of quiet sorrow!
    const sadUp = norm(add(viewY, mul(viewX, 0.16)));
    addOrangutanHead(headPos, sadLook, sadUp, 0.48 * sc, pieceCursor++, comp, atomIdx);

    // 3. LEFT ARM CLINGING WEAKLY UP TO THE SCORCHED VERTICAL TRUNK (holding on for survival)
    const lShldr = add(shldrCtr, mul(viewX, -0.38 * sc));
    const lGrip = add(add(torsoCtr, mul(viewX, -0.50 * sc)), mul(viewY, 1.72 * sc));
    const lElbow = add(add(mul(add(lShldr, lGrip), 0.5), mul(viewX, -0.26 * sc)), mul(viewZ, 0.14 * sc));
    addApeLimb(
      [lShldr, mul(add(lShldr, lElbow), 0.5), lElbow, mul(add(lElbow, lGrip), 0.5), lGrip],
      [0.23 * sc, 0.20 * sc, 0.17 * sc, 0.15 * sc, 0.12 * sc],
      10, pieceCursor++, comp, atomIdx, 0.78, 0.72, true, true,
    );
    addGrippingHand(lGrip, viewY, sc, pieceCursor++, comp, atomIdx);

    // 4. RIGHT ARM DROOPING WEARILY ACROSS & DOWNWARD TO REST ON A LOWER BURNED LIMB / HUG ITS KNEE!
    //    (Replaces the high "cheering" arm with a defeated, heavy, heartbreakingly sad posture!)
    const rShldr = add(shldrCtr, mul(viewX, 0.40 * sc));
    const rGrip = add(add(torsoCtr, mul(viewX, 1.38 * sc)), add(mul(viewY, -0.22 * sc), mul(viewZ, 0.22 * sc)));
    const rElbow = add(add(mul(add(rShldr, rGrip), 0.5), add(mul(viewX, 0.28 * sc), mul(viewY, 0.04 * sc))), mul(viewZ, 0.18 * sc));
    // Supporting scorched branch beneath the weary outstretched right hand
    addScorchedBranch(
      [add(rGrip, add(mul(viewX, -0.95 * sc), mul(viewY, -0.45 * sc))), rGrip, add(rGrip, add(mul(viewX, 0.95 * sc), mul(viewY, 0.35 * sc)))],
      0.11 * sc, 0.045 * sc, 8, false, pieceCursor++, comp, atomIdx, 0.10,
    );
    addApeLimb(
      [rShldr, mul(add(rShldr, rElbow), 0.5), rElbow, mul(add(rElbow, rGrip), 0.5), rGrip],
      [0.23 * sc, 0.20 * sc, 0.17 * sc, 0.14 * sc, 0.12 * sc],
      10, pieceCursor++, comp, atomIdx, 0.90, 0.85, true, true,
    );
    addGrippingHand(rGrip, viewX, sc, pieceCursor++, comp, atomIdx);

    // 5. VULNERABLY TUCKED KNEES & CLINGING FEET PULLED CLOSE TO THE CHEST!
    const lHip = add(hipPos, mul(viewX, -0.26 * sc));
    const lKnee = add(add(hipPos, mul(viewX, -0.54 * sc)), add(mul(viewY, 0.05 * sc), mul(viewZ, 0.34 * sc)));
    const lFoot = add(add(torsoCtr, mul(viewX, -0.44 * sc)), mul(viewY, -0.92 * sc));
    addApeLimb(
      [lHip, mul(add(lHip, lKnee), 0.5), lKnee, mul(add(lKnee, lFoot), 0.5), lFoot],
      [0.25 * sc, 0.22 * sc, 0.19 * sc, 0.14 * sc, 0.08 * sc],
      10, pieceCursor++, comp, atomIdx, 0.76, 0.68, true, false,
    );
    addGrippingHand(lFoot, viewY, sc * 0.90, pieceCursor++, comp, atomIdx);

    const rHip = add(hipPos, mul(viewX, 0.20 * sc));
    const rKnee = add(add(hipPos, mul(viewX, 0.42 * sc)), add(mul(viewY, -0.18 * sc), mul(viewZ, 0.38 * sc)));
    const rFoot = add(add(torsoCtr, mul(viewX, -0.32 * sc)), mul(viewY, -1.14 * sc));
    addApeLimb(
      [rHip, mul(add(rHip, rKnee), 0.5), rKnee, mul(add(rKnee, rFoot), 0.5), rFoot],
      [0.25 * sc, 0.22 * sc, 0.19 * sc, 0.14 * sc, 0.08 * sc],
      10, pieceCursor++, comp, atomIdx, 0.76, 0.68, true, false,
    );
    addGrippingHand(rFoot, viewY, sc * 0.90, pieceCursor++, comp, atomIdx);

    // 6. 7,200+ SEAMLESS AREA-SAMPLED SILKY 3D BORNEAN ORANGUTAN HAIR STRANDS (`ss = 4`)!
    //    Continuous area-weighted barycentric sampling across every ape body triangle (zero clumpy spots!)
    const furPid = pieceCursor++;
    const furCdf = new Float64Array(furTris.length);
    let furTotalA = 0;
    for (let t = 0; t < furTris.length; t++) {
      furTotalA += furTris[t].area;
      furCdf[t] = furTotalA;
    }
    const nFur = Math.min(7600, Math.max(2800, furStrands));
    for (let k = 0; k < nFur && furTris.length > 0; k++) {
      const target = ((k + hash(k * 23 + seed)) / nFur) * furTotalA;
      let lo = 0, hi = furTris.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (furCdf[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      const tr = furTris[lo];
      let r1 = hash(k * 37 + seed * 101), r2 = hash(k * 53 + seed * 137);
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const r0 = 1 - r1 - r2;
      const root: V = [
        tr.a[0] * r0 + tr.b[0] * r1 + tr.c[0] * r2,
        tr.a[1] * r0 + tr.b[1] * r1 + tr.c[1] * r2,
        tr.a[2] * r0 + tr.b[2] * r1 + tr.c[2] * r2,
      ];
      const surfN = norm([
        tr.na[0] * r0 + tr.nb[0] * r1 + tr.nc[0] * r2,
        tr.na[1] * r0 + tr.nb[1] * r1 + tr.nc[1] * r2,
        tr.na[2] * r0 + tr.nb[2] * r1 + tr.nc[2] * r2,
      ]);
      const flowV = norm([
        tr.fa[0] * r0 + tr.fb[0] * r1 + tr.fc[0] * r2,
        tr.fa[1] * r0 + tr.fb[1] * r1 + tr.fc[1] * r2,
        tr.fa[2] * r0 + tr.fb[2] * r1 + tr.fc[2] * r2,
      ]);
      const [fu, fv] = basisFrom(surfN);
      const d0 = norm(add(flowV, add(mul(fu, (hash(k * 59) - 0.5) * 0.24), mul(fv, (hash(k * 67) - 0.5) * 0.24))));
      const droop = norm(add(mul(viewY, -0.94), mul(surfN, 0.20)));
      const fLen = (0.16 + 0.22 * hash(k * 71 + seed)) * tr.lScale * sc;
      const fWid = (0.011 + 0.005 * hash(k * 83 + seed)) * sc;
      const tone = hash(k * 97 + seed);

      const p1 = add(add(root, mul(d0, fLen * 0.48)), mul(droop, fLen * 0.18));
      const p2 = add(add(root, mul(d0, fLen * 0.88)), mul(droop, fLen * 0.50));
      const side = norm(cross(d0, Math.abs(d0[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0]));
      const bN = norm(cross(side, d0));
      const tan = norm(sub(p2, root));
      for (const sgn of [1, -1]) {
        const nVec = norm(add(mul(surfN, 0.76), mul(bN, 0.24 * sgn)));
        const b = P.length / 3;
        pushV(add(root, mul(side, -fWid)), nVec, tan, 4, 0.0, tone, furPid, 0.68, tone, comp, atomIdx);
        pushV(add(root, mul(side, fWid)), nVec, tan, 4, 0.0, tone, furPid, 0.68, tone, comp, atomIdx);
        pushV(add(p1, mul(side, -fWid * 0.55)), nVec, tan, 4, 0.52, tone, furPid, 0.30, tone, comp, atomIdx);
        pushV(add(p1, mul(side, fWid * 0.55)), nVec, tan, 4, 0.52, tone, furPid, 0.30, tone, comp, atomIdx);
        pushV(p2, nVec, tan, 4, 1.0, tone, furPid, 0.04, tone, comp, atomIdx);
        if (sgn > 0) IDX.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
        else IDX.push(b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3);
      }
    }
  }

  // =========================================================================
  // 3. ACTIVE 3D WILDFIRE FLAMES (`ss = 6`) & RISING SMOKE PLUMES (`ss = 7`)
  //    Engulfing the lower & peripheral charred limbs, creeping upward toward the orangutan!
  // =========================================================================
  /** Emit a sculpted, undulating, wind-swept 3D licking flame tongue (`ss = 6`). */
  const addFlameTongue = (
    root: V, upDir: V, swayDir: V, height: number, width: number,
    heatLayer: number, pid: number, comp: number, atomIdx: number,
  ) => {
    const up = norm(upDir);
    const sway = norm(sub(swayDir, mul(up, dot(swayDir, up))));
    const face = norm(cross(sway, up));
    const NU = 8, NW = 4;
    const stride = NW + 1;
    const ph = hash(pid * 29 + seed) * Math.PI * 2;

    for (const sgn of [1, -1]) {
      const vStart = P.length / 3;
      const triStart = IDX.length;
      for (let i = 0; i <= NU; i++) {
        const u = i / NU; // 0 = white-hot burning bark base -> 1 = curling crimson flame tip
        // Organic flickering wildfire flame silhouette: plump rounded base -> slender twisting tongue tip!
        const wEnv = Math.pow(Math.sin(Math.pow(u, 0.56) * Math.PI), 0.72) * (1.0 - 0.18 * u);
        const halfW = width * 0.5 * Math.max(0.012, wEnv);
        const waveSway = (Math.sin(u * Math.PI * 2.2 + ph) * 0.24 * u + u * u * 0.28) * height;
        const waveDepth = Math.cos(u * Math.PI * 1.9 - ph) * 0.14 * u * height;
        const spine = add(
          add(add(root, mul(up, u * height)), mul(sway, waveSway)),
          mul(face, waveDepth),
        );
        for (let j = 0; j <= NW; j++) {
          const v = j / NW; // 0..1 across flame width
          const x = (v - 0.5) * 2; // -1..+1
          const cup = (1 - x * x) * 0.14 * width * Math.sin(u * Math.PI) * sgn;
          const pos = add(add(spine, mul(sway, x * halfW)), mul(face, cup));
          pushV(pos, mul(face, sgn), up, 6, u, v, pid, Math.abs(x), heatLayer, comp, atomIdx);
        }
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NW; j++) {
        const a0 = vStart + i * stride + j;
        if (sgn > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
        else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
      }
      recomputeNormals(vStart, (NU + 1) * stride, triStart);
    }
  };

  // Ignite the lower & outer charred branches with active multi-layered 3D flames + rising spark streams!
  const orgGuardCenter = perchNode ? add(perchNode.n.p, mul(viewY, 0.35)) : null;
  const fireCands = limbNodes
    .map((n) => {
      const hNorm = (dot(n.p, viewY) - minY) / ySpan;
      const distOut = len(sub(n.p, molCenter));
      // Strongly prefer the lower 58% of the tree & outer lower branches (fire climbing up from below!)
      const score = (1.0 - hNorm) * 2.2 + distOut * 0.14 + hash(n.atomIdx * 47 + seed) * 0.55;
      return { n, hNorm, score };
    })
    .filter((c) => c.hNorm < 0.62 && (!orgGuardCenter || len(sub(c.n.p, orgGuardCenter)) > 1.75))
    .sort((a, b) => b.score - a.score);

  const nFires = Math.min(24, Math.max(10, Math.round(mol.heavyAtomCount * 0.38)));
  const firePts: V[] = [];
  for (const cand of fireCands) {
    if (firePts.length >= nFires) break;
    if (firePts.some((q) => len(sub(q, cand.n.p)) < 0.95)) continue;
    firePts.push(cand.n.p);
    const fPid = pieceCursor++;
    const intensity = Math.max(0.55, 1.35 - cand.hNorm * 1.15);
    // 3 nested licking 3D flame tongues per fire cluster (roaring outer orange -> bright golden mid -> incandescent core!)
    for (let fl = 0; fl < 3; fl++) {
      const ang = fl * 2.1 + hash(fPid * 19 + fl) * 0.9;
      const sway = norm(add(mul(viewX, Math.cos(ang)), mul(viewZ, Math.sin(ang))));
      const upTilt = norm(add(viewY, mul(sway, 0.24)));
      const hFl = (0.78 + 0.65 * hash(fPid * 31 + fl + seed)) * intensity * (fl === 2 ? 0.58 : fl === 1 ? 0.80 : 1.08);
      const wFl = (0.34 + 0.18 * hash(fPid * 43 + fl + seed)) * intensity * (fl === 2 ? 0.55 : fl === 1 ? 0.78 : 1.0);
      const off = add(mul(sway, (fl - 1) * 0.10), mul(viewY, -0.06));
      addFlameTongue(add(cand.n.p, off), upTilt, sway, hFl, wFl, fl / 2, pieceCursor++, cand.n.comp, cand.n.atomIdx);
    }
    // Dense curling stream of rising glowing sparks & tiny dark soot wisps lifting directly off every active flame!
    const sparkN = 10;
    for (let sp = 0; sp < sparkN; sp++) {
      const sf = (sp + hash(fPid * 53 + sp)) / sparkN;
      const drift = sf * sf * 0.75 + Math.sin(sf * 5.0 + fPid) * 0.25;
      const sx = (hash(fPid * 67 + sp * 13) - 0.5) * 0.65 + drift * 0.45;
      const sy = 0.55 + sf * (1.85 + 0.95 * intensity);
      const sz = (hash(fPid * 79 + sp * 19) - 0.5) * 0.55;
      const pSp = add(cand.n.p, add(add(mul(viewX, sx), mul(viewY, sy)), mul(viewZ, sz)));
      const isHot = sf < 0.62 || hash(fPid * 89 + sp) > 0.38;
      const sSz = (isHot ? 0.036 + 0.032 * (1 - sf * 0.5) : 0.032 + 0.028 * hash(fPid * 97 + sp));
      const [eu, ev] = basisFrom(norm([hash(sp * 11 + fPid) - 0.5, 0.8, hash(sp * 17 + fPid) - 0.5]));
      const fn = norm(cross(eu, ev));
      const b = P.length / 3;
      pushV(add(pSp, mul(eu, -sSz)), fn, eu, 5, 0, 0, pieceCursor, 0.0, isHot ? 1.0 : 0.0, cand.n.comp, cand.n.atomIdx);
      pushV(add(pSp, mul(ev, sSz * 0.7)), fn, eu, 5, 1, 0, pieceCursor, 0.0, isHot ? 1.0 : 0.0, cand.n.comp, cand.n.atomIdx);
      pushV(add(pSp, mul(eu, sSz)), fn, eu, 5, 1, 1, pieceCursor, 0.0, isHot ? 1.0 : 0.0, cand.n.comp, cand.n.atomIdx);
      pushV(add(pSp, mul(ev, -sSz * 0.7)), fn, eu, 5, 0, 1, pieceCursor, 0.0, isHot ? 1.0 : 0.0, cand.n.comp, cand.n.atomIdx);
      IDX.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }

  // =========================================================================
  // 4. FLOATING GLOWING PEAT-FIRE EMBERS & DRIFTING GREY ASH FLAKES (`ss = 5`)
  // =========================================================================
  const nEmbers = Math.min(110, Math.max(48, Math.round(mol.heavyAtomCount * 1.65)));
  for (let e = 0; e < nEmbers && limbNodes.length > 0; e++) {
    const node = limbNodes[Math.floor(hash(e * 59 + seed * 137) * limbNodes.length)];
    const isHotEmber = hash(e * 73 + seed) > 0.34;
    const off: V = [
      (hash(e * 17 + seed) - 0.5) * 3.8,
      (hash(e * 29 + seed) - 0.20) * 3.8,
      (hash(e * 41 + seed) - 0.5) * 2.6,
    ];
    const p = add(node.p, off);
    const sz = isHotEmber ? 0.052 + 0.048 * hash(e * 83) : 0.055 + 0.055 * hash(e * 89);
    const [eu, ev] = basisFrom(norm([hash(e * 11) - 0.5, hash(e * 13) - 0.5, hash(e * 19) - 0.5]));
    const fn = norm(cross(eu, ev));
    const b = P.length / 3;
    pushV(add(p, mul(eu, -sz)), fn, eu, 5, 0, 0, pieceCursor, 0.0, isHotEmber ? 1.0 : 0.0, node.comp, node.atomIdx);
    pushV(add(p, mul(ev, sz * 0.7)), fn, eu, 5, 1, 0, pieceCursor, 0.0, isHotEmber ? 1.0 : 0.0, node.comp, node.atomIdx);
    pushV(add(p, mul(eu, sz)), fn, eu, 5, 1, 1, pieceCursor, 0.0, isHotEmber ? 1.0 : 0.0, node.comp, node.atomIdx);
    pushV(add(p, mul(ev, -sz * 0.7)), fn, eu, 5, 0, 1, pieceCursor, 0.0, isHotEmber ? 1.0 : 0.0, node.comp, node.atomIdx);
    IDX.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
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
