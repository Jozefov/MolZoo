import { MoleculeParseError, RawAtom, RawMolecule } from './types';

/**
 * Parse standard XYZ coordinate files (including QM atomic-number rows like "6 0.0 0.0 0.0"
 * and multi-frame trajectories — displays the first frame with a clear note).
 */
export function parseXyz(text: string, fileName = 'molecule.xyz'): RawMolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length < 3) throw new MoleculeParseError('XYZ file is too short.');
  const nAtoms = parseInt(lines[0].trim(), 10);
  if (!Number.isFinite(nAtoms) || nAtoms <= 0) {
    throw new MoleculeParseError(`Invalid XYZ atom count on line 1: "${lines[0]}"`);
  }
  const title = lines[1].trim();
  const atoms: RawAtom[] = [];
  let lastLine = 2;
  for (let i = 2; i < lines.length && atoms.length < nAtoms; i++) {
    lastLine = i;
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

  // Detect multi-frame XYZ trajectory cleanly
  const notes: string[] = [];
  let extraFrames = 0;
  for (let i = lastLine + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    const cnt = parseInt(t, 10);
    if (Number.isFinite(cnt) && cnt > 0 && /^\d+$/.test(t)) {
      extraFrames++;
      i += cnt + 1;
    } else {
      break;
    }
  }
  if (extraFrames > 0) {
    notes.push(`XYZ trajectory contains ${extraFrames + 1} frames; showing frame 1.`);
  }

  const id = fileName.replace(/\.[^.]+$/, '') || 'molecule';
  return { id, title, format: 'xyz', atoms, bonds: [], notes };
}
