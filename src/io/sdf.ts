import { MoleculeParseError, RawAtom, RawBond, RawMolecule } from './types';

function parseV2000Charge(code: number): number {
  const map: Record<number, number> = { 1: 3, 2: 2, 3: 1, 5: -1, 6: -2, 7: -3 };
  return map[code] ?? 0;
}

function parseV2000BondOrder(code: number): 1 | 2 | 3 | 4 {
  if (code === 2) return 2;
  if (code === 3) return 3;
  if (code === 4) return 4;
  return 1;
}

/**
 * Parse an MDL MOL / SDF file (V2000 or V3000). Reads the first record when an SDF contains multiple entries.
 */
export function parseSdf(text: string, fileName = 'molecule.sdf'): RawMolecule {
  const clean = text.replace(/\r\n?/g, '\n');
  const firstRecord = clean.split(/\n\$\$\$\$/)[0];
  const lines = firstRecord.split('\n');
  if (lines.length < 4) throw new MoleculeParseError('SDF/MOL file is too short.');

  const headerTitle = lines[0].trim();
  const programLine = lines[1] ?? '';
  const dimFlag = programLine.slice(20, 22).trim().toUpperCase();
  const countsLine = lines[3] ?? '';
  const isV3000 = /V3000/i.test(countsLine);

  const atoms: RawAtom[] = [];
  const bonds: RawBond[] = [];
  const notes: string[] = [];

  let cursor = 4;
  if (isV3000) {
    let inAtoms = false;
    let inBonds = false;
    const idToIdx = new Map<number, number>();
    let cont = '';
    for (; cursor < lines.length; cursor++) {
      const line = lines[cursor];
      if (line.startsWith('M  END')) { cursor++; break; }
      if (!line.startsWith('M  V30')) continue;
      let body = line.slice(6).trim();
      // Official V3000 line continuation: trailing '-' merges with the next M  V30 line
      if (body.endsWith('-')) {
        cont += body.slice(0, -1);
        continue;
      }
      if (cont) {
        body = cont + body;
        cont = '';
      }
      if (body === 'BEGIN ATOM') { inAtoms = true; continue; }
      if (body === 'END ATOM') { inAtoms = false; continue; }
      if (body === 'BEGIN BOND') { inBonds = true; continue; }
      if (body === 'END BOND') { inBonds = false; continue; }
      if (inAtoms) {
        const parts = body.split(/\s+/);
        const idxNum = parseInt(parts[0], 10);
        const element = parts[1];
        const x = parseFloat(parts[2]);
        const y = parseFloat(parts[3]);
        const z = parseFloat(parts[4]);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        let charge = 0;
        for (const p of parts.slice(5)) {
          const m = /^CHG=(-?\d+)$/.exec(p);
          if (m) charge = parseInt(m[1], 10);
        }
        idToIdx.set(idxNum, atoms.length);
        atoms.push({ element, x, y, z, charge });
      } else if (inBonds) {
        const parts = body.split(/\s+/);
        const order = parseV2000BondOrder(parseInt(parts[1], 10));
        const a = idToIdx.get(parseInt(parts[2], 10));
        const b = idToIdx.get(parseInt(parts[3], 10));
        if (a !== undefined && b !== undefined) bonds.push({ a, b, order });
      }
    }
  } else {
    // V2000 uses fixed 3-character columns for atom and bond counts (e.g. "113119" for 113 atoms, 119 bonds)
    const nAtoms = parseInt(countsLine.slice(0, 3).trim(), 10);
    const nBonds = parseInt(countsLine.slice(3, 6).trim(), 10);
    if (!Number.isFinite(nAtoms) || nAtoms <= 0) {
      throw new MoleculeParseError(`Invalid V2000 counts line: "${countsLine}"`);
    }
    if (lines.length < 4 + nAtoms + (Number.isFinite(nBonds) ? nBonds : 0)) {
      throw new MoleculeParseError('SDF/MOL file ends before all atoms and bonds are read.');
    }
    for (let i = 0; i < nAtoms; i++) {
      const l = lines[cursor++];
      const x = parseFloat(l.slice(0, 10));
      const y = parseFloat(l.slice(10, 20));
      const z = parseFloat(l.slice(20, 30));
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        throw new MoleculeParseError(`Invalid atom coordinates at line ${cursor}: "${l}"`);
      }
      const element = l.slice(31, 34).trim() || l.trim().split(/\s+/)[3] || 'C';
      const chgCode = parseInt(l.slice(36, 39).trim(), 10) || 0;
      atoms.push({ element, x, y, z, charge: parseV2000Charge(chgCode) });
    }
    const nb = Number.isFinite(nBonds) && nBonds > 0 ? nBonds : 0;
    for (let i = 0; i < nb; i++) {
      const l = lines[cursor++];
      const a = parseInt(l.slice(0, 3).trim(), 10) - 1;
      const b = parseInt(l.slice(3, 6).trim(), 10) - 1;
      const order = parseV2000BondOrder(parseInt(l.slice(6, 9).trim(), 10));
      if (Number.isFinite(a) && Number.isFinite(b)) bonds.push({ a, b, order });
    }
    // Parse M  CHG lines until M  END
    let sawMChg = false;
    for (; cursor < lines.length; cursor++) {
      const l = lines[cursor];
      if (l.startsWith('M  END')) { cursor++; break; }
      if (l.startsWith('M  CHG')) {
        if (!sawMChg) {
          for (const a of atoms) a.charge = 0;
          sawMChg = true;
        }
        const parts = l.slice(6).trim().split(/\s+/).map((x) => parseInt(x, 10));
        const count = parts[0] || 0;
        for (let k = 0; k < count; k++) {
          const idx = parts[1 + 2 * k] - 1;
          const chg = parts[2 + 2 * k];
          if (idx >= 0 && idx < atoms.length && Number.isFinite(chg)) atoms[idx].charge = chg;
        }
      }
    }
  }

  // Parse SDF data tags: > <TAG_NAME>
  const props: Record<string, string> = {};
  for (; cursor < lines.length; cursor++) {
    const m = /^>\s*<([^>]+)>/.exec(lines[cursor]);
    if (!m) continue;
    const key = m[1].trim();
    const vals: string[] = [];
    while (cursor + 1 < lines.length && lines[cursor + 1].trim() !== '') {
      vals.push(lines[++cursor].trim());
    }
    if (vals.length) props[key] = vals.join(' ');
  }

  const cidStr = props.PUBCHEM_COMPOUND_CID ?? props.CID ?? (/^\d+$/.test(headerTitle) ? headerTitle : undefined);
  const pubchemCid = cidStr && /^\d+$/.test(cidStr) ? parseInt(cidStr, 10) : undefined;
  const smiles = props.PUBCHEM_OPENEYE_CAN_SMILES ?? props.PUBCHEM_SMILES ?? props.CANONICAL_SMILES ?? props.SMILES;
  const inchiKey = props.PUBCHEM_IUPAC_INCHIKEY ?? props.INCHIKEY ?? props.InChIKey;
  const naturalProductId = props.COCONUT_ID ?? props.NPATLAS_ID ?? props.LOTUS_ID;
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const id = (headerTitle && !/^\d+$/.test(headerTitle) ? headerTitle : baseName) || (pubchemCid ? `CID-${pubchemCid}` : 'molecule');
  const title = props.PUBCHEM_IUPAC_TRADITIONAL_NAME ?? props.PUBCHEM_IUPAC_NAME ?? props.NAME ?? (headerTitle && headerTitle !== id ? headerTitle : '');

  const recordCount = clean.split(/\n\$\$\$\$/).filter((r) => r.trim().length > 0).length;
  if (recordCount > 1) {
    notes.push(`SDF contains ${recordCount} entries; showing the first molecule.`);
  }

  return {
    id,
    title,
    format: fileName.toLowerCase().endsWith('.mol') ? 'mol' : 'sdf',
    atoms,
    bonds,
    pubchemCid,
    smiles,
    inchiKey,
    naturalProductId,
    is2D: dimFlag === '2D' ? true : undefined,
    notes,
  };
}
