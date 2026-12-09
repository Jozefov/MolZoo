/**
 * Photorealistic Overgrown Forest Moss & Driftwood Ruin Diorama ("Forest Moss").
 *
 * Designed like a Cinema4D / Octane botanical architectural ruin sculpture over the molecular graph:
 *   - `ss = 0`: Crisp weathered architectural concrete/limestone ruin girders with flat top ledges,
 *               chipped edges, dark damp undersides & concrete micro-relief
 *   - `ss = 7`: Sharp angular dark-slate rock shards & fractured stone slabs wedged into mossy pockets
 *   - `ss = 6`: Ultra-dense 3D velvety chartreuse/emerald moss pom-pom clusters & arching woodland fern fronds
 *               (zero smooth low-poly blobs — real micro-blade botanical volume!)
 *   - `ss = 1`: 26,000+ hair-thin silky arching golden-olive sedge grass filaments & hanging under-arch roots
 *   - `ss = 2`: Deeply fissured, lightning-split rotting oak deadwood snags with ragged vertical wood planks
 *               and real 3D moss & grass sprouting directly from their lower bark
 *   - `ss = 3`: Clustered glossy burnt-sienna woodland toadstools with slender curved ivory stalks
 *   - `ss = 4`: Lush arching lilac-pink heather racemes & tiny crisp 5-petal white woodland wildflower stars
 *   - `ss = 5`: Three delicate photorealistic multi-species 3D butterflies (Peach-Mint Swallowtail,
 *               Velvet Blue Morpho, Golden Monarch)
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface TerrariumOptions {
  /** Number of hair-thin 3D sedge grass filaments (default 26000). */
  grassCount?: number;
  /** Number of gnarled split deadwood stumps (default 3). */
  stumps?: number;
  /** Number of miniature mushroom clusters (default 11). */
  mushrooms?: number;
  /** Number of heather & white wildflower clusters (default 34). */
  flowers?: number;
  /** Include sculpted 3D multi-species butterflies (default true). */
  butterfly?: boolean;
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

/** Deterministic crisp micro-chipped stone displacement. */
function chipNoise(x: number, y: number, z: number, seed: number): number {
  const s = seed * 0.71;
  const n1 = Math.sin(x * 2.4 + s) * Math.cos(y * 2.1 - s) + Math.sin(z * 2.7 + x * 1.5);
  const n2 = Math.cos(x * 5.8 - z * 4.9 + s) * Math.sin(y * 5.3 + x * 3.7);
  return n1 * 0.45 + n2 * 0.30;
}

