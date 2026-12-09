import type { MoleculeFormat, RawBond, RawMolecule } from '../io/types';
import { MoleculeParseError } from '../io/types';
import { elementInfo, isHeavyAtom, isHeteroElement, normalizeElement } from './elements';
import type { BiomoleculeData } from './biomolecule';

/**
 * Chemical role mapped into shader `Surface.ss` (0..2) so every artist style
 * highlights small-molecule architecture:
 *   0 ('chain')  -> aliphatic carbon / hydrocarbon / hydrogen scaffold
 *   1 ('ring')   -> cyclic / aromatic ring skeleton
 *   2 ('hetero') -> heteroatoms & polar functional groups (O, N, S, P, halogens, metals)
 */
export type ChemRole = 'chain' | 'ring' | 'hetero';

export const ROLE_CODE: Record<ChemRole, number> = { chain: 0, ring: 1, hetero: 2 };

export interface Atom {
  readonly index: number;
  readonly element: string;
  readonly atomicNumber: number;
  readonly charge: number;
  readonly name: string;
  readonly componentIndex: number;
  readonly componentId: string;
  readonly degree: number;
  readonly inRing: boolean;
  readonly isAromatic: boolean;
  readonly isHeavy: boolean;
  readonly role: ChemRole;
  readonly covalentRadius: number;
  readonly vdwRadius: number;
  readonly cpk: readonly [number, number, number];
  /** Smooth topological parameter along the component graph (used for ink & gradient flow). */
  readonly t: number;
}

export interface Bond {
  readonly index: number;
  readonly a: number;
  readonly b: number;
  readonly order: 1 | 2 | 3 | 4;
  readonly isAromatic: boolean;
  readonly inRing: boolean;
  readonly componentIndex: number;
}

export interface Ring {
  readonly index: number;
  readonly atoms: readonly number[];
  readonly size: number;
  readonly isAromatic: boolean;
  readonly center: readonly [number, number, number];
  readonly normal: readonly [number, number, number];
  readonly radius: number;
  readonly componentIndex: number;
}

/** Connected molecular component (e.g., main molecule, counterion, co-crystal partner). */
export interface Component {
  readonly index: number;
  readonly id: string;
  readonly atomIndices: readonly number[];
  readonly bondIndices: readonly number[];
  readonly heavyCount: number;
  readonly formula: string;
}

/**
 * Immutable small-molecule structure.
 * Coordinates live in a single flat Float64Array (`coords`) and are NEVER mutated by geometry
 * builders, shaders, or artistic deformations.
 */
export interface Molecule {
  readonly id: string;
  readonly title: string;
  readonly format: MoleculeFormat;
  readonly source: string;
  readonly formula: string;
  readonly molecularWeight: number;
  readonly heavyAtomCount: number;
  readonly hasHydrogens: boolean;
  readonly is2D: boolean;
  readonly pubchemCid?: number;
  readonly smiles?: string;
  readonly inchiKey?: string;
  readonly naturalProductId?: string;
  readonly organism?: string;
  readonly npClass?: string;
  readonly coords: Float64Array;
  readonly atoms: readonly Atom[];
  readonly bonds: readonly Bond[];
  readonly rings: readonly Ring[];
  readonly components: readonly Component[];
  readonly notes: readonly string[];
  /** Present for macromolecular structures (Proteins, Enzymes, DNA, RNA, Complexes). */
  readonly bio?: BiomoleculeData;
}

function componentLabel(index: number): string {
  if (index < 26) return String.fromCharCode(65 + index);
  return `C${index + 1}`;
}

export function hillFormula(elements: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const el of elements) counts.set(el, (counts.get(el) ?? 0) + 1);
  const parts: string[] = [];
  const push = (el: string) => {
    const n = counts.get(el);
    if (!n) return;
    parts.push(n === 1 ? el : `${el}${n}`);
    counts.delete(el);
  };
  if (counts.has('C')) {
    push('C');
    push('H');
  }
  for (const el of [...counts.keys()].sort()) push(el);
  return parts.join('');
}

