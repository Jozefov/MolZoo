/**
 * Rubber-hose Cartoon face anchors for small molecules.
 * Picks well-spaced heavy atoms (preferring heteroatoms and ring anchors facing the default view)
 * and builds the `aFace` vertex attribute consumed by `toonStyle`.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export interface FacePlan {
  headAtoms: Map<number, number>;
  pickedAtoms: Set<number>;
}

/** Pick up to ~5 well-spaced atoms to become cartoon character heads (display only). */
export function planFaces(mol: Molecule, viewDir: [number, number, number]): FacePlan {
  const heavy = mol.atoms.filter((a) => a.isHeavy);
  const candidates = (heavy.length ? heavy : [...mol.atoms]).slice();
  // Prefer heteroatoms and front-most atoms along viewDir
  candidates.sort((a, b) => {
    const za = mol.coords[3 * a.index] * viewDir[0] + mol.coords[3 * a.index + 1] * viewDir[1] + mol.coords[3 * a.index + 2] * viewDir[2];
    const zb = mol.coords[3 * b.index] * viewDir[0] + mol.coords[3 * b.index + 1] * viewDir[1] + mol.coords[3 * b.index + 2] * viewDir[2];
    const scoreA = za + (a.role === 'hetero' ? 1.8 : a.inRing ? 0.6 : 0);
    const scoreB = zb + (b.role === 'hetero' ? 1.8 : b.inRing ? 0.6 : 0);
    return scoreB - scoreA;
  });

  const picked: number[] = [];
  const headAtoms = new Map<number, number>();
  const minDist = 3.2;
  const maxHeads = Math.max(1, Math.min(5, Math.ceil(candidates.length / 8)));

  for (const a of candidates) {
    if (picked.length >= maxHeads) break;
    const ax = mol.coords[3 * a.index], ay = mol.coords[3 * a.index + 1], az = mol.coords[3 * a.index + 2];
    if (picked.some((p) => Math.hypot(mol.coords[3 * p] - ax, mol.coords[3 * p + 1] - ay, mol.coords[3 * p + 2] - az) < minDist)) {
      continue;
    }
    picked.push(a.index);
    headAtoms.set(a.index, 1.85);
  }
  return { headAtoms, pickedAtoms: new Set(picked) };
}

/**
 * Populate `aFace` (vec4 per vertex):
 *   x = centre arc (phys.x) of the face
 *   y = side * face radius (0 = no face on this vertex)
 *   z = up-axis code (+2 = +phys.y is up)
 *   w = roleKind (0/1/2) + deterministic per-atom random fraction in [0, 0.99)
 */
export function buildFaceAttribute(m: MeshData, mol: Molecule, pickedAtoms: Set<number>): Float32Array {
  const n = m.vertexCount;
  const attr = new Float32Array(n * 4);
  // Compute average phys.x for each picked atom's sphere vertices
  const sumX = new Map<number, number>();
  const cntX = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const atomId = Math.round(m.info[4 * i + 1]);
    if (!pickedAtoms.has(atomId)) continue;
    // Sphere vertices have constant t == atom.t
    const atom = mol.atoms[atomId];
    if (!atom || Math.abs(m.surf[4 * i] - atom.t) > 1e-3) continue;
    sumX.set(atomId, (sumX.get(atomId) ?? 0) + m.phys[4 * i]);
    cntX.set(atomId, (cntX.get(atomId) ?? 0) + 1);
  }

  for (let i = 0; i < n; i++) {
    const atomId = Math.round(m.info[4 * i + 1]);
    const atom = mol.atoms[atomId];
    const kind = atom ? ROLE_CODE[atom.role] : 0;
    const h = 0.01 + 0.97 * hash(atomId * 13.7 + (atom?.componentIndex ?? 0) * 5.3);
    const hasFace = atom && pickedAtoms.has(atomId) && Math.abs(m.surf[4 * i] - atom.t) < 1e-3;
    if (hasFace) {
      const cx = (sumX.get(atomId) ?? 0) / Math.max(1, cntX.get(atomId) ?? 1);
      const radius = Math.max(0.75, m.phys[4 * i + 2] * 0.42);
      attr[4 * i] = cx;
      attr[4 * i + 1] = radius; // positive = front hemisphere (faceY > 0)
      attr[4 * i + 2] = 2;      // +phys.y is up
      attr[4 * i + 3] = Math.max(1, kind) + h;
    } else {
      attr[4 * i] = 0;
      attr[4 * i + 1] = 0;
      attr[4 * i + 2] = 2;
      attr[4 * i + 3] = kind + h;
    }
  }
  return attr;
}
