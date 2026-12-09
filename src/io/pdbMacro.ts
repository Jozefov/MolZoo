/**
 * Macromolecular PDB / ENT Parser (Proteins, Enzymes, DNA, RNA, Complexes & Multi-Model NMR).
 *
 * Parses:
 *   - HEADER, TITLE, EXPDTA, REMARK 2 RESOLUTION
 *   - HELIX, SHEET secondary structure records
 *   - MODEL / ENDMDL multi-model ensembles
 *   - ATOM / HETATM with official PDB col 13-16 element disambiguation & altloc filtering
 *   - CONECT explicit bonds (including double/triple bond multiplicity)
 */
import type { MacroHeaderSS, MacroRawAtom, RawBiomolecule } from '../model/buildBiomolecule';
import { elementInfo } from '../model/elements';
import type { RawBond } from './types';
import { MoleculeParseError } from './types';

function inferPdbElement(rawCol13_16: string): string {
  const two = rawCol13_16.slice(0, 2);
  if (two[0] === ' ' || /\d/.test(two[0])) {
    const ch = two[1] ?? rawCol13_16.trim()[0] ?? 'C';
    return /[A-Za-z]/.test(ch) ? ch.toUpperCase() : 'C';
  }
  if (two[0].toUpperCase() === 'H' && /\d/.test(rawCol13_16[2] ?? '')) return 'H';
  const letters = two.replace(/[^A-Za-z]/g, '');
  if (letters.length === 2) {
    const cand = letters[0].toUpperCase() + letters[1].toLowerCase();
    if (elementInfo(cand).z > 0) return cand;
  }
  return letters[0]?.toUpperCase() || 'C';
}

export function isMacromolecularPdb(text: string): boolean {
  const sample = text.slice(0, Math.min(text.length, 32000));
  if (/^(HELIX|SHEET|SEQRES|DBREF)\s/m.test(sample)) return true;
  // Count ATOM lines carrying protein CA or nucleic P/C4'
  let polyHints = 0;
  const lines = sample.split(/\r?\n/);
  for (const l of lines) {
    if (!l.startsWith('ATOM  ')) continue;
    const an = l.slice(12, 16).trim();
    if (an === 'CA' || an === 'P' || an === "C4'" || an === 'C4*') {
      polyHints++;
      if (polyHints >= 3) return true;
    }
  }
  return false;
}

export function parsePdbMacro(text: string, fileName = 'structure.pdb', targetModel = 1): RawBiomolecule {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const atoms: MacroRawAtom[] = [];
  const headerSS: MacroHeaderSS[] = [];
  const serialToIdx = new Map<number, number>();
  const directedCounts = new Map<string, number>();

  let pdbId: string | undefined;
  let title = '';
  let expMethod: string | undefined;
  let resolution: number | undefined;

  // Count models in file
  let modelCount = 0;
  let curModel = 1;
  let insideModel = false;
  for (const l of lines) {
    if (l.startsWith('MODEL ')) modelCount++;
  }
  const hasModels = modelCount > 0;
  const activeModel = hasModels ? Math.max(1, Math.min(modelCount, targetModel)) : 1;

  for (const l of lines) {
    const rec = l.slice(0, 6).trim();
    if (rec === 'HEADER') {
      const code = l.slice(62, 66).trim();
      if (/^[0-9][A-Za-z0-9]{3}$/.test(code)) pdbId = code.toUpperCase();
    } else if (rec === 'TITLE') {
      const t = l.slice(10).trim();
      if (t) title = title ? `${title} ${t}` : t;
    } else if (rec === 'EXPDTA') {
      const m = l.slice(10).trim();
      if (m && !expMethod) expMethod = m;
    } else if (rec === 'REMARK' && l.slice(7, 10).trim() === '2') {
      const rm = /RESOLUTION\.\s+(\d+\.\d+)\s+ANGSTROMS/i.exec(l);
      if (rm) resolution = parseFloat(rm[1]);
    } else if (rec === 'HELIX') {
      const ch = l[19]?.trim() || 'A';
      const s0 = parseInt(l.slice(21, 25).trim(), 10);
      const s1 = parseInt(l.slice(33, 37).trim(), 10);
      if (Number.isFinite(s0) && Number.isFinite(s1)) {
        headerSS.push({ chainId: ch, startSeq: Math.min(s0, s1), endSeq: Math.max(s0, s1), kind: 'helix' });
      }
    } else if (rec === 'SHEET') {
      const ch = l[21]?.trim() || 'A';
      const s0 = parseInt(l.slice(22, 26).trim(), 10);
      const s1 = parseInt(l.slice(33, 37).trim(), 10);
      if (Number.isFinite(s0) && Number.isFinite(s1)) {
        headerSS.push({ chainId: ch, startSeq: Math.min(s0, s1), endSeq: Math.max(s0, s1), kind: 'sheet' });
      }
    } else if (rec === 'MODEL') {
      curModel = parseInt(l.slice(10, 14).trim(), 10) || curModel + 1;
      insideModel = true;
    } else if (rec === 'ENDMDL') {
      insideModel = false;
    } else if (rec === 'ATOM' || rec === 'HETATM') {
      if (hasModels && (!insideModel || curModel !== activeModel)) continue;
      const alt = l[16] ?? ' ';
      if (alt !== ' ' && alt !== 'A' && alt !== '1') continue;
      const x = parseFloat(l.slice(30, 38));
      const y = parseFloat(l.slice(38, 46));
      const z = parseFloat(l.slice(46, 54));
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const serial = parseInt(l.slice(6, 11).trim(), 10);
      const rawName = l.slice(12, 16);
      const name = rawName.trim();
      const compId = l.slice(17, 20).trim() || 'UNK';
      const chainId = l[21]?.trim() || 'A';
      const seqId = parseInt(l.slice(22, 26).trim(), 10) || 1;
      const insCode = l[26]?.trim() || '';
      const occupancy = parseFloat(l.slice(54, 60));
      const bFactor = parseFloat(l.slice(60, 66));
      const elCol = l.slice(76, 78).trim();
      const element = elCol || inferPdbElement(rawName);
      if (Number.isFinite(serial)) serialToIdx.set(serial, atoms.length);
      atoms.push({
        element,
        name,
        x,
        y,
        z,
        chainId,
        seqId,
        insCode,
        compId,
        isHet: rec === 'HETATM',
        bFactor: Number.isFinite(bFactor) ? bFactor : 0,
        occupancy: Number.isFinite(occupancy) ? occupancy : 1,
      });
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

  if (atoms.length === 0) throw new MoleculeParseError('No ATOM or HETATM records found in PDB file.');

  const explicitBonds: RawBond[] = [];
  const seenUndir = new Set<string>();
  for (const [dk, cnt] of directedCounts.entries()) {
    const [aStr, bStr] = dk.split('->');
    const a = Number(aStr), b = Number(bStr);
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const uk = `${lo}-${hi}`;
    if (seenUndir.has(uk)) continue;
    seenUndir.add(uk);
    const rev = directedCounts.get(`${b}->${a}`) ?? 0;
    const rawOrd = Math.max(cnt, rev);
    explicitBonds.push({ a: lo, b: hi, order: rawOrd >= 3 ? 3 : rawOrd === 2 ? 2 : 1 });
  }

  const baseId = fileName.replace(/\.(pdb|ent)(\.gz)?$/i, '') || 'structure';
  return {
    id: pdbId ?? baseId,
    title,
    format: 'pdb',
    pdbId,
    resolution,
    expMethod,
    modelCount: Math.max(1, modelCount),
    activeModel,
    atoms,
    explicitBonds,
    headerSS,
    notes: [],
  };
}
