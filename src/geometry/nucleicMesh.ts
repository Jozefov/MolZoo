/**
 * Dedicated DNA & RNA 3D Backbone Ribbon + Purine/Pyrimidine Base-Ladder Geometry Engine.
 *
 * Renders nucleic acids natively without flattening them into protein coils:
 *   - Smooth sugar-phosphate backbone ribbon spline through P / C4' atoms (`s.ss = 1`)
 *   - Crisp bevelled nucleobase slabs (`s.ss = 2`) oriented directly along each base's true
 *     aromatic ring plane, distinguishing wider 2-ring purines (A, G) from 1-ring pyrimidines (C, T, U)
 *   - Automatic Watson-Crick / stem base-pair rung bridges when complementary opposite-strand
 *     bases face each other cleanly, while preserving expressive open slabs on RNA loops,
 *     tRNA anticodons, riboswitches, and G-quadruplexes!
 *   - Encodes nucleobase identity (`A=0, T/U=1, G=2, C=3`) in `aElem.z` for crisp base coloring!
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { StructureEntity } from '../model/biomolecule';
import type { MeshData } from './moleculeMesh';
import { mergeMeshData } from './proteinRibbon';

export interface NucleicMeshOptions {
  entityIndices?: readonly number[];
  subdivisions?: number;
  profileSegments?: number;
  scale?: number;
  /** Pillowy plump rounded cross-section for glossy/translucent styles (Gummy, Silicone, Glass, Chrome). */
  plump?: boolean;
  /** Draw connected base-pair rungs when opposite-strand bases face each other (default true). */
  pairRungs?: boolean;
}

type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

function baseCode(letter: string): number {
  if (letter === 'A') return 0;
  if (letter === 'T' || letter === 'U') return 1;
  if (letter === 'G') return 2;
  if (letter === 'C') return 3;
  return 0.5;
}

