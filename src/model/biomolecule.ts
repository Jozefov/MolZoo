/**
 * Unified Biomolecular Data Model (Proteins, Enzymes, DNA, RNA, Ligands, Glycans, Ions, Pockets).
 *
 * Attached cleanly to `Molecule.bio` when macromolecular structures (mmCIF, BinaryCIF, PDB)
 * are loaded, keeping 100% backward compatibility with all small-molecule pipelines and
 * preserving the strict `coords: Float64Array` immutability invariant.
 */

export type Modality = 'small-molecule' | 'protein' | 'nucleic' | 'complex';

export type EntityKind =
  | 'protein'
  | 'dna'
  | 'rna'
  | 'ligand'
  | 'glycan'
  | 'ion'
  | 'water'
  | 'pocket';

export type SecondaryStructure = 'coil' | 'helix' | 'sheet' | 'turn';

export const SS_CODE: Record<SecondaryStructure, number> = {
  coil: 0,
  turn: 0,
  helix: 1,
  sheet: 2,
};

export interface Residue {
  readonly index: number;
  readonly chainIndex: number;
  readonly chainId: string;
  readonly seqId: number;
  readonly insCode: string;
  readonly compId: string;
  readonly entityKind: EntityKind;
  readonly atomIndices: readonly number[];
  /** Backbone anchor atom indices (-1 if absent). */
  readonly caIdx: number;
  readonly nIdx: number;
  readonly cIdx: number;
  readonly oIdx: number;
  /** Nucleic backbone anchor atom indices (-1 if absent). */
  readonly pIdx: number;
  readonly c4pIdx: number;
  readonly c1pIdx: number;
  readonly baseAnchorIdx: number;
  readonly baseNormal: readonly [number, number, number];
  /** Secondary structure (computed by Kabsch-Sander DSSP when header records are absent). */
  readonly ss: SecondaryStructure;
  /** Average B-factor or AlphaFold/Boltz/AF3 pLDDT confidence (0..100). */
  readonly bFactor: number;
  /** Normalized hydrophobicity (-1 hydrophilic .. +1 hydrophobic, Kyte-Doolittle). */
  readonly hydrophobicity: number;
  /** True for modified polymer residues (e.g. MSE, SEP, TPO, PTR, PSU, 5MC). */
  readonly isModified: boolean;
  /** True for purines (A, G) vs pyrimidines (C, T, U) in nucleic acids. */
  readonly isPurine: boolean;
  /** Base letter for nucleic acids ('A'|'T'|'U'|'G'|'C'|'X') or 1-letter amino acid code. */
  readonly oneLetter: string;
}

export interface SSESegment {
  readonly index: number;
  readonly entityIndex: number;
  readonly chainId: string;
  readonly kind: 'helix' | 'sheet' | 'loop';
  readonly startRes: number;
  readonly endRes: number;
  readonly center: readonly [number, number, number];
  readonly axis: readonly [number, number, number];
  readonly length: number;
  readonly exposure: number;
}

export interface NonCovalentContact {
  readonly kind: 'hbond' | 'salt' | 'pi' | 'halogen' | 'metal' | 'hydrophobic';
  readonly atomA: number;
  readonly atomB: number;
  readonly distance: number;
  readonly entityA: string;
  readonly entityB: string;
}

export interface BindingPocket {
  readonly id: string;
  readonly ligandEntityId: string;
  readonly ligandName: string;
  readonly cutoff: number;
  readonly residueIndices: readonly number[];
  readonly atomIndices: readonly number[];
  readonly contacts: readonly NonCovalentContact[];
  readonly center: readonly [number, number, number];
}

export interface StructureEntity {
  readonly index: number;
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly kind: EntityKind;
  readonly chainId: string;
  readonly residueIndices: readonly number[];
  readonly atomIndices: readonly number[];
  readonly heavyCount: number;
  /** True for crystallographic buffer artifacts (GOL, SO4, EDO, PEG, etc.) hidden by default. */
  readonly isBufferArtifact: boolean;
  /** Antibody chain hint when detected from headers or sequence/entity naming. */
  readonly roleHint?: 'heavy' | 'light' | 'antigen' | 'nanobody' | 'cofactor' | 'drug' | 'substrate';
  /** Parent ligand entity ID when `kind === 'pocket'`. */
  readonly parentLigandId?: string;
}

export interface BioAssemblyOp {
  readonly id: string;
  readonly matrix: readonly number[]; // 12 values: 3x4 row-major [r00,r01,r02,tx, r10,r11,r12,ty, r20,r21,r22,tz]
}

export interface BioAssembly {
  readonly id: string;
  readonly details: string;
  readonly chainIds: readonly string[];
  readonly ops: readonly BioAssemblyOp[];
}

