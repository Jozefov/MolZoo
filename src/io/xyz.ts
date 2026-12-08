import { MoleculeParseError, RawAtom, RawMolecule } from './types';

/** Parse standard XYZ coordinate file (bonds are automatically inferred from covalent radii). */
export function parseXyz(text: string, fileName = 'molecule.xyz'): RawMolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length < 3) throw new MoleculeParseError('XYZ file is too short.');
  const nAtoms = parseInt(lines[0].trim(), 10);
  if (!Number.isFinite(nAtoms) || nAtoms <= 0) {
    throw new MoleculeParseError(`Invalid XYZ atom count on line 1: "${lines[0]}"`);
  }
  const title = lines[1].trim();
  const atoms: RawAtom[] = [];
  for (let i = 2; i < lines.length && atoms.length < nAtoms; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    const parts = l.split(/\s+/);
    if (parts.length < 4) continue;
    const element = parts[0];
    const x = parseFloat(parts[1]);
    const y = parseFloat(parts[2]);
    const z = parseFloat(parts[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    atoms.push({ element, x, y, z });
  }
  if (atoms.length === 0) throw new MoleculeParseError('No valid atom rows found in XYZ file.');
  const id = fileName.replace(/\.[^.]+$/, '') || 'molecule';
  return { id, title, format: 'xyz', atoms, bonds: [], notes: [] };
}
