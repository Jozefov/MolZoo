/**
 * Shareable `.molzoo.json` Scene Recipes & Multi-File Ligand Docking Overlay.
 *
 * A `.molzoo.json` recipe captures the exact visual composition of any Small Molecule, Protein,
 * DNA/RNA, or Mixed-Style Biomolecular Complex: source (PDB ID, UniProt ID, PubChem CID,
 * bundled sample ID, or embedded structure text), global style, per-entity independent styles,
 * color schemes, visibility toggles, palettes, representation, lighting, and camera pose.
 */
import type { Representation } from '../geometry/moleculeMesh';
import type { MacroColorScheme, EntityRenderConfig, CameraState } from '../renderer/renderer';
import type { Molecule } from '../model/molecule';
import type { Modality } from '../model/biomolecule';

export interface MolZooSceneRecipe {
  format: 'molzoo-scene' | 'molart-scene';
  version: 1;
  savedAt: string;
  name: string;
  modality: Modality;
  source: {
    sampleId?: string;
    bioSampleId?: string;
    pdbId?: string;
    bioAssembly?: boolean;
    uniprotId?: string;
    pubchemCid?: number;
    fileName?: string;
    embeddedText?: string;
  };
  global: {
    style: string;
    representation: Representation;
    colorScheme: MacroColorScheme;
    artMode: boolean;
    showHydrogens: boolean;
    seed: number;
    deform: number;
    colors?: Record<string, [string, string]>;
  };
  entities: Record<string, {
    style?: string;
    representation?: Representation;
    colorScheme?: MacroColorScheme;
    visible?: boolean;
    art?: boolean;
    colors?: [string, string];
  }>;
  camera?: CameraState;
}

export function isSceneRecipeJson(text: string): boolean {
  try {
    const obj = JSON.parse(text) as { format?: string };
    return !!obj && (obj.format === 'molzoo-scene' || obj.format === 'molart-scene');
  } catch {
    return false;
  }
}

export function parseSceneRecipe(text: string): MolZooSceneRecipe {
  const obj = JSON.parse(text) as Partial<MolZooSceneRecipe>;
  if (!obj || (obj.format !== 'molzoo-scene' && obj.format !== 'molart-scene') || !obj.global || !obj.source) {
    throw new Error('Invalid .molzoo.json scene recipe.');
  }
  return obj as MolZooSceneRecipe;
}

/**
 * Append a docked small-molecule ligand (`ligandMol`) as a brand-new independently stylable
 * `'ligand'` entity onto an already-loaded macromolecule (`hostMol`), preserving host coordinates
 * 100% immutably! Returns a fresh combined `Molecule`.
 */
