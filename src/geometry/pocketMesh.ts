/**
 * Binding Pocket & Non-Covalent Interaction Geometry Engine.
 *
 * Renders an independently stylable Binding Pocket entity (`kind === 'pocket'`):
 *   - Clean ball-and-stick / licorice sidechains for every contacting residue within 4.5 A of a ligand
 *   - Crisp 3D dashed interaction rods for H-bonds, salt bridges, halogen bonds, and metal coordination
 *
 * Atomic coordinates are strictly read-only.
 */
import type { Molecule } from '../model/molecule';
import type { BindingPocket } from '../model/biomolecule';
import { buildMoleculeMesh, MeshData } from './moleculeMesh';
import { mergeMeshData } from './proteinRibbon';

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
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

/** Extract a clean sub-Molecule containing only the requested atom indices & internal bonds. */
export function extractSubMolecule(
  mol: Molecule,
  atomIndices: readonly number[],
  componentIndexOverride: number,
  componentIdOverride: string,
): Molecule {
  const remap = new Map<number, number>();
  const coords = new Float64Array(atomIndices.length * 3);
  const atoms = atomIndices.map((origIdx, ni) => {
    remap.set(origIdx, ni);
    coords[3 * ni] = mol.coords[3 * origIdx];
    coords[3 * ni + 1] = mol.coords[3 * origIdx + 1];
    coords[3 * ni + 2] = mol.coords[3 * origIdx + 2];
    const a = mol.atoms[origIdx];
    return { ...a, index: ni, componentIndex: componentIndexOverride, componentId: componentIdOverride };
  });

  const bonds = [];
  for (const b of mol.bonds) {
    const na = remap.get(b.a);
    const nb = remap.get(b.b);
    if (na !== undefined && nb !== undefined) {
      bonds.push({ ...b, index: bonds.length, a: na, b: nb, componentIndex: componentIndexOverride });
    }
  }

  const rings = [];
  for (const r of mol.rings) {
    const mapped = r.atoms.map((ai) => remap.get(ai));
    if (mapped.every((x) => x !== undefined)) {
      rings.push({
        ...r,
        index: rings.length,
        atoms: mapped as number[],
        componentIndex: componentIndexOverride,
      });
    }
  }

  return {
    ...mol,
    coords,
    atoms,
    bonds,
    rings,
    components: [{
      index: componentIndexOverride,
      id: componentIdOverride,
      atomIndices: atoms.map((a) => a.index),
      bondIndices: bonds.map((b) => b.index),
      heavyCount: atoms.filter((a) => a.isHeavy).length,
      formula: mol.formula,
    }],
  };
}

/** Build crisp 3D dashed interaction rods for H-bonds, salt bridges, halogen bonds, and metal coordination. */
export function buildContactDashes(mol: Molecule, pocket: BindingPocket, entityIndex: number): MeshData {
  if (pocket.contacts.length === 0) return mergeMeshData([]);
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
  const segs = 7;

  for (let ci = 0; ci < pocket.contacts.length; ci++) {
    const c = pocket.contacts[ci];
    const pA = posOf(c.atomA);
    const pB = posOf(c.atomB);
    const d = sub(pB, pA);
    const L = len(d);
    if (L < 0.4) continue;
    const ax = norm(d);
    const ref: V = Math.abs(ax[1]) < 0.85 ? [0, 1, 0] : [1, 0, 0];
    const b1 = norm(cross(ref, ax));
    const b2 = norm(cross(ax, b1));

    const rDash = c.kind === 'metal' ? 0.145 : 0.115;
    const nDashes = Math.max(3, Math.round(L / 0.55));
    const ssCode = c.kind === 'metal' ? 2 : 1;

    for (let k = 0; k < nDashes; k++) {
      const t0 = (k + 0.18) / nDashes;
      const t1 = (k + 0.78) / nDashes;
      const d0 = add(mul(pA, 1 - t0), mul(pB, t0));
      const d1 = add(mul(pA, 1 - t1), mul(pB, t1));
      const mid = mul(add(d0, d1), 0.5);
      const base = POS.length / 3;
      for (let end = 0; end < 2; end++) {
        const cc = end === 0 ? d0 : d1;
        for (let j = 0; j <= segs; j++) {
          const ang = (j / segs) * Math.PI * 2;
          const n = norm(add(mul(b1, Math.cos(ang)), mul(b2, Math.sin(ang))));
          const p = add(cc, mul(n, rDash));
          POS.push(p[0], p[1], p[2]);
          NRM.push(n[0], n[1], n[2]);
          TAN.push(ax[0], ax[1], ax[2]);
          CTR.push(mid[0], mid[1], mid[2]);
          SURF.push(k / nDashes, j / segs, end, ssCode);
          INFO.push(entityIndex, ci, 0, 0);
          ELEM.push(0.5, 4, c.kind === 'salt' ? 1 : 0.5, 0);
          RUN.push(end, ci);
          PHYS.push(0.1, 0.9, 0, 1);
        }
      }
      const stride = segs + 1;
      for (let j = 0; j < segs; j++) {
        IDX.push(base + j, base + stride + j, base + stride + j + 1, base + j, base + stride + j + 1, base + j + 1);
      }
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

/** Build the complete Binding Pocket mesh (contacting sidechains + non-covalent contact dashes). */
export function buildPocketMesh(
  mol: Molecule,
  pocket: BindingPocket,
  entityIndex: number,
  options: { showHydrogens?: boolean; showContacts?: boolean; frameAxes?: [[number, number, number], [number, number, number], [number, number, number]] } = {},
): MeshData {
  const subMol = extractSubMolecule(mol, pocket.atomIndices, entityIndex, pocket.id);
  const sticks = buildMoleculeMesh(subMol, {
    representation: 'ball-stick',
    showHydrogens: options.showHydrogens ?? false,
    atomScale: 0.84,
    bondScale: 1.16,
    frameAxes: options.frameAxes,
  });
  // Ensure `info.x` carries exact entityIndex
  for (let i = 0; i < sticks.vertexCount; i++) sticks.info[4 * i] = entityIndex;
  if (options.showContacts === false) return sticks;
  const dashes = buildContactDashes(mol, pocket, entityIndex);
  return mergeMeshData([sticks, dashes]);
}
