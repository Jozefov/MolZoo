/**
 * High-Performance Macromolecular mmCIF & BinaryCIF (`.cif` / `.mmcif` / `.bcif`) Parser.
 *
 * Extracts:
 *   - `_atom_site` (Cartesian coordinates, chains, seq IDs, comp IDs, B-factor / pLDDT, altlocs, models)
 *   - `_entity` & `_entity_poly` (authoritative entity descriptions and polymer types: protein / DNA / RNA)
 *   - `_struct_conf` & `_struct_sheet_range` (authoritative secondary structure helices & sheets)
 *   - `_struct_conn` (disulfide bridges & covalent crosslinks)
 *   - `_refine` / `_em_3d_reconstruction` / `_exptl` (resolution & experimental method)
 *   - `_ma_qa_metric_local` (AlphaFold DB / ModelArchive pLDDT confidence flag)
 *   - `_pdbx_struct_assembly_gen` & `_pdbx_struct_oper_list` (biological assembly expansion!)
 */
import type { MacroHeaderSS, MacroRawAtom, RawBiomolecule } from '../model/buildBiomolecule';
import { decodeBinaryCif } from './bcif';
import { MoleculeParseError } from './types';

export interface MacroParseOptions {
  /** 1-based model number to load from multi-model NMR/MD files (default 1). */
  model?: number;
  /** Assembly ID to expand (`'asymmetric'` default, or `'1'` for primary biological assembly). */
  assembly?: string;
}

interface TableView {
  rowCount: number;
  str(col: string, row: number): string;
  num(col: string, row: number): number;
  has(col: string): boolean;
}

function emptyTable(): TableView {
  return { rowCount: 0, str: () => '', num: () => NaN, has: () => false };
}

/** Fast streaming mmCIF text parser that only retains tables needed for macromolecular visualization. */
const WANTED_CATEGORIES = new Set([
  '_entry',
  '_struct',
  '_exptl',
  '_refine',
  '_em_3d_reconstruction',
  '_entity',
  '_entity_poly',
  '_struct_conf',
  '_struct_sheet_range',
  '_struct_conn',
  '_ma_qa_metric_local',
  '_pdbx_struct_assembly_gen',
  '_pdbx_struct_oper_list',
  '_atom_site',
]);

function tokenizeLineFast(line: string, out: string[]): void {
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && (line.charCodeAt(i) === 32 || line.charCodeAt(i) === 9)) i++;
    if (i >= n) break;
    const ch = line.charCodeAt(i);
    if (ch === 35) break; // '#'
    if (ch === 39 || ch === 34) { // '\'' or '"'
      const q = ch;
      i++;
      const start = i;
      while (i < n) {
        if (line.charCodeAt(i) === q && (i + 1 >= n || line.charCodeAt(i + 1) === 32 || line.charCodeAt(i + 1) === 9)) {
          break;
        }
        i++;
      }
      out.push(line.slice(start, i));
      if (i < n) i++;
    } else {
      const start = i;
      while (i < n && line.charCodeAt(i) !== 32 && line.charCodeAt(i) !== 9) i++;
      out.push(line.slice(start, i));
    }
  }
}