export interface BiomoleculeData {
  readonly modality: Modality;
  readonly pdbId?: string;
  readonly uniprotId?: string;
  readonly resolution?: number;
  readonly expMethod?: string;
  readonly isPredictedConfidence: boolean; // true when B-factor holds pLDDT (0..100)
  readonly modelCount: number;
  readonly activeModel: number;
  readonly hasAssemblies: boolean;
  readonly activeAssembly: string; // 'asymmetric' or assembly id e.g. '1'
  readonly residues: readonly Residue[];
  readonly entities: readonly StructureEntity[];
  readonly sseSegments: readonly SSESegment[];
  readonly pockets: readonly BindingPocket[];
  /** Per-atom owning residue index (-1 for atoms without residue context). */
  readonly atomResidue: Int32Array;
  /** Per-atom B-factor / pLDDT. */
  readonly atomBFactor: Float32Array;
  /** Per-atom entity index into `entities`. */
  readonly atomEntity: Int32Array;
  /** Disulfide & explicit covalent crosslinks (`[atomA, atomB]`). */
  readonly crosslinks: readonly (readonly [number, number])[];
  /** Compact composition counts for UI badges ("2 Protein · 1 RNA · 2 DNA · 1 Ligand"). */
  readonly summary: {
    readonly proteins: number;
    readonly dna: number;
    readonly rna: number;
    readonly ligands: number;
    readonly glycans: number;
    readonly ions: number;
    readonly waters: number;
  };
}

// =========================================================================
// STANDARD & MODIFIED BIOCHEMICAL DICTIONARIES
// =========================================================================

const STANDARD_AA: Record<string, { one: string; hydro: number }> = {
  ALA: { one: 'A', hydro:  1.8 }, ARG: { one: 'R', hydro: -4.5 }, ASN: { one: 'N', hydro: -3.5 },
  ASP: { one: 'D', hydro: -3.5 }, CYS: { one: 'C', hydro:  2.5 }, GLN: { one: 'Q', hydro: -3.5 },
  GLU: { one: 'E', hydro: -3.5 }, GLY: { one: 'G', hydro: -0.4 }, HIS: { one: 'H', hydro: -3.2 },
  ILE: { one: 'I', hydro:  4.5 }, LEU: { one: 'L', hydro:  3.8 }, LYS: { one: 'K', hydro: -3.9 },
  MET: { one: 'M', hydro:  1.9 }, PHE: { one: 'F', hydro:  2.8 }, PRO: { one: 'P', hydro: -1.6 },
  SER: { one: 'S', hydro: -0.8 }, THR: { one: 'T', hydro: -0.7 }, TRP: { one: 'W', hydro: -0.9 },
  TYR: { one: 'Y', hydro: -1.3 }, VAL: { one: 'V', hydro:  4.2 }, SEC: { one: 'U', hydro:  2.0 },
  PYL: { one: 'O', hydro: -2.0 }, UNK: { one: 'X', hydro:  0.0 },
};

const MODIFIED_AA: Record<string, { one: string; hydro: number }> = {
  MSE: { one: 'M', hydro:  1.9 }, SEP: { one: 'S', hydro: -2.5 }, TPO: { one: 'T', hydro: -2.5 },
  PTR: { one: 'Y', hydro: -2.5 }, CSO: { one: 'C', hydro:  0.5 }, CSD: { one: 'C', hydro: -1.5 },
  CME: { one: 'C', hydro:  1.2 }, OCS: { one: 'C', hydro: -2.0 }, KCX: { one: 'K', hydro: -3.0 },
  MLY: { one: 'K', hydro: -2.5 }, M3L: { one: 'K', hydro: -2.0 }, ALY: { one: 'K', hydro: -1.8 },
  HYP: { one: 'P', hydro: -2.0 }, PCA: { one: 'E', hydro: -1.8 }, ACE: { one: 'X', hydro:  0.0 },
  NME: { one: 'X', hydro:  0.0 }, CRO: { one: 'Y', hydro:  0.4 }, // GFP chromophore!
  CR2: { one: 'Y', hydro:  0.4 }, GYS: { one: 'Y', hydro:  0.4 },
  DAL: { one: 'A', hydro:  1.8 }, DLE: { one: 'L', hydro:  3.8 }, DVA: { one: 'V', hydro:  4.2 },
  DAR: { one: 'R', hydro: -4.5 }, DPR: { one: 'P', hydro: -1.6 }, DTY: { one: 'Y', hydro: -1.3 },
  DPN: { one: 'F', hydro:  2.8 }, DTR: { one: 'W', hydro: -0.9 }, DSN: { one: 'S', hydro: -0.8 },
  DTH: { one: 'T', hydro: -0.7 }, DGL: { one: 'E', hydro: -3.5 }, DAS: { one: 'D', hydro: -3.5 },
  DLY: { one: 'K', hydro: -3.9 }, DHI: { one: 'H', hydro: -3.2 }, DGN: { one: 'Q', hydro: -3.5 },
  DSG: { one: 'N', hydro: -3.5 }, DCY: { one: 'C', hydro:  2.5 }, DIL: { one: 'I', hydro:  4.5 },
};

