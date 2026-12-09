/**
 * Unified Biomolecular Builder: transforms raw macromolecular atom records from
 * mmCIF, BinaryCIF (.bcif), or PDB into an immutable `Molecule` with full `bio` metadata:
 *   - Polymer chains (Protein, DNA, RNA) with modified residues stitched cleanly
 *   - Non-polymer ligands, glycans, ions, and waters cleanly classified
 *   - Fast O(N) polymer bonds + O(N^2) bond & ring detection on small-molecule ligands (< 400 atoms)
 *   - Header secondary structure OR automatic client-side Kabsch-Sander DSSP
 *   - SSE segment extraction (`SSESegment[]`) for sculptural & artist styles
 *   - Automatic 4.5 A binding-pocket & non-covalent contact detection
 *   - Exact 1:1 mapping between `mol.components` and `mol.bio.entities` for multi-style WebGL2 rendering
 */
import type { MoleculeFormat, RawBond } from '../io/types';
import { MoleculeParseError } from '../io/types';
import { elementInfo, isHeavyAtom, isHeteroElement, normalizeElement } from './elements';
import { Atom, Bond, ChemRole, Component, hillFormula, Molecule, Ring } from './molecule';
import {
  BiomoleculeData,
  BUFFER_ARTIFACTS,
  classifyCompId,
  detectRoleHint,
  EntityKind,
  inferModality,
  Residue,
  SecondaryStructure,
  SSESegment,
  StructureEntity,
} from './biomolecule';
import { assignSecondaryStructure } from '../geometry/dssp';
import { detectBindingPockets } from '../geometry/pocket';

export interface MacroRawAtom {
  element: string;
  name: string;
  x: number;
  y: number;
  z: number;
  chainId: string;
  seqId: number;
  insCode?: string;
  compId: string;
  isHet: boolean;
  bFactor: number;
  occupancy: number;
  charge?: number;
  entityDesc?: string;
  /** Optional explicit entity polymer type from mmCIF `_entity_poly.type`. */
  polyTypeHint?: 'protein' | 'dna' | 'rna';
}

export interface MacroHeaderSS {
  chainId: string;
  startSeq: number;
  endSeq: number;
  kind: 'helix' | 'sheet';
}

export interface RawBiomolecule {
  id: string;
  title: string;
  format: MoleculeFormat;
  source?: string;
  pdbId?: string;
  uniprotId?: string;
  resolution?: number;
  expMethod?: string;
  modelCount?: number;
  activeModel?: number;
  hasAssemblies?: boolean;
  activeAssembly?: string;
  isPredictedConfidence?: boolean;
  atoms: MacroRawAtom[];
  explicitBonds?: RawBond[];
  crosslinks?: [number, number][];
  headerSS?: MacroHeaderSS[];
  notes: string[];
}

function dist3(coords: Float64Array, a: number, b: number): number {
  return Math.hypot(
    coords[3 * a] - coords[3 * b],
    coords[3 * a + 1] - coords[3 * b + 1],
    coords[3 * a + 2] - coords[3 * b + 2],
  );
}

/** Fast O(k^2) intra-residue / ligand bond inference for small atom groups (k <= 400). */
function inferGroupBonds(coords: Float64Array, atomIndices: readonly number[], elements: readonly string[]): RawBond[] {
  const m = atomIndices.length;
  if (m < 2 || m > 450) return [];
  const cov = atomIndices.map((ai) => elementInfo(elements[ai]).covalent);
  const maxDeg = (el: string) =>
    el === 'H' || el === 'D' || el === 'F' || el === 'Cl' || el === 'Br' || el === 'I'
      ? 1
      : el === 'O'
        ? 2
        : el === 'N' || el === 'C'
          ? 4
          : 6;
  const cands: { i: number; j: number; d: number; ratio: number }[] = [];
  for (let i = 0; i < m; i++) {
    const ai = atomIndices[i];
    const xi = coords[3 * ai], yi = coords[3 * ai + 1], zi = coords[3 * ai + 2];
    for (let j = i + 1; j < m; j++) {
      const aj = atomIndices[j];
      const d = Math.hypot(coords[3 * aj] - xi, coords[3 * aj + 1] - yi, coords[3 * aj + 2] - zi);
      const maxD = cov[i] + cov[j] + 0.42;
      if (d > 0.4 && d <= maxD) {
        cands.push({ i, j, d, ratio: d / (cov[i] + cov[j]) });
      }
    }
  }
  cands.sort((u, v) => u.ratio - v.ratio);
  const deg = new Int32Array(m);
  const out: RawBond[] = [];
  for (const c of cands) {
    const elA = elements[atomIndices[c.i]];
    const elB = elements[atomIndices[c.j]];
    if (deg[c.i] >= maxDeg(elA) || deg[c.j] >= maxDeg(elB)) continue;
    if (!isHeavyAtom(elA) && !isHeavyAtom(elB) && m > 2) continue;
    deg[c.i]++;
    deg[c.j]++;
    let order: 1 | 2 | 3 = 1;
    const pair = [elA, elB].sort().join('-');
    if (pair === 'C-C') {
      if (c.d < 1.24) order = 3;
      else if (c.d < 1.38) order = 2;
    } else if (pair === 'C-O' && c.d < 1.26) order = 2;
    else if (pair === 'C-N') {
      if (c.d < 1.19) order = 3;
      else if (c.d < 1.31) order = 2;
    }
    out.push({ a: atomIndices[c.i], b: atomIndices[c.j], order });
  }
  return out;
}