function parseTextTables(text: string): { header: string; tables: Map<string, TableView> } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const nLines = lines.length;
  const tables = new Map<string, TableView>();
  const kvMap = new Map<string, Map<string, string>>();
  let header = '';
  let i = 0;

  while (i < nLines) {
    const raw = lines[i].trim();
    if (!raw || raw.charCodeAt(0) === 35) { i++; continue; }
    if (raw.startsWith('data_') || raw.startsWith('DATA_')) {
      if (!header) header = raw.slice(5).trim();
      i++;
      continue;
    }
    if (raw === 'loop_' || raw === 'LOOP_') {
      i++;
      const cols: string[] = [];
      let catName = '';
      while (i < nLines) {
        const l = lines[i].trim();
        if (!l || l.charCodeAt(0) === 35) { i++; continue; }
        if (l.charCodeAt(0) !== 95) break; // '_'
        const tag = l.split(/\s+/)[0].toLowerCase();
        const dot = tag.indexOf('.');
        if (dot > 0) {
          if (!catName) catName = tag.slice(0, dot);
          cols.push(tag.slice(dot + 1));
        } else {
          cols.push(tag);
        }
        i++;
      }
      const wanted = WANTED_CATEGORIES.has(catName);
      const nCols = cols.length;
      const colData: string[][] = wanted ? Array.from({ length: nCols }, () => []) : [];
      const rowBuf: string[] = [];

      while (i < nLines) {
        const line = lines[i];
        const l = line.trim();
        if (!l || l.charCodeAt(0) === 35) { i++; continue; }
        const c0 = l.charCodeAt(0);
        if (c0 === 95 || l === 'loop_' || l === 'LOOP_' || l.startsWith('data_') || l.startsWith('DATA_') || l.startsWith('save_')) {
          break;
        }
        if (line.charCodeAt(0) === 59) { // ';' multiline block
          const buf = [line.slice(1)];
          i++;
          while (i < nLines && lines[i].charCodeAt(0) !== 59) {
            if (wanted) buf.push(lines[i]);
            i++;
          }
          i++;
          if (wanted) rowBuf.push(buf.join('\n').trim());
        } else {
          if (wanted) tokenizeLineFast(line, rowBuf);
          i++;
        }
        if (wanted && nCols > 0) {
          let offset = 0;
          while (rowBuf.length - offset >= nCols) {
            for (let c = 0; c < nCols; c++) colData[c].push(rowBuf[offset + c]);
            offset += nCols;
          }
          if (offset > 0) rowBuf.splice(0, offset);
        }
      }

      if (wanted && nCols > 0 && colData[0].length > 0) {
        const colIndex = new Map<string, number>();
        cols.forEach((c, idx) => colIndex.set(c, idx));
        const rowCount = colData[0].length;
        tables.set(catName, {
          rowCount,
          has: (c) => colIndex.has(c),
          str: (c, r) => {
            const idx = colIndex.get(c);
            if (idx === undefined) return '';
            const v = colData[idx][r];
            return v === '.' || v === '?' ? '' : v;
          },
          num: (c, r) => {
            const idx = colIndex.get(c);
            if (idx === undefined) return NaN;
            const v = colData[idx][r];
            return v === '.' || v === '?' ? NaN : parseFloat(v);
          },
        });
      }
      continue;
    }

    if (raw.charCodeAt(0) === 95) { // Single key-value tag
      const dot = raw.indexOf('.');
      if (dot > 0) {
        const cat = raw.slice(0, dot).toLowerCase();
        if (WANTED_CATEGORIES.has(cat)) {
          const toks: string[] = [];
          tokenizeLineFast(raw, toks);
          const col = toks[0].slice(dot + 1).toLowerCase();
          let val = toks[1] ?? '';
          if (toks.length === 1 && i + 1 < nLines && lines[i + 1].charCodeAt(0) === 59) {
            i++;
            const buf = [lines[i].slice(1)];
            i++;
            while (i < nLines && lines[i].charCodeAt(0) !== 59) { buf.push(lines[i]); i++; }
            val = buf.join('\n').trim();
          }
          let map = kvMap.get(cat);
          if (!map) { map = new Map(); kvMap.set(cat, map); }
          map.set(col, val === '.' || val === '?' ? '' : val);
        }
      }
    }
    i++;
  }

  for (const [cat, map] of kvMap) {
    if (tables.has(cat)) continue;
    tables.set(cat, {
      rowCount: 1,
      has: (c) => map.has(c),
      str: (c) => map.get(c) ?? '',
      num: (c) => {
        const v = map.get(c);
        return v ? parseFloat(v) : NaN;
      },
    });
  }

  return { header, tables };
}