const DNA_BASES: Record<string, { one: string; purine: boolean }> = {
  DA: { one: 'A', purine: true },  DT: { one: 'T', purine: false },
  DG: { one: 'G', purine: true },  DC: { one: 'C', purine: false },
  DI: { one: 'G', purine: true },  DU: { one: 'U', purine: false },
  '5CM': { one: 'C', purine: false }, BRU: { one: 'T', purine: false },
  '5MC': { one: 'C', purine: false },
};

const RNA_BASES: Record<string, { one: string; purine: boolean }> = {
  A:   { one: 'A', purine: true },  U:   { one: 'U', purine: false },
  G:   { one: 'G', purine: true },  C:   { one: 'C', purine: false },
  I:   { one: 'G', purine: true },  PSU: { one: 'U', purine: false },
  H2U: { one: 'U', purine: false }, M2G: { one: 'G', purine: true },
  '2MG': { one: 'G', purine: true }, '7MG': { one: 'G', purine: true },
  OMG: { one: 'G', purine: true },  OMC: { one: 'C', purine: false },
  '5MU': { one: 'U', purine: false }, '1MA': { one: 'A', purine: true },
  Y2G: { one: 'G', purine: true },  YYG: { one: 'G', purine: true },
  GTP: { one: 'G', purine: true },  // when polymeric 5' cap
};

export const WATER_RESIDUES = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'TIP', 'TIP3', 'SOL']);

export const ION_RESIDUES = new Set([
  'NA', 'K', 'LI', 'CS', 'RB', 'MG', 'CA', 'SR', 'BA', 'ZN', 'FE', 'FE2', 'MN', 'CO', 'NI',
  'CU', 'CU1', 'CD', 'HG', 'PT', 'AU', 'AG', 'AL', 'CL', 'BR', 'IOD', 'F', 'NH4',
]);

export const BUFFER_ARTIFACTS = new Set([
  'SO4', 'PO4', 'GOL', 'EDO', 'PEG', 'PGE', 'PG4', '1PE', 'P6G', 'DMS', 'DMSO', 'ACT', 'ACY',
  'FMT', 'TRS', 'MES', 'EPE', 'CIT', 'TLA', 'MPD', 'BME', 'DTT', 'NO3', 'CO3', 'SCN',
  'AZI', 'IMD', 'UNL', 'UNX', 'MLI', 'BTB', 'IPA', 'EOH', 'MOH', 'BU1', 'PG0', 'P33', '12P',
  'IRI', 'NCO',
]);

/** Common small-molecule cofactors/nucleotides that carry a CA or P/C4' atom and must be classified as ligands, not 1-residue polymers. */
export const KNOWN_COFACTOR_LIGANDS = new Set([
  'SAM', 'SAH', 'SFG', 'ATP', 'ADP', 'AMP', 'GDP', 'GMP', 'CTP', 'CDP', 'CMP', 'UTP', 'UDP', 'UMP',
  'ANP', 'GNP', 'ACP', 'GCP', 'NAD', 'NAI', 'NAP', 'NDP', 'FAD', 'FMN', 'COA', 'ACO',
  'HEM', 'HEC', 'HEA', 'PLP', 'PMP', 'TPP', 'BTN', 'THF', 'FOL', 'MTX', 'B12', 'CNC',
  'SF4', 'FES', 'F3S',
]);

export const GLYCAN_RESIDUES = new Set([
  'NAG', 'NDG', 'BMA', 'MAN', 'FUC', 'FUL', 'GAL', 'GLA', 'GLC', 'BGC', 'SIA', 'SLB', 'NGA',
  'A2G', 'XYP', 'XYS', 'RAM', 'LAT', 'SUC', 'TRE',
]);