/** Detect small rings (size 3..8) only on small-molecule ligand / glycan atom subsets. */
function detectLigandRings(
  atomIndices: readonly number[],
  groupBonds: readonly { a: number; b: number; order: 1 | 2 | 3 | 4 }[],
  coords: Float64Array,
  elements: readonly string[],
  componentIndex: number,
  ringIndexOffset: number,
): Ring[] {
  const m = atomIndices.length;
  if (m < 3 || m > 350 || groupBonds.length < 3) return [];
  const localOf = new Map<number, number>();
  atomIndices.forEach((ai, li) => localOf.set(ai, li));
  const adj: { to: number; bi: number }[][] = Array.from({ length: m }, () => []);
  groupBonds.forEach((b, bi) => {
    const la = localOf.get(b.a), lb = localOf.get(b.b);
    if (la === undefined || lb === undefined) return;
    adj[la].push({ to: lb, bi });
    adj[lb].push({ to: la, bi });
  });
  const seen = new Set<string>();
  const rings: Ring[] = [];
  const bondMap = new Map<string, number>();
  groupBonds.forEach((b, bi) => {
    const k = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
    bondMap.set(k, bi);
  });

  for (let bi = 0; bi < groupBonds.length; bi++) {
    const start = localOf.get(groupBonds[bi].a);
    const goal = localOf.get(groupBonds[bi].b);
    if (start === undefined || goal === undefined) continue;
    const parent = new Int32Array(m).fill(-1);
    const dist = new Int32Array(m).fill(-1);
    const q: number[] = [start];
    dist[start] = 0;
    let found = false;
    for (let qi = 0; qi < q.length && !found; qi++) {
      const u = q[qi];
      if (dist[u] >= 7) continue;
      for (const e of adj[u]) {
        if (e.bi === bi || dist[e.to] !== -1) continue;
        dist[e.to] = dist[u] + 1;
        parent[e.to] = u;
        if (e.to === goal) { found = true; break; }
        q.push(e.to);
      }
    }
    if (!found) continue;
    const cycle: number[] = [];
    for (let v = goal; v !== -1; v = parent[v]) cycle.push(atomIndices[v]);
    if (cycle.length < 3 || cycle.length > 8) continue;
    const key = [...cycle].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);

    const kLen = cycle.length;
    let cx = 0, cy = 0, cz = 0;
    for (const a of cycle) { cx += coords[3 * a]; cy += coords[3 * a + 1]; cz += coords[3 * a + 2]; }
    cx /= kLen; cy /= kLen; cz /= kLen;
    let nx = 0, ny = 0, nz = 0, rad = 0;
    for (let i = 0; i < kLen; i++) {
      const a = cycle[i], b = cycle[(i + 1) % kLen];
      const ax = coords[3 * a], ay = coords[3 * a + 1], az = coords[3 * a + 2];
      const bx = coords[3 * b], by = coords[3 * b + 1], bz = coords[3 * b + 2];
      nx += (ay - by) * (az + bz);
      ny += (az - bz) * (ax + bx);
      nz += (ax - bx) * (ay + by);
      rad += Math.hypot(ax - cx, ay - cy, az - cz);
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    rad /= kLen;
    let maxDev = 0;
    for (const a of cycle) {
      maxDev = Math.max(maxDev, Math.abs((coords[3 * a] - cx) * nx + (coords[3 * a + 1] - cy) * ny + (coords[3 * a + 2] - cz) * nz));
    }
    let aromB = 0, dblB = 0, het = 0;
    for (let i = 0; i < kLen; i++) {
      const a = cycle[i], b = cycle[(i + 1) % kLen];
      const bIdx = bondMap.get(a < b ? `${a},${b}` : `${b},${a}`);
      if (bIdx !== undefined) {
        if (groupBonds[bIdx].order === 4) aromB++;
        else if (groupBonds[bIdx].order === 2) dblB++;
      }
      const el = elements[a];
      if (el === 'N' || el === 'O' || el === 'S') het++;
    }
    const isAromatic =
      aromB >= kLen - 1 ||
      (maxDev < 0.18 && ((kLen === 6 && dblB >= 2) || (kLen === 5 && dblB >= 2 && het >= 1)));

    rings.push(
      Object.freeze({
        index: ringIndexOffset + rings.length,
        atoms: Object.freeze([...cycle]),
        size: kLen,
        isAromatic,
        center: Object.freeze([cx, cy, cz] as const),
        normal: Object.freeze([nx, ny, nz] as const),
        radius: rad,
        componentIndex,
      }),
    );
  }
  return rings;
}

