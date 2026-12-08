/**
 * Dalí "melting" — an ARTISTIC deformation of the *display mesh only*, scaled to small-molecule dimensions.
 * Input MeshData is copied; atomic coordinates are never touched.
 */
import type { MeshData } from './moleculeMesh';

type V = [number, number, number];

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const vnoise = (x: number, seed: number) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash(i * 7919 + seed * 104729) * (1 - u) + hash((i + 1) * 7919 + seed * 104729) * u;
};

export interface MeltOptions {
  /** 0 = no deformation, 1 = strong melting. */
  amount: number;
  /** Unit "gravity" direction in model space. */
  gravity: V;
  seed: number;
  /** Molecule bounding radius (Å) to keep sag & drips proportional to small-molecule size. */
  scale?: number;
  drips?: number;
}

export function meltMesh(m: MeshData, opt: MeltOptions): MeshData {
  const a = Math.max(0, Math.min(1, opt.amount));
  const g = opt.gravity;
  const seed = opt.seed | 0;
  const sc = Math.max(0.32, Math.min(1.0, (opt.scale ?? 8) / 14));
  const P = new Float32Array(m.positions);
  const n = m.vertexCount;

  // 1) Gravity sag: smooth along topological parameter t; downward-facing surfaces stretch further
  for (let i = 0; i < n; i++) {
    const t = m.surf[4 * i];
    const cx = m.centers[3 * i], cy = m.centers[3 * i + 1], cz = m.centers[3 * i + 2];
    const ox = P[3 * i] - cx, oy = P[3 * i + 1] - cy, oz = P[3 * i + 2] - cz;
    const ol = Math.hypot(ox, oy, oz) || 1;
    const bottom = Math.max(0, (ox * g[0] + oy * g[1] + oz * g[2]) / ol);
    const field = vnoise(t * 0.25, seed) ** 1.4;
    const droop = a * sc * (0.35 + 1.45 * field);
    const stretch = Math.min(0.95 * sc, a * sc * (0.35 + 1.3 * vnoise(t * 0.65 + 31.7, seed)) * bottom * bottom * bottom);
    const d = droop + stretch;
    P[3 * i] += g[0] * d;
    P[3 * i + 1] += g[1] * d;
    P[3 * i + 2] += g[2] * d;
  }

  const out: MeshData = {
    ...m,
    positions: P,
    normals: new Float32Array(m.normals),
    indices: new Uint32Array(m.indices),
  };
  recomputeNormals(out);
  if (a <= 0) return out;
  return appendDrips(out, a, g, seed, sc, opt.drips ?? 1);
}

function recomputeNormals(m: MeshData) {
  const acc = new Float32Array(m.vertexCount * 3);
  const P = m.positions, I = m.indices;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k], b = I[k + 1], c = I[k + 2];
    const e1 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]];
    const e2 = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    const nx = e1[1] * e2[2] - e1[2] * e2[1];
    const ny = e1[2] * e2[0] - e1[0] * e2[2];
    const nz = e1[0] * e2[1] - e1[1] * e2[0];
    for (const v of [a, b, c]) {
      acc[3 * v] += nx;
      acc[3 * v + 1] += ny;
      acc[3 * v + 2] += nz;
    }
  }
  for (let v = 0; v < m.vertexCount; v++) {
    const l = Math.hypot(acc[3 * v], acc[3 * v + 1], acc[3 * v + 2]);
    if (l > 1e-12) {
      const s = acc[3 * v] * m.normals[3 * v] + acc[3 * v + 1] * m.normals[3 * v + 1] + acc[3 * v + 2] * m.normals[3 * v + 2] < 0 ? -1 : 1;
      m.normals[3 * v] = (s * acc[3 * v]) / l;
      m.normals[3 * v + 1] = (s * acc[3 * v + 1]) / l;
      m.normals[3 * v + 2] = (s * acc[3 * v + 2]) / l;
    }
  }
}

