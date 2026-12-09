import { MoleculeParseError, RawAtom, RawBond, RawMolecule } from './types';
import { elementInfo } from '../model/elements';

/**
 * Infer element symbol from PDB atom name (columns 13–16) using official PDB alignment rules
 * when columns 77–78 are blank (e.g. " CA " -> C, "CA  " -> Ca, " HG1" -> H, "HG  " -> Hg).
 */
function inferPdbElement(rawCol13_16: string): string {
  const two = rawCol13_16.slice(0, 2);
  // Leading space or digit in col 13 means 1-letter element right-justified in col 14 (e.g. " CA ", "1HG2", " OD1")
  if (two[0] === ' ' || /\d/.test(two[0])) {
    const ch = two[1] ?? rawCol13_16.trim()[0] ?? 'C';
    return /[A-Za-z]/.test(ch) ? ch.toUpperCase() : 'C';
  }
  // 4-char hydrogen names like "HG12" or "HD21" starting with H + letter + digit
  if (two[0].toUpperCase() === 'H' && /\d/.test(rawCol13_16[2] ?? '')) {
    return 'H';
  }
  const letters = two.replace(/[^A-Za-z]/g, '');
  if (letters.length === 2) {
    const cand = letters[0].toUpperCase() + letters[1].toLowerCase();
    if (elementInfo(cand).z > 0) return cand;
  }
  return letters[0]?.toUpperCase() || 'C';
}

/** Parse small-molecule / ligand PDB records (HETATM / ATOM + CONECT). */
export function parsePdbLigand(text: string, fileName = 'molecule.pdb'): RawMolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const atoms: RawAtom[] = [];
  const serialToIdx = new Map<number, number>();
  // Track directed CONECT counts so duplicate CONECT entries encode double/triple bonds cleanly
  const directedCounts = new Map<string, number>();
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
      const rawName = l.slice(12, 16);
      const name = rawName.trim();
      const x = parseFloat(l.slice(30, 38));
      const y = parseFloat(l.slice(38, 46));
      const z = parseFloat(l.slice(46, 54));
      const elCol = l.slice(76, 78).trim();
      const element = elCol || inferPdbElement(rawName);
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
        if (b !== undefined && a !== b) {
          const dk = `${a}->${b}`;
          directedCounts.set(dk, (directedCounts.get(dk) ?? 0) + 1);
        }
      }
    }
  }
  if (atoms.length === 0) throw new MoleculeParseError('No HETATM or ATOM records found in PDB file.');

  // Merge symmetric CONECT records (max of a->b and b->a gives exact PDB bond order 1/2/3!)
  const seenUndir = new Set<string>();
  const bonds: RawBond[] = [];
  for (const [dk, cnt] of directedCounts.entries()) {
    const [aStr, bStr] = dk.split('->');
    const a = Number(aStr), b = Number(bStr);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const uk = `${lo}-${hi}`;
    if (seenUndir.has(uk)) continue;
    seenUndir.add(uk);
    const rev = directedCounts.get(`${b}->${a}`) ?? 0;
    const rawOrd = Math.max(cnt, rev);
    const order: 1 | 2 | 3 = rawOrd >= 3 ? 3 : rawOrd === 2 ? 2 : 1;
    bonds.push({ a: lo, b: hi, order });
  }

  const id = fileName.replace(/\.[^.]+$/, '') || 'molecule';
  return { id, title, format: 'pdb', atoms, bonds, notes: [] };
}
