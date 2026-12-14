import { buildMolecule, Molecule } from '../model/molecule';
import { buildBiomolecule } from '../model/buildBiomolecule';
import { isBinaryCif } from './bcif';
import { parseCif } from './cif';
import { gunzipBytes } from './gzip';
import { isMacromolecularCif, MacroParseOptions, parseBcifMacro, parseMmcifMacro } from './mmcifMacro';
import { parseMol2 } from './mol2';
import { parsePdbLigand } from './pdb';
import { isMacromolecularPdb, parsePdbMacro } from './pdbMacro';
import { parseSdf } from './sdf';
import { MoleculeParseError, RawMolecule } from './types';
import { parseXyz } from './xyz';

export interface LoadMetadata {
  id?: string;
  title?: string;
  source?: string;
  pubchemCid?: number;
  smiles?: string;
  inchiKey?: string;
  naturalProductId?: string;
  organism?: string;
  npClass?: string;
  pdbId?: string;
  uniprotId?: string;
  notes?: string[];
  macroOptions?: MacroParseOptions;
}

export function loadMolecule(text: string, fileName = 'molecule.sdf', meta: LoadMetadata = {}): Molecule {
  const trimmed = text.trim();
  if (!trimmed) throw new MoleculeParseError('File is empty.');
  const lower = fileName.toLowerCase().replace(/\.gz$/, '');

  // Check macromolecular mmCIF or PDB first (Proteins, Enzymes, DNA, RNA, Complexes)
  if (
    (lower.endsWith('.cif') || lower.endsWith('.mmcif') || (/^data_/m.test(trimmed) && trimmed.includes('_atom_site'))) &&
    isMacromolecularCif(trimmed)
  ) {
    const rawBio = parseMmcifMacro(text, fileName, meta.macroOptions);
    return buildBiomolecule({
      ...rawBio,
      id: meta.id ?? rawBio.id,
      title: meta.title ?? rawBio.title,
      source: meta.source ?? rawBio.source,
      pdbId: meta.pdbId ?? rawBio.pdbId,
      uniprotId: meta.uniprotId ?? rawBio.uniprotId,
      notes: [...rawBio.notes, ...(meta.notes ?? [])],
    });
  }

  if (
    (lower.endsWith('.pdb') || lower.endsWith('.ent') || /^(HEADER|ATOM|HELIX|SHEET|SEQRES|MODEL)\s/m.test(trimmed)) &&
    isMacromolecularPdb(trimmed)
  ) {
    const rawBio = parsePdbMacro(text, fileName, meta.macroOptions?.model ?? 1);
    return buildBiomolecule({
      ...rawBio,
      id: meta.id ?? rawBio.id,
      title: meta.title ?? rawBio.title,
      source: meta.source ?? rawBio.source,
      pdbId: meta.pdbId ?? rawBio.pdbId,
      uniprotId: meta.uniprotId ?? rawBio.uniprotId,
      notes: [...rawBio.notes, ...(meta.notes ?? [])],
    });
  }

  let raw: RawMolecule;

  if (lower.endsWith('.mol2') || trimmed.includes('@<TRIPOS>MOLECULE')) {
    raw = parseMol2(text, fileName);
  } else if (
    lower.endsWith('.cif') ||
    lower.endsWith('.mmcif') ||
    (/^data_/m.test(trimmed) && (trimmed.includes('_atom_site') || trimmed.includes('_chem_comp_atom')))
  ) {
    raw = parseCif(text, fileName);
  } else if (lower.endsWith('.xyz') || (/^\d+\s*\n/.test(trimmed) && !trimmed.includes('V2000') && !trimmed.includes('V3000'))) {
    raw = parseXyz(text, fileName);
  } else if (lower.endsWith('.pdb') || lower.endsWith('.ent') || /^(HEADER|HETATM|ATOM|COMPND)\s/m.test(trimmed)) {
    raw = parsePdbLigand(text, fileName);
  } else if (lower.endsWith('.sdf') || lower.endsWith('.mol') || trimmed.includes('V2000') || trimmed.includes('V3000') || trimmed.includes('M  END')) {
    raw = parseSdf(text, fileName);
  } else {
    throw new MoleculeParseError(
      `Unsupported structure file format: "${fileName}". Supported: .cif, .mmcif, .bcif, .pdb, .sdf, .mol, .mol2, .xyz (including .gz).`,
    );
  }

  return buildMolecule({
    ...raw,
    id: meta.id ?? raw.id,
    title: meta.title ?? raw.title,
    source: meta.source ?? raw.source,
    pubchemCid: meta.pubchemCid ?? raw.pubchemCid,
    smiles: meta.smiles ?? raw.smiles,
    inchiKey: meta.inchiKey ?? raw.inchiKey,
    naturalProductId: meta.naturalProductId ?? raw.naturalProductId,
    organism: meta.organism ?? raw.organism,
    npClass: meta.npClass ?? raw.npClass,
    notes: [...raw.notes, ...(meta.notes ?? [])],
  });
}

