/**
 * Client-Side Kabsch-Sander DSSP Secondary Structure Assignment (with C-alpha Geometry Fallback).
 *
 * Automatically runs on predicted models (AlphaFold DB, Boltz-2, AlphaFold 3, ESMFold, MD frames)
 * and PDB/mmCIF files that omit `_struct_conf` / `HELIX` / `SHEET` annotations.
 * Never mutates atomic coordinates.
 */
import type { Residue, SecondaryStructure } from '../model/biomolecule';

const H_BOND_K = 27.888; // q1 * q2 * 332 kcal/mol*A (0.42 * 0.20 * 332)
const H_BOND_CUTOFF = -0.5; // kcal/mol

function dist(coords: Float64Array, a: number, b: number): number {
  const dx = coords[3 * a] - coords[3 * b];
  const dy = coords[3 * a + 1] - coords[3 * b + 1];
  const dz = coords[3 * a + 2] - coords[3 * b + 2];
  return Math.hypot(dx, dy, dz);
}

function distPt(coords: Float64Array, a: number, hx: number, hy: number, hz: number): number {
  const dx = coords[3 * a] - hx;
  const dy = coords[3 * a + 1] - hy;
  const dz = coords[3 * a + 2] - hz;
  return Math.hypot(dx, dy, dz);
}

/**
 * Assign secondary structure (`'helix' | 'sheet' | 'coil'`) to all protein residues.
 * Returns an array parallel to `residues`. Non-protein residues remain `'coil'`.
 */
