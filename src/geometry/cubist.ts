import type { MeshData } from './moleculeMesh';

export interface CubistOptions {
  /** 0..1: how far each ring / functional group is turned away from the common viewpoint. */
  amount: number;
  seed: number;
}

function rnd(n: number, seed: number): number {
  const x = Math.sin(n * 127.1 + seed * 311.7 + 0.5) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Several viewpoints at once (opt-in artistic deformation of the DISPLAY mesh only).
 * Each ring or chemical group (`run.y`) is rotated slightly about its own center as if drawn
 * from a shifted viewpoint; atomic coordinates are never touched.
 */
export function cubistMesh(m: MeshData, opt: CubistOptions): MeshData {
  const a = Math.max(0, Math.min(1, opt.amount));
  if (a <= 0) return m;
  const n = m.vertexCount;

  interface Piece {
    id: number;
    c: [number, number, number];
    cnt: number;
    R: number[];
  }
  const pieces = new Map<number, Piece>();
  for (let i = 0; i < n; i++) {
    const id = Math.round(m.run[2 * i + 1]);
    let p = pieces.get(id);
    if (!p) {
      p = { id, c: [0, 0, 0], cnt: 0, R: [] };
      pieces.set(id, p);
    }
    p.c[0] += m.centers[3 * i];
    p.c[1] += m.centers[3 * i + 1];
    p.c[2] += m.centers[3 * i + 2];
    p.cnt++;
  }
  if (pieces.size === 0) return m;

  let idx = 0;
  for (const p of pieces.values()) {
    p.c = [p.c[0] / p.cnt, p.c[1] / p.cnt, p.c[2] / p.cnt];
    const u = rnd(idx * 3 + 1, opt.seed) * 2 - 1;
    const ph = rnd(idx * 3 + 2, opt.seed) * Math.PI * 2;
    const sq = Math.sqrt(Math.max(0, 1 - u * u));
    const ax = [sq * Math.cos(ph), sq * Math.sin(ph), u];
    const r = rnd(idx * 3 + 3, opt.seed) * 2 - 1;
    const ang = a * 0.45 * (r < 0 ? -1 : 1) * (0.5 + 0.5 * Math.abs(r));
    const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    const [x, y, z] = ax;
    p.R = [
      t * x * x + c, t * x * y - s * z, t * x * z + s * y,
      t * x * y + s * z, t * y * y + c, t * y * z - s * x,
      t * x * z - s * y, t * y * z + s * x, t * z * z + c,
    ];
    idx++;
  }

  const P = new Float32Array(m.positions);
  const C = new Float32Array(m.centers);
  const N = new Float32Array(m.normals);

  for (let i = 0; i < n; i++) {
    const id = Math.round(m.run[2 * i + 1]);
    const p = pieces.get(id);
    if (!p) continue;
    const R = p.R;
    for (const [src, dst] of [[m.positions, P], [m.centers, C]] as const) {
      const dx = src[3 * i] - p.c[0], dy = src[3 * i + 1] - p.c[1], dz = src[3 * i + 2] - p.c[2];
      dst[3 * i] = p.c[0] + R[0] * dx + R[1] * dy + R[2] * dz;
      dst[3 * i + 1] = p.c[1] + R[3] * dx + R[4] * dy + R[5] * dz;
      dst[3 * i + 2] = p.c[2] + R[6] * dx + R[7] * dy + R[8] * dz;
    }
    const nx = m.normals[3 * i], ny = m.normals[3 * i + 1], nz = m.normals[3 * i + 2];
    N[3 * i] = R[0] * nx + R[1] * ny + R[2] * nz;
    N[3 * i + 1] = R[3] * nx + R[4] * ny + R[5] * nz;
    N[3 * i + 2] = R[6] * nx + R[7] * ny + R[8] * nz;
  }

  return { ...m, positions: P, centers: C, normals: N };
}