/** Transparently load binary/gzipped files (`.cif.gz`, `.pdb.gz`, `.bcif`, `.bcif.gz`, `.sdf.gz`, or plain text). */
export async function loadMoleculeFromBytes(
  input: ArrayBuffer | Uint8Array,
  fileName = 'structure.cif',
  meta: LoadMetadata = {},
): Promise<Molecule> {
  const rawBytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const plain = await gunzipBytes(rawBytes);
  const lower = fileName.toLowerCase().replace(/\.gz$/, '');
  if (lower.endsWith('.bcif') || isBinaryCif(plain)) {
    const rawBio = parseBcifMacro(plain, fileName, meta.macroOptions);
    return buildBiomolecule({
      ...rawBio,
      id: meta.id ?? rawBio.id,
      title: meta.title ?? rawBio.title,
      source: meta.source ?? rawBio.source,
      pdbId: meta.pdbId ?? rawBio.pdbId,
      uniprotId: meta.uniprotId ?? rawBio.uniprotId,
      notes: [...rawBio.notes, ...(meta.notes ?? [])],
    });
  }
  const text = new TextDecoder('utf-8').decode(plain);
  return loadMolecule(text, fileName, meta);
}

/** Serialize a macromolecule back to standard PDB format for convenient download and local caching. */
export function serializePdb(mol: Molecule): string {
  const lines: string[] = [
    `HEADER    ${(mol.bio?.modality ?? 'MOLECULE').toUpperCase().padEnd(40)} ${mol.id.slice(0, 4).toUpperCase().padStart(4)}`,
  ];
  if (mol.title) lines.push(`TITLE     ${mol.title.slice(0, 70)}`);
  const bio = mol.bio;
  // Map multi-char chain IDs (e.g. docked ligand IDs) to unique single-char PDB chain identifiers
  const chainAlias = new Map<string, string>();
  const usedSingle = new Set<string>();
  if (bio) {
    for (const r of bio.residues) {
      if (r.chainId.length === 1) {
        chainAlias.set(r.chainId, r.chainId);
        usedSingle.add(r.chainId);
      }
    }
  }
  const fallbackPool = 'ZYXWVUTSRQPONMLKJIHGFEDCBA0123456789';
  const mapChain = (raw: string): string => {
    const existing = chainAlias.get(raw);
    if (existing) return existing;
    for (const ch of fallbackPool) {
      if (!usedSingle.has(ch)) {
        usedSingle.add(ch);
        chainAlias.set(raw, ch);
        return ch;
      }
    }
    const ch = raw.slice(0, 1) || 'A';
    chainAlias.set(raw, ch);
    return ch;
  };

  let prevPolymerChain = '';
  for (let i = 0; i < mol.atoms.length; i++) {
    const a = mol.atoms[i];
    const ri = bio && i < bio.atomResidue.length ? bio.atomResidue[i] : -1;
    const res = ri >= 0 && bio ? bio.residues[ri] : null;
    const isHet = !res || (res.entityKind !== 'protein' && res.entityKind !== 'dna' && res.entityKind !== 'rna');
    const rawCh = res?.chainId ?? a.componentId ?? 'A';
    const ch = mapChain(rawCh);
    if (!isHet && prevPolymerChain && prevPolymerChain !== ch) {
      lines.push('TER');
    }
    if (!isHet) prevPolymerChain = ch;
    else if (prevPolymerChain) {
      lines.push('TER');
      prevPolymerChain = '';
    }
    const rec = isHet ? 'HETATM' : 'ATOM  ';
    const serial = String((i + 1) % 100000).padStart(5);
    const nm = a.name.length >= 4 ? a.name.slice(0, 4) : ` ${a.name.padEnd(3)}`;
    const comp = (res?.compId ?? 'LIG').slice(0, 3).padStart(3);
    const seq = String((res?.seqId ?? 1) % 10000).padStart(4);
    const x = mol.coords[3 * i].toFixed(3).padStart(8);
    const y = mol.coords[3 * i + 1].toFixed(3).padStart(8);
    const z = mol.coords[3 * i + 2].toFixed(3).padStart(8);
    const bfVal = bio && i < bio.atomBFactor.length && Number.isFinite(bio.atomBFactor[i]) ? bio.atomBFactor[i] : 0;
    const bf = bfVal.toFixed(2).padStart(6);
    const el = a.element.slice(0, 2).padStart(2);
    lines.push(`${rec}${serial} ${nm} ${comp} ${ch}${seq}    ${x}${y}${z}  1.00${bf}          ${el}`);
  }
  lines.push('END');
  return lines.join('\n') + '\n';
}

