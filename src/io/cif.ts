/**
 * Small-Molecule CIF / mmCIF Parser (CCDC, COD, and RCSB CCD / PDBx).
 *
 * Supports:
 *   1. RCSB Chemical Component Dictionary (`_chem_comp_atom` + `_chem_comp_bond`), preferring
 *      ideal 3D coordinates (`pdbx_model_Cartn_*_ideal`) with fallback to `model_Cartn_*`.
 *   2. PDBx / mmCIF Cartesian coordinates (`_atom_site.Cartn_x/y/z`).
 *   3. Crystallographic fractional CIFs (CCDC / COD `_atom_site_fract_x/y/z` + unit cell
 *      `_cell_length_a/b/c`, `_cell_angle_alpha/beta/gamma`) converted cleanly via exact
 *      triclinic orthogonalization to 3D Cartesian Å.
 */
import { MoleculeParseError, RawAtom, RawBond, RawMolecule } from './types';

function stripUncertainty(s: string): number {
  const cleaned = s.replace(/\(\d+\)$/, '');
  return parseFloat(cleaned);
}

function tokenizeCifLine(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && (line[i] === ' ' || line[i] === '\t')) i++;
    if (i >= n || line[i] === '#') break;
    if (line[i] === "'" || line[i] === '"') {
      const q = line[i++];
      const start = i;
      while (i < n && !(line[i] === q && (i + 1 >= n || line[i + 1] === ' ' || line[i + 1] === '\t'))) i++;
      out.push(line.slice(start, i));
      if (i < n) i++;
    } else {
      const start = i;
      while (i < n && line[i] !== ' ' && line[i] !== '\t') i++;
      out.push(line.slice(start, i));
    }
  }
  return out;
}

interface CifLoop {
  cols: string[];
  rows: string[][];
}

function parseCifStructures(text: string): { tags: Map<string, string>; loops: CifLoop[]; dataBlock: string } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const tags = new Map<string, string>();
  const loops: CifLoop[] = [];
  let dataBlock = '';
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#')) { i++; continue; }
    if (raw.toLowerCase().startsWith('data_')) {
      if (!dataBlock) dataBlock = raw.slice(5).trim();
      i++;
      continue;
    }
    if (raw.toLowerCase() === 'loop_') {
      i++;
      const cols: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('_')) {
        cols.push(lines[i].trim().split(/\s+/)[0].toLowerCase());
        i++;
      }
      const rows: string[][] = [];
      let curRow: string[] = [];
      while (i < lines.length) {
        const l = lines[i].trim();
        if (!l || l.startsWith('#')) { i++; continue; }
        if (l.startsWith('_') || l.toLowerCase() === 'loop_' || l.toLowerCase().startsWith('data_') || l.startsWith('save_')) break;
        if (l.startsWith(';')) {
          // Multi-line semicolon text value
          const buf = [l.slice(1)];
          i++;
          while (i < lines.length && !lines[i].startsWith(';')) { buf.push(lines[i]); i++; }
          i++;
          curRow.push(buf.join('\n').trim());
        } else {
          curRow.push(...tokenizeCifLine(l));
          i++;
        }
        while (cols.length > 0 && curRow.length >= cols.length) {
          rows.push(curRow.slice(0, cols.length));
          curRow = curRow.slice(cols.length);
        }
      }
      if (cols.length > 0 && rows.length > 0) loops.push({ cols, rows });
      continue;
    }
    if (raw.startsWith('_')) {
      const toks = tokenizeCifLine(raw);
      if (toks.length >= 2) {
        tags.set(toks[0].toLowerCase(), toks[1]);
      } else if (toks.length === 1 && i + 1 < lines.length) {
        const nxt = lines[i + 1].trim();
        if (nxt.startsWith(';')) {
          i++;
          const buf = [nxt.slice(1)];
          i++;
          while (i < lines.length && !lines[i].startsWith(';')) { buf.push(lines[i]); i++; }
          tags.set(toks[0].toLowerCase(), buf.join('\n').trim());
        }
      }
    }
    i++;
  }
  return { tags, loops, dataBlock };
}

