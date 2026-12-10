/**
 * World-Space Biomolecular Structural Motif Extractor (`macroMotifs.ts`).
 *
 * Extracts native 1:1 Angstrom structural architecture from Proteins (alpha-helices with per-turn
 * frames, individual beta-strands, grouped multi-strand beta-sheets, connecting loops) and
 * DNA / RNA (sugar-phosphate rails, Watson-Crick / Hoogsteen base-pair rungs, stacked helical stems)
 * so every artistic & sculptural style can redraw or ornament macromolecules at its ideal
 * structural granularity while keeping `mol.coords` strictly read-only.
 */
import type { Molecule } from '../model/molecule';
import type { StructureEntity } from '../model/biomolecule';

export type V3 = [number, number, number];

export const vAdd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const vSub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vMul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const vDot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const vCross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const vLen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const vNorm = (a: V3): V3 => {
  const l = vLen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const vLerp = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function basisFromDir(dir: V3, hint?: V3): [V3, V3, V3] {
  const w = vNorm(dir);
  const ref: V3 =
    hint && Math.abs(vDot(w, vNorm(hint))) < 0.92
      ? vNorm(hint)
      : Math.abs(w[0]) < 0.85
        ? [1, 0, 0]
        : [0, 1, 0];
  const u = vNorm(vCross(ref, w));
  const v = vNorm(vCross(w, u));
  return [u, v, w];
}

export interface SpineSample {
  pos: V3;
  tan: V3;
  normal: V3;
  binormal: V3;
  t: number;
  resIdx: number;
}

export interface HelixTurn {
  axisPos: V3;
  caPos: V3;
  axisDir: V3;
  radial: V3;
  binormal: V3;
  radius: number;
  t: number;
  turnIndex: number;
}

export interface HelixMotif {
  index: number;
  entityIdx: number;
  chainId: string;
  residues: number[];
  startPos: V3;
  endPos: V3;
  center: V3;
  axisDir: V3;
  length: number;
  turns: HelixTurn[];
  spine: SpineSample[];
}

export interface StrandMotif {
  index: number;
  entityIdx: number;
  chainId: string;
  sheetId: number;
  residues: number[];
  startPos: V3;
  endPos: V3;
  center: V3;
  dir: V3;
  normal: V3;
  binormal: V3;
  length: number;
  spine: SpineSample[];
}

export interface SheetPlane {
  sheetId: number;
  entityIdx: number;
  strands: StrandMotif[];
  center: V3;
  /** Direction along strands (average strand tangent). */
  uAxis: V3;
  /** Direction across strands (sheet width axis). */
  vAxis: V3;
  /** Sheet face normal perpendicular to the pleated sheet surface. */
  normal: V3;
  length: number;
  width: number;
}

export interface LoopMotif {
  index: number;
  entityIdx: number;
  chainId: string;
  residues: number[];
  spine: SpineSample[];
  length: number;
}

export interface NucleicRail {
  index: number;
  entityIdx: number;
  chainId: string;
  isRna: boolean;
  spine: SpineSample[];
  length: number;
}

export interface BasePairRung {
  index: number;
  entityIdx: number;
  isRna: boolean;
  isPaired: boolean;
  isPurine: boolean;
  oneLetter: string;
  /** Sugar-phosphate anchor on strand A. */
  pA: V3;
  /** Sugar-phosphate anchor on partner strand B (or tip of base if unpaired). */
  pB: V3;
  /** Midpoint of base pair or centroid of single base. */
  mid: V3;
  /** Unit vector from pA toward pB. */
  dir: V3;
  /** Unit normal perpendicular to the base ring plane (along helix axis). */
  normal: V3;
  /** In-plane perpendicular vector. */
  binormal: V3;
  length: number;
}

export interface MacroMotifs {
  helices: HelixMotif[];
  strands: StrandMotif[];
  sheets: SheetPlane[];
  loops: LoopMotif[];
  rails: NucleicRail[];
  basePairs: BasePairRung[];
  center: V3;
  radius: number;
  totalResidues: number;
  hasProtein: boolean;
  hasNucleic: boolean;
  /** 1.0 for compact domains (<160 res), scaling smoothly down to 0.35 for huge mega-complexes. */
  lod: number;
}

function catmullRom(p0: V3, p1: V3, p2: V3, p3: V3, f: number): V3 {
  const f2 = f * f;
  const f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

function buildFramedSpine(pts: V3[], resIndices: number[], hints?: V3[], subPerSeg = 2): SpineSample[] {
  const n = pts.length;
  if (n === 0) return [];
  if (n === 1) {
    return [{ pos: pts[0], tan: [1, 0, 0], normal: [0, 1, 0], binormal: [0, 0, 1], t: 0.5, resIdx: resIndices[0] }];
  }

  const sampled: { pos: V3; resIdx: number; hint?: V3 }[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const steps = subPerSeg;
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      const pos = steps === 1 ? p1 : catmullRom(p0, p1, p2, p3, f);
      const hint = hints ? vNorm(vLerp(hints[i], hints[i + 1], f)) : undefined;
      sampled.push({ pos, resIdx: resIndices[f < 0.5 ? i : i + 1], hint });
    }
  }
  sampled.push({ pos: pts[n - 1], resIdx: resIndices[n - 1], hint: hints?.[n - 1] });

  const M = sampled.length;
  const out: SpineSample[] = [];
  let prevN: V3 | null = null;
  for (let i = 0; i < M; i++) {
    const prev = sampled[Math.max(0, i - 1)].pos;
    const next = sampled[Math.min(M - 1, i + 1)].pos;
    const tan = vNorm(vSub(next, prev));
    let nrm: V3;
    if (sampled[i].hint) {
      const h = sampled[i].hint!;
      const proj = vSub(h, vMul(tan, vDot(h, tan)));
      nrm = vLen(proj) > 1e-4 ? vNorm(proj) : basisFromDir(tan)[0];
      if (prevN && vDot(nrm, prevN) < 0) nrm = vMul(nrm, -1);
    } else if (prevN) {
      const proj = vSub(prevN, vMul(tan, vDot(prevN, tan)));
      nrm = vLen(proj) > 1e-4 ? vNorm(proj) : basisFromDir(tan)[0];
    } else {
      nrm = basisFromDir(tan)[0];
    }
    const bin = vNorm(vCross(tan, nrm));
    prevN = nrm;
    out.push({ pos: sampled[i].pos, tan, normal: nrm, binormal: bin, t: M > 1 ? i / (M - 1) : 0.5, resIdx: sampled[i].resIdx });
  }
  return out;
}

/** Extract all native protein & nucleic structural motifs for the given polymer entities. */
export function extractMacroMotifs(mol: Molecule, entities: readonly StructureEntity[]): MacroMotifs {
  const bio = mol.bio!;
  const posOf = (ai: number): V3 => [mol.coords[3 * ai], mol.coords[3 * ai + 1], mol.coords[3 * ai + 2]];

  const helices: HelixMotif[] = [];
  const strands: StrandMotif[] = [];
  const loops: LoopMotif[] = [];
  const rails: NucleicRail[] = [];
  const basePairs: BasePairRung[] = [];

  const allPoints: V3[] = [];
  let totalResidues = 0;
  let hasProtein = false;
  let hasNucleic = false;

  for (const ent of entities) {
    totalResidues += ent.residueIndices.length;
    if (ent.kind === 'protein') hasProtein = true;
    if (ent.kind === 'dna' || ent.kind === 'rna') hasNucleic = true;
  }

  const lod = Math.max(0.32, Math.min(1.0, Math.sqrt(150 / Math.max(150, totalResidues))));
  const subPerSeg = totalResidues > 600 ? 1 : 2;

  // ---- 1) PROTEINS: Helices (with per-turn frames), Beta-Strands, and Loops ----
  for (const ent of entities) {
    if (ent.kind !== 'protein') continue;
    const caRes = ent.residueIndices.filter((ri) => bio.residues[ri].caIdx >= 0);
    if (caRes.length < 2) continue;

    // Split into contiguous chain segments on CA-CA > 4.6 A breaks
    const segments: number[][] = [];
    let curSeg: number[] = [caRes[0]];
    for (let i = 1; i < caRes.length; i++) {
      const pPrev = posOf(bio.residues[caRes[i - 1]].caIdx);
      const pCur = posOf(bio.residues[caRes[i]].caIdx);
      if (vLen(vSub(pCur, pPrev)) > 4.6) {
        segments.push(curSeg);
        curSeg = [caRes[i]];
      } else {
        curSeg.push(caRes[i]);
      }
    }
    segments.push(curSeg);

    for (const seg of segments) {
      for (const ri of seg) allPoints.push(posOf(bio.residues[ri].caIdx));

      // Group consecutive residues into helix / sheet / loop runs
      interface Run { kind: 'helix' | 'sheet' | 'loop'; res: number[]; startIdx: number; endIdx: number }
      const runs: Run[] = [];
      let i = 0;
      while (i < seg.length) {
        const rawSS = bio.residues[seg[i]].ss;
        const k: 'helix' | 'sheet' | 'loop' = rawSS === 'helix' ? 'helix' : rawSS === 'sheet' ? 'sheet' : 'loop';
        let j = i + 1;
        while (j < seg.length) {
          const nk = bio.residues[seg[j]].ss;
          const mapped: 'helix' | 'sheet' | 'loop' = nk === 'helix' ? 'helix' : nk === 'sheet' ? 'sheet' : 'loop';
          if (mapped !== k) break;
          j++;
        }
        // Promote short 1-3 residue helix or 1-2 residue sheet noise cleanly to loop
        const finalK: 'helix' | 'sheet' | 'loop' =
          (k === 'helix' && j - i < 4) || (k === 'sheet' && j - i < 3) ? 'loop' : k;
        if (finalK === 'loop' && runs.length > 0 && runs[runs.length - 1].kind === 'loop') {
          runs[runs.length - 1].res.push(...seg.slice(i, j));
          runs[runs.length - 1].endIdx = j - 1;
        } else {
          runs.push({ kind: finalK, res: seg.slice(i, j), startIdx: i, endIdx: j - 1 });
        }
        i = j;
      }

      for (const run of runs) {
        if (run.kind === 'helix') {
          const pts = run.res.map((ri) => posOf(bio.residues[ri].caIdx));
          const n = pts.length;
          // Smooth local helix axis points via 4-residue sliding window (exact alpha-helix 3.6-res period!)
          const axisPts: V3[] = [];
          for (let k = 0; k < n; k++) {
            let sx = 0, sy = 0, sz = 0, cnt = 0;
            for (let d = -2; d <= 2; d++) {
              const idx = Math.max(0, Math.min(n - 1, k + d));
              const w = d === 0 ? 1.2 : Math.abs(d) === 1 ? 1.0 : 0.6;
              sx += pts[idx][0] * w; sy += pts[idx][1] * w; sz += pts[idx][2] * w; cnt += w;
            }
            axisPts.push([sx / cnt, sy / cnt, sz / cnt]);
          }
          const startPos = axisPts[0];
          const endPos = axisPts[n - 1];
          const axisDir = vNorm(vSub(endPos, startPos));
          let ctr: V3 = [0, 0, 0];
          for (const p of axisPts) ctr = vAdd(ctr, p);
          ctr = vMul(ctr, 1 / n);

          let arcLen = 0;
          for (let k = 1; k < n; k++) arcLen += vLen(vSub(axisPts[k], axisPts[k - 1]));

          // Extract exact per-turn frames (~every 3.5 residues along the helix!)
          const turns: HelixTurn[] = [];
          const turnStep = 3.45;
          const numTurns = Math.max(1, Math.round(n / turnStep));
          for (let ti = 0; ti < numTurns; ti++) {
            const frac = numTurns === 1 ? 0.5 : (ti + 0.5) / numTurns;
            const fIdx = frac * (n - 1);
            const lo = Math.floor(fIdx);
            const hi = Math.min(n - 1, lo + 1);
            const alpha = fIdx - lo;
            const aPos = vLerp(axisPts[lo], axisPts[hi], alpha);
            const cPos = vLerp(pts[lo], pts[hi], alpha);
            const loTan = Math.max(0, lo - 1);
            const hiTan = Math.min(n - 1, hi + 1);
            const aDir = vLen(vSub(axisPts[hiTan], axisPts[loTan])) > 0.1 ? vNorm(vSub(axisPts[hiTan], axisPts[loTan])) : axisDir;
            const rawRad = vSub(cPos, aPos);
            const projRad = vSub(rawRad, vMul(aDir, vDot(rawRad, aDir)));
            const radial = vLen(projRad) > 0.2 ? vNorm(projRad) : basisFromDir(aDir)[0];
            const bin = vNorm(vCross(aDir, radial));
            turns.push({
              axisPos: aPos,
              caPos: cPos,
              axisDir: aDir,
              radial,
              binormal: bin,
              radius: Math.max(1.85, Math.min(2.65, vLen(projRad) || 2.25)),
              t: frac,
              turnIndex: ti,
            });
          }

          // Hints pointing radially outward from helix axis so ribbons/vines wrap around the outside!
          const hints = pts.map((p, k) => {
            const r = vSub(p, axisPts[k]);
            return vLen(r) > 0.15 ? vNorm(r) : basisFromDir(axisDir)[0];
          });
          const spine = buildFramedSpine(pts, run.res, hints, subPerSeg);
          helices.push({
            index: helices.length,
            entityIdx: ent.index,
            chainId: ent.chainId,
            residues: run.res,
            startPos,
            endPos,
            center: ctr,
            axisDir,
            length: Math.max(2.5, arcLen),
            turns,
            spine,
          });
        } else if (run.kind === 'sheet') {
          const rawPts = run.res.map((ri) => posOf(bio.residues[ri].caIdx));
          const n = rawPts.length;
          // Smooth beta-strand pleat zigzag cleanly (Richardson 0.25/0.5/0.25 filter)
          const pts: V3[] = rawPts.map((p, k) => {
            if (k === 0 || k === n - 1) return p;
            return vAdd(vMul(p, 0.5), vAdd(vMul(rawPts[k - 1], 0.25), vMul(rawPts[k + 1], 0.25)));
          });

          // Peptide C=O orientation hints give the true flat beta-sheet face normal!
          const hints: V3[] = [];
          let prevO: V3 | null = null;
          for (let k = 0; k < n; k++) {
            const r = bio.residues[run.res[k]];
            let dir: V3;
            if (r.cIdx >= 0 && r.oIdx >= 0) {
              dir = vNorm(vSub(posOf(r.oIdx), posOf(r.cIdx)));
            } else {
              dir = prevO ?? [0, 1, 0];
            }
            if (prevO && vDot(dir, prevO) < 0) dir = vMul(dir, -1);
            prevO = dir;
            hints.push(dir);
          }

          const spine = buildFramedSpine(pts, run.res, hints, subPerSeg);
          let ctr: V3 = [0, 0, 0];
          let avgN: V3 = [0, 0, 0];
          let avgB: V3 = [0, 0, 0];
          for (const sp of spine) {
            ctr = vAdd(ctr, sp.pos);
            avgN = vAdd(avgN, sp.normal);
            avgB = vAdd(avgB, sp.binormal);
          }
          ctr = vMul(ctr, 1 / Math.max(1, spine.length));
          const dir = vNorm(vSub(pts[n - 1], pts[0]));
          const normal = vNorm(vLen(avgB) > 1e-3 ? avgB : basisFromDir(dir)[0]);
          const binormal = vNorm(vCross(dir, normal));
          let arcLen = 0;
          for (let k = 1; k < n; k++) arcLen += vLen(vSub(pts[k], pts[k - 1]));

          strands.push({
            index: strands.length,
            entityIdx: ent.index,
            chainId: ent.chainId,
            sheetId: -1,
            residues: run.res,
            startPos: pts[0],
            endPos: pts[n - 1],
            center: ctr,
            dir,
            normal,
            binormal,
            length: Math.max(3.0, arcLen),
            spine,
          });
        } else {
          // Extend loop by 1 residue into neighboring helix/sheet so loops connect seamlessly!
          const extStart = Math.max(0, run.startIdx - 1);
          const extEnd = Math.min(seg.length - 1, run.endIdx + 1);
          const resList = seg.slice(extStart, extEnd + 1);
          const pts = resList.map((ri) => posOf(bio.residues[ri].caIdx));
          let arcLen = 0;
          for (let k = 1; k < pts.length; k++) arcLen += vLen(vSub(pts[k], pts[k - 1]));
          const spine = buildFramedSpine(pts, resList, undefined, subPerSeg);
          loops.push({
            index: loops.length,
            entityIdx: ent.index,
            chainId: ent.chainId,
            residues: resList,
            spine,
            length: arcLen,
          });
        }
      }
    }
  }

  // ---- 2) GROUP NEIGHBORING BETA-STRANDS INTO COHESIVE WHOLE BETA-SHEETS ----
  // Two strands belong to the same beta-sheet if their backbones come within 6.2 A and run roughly parallel/antiparallel!
  const parent = strands.map((_, idx) => idx);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a: number, b: number) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };
  for (let i = 0; i < strands.length; i++) {
    for (let j = i + 1; j < strands.length; j++) {
      if (strands[i].entityIdx !== strands[j].entityIdx) continue;
      if (Math.abs(vDot(strands[i].dir, strands[j].dir)) < 0.45) continue;
      let closePairs = 0;
      for (const a of strands[i].spine) {
        for (const b of strands[j].spine) {
          const d = vLen(vSub(a.pos, b.pos));
          if (d > 3.2 && d < 6.4) { closePairs++; break; }
        }
        if (closePairs >= 2) break;
      }
      if (closePairs >= 2) unite(i, j);
    }
  }

  const sheetMap = new Map<number, StrandMotif[]>();
  for (let i = 0; i < strands.length; i++) {
    const r = find(i);
    let arr = sheetMap.get(r);
    if (!arr) { arr = []; sheetMap.set(r, arr); }
    arr.push(strands[i]);
  }
  const sheets: SheetPlane[] = [];
  for (const [, group] of sheetMap) {
    const sid = sheets.length;
    const refDir = group[0].dir;
    let ctr: V3 = [0, 0, 0];
    let uSum: V3 = [0, 0, 0];
    for (const s of group) {
      s.sheetId = sid;
      ctr = vAdd(ctr, s.center);
      const aligned = vDot(s.dir, refDir) >= 0 ? s.dir : vMul(s.dir, -1);
      uSum = vAdd(uSum, aligned);
    }
    ctr = vMul(ctr, 1 / group.length);
    const uAxis = vNorm(uSum);

    // Determine across-sheet vAxis from strand center offsets perpendicular to uAxis
    let vSum: V3 = [0, 0, 0];
    if (group.length >= 2) {
      const refOffset = vSub(group[group.length - 1].center, group[0].center);
      const proj = vSub(refOffset, vMul(uAxis, vDot(refOffset, uAxis)));
      vSum = vLen(proj) > 0.5 ? vNorm(proj) : group[0].binormal;
    } else {
      vSum = group[0].binormal;
    }
    const vAxis = vNorm(vSub(vSum, vMul(uAxis, vDot(vSum, uAxis))));
    const normal = vNorm(vCross(uAxis, vAxis));

    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const s of group) {
      for (const sp of s.spine) {
        const rel = vSub(sp.pos, ctr);
        const du = vDot(rel, uAxis);
        const dv = vDot(rel, vAxis);
        if (du < minU) minU = du;
        if (du > maxU) maxU = du;
        if (dv < minV) minV = dv;
        if (dv > maxV) maxV = dv;
      }
    }
    sheets.push({
      sheetId: sid,
      entityIdx: group[0].entityIdx,
      strands: group,
      center: ctr,
      uAxis,
      vAxis,
      normal,
      length: Math.max(3.5, maxU - minU),
      width: Math.max(2.6, maxV - minV + 2.4),
    });
  }

  // ---- 3) DNA & RNA: Sugar-Phosphate Rails & Base-Pair Rungs ----
  interface RawBase {
    entityIdx: number;
    isRna: boolean;
    isPurine: boolean;
    oneLetter: string;
    sugarPos: V3;
    basePos: V3;
    baseNormal: V3;
    resIdx: number;
  }
  const rawBases: RawBase[] = [];

  for (const ent of entities) {
    if (ent.kind !== 'dna' && ent.kind !== 'rna') continue;
    const isRna = ent.kind === 'rna';
    const naRes = ent.residueIndices.filter((ri) => bio.residues[ri].c4pIdx >= 0 || bio.residues[ri].pIdx >= 0);
    if (naRes.length === 0) continue;

    // Split on phosphate-backbone breaks > 9.5 A
    const segs: number[][] = [];
    let cur: number[] = [naRes[0]];
    const railPos = (ri: number) => {
      const r = bio.residues[ri];
      return posOf(r.c4pIdx >= 0 ? r.c4pIdx : r.pIdx);
    };
    for (let i = 1; i < naRes.length; i++) {
      if (vLen(vSub(railPos(naRes[i]), railPos(naRes[i - 1]))) > 9.5) {
        segs.push(cur);
        cur = [naRes[i]];
      } else {
        cur.push(naRes[i]);
      }
    }
    segs.push(cur);

    for (const seg of segs) {
      const pts = seg.map(railPos);
      for (const p of pts) allPoints.push(p);
      let arcLen = 0;
      for (let k = 1; k < pts.length; k++) arcLen += vLen(vSub(pts[k], pts[k - 1]));
      const spine = buildFramedSpine(pts, seg, undefined, 2);
      rails.push({
        index: rails.length,
        entityIdx: ent.index,
        chainId: ent.chainId,
        isRna,
        spine,
        length: arcLen,
      });

      for (const ri of seg) {
        const r = bio.residues[ri];
        const sp = railPos(ri);
        let bx = 0, by = 0, bz = 0, bc = 0;
        for (const rai of r.atomIndices) {
          const an = mol.atoms[rai].name;
          if (!mol.atoms[rai].isHeavy || an === 'P' || an.startsWith('OP') || an.endsWith("'") || an.endsWith('*')) continue;
          bx += mol.coords[3 * rai]; by += mol.coords[3 * rai + 1]; bz += mol.coords[3 * rai + 2]; bc++;
        }
        const bp: V3 = bc > 0 ? [bx / bc, by / bc, bz / bc] : r.baseAnchorIdx >= 0 ? posOf(r.baseAnchorIdx) : sp;
        rawBases.push({
          entityIdx: ent.index,
          isRna,
          isPurine: r.isPurine,
          oneLetter: r.oneLetter,
          sugarPos: sp,
          basePos: bp,
          baseNormal: [r.baseNormal[0], r.baseNormal[1], r.baseNormal[2]],
          resIdx: ri,
        });
      }
    }
  }

  // Pair complementary bases across strands or RNA stems!
  const paired = new Uint8Array(rawBases.length);
  for (let i = 0; i < rawBases.length; i++) {
    if (paired[i]) continue;
    let bestJ = -1;
    let bestD = 7.4;
    for (let j = i + 1; j < rawBases.length; j++) {
      if (paired[j]) continue;
      if (rawBases[i].entityIdx === rawBases[j].entityIdx && Math.abs(i - j) < 3) continue;
      const d = vLen(vSub(rawBases[i].basePos, rawBases[j].basePos));
      if (d < bestD) { bestD = d; bestJ = j; }
    }
    const a = rawBases[i];
    if (bestJ >= 0) {
      paired[i] = 1;
      paired[bestJ] = 1;
      const b = rawBases[bestJ];
      const pA = a.sugarPos;
      const pB = b.sugarPos;
      const mid = vLerp(a.basePos, b.basePos, 0.5);
      const dir = vNorm(vSub(pB, pA));
      const rawN = vAdd(a.baseNormal, vDot(a.baseNormal, b.baseNormal) >= 0 ? b.baseNormal : vMul(b.baseNormal, -1));
      const projN = vSub(rawN, vMul(dir, vDot(rawN, dir)));
      const normal = vLen(projN) > 0.15 ? vNorm(projN) : basisFromDir(dir)[0];
      const binormal = vNorm(vCross(dir, normal));
      basePairs.push({
        index: basePairs.length,
        entityIdx: a.entityIdx,
        isRna: a.isRna,
        isPaired: true,
        isPurine: a.isPurine,
        oneLetter: a.oneLetter,
        pA,
        pB,
        mid,
        dir,
        normal,
        binormal,
        length: Math.max(4.0, vLen(vSub(pB, pA))),
      });
    } else {
      const pA = a.sugarPos;
      const pB = a.basePos;
      const dir = vLen(vSub(pB, pA)) > 0.2 ? vNorm(vSub(pB, pA)) : ([1, 0, 0] as V3);
      const projN = vSub(a.baseNormal, vMul(dir, vDot(a.baseNormal, dir)));
      const normal = vLen(projN) > 0.15 ? vNorm(projN) : basisFromDir(dir)[0];
      const binormal = vNorm(vCross(dir, normal));
      basePairs.push({
        index: basePairs.length,
        entityIdx: a.entityIdx,
        isRna: a.isRna,
        isPaired: false,
        isPurine: a.isPurine,
        oneLetter: a.oneLetter,
        pA,
        pB,
        mid: vLerp(pA, pB, 0.62),
        dir,
        normal,
        binormal,
        length: Math.max(2.6, vLen(vSub(pB, pA))),
      });
    }
  }

  let cx = 0, cy = 0, cz = 0;
  for (const p of allPoints) { cx += p[0]; cy += p[1]; cz += p[2]; }
  const cnt = Math.max(1, allPoints.length);
  const center: V3 = [cx / cnt, cy / cnt, cz / cnt];
  let radius = 8;
  for (const p of allPoints) radius = Math.max(radius, vLen(vSub(p, center)));

  return {
    helices,
    strands,
    sheets,
    loops,
    rails,
    basePairs,
    center,
    radius,
    totalResidues,
    hasProtein,
    hasNucleic,
    lod,
  };
}
