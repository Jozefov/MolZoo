import type { Molecule } from '../model/molecule';

export interface ViewFrame {
  centre: [number, number, number];
  /** Principal axes (unit, right-handed): x = longest extent, y = second, z = view direction. */
  axes: [[number, number, number], [number, number, number], [number, number, number]];
  radius: number;
  /** Half extents along the principal axes (with padding). */
  extent: [number, number, number];
}

/** Principal-axis frame of a molecule or biomolecular complex (excludes waters/buffers by default). */
export function principalFrame(m: Molecule, componentIds?: string[]): ViewFrame {
  let sel = componentIds && componentIds.length
    ? m.atoms.filter((a) => componentIds.includes(a.componentId))
    : m.bio
      ? m.atoms.filter((a) => {
          const ei = m.bio!.atomEntity[a.index];
          const ent = ei >= 0 ? m.bio!.entities[ei] : null;
          return !ent || (ent.kind !== 'water' && !ent.isBufferArtifact);
        })
      : [...m.atoms];
  const heavy = sel.filter((a) => a.isHeavy);
  if (heavy.length >= 2) sel = heavy;
  if (sel.length === 0) sel = [...m.atoms];

  const pts = sel.map((a) => [m.coords[3 * a.index], m.coords[3 * a.index + 1], m.coords[3 * a.index + 2]]);
  const n = pts.length;
  const c = [0, 0, 0];
  for (const p of pts) for (let i = 0; i < 3; i++) c[i] += p[i] / n;

  const C = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of pts) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) C[i][j] += ((p[i] - c[i]) * (p[j] - c[j])) / n;
    }
  }
  const { vectors } = jacobiEigen(C);
  const fix = (v: number[]) => {
    let k = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(v[i]) > Math.abs(v[k])) k = i;
    return v[k] < 0 ? v.map((x) => -x) : v;
  };
  const ax = fix(vectors[0]);
  const ay = fix(vectors[1]);
  const az = [ax[1] * ay[2] - ax[2] * ay[1], ax[2] * ay[0] - ax[0] * ay[2], ax[0] * ay[1] - ax[1] * ay[0]];

  const axesArr = [ax, ay, az];
  const minP = [Infinity, Infinity, Infinity];
  const maxP = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) {
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    for (let i = 0; i < 3; i++) {
      const pr = axesArr[i][0] * d[0] + axesArr[i][1] * d[1] + axesArr[i][2] * d[2];
      if (pr < minP[i]) minP[i] = pr;
      if (pr > maxP[i]) maxP[i] = pr;
    }
  }
  // Center on the exact principal bounding-box midpoint so asymmetric folds sit dead-center on screen!
  const mid = [0.5 * (minP[0] + maxP[0]), 0.5 * (minP[1] + maxP[1]), 0.5 * (minP[2] + maxP[2])];
  const centre: [number, number, number] = [
    c[0] + ax[0] * mid[0] + ay[0] * mid[1] + az[0] * mid[2],
    c[1] + ax[1] * mid[0] + ay[1] * mid[1] + az[1] * mid[2],
    c[2] + ax[2] * mid[0] + ay[2] * mid[1] + az[2] * mid[2],
  ];
  let radius = 0;
  for (const p of pts) {
    radius = Math.max(radius, Math.hypot(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]));
  }
  const ext = [0.5 * (maxP[0] - minP[0]), 0.5 * (maxP[1] - minP[1]), 0.5 * (maxP[2] - minP[2])];
  const pad = Math.max(1.75, radius * 0.14);
  return {
    centre,
    axes: [ax, ay, az] as ViewFrame['axes'],
    radius: radius + pad,
    extent: ext.map((e) => Math.max(1.2, e + pad)) as [number, number, number],
  };
}

/** Symmetric 3x3 eigen-decomposition; eigenvectors sorted by descending eigenvalue. */
function jacobiEigen(A: number[][]): { values: number[]; vectors: number[][] } {
  const a = A.map((r) => [...r]);
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += a[i][j] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++) {
      for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < 3; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < 3; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return { values: order.map((i) => a[i][i]), vectors: order.map((i) => [v[0][i], v[1][i], v[2][i]]) };
}