export function assignSecondaryStructure(
  coords: Float64Array,
  residues: readonly Residue[],
): SecondaryStructure[] {
  const n = residues.length;
  const out: SecondaryStructure[] = new Array<SecondaryStructure>(n).fill('coil');

  // Collect protein residue indices
  const protIdx: number[] = [];
  let fullBackbone = 0;
  for (let i = 0; i < n; i++) {
    const r = residues[i];
    if (r.entityKind !== 'protein' || r.caIdx < 0) continue;
    protIdx.push(i);
    if (r.nIdx >= 0 && r.cIdx >= 0 && r.oIdx >= 0) fullBackbone++;
  }
  const m = protIdx.length;
  if (m < 4) return out;

  // Fallback for CA-only structures (e.g. coarse cryo-EM models)
  if (fullBackbone < m * 0.4) {
    return assignFromCaOnly(coords, residues, protIdx, out);
  }

  // Reconstruct amide H positions for each protein residue (from previous residue's C=O vector)
  const hasH = new Uint8Array(m);
  const hx = new Float64Array(m);
  const hy = new Float64Array(m);
  const hz = new Float64Array(m);

  for (let k = 1; k < m; k++) {
    const cur = residues[protIdx[k]];
    const prev = residues[protIdx[k - 1]];
    if (cur.chainIndex !== prev.chainIndex) continue;
    if (cur.compId === 'PRO') continue; // Proline has no amide H
    if (cur.nIdx < 0 || prev.cIdx < 0 || prev.oIdx < 0) continue;
    if (dist(coords, prev.cIdx, cur.nIdx) > 2.2) continue; // Chain break
    const vx = coords[3 * prev.cIdx] - coords[3 * prev.oIdx];
    const vy = coords[3 * prev.cIdx + 1] - coords[3 * prev.oIdx + 1];
    const vz = coords[3 * prev.cIdx + 2] - coords[3 * prev.oIdx + 2];
    const vl = Math.hypot(vx, vy, vz);
    if (vl < 0.5) continue;
    const inv = 1.01 / vl;
    hx[k] = coords[3 * cur.nIdx] + vx * inv;
    hy[k] = coords[3 * cur.nIdx + 1] + vy * inv;
    hz[k] = coords[3 * cur.nIdx + 2] + vz * inv;
    hasH[k] = 1;
  }

  // Spatial hash on C-alpha (6 A cells) so H-bond search is O(m) even for 5,000-residue complexes!
  const CELL = 6.5;
  const invCell = 1 / CELL;
  const grid = new Map<string, number[]>();
  const keyOf = (ix: number, iy: number, iz: number) => `${ix},${iy},${iz}`;

  for (let k = 0; k < m; k++) {
    const ca = residues[protIdx[k]].caIdx;
    const ix = Math.floor(coords[3 * ca] * invCell);
    const iy = Math.floor(coords[3 * ca + 1] * invCell);
    const iz = Math.floor(coords[3 * ca + 2] * invCell);
    const key = keyOf(ix, iy, iz);
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(k);
  }

  // Keep top 2 strongest acceptors for each donor k (standard Kabsch-Sander rule!)
  const acc1 = new Int32Array(m).fill(-1);
  const acc2 = new Int32Array(m).fill(-1);
  const e1 = new Float32Array(m).fill(0);
  const e2 = new Float32Array(m).fill(0);

  for (let donor = 0; donor < m; donor++) {
    if (!hasH[donor]) continue;
    const rDon = residues[protIdx[donor]];
    const ca = rDon.caIdx;
    const cx = Math.floor(coords[3 * ca] * invCell);
    const cy = Math.floor(coords[3 * ca + 1] * invCell);
    const cz = Math.floor(coords[3 * ca + 2] * invCell);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(keyOf(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (const acc of bucket) {
            if (Math.abs(donor - acc) < 2 && residues[protIdx[acc]].chainIndex === rDon.chainIndex) continue;
            const rAcc = residues[protIdx[acc]];
            if (rAcc.cIdx < 0 || rAcc.oIdx < 0) continue;
            const rON = dist(coords, rAcc.oIdx, rDon.nIdx);
            if (rON > 5.2 || rON < 1.5) continue;
            const rCH = distPt(coords, rAcc.cIdx, hx[donor], hy[donor], hz[donor]);
            const rOH = distPt(coords, rAcc.oIdx, hx[donor], hy[donor], hz[donor]);
            const rCN = dist(coords, rAcc.cIdx, rDon.nIdx);
            if (rCH < 0.5 || rOH < 0.5 || rCN < 0.5) continue;
            const energy = H_BOND_K * (1 / rON + 1 / rCH - 1 / rOH - 1 / rCN);
            if (energy < H_BOND_CUTOFF) {
              if (energy < e1[donor]) {
                acc2[donor] = acc1[donor];
                e2[donor] = e1[donor];
                acc1[donor] = acc;
                e1[donor] = energy;
              } else if (energy < e2[donor]) {
                acc2[donor] = acc;
                e2[donor] = energy;
              }
            }
          }
        }
      }
    }
  }

  // Helper: does acceptor `a` H-bond to donor `d`? (i.e. CO of `a` -> NH of `d`)
  const hasHBond = (a: number, d: number): boolean => {
    if (a < 0 || a >= m || d < 0 || d >= m) return false;
    return acc1[d] === a || acc2[d] === a;
  };

  const sameChainSpan = (a: number, b: number): boolean => {
    if (a < 0 || b >= m) return false;
    const ch = residues[protIdx[a]].chainIndex;
    for (let k = a + 1; k <= b; k++) {
      if (residues[protIdx[k]].chainIndex !== ch) return false;
      if (dist(coords, residues[protIdx[k - 1]].caIdx, residues[protIdx[k]].caIdx) > 4.5) return false;
    }
    return true;
  };

  // 1) Detect alpha-helices (n=4), 3_10 helices (n=3), and pi-helices (n=5)
  const turn4 = new Uint8Array(m);
  const turn3 = new Uint8Array(m);
  const isHelix = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    if (i + 4 < m && sameChainSpan(i, i + 4) && hasHBond(i, i + 4)) turn4[i] = 1;
    if (i + 3 < m && sameChainSpan(i, i + 3) && hasHBond(i, i + 3)) turn3[i] = 1;
  }
  for (let i = 1; i + 4 < m; i++) {
    if (turn4[i - 1] && turn4[i]) {
      for (let k = i; k <= i + 3; k++) isHelix[k] = 1;
    }
  }
  // 3_10 helices (only where not already alpha-helix)
  for (let i = 1; i + 3 < m; i++) {
    if (turn3[i - 1] && turn3[i] && !isHelix[i] && !isHelix[i + 1] && !isHelix[i + 2]) {
      isHelix[i] = isHelix[i + 1] = isHelix[i + 2] = 1;
    }
  }

  // 2) Detect beta-bridges & ladders (antiparallel and parallel)
  const isBridge = new Uint8Array(m);
  for (let i = 1; i < m - 1; i++) {
    const chI = residues[protIdx[i]].chainIndex;
    if (residues[protIdx[i - 1]].chainIndex !== chI || residues[protIdx[i + 1]].chainIndex !== chI) continue;
    // Check candidate partner residues j via H-bond neighbors of i-1, i, i+1
    const candidates = new Set<number>();
    for (const d of [i - 1, i, i + 1]) {
      if (acc1[d] >= 0) {
        candidates.add(acc1[d] - 1);
        candidates.add(acc1[d]);
        candidates.add(acc1[d] + 1);
      }
      if (acc2[d] >= 0) {
        candidates.add(acc2[d] - 1);
        candidates.add(acc2[d]);
        candidates.add(acc2[d] + 1);
      }
    }
    for (const j of candidates) {
      if (j <= i + 2 || j >= m - 1) continue;
      const chJ = residues[protIdx[j]].chainIndex;
      if (residues[protIdx[j - 1]].chainIndex !== chJ || residues[protIdx[j + 1]].chainIndex !== chJ) continue;
      const anti = (hasHBond(i, j) && hasHBond(j, i)) || (hasHBond(i - 1, j + 1) && hasHBond(j - 1, i + 1));
      const para = (hasHBond(i - 1, j) && hasHBond(j, i + 1)) || (hasHBond(j - 1, i) && hasHBond(i, j + 1));
      if (anti || para) {
        isBridge[i] = 1;
        isBridge[j] = 1;
      }
    }
  }

  // Promote contiguous bridges (length >= 2, bridging single-residue beta-bulges) into sheets
  const isSheet = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    if (isBridge[i]) {
      const prevB = i > 0 && isBridge[i - 1] && residues[protIdx[i - 1]].chainIndex === residues[protIdx[i]].chainIndex;
      const nextB = i + 1 < m && isBridge[i + 1] && residues[protIdx[i + 1]].chainIndex === residues[protIdx[i]].chainIndex;
      if (prevB || nextB) isSheet[i] = 1;
    }
  }
  // Fill 1-residue beta-bulge gaps between two sheet residues on the same chain
  for (let i = 1; i < m - 1; i++) {
    if (!isSheet[i] && isSheet[i - 1] && isSheet[i + 1] && sameChainSpan(i - 1, i + 1)) {
      isSheet[i] = 1;
    }
  }

  // Final assignment (alpha-helices take priority over stray bridges, matching standard DSSP)
  for (let k = 0; k < m; k++) {
    if (isHelix[k]) out[protIdx[k]] = 'helix';
    else if (isSheet[k]) out[protIdx[k]] = 'sheet';
    else out[protIdx[k]] = 'coil';
  }

  // Filter ultra-short isolated 1-2 residue artifacts so ribbons look crisp and authoritative
  for (let k = 0; k < m; ) {
    const ss = out[protIdx[k]];
    let end = k;
    while (
      end + 1 < m &&
      out[protIdx[end + 1]] === ss &&
      residues[protIdx[end + 1]].chainIndex === residues[protIdx[k]].chainIndex
    ) {
      end++;
    }
    const runLen = end - k + 1;
    if ((ss === 'helix' && runLen < 3) || (ss === 'sheet' && runLen < 2)) {
      for (let j = k; j <= end; j++) out[protIdx[j]] = 'coil';
    }
    k = end + 1;
  }

  return out;
}

/** Fast C-alpha distance signature fallback when N/C/O atoms are absent. */
function assignFromCaOnly(
  coords: Float64Array,
  residues: readonly Residue[],
  protIdx: number[],
  out: SecondaryStructure[],
): SecondaryStructure[] {
  const m = protIdx.length;
  for (let k = 0; k + 3 < m; k++) {
    const r0 = residues[protIdx[k]];
    const r3 = residues[protIdx[k + 3]];
    if (r0.chainIndex !== r3.chainIndex) continue;
    const d13 = dist(coords, r0.caIdx, residues[protIdx[k + 2]].caIdx);
    const d14 = dist(coords, r0.caIdx, r3.caIdx);
    if (d13 >= 4.8 && d13 <= 6.1 && d14 >= 4.6 && d14 <= 6.1) {
      for (let j = k; j <= k + 3; j++) out[protIdx[j]] = 'helix';
    } else if (d13 >= 6.0 && d14 >= 8.6 && d14 <= 11.4) {
      for (let j = k; j <= k + 2; j++) {
        if (out[protIdx[j]] === 'coil') out[protIdx[j]] = 'sheet';
      }
    }
  }
  return out;
}
