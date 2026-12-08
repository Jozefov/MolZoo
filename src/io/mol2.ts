import { MoleculeParseError, RawAtom, RawBond, RawMolecule } from './types';

/** Parse a Tripos MOL2 file (@<TRIPOS>MOLECULE, @<TRIPOS>ATOM, @<TRIPOS>BOND). */
export function parseMol2(text: string, fileName = 'molecule.mol2'): RawMolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let section = '';
  let molLine = 0;
  let title = '';
  const atoms: RawAtom[] = [];
  const bonds: RawBond[] = [];
  const idToIdx = new Map<number, number>();

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@<TRIPOS>')) {
      section = line.slice(9).toUpperCase();
      molLine = 0;
      continue;
    }
    if (section === 'MOLECULE') {
      if (molLine === 0) title = line;
      molLine++;
    } else if (section === 'ATOM') {
      const p = line.split(/\s+/);
      if (p.length < 6) continue;
      const atomId = parseInt(p[0], 10);
      const name = p[1];
      const x = parseFloat(p[2]);
      const y = parseFloat(p[3]);
      const z = parseFloat(p[4]);
      const sybylType = p[5];
      const element = sybylType.split('.')[0];
      idToIdx.set(atomId, atoms.length);
      atoms.push({ element, x, y, z, name });
    } else if (section === 'BOND') {
      const p = line.split(/\s+/);
      if (p.length < 4) continue;
      const a = idToIdx.get(parseInt(p[1], 10));
      const b = idToIdx.get(parseInt(p[2], 10));
      const t = p[3].toLowerCase();
      const order: 1 | 2 | 3 | 4 = t === '2' ? 2 : t === '3' ? 3 : t === 'ar' ? 4 : 1;
      if (a !== undefined && b !== undefined) bonds.push({ a, b, order });
    }
  }
  if (atoms.length === 0) throw new MoleculeParseError('No @<TRIPOS>ATOM records found in MOL2 file.');
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const id = title && title !== '****' ? title : baseName || 'molecule';
  return { id, title: title !== id ? title : '', format: 'mol2', atoms, bonds, notes: [] };
}
