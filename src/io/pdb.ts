import { MoleculeParseError, RawAtom, RawBond, RawMolecule } from './types';

/** Parse small-molecule / ligand PDB records (HETATM / ATOM + CONECT). */
export function parsePdbLigand(text: string, fileName = 'molecule.pdb'): RawMolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const atoms: RawAtom[] = [];
  const bonds: RawBond[] = [];
  const serialToIdx = new Map<number, number>();
  let title = '';
  let sawEndMdl = false;

  for (const l of lines) {
    const rec = l.slice(0, 6).trim();
    if (rec === 'ENDMDL') { sawEndMdl = true; continue; }
    if (rec === 'TITLE' || rec === 'COMPND') {
      const t = l.slice(10).trim();
      if (t) title = title ? `${title} ${t}` : t;
    } else if (!sawEndMdl && (rec === 'HETATM' || rec === 'ATOM')) {
      const alt = l[16] ?? ' ';
      if (alt !== ' ' && alt !== 'A' && alt !== '1') continue;
      const serial = parseInt(l.slice(6, 11).trim(), 10);
      const name = l.slice(12, 16).trim();
      const x = parseFloat(l.slice(30, 38));
      const y = parseFloat(l.slice(38, 46));
      const z = parseFloat(l.slice(46, 54));
      const elCol = l.slice(76, 78).trim();
      const element = elCol || name.replace(/[^A-Za-z]/g, '').slice(0, 2) || 'C';
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (Number.isFinite(serial)) serialToIdx.set(serial, atoms.length);
      atoms.push({ element, x, y, z, name });
    } else if (rec === 'CONECT') {
      const aSerial = parseInt(l.slice(6, 11).trim(), 10);
      const a = serialToIdx.get(aSerial);
      if (a === undefined) continue;
      for (const start of [11, 16, 21, 26]) {
        const s = l.slice(start, start + 5).trim();
        if (!s) continue;
        const b = serialToIdx.get(parseInt(s, 10));
        if (b !== undefined && a !== b) bonds.push({ a, b, order: 1 });
      }
    }
  }
  if (atoms.length === 0) throw new MoleculeParseError('No HETATM or ATOM records found in PDB file.');
  const id = fileName.replace(/\.[^.]+$/, '') || 'molecule';
  return { id, title, format: 'pdb', atoms, bonds, notes: [] };
}
