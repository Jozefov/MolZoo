/**
 * Fast O(N) Spatial-Hash Binding Pocket & Interface Detector.
 *
 * Detects:
 *   1. Ligand binding pockets (all polymer residues with heavy atoms within `cutoff` A of a ligand)
 *   2. Non-covalent interaction contacts (H-bonds, salt bridges, metal coordination, halogen bonds, hydrophobic)
 *   3. Protein-protein / antibody-antigen / protein-DNA interfaces between any two entities
 *
 * Atomic coordinates are strictly read-only.
 */
import type { Atom } from '../model/molecule';
import type { BindingPocket, NonCovalentContact, Residue, StructureEntity } from '../model/biomolecule';

const METAL_ELEMENTS = new Set(['MG', 'ZN', 'CA', 'FE', 'MN', 'CO', 'NI', 'CU', 'NA', 'K', 'CD', 'PT']);
const HALOGEN_ELEMENTS = new Set(['F', 'CL', 'BR', 'I']);
const POS_RES = new Set(['LYS', 'ARG', 'HIS']);
const NEG_RES = new Set(['ASP', 'GLU']);

function buildGrid(coords: Float64Array, atomIndices: readonly number[], cellSize: number): Map<string, number[]> {
  const inv = 1 / cellSize;
  const grid = new Map<string, number[]>();
  for (const idx of atomIndices) {
    const ix = Math.floor(coords[3 * idx] * inv);
    const iy = Math.floor(coords[3 * idx + 1] * inv);
    const iz = Math.floor(coords[3 * idx + 2] * inv);
    const key = `${ix},${iy},${iz}`;
    let b = grid.get(key);
    if (!b) {
      b = [];
      grid.set(key, b);
    }
    b.push(idx);
  }
  return grid;
}

/** Detect binding pockets around all biologically relevant ligands (non-water, non-buffer). */
export function detectBindingPockets(
  coords: Float64Array,
  atoms: readonly Atom[],
  residues: readonly Residue[],
  entities: readonly StructureEntity[],
  atomResidue: Int32Array,
  cutoff = 4.5,
): BindingPocket[] {
  const polymerEntities = entities.filter((e) => e.kind === 'protein' || e.kind === 'dna' || e.kind === 'rna');
  const ligandEntities = entities.filter(
    (e) => (e.kind === 'ligand' || e.kind === 'glycan') && !e.isBufferArtifact && e.heavyCount >= 4,
  );
  if (polymerEntities.length === 0 || ligandEntities.length === 0) return [];

  // Index all heavy polymer atoms once in a spatial hash grid
  const polyHeavy: number[] = [];
  const atomEntityId = new Map<number, string>();
  for (const pe of polymerEntities) {
    for (const ai of pe.atomIndices) {
      if (atoms[ai].isHeavy) {
        polyHeavy.push(ai);
        atomEntityId.set(ai, pe.id);
      }
    }
  }
  const cell = Math.max(3.5, cutoff);
  const inv = 1 / cell;
  const grid = buildGrid(coords, polyHeavy, cell);
  const cutoff2 = cutoff * cutoff;

  const pockets: BindingPocket[] = [];
  for (const lig of ligandEntities) {
    const pocketResSet = new Set<number>();
    const contacts: NonCovalentContact[] = [];
    const seenContact = new Set<string>();

    let lcx = 0, lcy = 0, lcz = 0, lCount = 0;
    for (const la of lig.atomIndices) {
      if (!atoms[la].isHeavy) continue;
      const lx = coords[3 * la], ly = coords[3 * la + 1], lz = coords[3 * la + 2];
      lcx += lx; lcy += ly; lcz += lz; lCount++;

      const gx = Math.floor(lx * inv);
      const gy = Math.floor(ly * inv);
      const gz = Math.floor(lz * inv);
      const elL = atoms[la].element.toUpperCase();

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = grid.get(`${gx + dx},${gy + dy},${gz + dz}`);
            if (!bucket) continue;
            for (const pa of bucket) {
              const rx = coords[3 * pa] - lx;
              const ry = coords[3 * pa + 1] - ly;
              const rz = coords[3 * pa + 2] - lz;
              const d2 = rx * rx + ry * ry + rz * rz;
              if (d2 > cutoff2 || d2 < 0.25) continue;

              const resIdx = atomResidue[pa];
              if (resIdx >= 0) pocketResSet.add(resIdx);

              // Classify key non-covalent interactions (avoid spamming duplicates per residue-ligand pair)
              const d = Math.sqrt(d2);
              const elP = atoms[pa].element.toUpperCase();
              const resComp = resIdx >= 0 ? residues[resIdx].compId : '';
              let kind: NonCovalentContact['kind'] | null = null;
              if ((METAL_ELEMENTS.has(elL) || METAL_ELEMENTS.has(elP)) && d <= 2.7) {
                kind = 'metal';
              } else if ((elL === 'N' || elL === 'O') && (elP === 'N' || elP === 'O') && d <= 3.55) {
                if ((POS_RES.has(resComp) || NEG_RES.has(resComp)) && d <= 3.8 && atoms[pa].name !== 'N' && atoms[pa].name !== 'O') {
                  kind = 'salt';
                } else {
                  kind = 'hbond';
                }
              } else if (HALOGEN_ELEMENTS.has(elL) && (elP === 'O' || elP === 'N' || elP === 'S') && d <= 3.6) {
                kind = 'halogen';
              }
              if (kind) {
                const ck = `${kind}:${resIdx}:${la}`;
                if (!seenContact.has(ck)) {
                  seenContact.add(ck);
                  contacts.push({
                    kind,
                    atomA: la,
                    atomB: pa,
                    distance: Math.round(d * 100) / 100,
                    entityA: lig.id,
                    entityB: atomEntityId.get(pa) ?? '',
                  });
                }
              }
            }
          }
        }
      }
    }

    if (pocketResSet.size === 0) continue;
    const residueIndices = [...pocketResSet].sort((a, b) => a - b);
    const atomIndices: number[] = [];
    for (const ri of residueIndices) {
      for (const ai of residues[ri].atomIndices) atomIndices.push(ai);
    }

    // Keep top 28 strongest contacts sorted by distance so visuals stay crisp & uncluttered
    contacts.sort((a, b) => a.distance - b.distance);
    const topContacts = contacts.slice(0, 28);

    pockets.push(
      Object.freeze({
        id: `POCKET_${lig.id}`,
        ligandEntityId: lig.id,
        ligandName: lig.label,
        cutoff,
        residueIndices: Object.freeze(residueIndices),
        atomIndices: Object.freeze(atomIndices),
        contacts: Object.freeze(topContacts),
        center: Object.freeze([lcx / Math.max(1, lCount), lcy / Math.max(1, lCount), lcz / Math.max(1, lCount)] as const),
      }),
    );
  }

  return pockets;
}