function parseOperExpression(expr: string): string[][] {
  // Handle standard wwPDB oper_expression syntax: "1", "(1,2,3)", "(1-4)", "(1,2)(3,4)"
  const groups: string[][] = [];
  const parenRe = /\(([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = parenRe.exec(expr)) !== null) {
    groups.push(expandOperList(m[1]));
  }
  if (groups.length === 0) groups.push(expandOperList(expr));
  if (groups.length === 1) return groups[0].map((id) => [id]);
  // Cartesian product of operation groups (e.g. "(1,2)(3,4)")
  let combos: string[][] = [[]];
  for (const g of groups) {
    const next: string[][] = [];
    for (const c of combos) for (const id of g) next.push([...c, id]);
    combos = next;
    if (combos.length > 64) break;
  }
  return combos;
}

function expandOperList(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const t = part.trim();
    const dash = /^(\d+)-(\d+)$/.exec(t);
    if (dash) {
      const a = parseInt(dash[1], 10), b = parseInt(dash[2], 10);
      for (let k = a; k <= b && out.length < 64; k++) out.push(String(k));
    } else if (t) {
      out.push(t);
    }
  }
  return out;
}

function composeMat3x4(a: number[], b: number[]): number[] {
  // Apply b first, then a: a * b
  const out = new Array<number>(12).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 4 + c] =
        a[r * 4 + 0] * b[0 * 4 + c] +
        a[r * 4 + 1] * b[1 * 4 + c] +
        a[r * 4 + 2] * b[2 * 4 + c];
    }
    out[r * 4 + 3] =
      a[r * 4 + 0] * b[3] +
      a[r * 4 + 1] * b[7] +
      a[r * 4 + 2] * b[11] +
      a[r * 4 + 3];
  }
  return out;
}