export function buildNucleicMesh(mol: Molecule, options: NucleicMeshOptions = {}): MeshData {
  const bio = mol.bio;
  if (!bio) return mergeMeshData([]);

  const entSet = options.entityIndices ? new Set(options.entityIndices) : null;
  const targets: StructureEntity[] = bio.entities.filter(
    (e) => (e.kind === 'dna' || e.kind === 'rna') && (!entSet || entSet.has(e.index)),
  );
  if (targets.length === 0) return mergeMeshData([]);

  const subN = options.subdivisions ?? 6;
  const profN = options.profileSegments ?? 10;
  const scale = options.scale ?? 1.0;
  const plump = !!options.plump;
  const BB_ATOMS = new Set([
    'P', 'OP1', 'OP2', 'OP3', 'O1P', 'O2P', 'O3P',
    "O5'", "C5'", "C4'", "O4'", "C3'", "O3'", "C2'", "O2'", "C1'",
    'O5*', 'C5*', 'C4*', 'O4*', 'C3*', 'O3*', 'C2*', 'O2*', 'C1*',
  ]);

  const POS: number[] = [];
  const NRM: number[] = [];
  const TAN: number[] = [];
  const CTR: number[] = [];
  const SURF: number[] = [];
  const INFO: number[] = [];
  const ELEM: number[] = [];
  const RUN: number[] = [];
  const PHYS: number[] = [];
  const IDX: number[] = [];

  const posOf = (ai: number): V => [mol.coords[3 * ai], mol.coords[3 * ai + 1], mol.coords[3 * ai + 2]];

  /** Add a bevelled 3D box slab along `(uDir, vDir, wDir)` centered at `ctr` with half-sizes `(hu, hv, hw)`. */
  const addBaseSlab = (
    ctr: V,
    uDir: V,
    vDir: V,
    wDir: V,
    hu: number,
    hv: number,
    hw: number,
    entIdx: number,
    resIdx: number,
    tVal: number,
    bCode: number,
    isRna: boolean,
  ) => {
    const pt = (su: number, sv: number, sw: number): V =>
      add(ctr, add(add(mul(uDir, su * hu), mul(vDir, sv * hv)), mul(wDir, sw * hw)));
    const pushQuad = (a: V, b: V, c: V, d: V, n: V) => {
      const base = POS.length / 3;
      const verts = [a, b, c, d];
      const uvs: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0; k < 4; k++) {
        POS.push(verts[k][0], verts[k][1], verts[k][2]);
        NRM.push(n[0], n[1], n[2]);
        TAN.push(uDir[0], uDir[1], uDir[2]);
        CTR.push(ctr[0], ctr[1], ctr[2]);
        SURF.push(tVal, uvs[k][0], uvs[k][1], 2); // ss = 2 for nucleobase slabs/rungs!
        INFO.push(entIdx, resIdx, 0, 0);
        ELEM.push(entIdx / Math.max(1, bio.entities.length), isRna ? 3 : 2, bCode / 3, 0);
        RUN.push(uvs[k][0], resIdx);
        PHYS.push(0.12, 0.85, (bCode - 1.5) / 1.5, 0);
      }
      IDX.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };

    const p000 = pt(-1, -1, -1), p100 = pt(1, -1, -1), p110 = pt(1, 1, -1), p010 = pt(-1, 1, -1);
    const p001 = pt(-1, -1,  1), p101 = pt(1, -1,  1), p111 = pt(1, 1,  1), p011 = pt(-1, 1,  1);
    pushQuad(p001, p101, p111, p011, wDir);
    pushQuad(p100, p000, p010, p110, mul(wDir, -1));
    pushQuad(p101, p100, p110, p111, uDir);
    pushQuad(p000, p001, p011, p010, mul(uDir, -1));
    pushQuad(p011, p111, p110, p010, vDir);
    pushQuad(p000, p100, p101, p001, mul(vDir, -1));
  };

  /** Add a smooth connector cylinder from backbone ribose to base slab. */
  const addStemCylinder = (
    p0: V, p1: V, r: number, entIdx: number, resIdx: number, tVal: number, bCode: number, isRna: boolean,
  ) => {
    const d = sub(p1, p0);
    const L = len(d);
    if (L < 0.1) return;
    const ax = norm(d);
    const ref: V = Math.abs(ax[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
    const b1 = norm(cross(ref, ax));
    const b2 = norm(cross(ax, b1));
    const segs = 8;
    const base = POS.length / 3;
    const mid = mul(add(p0, p1), 0.5);
    for (let ring = 0; ring < 2; ring++) {
      const c = ring === 0 ? p0 : p1;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const n = norm(add(mul(b1, Math.cos(a)), mul(b2, Math.sin(a))));
        const pos = add(c, mul(n, r));
        POS.push(pos[0], pos[1], pos[2]);
        NRM.push(n[0], n[1], n[2]);
        TAN.push(ax[0], ax[1], ax[2]);
        CTR.push(mid[0], mid[1], mid[2]);
        SURF.push(tVal, j / segs, ring, 2);
        INFO.push(entIdx, resIdx, 0, 0);
        ELEM.push(entIdx / Math.max(1, bio.entities.length), isRna ? 3 : 2, bCode / 3, 0);
        RUN.push(ring, resIdx);
        PHYS.push(0.14, 0.85, (bCode - 1.5) / 1.5, 0);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      IDX.push(base + j, base + stride + j, base + stride + j + 1, base + j, base + stride + j + 1, base + j + 1);
    }
  };

  let runGlobal = 0;
  for (const ent of targets) {
    const isRna = ent.kind === 'rna';
    const rList = ent.residueIndices.filter((ri) => {
      const r = bio.residues[ri];
      return r.pIdx >= 0 || r.c4pIdx >= 0;
    });
    if (rList.length === 0) continue;

    // 1) Sugar-phosphate backbone spline ribbon (split cleanly at P-P > 8.5 A gaps!)
    const anchorOf = (ri: number): V => {
      const r = bio.residues[ri];
      return posOf(r.c4pIdx >= 0 ? r.c4pIdx : r.pIdx);
    };

    const segments: number[][] = [];
    let cur: number[] = [rList[0]];
    for (let i = 1; i < rList.length; i++) {
      if (len(sub(anchorOf(rList[i]), anchorOf(rList[i - 1]))) > 8.5) {
        if (cur.length >= 2) segments.push(cur);
        cur = [rList[i]];
      } else {
        cur.push(rList[i]);
      }
    }
    if (cur.length >= 2) segments.push(cur);

    for (const seg of segments) {
      const m = seg.length;
      const pts = seg.map(anchorOf);
      const samples: { pos: V; tan: V; norm: V; bin: V; t: number; resIdx: number }[] = [];
      let prevN: V = [0, 1, 0];

      for (let i = 0; i < m - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(m - 1, i + 2)];
        const stepsHere = i === m - 2 ? subN : subN - 1;
        const rA = bio.residues[seg[i]];
        const rB = bio.residues[seg[i + 1]];

        // Point ribbon normal toward the base direction so the ribbon faces the groove gracefully!
        const baseDirOf = (r: typeof rA, bbP: V): V => {
          if (r.baseAnchorIdx >= 0) return norm(sub(posOf(r.baseAnchorIdx), bbP));
          return prevN;
        };
        const dA = baseDirOf(rA, p1);
        const dB = baseDirOf(rB, p2);

        for (let sIdx = 0; sIdx <= stepsHere; sIdx++) {
          const f = sIdx / subN;
          const pos = catmullRom(p0, p1, p2, p3, f);
          const pNext = catmullRom(p0, p1, p2, p3, Math.min(1, f + 0.02));
          const pPrev = catmullRom(p0, p1, p2, p3, Math.max(0, f - 0.02));
          const tan = norm(sub(pNext, pPrev));
          let rn = norm(add(mul(dA, 1 - f), mul(dB, f)));
          rn = sub(rn, mul(tan, dot(rn, tan)));
          if (len(rn) < 0.05) {
            const ref: V = Math.abs(tan[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
            rn = cross(ref, tan);
          }
          rn = norm(rn);
          if (samples.length > 0 && dot(rn, prevN) < 0) rn = mul(rn, -1);
          prevN = rn;
          const bin = norm(cross(tan, rn));
          samples.push({
            pos,
            tan,
            norm: rn,
            bin,
            t: (i + f) / Math.max(1, m - 1),
            resIdx: f < 0.5 ? rA.index : rB.index,
          });
        }
      }

      const ringStart = POS.length / 3;
      const runId = runGlobal++;
      const rw = (plump ? 1.04 : 0.88) * scale;
      const rh = (plump ? 0.62 : 0.34) * scale;
      const expP = plump ? 0.82 : 0.55;
      for (const smp of samples) {
        for (let pj = 0; pj <= profN; pj++) {
          const u = pj / profN;
          const ang = u * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const sx = Math.sign(ca) * Math.pow(Math.abs(ca), expP) * rw;
          const sy = Math.sign(sa) * Math.pow(Math.abs(sa), expP) * rh;
          const pos = add(smp.pos, add(mul(smp.bin, sx), mul(smp.norm, sy)));
          const n = norm(add(mul(smp.bin, ca / rw), mul(smp.norm, sa / rh)));
          POS.push(pos[0], pos[1], pos[2]);
          NRM.push(n[0], n[1], n[2]);
          TAN.push(smp.tan[0], smp.tan[1], smp.tan[2]);
          CTR.push(smp.pos[0], smp.pos[1], smp.pos[2]);
          SURF.push(smp.t, u, 0.5 + 0.5 * ca, 1); // ss = 1 for nucleic backbone ribbon!
          INFO.push(ent.index, smp.resIdx, sa, 0);
          ELEM.push(ent.index / Math.max(1, bio.entities.length), isRna ? 3 : 2, 0.5, 0);
          RUN.push(smp.t, runId);
          PHYS.push(0.14, 0.16, 0.14, 0.35);
        }
      }
      const stride = profN + 1;
      for (let si = 0; si < samples.length - 1; si++) {
        const r0 = ringStart + si * stride;
        const r1 = r0 + stride;
        for (let pj = 0; pj < profN; pj++) {
          IDX.push(r0 + pj, r1 + pj, r1 + pj + 1, r0 + pj, r1 + pj + 1, r0 + pj + 1);
        }
      }
    }

    // 2) Purine / Pyrimidine Base Slabs & Sugar-Base Connectors (`s.ss = 2`)
    const mTotal = Math.max(1, rList.length - 1);
    for (let i = 0; i < rList.length; i++) {
      const r = bio.residues[rList[i]];
      if (r.baseAnchorIdx < 0) continue;
      const bbP = anchorOf(r.index);
      const baseP = posOf(r.baseAnchorIdx);
      const c1P = r.c1pIdx >= 0 ? posOf(r.c1pIdx) : mul(add(bbP, baseP), 0.5);

      // Compute true base ring centroid & distal Watson-Crick tip from actual heavy base ring atoms!
      let bcx = 0, bcy = 0, bcz = 0, bcnt = 0;
      const basePts: V[] = [];
      for (const ai of r.atomIndices) {
        const at = mol.atoms[ai];
        if (!at.isHeavy || BB_ATOMS.has(at.name)) continue;
        const p = posOf(ai);
        bcx += p[0]; bcy += p[1]; bcz += p[2]; bcnt++;
        basePts.push(p);
      }
      const baseCtr: V = bcnt > 0 ? [bcx / bcnt, bcy / bcnt, bcz / bcnt] : baseP;
      // Find the farthest base atom from C1' so the slab projects directly along the true Watson-Crick axis!
      let tipP: V = baseCtr;
      let maxDist = len(sub(baseCtr, c1P));
      for (const bp of basePts) {
        const d = len(sub(bp, c1P));
        if (d > maxDist) { maxDist = d; tipP = bp; }
      }
      const axisVec = sub(mul(add(baseCtr, tipP), 0.5), c1P);
      if (len(axisVec) < 0.3) continue;

      const uDir = norm(axisVec);
      // Estimate true aromatic ring plane normal from base atoms (fallback to `r.baseNormal`)
      let wDir: V = [r.baseNormal[0], r.baseNormal[1], r.baseNormal[2]];
      if (basePts.length >= 3) {
        let nx = 0, ny = 0, nz = 0;
        for (let k = 0; k < basePts.length; k++) {
          const v1 = sub(basePts[k], baseCtr);
          const v2 = sub(basePts[(k + 1) % basePts.length], baseCtr);
          const cr = cross(v1, v2);
          if (nx * cr[0] + ny * cr[1] + nz * cr[2] < 0) { nx -= cr[0]; ny -= cr[1]; nz -= cr[2]; }
          else { nx += cr[0]; ny += cr[1]; nz += cr[2]; }
        }
        if (Math.hypot(nx, ny, nz) > 0.1) wDir = norm([nx, ny, nz]);
      }
      // Ensure wDir is orthogonal to uDir
      wDir = sub(wDir, mul(uDir, dot(wDir, uDir)));
      if (len(wDir) < 0.1) {
        const ref: V = Math.abs(uDir[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
        wDir = cross(ref, uDir);
      }
      wDir = norm(wDir);
      const vDir = norm(cross(wDir, uDir));

      // Project true base span along uDir and vDir for publication-grade purine/pyrimidine ladders!
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (const bp of basePts) {
        const rel = sub(bp, c1P);
        const pu = dot(rel, uDir);
        const pv = dot(rel, vDir);
        if (pu < minU) minU = pu; if (pu > maxU) maxU = pu;
        if (pv < minV) minV = pv; if (pv > maxV) maxV = pv;
      }
      const rawLen = basePts.length >= 3 ? Math.max(2.6, maxU - Math.min(0.6, minU) + 0.55) : (r.isPurine ? 4.4 : 3.3);
      const rawWid = basePts.length >= 3 ? Math.max(1.35, Math.min(2.3, (maxV - minV) * 0.72 + 0.55)) : (r.isPurine ? 1.75 : 1.45);
      const slabLen = rawLen * (plump ? 1.04 : 1.0) * Math.min(1.15, scale);
      const slabWid = rawWid * (plump ? 1.12 : 1.0) * Math.min(1.15, scale);
      const slabThick = (plump ? 0.52 : 0.34) * Math.min(1.18, scale);
      const startU = basePts.length >= 3 ? Math.max(0.45, minU * 0.45) : 0.55;
      const slabCtr = add(c1P, add(mul(uDir, startU + slabLen * 0.5), mul(vDir, basePts.length >= 3 ? (minV + maxV) * 0.25 : 0)));
      const bCode = baseCode(r.oneLetter);
      const tVal = i / mTotal;

      addStemCylinder(bbP, add(c1P, mul(uDir, startU + 0.25)), (plump ? 0.36 : 0.27) * scale, ent.index, r.index, tVal, bCode, isRna);
      addBaseSlab(slabCtr, uDir, vDir, wDir, slabLen * 0.5, slabWid * 0.5, slabThick * 0.5, ent.index, r.index, tVal, bCode, isRna);
    }
  }

  const vertexCount = POS.length / 3;
  return {
    positions: new Float32Array(POS),
    normals: new Float32Array(NRM),
    tangents: new Float32Array(TAN),
    centers: new Float32Array(CTR),
    surf: new Float32Array(SURF),
    info: new Float32Array(INFO),
    elem: new Float32Array(ELEM),
    run: new Float32Array(RUN),
    phys: new Float32Array(PHYS),
    indices: new Uint32Array(IDX),
    vertexCount,
  };
}