export function mergeDockedLigand(host: Molecule, ligand: Molecule, ligandLabel?: string): Molecule {
  const hostBio = host.bio;
  if (!hostBio) return ligand;

  const nHost = host.atoms.length;
  const nLig = ligand.atoms.length;
  const coords = new Float64Array((nHost + nLig) * 3);
  coords.set(host.coords, 0);
  coords.set(ligand.coords, nHost * 3);

  const newEntIdx = hostBio.entities.length;
  const cleanId = (ligandLabel || ligand.id || 'LIG')
    .replace(/\.[^.]+$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .slice(0, 14) || 'LIG';
  const entId = hostBio.entities.some((e) => e.id === cleanId) ? `${cleanId}_${newEntIdx}` : cleanId;

  const newResIdx = hostBio.residues.length;
  const ligAtomIndices: number[] = [];
  const atoms = [...host.atoms];
  for (let i = 0; i < nLig; i++) {
    const la = ligand.atoms[i];
    const gi = nHost + i;
    ligAtomIndices.push(gi);
    atoms.push(
      Object.freeze({
        ...la,
        index: gi,
        componentIndex: newEntIdx,
        componentId: entId,
        t: newResIdx,
      }),
    );
  }

  const bonds = [...host.bonds];
  const ligBondIndices: number[] = [];
  for (const lb of ligand.bonds) {
    const bi = bonds.length;
    ligBondIndices.push(bi);
    bonds.push(
      Object.freeze({
        ...lb,
        index: bi,
        a: nHost + lb.a,
        b: nHost + lb.b,
        componentIndex: newEntIdx,
      }),
    );
  }

  const rings = [...host.rings];
  for (const lr of ligand.rings) {
    rings.push(
      Object.freeze({
        ...lr,
        index: rings.length,
        atoms: Object.freeze(lr.atoms.map((a) => nHost + a)),
        componentIndex: newEntIdx,
      }),
    );
  }

  const newRes = Object.freeze({
    index: newResIdx,
    chainIndex: newEntIdx,
    chainId: entId,
    seqId: 1,
    insCode: '',
    compId: cleanId.slice(0, 3).toUpperCase(),
    oneLetter: 'X',
    entityKind: 'ligand' as const,
    ss: 'coil' as const,
    atomIndices: Object.freeze(ligAtomIndices),
    caIdx: -1,
    nIdx: -1,
    cIdx: -1,
    oIdx: -1,
    pIdx: -1,
    c4pIdx: -1,
    c1pIdx: -1,
    baseAnchorIdx: -1,
    isPurine: false,
    isModified: false,
    baseNormal: Object.freeze([0, 0, 1] as const),
    bFactor: 50,
    hydrophobicity: 0,
  });

  const newEnt = Object.freeze({
    index: newEntIdx,
    id: entId,
    label: `Docked ${cleanId}`,
    description: `${ligand.formula} (${Math.round(ligand.molecularWeight)} Da)`,
    kind: 'ligand' as const,
    chainId: entId,
    residueIndices: Object.freeze([newResIdx]),
    atomIndices: Object.freeze(ligAtomIndices),
    heavyCount: ligand.heavyAtomCount,
    isBufferArtifact: false,
  });

  const entities = Object.freeze([...hostBio.entities, newEnt]);
  const residues = Object.freeze([...hostBio.residues, newRes]);
  const components = Object.freeze([
    ...host.components,
    Object.freeze({
      index: newEntIdx,
      id: entId,
      atomIndices: Object.freeze(ligAtomIndices),
      bondIndices: Object.freeze(ligBondIndices),
      heavyCount: ligand.heavyAtomCount,
      formula: ligand.formula,
    }),
  ]);

  const atomResidue = new Int32Array(nHost + nLig);
  atomResidue.set(hostBio.atomResidue, 0);
  atomResidue.fill(newResIdx, nHost);

  const atomBFactor = new Float32Array(nHost + nLig);
  atomBFactor.set(hostBio.atomBFactor, 0);
  atomBFactor.fill(50, nHost);

  return Object.freeze({
    ...host,
    id: `${host.id} + ${cleanId}`,
    coords,
    atoms: Object.freeze(atoms),
    bonds: Object.freeze(bonds),
    rings: Object.freeze(rings),
    components,
    heavyAtomCount: host.heavyAtomCount + ligand.heavyAtomCount,
    molecularWeight: host.molecularWeight + ligand.molecularWeight,
    bio: Object.freeze({
      ...hostBio,
      modality: 'complex' as const,
      entities,
      residues,
      atomResidue,
      atomBFactor,
      summary: {
        ...hostBio.summary,
        ligands: hostBio.summary.ligands + 1,
      },
    }),
  });
}

export function serializeEntityConfigs(
  map: Record<string, EntityRenderConfig>,
  rgbToHexFn: (c: readonly number[]) => string,
): MolZooSceneRecipe['entities'] {
  const out: MolZooSceneRecipe['entities'] = {};
  for (const [id, cfg] of Object.entries(map)) {
    out[id] = {
      ...(cfg.style ? { style: cfg.style.id } : {}),
      ...(cfg.representation ? { representation: cfg.representation } : {}),
      ...(cfg.colorScheme ? { colorScheme: cfg.colorScheme } : {}),
      ...(typeof cfg.visible === 'boolean' ? { visible: cfg.visible } : {}),
      ...(typeof cfg.art === 'boolean' ? { art: cfg.art } : {}),
      ...(cfg.colors ? { colors: [rgbToHexFn(cfg.colors[0]), rgbToHexFn(cfg.colors[1])] } : {}),
    };
  }
  return out;
}