/** Extract compact Secondary Structure Element segments (`helix`, `sheet`, `loop`) for artistic placement. */
function extractSSESegments(
  coords: Float64Array,
  residues: readonly Residue[],
  entities: readonly StructureEntity[],
): SSESegment[] {
  const segs: SSESegment[] = [];
  // Global centroid for exposure estimation
  let gcx = 0, gcy = 0, gcz = 0, gcN = 0;
  for (const r of residues) {
    const a = r.caIdx >= 0 ? r.caIdx : r.c4pIdx >= 0 ? r.c4pIdx : r.pIdx;
    if (a < 0) continue;
    gcx += coords[3 * a]; gcy += coords[3 * a + 1]; gcz += coords[3 * a + 2]; gcN++;
  }
  if (gcN > 0) { gcx /= gcN; gcy /= gcN; gcz /= gcN; }

  for (const ent of entities) {
    if (ent.kind !== 'protein' && ent.kind !== 'dna' && ent.kind !== 'rna') continue;
    const rList = ent.residueIndices;
    if (rList.length === 0) continue;

    if (ent.kind === 'dna' || ent.kind === 'rna') {
      // Chunk nucleic strands into segments of ~5 nucleotides so sculptural styles have natural rhythm!
      const step = Math.max(4, Math.min(7, Math.round(rList.length / Math.max(2, Math.ceil(rList.length / 5)))));
      for (let i = 0; i < rList.length; i += step) {
        const end = Math.min(rList.length - 1, i + step - 1);
        const a0 = residues[rList[i]].c4pIdx >= 0 ? residues[rList[i]].c4pIdx : residues[rList[i]].pIdx;
        const a1 = residues[rList[end]].c4pIdx >= 0 ? residues[rList[end]].c4pIdx : residues[rList[end]].pIdx;
        if (a0 < 0 || a1 < 0) continue;
        let cx = 0, cy = 0, cz = 0, cnt = 0;
        for (let k = i; k <= end; k++) {
          const ak = residues[rList[k]].c4pIdx >= 0 ? residues[rList[k]].c4pIdx : residues[rList[k]].pIdx;
          if (ak < 0) continue;
          cx += coords[3 * ak]; cy += coords[3 * ak + 1]; cz += coords[3 * ak + 2]; cnt++;
        }
        if (cnt === 0) continue;
        cx /= cnt; cy /= cnt; cz /= cnt;
        const dx = coords[3 * a1] - coords[3 * a0], dy = coords[3 * a1 + 1] - coords[3 * a0 + 1], dz = coords[3 * a1 + 2] - coords[3 * a0 + 2];
        const l = Math.hypot(dx, dy, dz) || 1;
        segs.push(
          Object.freeze({
            index: segs.length,
            entityIndex: ent.index,
            chainId: ent.chainId,
            kind: 'helix',
            startRes: rList[i],
            endRes: rList[end],
            center: Object.freeze([cx, cy, cz] as const),
            axis: Object.freeze([dx / l, dy / l, dz / l] as const),
            length: l,
            exposure: Math.hypot(cx - gcx, cy - gcy, cz - gcz),
          }),
        );
      }
      continue;
    }

    // Protein: group contiguous residues with same ss ('helix' | 'sheet' | 'loop') without crossing chain breaks
    let i = 0;
    while (i < rList.length) {
      const rStart = residues[rList[i]];
      const kind: 'helix' | 'sheet' | 'loop' = rStart.ss === 'helix' ? 'helix' : rStart.ss === 'sheet' ? 'sheet' : 'loop';
      let j = i;
      while (j + 1 < rList.length) {
        const cur = residues[rList[j]];
        const nxt = residues[rList[j + 1]];
        const nxtKind: 'helix' | 'sheet' | 'loop' = nxt.ss === 'helix' ? 'helix' : nxt.ss === 'sheet' ? 'sheet' : 'loop';
        if (nxtKind !== kind) break;
        if (cur.caIdx >= 0 && nxt.caIdx >= 0 && dist3(coords, cur.caIdx, nxt.caIdx) > 4.5) break;
        j++;
      }
      let cx = 0, cy = 0, cz = 0, cnt = 0;
      let firstCa = -1, lastCa = -1;
      for (let k = i; k <= j; k++) {
        const ca = residues[rList[k]].caIdx;
        if (ca < 0) continue;
        if (firstCa < 0) firstCa = ca;
        lastCa = ca;
        cx += coords[3 * ca]; cy += coords[3 * ca + 1]; cz += coords[3 * ca + 2]; cnt++;
      }
      if (cnt > 0) {
        cx /= cnt; cy /= cnt; cz /= cnt;
        let dx = 1, dy = 0, dz = 0, l = 1;
        if (firstCa >= 0 && lastCa >= 0 && firstCa !== lastCa) {
          dx = coords[3 * lastCa] - coords[3 * firstCa];
          dy = coords[3 * lastCa + 1] - coords[3 * firstCa + 1];
          dz = coords[3 * lastCa + 2] - coords[3 * firstCa + 2];
          l = Math.hypot(dx, dy, dz) || 1;
          dx /= l; dy /= l; dz /= l;
        }
        segs.push(
          Object.freeze({
            index: segs.length,
            entityIndex: ent.index,
            chainId: ent.chainId,
            kind,
            startRes: rList[i],
            endRes: rList[j],
            center: Object.freeze([cx, cy, cz] as const),
            axis: Object.freeze([dx, dy, dz] as const),
            length: l,
            exposure: Math.hypot(cx - gcx, cy - gcy, cz - gcz),
          }),
        );
      }
      i = j + 1;
    }
  }
  return segs;
}

