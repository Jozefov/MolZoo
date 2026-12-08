import { buildMolecule, Molecule } from '../model/molecule';
import { parseMol2 } from './mol2';
import { parsePdbLigand } from './pdb';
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
  notes?: string[];
}

export function loadMolecule(text: string, fileName = 'molecule.sdf', meta: LoadMetadata = {}): Molecule {
  const trimmed = text.trim();
  if (!trimmed) throw new MoleculeParseError('File is empty.');
  const lower = fileName.toLowerCase();
  let raw: RawMolecule;

  if (lower.endsWith('.mol2') || trimmed.includes('@<TRIPOS>MOLECULE')) {
    raw = parseMol2(text, fileName);
  } else if (lower.endsWith('.xyz') || (/^\d+\s*\n/.test(trimmed) && !trimmed.includes('V2000') && !trimmed.includes('V3000'))) {
    raw = parseXyz(text, fileName);
  } else if (lower.endsWith('.pdb') || /^(HEADER|HETATM|ATOM|COMPND)\s/m.test(trimmed)) {
    raw = parsePdbLigand(text, fileName);
  } else if (lower.endsWith('.sdf') || lower.endsWith('.mol') || trimmed.includes('V2000') || trimmed.includes('V3000') || trimmed.includes('M  END')) {
    raw = parseSdf(text, fileName);
  } else {
    throw new MoleculeParseError(`Unsupported small-molecule file format: "${fileName}". Supported: .sdf, .mol, .mol2, .xyz, .pdb.`);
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