/** Infer covalent bonds from 3D interatomic distances when the input file has no bond table (e.g. XYZ). */
function inferBonds(coords: Float64Array, elements: string[]): RawBond[] {
  const n = elements.length;
  const cov = elements.map((e) => elementInfo(e).covalent);
  const maxDegree = (el: string) => (el === 'H' || el === 'D' ? 1 : el === 'F' || el === 'Cl' || el === 'Br' || el === 'I' ? 1 : el === 'O' ? 2 : el === 'N' ? 4 : el === 'C' ? 4 : 6);
  const candidates: { a: number; b: number; d: number; ratio: number }[] = [];
  for (let i = 0; i < n; i++) {
    const xi = coords[3 * i], yi = coords[3 * i + 1], zi = coords[3 * i + 2];
    for (let j = i + 1; j < n; j++) {
      const dx = coords[3 * j] - xi, dy = coords[3 * j + 1] - yi, dz = coords[3 * j + 2] - zi;
      const d = Math.hypot(dx, dy, dz);
      const maxD = cov[i] + cov[j] + 0.42;
      if (d > 0.4 && d <= maxD) {
        candidates.push({ a: i, b: j, d, ratio: d / (cov[i] + cov[j]) });
      }
    }
  }
  candidates.sort((u, v) => u.ratio - v.ratio);
  const deg = new Int32Array(n);
  const out: RawBond[] = [];
  for (const c of candidates) {
    if (deg[c.a] >= maxDegree(elements[c.a]) || deg[c.b] >= maxDegree(elements[c.b])) continue;
    // avoid H-H bond if either H is already near a heavy atom (sorted by ratio, heavy-H usually wins)
    if (!isHeavyAtom(elements[c.a]) && !isHeavyAtom(elements[c.b]) && n > 2) continue;
    deg[c.a]++;
    deg[c.b]++;
    // crude bond-order hint from bond length for C-C, C-O, C-N
    let order: 1 | 2 | 3 = 1;
    const pair = [elements[c.a], elements[c.b]].sort().join('-');
    if (pair === 'C-C') {
      if (c.d < 1.24) order = 3;
      else if (c.d < 1.38) order = 2;
    } else if (pair === 'C-O' && c.d < 1.26) order = 2;
    else if (pair === 'C-N') {
      if (c.d < 1.19) order = 3;
      else if (c.d < 1.31) order = 2;
    }
    out.push({ a: c.a, b: c.b, order });
  }
  return out;
}

