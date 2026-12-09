/**
 * Small-molecule Gaussian molecular surface built from the immutable Molecule.
 *
 * Each atom contributes an element-weighted Gaussian to a fine 3D density grid (0.2–0.3 Å);
 * surface nets extracts a smooth closed body per connected component, carrying near/far/wide
 * groove enclosure probes in `aPhys` for lavender-surface and frosted-glass material studies.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

export interface SurfaceOptions {
  /** Base Gaussian width in Å (small molecules use ~0.55–0.95 Å). */
  sigma?: number;
  /** Density level of the surface. */
  iso?: number;
  /** Grid spacing in Å; enlarged automatically if a molecule is very large. */
  spacing?: number;
  /** Upper bound on grid points per component. */
  maxPoints?: number;
  /** 0..1 irregular atom weights + 3D noise lumps (for Frosted / Clay / Coral styles). */
  irregular?: number;
  /** Average enclosure probes over a cone for smoother shading on fine bumpy surfaces. */
  softProbe?: boolean;
  /** Include hydrogens in the surface density field. */
  showHydrogens?: boolean;
  /** Add extra Gaussian density along covalent bond midpoints for continuous pillowy elastomer/candy forms. */
  bondBridges?: boolean;
  /** 0..1 organic coral/mycelium budding nodules sprouted around atoms (weird irregular silhouette). */
  budding?: number;
  /** Extra Gaussian scale on heteroatoms (default 1.0). */
  swellHetero?: number;
  /** Seed for deterministic organic irregularity & budding. */
  seed?: number;
  /** Populate `aPhys` with molecule-anchored 2D canvas coordinates instead of AO probes (for painterly styles rendered as one unified Blob). */
  painterlyCoords?: boolean;
  /** Principal frame axes + centre for painterly coordinate projection. */
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
  frameCentre?: [number, number, number];
}

