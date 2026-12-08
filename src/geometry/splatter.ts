/**
 * Pollock "action painting" & Schiele graphite construction marks anchored to the small-molecule graph
 * (display geometry only; atomic coordinates are never mutated).
 * Vertex ssCode 3 + layer (3..7) encodes the paint colour layer.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

type V = [number, number, number];

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
const vnoise = (x: number, s: number) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i * 7919 + s * 104729) * (1 - u) + hash((i + 1) * 7919 + s * 104729) * u;
};

export interface SplatterOptions {
  seed: number;
  layers?: number;
  density?: number;
  skeins?: boolean;
  flicks?: boolean;
  drops?: number;
  dropReach?: number;
  dropSize?: number;
  flickReach?: number;
  flickDots?: boolean;
  /** Sketch construction lines along molecular bonds (Schiele). */
  sketch?: { passes: number; overshoot: number; jitter: number; radius: number };
}

const MAX_DROPS = 3200;

export function splatterMesh(m: MeshData, mol: Molecule, opt: SplatterOptions, scaleRadius = 8): MeshData {
  const seed = opt.seed | 0;
  const layers = opt.layers ?? 5;
  const density = opt.density ?? 1;
  const sc = Math.max(0.28, Math.min(1.0, scaleRadius / 15));

  const heavy = mol.atoms.filter((a) => a.isHeavy);
  const atoms = heavy.length >= 2 ? heavy : [...mol.atoms];
  if (atoms.length === 0) return m;

  const posOf = (idx: number): V => [mol.coords[3 * idx], mol.coords[3 * idx + 1], mol.coords[3 * idx + 2]];
  const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a: V) => Math.hypot(a[0], a[1], a[2]) || 1;
  const norm = (a: V): V => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  const P = Array.from(m.positions), N = Array.from(m.normals), SU = Array.from(m.surf), IN = Array.from(m.info);
  const TG = Array.from(m.tangents), PH = Array.from(m.phys), EL = Array.from(m.elem), RN = Array.from(m.run);
  const CT = Array.from(m.centers), ID = Array.from(m.indices);

  const push = (p: V, n: V, t: number, code: number, comp: number, tg: V, arc: number) => {
    P.push(...p);
    N.push(...n);
    SU.push(t, 0, 0, code);
    IN.push(comp, Math.round(t), 0.8, 0);
    TG.push(...tg);
    PH.push(arc * 2.4, 0, 0, 0);
    EL.push(0.15, 0.15, 0.18, 0.06);
    RN.push(0, comp + 1);
    CT.push(...p);
    return P.length / 3 - 1;
  };

  const sphere = (ctr: V, rad: number, t: number, code: number, comp: number, LA = 5, LO = 8) => {
    const base = P.length / 3;
    for (let a = 0; a <= LA; a++) {
      for (let b = 0; b < LO; b++) {
        const th = (Math.PI * a) / LA, ph = (2 * Math.PI * b) / LO;
        const n: V = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        push([ctr[0] + n[0] * rad, ctr[1] + n[1] * rad, ctr[2] + n[2] * rad], n, t, code, comp, [1, 0, 0], 0);
      }
    }
    for (let a = 0; a < LA; a++) {
      for (let b = 0; b < LO; b++) {
        const b1 = (b + 1) % LO;
        const i0 = base + a * LO + b, i1 = base + a * LO + b1, j0 = base + (a + 1) * LO + b, j1 = base + (a + 1) * LO + b1;
        ID.push(i0, i1, j0, i1, j1, j0);
      }
    }
  };

  // Adjacency among active atoms for pouring skeins along the molecular skeleton
  const activeSet = new Set(atoms.map((a) => a.index));
  const adj = new Map<number, number[]>();
  for (const a of atoms) adj.set(a.index, []);
  for (const b of mol.bonds) {
    if (activeSet.has(b.a) && activeSet.has(b.b)) {
      adj.get(b.a)!.push(b.b);
      adj.get(b.b)!.push(b.a);
    }
  }

  // --- 1. Skeins: poured ribbons looping around paths of the molecular graph ---
  const nSkeins = opt.skeins === false ? 0 : Math.max(2, Math.round(Math.max(3, atoms.length / 8) * density));
  for (let sk = 0; sk < nSkeins * layers; sk++) {
    const layer = sk % layers;
    const hs = sk * 131 + seed * 977;
    let cur = atoms[Math.floor(hash(hs) * atoms.length)].index;
    const walkLen = 5 + Math.floor(hash(hs + 1) * 10);
    const pts: { p: V; t: number; comp: number }[] = [];
    let prev = -1;
    for (let j = 0; j < walkLen; j++) {
      const a = mol.atoms[cur];
      const c = posOf(cur);
      const r = sc * (0.35 + 1.15 * vnoise(j * 0.4 + sk * 1.7, seed + 11));
      const off: V = [vnoise(j * 0.55, hs + 3) - 0.5, vnoise(j * 0.55, hs + 5) - 0.5, vnoise(j * 0.55, hs + 7) - 0.5];
      const o = norm(off);
      pts.push({ p: [c[0] + o[0] * r, c[1] + o[1] * r, c[2] + o[2] * r], t: a.t, comp: a.componentIndex });
      const nbrs = (adj.get(cur) ?? []).filter((x) => x !== prev);
      if (!nbrs.length) break;
      prev = cur;
      cur = nbrs[Math.floor(hash(hs + j * 17 + 9) * nbrs.length)];
    }
    if (pts.length < 3) continue;
    const SEG = 5, SUB = 4;
    const base0 = sc * (0.025 + 0.03 * hash(hs + 9));
    let prevRing = -1, arc = 0;
    let lastP: V | null = null;
    let ref: V = [0, 0, 1];
    for (let i = 0; i < pts.length - 1; i++) {
      for (let s = 0; s < SUB; s++) {
        const f = s / SUB;
        const p0 = pts[Math.max(0, i - 1)].p, p1 = pts[i].p, p2 = pts[i + 1].p, p3 = pts[Math.min(pts.length - 1, i + 2)].p;
        const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
        const p: V = [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1]), cr(p0[2], p1[2], p2[2], p3[2])];
        const T = norm(sub(p2, p1));
        if (Math.abs(T[0] * ref[0] + T[1] * ref[1] + T[2] * ref[2]) > 0.9) ref = [1, 0, 0];
        const e1 = norm(cross(T, ref)), e2 = cross(T, e1);
        if (lastP) arc += len(sub(p, lastP));
        lastP = p;
        const pool = Math.pow(vnoise(arc * 1.1, hs + 13), 2.5);
        const rad = base0 * (0.35 + 3.8 * pool);
        const ring = P.length / 3;
        for (let j = 0; j < SEG; j++) {
          const a = (2 * Math.PI * j) / SEG;
          const n: V = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
          push([p[0] + n[0] * rad, p[1] + n[1] * rad, p[2] + n[2] * rad], n, pts[i].t + f, 3 + layer, pts[i].comp, T, arc);
        }
        if (prevRing >= 0) {
          for (let j = 0; j < SEG; j++) {
            const j1 = (j + 1) % SEG;
            ID.push(prevRing + j, prevRing + j1, ring + j, prevRing + j1, ring + j1, ring + j);
          }
        }
        prevRing = ring;
      }
    }
  }

  // --- 2. Whipped flicks crossing between distant atoms ---
  const nFlicks = opt.flicks === false ? 0 : Math.max(4, Math.round((atoms.length / 2.5) * density));
  const maxReach = (opt.flickReach ?? 26) * sc;
  const minReach = 2.4 * sc;
  for (let f = 0; f < nFlicks; f++) {
    const hf = f * 613 + seed * 71 + 3;
    const atomA = atoms[Math.floor(hash(hf) * atoms.length)];
    const atomB = atoms[Math.floor(hash(hf + 1) * atoms.length)];
    const A0 = posOf(atomA.index), B0 = posOf(atomB.index);
    const dAB = len(sub(A0, B0));
    if (dAB > maxReach || dAB < minReach) continue;
    const over = opt.flickDots ? 0.14 + 0.24 * hash(hf + 12) : 0;
    const D0 = sub(B0, A0);
    const A: V = [A0[0] - D0[0] * over, A0[1] - D0[1] * over, A0[2] - D0[2] * over];
    const B: V = [B0[0] + D0[0] * over, B0[1] + D0[1] * over, B0[2] + D0[2] * over];
    const T = norm(sub(B, A));
    const ref2: V = Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = norm(cross(T, ref2)), e2 = cross(T, e1);
    const bow = (hash(hf + 2) < 0.5 ? -1 : 1) * sc * (0.4 + 1.4 * hash(hf + 9));
    const STEPS = 10, SEG = 4;
    let prev = -1;
    const lr = hash(hf + 3);
    const layer = opt.flickDots ? (lr < 0.5 ? 0 : lr < 0.8 ? 2 : 1) : (lr < 0.75 ? 0 : 4);
    const dotted = opt.flickDots && hash(hf + 14) < 0.45;
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS;
      const p: V = [
        A[0] + (B[0] - A[0]) * u + e1[0] * bow * Math.sin(Math.PI * u),
        A[1] + (B[1] - A[1]) * u + e1[1] * bow * Math.sin(Math.PI * u),
        A[2] + (B[2] - A[2]) * u + e1[2] * bow * Math.sin(Math.PI * u),
      ];
      const rad = sc * (0.018 + 0.055 * Math.pow(vnoise(u * 4, hf), 2));
      if (dotted) {
        if (hash(hf + i * 3) < 0.55) sphere(p, sc * (0.03 + 0.075 * Math.pow(hash(hf + i), 2)), atomA.t, 3 + layer, atomA.componentIndex, 3, 6);
        continue;
      }
      const ring = P.length / 3;
      for (let j = 0; j < SEG; j++) {
        const a = (2 * Math.PI * j) / SEG;
        const n: V = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
        push([p[0] + n[0] * rad, p[1] + n[1] * rad, p[2] + n[2] * rad], n, atomA.t + u, 3 + layer, atomA.componentIndex, T, u * 4);
      }
      if (prev >= 0) for (let j = 0; j < SEG; j++) { const j1 = (j + 1) % SEG; ID.push(prev + j, prev + j1, ring + j, prev + j1, ring + j1, ring + j); }
      prev = ring;
    }
    if (opt.flickDots && !dotted) {
      sphere(A, sc * (0.12 + 0.09 * hash(hf + 20)), atomA.t, 3 + layer, atomA.componentIndex, 4, 7);
      sphere(B, sc * (0.12 + 0.09 * hash(hf + 21)), atomB.t, 3 + layer, atomB.componentIndex, 4, 7);
    }
  }

  // --- 3. Sketch construction lines overshooting molecular bonds (Schiele) ---
  if (opt.sketch) {
    const sk = opt.sketch;
    const SEG = 4;
    for (const b of mol.bonds) {
      if (!activeSet.has(b.a) || !activeSet.has(b.b)) continue;
      const pA = posOf(b.a), pB = posOf(b.b);
      const T = norm(sub(pB, pA));
      const ref: V = Math.abs(T[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const e1 = norm(cross(T, ref)), e2 = cross(T, e1);
      for (let pass = 0; pass < sk.passes; pass++) {
        const hs = b.index * 37 + pass * 11 + seed * 101;
        if (hash(hs) > 0.72) continue;
        const osA = sk.overshoot * sc * (0.25 + 0.75 * hash(hs + 1));
        const osB = sk.overshoot * sc * (0.25 + 0.75 * hash(hs + 2));
        const jOff: V = [
          (hash(hs + 3) - 0.5) * 2 * sk.jitter * sc,
          (hash(hs + 4) - 0.5) * 2 * sk.jitter * sc,
          (hash(hs + 5) - 0.5) * 2 * sk.jitter * sc,
        ];
        const s0: V = [pA[0] - T[0] * osA + jOff[0], pA[1] - T[1] * osA + jOff[1], pA[2] - T[2] * osA + jOff[2]];
        const s1: V = [pB[0] + T[0] * osB + jOff[0], pB[1] + T[1] * osB + jOff[1], pB[2] + T[2] * osB + jOff[2]];
        const rad = sk.radius * sc * (0.65 + 0.6 * hash(hs + 6));
        const r0 = P.length / 3;
        for (let end = 0; end < 2; end++) {
          const pt = end === 0 ? s0 : s1;
          for (let j = 0; j < SEG; j++) {
            const a = (2 * Math.PI * j) / SEG;
            const n: V = [e1[0] * Math.cos(a) + e2[0] * Math.sin(a), e1[1] * Math.cos(a) + e2[1] * Math.sin(a), e1[2] * Math.cos(a) + e2[2] * Math.sin(a)];
            push([pt[0] + n[0] * rad, pt[1] + n[1] * rad, pt[2] + n[2] * rad], n, mol.atoms[b.a].t + end, 3, b.componentIndex, T, end);
          }
        }
        const r1 = r0 + SEG;
        for (let j = 0; j < SEG; j++) {
          const j1 = (j + 1) % SEG;
          ID.push(r0 + j, r0 + j1, r1 + j, r0 + j1, r1 + j1, r1 + j);
        }
      }
    }
  }

  // --- 4. Spatter droplets scattered around the atoms ---
  const dropsPerAtom = opt.drops ?? 0;
  if (dropsPerAtom > 0) {
    const reach = (opt.dropReach ?? 8) * sc * 0.45;
    const dropSize = (opt.dropSize ?? 0.35) * sc * 0.48;
    const totalDrops = Math.min(MAX_DROPS, Math.round(atoms.length * dropsPerAtom * density));
    for (let d = 0; d < totalDrops; d++) {
      const hd = d * 97 + seed * 313;
      const atom = atoms[Math.floor(hash(hd) * atoms.length)];
      const ctr = posOf(atom.index);
      const u = hash(hd + 1) * 2 - 1;
      const ph = hash(hd + 2) * Math.PI * 2;
      const sq = Math.sqrt(Math.max(0, 1 - u * u));
      const dist = reach * Math.pow(hash(hd + 3), 1.45);
      const p: V = [ctr[0] + sq * Math.cos(ph) * dist, ctr[1] + u * dist, ctr[2] + sq * Math.sin(ph) * dist];
      const rad = dropSize * (0.2 + 0.8 * Math.pow(hash(hd + 4), 2.2));
      const layer = Math.floor(hash(hd + 5) * layers);
      sphere(p, rad, atom.t, 3 + layer, atom.componentIndex, 3, 5);
    }
  }

  return {
    ...m,
    positions: new Float32Array(P),
    normals: new Float32Array(N),
    surf: new Float32Array(SU),
    info: new Float32Array(IN),
    tangents: new Float32Array(TG),
    phys: new Float32Array(PH),
    elem: new Float32Array(EL),
    run: new Float32Array(RN),
    centers: new Float32Array(CT),
    indices: new Uint32Array(ID),
    vertexCount: P.length / 3,
  };
}
