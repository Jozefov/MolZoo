/**
 * Jane Richardson-Grade Protein Cartoon & Ribbon Geometry Engine.
 *
 * Generates smooth, artifact-free 3D protein ribbons (`MeshData`) for one or more protein entities:
 *   - Smooth Catmull-Rom spline backbone through C-alpha positions (with optional strand smoothing
 *     so beta-sheets flatten into crisp pleated arrows without zigzag kinks!)
 *   - Peptide-plane C=O ribbon orientation with parallel-transport continuity (zero ribbon twists)
 *   - Alpha-helices (`s.ss = 1`): wide curved elliptical ribbon spiraling gracefully along the helix
 *   - Beta-sheets (`s.ss = 2`): broad flat bevelled ribbon with a sharp directional C-terminal arrowhead (`s.arrow`)
 *   - Coils/turns (`s.ss = 0`): slender rounded tube blending smoothly across SSE transitions
 *   - Chain breaks (`CA-CA > 4.5 A`) cleanly capped without spanning spikes
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import { SS_CODE, StructureEntity } from '../model/biomolecule';
import type { MeshData } from './moleculeMesh';

export interface ProteinRibbonOptions {
  /** Entity indices to include (defaults to all visible protein entities). */
  entityIndices?: readonly number[];
  /** Subdivisions per residue (default 7 for crisp helices & arrows; auto-reduces for huge complexes). */
  subdivisions?: number;
  /** Profile cross-section segments (default 12). */
  profileSegments?: number;
  /** Ribbon scale multiplier (default 1.0). */
  scale?: number;
  /** Optional artistic wave/flare deformation in Art mode. */
  waveAmp?: number;
  flare?: number;
  /** Pillowy plump rounded cross-section for glossy/translucent styles (Gummy, Silicone, Glass, Chrome). */
  plump?: boolean;
  seed?: number;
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

export function mergeMeshData(parts: MeshData[]): MeshData {
  const valid = parts.filter((p) => p.vertexCount > 0 && p.indices.length > 0);
  if (valid.length === 0) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      tangents: new Float32Array(0),
      centers: new Float32Array(0),
      surf: new Float32Array(0),
      info: new Float32Array(0),
      elem: new Float32Array(0),
      run: new Float32Array(0),
      phys: new Float32Array(0),
      indices: new Uint32Array(0),
      vertexCount: 0,
    };
  }
  if (valid.length === 1) return valid[0];

  let totalV = 0;
  let totalI = 0;
  let hasFacet = false;
  let hasFace = false;
  for (const p of valid) {
    totalV += p.vertexCount;
    totalI += p.indices.length;
    if (p.facet) hasFacet = true;
    if (p.face) hasFace = true;
  }

  const positions = new Float32Array(totalV * 3);
  const normals = new Float32Array(totalV * 3);
  const tangents = new Float32Array(totalV * 3);
  const centers = new Float32Array(totalV * 3);
  const surf = new Float32Array(totalV * 4);
  const info = new Float32Array(totalV * 4);
  const elem = new Float32Array(totalV * 4);
  const run = new Float32Array(totalV * 2);
  const phys = new Float32Array(totalV * 4);
  const indices = new Uint32Array(totalI);
  const facet = hasFacet ? new Float32Array(totalV).fill(-1) : undefined;
  const face = hasFace ? new Float32Array(totalV * 4) : undefined;

  let vOff = 0;
  let iOff = 0;
  for (const p of valid) {
    positions.set(p.positions, vOff * 3);
    normals.set(p.normals, vOff * 3);
    tangents.set(p.tangents, vOff * 3);
    centers.set(p.centers, vOff * 3);
    surf.set(p.surf, vOff * 4);
    info.set(p.info, vOff * 4);
    elem.set(p.elem, vOff * 4);
    run.set(p.run, vOff * 2);
    phys.set(p.phys, vOff * 4);
    if (facet && p.facet) facet.set(p.facet, vOff);
    if (face && p.face) face.set(p.face, vOff * 4);
    for (let k = 0; k < p.indices.length; k++) indices[iOff + k] = p.indices[k] + vOff;
    vOff += p.vertexCount;
    iOff += p.indices.length;
  }

  return {
    positions, normals, tangents, centers, surf, info, elem, run, phys, indices,
    vertexCount: totalV,
    ...(facet ? { facet } : {}),
    ...(face ? { face } : {}),
  };
}