function parseCifBondOrder(raw: string): 1 | 2 | 3 | 4 {
  const s = raw.trim().toUpperCase();
  if (s === 'DOUB' || s === 'DOUBLE' || s === '2') return 2;
  if (s === 'TRIP' || s === 'TRIPLE' || s === '3') return 3;
  if (s === 'AROM' || s === 'AROMATIC' || s === '4') return 4;
  return 1;
}

export function parseCif(text: string, fileName = 'molecule.cif'): RawMolecule {
  const { tags, loops, dataBlock } = parseCifStructures(text);
  const atoms: RawAtom[] = [];
  const bonds: RawBond[] = [];
  const notes: string[] = [];
  const nameToIdx = new Map<string, number>();

  // 1) Try RCSB CCD `_chem_comp_atom`
  const ccdAtomLoop = loops.find((lp) => lp.cols.some((c) => c.startsWith('_chem_comp_atom.')));
  if (ccdAtomLoop) {
    const col = (name: string) => ccdAtomLoop.cols.indexOf(name);
    const iId = col('_chem_comp_atom.atom_id');
    const iEl = col('_chem_comp_atom.type_symbol');
    const iChg = col('_chem_comp_atom.charge');
    const ixIdeal = col('_chem_comp_atom.pdbx_model_cartn_x_ideal');
    const iyIdeal = col('_chem_comp_atom.pdbx_model_cartn_y_ideal');
    const izIdeal = col('_chem_comp_atom.pdbx_model_cartn_z_ideal');
    const ixMod = col('_chem_comp_atom.model_cartn_x');
    const iyMod = col('_chem_comp_atom.model_cartn_y');
    const izMod = col('_chem_comp_atom.model_cartn_z');

    for (const row of ccdAtomLoop.rows) {
      const el = iEl >= 0 ? row[iEl] : 'C';
      const name = iId >= 0 ? row[iId] : el;
      let x = ixIdeal >= 0 ? stripUncertainty(row[ixIdeal]) : NaN;
      let y = iyIdeal >= 0 ? stripUncertainty(row[iyIdeal]) : NaN;
      let z = izIdeal >= 0 ? stripUncertainty(row[izIdeal]) : NaN;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        x = ixMod >= 0 ? stripUncertainty(row[ixMod]) : NaN;
        y = iyMod >= 0 ? stripUncertainty(row[iyMod]) : NaN;
        z = izMod >= 0 ? stripUncertainty(row[izMod]) : NaN;
      }
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const charge = iChg >= 0 ? parseInt(row[iChg], 10) || 0 : 0;
      nameToIdx.set(name, atoms.length);
      atoms.push({ element: el, x, y, z, charge, name });
    }

    const ccdBondLoop = loops.find((lp) => lp.cols.some((c) => c.startsWith('_chem_comp_bond.')));
    if (ccdBondLoop) {
      const colB = (name: string) => ccdBondLoop.cols.indexOf(name);
      const iA = colB('_chem_comp_bond.atom_id_1');
      const iB = colB('_chem_comp_bond.atom_id_2');
      const iOrd = colB('_chem_comp_bond.value_order');
      const iArom = colB('_chem_comp_bond.pdbx_aromatic_flag');
      for (const row of ccdBondLoop.rows) {
        const a = iA >= 0 ? nameToIdx.get(row[iA]) : undefined;
        const b = iB >= 0 ? nameToIdx.get(row[iB]) : undefined;
        if (a === undefined || b === undefined || a === b) continue;
        const isArom = iArom >= 0 && row[iArom].toUpperCase() === 'Y';
        const order = isArom ? 4 : iOrd >= 0 ? parseCifBondOrder(row[iOrd]) : 1;
        bonds.push({ a, b, order });
      }
    }
  }

  // 2) Fallback: `_atom_site` Cartesian (mmCIF) or fractional (CCDC / COD small-molecule CIF)
  if (atoms.length === 0) {
    const siteLoop = loops.find((lp) => lp.cols.some((c) => c.startsWith('_atom_site.') || c.startsWith('_atom_site_')));
    if (siteLoop) {
      const col = (...names: string[]) => {
        for (const n of names) {
          const idx = siteLoop.cols.indexOf(n);
          if (idx >= 0) return idx;
        }
        return -1;
      };
      const iEl = col('_atom_site.type_symbol', '_atom_site_type_symbol');
      const iLbl = col('_atom_site.label_atom_id', '_atom_site_label');
      const iAlt = col('_atom_site.label_alt_id', '_atom_site_disorder_group');
      const iModel = col('_atom_site.pdbx_pdb_model_num');
      const iCx = col('_atom_site.cartn_x', '_atom_site_cartn_x');
      const iCy = col('_atom_site.cartn_y', '_atom_site_cartn_y');
      const iCz = col('_atom_site.cartn_z', '_atom_site_cartn_z');
      const iFx = col('_atom_site.fract_x', '_atom_site_fract_x');
      const iFy = col('_atom_site.fract_y', '_atom_site_fract_y');
      const iFz = col('_atom_site.fract_z', '_atom_site_fract_z');

      const useCart = iCx >= 0 && iCy >= 0 && iCz >= 0;
      // Triclinic fractional -> Cartesian Å orthogonalization matrix
      const aL = stripUncertainty(tags.get('_cell_length_a') ?? tags.get('_cell.length_a') ?? '10');
      const bL = stripUncertainty(tags.get('_cell_length_b') ?? tags.get('_cell.length_b') ?? '10');
      const cL = stripUncertainty(tags.get('_cell_length_c') ?? tags.get('_cell.length_c') ?? '10');
      const al = (stripUncertainty(tags.get('_cell_angle_alpha') ?? tags.get('_cell.angle_alpha') ?? '90') * Math.PI) / 180;
      const be = (stripUncertainty(tags.get('_cell_angle_beta') ?? tags.get('_cell.angle_beta') ?? '90') * Math.PI) / 180;
      const ga = (stripUncertainty(tags.get('_cell_angle_gamma') ?? tags.get('_cell.angle_gamma') ?? '90') * Math.PI) / 180;
      const cosAl = Math.cos(al), cosBe = Math.cos(be), cosGa = Math.cos(ga), sinGa = Math.sin(ga) || 1;
      const vol = Math.sqrt(Math.max(1e-6, 1 - cosAl * cosAl - cosBe * cosBe - cosGa * cosGa + 2 * cosAl * cosBe * cosGa));

      let firstModel: string | null = null;
      for (const row of siteLoop.rows) {
        if (iModel >= 0) {
          if (firstModel === null) firstModel = row[iModel];
          else if (row[iModel] !== firstModel) continue;
        }
        if (iAlt >= 0) {
          const alt = row[iAlt];
          if (alt !== '.' && alt !== '?' && alt !== 'A' && alt !== '1') continue;
        }
        const label = iLbl >= 0 ? row[iLbl] : '';
        const el = iEl >= 0 && row[iEl] !== '?' && row[iEl] !== '.' ? row[iEl] : label.replace(/\d.*/, '') || 'C';
        let x: number, y: number, z: number;
        if (useCart) {
          x = stripUncertainty(row[iCx]);
          y = stripUncertainty(row[iCy]);
          z = stripUncertainty(row[iCz]);
        } else if (iFx >= 0 && iFy >= 0 && iFz >= 0) {
          const fx = stripUncertainty(row[iFx]);
          const fy = stripUncertainty(row[iFy]);
          const fz = stripUncertainty(row[iFz]);
          if (!Number.isFinite(fx) || !Number.isFinite(fy) || !Number.isFinite(fz)) continue;
          x = aL * fx + bL * cosGa * fy + cL * cosBe * fz;
          y = bL * sinGa * fy + cL * ((cosAl - cosBe * cosGa) / sinGa) * fz;
          z = (cL * vol / sinGa) * fz;
        } else {
          continue;
        }
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        if (label) nameToIdx.set(label, atoms.length);
        atoms.push({ element: el, x, y, z, name: label || el });
      }
      if (!useCart && atoms.length > 0) {
        notes.push('Fractional crystallographic CIF coordinates converted to Cartesian Å using unit cell parameters.');
      }
    }
  }

  if (atoms.length === 0) {
    throw new MoleculeParseError('No valid atomic coordinates found in CIF/mmCIF file.');
  }

  const baseName = fileName.replace(/\.[^.]+$/, '');
  const title = tags.get('_chem_comp.name') ?? tags.get('_chemical_name_common') ?? tags.get('_chemical_name_systematic') ?? '';
  const id = (dataBlock && dataBlock !== 'global' ? dataBlock : baseName) || 'molecule';
  return { id, title, format: 'cif', atoms, bonds, notes };
}