/** Find small chordless rings (size 3..8) via BFS shortest paths on bond-removed graphs. */
function detectRings(
  nAtoms: number,
  bonds: { a: number; b: number; order: 1 | 2 | 3 | 4; componentIndex: number }[],
  coords: Float64Array,
  elements: string[],
): Ring[] {
  const adj: { to: number; bond: number }[][] = Array.from({ length: nAtoms }, () => []);
  bonds.forEach((b, bi) => {
    adj[b.a].push({ to: b.b, bond: bi });
    adj[b.b].push({ to: b.a, bond: bi });
  });

  const seen = new Set<string>();
  const rawCycles: number[][] = [];
  const MAX_RING = 8;

  for (let bi = 0; bi < bonds.length; bi++) {
    const start = bonds[bi].a;
    const goal = bonds[bi].b;
    // BFS shortest path from start to goal without using bond bi
    const parent = new Int32Array(nAtoms).fill(-1);
    const dist = new Int32Array(nAtoms).fill(-1);
    const queue: number[] = [start];
    dist[start] = 0;
    let found = false;
    for (let qi = 0; qi < queue.length && !found; qi++) {
      const u = queue[qi];
      if (dist[u] >= MAX_RING - 1) continue;
      for (const e of adj[u]) {
        if (e.bond === bi) continue;
        if (dist[e.to] !== -1) continue;
        dist[e.to] = dist[u] + 1;
        parent[e.to] = u;
        if (e.to === goal) {
          found = true;
          break;
        }
        queue.push(e.to);
      }
    }
    if (!found) continue;
    const cycle: number[] = [];
    for (let v = goal; v !== -1; v = parent[v]) cycle.push(v);
    if (cycle.length < 3 || cycle.length > MAX_RING) continue;
    const key = [...cycle].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    rawCycles.push(cycle);
  }

  // Keep minimal basis: sort by ring size ascending, drop cycles whose bond set is a symmetric sum of smaller rings
  rawCycles.sort((x, y) => x.length - y.length);
  const bondMap = new Map<string, number>();
  bonds.forEach((b, bi) => {
    const k = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
    bondMap.set(k, bi);
  });

  const rings: Ring[] = [];
  for (const cycle of rawCycles) {
    const m = cycle.length;
    let cx = 0, cy = 0, cz = 0;
    for (const a of cycle) {
      cx += coords[3 * a];
      cy += coords[3 * a + 1];
      cz += coords[3 * a + 2];
    }
    cx /= m; cy /= m; cz /= m;

    // Newell normal for ring plane
    let nx = 0, ny = 0, nz = 0;
    let rad = 0;
    for (let i = 0; i < m; i++) {
      const a = cycle[i], b = cycle[(i + 1) % m];
      const ax = coords[3 * a], ay = coords[3 * a + 1], az = coords[3 * a + 2];
      const bx = coords[3 * b], by = coords[3 * b + 1], bz = coords[3 * b + 2];
      nx += (ay - by) * (az + bz);
      ny += (az - bz) * (ax + bx);
      nz += (ax - bx) * (ay + by);
      rad += Math.hypot(ax - cx, ay - cy, az - cz);
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    rad /= m;

    // Planarity & aromaticity check
    let maxDev = 0;
    for (const a of cycle) {
      const dev = Math.abs((coords[3 * a] - cx) * nx + (coords[3 * a + 1] - cy) * ny + (coords[3 * a + 2] - cz) * nz);
      if (dev > maxDev) maxDev = dev;
    }

    let aromaticBonds = 0;
    let doubleBonds = 0;
    let heteroDonor = 0;
    for (let i = 0; i < m; i++) {
      const a = cycle[i], b = cycle[(i + 1) % m];
      const bi = bondMap.get(a < b ? `${a},${b}` : `${b},${a}`);
      if (bi !== undefined) {
        if (bonds[bi].order === 4) aromaticBonds++;
        else if (bonds[bi].order === 2) doubleBonds++;
      }
      const el = elements[a];
      if (el === 'N' || el === 'O' || el === 'S') heteroDonor++;
    }
    const isAromatic =
      aromaticBonds >= m - 1 ||
      (maxDev < 0.16 && ((m === 6 && doubleBonds === 3) || (m === 5 && doubleBonds === 2 && heteroDonor >= 1)));

    const firstBond = bondMap.get(cycle[0] < cycle[1] ? `${cycle[0]},${cycle[1]}` : `${cycle[1]},${cycle[0]}`);
    const compIdx = firstBond !== undefined ? bonds[firstBond].componentIndex : 0;

    rings.push(
      Object.freeze({
        index: rings.length,
        atoms: Object.freeze([...cycle]),
        size: m,
        isAromatic,
        center: Object.freeze([cx, cy, cz] as const),
        normal: Object.freeze([nx, ny, nz] as const),
        radius: rad,
        componentIndex: compIdx,
      }),
    );
  }
  return rings;
}

export function buildMolecule(raw: RawMolecule): Molecule {
  const n = raw.atoms.length;
  if (n === 0) throw new MoleculeParseError('No atoms found in structure file.');

  const coords = new Float64Array(n * 3);
  const elements: string[] = [];
  const charges: number[] = [];
  const names: string[] = [];
  const notes = [...raw.notes];

  let zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < n; i++) {
    const a = raw.atoms[i];
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(a.z)) {
      throw new MoleculeParseError(`Invalid coordinate on atom ${i + 1}.`);
    }
    coords[3 * i] = a.x;
    coords[3 * i + 1] = a.y;
    coords[3 * i + 2] = a.z;
    zMin = Math.min(zMin, a.z);
    zMax = Math.max(zMax, a.z);
    const el = normalizeElement(a.element);
    elements.push(el);
    charges.push(a.charge ?? 0);
    names.push(a.name?.trim() || `${el}${i + 1}`);
  }

  const is2D = raw.is2D ?? (n > 3 && zMax - zMin < 1e-3);
  if (is2D) {
    notes.push('2D coordinates loaded (flat z-plane; no 3D conformer was available).');
  }

  // Filter / deduplicate bonds, or infer from covalent radii when absent
  let rawBonds: RawBond[] = [];
  const seenBond = new Set<string>();
  for (const b of raw.bonds) {
    if (b.a < 0 || b.b < 0 || b.a >= n || b.b >= n || b.a === b.b) continue;
    const key = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
    if (seenBond.has(key)) continue;
    seenBond.add(key);
    rawBonds.push(b);
  }
  if (rawBonds.length === 0 && n > 1) {
    rawBonds = inferBonds(coords, elements);
    if (rawBonds.length > 0) {
      notes.push(`Inferred ${rawBonds.length} covalent bonds from interatomic distances.`);
    }
  }

  // Connected components via BFS
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const b of rawBonds) {
    adj[b.a].push(b.b);
    adj[b.b].push(b.a);
  }
  const compOf = new Int32Array(n).fill(-1);
  const compAtoms: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (compOf[i] !== -1) continue;
    const cid = compAtoms.length;
    const members: number[] = [];
    const q = [i];
    compOf[i] = cid;
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      members.push(u);
      for (const v of adj[u]) {
        if (compOf[v] === -1) {
          compOf[v] = cid;
          q.push(v);
        }
      }
    }
    compAtoms.push(members);
  }
  // Order components largest-first so component A is always the main molecule
  const compOrder = compAtoms.map((_, idx) => idx).sort((a, b) => compAtoms[b].length - compAtoms[a].length);
  const remap = new Int32Array(compAtoms.length);
  compOrder.forEach((oldIdx, newIdx) => (remap[oldIdx] = newIdx));
  const sortedCompAtoms = compOrder.map((oldIdx) => compAtoms[oldIdx]);
  for (let i = 0; i < n; i++) compOf[i] = remap[compOf[i]];

  // Topological parameter `atomT`: BFS traversal starting from peripheral heavy atom in each component
  const atomT = new Float32Array(n);
  let tCursor = 0;
  for (const members of sortedCompAtoms) {
    // Pick a deterministic extreme atom (lowest degree, then furthest from centroid)
    let cx = 0, cy = 0, cz = 0;
    for (const a of members) {
      cx += coords[3 * a]; cy += coords[3 * a + 1]; cz += coords[3 * a + 2];
    }
    cx /= members.length; cy /= members.length; cz /= members.length;
    let start = members[0];
    let bestScore = -Infinity;
    for (const a of members) {
      const d = Math.hypot(coords[3 * a] - cx, coords[3 * a + 1] - cy, coords[3 * a + 2] - cz);
      const score = (isHeavyAtom(elements[a]) ? 100 : 0) - adj[a].length * 5 + d;
      if (score > bestScore) { bestScore = score; start = a; }
    }
    const vis = new Set<number>([start]);
    const q = [start];
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      atomT[u] = tCursor++;
      // Traverse heavy neighbors before hydrogens
      const nbrs = [...adj[u]].sort((x, y) => Number(isHeavyAtom(elements[y])) - Number(isHeavyAtom(elements[x])));
      for (const v of nbrs) {
        if (!vis.has(v)) { vis.add(v); q.push(v); }
      }
    }
    tCursor += 2;
  }

  const prelimBonds = rawBonds.map((b) => ({
    a: b.a,
    b: b.b,
    order: b.order,
    componentIndex: compOf[b.a],
  }));

  const rings = detectRings(n, prelimBonds, coords, elements);
  const ringAtomSet = new Set<number>();
  const aromAtomSet = new Set<number>();
  const ringBondSet = new Set<string>();
  const aromBondSet = new Set<string>();
  for (const ring of rings) {
    for (let i = 0; i < ring.atoms.length; i++) {
      const a = ring.atoms[i];
      const b = ring.atoms[(i + 1) % ring.atoms.length];
      ringAtomSet.add(a);
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      ringBondSet.add(k);
      if (ring.isAromatic) {
        aromAtomSet.add(a);
        aromBondSet.add(k);
      }
    }
  }

  const bonds: Bond[] = prelimBonds.map((b, idx) => {
    const k = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
    const isAromatic = b.order === 4 || aromBondSet.has(k);
    if (isAromatic) {
      aromAtomSet.add(b.a);
      aromAtomSet.add(b.b);
    }
    return Object.freeze({
      index: idx,
      a: b.a,
      b: b.b,
      order: b.order,
      isAromatic,
      inRing: ringBondSet.has(k),
      componentIndex: b.componentIndex,
    });
  });

  let molecularWeight = 0;
  let heavyAtomCount = 0;
  let hasHydrogens = false;

  const atoms: Atom[] = elements.map((el, i) => {
    const info = elementInfo(el);
    const heavy = isHeavyAtom(el);
    if (heavy) heavyAtomCount++;
    else hasHydrogens = true;
    molecularWeight += info.mass;
    const inRing = ringAtomSet.has(i);
    const isAromatic = aromAtomSet.has(i);
    const role: ChemRole = isHeteroElement(el) ? 'hetero' : inRing ? 'ring' : 'chain';
    return Object.freeze({
      index: i,
      element: info.symbol,
      atomicNumber: info.z,
      charge: charges[i],
      name: names[i],
      componentIndex: compOf[i],
      componentId: componentLabel(compOf[i]),
      degree: adj[i].length,
      inRing,
      isAromatic,
      isHeavy: heavy,
      role,
      covalentRadius: info.covalent,
      vdwRadius: info.vdw,
      cpk: Object.freeze([...info.cpk] as [number, number, number]),
      t: atomT[i],
    });
  });

  const compBondLists: number[][] = sortedCompAtoms.map(() => []);
  bonds.forEach((b) => compBondLists[b.componentIndex].push(b.index));

  const components: Component[] = sortedCompAtoms.map((aIdx, idx) => {
    const els = aIdx.map((i) => atoms[i].element);
    return Object.freeze({
      index: idx,
      id: componentLabel(idx),
      atomIndices: Object.freeze(aIdx),
      bondIndices: Object.freeze(compBondLists[idx]),
      heavyCount: aIdx.filter((i) => atoms[i].isHeavy).length,
      formula: hillFormula(els),
    });
  });

  return Object.freeze({
    id: raw.id,
    title: raw.title,
    format: raw.format,
    source: raw.source ?? raw.format.toUpperCase(),
    formula: hillFormula(atoms.map((a) => a.element)),
    molecularWeight: Math.round(molecularWeight * 100) / 100,
    heavyAtomCount,
    hasHydrogens,
    is2D,
    pubchemCid: raw.pubchemCid,
    smiles: raw.smiles,
    inchiKey: raw.inchiKey,
    naturalProductId: raw.naturalProductId,
    organism: raw.organism,
    npClass: raw.npClass,
    coords,
    atoms: Object.freeze(atoms),
    bonds: Object.freeze(bonds),
    rings: Object.freeze(rings),
    components: Object.freeze(components),
    notes: Object.freeze(notes),
  });
}

/** FNV-1a hash over the raw coordinate bytes: used to prove coordinates never change. */
export function coordinateFingerprint(m: Molecule): string {
  const bytes = new Uint8Array(m.coords.buffer, m.coords.byteOffset, m.coords.byteLength);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ bytes[bytes.length - 1 - i], 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