export function buildProteinRibbon(mol: Molecule, options: ProteinRibbonOptions = {}): MeshData {
  const bio = mol.bio;
  if (!bio) return mergeMeshData([]);

  const entSet = options.entityIndices ? new Set(options.entityIndices) : null;
  const targets: StructureEntity[] = bio.entities.filter(
    (e) => e.kind === 'protein' && (!entSet || entSet.has(e.index)),
  );
  if (targets.length === 0) return mergeMeshData([]);

  const totalRes = targets.reduce((s, e) => s + e.residueIndices.length, 0);
  // Adaptive LOD so 100-res proteins are ultra-silky and 2,000-res complexes stay buttery 60 FPS!
  const subN = options.subdivisions ?? (totalRes > 1200 ? 4 : totalRes > 500 ? 5 : 7);
  const profN = options.profileSegments ?? (totalRes > 1200 ? 8 : 12);
  const scale = options.scale ?? 1.0;
  const waveAmp = options.waveAmp ?? 0;
  const flare = options.flare ?? 0;
  const plump = !!options.plump;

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

  // Precompute pocket residue membership so shaders can highlight binding pockets subtly
  const pocketResSet = new Set<number>();
  for (const pk of bio.pockets) for (const ri of pk.residueIndices) pocketResSet.add(ri);

  let runGlobal = 0;

  for (const ent of targets) {
    const rIndices = ent.residueIndices.filter((ri) => bio.residues[ri].caIdx >= 0);
    if (rIndices.length < 2) continue;

    // Split into contiguous chain segments whenever CA-CA > 4.5 A (clean chain-break handling!)
    const segments: number[][] = [];
    let curSeg: number[] = [rIndices[0]];
    for (let i = 1; i < rIndices.length; i++) {
      const prevCa = bio.residues[rIndices[i - 1]].caIdx;
      const curCa = bio.residues[rIndices[i]].caIdx;
      if (len(sub(posOf(curCa), posOf(prevCa))) > 4.5) {
        if (curSeg.length >= 2) segments.push(curSeg);
        curSeg = [rIndices[i]];
      } else {
        curSeg.push(rIndices[i]);
      }
    }
    if (curSeg.length >= 2) segments.push(curSeg);

    const nChainRes = Math.max(1, rIndices.length);

    for (const seg of segments) {
      const m = seg.length;
      const rawPts: V[] = seg.map((ri) => posOf(bio.residues[ri].caIdx));
      const ssList = seg.map((ri) => bio.residues[ri].ss);

      // Smooth beta-sheet C-alpha pleat zigzags into sleek Jane Richardson flat arrows!
      const guidePts: V[] = rawPts.map((p, i) => {
        if (ssList[i] === 'sheet' && i > 0 && i < m - 1 && ssList[i - 1] === 'sheet' && ssList[i + 1] === 'sheet') {
          return add(mul(p, 0.50), mul(add(rawPts[i - 1], rawPts[i + 1]), 0.25));
        }
        if (ssList[i] === 'helix' && i > 0 && i < m - 1 && ssList[i - 1] === 'helix' && ssList[i + 1] === 'helix') {
          // Slight outward bow for crisp, sculptural helical ribbons
          return add(mul(p, 0.88), mul(add(rawPts[i - 1], rawPts[i + 1]), 0.06));
        }
        return p;
      });

      // Compute peptide-plane ribbon normals (C=O vector) with sign-consistent continuity (no 180-deg flips!)
      const resNormals: V[] = [];
      let prevN: V = [0, 1, 0];
      for (let i = 0; i < m; i++) {
        const res = bio.residues[seg[i]];
        let n: V = prevN;
        if (res.cIdx >= 0 && res.oIdx >= 0) {
          n = norm(sub(posOf(res.oIdx), posOf(res.cIdx)));
        } else if (i > 0 && i < m - 1) {
          const b = sub(add(rawPts[i - 1], rawPts[i + 1]), mul(rawPts[i], 2));
          if (len(b) > 0.05) n = norm(b);
        }
        if (i > 0 && dot(n, prevN) < 0) n = mul(n, -1);
        // Gently smooth normal inside beta-sheets so sheet faces are flat & luminous
        if (i > 0 && ssList[i] === 'sheet' && ssList[i - 1] === 'sheet') {
          n = norm(add(mul(prevN, 0.45), mul(n, 0.55)));
        }
        resNormals.push(n);
        prevN = n;
      }

      // Identify the last residue of each beta-strand to form a crisp directional arrowhead!
      const isArrowRes = new Uint8Array(m);
      for (let i = 0; i < m; i++) {
        if (ssList[i] === 'sheet' && (i === m - 1 || ssList[i + 1] !== 'sheet')) {
          isArrowRes[i] = 1;
        }
      }

      // Sample spline points, frames, widths & attributes along the segment
      interface Sample {
        pos: V;
        tan: V;
        norm: V;
        bin: V;
        w: number;
        h: number;
        flatExp: number;
        ss: number;
        arrow: number;
        t: number;
        resIdx: number;
        plddt: number;
        hydro: number;
        pocket: number;
      }
      const samples: Sample[] = [];
      const totalSteps = (m - 1) * subN;

      for (let i = 0; i < m - 1; i++) {
        const p0 = guidePts[Math.max(0, i - 1)];
        const p1 = guidePts[i];
        const p2 = guidePts[i + 1];
        const p3 = guidePts[Math.min(m - 1, i + 2)];
        const n1 = resNormals[i];
        const n2 = resNormals[i + 1];
        const resA = bio.residues[seg[i]];
        const resB = bio.residues[seg[i + 1]];
        const ssA = SS_CODE[resA.ss];
        const ssB = SS_CODE[resB.ss];
        const isEnd = i === m - 2;
        const stepsHere = isEnd ? subN : subN - 1;

        for (let sIdx = 0; sIdx <= stepsHere; sIdx++) {
          const f = sIdx / subN;
          const pos = catmullRom(p0, p1, p2, p3, f);
          const posNext = catmullRom(p0, p1, p2, p3, Math.min(1, f + 0.02));
          const posPrev = catmullRom(p0, p1, p2, p3, Math.max(0, f - 0.02));
          const tan = norm(sub(posNext, posPrev));

          // Interpolated ribbon normal orthogonalized to tangent
          let rn = norm(add(mul(n1, 1 - f), mul(n2, f)));
          rn = sub(rn, mul(tan, dot(rn, tan)));
          if (len(rn) < 0.05) {
            const ref: V = Math.abs(tan[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
            rn = cross(ref, tan);
          }
          rn = norm(rn);
          if (samples.length > 0 && dot(rn, samples[samples.length - 1].norm) < 0) rn = mul(rn, -1);
          const bin = norm(cross(tan, rn));

          const ssCur = f < 0.5 ? ssA : ssB;
          const resCur = f < 0.5 ? resA : resB;

          // Cross-section dimensions: wide ribbon in helix/sheet, sleek tube in coil, flared directional arrowhead!
          const dimFor = (ssCode: number, arrowFlag: boolean, frac: number): [number, number, number] => {
            if (plump) {
              if (ssCode === 1) return [1.26 * scale, 0.72 * scale, 2.5]; // Plump pill-rounded alpha-helix
              if (ssCode === 2) {
                if (arrowFlag) {
                  const wArr = (1.96 * (1 - frac) + 0.42 * frac) * scale;
                  return [wArr, 0.56 * scale, 3.2];
                }
                return [1.28 * scale, 0.54 * scale, 3.2]; // Plump pillowed beta-sheet
              }
              return [0.50 * scale, 0.50 * scale, 2.0]; // Plump coil tube
            }
            if (ssCode === 1) return [1.16 * scale, 0.30 * scale, 3.8]; // Alpha-helix
            if (ssCode === 2) {
              if (arrowFlag) {
                // Sharp C-terminal beta-sheet arrowhead flaring wide then tapering to a crisp point!
                const wArr = (1.94 * (1 - frac) + 0.28 * frac) * scale;
                return [wArr, 0.28 * scale, 7.0];
              }
              return [1.20 * scale, 0.26 * scale, 7.0]; // Beta-sheet flat ribbon
            }
            return [0.30 * scale, 0.30 * scale, 2.0]; // Coil / loop tube
          };

          const [wA, hA, eA] = dimFor(ssA, !!isArrowRes[i], f);
          const [wB, hB, eB] = dimFor(ssB, !!isArrowRes[i + 1], f);
          const smoothF = f * f * (3 - 2 * f);
          const inArrow = isArrowRes[i] === 1 && ssA === 2;
          let w = inArrow ? wA : wA + (wB - wA) * smoothF;
          const h = inArrow ? hA : hA + (hB - hA) * smoothF;
          const flatExp = inArrow ? eA : eA + (eB - eA) * smoothF;

          // Optional expressive Art-mode modulation
          const stepT = (i * subN + sIdx) / Math.max(1, totalSteps);
          let finalPos = pos;
          if (waveAmp > 0) {
            finalPos = add(finalPos, mul(bin, Math.sin(stepT * Math.PI * 12) * waveAmp * scale));
          }
          if (flare > 0 && ssCur !== 0) {
            w *= 1 + flare * 0.28 * Math.sin(stepT * Math.PI * 8);
          }

          samples.push({
            pos: finalPos,
            tan,
            norm: rn,
            bin,
            w,
            h,
            flatExp,
            ss: ssCur,
            arrow: inArrow ? 1 : 0,
            t: (i + f) / Math.max(1, nChainRes - 1),
            resIdx: resCur.index,
            plddt: Math.max(0, Math.min(1, resCur.bFactor / 100)),
            hydro: resCur.hydrophobicity,
            pocket: pocketResSet.has(resCur.index) ? 1 : 0,
          });
        }
      }

      // Extrude smooth superellipse profile rings along the sampled ribbon
      const ringStart = POS.length / 3;
      const runId = runGlobal++;
      for (let si = 0; si < samples.length; si++) {
        const smp = samples[si];
        const invExp = 2 / smp.flatExp;
        for (let pj = 0; pj <= profN; pj++) {
          const u = pj / profN;
          const ang = u * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const sx = Math.sign(ca) * Math.pow(Math.abs(ca), invExp) * smp.w;
          const sy = Math.sign(sa) * Math.pow(Math.abs(sa), invExp) * smp.h;
          const pos = add(smp.pos, add(mul(smp.norm, sx), mul(smp.bin, sy)));
          // Analytic superellipse normal for crisp ribbon face vs bevel lighting
          const nxL = (Math.sign(ca) * Math.pow(Math.abs(ca), Math.max(0.2, 2 - invExp))) / Math.max(0.05, smp.w);
          const nyL = (Math.sign(sa) * Math.pow(Math.abs(sa), Math.max(0.2, 2 - invExp))) / Math.max(0.05, smp.h);
          const n = norm(add(mul(smp.norm, nxL), mul(smp.bin, nyL)));

          POS.push(pos[0], pos[1], pos[2]);
          NRM.push(n[0], n[1], n[2]);
          TAN.push(smp.tan[0], smp.tan[1], smp.tan[2]);
          CTR.push(smp.pos[0], smp.pos[1], smp.pos[2]);
          SURF.push(smp.t, u, 0.5 + 0.5 * ca, smp.ss);
          INFO.push(ent.index, smp.resIdx, sa, 0);
          ELEM.push(ent.index / Math.max(1, bio.entities.length), 1, smp.plddt, smp.hydro);
          RUN.push(smp.t, runId);
          PHYS.push(0.14, 0.16, 0.14, smp.ss > 1.5 ? 0.85 : smp.ss > 0.5 ? 0.52 : 0.14);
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

      // Clean rounded end caps on N- and C-termini / chain breaks
      const addCap = (smpIdx: number, dirSign: number) => {
        const smp = samples[smpIdx];
        const ringOff = ringStart + smpIdx * stride;
        const cId = POS.length / 3;
        const capN = mul(smp.tan, dirSign);
        const capP = add(smp.pos, mul(capN, smp.h * 0.55));
        POS.push(capP[0], capP[1], capP[2]);
        NRM.push(capN[0], capN[1], capN[2]);
        TAN.push(smp.norm[0], smp.norm[1], smp.norm[2]);
        CTR.push(smp.pos[0], smp.pos[1], smp.pos[2]);
        SURF.push(smp.t, 0.5, 0.5, smp.ss);
        INFO.push(ent.index, smp.resIdx, 0, 0);
        ELEM.push(ent.index / Math.max(1, bio.entities.length), 1, smp.plddt, smp.hydro);
        RUN.push(smp.t, runId);
        PHYS.push(0.14, 0.16, 0.14, smp.ss > 1.5 ? 0.85 : smp.ss > 0.5 ? 0.52 : 0.14);
        for (let pj = 0; pj < profN; pj++) {
          if (dirSign < 0) IDX.push(cId, ringOff + pj + 1, ringOff + pj);
          else IDX.push(cId, ringOff + pj, ringOff + pj + 1);
        }
      };
      addCap(0, -1);
      addCap(samples.length - 1, 1);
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