function extractRawFromTables(
  header: string,
  tables: Map<string, TableView>,
  fileName: string,
  format: 'cif' | 'bcif',
  opts: MacroParseOptions = {},
): RawBiomolecule {
  const atomSite = tables.get('_atom_site') ?? emptyTable();
  if (atomSite.rowCount === 0) {
    throw new MoleculeParseError('No _atom_site records found in mmCIF/BinaryCIF structure.');
  }

  const entryTbl = tables.get('_entry') ?? emptyTable();
  const structTbl = tables.get('_struct') ?? emptyTable();
  const exptlTbl = tables.get('_exptl') ?? emptyTable();
  const refineTbl = tables.get('_refine') ?? emptyTable();
  const emTbl = tables.get('_em_3d_reconstruction') ?? emptyTable();
  const entityTbl = tables.get('_entity') ?? emptyTable();
  const entityPolyTbl = tables.get('_entity_poly') ?? emptyTable();
  const confTbl = tables.get('_struct_conf') ?? emptyTable();
  const sheetTbl = tables.get('_struct_sheet_range') ?? emptyTable();
  const asmGenTbl = tables.get('_pdbx_struct_assembly_gen') ?? emptyTable();
  const operTbl = tables.get('_pdbx_struct_oper_list') ?? emptyTable();
  const qaTbl = tables.get('_ma_qa_metric_local') ?? emptyTable();

  const entityDesc = new Map<string, string>();
  for (let r = 0; r < entityTbl.rowCount; r++) {
    const eid = entityTbl.str('id', r);
    const desc = entityTbl.str('pdbx_description', r);
    if (eid && desc) entityDesc.set(eid, desc);
  }

  const entityPolyType = new Map<string, 'protein' | 'dna' | 'rna'>();
  for (let r = 0; r < entityPolyTbl.rowCount; r++) {
    const eid = entityPolyTbl.str('entity_id', r);
    const tp = entityPolyTbl.str('type', r).toLowerCase();
    if (!eid) continue;
    if (tp.includes('polypeptide')) entityPolyType.set(eid, 'protein');
    else if (tp.includes('deoxyribonucleotide')) entityPolyType.set(eid, 'dna');
    else if (tp.includes('ribonucleotide')) entityPolyType.set(eid, 'rna');
  }

  // Secondary structure ranges from mmCIF headers (prefer auth_asym_id + auth_seq_id matching atom_site)
  const headerSS: MacroHeaderSS[] = [];
  for (let r = 0; r < confTbl.rowCount; r++) {
    const cid = confTbl.str('conf_type_id', r).toUpperCase();
    // Skip polyproline-II (HELX_LH_PP_P) and turns; keep real helices and AlphaFold STRN beta-strands!
    let ssKind: 'helix' | 'sheet' | null = null;
    if (cid.startsWith('STRN')) ssKind = 'sheet';
    else if (cid.startsWith('HELX') && !cid.includes('_PP_')) ssKind = 'helix';
    if (!ssKind) continue;
    const ch = confTbl.str('beg_auth_asym_id', r) || confTbl.str('beg_label_asym_id', r);
    const s0 = parseInt(confTbl.str('beg_auth_seq_id', r) || confTbl.str('beg_label_seq_id', r), 10);
    const s1 = parseInt(confTbl.str('end_auth_seq_id', r) || confTbl.str('end_label_seq_id', r), 10);
    if (ch && Number.isFinite(s0) && Number.isFinite(s1)) {
      headerSS.push({ chainId: ch, startSeq: Math.min(s0, s1), endSeq: Math.max(s0, s1), kind: ssKind });
    }
  }
  for (let r = 0; r < sheetTbl.rowCount; r++) {
    const ch = sheetTbl.str('beg_auth_asym_id', r) || sheetTbl.str('beg_label_asym_id', r);
    const s0 = parseInt(sheetTbl.str('beg_auth_seq_id', r) || sheetTbl.str('beg_label_seq_id', r), 10);
    const s1 = parseInt(sheetTbl.str('end_auth_seq_id', r) || sheetTbl.str('end_label_seq_id', r), 10);
    if (ch && Number.isFinite(s0) && Number.isFinite(s1)) {
      headerSS.push({ chainId: ch, startSeq: Math.min(s0, s1), endSeq: Math.max(s0, s1), kind: 'sheet' });
    }
  }

  // Scan models & extract selected model atoms
  const hasModel = atomSite.has('pdbx_pdb_model_num');
  const modelSet = new Set<number>();
  const targetModel = opts.model ?? 1;
  let firstModelNum = 1;
  if (hasModel) {
    for (let r = 0; r < atomSite.rowCount; r++) {
      const m = parseInt(atomSite.str('pdbx_pdb_model_num', r), 10);
      if (Number.isFinite(m)) {
        if (modelSet.size === 0) firstModelNum = m;
        modelSet.add(m);
      }
    }
  }
  const activeModel = modelSet.has(targetModel) ? targetModel : firstModelNum;

  const useAuthChain = atomSite.has('auth_asym_id');
  const useAuthSeq = atomSite.has('auth_seq_id');
  const useAuthComp = atomSite.has('auth_comp_id');
  const useAuthAtom = atomSite.has('auth_atom_id');
  const hasLabelAsym = atomSite.has('label_asym_id');
  const hasAlt = atomSite.has('label_alt_id');
  const hasB = atomSite.has('b_iso_or_equiv');
  const hasOcc = atomSite.has('occupancy');
  const hasGroup = atomSite.has('group_pdb');
  const hasEntityId = atomSite.has('label_entity_id');
  const hasIns = atomSite.has('pdbx_pdb_ins_code');
  const hasCharge = atomSite.has('pdbx_formal_charge');

  const asymToAuth = new Map<string, string>();
  const baseAtoms: (MacroRawAtom & { labelAsym: string })[] = [];

  for (let r = 0; r < atomSite.rowCount; r++) {
    if (hasModel) {
      const m = parseInt(atomSite.str('pdbx_pdb_model_num', r), 10);
      if (Number.isFinite(m) && m !== activeModel) continue;
    }
    if (hasAlt) {
      const alt = atomSite.str('label_alt_id', r);
      if (alt && alt !== 'A' && alt !== '1') continue;
    }
    const x = atomSite.num('cartn_x', r);
    const y = atomSite.num('cartn_y', r);
    const z = atomSite.num('cartn_z', r);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const labelAsym = hasLabelAsym ? atomSite.str('label_asym_id', r) : '';
    const chainId = (useAuthChain ? atomSite.str('auth_asym_id', r) : '') || labelAsym || 'A';
    if (labelAsym && !asymToAuth.has(labelAsym)) asymToAuth.set(labelAsym, chainId);

    const compId = (useAuthComp ? atomSite.str('auth_comp_id', r) : '') || atomSite.str('label_comp_id', r) || 'UNK';
    const seqStr = (useAuthSeq ? atomSite.str('auth_seq_id', r) : '') || atomSite.str('label_seq_id', r);
    const seqId = parseInt(seqStr, 10) || 1;
    const name = (useAuthAtom ? atomSite.str('auth_atom_id', r) : '') || atomSite.str('label_atom_id', r) || 'C';
    const element = atomSite.str('type_symbol', r) || name.replace(/\d.*/, '') || 'C';
    const isHet = hasGroup ? atomSite.str('group_pdb', r).toUpperCase() === 'HETATM' : false;
    const bFactor = hasB ? atomSite.num('b_iso_or_equiv', r) : 0;
    const occupancy = hasOcc ? atomSite.num('occupancy', r) : 1;
    const eid = hasEntityId ? atomSite.str('label_entity_id', r) : '';
    const insCode = hasIns ? atomSite.str('pdbx_pdb_ins_code', r) : '';
    const charge = hasCharge ? parseInt(atomSite.str('pdbx_formal_charge', r), 10) || 0 : 0;

    baseAtoms.push({
      element,
      name,
      x,
      y,
      z,
      chainId,
      seqId,
      insCode,
      compId,
      isHet,
      bFactor: Number.isFinite(bFactor) ? bFactor : 0,
      occupancy: Number.isFinite(occupancy) ? occupancy : 1,
      charge,
      entityDesc: eid ? entityDesc.get(eid) : undefined,
      polyTypeHint: eid ? entityPolyType.get(eid) : undefined,
      labelAsym: labelAsym || chainId,
    });
  }

  // Optional biological assembly expansion when requested (e.g. assembly = '1')
  const hasAssemblies = asmGenTbl.rowCount > 0 && operTbl.rowCount > 0;
  let finalAtoms: MacroRawAtom[] = baseAtoms;
  let activeAssembly = 'asymmetric';
  const notes: string[] = [];

  if (opts.assembly && opts.assembly !== 'asymmetric' && hasAssemblies) {
    const opsById = new Map<string, number[]>();
    for (let r = 0; r < operTbl.rowCount; r++) {
      const oid = operTbl.str('id', r);
      if (!oid) continue;
      opsById.set(oid, [
        operTbl.num('matrix[1][1]', r) || 0, operTbl.num('matrix[1][2]', r) || 0, operTbl.num('matrix[1][3]', r) || 0, operTbl.num('vector[1]', r) || 0,
        operTbl.num('matrix[2][1]', r) || 0, operTbl.num('matrix[2][2]', r) || 0, operTbl.num('matrix[2][3]', r) || 0, operTbl.num('vector[2]', r) || 0,
        operTbl.num('matrix[3][1]', r) || 0, operTbl.num('matrix[3][2]', r) || 0, operTbl.num('matrix[3][3]', r) || 0, operTbl.num('vector[3]', r) || 0,
      ]);
    }
    const expanded: MacroRawAtom[] = [];
    for (let r = 0; r < asmGenTbl.rowCount; r++) {
      if (asmGenTbl.str('assembly_id', r) !== opts.assembly) continue;
      const asymSet = new Set(asmGenTbl.str('asym_id_list', r).split(',').map((s) => s.trim()).filter(Boolean));
      const combos = parseOperExpression(asmGenTbl.str('oper_expression', r));
      combos.forEach((opIds, ci) => {
        let mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
        for (const oid of opIds) {
          const m = opsById.get(oid);
          if (m) mat = composeMat3x4(mat, m);
        }
        const suffix = combos.length > 1 && ci > 0 ? `_${ci + 1}` : '';
        for (const a of baseAtoms) {
          if (!asymSet.has(a.labelAsym)) continue;
          expanded.push({
            ...a,
            chainId: `${a.chainId}${suffix}`,
            x: mat[0] * a.x + mat[1] * a.y + mat[2] * a.z + mat[3],
            y: mat[4] * a.x + mat[5] * a.y + mat[6] * a.z + mat[7],
            z: mat[8] * a.x + mat[9] * a.y + mat[10] * a.z + mat[11],
          });
        }
      });
    }
    if (expanded.length > 0 && expanded.length <= 80000) {
      finalAtoms = expanded;
      activeAssembly = opts.assembly;
      notes.push(`Biological assembly ${opts.assembly} applied (${expanded.length} atoms).`);
    }
  }

  const rawEntryId = entryTbl.str('id', 0) || header || fileName.replace(/\.(cif|mmcif|bcif)(\.gz)?$/i, '');
  const title = structTbl.str('title', 0) || '';
  const expMethod = exptlTbl.str('method', 0) || undefined;
  const resXray = refineTbl.num('ls_d_res_high', 0);
  const resEm = emTbl.num('resolution', 0);
  const resolution = Number.isFinite(resXray) ? resXray : Number.isFinite(resEm) ? resEm : undefined;
  const isAf = /^AF-([A-Z0-9]+)-/i.exec(rawEntryId);
  const pdbMatch = /^[0-9][A-Za-z0-9]{3}$/.test(rawEntryId);

  return {
    id: rawEntryId,
    title,
    format,
    pdbId: pdbMatch ? rawEntryId.toUpperCase() : undefined,
    uniprotId: isAf ? isAf[1].toUpperCase() : undefined,
    resolution,
    expMethod,
    modelCount: Math.max(1, modelSet.size),
    activeModel,
    hasAssemblies,
    activeAssembly,
    isPredictedConfidence: qaTbl.rowCount > 0 || !!isAf,
    atoms: finalAtoms,
    headerSS,
    notes,
  };
}