export function classifyCompId(compIdRaw: string, hasCA: boolean, hasPOrC4p: boolean, hasO2p: boolean): {
  kind: EntityKind;
  oneLetter: string;
  hydro: number;
  isModified: boolean;
  isPurine: boolean;
} {
  const c = compIdRaw.trim().toUpperCase();
  if (WATER_RESIDUES.has(c)) {
    return { kind: 'water', oneLetter: 'w', hydro: 0, isModified: false, isPurine: false };
  }
  if (KNOWN_COFACTOR_LIGANDS.has(c)) {
    return { kind: 'ligand', oneLetter: 'L', hydro: 0, isModified: false, isPurine: false };
  }
  if (STANDARD_AA[c]) {
    const info = STANDARD_AA[c];
    return { kind: 'protein', oneLetter: info.one, hydro: info.hydro / 4.5, isModified: false, isPurine: false };
  }
  if (MODIFIED_AA[c] && hasCA) {
    const info = MODIFIED_AA[c];
    return { kind: 'protein', oneLetter: info.one, hydro: info.hydro / 4.5, isModified: true, isPurine: false };
  }
  if (DNA_BASES[c] && (hasPOrC4p || !hasO2p)) {
    const info = DNA_BASES[c];
    return { kind: 'dna', oneLetter: info.one, hydro: 0, isModified: c.length > 2, isPurine: info.purine };
  }
  if (RNA_BASES[c] && hasPOrC4p) {
    const info = RNA_BASES[c];
    // Distinguish single-letter A/G/C/U with O2' (RNA) vs without O2' (old PDB DNA naming)
    const kind: EntityKind = (c === 'A' || c === 'G' || c === 'C' || c === 'T') && !hasO2p ? 'dna' : 'rna';
    return { kind, oneLetter: info.one, hydro: 0, isModified: c.length > 1, isPurine: info.purine };
  }
  if (ION_RESIDUES.has(c)) {
    return { kind: 'ion', oneLetter: c[0] ?? 'M', hydro: 0, isModified: false, isPurine: false };
  }
  if (GLYCAN_RESIDUES.has(c)) {
    return { kind: 'glycan', oneLetter: 'G', hydro: -0.5, isModified: false, isPurine: false };
  }
  // Fallback for rare modified polymer residues carrying genuine backbone atoms
  if (hasCA && !BUFFER_ARTIFACTS.has(c)) {
    return { kind: 'protein', oneLetter: 'X', hydro: 0, isModified: true, isPurine: false };
  }
  if (hasPOrC4p && !BUFFER_ARTIFACTS.has(c)) {
    return { kind: hasO2p ? 'rna' : 'dna', oneLetter: 'N', hydro: 0, isModified: true, isPurine: false };
  }
  return { kind: 'ligand', oneLetter: 'L', hydro: 0, isModified: false, isPurine: false };
}

/** Determine high-level Modality from entity composition for clear UI recognition ("Where am I?"). */
export function inferModality(entities: readonly StructureEntity[]): Modality {
  let proteins = 0;
  let dnas = 0;
  let rnas = 0;
  let realLigands = 0;
  for (const e of entities) {
    if (e.kind === 'protein') proteins++;
    else if (e.kind === 'dna') dnas++;
    else if (e.kind === 'rna') rnas++;
    else if (e.kind === 'ligand' && !e.isBufferArtifact) realLigands++;
  }
  const hasProtein = proteins > 0;
  const hasNA = dnas + rnas > 0;
  if (!hasProtein && !hasNA) return 'small-molecule';
  if (hasProtein && hasNA) return 'complex';
  if (hasProtein && realLigands > 0) return 'complex';
  if (hasNA && realLigands > 0) return 'complex';
  if (proteins >= 2) {
    // Check if distinct heteromeric chains / antibody complex vs simple homomer
    const distinctDesc = new Set(entities.filter((e) => e.kind === 'protein').map((e) => e.description.toLowerCase().trim()).filter(Boolean));
    if (distinctDesc.size >= 2) return 'complex';
    if (entities.some((e) => e.roleHint === 'heavy' || e.roleHint === 'light' || e.roleHint === 'nanobody')) return 'complex';
  }
  if (hasNA) return 'nucleic';
  return 'protein';
}

/** Detect antibody Heavy / Light / Nanobody / Antigen role hints from chain IDs and entity descriptions. */
export function detectRoleHint(chainId: string, desc: string, kind: EntityKind, resCount: number): StructureEntity['roleHint'] {
  if (kind === 'ligand') {
    const d = desc.toLowerCase();
    if (/atp|adp|gtp|gdp|nad|fad|hem|heme|coa|sam|sah|fmN|plp/i.test(d)) return 'cofactor';
    return 'drug';
  }
  if (kind !== 'protein') return undefined;
  const d = desc.toLowerCase();
  if (/nanobody|vhh|single[- ]domain antibody|camelid/i.test(d)) return 'nanobody';
  if (/heavy chain|igg.*heavy|fab.*heavy|immunoglobulin heavy/i.test(d)) return 'heavy';
  if (/light chain|kappa|lambda|fab.*light|immunoglobulin light/i.test(d)) return 'light';
  if (chainId === 'H' && resCount >= 100 && resCount <= 260 && /fab|antibody|immunoglobulin/i.test(d)) return 'heavy';
  if (chainId === 'L' && resCount >= 100 && resCount <= 250 && /fab|antibody|immunoglobulin/i.test(d)) return 'light';
  return undefined;
}