export function buildBiomolecule(raw: RawBiomolecule): Molecule {
  const n = raw.atoms.length;
  if (n === 0) throw new MoleculeParseError('No atoms found in macromolecular file.');

  const coords = new Float64Array(n * 3);
  const elements: string[] = new Array(n);
  const names: string[] = new Array(n);
  const charges = new Int8Array(n);
  const atomBFactor = new Float32Array(n);
  const atomResidue = new Int32Array(n).fill(-1);
  const atomEntity = new Int32Array(n).fill(-1);

  for (let i = 0; i < n; i++) {
    const a = raw.atoms[i];
    coords[3 * i] = a.x;
    coords[3 * i + 1] = a.y;
    coords[3 * i + 2] = a.z;
    elements[i] = normalizeElement(a.element);
    names[i] = a.name.trim() || elements[i];
    charges[i] = a.charge ?? 0;
    atomBFactor[i] = Number.isFinite(a.bFactor) ? a.bFactor : 0;
  }

  // 1) Group atoms into residues by `(chainId, seqId, insCode, compId)` preserving file order
  interface TempRes {
    chainId: string;
    seqId: number;
    insCode: string;
    compId: string;
    entityDesc: string;
    polyTypeHint?: 'protein' | 'dna' | 'rna';
    atomIndices: number[];
    isHet: boolean;
  }
  const tempResList: TempRes[] = [];
  const resMap = new Map<string, TempRes>();
  for (let i = 0; i < n; i++) {
    const a = raw.atoms[i];
    const ins = a.insCode ?? '';
    const key = `${a.chainId}|${a.seqId}|${ins}|${a.compId}`;
    let r = resMap.get(key);
    if (!r) {
      r = {
        chainId: a.chainId || 'A',
        seqId: a.seqId,
        insCode: ins,
        compId: a.compId.trim().toUpperCase() || 'UNK',
        entityDesc: a.entityDesc ?? '',
        polyTypeHint: a.polyTypeHint,
        atomIndices: [],
        isHet: a.isHet,
      };
      resMap.set(key, r);
      tempResList.push(r);
    }
    r.atomIndices.push(i);
    if (!a.isHet) r.isHet = false;
  }

  // 2) Classify every residue & locate backbone anchors
  interface DraftRes {
    chainId: string;
    seqId: number;
    insCode: string;
    compId: string;
    entityDesc: string;
    kind: EntityKind;
    oneLetter: string;
    hydro: number;
    isModified: boolean;
    isPurine: boolean;
    atomIndices: number[];
    caIdx: number;
    nIdx: number;
    cIdx: number;
    oIdx: number;
    pIdx: number;
    c4pIdx: number;
    c1pIdx: number;
    baseAnchorIdx: number;
    baseNormal: [number, number, number];
    bFactor: number;
  }
  const drafts: DraftRes[] = [];
  for (const tr of tempResList) {
    let caIdx = -1, nIdx = -1, cIdx = -1, oIdx = -1;
    let pIdx = -1, c4pIdx = -1, c1pIdx = -1, hasO2p = false;
    let base1 = -1, base2 = -1, base3 = -1, baseAnchorIdx = -1;
    let bSum = 0;
    for (const ai of tr.atomIndices) {
      const nm = names[ai].toUpperCase();
      bSum += atomBFactor[ai];
      if ((nm === 'CA' || nm === 'CA2') && elements[ai] === 'C') { if (caIdx < 0 || nm === 'CA') caIdx = ai; }
      else if (nm === 'N' || nm === 'N1') { if (nIdx < 0 || nm === 'N') nIdx = ai; }
      else if (nm === 'C' || nm === 'C3') { if (cIdx < 0 || nm === 'C') cIdx = ai; }
      else if (nm === 'O' || nm === 'OXT' || nm === 'O3') { if (oIdx < 0 || nm === 'O') oIdx = ai; }
      else if (nm === 'P') pIdx = ai;
      else if (nm === "C4'" || nm === 'C4*') c4pIdx = ai;
      else if (nm === "C1'" || nm === 'C1*') c1pIdx = ai;
      else if (nm === "O2'" || nm === 'O2*') hasO2p = true;
      // Nucleobase ring anchors for slab orientation
      if (nm === 'N9' || nm === 'N1') base1 = ai;
      else if (nm === 'C6' || nm === 'C4') { if (base2 < 0) base2 = ai; }
      else if (nm === 'C2' || nm === 'N3') { if (base3 < 0) base3 = ai; }
      if (nm === 'C6' || nm === 'C2' || nm === 'N1' || nm === 'N3') {
        if (baseAnchorIdx < 0 || nm === 'C2' || nm === 'N1') baseAnchorIdx = ai;
      }
    }
    const cls = classifyCompId(tr.compId, caIdx >= 0, pIdx >= 0 || c4pIdx >= 0, hasO2p);
    let kind = cls.kind;
    if (tr.polyTypeHint && kind !== 'water' && kind !== 'ion') {
      kind = tr.polyTypeHint;
    }
    // Compute nucleobase plane normal
    let baseNormal: [number, number, number] = [0, 1, 0];
    if (base1 >= 0 && base2 >= 0 && base3 >= 0) {
      const ux = coords[3 * base2] - coords[3 * base1], uy = coords[3 * base2 + 1] - coords[3 * base1 + 1], uz = coords[3 * base2 + 2] - coords[3 * base1 + 2];
      const vx = coords[3 * base3] - coords[3 * base1], vy = coords[3 * base3 + 1] - coords[3 * base1 + 1], vz = coords[3 * base3 + 2] - coords[3 * base1 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl > 1e-4) baseNormal = [nx / nl, ny / nl, nz / nl];
    }
    drafts.push({
      chainId: tr.chainId,
      seqId: tr.seqId,
      insCode: tr.insCode,
      compId: tr.compId,
      entityDesc: tr.entityDesc,
      kind,
      oneLetter: cls.oneLetter,
      hydro: cls.hydro,
      isModified: cls.isModified,
      isPurine: cls.isPurine,
      atomIndices: tr.atomIndices,
      caIdx, nIdx, cIdx, oIdx, pIdx, c4pIdx, c1pIdx,
      baseAnchorIdx: baseAnchorIdx >= 0 ? baseAnchorIdx : base2 >= 0 ? base2 : base1,
      baseNormal,
      bFactor: bSum / Math.max(1, tr.atomIndices.length),
    });
  }

  // 3) Group residues into clean StructureEntities:
  //    - Polymer chains grouped by (chainId, kind)
  //    - Each non-buffer ligand gets its own entity (e.g. `IND_A` or `HEM_A1`) so it can be styled independently!
  //    - Ions grouped into one `IONS` entity, buffer artifacts into `BUFFERS`, waters into `WATERS`, glycans per chain
  interface TempEntity {
    id: string;
    label: string;
    description: string;
    kind: EntityKind;
    chainId: string;
    resIndices: number[];
    atomIndices: number[];
    isBufferArtifact: boolean;
  }
  const entMap = new Map<string, TempEntity>();
  const tempEntities: TempEntity[] = [];

  const getOrCreateEntity = (
    key: string,
    id: string,
    label: string,
    description: string,
    kind: EntityKind,
    chainId: string,
    isBufferArtifact: boolean,
  ): TempEntity => {
    let e = entMap.get(key);
    if (!e) {
      e = { id, label, description, kind, chainId, resIndices: [], atomIndices: [], isBufferArtifact };
      entMap.set(key, e);
      tempEntities.push(e);
    }
    return e;
  };

  const ligNameCount = new Map<string, number>();
  drafts.forEach((d, ri) => {
    let ent: TempEntity;
    if (d.kind === 'protein' || d.kind === 'dna' || d.kind === 'rna') {
      const k = `poly:${d.chainId}:${d.kind}`;
      const kindTag = d.kind === 'protein' ? 'Chain' : d.kind === 'dna' ? 'DNA' : 'RNA';
      ent = getOrCreateEntity(
        k,
        `${d.chainId}`,
        `${kindTag} ${d.chainId}`,
        d.entityDesc || `${kindTag} ${d.chainId}`,
        d.kind,
        d.chainId,
        false,
      );
      if (d.entityDesc && !ent.description) ent.description = d.entityDesc;
    } else if (d.kind === 'water') {
      ent = getOrCreateEntity('water', 'WAT', 'Waters', 'Solvent water molecules', 'water', d.chainId, true);
    } else if (d.kind === 'ion') {
      ent = getOrCreateEntity('ion', 'IONS', 'Metal Ions', 'Coordinated metal and counter ions', 'ion', d.chainId, false);
    } else if (d.kind === 'glycan') {
      ent = getOrCreateEntity(`glycan:${d.chainId}`, `GLY_${d.chainId}`, `Glycan (${d.chainId})`, 'N/O-linked glycan chain', 'glycan', d.chainId, false);
    } else {
      const isBuf = BUFFER_ARTIFACTS.has(d.compId);
      if (isBuf) {
        ent = getOrCreateEntity('buffer', 'BUF', 'Buffer / Solvent', 'Crystallographic buffer molecules', 'ligand', d.chainId, true);
      } else {
        const cnt = (ligNameCount.get(d.compId) ?? 0) + 1;
        ligNameCount.set(d.compId, cnt);
        const ligId = cnt === 1 ? d.compId : `${d.compId}_${cnt}`;
        ent = getOrCreateEntity(
          `lig:${ri}`,
          ligId,
          `${d.compId} (${d.chainId}:${d.seqId})`,
          d.entityDesc || `Ligand ${d.compId}`,
          'ligand',
          d.chainId,
          false,
        );
      }
    }
    ent.resIndices.push(ri);
    for (const ai of d.atomIndices) ent.atomIndices.push(ai);
  });

  // Sort entities cleanly: Protein -> DNA -> RNA -> Real Ligands -> Glycans -> Ions -> Buffers -> Waters
  const kindOrder: Record<EntityKind, number> = {
    protein: 0, dna: 1, rna: 2, ligand: 3, glycan: 4, ion: 5, pocket: 6, water: 7,
  };
  tempEntities.sort((a, b) => {
    const ba = a.isBufferArtifact && a.kind === 'ligand' ? 6.5 : kindOrder[a.kind];
    const bb = b.isBufferArtifact && b.kind === 'ligand' ? 6.5 : kindOrder[b.kind];
    if (ba !== bb) return ba - bb;
    return b.atomIndices.length - a.atomIndices.length;
  });

  // Deduplicate entity IDs cleanly
  const usedIds = new Set<string>();
  const entitiesDraft: StructureEntity[] = tempEntities.map((te, idx) => {
    let id = te.id;
    let suffix = 2;
    while (usedIds.has(id)) id = `${te.id}_${suffix++}`;
    usedIds.add(id);
    const heavyCount = te.atomIndices.filter((ai) => isHeavyAtom(elements[ai])).length;
    return Object.freeze({
      index: idx,
      id,
      label: te.label,
      description: te.description,
      kind: te.kind,
      chainId: te.chainId,
      residueIndices: Object.freeze([...te.resIndices]),
      atomIndices: Object.freeze([...te.atomIndices]),
      heavyCount,
      isBufferArtifact: te.isBufferArtifact,
      roleHint: detectRoleHint(te.chainId, te.description, te.kind, te.resIndices.length),
    });
  });

  // Map residues and atoms to their finalized entity index
  const resEntityIdx = new Int32Array(drafts.length).fill(0);
  for (const ent of entitiesDraft) {
    for (const ri of ent.residueIndices) resEntityIdx[ri] = ent.index;
    for (const ai of ent.atomIndices) atomEntity[ai] = ent.index;
  }

  // 4) Build preliminary Residue objects & assign Secondary Structure (header or Kabsch-Sander DSSP)
  const headerSSMap = new Map<string, SecondaryStructure>();
  if (raw.headerSS && raw.headerSS.length > 0) {
    for (const h of raw.headerSS) {
      for (let s = h.startSeq; s <= h.endSeq; s++) {
        headerSSMap.set(`${h.chainId}:${s}`, h.kind);
      }
    }
  }

  const prelimResidues: Residue[] = drafts.map((d, ri) => {
    for (const ai of d.atomIndices) atomResidue[ai] = ri;
    return Object.freeze({
      index: ri,
      chainIndex: resEntityIdx[ri],
      chainId: d.chainId,
      seqId: d.seqId,
      insCode: d.insCode,
      compId: d.compId,
      entityKind: d.kind,
      atomIndices: Object.freeze([...d.atomIndices]),
      caIdx: d.caIdx, nIdx: d.nIdx, cIdx: d.cIdx, oIdx: d.oIdx,
      pIdx: d.pIdx, c4pIdx: d.c4pIdx, c1pIdx: d.c1pIdx,
      baseAnchorIdx: d.baseAnchorIdx,
      baseNormal: Object.freeze([...d.baseNormal] as const),
      ss: headerSSMap.get(`${d.chainId}:${d.seqId}`) ?? 'coil',
      bFactor: d.bFactor,
      hydrophobicity: d.hydro,
      isModified: d.isModified,
      isPurine: d.isPurine,
      oneLetter: d.oneLetter,
    });
  });

  // If header had no helix/sheet annotations on protein chains, run client-side Kabsch-Sander DSSP!
  const hasProtein = entitiesDraft.some((e) => e.kind === 'protein');
  const hasHeaderSS = headerSSMap.size > 0;
  let residues: Residue[] = prelimResidues;
  const notes = [...raw.notes];
  if (hasProtein && !hasHeaderSS) {
    const computedSS = assignSecondaryStructure(coords, prelimResidues);
    residues = prelimResidues.map((r, ri) =>
      computedSS[ri] === r.ss ? r : Object.freeze({ ...r, ss: computedSS[ri] }),
    );
    notes.push('Secondary structure assigned automatically via Kabsch-Sander DSSP.');
  }

  // 5) Build O(N) covalent bonds:
  //    - For polymers: fast intra-residue template/distance bonds (m <= 30 atoms per residue -> O(N) total!)
  //      + sequential peptide (C->N) / phosphodiester (O3'->P) links!
  //    - For small-molecule ligands & glycans: full bond + ring detection!
  const rawBondList: { a: number; b: number; order: 1 | 2 | 3 | 4; compIdx: number }[] = [];
  const seenBond = new Set<string>();
  const addBond = (a: number, b: number, order: 1 | 2 | 3 | 4, compIdx: number) => {
    if (a < 0 || b < 0 || a === b || a >= n || b >= n) return;
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (seenBond.has(k)) return;
    seenBond.add(k);
    rawBondList.push({ a, b, order, compIdx });
  };

  if (raw.explicitBonds) {
    for (const eb of raw.explicitBonds) {
      addBond(eb.a, eb.b, eb.order, Math.max(0, atomEntity[eb.a]));
    }
  }

  const rings: Ring[] = [];
  for (const ent of entitiesDraft) {
    if (ent.kind === 'water' || ent.kind === 'ion') continue;
    if (ent.kind === 'ligand' || ent.kind === 'glycan') {
      const gb = inferGroupBonds(coords, ent.atomIndices, elements);
      for (const b of gb) addBond(b.a, b.b, b.order, ent.index);
      if (!ent.isBufferArtifact && ent.heavyCount >= 3 && ent.heavyCount <= 300) {
        const ligBonds = rawBondList.filter((b) => b.compIdx === ent.index);
        rings.push(...detectLigandRings(ent.atomIndices, ligBonds, coords, elements, ent.index, rings.length));
      }
      continue;
    }

    // Polymer chain: fast O(1) per-residue intra-residue bonds + backbone links
    let prevRes: Residue | null = null;
    for (const ri of ent.residueIndices) {
      const r = residues[ri];
      const rb = inferGroupBonds(coords, r.atomIndices, elements);
      for (const b of rb) addBond(b.a, b.b, b.order, ent.index);
      if (prevRes) {
        if (ent.kind === 'protein' && prevRes.cIdx >= 0 && r.nIdx >= 0) {
          if (dist3(coords, prevRes.cIdx, r.nIdx) < 2.2) addBond(prevRes.cIdx, r.nIdx, 1, ent.index);
        } else if ((ent.kind === 'dna' || ent.kind === 'rna') && r.pIdx >= 0) {
          const prevO3 = prevRes.atomIndices.find((ai) => {
            const nm = names[ai].toUpperCase();
            return nm === "O3'" || nm === 'O3*';
          });
          if (prevO3 !== undefined && dist3(coords, prevO3, r.pIdx) < 2.4) {
            addBond(prevO3, r.pIdx, 1, ent.index);
          }
        }
      }
      prevRes = r;
    }
  }

  // 6) Build Atoms, Bonds & Components arrays (exact 1:1 with `Molecule` contract!)
  const adjDeg = new Int32Array(n);
  const ringAtomSet = new Set<number>();
  const aromAtomSet = new Set<number>();
  const ringBondSet = new Set<string>();
  const aromBondSet = new Set<string>();
  for (const r of rings) {
    for (let i = 0; i < r.atoms.length; i++) {
      const a = r.atoms[i], b = r.atoms[(i + 1) % r.atoms.length];
      ringAtomSet.add(a);
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      ringBondSet.add(k);
      if (r.isAromatic) { aromAtomSet.add(a); aromBondSet.add(k); }
    }
  }

  const bonds: Bond[] = rawBondList.map((b, idx) => {
    adjDeg[b.a]++; adjDeg[b.b]++;
    const k = b.a < b.b ? `${b.a},${b.b}` : `${b.b},${b.a}`;
    const isAromatic = b.order === 4 || aromBondSet.has(k);
    if (isAromatic) { aromAtomSet.add(b.a); aromAtomSet.add(b.b); }
    return Object.freeze({
      index: idx,
      a: b.a,
      b: b.b,
      order: b.order,
      isAromatic,
      inRing: ringBondSet.has(k),
      componentIndex: b.compIdx,
    });
  });

  let molecularWeight = 0;
  let heavyAtomCount = 0;
  let hasHydrogens = false;
  const atoms: Atom[] = elements.map((el, i) => {
    const info = elementInfo(el);
    const heavy = isHeavyAtom(el);
    if (heavy) heavyAtomCount++; else hasHydrogens = true;
    molecularWeight += info.mass;
    const entIdx = Math.max(0, atomEntity[i]);
    const inRing = ringAtomSet.has(i);
    const isAromatic = aromAtomSet.has(i);
    const role: ChemRole = isHeteroElement(el) ? 'hetero' : inRing ? 'ring' : 'chain';
    return Object.freeze({
      index: i,
      element: info.symbol,
      atomicNumber: info.z,
      charge: charges[i],
      name: names[i],
      componentIndex: entIdx,
      componentId: entitiesDraft[entIdx]?.id ?? 'A',
      degree: adjDeg[i],
      inRing,
      isAromatic,
      isHeavy: heavy,
      role,
      covalentRadius: info.covalent,
      vdwRadius: info.vdw,
      cpk: Object.freeze([...info.cpk] as [number, number, number]),
      t: atomResidue[i] >= 0 ? atomResidue[i] : i,
    });
  });

  // 7) Detect 4.5 A binding pockets around real ligands & add them as independently stylable entities!
  const pockets = detectBindingPockets(coords, atoms, residues, entitiesDraft, atomResidue, 4.5);
  const allEntities: StructureEntity[] = [...entitiesDraft];
  for (const pk of pockets) {
    const idx = allEntities.length;
    allEntities.push(
      Object.freeze({
        index: idx,
        id: pk.id,
        label: `Pocket (${pk.ligandEntityId})`,
        description: `${pk.residueIndices.length} contacting residues within ${pk.cutoff} A of ${pk.ligandEntityId}`,
        kind: 'pocket',
        chainId: pk.ligandEntityId,
        residueIndices: pk.residueIndices,
        atomIndices: pk.atomIndices,
        heavyCount: pk.atomIndices.filter((ai) => atoms[ai].isHeavy).length,
        isBufferArtifact: false,
        parentLigandId: pk.ligandEntityId,
      }),
    );
  }

  // Extract SSE segments for sculptural & artist styles
  const sseSegments = extractSSESegments(coords, residues, allEntities);

  // Detect AlphaFold / Boltz / AF3 pLDDT confidence automatically
  let isPredictedConfidence = !!raw.isPredictedConfidence;
  if (!isPredictedConfidence && hasProtein && !raw.resolution) {
    let minB = Infinity, maxB = -Infinity, nonZero = 0;
    for (let i = 0; i < n; i++) {
      const b = atomBFactor[i];
      if (b > 0) nonZero++;
      if (b < minB) minB = b;
      if (b > maxB) maxB = b;
    }
    if (nonZero > n * 0.8 && minB >= 15 && maxB <= 100 && (raw.uniprotId || /alphafold|boltz|esm|af-/i.test(`${raw.id} ${raw.title}`))) {
      isPredictedConfidence = true;
    }
  }

  const summary = {
    proteins: allEntities.filter((e) => e.kind === 'protein').length,
    dna: allEntities.filter((e) => e.kind === 'dna').length,
    rna: allEntities.filter((e) => e.kind === 'rna').length,
    ligands: allEntities.filter((e) => e.kind === 'ligand' && !e.isBufferArtifact).length,
    glycans: allEntities.filter((e) => e.kind === 'glycan').length,
    ions: allEntities.filter((e) => e.kind === 'ion').length,
    waters: allEntities.filter((e) => e.kind === 'water').length,
  };
  const modality = inferModality(allEntities);

  const compBondLists: number[][] = allEntities.map(() => []);
  bonds.forEach((b) => { if (b.componentIndex < compBondLists.length) compBondLists[b.componentIndex].push(b.index); });
  const components: Component[] = allEntities.map((e) =>
    Object.freeze({
      index: e.index,
      id: e.id,
      atomIndices: e.atomIndices,
      bondIndices: Object.freeze(compBondLists[e.index]),
      heavyCount: e.heavyCount,
      formula: e.kind === 'protein' ? `${e.residueIndices.length} aa`
        : e.kind === 'dna' || e.kind === 'rna' ? `${e.residueIndices.length} nt`
        : e.kind === 'pocket' ? `${e.residueIndices.length} res`
        : hillFormula(e.atomIndices.map((ai) => atoms[ai].element)),
    }),
  );

  const bio: BiomoleculeData = Object.freeze({
    modality,
    pdbId: raw.pdbId,
    uniprotId: raw.uniprotId,
    resolution: raw.resolution,
    expMethod: raw.expMethod,
    isPredictedConfidence,
    modelCount: raw.modelCount ?? 1,
    activeModel: raw.activeModel ?? 1,
    hasAssemblies: !!raw.hasAssemblies,
    activeAssembly: raw.activeAssembly ?? 'asymmetric',
    residues: Object.freeze(residues),
    entities: Object.freeze(allEntities),
    sseSegments: Object.freeze(sseSegments),
    pockets: Object.freeze(pockets),
    atomResidue,
    atomBFactor,
    atomEntity,
    crosslinks: Object.freeze((raw.crosslinks ?? []).map((c) => Object.freeze([c[0], c[1]] as const))),
    summary: Object.freeze(summary),
  });

  // Compact human-readable formula summary for macromolecules (e.g. "248 aa · 2 chains" or "24 nt DNA")
  const totalAA = residues.filter((r) => r.entityKind === 'protein').length;
  const totalNT = residues.filter((r) => r.entityKind === 'dna' || r.entityKind === 'rna').length;
  const formulaParts: string[] = [];
  if (totalAA > 0) formulaParts.push(`${totalAA} aa`);
  if (totalNT > 0) formulaParts.push(`${totalNT} nt`);
  if (summary.ligands > 0) formulaParts.push(`${summary.ligands} lig`);

  return Object.freeze({
    id: raw.id,
    title: raw.title,
    format: raw.format,
    source: raw.source ?? (raw.pdbId ? `RCSB PDB ${raw.pdbId}` : raw.uniprotId ? `AlphaFold DB ${raw.uniprotId}` : raw.format.toUpperCase()),
    formula: formulaParts.join(' · ') || hillFormula(elements),
    molecularWeight: Math.round(molecularWeight),
    heavyAtomCount,
    hasHydrogens,
    is2D: false,
    coords,
    atoms: Object.freeze(atoms),
    bonds: Object.freeze(bonds),
    rings: Object.freeze(rings),
    components: Object.freeze(components),
    notes: Object.freeze(notes),
    bio,
  });
}