/** Teardrop drips hanging from the lowest vertices of selected atoms. ssCode 3 marks drip vertices. */
function appendDrips(m: MeshData, a: number, g: V, seed: number, sc: number, density: number): MeshData {
  // Collect lowest vertex per atom ID (`info.y`)
  const lowest = new Map<number, { vi: number; score: number; pos: V }>();
  for (let i = 0; i < m.vertexCount; i++) {
    const atomId = Math.round(m.info[4 * i + 1]);
    const ox = m.positions[3 * i] - m.centers[3 * i];
    const oy = m.positions[3 * i + 1] - m.centers[3 * i + 1];
    const oz = m.positions[3 * i + 2] - m.centers[3 * i + 2];
    const ol = Math.hypot(ox, oy, oz) || 1;
    if ((ox * g[0] + oy * g[1] + oz * g[2]) / ol < 0.45) continue;
    const score = m.positions[3 * i] * g[0] + m.positions[3 * i + 1] * g[1] + m.positions[3 * i + 2] * g[2];
    const cur = lowest.get(atomId);
    if (!cur || score > cur.score) {
      lowest.set(atomId, { vi: i, score, pos: [m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]] });
    }
  }

  const ref: V = Math.abs(g[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let e1: V = [g[1] * ref[2] - g[2] * ref[1], g[2] * ref[0] - g[0] * ref[2], g[0] * ref[1] - g[1] * ref[0]];
  const l1 = Math.hypot(...e1) || 1;
  e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
  const e2: V = [g[1] * e1[2] - g[2] * e1[1], g[2] * e1[0] - g[0] * e1[2], g[0] * e1[1] - g[1] * e1[0]];

  const P = Array.from(m.positions), N = Array.from(m.normals), SU = Array.from(m.surf), IN = Array.from(m.info);
  const TG = Array.from(m.tangents), PH = Array.from(m.phys), EL = Array.from(m.elem), RN = Array.from(m.run);
  const CT = Array.from(m.centers), ID = Array.from(m.indices);
  const RINGS = 40, SEG = 14;

  // Sort candidate atoms lowest-first (prefer outer bottom edges)
  const candidates = [...lowest.entries()].sort((x, y) => y[1].score - x[1].score);
  const placed: V[] = [];
  const minSep = Math.max(1.4, 2.2 * sc);

  for (const [k, { vi, pos: A }] of candidates) {
    const h = hash(k * 31 + seed * 977);
    if (h > 0.36 * density * (0.45 + a)) continue;
    if (placed.some((p) => Math.hypot(p[0] - A[0], p[1] - A[1], p[2] - A[2]) < minSep)) continue;
    placed.push(A);
    if (placed.length >= 12) break;

    const L = a * sc * (2.6 + 2.4 * Math.pow(hash(k * 17 + seed * 13 + 5), 1.4));
    const neck = (0.09 + 0.03 * hash(k * 3 + seed)) * sc;
    const bulb = (0.28 + 0.09 * hash(k * 11 + seed)) * sc;
    const base = P.length / 3;

    for (let ri = 0; ri <= RINGS; ri++) {
      const s = 1 - Math.pow(1 - ri / RINGS, 1.5);
      const z = s * L;
      const u = z / Math.max(1e-4, L);
      const r0d =
        ri === RINGS
          ? 0
          : u < 0.7
            ? neck + (bulb - neck) * Math.pow(u / 0.7, 1.4)
            : bulb * Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.7) / 0.3, 2)));
      const r = ri === RINGS ? 0 : Math.max(r0d, 0.24 * sc * Math.exp(-z * 4.5));
      const lean = (0.14 + 0.16 * hash(k * 7 + seed)) * (hash(k * 13 + seed) < 0.5 ? -1 : 1);
      const sway = (lean * z * z) / Math.max(1e-4, L);
      const c: V = [
        A[0] + g[0] * (z - 0.12 * sc) + e1[0] * sway,
        A[1] + g[1] * (z - 0.12 * sc) + e1[1] * sway,
        A[2] + g[2] * (z - 0.12 * sc) + e1[2] * sway,
      ];
      for (let j = 0; j < SEG; j++) {
        const th = (2 * Math.PI * j) / SEG;
        const dir: V = [
          e1[0] * Math.cos(th) + e2[0] * Math.sin(th),
          e1[1] * Math.cos(th) + e2[1] * Math.sin(th),
          e1[2] * Math.cos(th) + e2[2] * Math.sin(th),
        ];
        P.push(c[0] + dir[0] * r, c[1] + dir[1] * r, c[2] + dir[2] * r);
        N.push(...dir);
        SU.push(m.surf[4 * vi], j / SEG, Math.cos(th), 3);
        IN.push(m.info[4 * vi], m.info[4 * vi + 1], 0.8, 0);
        TG.push(...g);
        PH.push(m.phys[4 * vi] + L * s * 2.4, Math.cos(th) * r * 2.4, Math.sin(th) * r * 2.4, (j / SEG) * 2 * Math.PI * r * 2.4);
        EL.push(m.elem[4 * vi], m.elem[4 * vi + 1], m.elem[4 * vi + 2], m.elem[4 * vi + 3]);
        RN.push(u, m.run[2 * vi + 1]);
        CT.push(...c);
      }
    }
    for (let ri = 0; ri < RINGS; ri++) {
      for (let j = 0; j < SEG; j++) {
        const j1 = (j + 1) % SEG;
        const a0 = base + ri * SEG + j, a1 = base + ri * SEG + j1;
        const b0 = base + (ri + 1) * SEG + j, b1 = base + (ri + 1) * SEG + j1;
        ID.push(a0, a1, b0, a1, b1, b0);
      }
    }
  }

  const out: MeshData = {
    ...m,
    positions: new Float32Array(P),
    normals: new Float32Array(N),
    surf: new Float32Array(SU),
    info: new Float32Array(IN),
    tangents: new Float32Array(TG),
    phys: new Float32Array(PH),
    elem: new Float32Array(EL),
    run: new Float32Array(RN),
    centers: new Float32Array(CT),
    indices: new Uint32Array(ID),
    vertexCount: P.length / 3,
  };
  recomputeNormals(out);
  return out;
}