export function buildSurface(mol: Molecule, options: SurfaceOptions = {}): MeshData {
  const o = {
    sigma: 0.85,
    iso: 0.35,
    spacing: 0.24,
    maxPoints: 1.4e6,
    irregular: 0,
    softProbe: false,
    showHydrogens: mol.heavyAtomCount <= 2,
    bondBridges: false,
    budding: 0,
    swellHetero: 1.0,
    seed: 7,
    ...options,
  };

  const seedOff = (o.seed ?? 7) * 1.37;
  const rnd = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7 + seedOff) * 43758.5453;
    return x - Math.floor(x);
  };
  const lat = (i: number, j: number, k: number) => rnd(i * 157.31 + j * 113.97 + k * 71.13);
  const noise3 = (x: number, y: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    let u = x - i, v = y - j, w = z - k;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const a = (di: number, dj: number, dk: number) => lat(i + di, j + dj, k + dk);
    const c00 = a(0, 0, 0) * (1 - u) + a(1, 0, 0) * u, c10 = a(0, 1, 0) * (1 - u) + a(1, 1, 0) * u;
    const c01 = a(0, 0, 1) * (1 - u) + a(1, 0, 1) * u, c11 = a(0, 1, 1) * (1 - u) + a(1, 1, 1) * u;
    return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w;
  };

  const P: number[] = [], N: number[] = [], SU: number[] = [], IN: number[] = [], PH: number[] = [], EL: number[] = [], RN: number[] = [], IDX: number[] = [];

  for (const comp of mol.components) {
    const ax: number[] = [];
    const owner: number[] = [];
    const sigmas: number[] = [];

    const activeAtoms = new Set<number>();
    for (const aIdx of comp.atomIndices) {
      const atom = mol.atoms[aIdx];
      if (!atom.isHeavy && !o.showHydrogens) continue;
      activeAtoms.add(aIdx);
      const x = mol.coords[3 * aIdx], y = mol.coords[3 * aIdx + 1], z = mol.coords[3 * aIdx + 2];
      const swell = atom.role === 'hetero' ? o.swellHetero : 1.0;
      ax.push(x, y, z);
      owner.push(aIdx);
      sigmas.push(o.sigma * (atom.vdwRadius / 1.7) * swell);
      // Organic budding nodules for Living Coral / Clay / Velvet irregular silhouettes
      if (o.budding > 0) {
        const nBuds = atom.role === 'hetero' ? 2 : 1;
        for (let b = 0; b < nBuds; b++) {
          const hb = rnd(aIdx * 19.3 + b * 7.1);
          if (hb > o.budding) continue;
          const u = rnd(aIdx * 31.7 + b * 11.3) * 2 - 1;
          const ph = rnd(aIdx * 43.1 + b * 17.9) * Math.PI * 2;
          const sq = Math.sqrt(Math.max(0, 1 - u * u));
          const reach = o.sigma * (0.85 + 0.75 * rnd(aIdx * 59.3 + b * 23.1));
          ax.push(x + sq * Math.cos(ph) * reach, y + u * reach, z + sq * Math.sin(ph) * reach);
          owner.push(aIdx);
          sigmas.push(o.sigma * (0.55 + 0.35 * rnd(aIdx * 73.1 + b * 29.7)) * swell);
        }
      }
    }
    if (o.bondBridges) {
      for (const bi of comp.bondIndices) {
        const bond = mol.bonds[bi];
        if (!activeAtoms.has(bond.a) || !activeAtoms.has(bond.b)) continue;
        const mx = 0.5 * (mol.coords[3 * bond.a] + mol.coords[3 * bond.b]);
        const my = 0.5 * (mol.coords[3 * bond.a + 1] + mol.coords[3 * bond.b + 1]);
        const mz = 0.5 * (mol.coords[3 * bond.a + 2] + mol.coords[3 * bond.b + 2]);
        ax.push(mx, my, mz);
        owner.push(mol.atoms[bond.a].role === 'hetero' ? bond.a : bond.b);
        sigmas.push(o.sigma * 0.86);
      }
    }
    const nAtoms = owner.length;
    if (nAtoms === 0) continue;

    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let maxSigma = o.sigma;
    for (let i = 0; i < nAtoms; i++) {
      maxSigma = Math.max(maxSigma, sigmas[i]);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], ax[3 * i + k]);
        hi[k] = Math.max(hi[k], ax[3 * i + k]);
      }
    }
    const cut = 3.5 * maxSigma;
    let h = o.spacing;
    const dims = (hh: number) => [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k] + 2 * (cut + 2 * hh)) / hh) + 1);
    while (dims(h).reduce((a, b) => a * b, 1) > o.maxPoints) h *= 1.15;
    const [nx, ny, nz] = dims(h);
    const org = [lo[0] - cut - 2 * h, lo[1] - cut - 2 * h, lo[2] - cut - 2 * h];
    const V = new Float32Array(nx * ny * nz);
    const W = new Float32Array(nx * ny * nz);
    const W1 = new Float32Array(nx * ny * nz); // smooth ring-role Gaussian weight
    const W2 = new Float32Array(nx * ny * nz); // smooth hetero-role Gaussian weight
    const ER = new Float32Array(nx * ny * nz); // smooth CPK R
    const EG = new Float32Array(nx * ny * nz); // smooth CPK G
    const EB = new Float32Array(nx * ny * nz); // smooth CPK B
    const O = new Int32Array(nx * ny * nz).fill(owner[0]);
    const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

    for (let a = 0; a < nAtoms; a++) {
      const x = ax[3 * a], y = ax[3 * a + 1], z = ax[3 * a + 2];
      const sg = sigmas[a];
      const inv = 1 / (2 * sg * sg);
      const acut = 3.5 * sg;
      const rc = Math.ceil(acut / h);
      const ci = Math.round((x - org[0]) / h), cj = Math.round((y - org[1]) / h), ck = Math.round((z - org[2]) / h);
      const wa = o.irregular > 0 ? Math.exp(o.irregular * 1.1 * (rnd(x * 3.1 + y * 5.7 + z * 7.3) * 2 - 1)) : 1;
      const atomObj = mol.atoms[owner[a]] ?? mol.atoms[0];
      const roleCode = ROLE_CODE[atomObj.role];
      const isRing = roleCode === 1 ? 1 : 0;
      const isHet = roleCode === 2 ? 1 : 0;
      const cr = atomObj.cpk[0], cg = atomObj.cpk[1], cb = atomObj.cpk[2];
      for (let k = Math.max(0, ck - rc); k <= Math.min(nz - 1, ck + rc); k++) {
        const dz = org[2] + k * h - z;
        for (let j = Math.max(0, cj - rc); j <= Math.min(ny - 1, cj + rc); j++) {
          const dy = org[1] + j * h - y;
          for (let i = Math.max(0, ci - rc); i <= Math.min(nx - 1, ci + rc); i++) {
            const dx = org[0] + i * h - x;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > acut * acut) continue;
            const w = wa * Math.exp(-d2 * inv);
            const q = at(i, j, k);
            V[q] += w;
            if (isRing) W1[q] += w;
            if (isHet) W2[q] += w;
            ER[q] += w * cr; EG[q] += w * cg; EB[q] += w * cb;
            if (w > W[q]) { W[q] = w; O[q] = owner[a]; }
          }
        }
      }
    }

    // Coarse enclosure field (2.2 Å Gaussians on a 1.2 Å grid) for small-molecule clefts & pockets
    const ch = 1.2, cs = 2.2, ccut = 2.5 * cs;
    const cdim = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k] + 2 * (ccut + ch)) / ch) + 2);
    const corg = [lo[0] - ccut - ch, lo[1] - ccut - ch, lo[2] - ccut - ch];
    const C = new Float32Array(cdim[0] * cdim[1] * cdim[2]);
    const crc = Math.ceil(ccut / ch), cinv = 1 / (2 * cs * cs);
    for (let a = 0; a < nAtoms; a++) {
      const x = ax[3 * a], y = ax[3 * a + 1], z = ax[3 * a + 2];
      const ci = Math.round((x - corg[0]) / ch), cj = Math.round((y - corg[1]) / ch), ck = Math.round((z - corg[2]) / ch);
      for (let k = Math.max(0, ck - crc); k <= Math.min(cdim[2] - 1, ck + crc); k++)
        for (let j = Math.max(0, cj - crc); j <= Math.min(cdim[1] - 1, cj + crc); j++)
          for (let i = Math.max(0, ci - crc); i <= Math.min(cdim[0] - 1, ci + crc); i++) {
            const dx = corg[0] + i * ch - x, dy = corg[1] + j * ch - y, dz = corg[2] + k * ch - z;
            C[i + cdim[0] * (j + cdim[1] * k)] += Math.exp(-(dx * dx + dy * dy + dz * dz) * cinv);
          }
    }
    const coarse = (x: number, y: number, z: number) => {
      const fx = Math.min(cdim[0] - 1.001, Math.max(0, (x - corg[0]) / ch));
      const fy = Math.min(cdim[1] - 1.001, Math.max(0, (y - corg[1]) / ch));
      const fz = Math.min(cdim[2] - 1.001, Math.max(0, (z - corg[2]) / ch));
      const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
      const q = i + cdim[0] * (j + cdim[1] * k), sx = 1, sy = cdim[0], sz = cdim[0] * cdim[1];
      const c00 = C[q] * (1 - u) + C[q + sx] * u, c10 = C[q + sy] * (1 - u) + C[q + sy + sx] * u;
      const c01 = C[q + sz] * (1 - u) + C[q + sz + sx] * u, c11 = C[q + sz + sy] * (1 - u) + C[q + sz + sy + sx] * u;
      return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w;
    };
    const cFull = 0.08 * Math.pow(2 * Math.PI * cs * cs, 1.5);

    if (o.irregular > 0) {
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = org[0] + i * h, y = org[1] + j * h, z = org[2] + k * h;
        const n = 0.65 * noise3(x * 0.65, y * 0.65, z * 0.65) + 0.35 * noise3(x * 1.5 + 9.1, y * 1.5 + 3.3, z * 1.5 + 5.7);
        V[at(i, j, k)] *= Math.exp(o.irregular * 1.2 * (n - 0.5));
      }
    }

    const sampleGrid = (G: Float32Array, x: number, y: number, z: number) => {
      const fx = Math.min(nx - 1.001, Math.max(0, (x - org[0]) / h));
      const fy = Math.min(ny - 1.001, Math.max(0, (y - org[1]) / h));
      const fz = Math.min(nz - 1.001, Math.max(0, (z - org[2]) / h));
      const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
      const q = at(i, j, k);
      const c00 = G[q] * (1 - u) + G[q + 1] * u, c10 = G[q + nx] * (1 - u) + G[q + nx + 1] * u;
      const c01 = G[q + nx * ny] * (1 - u) + G[q + nx * ny + 1] * u, c11 = G[q + nx * ny + nx] * (1 - u) + G[q + nx * ny + nx + 1] * u;
      return (c00 * (1 - v) + c10 * v) * (1 - w) + (c01 * (1 - v) + c11 * v) * w;
    };
    const sample = (x: number, y: number, z: number) => sampleGrid(V, x, y, z);

    const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
    const cat = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
    const base = P.length / 3;
    const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const val = new Float64Array(8);

    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) {
        val[c] = V[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])] - o.iso;
        if (val[c] > 0) inside++;
      }
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const [a, b] of edges) {
        if ((val[a] > 0) === (val[b] > 0)) continue;
        const t = val[a] / (val[a] - val[b]);
        sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
        sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
        sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
        cnt++;
      }
      const x = org[0] + (i + sx / cnt) * h;
      const y = org[1] + (j + sy / cnt) * h;
      const z = org[2] + (k + sz / cnt) * h;
      const e = h * 0.75;
      let gx = sample(x - e, y, z) - sample(x + e, y, z);
      let gy = sample(x, y - e, z) - sample(x, y + e, z);
      let gz = sample(x, y, z - e) - sample(x, y, z + e);
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl; gy /= gl; gz /= gl;

      const d1 = Math.max(0.7, 1.15 * o.sigma), d2 = Math.max(1.5, 2.3 * o.sigma);
      let near = sample(x + gx * d1, y + gy * d1, z + gz * d1) / o.iso;
      let far = sample(x + gx * d2, y + gy * d2, z + gz * d2) / o.iso;
      if (o.softProbe) {
        let ux = gy, uy = -gx, uz = 0;
        if (Math.abs(gz) > 0.9) { ux = 0; uy = gz; uz = -gy; }
        const ul = Math.hypot(ux, uy, uz) || 1;
        ux /= ul; uy /= ul; uz /= ul;
        const wx = gy * uz - gz * uy, wy = gz * ux - gx * uz, wz = gx * uy - gy * ux;
        const cone = (d: number, tilt: number, nP: number, rot: number) => {
          let acc = Math.min(1, sample(x + gx * d, y + gy * d, z + gz * d) / o.iso);
          const c = Math.cos(tilt), sn = Math.sin(tilt);
          for (let q = 0; q < nP; q++) {
            const a = rot + (q * 2 * Math.PI) / nP, ca = Math.cos(a) * sn, sa = Math.sin(a) * sn;
            const dx = gx * c + ux * ca + wx * sa, dy = gy * c + uy * ca + wy * sa, dz = gz * c + uz * ca + wz * sa;
            acc += Math.min(1, sample(x + dx * d, y + dy * d, z + dz * d) / o.iso);
          }
          return acc / (nP + 1);
        };
        near = 0.5 * (cone(0.65, 0.5, 5, 0) + cone(1.0, 0.7, 5, 0.6));
        far = (cone(1.4, 0.45, 5, 0.3) + cone(2.0, 0.6, 6, 0.9) + cone(2.8, 0.5, 6, 0.1)) / 3;
      }

      const atomIdx = O[at(Math.min(nx - 1, Math.max(0, Math.round(i + sx / cnt))), Math.min(ny - 1, Math.max(0, Math.round(j + sy / cnt))), Math.min(nz - 1, Math.max(0, Math.round(k + sz / cnt))))];
      const atom = mol.atoms[atomIdx] ?? mol.atoms[0];
      const vTot = Math.max(1e-5, sample(x, y, z));
      const ringSmooth = Math.min(1, Math.max(0, sampleGrid(W1, x, y, z) / vTot));
      const hetSmooth = Math.min(1, Math.max(0, sampleGrid(W2, x, y, z) / vTot));
      const smR = Math.min(1, Math.max(0, sampleGrid(ER, x, y, z) / vTot));
      const smG = Math.min(1, Math.max(0, sampleGrid(EG, x, y, z) / vTot));
      const smB = Math.min(1, Math.max(0, sampleGrid(EB, x, y, z) / vTot));
      cellVert[cat(i, j, k)] = P.length / 3 - base;
      P.push(x, y, z);
      N.push(gx, gy, gz);
      const roleVal = hetSmooth > 0.45 ? 2 : ringSmooth > 0.4 ? 1 : 0;
      SU.push(comp.index * 10, 0, ringSmooth, roleVal);
      if (o.painterlyCoords && o.frameAxes && o.frameCentre) {
        const fx = o.frameAxes[0], fy = o.frameAxes[1], fz = o.frameAxes[2], fc = o.frameCentre;
        const rx = x - fc[0], ry = y - fc[1], rz = z - fc[2];
        const cx = rx * fx[0] + ry * fx[1] + rz * fx[2];
        const cy = rx * fy[0] + ry * fy[1] + rz * fy[2];
        const cz = rx * fz[0] + ry * fz[1] + rz * fz[2];
        const facing = gx * fz[0] + gy * fz[1] + gz * fz[2];
        IN.push(comp.index, atom.index, facing >= 0 ? 0.92 : -0.92, 0);
        PH.push(cx * 2.1, cy * 2.1, cz * 2.1, (cx + cy) * 1.2);
      } else {
        IN.push(comp.index, atom.index, 1, 0);
        const wide = Math.min(1, coarse(x + gx * 2.5, y + gy * 2.5, z + gz * 2.5) / cFull);
        PH.push(Math.min(2, near), Math.min(2, far), wide, hetSmooth);
      }
      EL.push(smR, smG, smB, atom.atomicNumber / 100);
      RN.push(0, comp.index + 1);
    }

    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      a += base; b += base; c += base; d += base;
      if (flip) IDX.push(a, c, b, a, d, c);
      else IDX.push(a, b, c, a, c, d);
    };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const v0 = V[at(i, j, k)] > o.iso;
      if (v0 !== (V[at(i + 1, j, k)] > o.iso)) quad(cellVert[cat(i, j - 1, k - 1)], cellVert[cat(i, j, k - 1)], cellVert[cat(i, j, k)], cellVert[cat(i, j - 1, k)], !v0);
      if (v0 !== (V[at(i, j + 1, k)] > o.iso)) quad(cellVert[cat(i - 1, j, k - 1)], cellVert[cat(i, j, k - 1)], cellVert[cat(i, j, k)], cellVert[cat(i - 1, j, k)], v0);
      if (v0 !== (V[at(i, j, k + 1)] > o.iso)) quad(cellVert[cat(i - 1, j - 1, k)], cellVert[cat(i, j - 1, k)], cellVert[cat(i, j, k)], cellVert[cat(i - 1, j, k)], !v0);
    }
  }

  const count = P.length / 3;
  for (let t = 0; t < IDX.length; t += 3) {
    const a = IDX[t], b = IDX[t + 1], c = IDX[t + 2];
    const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
    const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    if (fx * (N[3 * a] + N[3 * b] + N[3 * c]) + fy * (N[3 * a + 1] + N[3 * b + 1] + N[3 * c + 1]) + fz * (N[3 * a + 2] + N[3 * b + 2] + N[3 * c + 2]) < 0) {
      IDX[t + 1] = c;
      IDX[t + 2] = b;
    }
  }

  const tangents = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tangents[3 * i] = 1;

  return {
    positions: new Float32Array(P),
    normals: new Float32Array(N),
    surf: new Float32Array(SU),
    info: new Float32Array(IN),
    tangents,
    phys: new Float32Array(PH),
    elem: new Float32Array(EL),
    run: new Float32Array(RN),
    centers: new Float32Array(P),
    indices: new Uint32Array(IDX),
    vertexCount: count,
  };
}