/** Serialize an immutable Molecule cleanly back to standard MDL V2000/V3000 SDF for download! */
export function serializeSdf(mol: Molecule): string {
  const nA = mol.atoms.length;
  const nB = mol.bonds.length;
  const lines: string[] = [
    mol.id.slice(0, 78),
    `  MolZoo             ${mol.is2D ? '2D' : '3D'}`,
    mol.title ? mol.title.slice(0, 78) : `${mol.formula} · ${mol.molecularWeight.toFixed(2)} Da`,
  ];

  if (nA > 999 || nB > 999) {
    lines.push('  0  0  0  0  0  0  0  0  0  0999 V3000');
    lines.push('M  V30 BEGIN CTAB');
    lines.push(`M  V30 COUNTS ${nA} ${nB} 0 0 0`);
    lines.push('M  V30 BEGIN ATOM');
    for (let i = 0; i < nA; i++) {
      const a = mol.atoms[i];
      const chg = a.charge !== 0 ? ` CHG=${a.charge}` : '';
      lines.push(
        `M  V30 ${i + 1} ${a.element} ${mol.coords[3 * i].toFixed(4)} ${mol.coords[3 * i + 1].toFixed(4)} ${mol.coords[3 * i + 2].toFixed(4)} 0${chg}`,
      );
    }
    lines.push('M  V30 END ATOM');
    lines.push('M  V30 BEGIN BOND');
    for (let i = 0; i < nB; i++) {
      const b = mol.bonds[i];
      lines.push(`M  V30 ${i + 1} ${b.order} ${b.a + 1} ${b.b + 1}`);
    }
    lines.push('M  V30 END BOND');
    lines.push('M  V30 END CTAB');
    lines.push('M  END');
  } else {
    lines.push(`${String(nA).padStart(3)}${String(nB).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`);
    for (let i = 0; i < nA; i++) {
      const a = mol.atoms[i];
      const x = mol.coords[3 * i].toFixed(4).padStart(10);
      const y = mol.coords[3 * i + 1].toFixed(4).padStart(10);
      const z = mol.coords[3 * i + 2].toFixed(4).padStart(10);
      const el = a.element.padEnd(3);
      lines.push(`${x}${y}${z} ${el} 0  0  0  0  0  0  0  0  0  0  0  0`);
    }
    for (let i = 0; i < nB; i++) {
      const b = mol.bonds[i];
      lines.push(`${String(b.a + 1).padStart(3)}${String(b.b + 1).padStart(3)}${String(b.order).padStart(3)}  0  0  0  0`);
    }
    const charged = mol.atoms.filter((a) => a.charge !== 0);
    for (let k = 0; k < charged.length; k += 8) {
      const slice = charged.slice(k, k + 8);
      const pairs = slice.map((a) => `${String(a.index + 1).padStart(4)}${String(a.charge).padStart(4)}`).join('');
      lines.push(`M  CHG${String(slice.length).padStart(3)}${pairs}`);
    }
    lines.push('M  END');
  }

  lines.push('> <FORMULA>', mol.formula, '');
  lines.push('> <MOLECULAR_WEIGHT>', mol.molecularWeight.toFixed(2), '');
  if (mol.pubchemCid) lines.push('> <PUBCHEM_COMPOUND_CID>', String(mol.pubchemCid), '');
  if (mol.smiles) lines.push('> <SMILES>', mol.smiles, '');
  lines.push('$$$$', '');
  return lines.join('\n');
}