export function buildTerrariumMesh(mol: Molecule, options: TerrariumOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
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
    PH.push(ao, dot(nrm, viewY), uVal, vVal);
    EL.push(0.50, 0.56, 0.42, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  interface SurfaceTri { a: V; b: V; c: V; n: V; area: number; upness: number; comp: number; atomIdx: number }
  const ruinTris: SurfaceTri[] = [];

  const addStoneTri = (a: V, b: V, c: V, ss: number, pieceId: number, comp: number, atomIdx: number, recordSurface = true) => {
    const cr = cross(sub(b, a), sub(c, a));
    const cl = len(cr);
    if (cl < 1e-6) return;
    const fn = mul(cr, 1 / cl);
    const upness = dot(fn, viewY);
    const tan = norm(sub(b, a));
    // Crisp architectural lighting: bright flat concrete faces & ledges, deep dramatic shadow on undersides!
    const ao = upness < -0.05
      ? Math.min(0.92, 0.58 + (-upness) * 0.40)
      : Math.max(0.02, 0.24 - upness * 0.22);
    const i0 = pushV(a, fn, tan, ss, 0.5, upness * 0.5 + 0.5, pieceId, ao, comp, atomIdx);
    const i1 = pushV(b, fn, tan, ss, 0.5, upness * 0.5 + 0.5, pieceId, ao, comp, atomIdx);
    const i2 = pushV(c, fn, tan, ss, 0.5, upness * 0.5 + 0.5, pieceId, ao, comp, atomIdx);
    IDX.push(i0, i1, i2);
    if (recordSurface) ruinTris.push({ a, b, c, n: fn, area: cl * 0.5, upness, comp, atomIdx });
  };

  // =========================================================================
  // 1. CRISP ARCHITECTURAL WEATHERED CONCRETE / LIMESTONE RUIN GIRDERS (`ss = 0`)
  //    Flat-planed brutalist slabs with sharp beveled ledges & chipped edges
  // =========================================================================
  const trails = extractFlowTrails(mol, visible);
  let pieceCursor = 1;

  // Crisp architectural beam cross-section: wide flat moss-shelf top, crisp chamfered walls, recessed soffit
  const beamProfile: [number, number][] = [
    [-0.62, 0.36], [0.62, 0.36],
    [0.68, 0.24], [0.58, -0.18],
    [0.44, -0.44], [-0.44, -0.44],
    [-0.58, -0.18], [-0.68, 0.24],
  ];
  const BP = beamProfile.length;

  const chipRock = (p: V, amp = 0.048): V => {
    const d1 = chipNoise(p[0], p[1], p[2], seed) * amp;
    const d2 = chipNoise(p[1] + 5.1, p[2] - 3.3, p[0] + 1.7, seed + 13) * amp;
    const d3 = chipNoise(p[2] - 2.4, p[0] + 7.2, p[1] - 4.1, seed + 29) * amp;
    return [p[0] + d1, p[1] + d2, p[2] + d3];
  };

  trails.forEach((trail, tIdx) => {
    const pid = pieceCursor++;
    const comp = trail.componentIndex;
    const nAt = trail.atoms.length;

    if (nAt === 1) {
      const atom = mol.atoms[trail.atoms[0]];
      const c = posOf(atom.index);
      const r = 0.64;
      const v: V[] = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        v.push(chipRock(add(c, add(add(mul(viewX, sx * r), mul(viewY, sy * r * 0.68)), mul(viewZ, sz * r))), 0.05));
      }
      const faces = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6]];
      for (const [f0, f1, f2, f3] of faces) {
        addStoneTri(v[f0], v[f1], v[f2], 0, pid, comp, atom.index);
        addStoneTri(v[f0], v[f2], v[f3], 0, pid, comp, atom.index);
      }
      return;
    }

    // 2 subdivisions per bond: preserves sharp architectural straight planes while allowing chipped breaks
    const pts: { p: V; atomIdx: number }[] = [];
    const nSegs = trail.closed ? nAt : nAt - 1;
    for (let s = 0; s < nSegs; s++) {
      const a = trail.atoms[s], b = trail.atoms[(s + 1) % nAt];
      const pa = posOf(a), pb = posOf(b);
      for (let subI = 0; subI < 2; subI++) {
        const f = subI / 2;
        pts.push({ p: add(mul(pa, 1 - f), mul(pb, f)), atomIdx: f < 0.5 ? a : b });
      }
    }
    if (!trail.closed) pts.push({ p: posOf(trail.atoms[nAt - 1]), atomIdx: trail.atoms[nAt - 1] });

    const M = pts.length;
    const rings: V[][] = [];
    for (let i = 0; i < M; i++) {
      const prev = trail.closed ? pts[(i - 1 + M) % M].p : pts[Math.max(0, i - 1)].p;
      const nxt = trail.closed ? pts[(i + 1) % M].p : pts[Math.min(M - 1, i + 1)].p;
      const tan = norm(sub(nxt, prev));
      let up = sub(viewY, mul(tan, dot(viewY, tan)));
      if (len(up) < 0.18) up = sub(viewZ, mul(tan, dot(viewZ, tan)));
      up = norm(up);
      const right = norm(cross(tan, up));

      const scale = (!trail.closed && nAt === 2 ? 0.72 : 1.0) * (0.88 + 0.24 * hash(tIdx * 37 + i * 11 + seed));
      const ring: V[] = [];
      for (let j = 0; j < BP; j++) {
        const [bx, by] = beamProfile[j];
        const rawPt = add(add(pts[i].p, mul(right, bx * scale)), mul(up, by * scale));
        ring.push(chipRock(rawPt, 0.048));
      }
      rings.push(ring);
    }

    const segMax = trail.closed ? M : M - 1;
    for (let i = 0; i < segMax; i++) {
      const r0 = rings[i], r1 = rings[(i + 1) % M];
      const ai = pts[i].atomIdx;
      for (let j = 0; j < BP; j++) {
        const j1 = (j + 1) % BP;
        addStoneTri(r0[j], r1[j], r1[j1], 0, pid, comp, ai);
        addStoneTri(r0[j], r1[j1], r0[j1], 0, pid, comp, ai);
      }
    }
    if (!trail.closed) {
      for (const [r, flip, ai] of [[rings[0], true, pts[0].atomIdx], [rings[M - 1], false, pts[M - 1].atomIdx]] as const) {
        const cPt = chipRock(mul(r.reduce((acc, q) => add(acc, q), [0, 0, 0] as V), 1 / BP), 0.04);
        for (let j = 0; j < BP; j++) {
          const j1 = (j + 1) % BP;
          if (flip) addStoneTri(cPt, r[j1], r[j], 0, pid, comp, ai);
          else addStoneTri(cPt, r[j], r[j1], 0, pid, comp, ai);
        }
      }
    }
  });

  // Flat weathered architectural terrace slabs inside molecular rings
  mol.rings.forEach((ring, rIdx) => {
    const rAt = ring.atoms.filter((i) => visible[i]);
    if (rAt.length < 3 || rAt.length > 8) return;
    const pid = pieceCursor++;
    const comp = mol.atoms[rAt[0]].componentIndex;
    let ctr: V = [0, 0, 0];
    for (const ai of rAt) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAt.length);
    const thick = 0.22;
    const topC = chipRock(add(ctr, mul(viewY, thick)), 0.035);
    const botC = chipRock(sub(ctr, mul(viewY, thick)), 0.035);
    for (let i = 0; i < rAt.length; i++) {
      const a = posOf(rAt[i]), b = posOf(rAt[(i + 1) % rAt.length]);
      const aT = chipRock(add(a, mul(viewY, thick * (0.85 + 0.25 * hash(rIdx * 17 + i + seed)))), 0.035);
      const bT = chipRock(add(b, mul(viewY, thick * (0.85 + 0.25 * hash(rIdx * 17 + ((i + 1) % rAt.length) + seed)))), 0.035);
      const aB = chipRock(sub(a, mul(viewY, thick * 0.9)), 0.035);
      const bB = chipRock(sub(b, mul(viewY, thick * 0.9)), 0.035);
      addStoneTri(topC, aT, bT, 0, pid, comp, rAt[i]);
      addStoneTri(botC, bB, aB, 0, pid, comp, rAt[i]);
    }
  });

  // Build area × upness-weighted CDF over the weathered concrete ruin (also populates front-facing crevices & ring terraces!)
  const cdf = new Float64Array(ruinTris.length);
  let totalW = 0;
  for (let t = 0; t < ruinTris.length; t++) {
    const tr = ruinTris[t];
    const frontFace = Math.abs(dot(tr.n, viewZ)) * 0.48;
    const effUp = Math.max(tr.upness, frontFace - 0.05);
    const upWeight = effUp > -0.15 ? Math.pow(effUp + 0.48, 1.85) : 0.08;
    totalW += tr.area * upWeight;
    cdf[t] = totalW;
  }

  const pickRuinPt = (uRand: number, kSeed: number) => {
    let lo = 0, hi = ruinTris.length - 1;
    const target = uRand * totalW;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const tr = ruinTris[lo];
    let r1 = hash(kSeed * 31 + seed * 131), r2 = hash(kSeed * 47 + seed * 157);
    if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const r0 = 1 - r1 - r2;
    const pos: V = [
      tr.a[0] * r0 + tr.b[0] * r1 + tr.c[0] * r2,
      tr.a[1] * r0 + tr.b[1] * r1 + tr.c[1] * r2,
      tr.a[2] * r0 + tr.b[2] * r1 + tr.c[2] * r2,
    ];
    return { pos, n: tr.n, upness: tr.upness, comp: tr.comp, atomIdx: tr.atomIdx };
  };

  // =========================================================================
  // 2. SHARP FRACTURED DARK-SLATE ROCK SHARDS WEDGED INTO LEDGES (`ss = 7`)
  //    Matching the crisp dark angular slate stones perched among the moss!
  // =========================================================================
  const nShards = Math.min(24, Math.max(10, Math.round(mol.heavyAtomCount * 0.36)));
  for (let sh = 0; sh < nShards && ruinTris.length > 0; sh++) {
    const sp = pickRuinPt(hash(sh * 53 + seed * 23), sh + 200);
    const pid = pieceCursor++;
    const [uAx, vAx, wAx] = basisFrom(norm(add(sp.n, mul(viewY, 0.35))));
    const sx = 0.24 + 0.34 * hash(sh * 17 + seed);
    const sy = 0.14 + 0.20 * hash(sh * 29 + seed);
    const sz = 0.16 + 0.26 * hash(sh * 41 + seed);
    // Sharp chiseled 7-vertex angular slate wedge
    const pts7: V[] = [
      add(sp.pos, add(mul(uAx, -sx), mul(vAx, -sz * 0.6))),
      add(sp.pos, add(mul(uAx, sx * 0.9), mul(vAx, -sz * 0.8))),
      add(sp.pos, add(mul(uAx, sx * 0.65), mul(vAx, sz * 0.9))),
      add(sp.pos, add(mul(uAx, -sx * 0.8), mul(vAx, sz * 0.7))),
      add(sp.pos, add(add(mul(uAx, -sx * 0.35), mul(vAx, -sz * 0.2)), mul(wAx, sy * 1.15))),
      add(sp.pos, add(add(mul(uAx, sx * 0.55), mul(vAx, sz * 0.15)), mul(wAx, sy * 0.88))),
      add(sp.pos, mul(wAx, -sy * 0.45)),
    ];
    const tris: [number, number, number][] = [
      [0, 1, 4], [1, 5, 4], [1, 2, 5], [2, 3, 5], [3, 4, 5], [3, 0, 4],
      [0, 6, 1], [1, 6, 2], [2, 6, 3], [3, 6, 0],
    ];
    for (const [a, b, c] of tris) addStoneTri(pts7[a], pts7[b], pts7[c], 7, pid, sp.comp, sp.atomIdx, false);
  }

  // Ultra-fine curved 3D botanical blade / moss shoot emitter
  const emitSilkBlade = (
    root: V, growDir: V, droopDir: V, length: number, width: number,
    ss: number, tone: number, pid: number, comp: number, atomIdx: number, macroN: V,
    baseAO = 0.82,
  ) => {
    const d0 = norm(growDir);
    const p1 = add(add(root, mul(d0, length * 0.48)), mul(droopDir, length * 0.18));
    const p2 = add(add(root, mul(d0, length * 0.88)), mul(droopDir, length * 0.56));
    const side = norm(cross(d0, Math.abs(d0[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0]));
    const bN = norm(cross(side, d0));
    const tan = norm(sub(p2, root));

    const l0 = add(root, mul(side, -width));
    const r0 = add(root, mul(side, width));
    const l1 = add(p1, mul(side, -width * 0.54));
    const r1 = add(p1, mul(side, width * 0.54));

    for (const sign of [1, -1]) {
      const nVec = norm(add(mul(macroN, 0.68), mul(bN, 0.32 * sign)));
      const b = P.length / 3;
      pushV(l0, nVec, tan, ss, 0.0, tone, pid, baseAO, comp, atomIdx);
      pushV(r0, nVec, tan, ss, 0.0, tone, pid, baseAO, comp, atomIdx);
      pushV(l1, nVec, tan, ss, 0.52, tone, pid, baseAO * 0.42, comp, atomIdx);
      pushV(r1, nVec, tan, ss, 0.52, tone, pid, baseAO * 0.42, comp, atomIdx);
      pushV(p2, nVec, tan, ss, 1.0, tone, pid, 0.02, comp, atomIdx);
      if (sign > 0) IDX.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
      else IDX.push(b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3);
    }
  };

  // =========================================================================
  // 3. GNARLED, LIGHTNING-SPLIT ROTTING OAK DEADWOOD SNAGS (`ss = 2`)
  //    + REAL 3D VELVETY MOSS & GRASS SPROUTING RIGHT OUT OF THE LOWER BARK!
  // =========================================================================
  const stumpCount = options.stumps ?? Math.min(3, Math.max(2, Math.round(mol.heavyAtomCount / 18)));
  const candidates = mol.atoms
    .filter((a) => visible[a.index])
    .map((a) => {
      const p = posOf(a.index);
      return { atom: a, p, yScore: dot(p, viewY) + 0.3 * hash(a.index * 19 + seed) };
    })
    .sort((a, b) => b.yScore - a.yScore);

  const chosenStumps: { p: V; comp: number; atomIdx: number }[] = [];
  for (const cand of candidates) {
    if (chosenStumps.length >= stumpCount) break;
    if (chosenStumps.some((q) => len(sub(q.p, cand.p)) < 3.4)) continue;
    chosenStumps.push({ p: cand.p, comp: cand.atom.componentIndex, atomIdx: cand.atom.index });
  }

  let highestPeakPos: V | null = null;
  let highestPeakY = -Infinity;

  const buildSplitOakSnag = (
    origin: V, axisDir: V, hTotal: number, rBase: number, pid: number, comp: number, atomIdx: number, trackPeak: boolean,
  ) => {
    const axis = norm(axisDir);
    const [uAx, vAx] = basisFrom(axis);
    const segs = 20;
    const ringsN = 12;
    const baseV = P.length / 3;
    const stride = segs + 1;

    // Dramatic lightning-split vertical plank silhouette (razor-jagged dual spires!)
    const shards: number[] = [];
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const twinSpire = Math.cos(a * 2 + pid) * 0.34;
      const jagged = ((j % 3 === 0 ? 0.24 : -0.10) + (hash(pid * 47 + j * 13 + seed) - 0.5) * 0.28);
      shards.push(twinSpire + jagged);
    }

    for (let ri = 0; ri < ringsN; ri++) {
      const f = ri / (ringsN - 1);
      const flare = Math.pow(1 - f, 3.0) * 0.92;
      const rCur = rBase * (0.86 - 0.38 * f + flare);
      const bendU = Math.sin(f * Math.PI * 0.9 + pid) * rBase * 0.36 * f;
      const bendV = Math.cos(f * Math.PI * 0.8 - pid) * rBase * 0.22 * f;
      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const twist = ang + f * 0.45;
        // Sharp deep vertical bark ridges & hollow split channel
        const furrow = 0.32 * Math.sin(twist * 9 + pid) + 0.16 * Math.cos(twist * 17 - f * 4);
        const hLift = f * hTotal + (f > 0.45 ? Math.pow((f - 0.45) / 0.55, 1.3) * shards[jj] * hTotal * 0.46 : 0);
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(
          add(add(origin, mul(axis, hLift - 0.32)), add(mul(uAx, bendU), mul(vAx, bendV))),
          mul(radial, rCur * (1 + furrow)),
        );
        if (trackPeak && f === 1 && dot(pos, viewY) > highestPeakY) {
          highestPeakY = dot(pos, viewY);
          highestPeakPos = pos;
        }
        const barkAO = Math.min(0.95, Math.max(0.05, 0.52 - furrow * 1.45));
        pushV(pos, radial, axis, 2, f, jj / segs, pid, barkAO, comp, atomIdx);
      }
    }
    const triStart = IDX.length;
    for (let ri = 0; ri < ringsN - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = baseV + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    // Recompute crisp 3D normals across every bark ridge
    const vCount = ringsN * stride;
    const accN = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - baseV;
        accN[3 * li] += cx; accN[3 * li + 1] += cy; accN[3 * li + 2] += cz;
      }
    }
    for (let li = 0; li < vCount; li++) {
      const l = Math.hypot(accN[3 * li], accN[3 * li + 1], accN[3 * li + 2]);
      if (l > 1e-6) {
        N[3 * (baseV + li)] = accN[3 * li] / l;
        N[3 * (baseV + li) + 1] = accN[3 * li + 1] / l;
        N[3 * (baseV + li) + 2] = accN[3 * li + 2] / l;
      }
    }

    // Sprout real lush 3D moss & wispy grass directly onto the lower 45% of the rotting trunk!
    const barkMossPid = pieceCursor++;
    for (let k = 0; k < 180; k++) {
      const hf = Math.pow(hash(k * 23 + pid * 13 + seed), 1.4) * 0.48;
      const ang = hash(k * 37 + pid * 19 + seed) * Math.PI * 2;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const rM = rBase * (0.92 - 0.36 * hf + Math.pow(1 - hf, 3.0) * 0.90);
      const mPos = add(add(origin, mul(axis, hf * hTotal - 0.20)), mul(radial, rM * 0.96));
      const grow = norm(add(mul(radial, 0.72), mul(viewY, 0.68)));
      const isMoss = hash(k * 53 + pid) > 0.30;
      emitSilkBlade(
        mPos,
        grow,
        norm(add(mul(radial, 0.5), mul(viewY, -0.6))),
        isMoss ? 0.14 + 0.14 * hash(k * 61 + pid) : 0.36 + 0.34 * hash(k * 67 + pid),
        isMoss ? 0.036 : 0.015,
        isMoss ? 6 : 1,
        hash(k * 71 + pid),
        barkMossPid,
        comp,
        atomIdx,
        norm(add(radial, mul(viewY, 0.6))),
        0.75,
      );
    }
  };

  chosenStumps.forEach((st, sIdx) => {
    const pid = pieceCursor++;
    const isHero = sIdx === 0;
    const hTotal = isHero ? 2.65 : 1.55 + 0.68 * hash(sIdx * 31 + seed);
    const rBase = isHero ? 0.42 : 0.28 + 0.08 * hash(sIdx * 41 + seed);
    const axis = add(add(viewY, mul(viewX, (hash(sIdx * 53 + seed) - 0.5) * 0.28)), mul(viewZ, (hash(sIdx * 67 + seed) - 0.5) * 0.22));
    buildSplitOakSnag(st.p, axis, hTotal, rBase, pid, st.comp, st.atomIdx, true);
    if (isHero) {
      // Twin lightning-split sister plank beside the hero snag (just like the reference photo!)
      buildSplitOakSnag(
        add(st.p, mul(viewX, -0.32)),
        add(axis, mul(viewX, -0.30)),
        hTotal * 0.78,
        rBase * 0.58,
        pieceCursor++,
        st.comp,
        st.atomIdx,
        false,
      );
      // Low gnarled mossy root gripping the concrete ruin
      buildSplitOakSnag(
        add(st.p, mul(viewX, 0.28)),
        add(mul(viewX, 0.86), mul(viewY, 0.14)),
        1.25,
        rBase * 0.44,
        pieceCursor++,
        st.comp,
        st.atomIdx,
        false,
      );
    }
  });

  // =========================================================================
  // 4. ULTRA-DENSE 3D VELVETY MOSS POM-POM CLUSTERS & WOODLAND FERN SPRAYS (`ss = 6`)
  //    ZERO smooth plastic domes! Thousands of tiny plump overlapping chartreuse-emerald shoots
  //    blanketing the rock ledges with true Cinema4D micro-foliage silhouette!
  // =========================================================================
  const nMossMats = Math.min(920, Math.max(420, Math.round(totalW * 5.2)));
  for (let m = 0; m < nMossMats && ruinTris.length > 0; m++) {
    const sp = pickRuinPt((m + hash(m * 19 + seed)) / nMossMats, m + 400);
    if (sp.upness < -0.18) continue;
    const [uAx, vAx] = basisFrom(sp.n);
    const pid = pieceCursor++;
    const matTone = hash(m * 47 + seed);
    const macroN = norm(add(sp.n, mul(viewY, 0.72)));
    // Tight velvet moss rosette cluster of 14 tiny plump overlapping shoots!
    const shoots = 14;
    for (let s = 0; s < shoots; s++) {
      const ang = (s / shoots) * Math.PI * 2 + hash(m * 31 + s * 17 + seed) * 0.7;
      const radR = Math.sqrt(hash(m * 43 + s * 23 + seed)) * 0.34;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const root = add(add(sp.pos, mul(radial, radR)), mul(sp.n, 0.012));
      const grow = norm(add(add(mul(sp.n, 0.65), mul(viewY, 0.55)), mul(radial, 0.55 + 0.55 * hash(m * 59 + s))));
      const droop = norm(add(mul(radial, 0.8), mul(viewY, -0.5)));
      const mLen = 0.16 + 0.22 * hash(m * 73 + s * 11 + seed);
      const mWid = 0.036 + 0.022 * hash(m * 89 + s * 13 + seed);
      emitSilkBlade(root, grow, droop, mLen, mWid, 6, matTone, pid, sp.comp, sp.atomIdx, macroN, 0.84);
    }

    // Crisp multi-pinnae arching woodland fern sprays spilling over the mossy edges (~18% of mats!)
    if (sp.upness > 0.02 && m % 5 === 0) {
      const fAng = hash(m * 131 + seed) * Math.PI * 2;
      const fOut = add(mul(uAx, Math.cos(fAng)), mul(vAx, Math.sin(fAng)));
      const fDir = norm(add(mul(fOut, 0.82), mul(viewY, 0.54)));
      const fSide = norm(cross(fDir, viewY));
      const fLen = 0.68 + 0.52 * hash(m * 137 + seed);
      for (let p = 1; p <= 8; p++) {
        const pf = p / 8;
        const node = add(add(sp.pos, mul(fDir, pf * fLen)), mul(viewY, -0.28 * pf * pf * fLen + 0.06));
        const pinnaL = 0.24 * Math.sin(pf * Math.PI * 0.90);
        for (const sgn of [-1, 1]) {
          const pDir = norm(add(mul(fSide, sgn * 0.84), mul(fDir, 0.44)));
          emitSilkBlade(node, pDir, mul(viewY, -0.38), pinnaL, 0.040, 6, 0.78, pid, sp.comp, sp.atomIdx, macroN, 0.48);
        }
      }
    }
  }

  // =========================================================================
  // 5. 26,000+ BILLOWING CLOUDS OF HAIR-THIN SUNLIT SEDGE GRASS (`ss = 1`)
  //    + DELICATE HANGING ROOT TENDRILS DRAPING BENEATH LOWER STONE ARCHES!
  // =========================================================================
  const grassTarget = Math.min(28000, Math.max(14000, options.grassCount ?? Math.round(totalW * 135)));
  const nTufts = Math.round(grassTarget / 22);
  for (let c = 0; c < nTufts && ruinTris.length > 0; c++) {
    const sp = pickRuinPt((c + hash(c * 29 + seed)) / nTufts, c + 1000);
    const [uAx, vAx] = basisFrom(sp.n);
    const isHanging = sp.upness < -0.14;
    const isSunlitDrySedge = hash(c * 43 + seed) > 0.36;
    const bladesInTuft = isHanging ? 7 : 20 + Math.floor(hash(c * 59 + seed) * 9);
    const tuftTone = hash(c * 71 + seed);
    const pid = pieceCursor++;
    const macroN = norm(add(sp.n, mul(viewY, 0.65)));

    for (let b = 0; b < bladesInTuft; b++) {
      const ang = (b / bladesInTuft) * Math.PI * 2 + hash(c * 83 + b * 17 + seed) * 0.65;
      const spreadR = Math.sqrt(hash(c * 97 + b * 23 + seed)) * (isSunlitDrySedge ? 0.36 : 0.44);
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const root = add(add(sp.pos, mul(radial, spreadR)), mul(sp.n, 0.014));

      const splay = 0.42 + 0.92 * hash(c * 103 + b * 29 + seed);
      const growDir = isHanging
        ? norm(add(mul(viewY, -0.84), mul(radial, 0.56)))
        : norm(add(add(mul(viewY, 0.66), mul(sp.n, 0.42)), mul(radial, splay)));
      const droopDir = isHanging
        ? norm(add(mul(viewY, -1.0), mul(radial, 0.25)))
        : norm(add(mul(radial, 0.92), mul(viewY, -0.64)));

      // Ultra-fine hair-thin curving sedge grass filaments!
      const bLen = isHanging
        ? 0.88 + 1.05 * hash(c * 113 + b + seed)
        : isSunlitDrySedge
          ? 0.54 + 0.68 * hash(c * 113 + b + seed)
          : 0.28 + 0.36 * hash(c * 127 + b + seed);
      const bWid = isHanging ? 0.013 : isSunlitDrySedge ? 0.013 : 0.017;
      emitSilkBlade(root, growDir, droopDir, bLen, bWid, 1, tuftTone, pid, sp.comp, sp.atomIdx, macroN, 0.72);
    }
  }

  // =========================================================================
  // 6. WOODLAND BURNT-SIENNA MUSHROOM CLUSTERS (`ss = 3`)
  // =========================================================================
  const addMushroom = (origin: V, upDir: V, scale: number, pid: number, comp: number, atomIdx: number) => {
    const [uAx, vAx, wAx] = basisFrom(upDir);
    const segs = 12;
    const stemH = 0.38 * scale;
    const capR = 0.27 * scale;
    const prof: { z: number; r: number; u: number; ao: number; bend: number }[] = [
      { z: -0.04 * scale, r: 0.060 * scale, u: 0.0, ao: 0.72, bend: 0 },
      { z: stemH * 0.55, r: 0.044 * scale, u: 0.22, ao: 0.34, bend: 0.04 * scale },
      { z: stemH, r: 0.050 * scale, u: 0.42, ao: 0.52, bend: 0.06 * scale },
      { z: stemH * 0.94, r: capR * 0.96, u: 0.50, ao: 0.66, bend: 0.06 * scale },
      { z: stemH * 1.05, r: capR * 1.06, u: 0.62, ao: 0.14, bend: 0.06 * scale },
      { z: stemH * 1.34, r: capR * 0.78, u: 0.82, ao: 0.05, bend: 0.06 * scale },
      { z: stemH * 1.54, r: capR * 0.32, u: 0.95, ao: 0.02, bend: 0.06 * scale },
      { z: stemH * 1.60, r: 0.01, u: 1.0, ao: 0.0, bend: 0.06 * scale },
    ];
    const baseV = P.length / 3;
    for (let ri = 0; ri < prof.length; ri++) {
      const pr = prof[ri];
      const ctr = add(add(origin, mul(wAx, pr.z)), mul(uAx, pr.bend));
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const wobble = ri >= 4 && ri <= 5 ? 1 + 0.09 * Math.sin(ang * 3 + pid) : 1;
        const pos = add(ctr, mul(radial, pr.r * wobble));
        const nrm = ri < 3 ? radial : ri === 3 ? mul(wAx, -1) : norm(add(mul(radial, 0.55), mul(wAx, 0.85)));
        pushV(pos, nrm, wAx, 3, pr.u, j / segs, pid, pr.ao, comp, atomIdx);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < prof.length - 1; ri++) for (let j = 0; j < segs; j++) {
      const a0 = baseV + ri * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  const nMushClusters = options.mushrooms ?? Math.min(12, Math.max(5, Math.round(mol.heavyAtomCount * 0.22)));
  const mushPts: V[] = [];
  for (let attempt = 0; attempt < nMushClusters * 6 && mushPts.length < nMushClusters && ruinTris.length > 0; attempt++) {
    const sp = pickRuinPt(hash(attempt * 37 + seed * 71), attempt + 5000);
    if (sp.upness < 0.20) continue;
    if (mushPts.some((q) => len(sub(q, sp.pos)) < 1.3)) continue;
    mushPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const clusterN = 3 + Math.floor(hash(attempt * 53 + seed) * 2);
    for (let m = 0; m < clusterN; m++) {
      const ang = (m / clusterN) * Math.PI * 2 + attempt;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const orig = add(sp.pos, mul(radial, m === 0 ? 0 : 0.16 + 0.12 * hash(attempt * 19 + m)));
      const upDir = norm(add(mul(viewY, 0.80), mul(radial, m === 0 ? 0.1 : 0.42)));
      addMushroom(orig, upDir, m === 0 ? 1.15 : 0.62 + 0.36 * hash(attempt * 29 + m), pid, sp.comp, sp.atomIdx);
    }
  }

  // =========================================================================
  // 7. LUSH ARCHING LILAC-PINK HEATHER RACEMES & CRISP WHITE WOODLAND STARS (`ss = 4`)
  // =========================================================================
  const nFlowerClusters = options.flowers ?? Math.min(38, Math.max(16, Math.round(mol.heavyAtomCount * 0.62)));
  for (let fc = 0; fc < nFlowerClusters && ruinTris.length > 0; fc++) {
    const sp = pickRuinPt(hash(fc * 43 + seed * 89), fc + 9000);
    if (sp.upness < 0.04) continue;
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.n);
    const isWhiteTiny = hash(fc * 61 + seed) > 0.52;
    const tone = isWhiteTiny ? 0.94 : 0.12 + 0.45 * hash(fc * 73 + seed);
    const nSpikes = isWhiteTiny ? 14 : 7;
    for (let k = 0; k < nSpikes; k++) {
      const ang = (k / nSpikes) * Math.PI * 2 + hash(fc * 17 + k) * 0.8;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const baseP = add(add(sp.pos, mul(radial, 0.32 * hash(fc * 23 + k))), mul(sp.n, 0.08));
      const stemDir = norm(add(mul(viewY, 0.56), mul(radial, 0.78)));
      const sLen = isWhiteTiny ? 0.38 + 0.34 * hash(fc * 31 + k) : 0.92 + 0.58 * hash(fc * 31 + k);
      const nFlorets = isWhiteTiny ? 6 : 20;
      for (let fl = 0; fl < nFlorets; fl++) {
        const f = isWhiteTiny ? 0.92 : 0.20 + (fl / nFlorets) * 0.80;
        // Graceful botanical droop along heather raceme!
        const center = add(add(baseP, mul(stemDir, f * sLen)), mul(viewY, -0.18 * f * f * sLen));
        const pAng = fl * 2.39996 + k;
        const pDir = norm(add(mul(radial, Math.cos(pAng)), mul(cross(stemDir, radial), Math.sin(pAng))));
        const pLen = isWhiteTiny ? 0.15 : 0.22 * (1.22 - 0.42 * f);
        const pWid = isWhiteTiny ? 0.068 : 0.088;
        emitSilkBlade(center, norm(add(pDir, mul(stemDir, 0.34))), mul(pDir, 0.30), pLen, pWid, 4, tone, pid, sp.comp, sp.atomIdx, viewY, 0.14);
      }
    }
  }

  // =========================================================================
  // 8. THREE PHOTOREALISTIC MULTI-SPECIES 3D BUTTERFLIES (`ss = 5`)
  //    (0: Velvet Blue Morpho, 1: Peach-Crimson-Mint Woodland Swallowtail matching reference,
  //     2: Golden Autumn Monarch)
  // =========================================================================
  const addBeautifulButterfly = (perchPos: V, fwdHint: V, scale: number, speciesIdx: number, wingSpread: number) => {
    const pid = pieceCursor + (3 - (pieceCursor % 3)) + (speciesIdx % 3);
    pieceCursor = pid + 3;
    const bFwd = norm(fwdHint);
    const bUp = norm(sub(viewY, mul(bFwd, dot(viewY, bFwd))));
    const bSide = norm(cross(bFwd, bUp));
    const bodyBack = add(perchPos, mul(bFwd, -0.32 * scale));
    const bodyHead = add(perchPos, mul(bFwd, 0.26 * scale));
    emitSilkBlade(bodyBack, bFwd, mul(bUp, -0.04), 0.60 * scale, 0.042 * scale, 5, 0.0, pid, 0, 0, bUp, 0.25);

    for (const wingSign of [-1, 1]) {
      const pitch = wingSpread + (wingSign > 0 ? 0.10 : 0.26);
      const wOut = norm(add(mul(bSide, wingSign * Math.cos(pitch)), mul(bUp, Math.sin(pitch))));
      const wNorm = norm(cross(bFwd, mul(wOut, wingSign)));
      const rootF = add(perchPos, mul(bFwd, 0.09 * scale));
      const foreCurve: [number, number, number, number][] = [
        [0.24, 0.14, 0.30, 0.96], [0.44, 0.42, 0.56, 0.98], [0.58, 0.78, 0.86, 0.96],
        [0.54, 1.06, 1.00, 0.86], [0.34, 1.08, 0.98, 0.70], [0.14, 0.96, 0.94, 0.56],
        [-0.04, 0.82, 0.86, 0.42], [-0.16, 0.60, 0.70, 0.28], [-0.18, 0.30, 0.40, 0.16], [-0.14, 0.08, 0.16, 0.08],
      ];
      const rootH = add(perchPos, mul(bFwd, -0.06 * scale));
      const hindCurve: [number, number, number, number][] = [
        [0.04, 0.48, 0.56, 0.52], [-0.08, 0.76, 0.86, 0.42], [-0.26, 0.82, 0.96, 0.30],
        [-0.44, 0.72, 0.98, 0.20], [-0.58, 0.54, 0.96, 0.14], [-0.62, 0.34, 0.84, 0.10],
        [-0.50, 0.18, 0.62, 0.06], [-0.32, 0.08, 0.34, 0.04],
      ];
      const emitCurvedWing = (origin: V, contour: [number, number, number, number][]) => {
        for (const sideS of [1, -1]) {
          const nBase = mul(wNorm, sideS);
          const midPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => [
            add(add(add(origin, mul(bFwd, fO * scale * 0.52)), mul(wOut, oO * scale * 0.52)), mul(wNorm, 0.07 * scale * Math.sin(uR * Math.PI) * wingSign)),
            uR * 0.52,
            vS,
          ]);
          const rimPts: [V, number, number][] = contour.map(([fO, oO, uR, vS]) => [
            add(add(origin, mul(bFwd, fO * scale)), mul(wOut, oO * scale)),
            uR,
            vS,
          ]);
          for (let i = 0; i < contour.length - 1; i++) {
            const [mA, muA, mvA] = midPts[i], [mB, muB, mvB] = midPts[i + 1];
            const [rA, ruA, rvA] = rimPts[i], [rB, ruB, rvB] = rimPts[i + 1];
            const i0 = pushV(origin, nBase, bFwd, 5, 0.04, 0.5, pid, 0.18, 0, 0);
            const imA = pushV(mA, nBase, bFwd, 5, muA, mvA, pid, 0.08, 0, 0);
            const imB = pushV(mB, nBase, bFwd, 5, muB, mvB, pid, 0.08, 0, 0);
            const irA = pushV(rA, nBase, bFwd, 5, ruA, rvA, pid, 0.02, 0, 0);
            const irB = pushV(rB, nBase, bFwd, 5, ruB, rvB, pid, 0.02, 0, 0);
            if (sideS * wingSign > 0) IDX.push(i0, imA, imB, imA, irA, irB, imA, irB, imB);
            else IDX.push(i0, imB, imA, imA, irB, irA, imA, imB, irB);
          }
        }
      };
      emitCurvedWing(rootF, foreCurve);
      emitCurvedWing(rootH, hindCurve);
    }
    for (const aSign of [-1, 1]) {
      const antDir = norm(add(add(mul(bFwd, 0.76), mul(bUp, 0.54)), mul(bSide, aSign * 0.34)));
      emitSilkBlade(bodyHead, antDir, mul(bUp, 0.18), 0.28 * scale, 0.010 * scale, 5, 0.0, pid, 0, 0, bUp, 0.2);
    }
  };

  if (options.butterfly !== false && highestPeakPos) {
    // Hero butterfly perched gracefully on the lightning-split oak snag (matching reference photo!)
    addBeautifulButterfly(add(add(highestPeakPos, mul(viewY, -0.04)), mul(viewX, 0.12)), add(mul(viewX, 0.72), mul(viewZ, 0.42)), 1.02, 1, 0.62);
    const leftAnchor = candidates.find((c) => dot(sub(c.p, highestPeakPos!), viewX) < -2.2) ?? candidates[Math.min(2, candidates.length - 1)];
    if (leftAnchor) {
      addBeautifulButterfly(add(add(leftAnchor.p, mul(viewY, 1.85)), mul(viewZ, 0.55)), add(add(mul(viewX, -0.68), mul(viewY, 0.28)), mul(viewZ, 0.48)), 0.92, 0, 0.48);
    }
    const rightAnchor = candidates.find((c) => len(sub(c.p, highestPeakPos!)) > 3.2 && c !== leftAnchor);
    if (rightAnchor) {
      addBeautifulButterfly(add(add(rightAnchor.p, mul(viewY, 1.32)), add(mul(viewX, 0.80), mul(viewZ, 0.60))), add(add(mul(viewX, 0.55), mul(viewY, -0.22)), mul(viewZ, 0.62)), 0.84, 2, 0.54);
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