export function parseMmcifMacro(text: string, fileName = 'structure.cif', opts: MacroParseOptions = {}): RawBiomolecule {
  const { header, tables } = parseTextTables(text);
  return extractRawFromTables(header, tables, fileName, 'cif', opts);
}

export function parseBcifMacro(bytes: Uint8Array, fileName = 'structure.bcif', opts: MacroParseOptions = {}): RawBiomolecule {
  const block = decodeBinaryCif(bytes);
  const tables = new Map<string, TableView>();
  for (const [name, cat] of block.categories) {
    tables.set(name, {
      rowCount: cat.rowCount,
      has: (c) => cat.columns.has(c),
      str: (c, r) => cat.columns.get(c)?.(r) ?? '',
      num: (c, r) => cat.numColumns.get(c)?.(r) ?? NaN,
    });
  }
  return extractRawFromTables(block.header, tables, fileName, 'bcif', opts);
}

/** Quick heuristic to check if an mmCIF text is a macromolecule (protein/DNA/RNA) vs small-molecule CCD/COD CIF. */
export function isMacromolecularCif(text: string): boolean {
  if (text.includes('_entity_poly.') || text.includes('_struct_conf.') || text.includes('_ma_qa_metric_local')) {
    return true;
  }
  // Check for standard polymer residue names inside _atom_site
  if (text.includes('_atom_site.')) {
    const sample = text.slice(0, Math.min(text.length, 32000));
    if (/\b(ALA|GLY|LEU|VAL|ILE|PRO|PHE|TRP|MET|SER|THR|CYS|TYR|ASN|GLN|ASP|GLU|LYS|ARG|HIS)\b/.test(sample)) {
      return true;
    }
    if (/\b(DA|DT|DG|DC|PSU)\b/.test(sample) && /_atom_site\.label_seq_id/.test(sample)) {
      return true;
    }
    if (/_atom_site\.group_PDB/i.test(sample) && /\bATOM\s+\d+/.test(sample)) {
      return true;
    }
  }
  return false;
}
