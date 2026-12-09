import { buildMolecule, Molecule } from '../model/molecule';
import { parseCif } from './cif';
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
  } else if (
    lower.endsWith('.cif') ||
    lower.endsWith('.mmcif') ||
    (/^data_/m.test(trimmed) && (trimmed.includes('_atom_site') || trimmed.includes('_chem_comp_atom')))
  ) {
    raw = parseCif(text, fileName);
  } else if (lower.endsWith('.xyz') || (/^\d+\s*\n/.test(trimmed) && !trimmed.includes('V2000') && !trimmed.includes('V3000'))) {
    raw = parseXyz(text, fileName);
  } else if (lower.endsWith('.pdb') || /^(HEADER|HETATM|ATOM|COMPND)\s/m.test(trimmed)) {
    raw = parsePdbLigand(text, fileName);
  } else if (lower.endsWith('.sdf') || lower.endsWith('.mol') || trimmed.includes('V2000') || trimmed.includes('V3000') || trimmed.includes('M  END')) {
    raw = parseSdf(text, fileName);
  } else {
    throw new MoleculeParseError(
      `Unsupported small-molecule file format: "${fileName}". Supported: .sdf, .mol (V2000/V3000), .mol2, .cif/.mmcif, .xyz, .pdb, .smi.`,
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

/** Serialize an immutable Molecule cleanly back to standard MDL V2000/V3000 SDF for download! */
export function serializeSdf(mol: Molecule): string {
  const nA = mol.atoms.length;
  const nB = mol.bonds.length;
  const lines: string[] = [
    mol.id.slice(0, 78),
    `  MolArt             ${mol.is2D ? '2D' : '3D'}`,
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
