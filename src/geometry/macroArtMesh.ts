/**
 * Macromolecular Sculptural & Artist Geometry Bridge (`macroArtMesh.ts`).
 *
 * Bridges Proteins, Enzymes, DNA, RNA, Ligands, and Binding Pockets cleanly into all 47 MolZoo
 * styles while preserving sub-Angstrom alignment inside multi-entity complexes and keeping
 * `mol.coords` strictly immutable:
 *   - Polymer entities (`protein`, `dna`, `rna`) render via native Richardson Protein Ribbons,
 *     Nucleic Base-Pair Ladders, Adaptive Molecular Surfaces, and scale-normalized 3D sculptural
 *     proxies so every motif (fur, mushrooms, butterflies, orangutan, clownfish, bamboo steamers,
 *     meatballs, cherry jars, folk blossoms, 3D storybook house/bow/figures, Dali watches, Hokusai
 *     waves, Basquiat crowns, Mondrian orthogonal blocks) is proportioned organically to the fold!
 *   - Non-polymer `ligand` / `glycan` / `ion` entities run our exact full-detail small-molecule
 *     engines on their extracted sub-molecule!
 *   - `pocket` entities run `buildPocketMesh` (contacting sidechains + H-bond/salt/metal dashes)!
 */
import type { ArtStyle } from '../art/types';
import type { Molecule, Atom, Bond, Ring } from '../model/molecule';
import type { StructureEntity } from '../model/biomolecule';
import { buildMoleculeMesh, flatten, MeshData, Representation } from './moleculeMesh';
import { buildProteinRibbon, mergeMeshData } from './proteinRibbon';
import { buildNucleicMesh } from './nucleicMesh';
import { buildMacroSurface } from './macroSurface';
import { buildPocketMesh, extractSubMolecule } from './pocketMesh';
import { principalFrame } from './frame';
import { extractMacroMotifs } from './macroMotifs';
import {
  buildMacroDimSum,
  buildMacroSpaghetti,
  buildMacroKompot,
  buildMacroSlovakFolk,
  buildMacroCicmany,
  buildMacroMondrian,
  buildMacroBalloon,
} from './macroNativeFoodFolkCraft';
import {
  buildMacroFur,
  buildMacroFrosted,
  buildMacroCrystal,
  buildMacroSoapBubble,
  buildMacroGlass,
  buildMacroCeramic,
  buildMacroCoral,
  buildMacroBotanical,
  buildMacroPainterNative,
  buildMacroElastic,
} from './macroNativeArtistsNature';
import { buildFurMesh } from './furMesh';
import { buildCoralMesh } from './coralMesh';
import { buildOrigamiMesh, buildMacroOrigami } from './origamiMesh';
import { buildWoodMesh, buildMacroWood } from './woodMesh';
import { buildBalloonMesh } from './balloonMesh';
import { buildTerrariumMesh } from './terrariumMesh';
import { buildBotanicalMesh } from './botanicalMesh';
import { buildIceMesh } from './iceMesh';
import { buildClayMesh, buildMacroClay } from './clayMesh';
import { buildSlovakFolkMesh } from './slovakFolkMesh';
import { buildCicmanyMesh } from './cicmanyMesh';
import { buildKompotMesh } from './kompotMesh';
import { buildBorneoMesh } from './borneoMesh';
import { buildDimSumMesh } from './dimsumMesh';
import { buildSpaghettiMesh } from './spaghettiMesh';
import { buildChildrenMesh } from './childrenMesh';
import { buildChristmasMesh, buildHalloweenMesh, buildValentineMesh, buildEasterMesh } from './holidayMesh';
import { buildMacroChristmas, buildMacroHalloween, buildMacroValentine, buildMacroEaster } from './macroNativeHolidays';
import { appendPainterArt } from './painterArtMesh';
import { cubistMesh } from './cubist';
import { meltMesh } from './dali';
import { splatterMesh } from './splatter';
import { buildFlowRibbon } from './flowRibbon';
import { buildAbstractMesh } from './abstractMesh';
import { appendToonProps, buildFaceAttribute, planFaces } from './faces';
import { buildSurface } from './surface';
import { elementInfo } from '../model/elements';

type V = [number, number, number];

export interface MacroMeshBuildContext {
  rep: Representation;
  artOn: boolean;
  showH: boolean;
  seed: number;
  deform: number;
  withFaces: boolean;
  frameAxes: [[number, number, number], [number, number, number], [number, number, number]];
  frameCentre: [number, number, number];
  frameRadius: number;
}

/** Shift & scale a MeshData's positions & centers (in-place on fresh arrays) and stamp owning entity index. */
function transformMesh(
  mesh: MeshData,
  origin: V,
  scale: number,
  entityIndex?: number,
): MeshData {
  if (mesh.vertexCount === 0) return mesh;
  const P = new Float32Array(mesh.positions);
  const C = new Float32Array(mesh.centers);
  const I = new Float32Array(mesh.info);
  for (let i = 0; i < mesh.vertexCount; i++) {
    P[3 * i] = origin[0] + P[3 * i] * scale;
    P[3 * i + 1] = origin[1] + P[3 * i + 1] * scale;
    P[3 * i + 2] = origin[2] + P[3 * i + 2] * scale;
    C[3 * i] = origin[0] + C[3 * i] * scale;
    C[3 * i + 1] = origin[1] + C[3 * i + 1] * scale;
    C[3 * i + 2] = origin[2] + C[3 * i + 2] * scale;
    if (entityIndex !== undefined) I[4 * i] = entityIndex;
  }
  return { ...mesh, positions: P, centers: C, info: I };
}

/**
 * Construct a compact, scale-normalized read-only proxy `Molecule` over one or more polymer
 * entities (`protein`, `dna`, `rna`) so all 3D sculptural builders (Dim Sum, Spaghetti, Kompot,
 * Children Drawing, Borneo Burn, Coral Reef, Forest Moss, Fur, Origami, Balloon, Folk, Artists)
 * produce organically proportioned 3D art that matches the exact protein fold or DNA/RNA helix!
 */
function buildPolymerProxy(
  mol: Molecule,
  entities: readonly StructureEntity[],
  targetRadius = 9.0,
): { proxy: Molecule; ctr: V; scale: number; invScale: number } {
  const bio = mol.bio!;
  const posOf = (ai: number): V => [mol.coords[3 * ai], mol.coords[3 * ai + 1], mol.coords[3 * ai + 2]];

  // Collect ordered backbone landmark points per entity (with adaptive stride so huge proteins stay crisp ~50-95 nodes!)
  const totalRes = entities.reduce((s, e) => s + e.residueIndices.length, 0);
  const protStride = Math.max(1, Math.min(6, Math.round(totalRes / 70)));
  const naStride = Math.max(1, Math.min(3, Math.round(totalRes / 60)));

  interface NodeSpec {
    pos: V;
    el: string;
    role: 'chain' | 'ring' | 'hetero';
    entIdx: number;
    resIdx: number;
    isBase?: boolean;
  }
  const nodes: NodeSpec[] = [];
  const rawBonds: [number, number][] = [];
  const baseNodes: { nodeIdx: number; pos: V; entIdx: number; one: string }[] = [];

  for (const ent of entities) {
    const rList = ent.residueIndices;
    if (ent.kind === 'protein') {
      const caRes = rList.filter((ri) => bio.residues[ri].caIdx >= 0);
      let prevNode = -1;
      let prevPos: V | null = null;
      for (let i = 0; i < caRes.length; i += protStride) {
        const ri = caRes[i];
        const r = bio.residues[ri];
        const p = posOf(r.caIdx);
        const isBreak = prevPos !== null && Math.hypot(p[0] - prevPos[0], p[1] - prevPos[1], p[2] - prevPos[2]) > 4.8 * protStride;
        const ni = nodes.length;
        const el = r.ss === 'helix' ? 'O' : r.ss === 'sheet' ? 'N' : 'C';
        const role = r.ss === 'helix' ? 'ring' : r.ss === 'sheet' ? 'hetero' : 'chain';
        nodes.push({ pos: p, el, role, entIdx: ent.index, resIdx: ri });
        if (prevNode >= 0 && !isBreak) rawBonds.push([prevNode, ni]);
        prevNode = ni;
        prevPos = p;
      }
      // Always include final residue if skipped by stride
      if (caRes.length >= 2 && (caRes.length - 1) % protStride !== 0) {
        const ri = caRes[caRes.length - 1];
        const r = bio.residues[ri];
        const p = posOf(r.caIdx);
        const ni = nodes.length;
        nodes.push({ pos: p, el: 'C', role: 'chain', entIdx: ent.index, resIdx: ri });
        if (prevNode >= 0 && prevPos && Math.hypot(p[0] - prevPos[0], p[1] - prevPos[1], p[2] - prevPos[2]) < 4.8 * protStride) {
          rawBonds.push([prevNode, ni]);
        }
      }
    } else if (ent.kind === 'dna' || ent.kind === 'rna') {
      const naRes = rList.filter((ri) => bio.residues[ri].c4pIdx >= 0 || bio.residues[ri].pIdx >= 0);
      let prevNode = -1;
      let prevPos: V | null = null;
      for (let i = 0; i < naRes.length; i += naStride) {
        const ri = naRes[i];
        const r = bio.residues[ri];
        const ai = r.c4pIdx >= 0 ? r.c4pIdx : r.pIdx;
        const p = posOf(ai);
        const isBreak = prevPos !== null && Math.hypot(p[0] - prevPos[0], p[1] - prevPos[1], p[2] - prevPos[2]) > 9.0 * naStride;
        const ni = nodes.length;
        nodes.push({ pos: p, el: 'P', role: 'chain', entIdx: ent.index, resIdx: ri });
        if (prevNode >= 0 && !isBreak) rawBonds.push([prevNode, ni]);
        prevNode = ni;
        prevPos = p;

        // Add base-pair rung node at the real nucleobase centroid pointing toward the complementary strand!
        if (r.baseAnchorIdx >= 0) {
          let bx = 0, by = 0, bz = 0, bc = 0;
          for (const rai of r.atomIndices) {
            const an = mol.atoms[rai].name;
            if (!mol.atoms[rai].isHeavy || an === 'P' || an.startsWith('OP') || an.endsWith("'") || an.endsWith('*')) continue;
            bx += mol.coords[3 * rai]; by += mol.coords[3 * rai + 1]; bz += mol.coords[3 * rai + 2]; bc++;
          }
          const bp: V = bc > 0 ? [bx / bc, by / bc, bz / bc] : posOf(r.baseAnchorIdx);
          const bi = nodes.length;
          nodes.push({ pos: bp, el: r.isPurine ? 'N' : 'O', role: 'ring', entIdx: ent.index, resIdx: ri, isBase: true });
          rawBonds.push([ni, bi]);
          baseNodes.push({ nodeIdx: bi, pos: bp, entIdx: ent.index, one: r.oneLetter });
        }
      }
    }
  }

  // Connect opposite-strand Watson-Crick base-pair rungs in the proxy graph so DNA ladders stay united!
  const paired = new Set<number>();
  for (let i = 0; i < baseNodes.length; i++) {
    if (paired.has(i)) continue;
    let bestJ = -1;
    let bestD = 7.6;
    for (let j = i + 1; j < baseNodes.length; j++) {
      if (paired.has(j)) continue;
      if (baseNodes[i].entIdx === baseNodes[j].entIdx && Math.abs(i - j) < 3) continue;
      const d = Math.hypot(
        baseNodes[i].pos[0] - baseNodes[j].pos[0],
        baseNodes[i].pos[1] - baseNodes[j].pos[1],
        baseNodes[i].pos[2] - baseNodes[j].pos[2],
      );
      if (d < bestD) { bestD = d; bestJ = j; }
    }
    if (bestJ >= 0) {
      paired.add(i);
      paired.add(bestJ);
      rawBonds.push([baseNodes[i].nodeIdx, baseNodes[bestJ].nodeIdx]);
    }
  }

  // Compute centroid & bounding radius in real world Å
  let cx = 0, cy = 0, cz = 0;
  for (const nd of nodes) { cx += nd.pos[0]; cy += nd.pos[1]; cz += nd.pos[2]; }
  const m = Math.max(1, nodes.length);
  const ctr: V = [cx / m, cy / m, cz / m];
  let maxR = 1;
  for (const nd of nodes) {
    maxR = Math.max(maxR, Math.hypot(nd.pos[0] - ctr[0], nd.pos[1] - ctr[1], nd.pos[2] - ctr[2]));
  }
  const scale = targetRadius / Math.max(7.0, maxR);
  const invScale = 1 / scale;

  const coords = new Float64Array(nodes.length * 3);
  const deg = new Int32Array(nodes.length);
  for (const [a, b] of rawBonds) { deg[a]++; deg[b]++; }

  const atoms: Atom[] = nodes.map((nd, i) => {
    coords[3 * i] = (nd.pos[0] - ctr[0]) * scale;
    coords[3 * i + 1] = (nd.pos[1] - ctr[1]) * scale;
    coords[3 * i + 2] = (nd.pos[2] - ctr[2]) * scale;
    const info = elementInfo(nd.el);
    return Object.freeze({
      index: i,
      element: info.symbol,
      atomicNumber: info.z,
      charge: 0,
      name: `${info.symbol}${i + 1}`,
      componentIndex: 0,
      componentId: entities[0]?.id ?? 'A',
      degree: deg[i],
      inRing: nd.role === 'ring',
      isAromatic: nd.role === 'ring',
      isHeavy: true,
      role: nd.role,
      covalentRadius: info.covalent,
      vdwRadius: info.vdw,
      cpk: Object.freeze([...info.cpk] as [number, number, number]),
      t: i,
    });
  });

  const bonds: Bond[] = rawBonds.map(([a, b], idx) =>
    Object.freeze({
      index: idx,
      a,
      b,
      order: 1 as const,
      isAromatic: false,
      inRing: false,
      componentIndex: 0,
    }),
  );

  // Build well-spaced structural "Rings" from SSE segments (helices, sheets, helical turns)
  // so Dim Sum, Kompot, Children Drawing, Basquiat, Mondrian, Slovak Folk, and Dali place
  // hero 3D sculptures at authentic biological structural landmarks!
  const entIdxSet = new Set(entities.map((e) => e.index));
  const segCands = bio.sseSegments
    .filter((s) => entIdxSet.has(s.entityIndex))
    .sort((a, b) => (a.kind === 'helix' ? 1 : 0) - (b.kind === 'helix' ? 1 : 0) || b.length - a.length);

  const rings: Ring[] = [];
  const pickedCenters: V[] = [];
  const minSep = Math.max(2.3, targetRadius * 0.28);

  for (const seg of segCands) {
    if (rings.length >= 10) break;
    const sc: V = [
      (seg.center[0] - ctr[0]) * scale,
      (seg.center[1] - ctr[1]) * scale,
      (seg.center[2] - ctr[2]) * scale,
    ];
    if (pickedCenters.some((p) => Math.hypot(p[0] - sc[0], p[1] - sc[1], p[2] - sc[2]) < minSep)) continue;
    pickedCenters.push(sc);

    // Associate nearest 5 proxy nodes so builders referencing `ring.atoms` have valid indices
    const near = nodes
      .map((_, ni) => ({ ni, d: Math.hypot(coords[3 * ni] - sc[0], coords[3 * ni + 1] - sc[1], coords[3 * ni + 2] - sc[2]) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.min(6, nodes.length))
      .map((x) => x.ni);

    rings.push(
      Object.freeze({
        index: rings.length,
        atoms: Object.freeze(near),
        size: Math.max(5, near.length),
        isAromatic: seg.kind === 'sheet',
        center: Object.freeze(sc),
        normal: Object.freeze([seg.axis[0], seg.axis[1], seg.axis[2]] as const),
        radius: Math.max(1.15, Math.min(1.65, seg.length * scale * 0.35)),
        componentIndex: 0,
      }),
    );
  }

  const proxy: Molecule = Object.freeze({
    ...mol,
    bio: undefined,
    coords,
    atoms: Object.freeze(atoms),
    bonds: Object.freeze(bonds),
    rings: Object.freeze(rings),
    components: Object.freeze([{
      index: 0,
      id: entities[0]?.id ?? 'A',
      atomIndices: Object.freeze(atoms.map((a) => a.index)),
      bondIndices: Object.freeze(bonds.map((b) => b.index)),
      heavyCount: atoms.length,
      formula: mol.formula,
    }]),
  });

  return { proxy, ctr, scale, invScale };
}

/** Build native small-molecule geometry for a single extracted Ligand / Glycan / Ion sub-molecule. */
function buildLigandMeshForStyle(
  mol: Molecule,
  ent: StructureEntity,
  style: ArtStyle,
  ctx: MacroMeshBuildContext,
): MeshData {
  const sub = extractSubMolecule(mol, ent.atomIndices, ent.index, ent.id);
  if (ent.kind === 'ion' || sub.atoms.length <= 2) {
    const m = buildMoleculeMesh(sub, {
      representation: 'spacefill',
      showHydrogens: false,
      atomScale: ent.kind === 'ion' ? 0.32 : 0.62,
      frameAxes: ctx.frameAxes,
    });
    for (let i = 0; i < m.vertexCount; i++) {
      m.info[4 * i] = ent.index;
      // Keep tiny metal coordination ions harmonious under sculptural shaders
      if (ent.kind === 'ion' && style.mesh && style.mesh !== 'surface') {
        m.surf[4 * i + 3] = 0;
        m.elem[4 * i] = 0.85;
        m.elem[4 * i + 1] = 0.72;
        m.elem[4 * i + 2] = 0.38;
      }
    }
    return m;
  }

  const rep = ctx.rep === 'ribbon' ? 'auto' : ctx.rep;
  const artOn = ctx.artOn && !!style.art;
  const useSurface = rep === 'blob' || rep === 'surface' || (rep === 'auto' && ((artOn && !!style.art?.surface) || style.mesh === 'surface'));
  const meshRep: Representation = rep === 'auto' || rep === 'flow' || rep === 'blob' || rep === 'surface' ? 'ball-stick' : rep;
  // Orient sculptural/folk/food motifs to the ligand's own principal plane (so blossoms/steamers face front!)
  const ligAxes = sub.atoms.length >= 4 ? principalFrame(sub).axes : ctx.frameAxes;

  let m: MeshData;
  if (useSurface) {
    const isSurfAO = style.mesh === 'surface';
    m = buildSurface(sub, {
      sigma: 0.80, iso: 0.26, spacing: 0.22, bondBridges: true, swellHetero: 1.16, softProbe: true,
      ...(style.surface ?? {}),
      showHydrogens: ctx.showH,
      seed: ctx.seed,
      painterlyCoords: !isSurfAO,
      frameAxes: ligAxes,
      frameCentre: ctx.frameCentre,
    });
  } else if (rep === 'auto' && style.mesh === 'fur') {
    m = buildFurMesh(sub, { ...(style.fur ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'coral') {
    m = buildCoralMesh(sub, { ...(style.coral ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'origami') {
    m = buildOrigamiMesh(sub, { ...(style.origami ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'wood') {
    m = buildWoodMesh(sub, { ...(style.wood ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'balloon') {
    m = buildBalloonMesh(sub, { ...(style.balloon ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'terrarium') {
    m = buildTerrariumMesh(sub, { ...(style.terrarium ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'botanical') {
    m = buildBotanicalMesh(sub, { ...(style.botanical ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'ice') {
    m = buildIceMesh(sub, { ...(style.ice ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'slovakfolk') {
    m = buildSlovakFolkMesh(sub, { ...(style.slovakfolk ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'cicmany') {
    m = buildCicmanyMesh(sub, { ...(style.cicmany ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'kompot') {
    m = buildKompotMesh(sub, { ...(style.kompot ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'borneo') {
    m = buildBorneoMesh(sub, { ...(style.borneo ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'dimsum') {
    m = buildDimSumMesh(sub, { ...(style.dimsum ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'spaghetti') {
    m = buildSpaghettiMesh(sub, { ...(style.spaghetti ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'children') {
    m = buildChildrenMesh(sub, { ...(style.children ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'christmas') {
    m = buildChristmasMesh(sub, { ...(style.christmas ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'halloween') {
    m = buildHalloweenMesh(sub, { ...(style.halloween ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'valentine') {
    m = buildValentineMesh(sub, { ...(style.valentine ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'easter') {
    m = buildEasterMesh(sub, { ...(style.easter ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'clay') {
    m = buildClayMesh(sub, { ...(style.clay ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, artOn, frameAxes: ligAxes });
  } else if (rep === 'flow' || (rep === 'auto' && !!style.flow)) {
    m = buildFlowRibbon(sub, { ...(style.flow ?? {}), showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else if (rep === 'auto' && style.mesh === 'abstract' && style.abstract) {
    m = buildAbstractMesh(sub, { ...style.abstract, showHydrogens: ctx.showH, seed: ctx.seed, frameAxes: ligAxes });
  } else {
    m = buildMoleculeMesh(sub, {
      representation: meshRep,
      showHydrogens: ctx.showH,
      frameAxes: ligAxes,
      ...(style.molecule ?? {}),
    });
  }

  if (rep === 'auto' && style.painterArt) {
    m = appendPainterArt(m, sub, style.painterArt, { seed: ctx.seed, art: artOn, radius: 5.0, frameAxes: ligAxes });
  }
  for (let i = 0; i < m.vertexCount; i++) m.info[4 * i] = ent.index;
  return m;
}

/** Build native macromolecular geometry for a set of entities sharing a single `(style, rep, art)` layer. */
export function buildMacroLayerMesh(
  mol: Molecule,
  entityIndices: readonly number[],
  style: ArtStyle,
  ctx: MacroMeshBuildContext,
): MeshData {
  const bio = mol.bio!;
  const ents = entityIndices.map((ei) => bio.entities[ei]).filter(Boolean);
  if (ents.length === 0) return mergeMeshData([]);

  const parts: MeshData[] = [];
  const polymerEnts = ents.filter((e) => e.kind === 'protein' || e.kind === 'dna' || e.kind === 'rna');
  const otherEnts = ents.filter((e) => e.kind !== 'protein' && e.kind !== 'dna' && e.kind !== 'rna');

  // 1) Ligands, Glycans, Ions, Binding Pockets (each styled natively!)
  for (const ent of otherEnts) {
    if (ent.kind === 'pocket') {
      const pk = bio.pockets.find((p) => p.id === ent.id);
      if (pk) {
        if (ctx.rep === 'surface' || ctx.rep === 'blob') {
          parts.push(buildMacroSurface(mol, { entityIndices: [ent.index], painterlyCoords: style.mesh !== 'surface', seed: ctx.seed, frameAxes: ctx.frameAxes, frameCentre: ctx.frameCentre }));
        } else {
          parts.push(buildPocketMesh(mol, pk, ent.index, { showHydrogens: ctx.showH, showContacts: true, frameAxes: ctx.frameAxes }));
        }
      }
    } else if (ent.kind === 'water') {
      const sub = extractSubMolecule(mol, ent.atomIndices, ent.index, ent.id);
      const wm = buildMoleculeMesh(sub, { representation: 'spacefill', showHydrogens: false, atomScale: 0.36, frameAxes: ctx.frameAxes });
      for (let i = 0; i < wm.vertexCount; i++) wm.info[4 * i] = ent.index;
      parts.push(wm);
    } else {
      parts.push(buildLigandMeshForStyle(mol, ent, style, ctx));
    }
  }

  // 2) Polymer Entities (Proteins, DNA, RNA)
  if (polymerEnts.length > 0) {
    const polyIds = polymerEnts.map((e) => e.index);
    const rep = ctx.rep;
    const artOn = ctx.artOn && !!style.art;
    const isSurfaceStyle = style.id === 'surface';
    const wantSurface = rep === 'surface' || rep === 'blob' || (rep === 'auto' && isSurfaceStyle);
    const wantAtomic = rep === 'ball-stick' || rep === 'sticks' || rep === 'spacefill';

    if (wantSurface) {
      const sm = buildMacroSurface(mol, {
        entityIndices: polyIds,
        painterlyCoords: style.mesh !== 'surface',
        seed: ctx.seed,
        frameAxes: ctx.frameAxes,
        frameCentre: ctx.frameCentre,
      });
      parts.push(sm);
    } else if (wantAtomic) {
      // Atomic display for selected polymer chains (capped cleanly for huge complexes)
      const allAtoms: number[] = [];
      for (const pe of polymerEnts) for (const ai of pe.atomIndices) allAtoms.push(ai);
      if (allAtoms.length <= 4500) {
        for (const pe of polymerEnts) {
          const sub = extractSubMolecule(mol, pe.atomIndices, pe.index, pe.id);
          const am = buildMoleculeMesh(sub, {
            representation: rep,
            showHydrogens: ctx.showH,
            atomScale: 0.72,
            bondScale: 0.85,
            frameAxes: ctx.frameAxes,
          });
          for (let i = 0; i < am.vertexCount; i++) am.info[4 * i] = pe.index;
          parts.push(am);
        }
      } else {
        // Fallback to sleek ribbon for >4,500 atom chains so WebGL stays 60 FPS
        parts.push(buildProteinRibbon(mol, { entityIndices: polyIds, scale: 0.85 }));
        parts.push(buildNucleicMesh(mol, { entityIndices: polyIds, scale: 0.9 }));
      }
    } else if (rep === 'ribbon' || rep === 'flow') {
      const waveAmp = artOn && style.art?.flow?.wave ? 0.35 : 0;
      parts.push(buildProteinRibbon(mol, { entityIndices: polyIds, scale: 1.05, waveAmp, flare: artOn ? 0.5 : 0 }));
      parts.push(buildNucleicMesh(mol, { entityIndices: polyIds, scale: 1.0 }));
    } else {
      // `rep === 'auto'`: Signature Macromolecular Expression for ALL 43 Styles!
      const isSculptural =
        style.mesh === 'fur' || style.mesh === 'coral' || style.mesh === 'origami' ||
        style.mesh === 'wood' || style.mesh === 'balloon' || style.mesh === 'terrarium' ||
        style.mesh === 'botanical' || style.mesh === 'ice' || style.mesh === 'slovakfolk' ||
        style.mesh === 'cicmany' || style.mesh === 'kompot' || style.mesh === 'borneo' ||
        style.mesh === 'dimsum' || style.mesh === 'spaghetti' || style.mesh === 'children' ||
        style.mesh === 'christmas' || style.mesh === 'halloween' || style.mesh === 'valentine' || style.mesh === 'easter' || style.mesh === 'clay';

      if (isSculptural) {
        // Extract true 1:1 Angstrom macromolecular motifs (per-turn alpha-helices, beta-strands,
        // whole beta-sheet planes, loops, nucleic sugar-phosphate rails & base-pair rungs) so
        // sculptural styles redraw or coat the REAL biological architecture at style-matched
        // granularity rather than flattening everything into a generic proxy!
        const motifs = extractMacroMotifs(mol, polymerEnts);
        const hasMotifs =
          motifs.helices.length > 0 ||
          motifs.strands.length > 0 ||
          motifs.loops.length > 0 ||
          motifs.rails.length > 0;

        let nativeMesh: MeshData | null = null;
        if (hasMotifs) {
          if (style.mesh === 'dimsum') {
            nativeMesh = buildMacroDimSum(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'spaghetti') {
            nativeMesh = buildMacroSpaghetti(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'kompot') {
            nativeMesh = buildMacroKompot(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'slovakfolk') {
            nativeMesh = buildMacroSlovakFolk(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'cicmany') {
            nativeMesh = buildMacroCicmany(motifs, ctx.frameAxes);
          } else if (style.mesh === 'origami') {
            nativeMesh = buildMacroOrigami(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'balloon') {
            nativeMesh = buildMacroBalloon(motifs);
          } else if (style.mesh === 'coral') {
            nativeMesh = buildMacroCoral(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'wood') {
            nativeMesh = buildMacroWood(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'botanical') {
            nativeMesh = buildMacroBotanical(motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'fur') {
            const ribbonCore = mergeMeshData([
              buildProteinRibbon(mol, { entityIndices: polyIds, scale: 1.08, plump: true, waveAmp: 0, flare: 0 }),
              buildNucleicMesh(mol, { entityIndices: polyIds, scale: 1.06, plump: true }),
            ]);
            nativeMesh = buildMacroFur(ribbonCore, motifs, ctx.seed, artOn ? 1.12 : 0.92);
          } else if (style.mesh === 'ice') {
            const ribbonCore = mergeMeshData([
              buildProteinRibbon(mol, { entityIndices: polyIds, scale: 1.10, plump: true, waveAmp: 0, flare: 0 }),
              buildNucleicMesh(mol, { entityIndices: polyIds, scale: 1.08, plump: true }),
            ]);
            nativeMesh = buildMacroFrosted(ribbonCore, motifs, ctx.seed, ctx.frameAxes);
          } else if (style.mesh === 'christmas') {
            nativeMesh = buildMacroChristmas(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'halloween') {
            nativeMesh = buildMacroHalloween(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'valentine') {
            nativeMesh = buildMacroValentine(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'easter') {
            nativeMesh = buildMacroEaster(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'clay') {
            nativeMesh = buildMacroClay(motifs, ctx.seed, ctx.frameAxes, artOn);
          } else if (style.mesh === 'children') {
            nativeMesh = buildChildrenMesh(mol, {
              ...(style.children ?? {}),
              scale: artOn ? 1.12 : 1.0,
              seed: ctx.seed,
              frameAxes: ctx.frameAxes,
              macroMotifs: motifs,
            });
          } else if (style.mesh === 'terrarium') {
            nativeMesh = buildTerrariumMesh(mol, {
              ...(style.terrarium ?? {}),
              grassCount: artOn ? 5400 : 4200,
              seed: ctx.seed,
              frameAxes: ctx.frameAxes,
              macroMotifs: motifs,
            });
          }
        }

        if (nativeMesh && nativeMesh.vertexCount > 0) {
          parts.push(nativeMesh);
        } else {
          // Bespoke hero-diorama styles (`terrarium` Forest Moss butterflies & moss ruin,
          // `borneo` Burning Tree + sad orangutan, `children` Storybook drawing) and tiny
          // zero-motif edge-case peptides use our scale-normalized 3D structural proxy!
          const isPureNucleic = polymerEnts.every((e) => e.kind === 'dna' || e.kind === 'rna');
          const isVolumetric = style.mesh === 'ice' || style.mesh === 'coral';
          const isChunkyStyle = isVolumetric || style.mesh === 'terrarium' || style.mesh === 'wood';
          const targetR = isVolumetric
            ? (isPureNucleic ? 12.2 : 11.8)
            : isPureNucleic && isChunkyStyle
              ? 11.4
              : isPureNucleic
                ? 10.4
                : 9.8;
          const { proxy, ctr, invScale } = buildPolymerProxy(mol, polymerEnts, targetR);
          let sm: MeshData;
          if (style.mesh === 'fur') {
            sm = buildFurMesh(proxy, { ...(style.fur ?? {}), strands: Math.min(22000, style.fur?.strands ?? 18000), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'coral') {
            sm = buildCoralMesh(proxy, { ...(style.coral ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'origami') {
            sm = buildOrigamiMesh(proxy, { ...(style.origami ?? {}), backOffset: 0.042, seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'wood') {
            sm = buildWoodMesh(proxy, { ...(style.wood ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'balloon') {
            sm = buildBalloonMesh(proxy, { ...(style.balloon ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'terrarium') {
            sm = buildTerrariumMesh(proxy, { ...(style.terrarium ?? {}), grassCount: Math.min(4400, style.terrarium?.grassCount ?? 4000), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'botanical') {
            sm = buildBotanicalMesh(proxy, { ...(style.botanical ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'ice') {
            sm = buildIceMesh(proxy, { ...(style.ice ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'slovakfolk') {
            sm = buildSlovakFolkMesh(proxy, { ...(style.slovakfolk ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'cicmany') {
            sm = buildCicmanyMesh(proxy, { ...(style.cicmany ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'kompot') {
            sm = buildKompotMesh(proxy, { ...(style.kompot ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'borneo') {
            sm = buildBorneoMesh(proxy, { ...(style.borneo ?? {}), furStrands: Math.min(6200, style.borneo?.furStrands ?? 6200), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'dimsum') {
            sm = buildDimSumMesh(proxy, { ...(style.dimsum ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'spaghetti') {
            sm = buildSpaghettiMesh(proxy, { ...(style.spaghetti ?? {}), strands: Math.min(4, style.spaghetti?.strands ?? 4), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'christmas') {
            sm = buildChristmasMesh(proxy, { ...(style.christmas ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'halloween') {
            sm = buildHalloweenMesh(proxy, { ...(style.halloween ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'valentine') {
            sm = buildValentineMesh(proxy, { ...(style.valentine ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'easter') {
            sm = buildEasterMesh(proxy, { ...(style.easter ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          } else if (style.mesh === 'clay') {
            sm = buildClayMesh(proxy, { ...(style.clay ?? {}), seed: ctx.seed, artOn, frameAxes: ctx.frameAxes });
          } else {
            sm = buildChildrenMesh(proxy, { ...(style.children ?? {}), seed: ctx.seed, frameAxes: ctx.frameAxes });
          }
          parts.push(transformMesh(sm, ctr, invScale, polymerEnts[0].index));
        }
      } else if (style.id === 'silicone' || style.id === 'gummy') {
        // Dedicated Apple-smooth elastic capsule & twin-pillow jelly-bean builder for Silicone & Gummy Bear!
        const motifs = extractMacroMotifs(mol, polymerEnts);
        const hasMotifs =
          motifs.helices.length > 0 ||
          motifs.strands.length > 0 ||
          motifs.loops.length > 0 ||
          motifs.rails.length > 0;
        if (hasMotifs) {
          parts.push(buildMacroElastic(motifs, style.id === 'gummy', ctx.seed, artOn));
        } else {
          parts.push(
            mergeMeshData([
              buildProteinRibbon(mol, { entityIndices: polyIds, scale: 1.18, plump: true }),
              buildNucleicMesh(mol, { entityIndices: polyIds, scale: 1.15, plump: true }),
            ]),
          );
        }
      } else {
        // Native Protein Ribbon + Nucleic Base-Pair Ladder!
        // Plumper pillowed ribbons for glossy/translucent/tactile material styles so Beer-Lambert & studio speculars shine!
        const isPlumpMaterial =
          style.mesh === 'surface' || !!style.glass || !!style.wax ||
          style.id === 'chrome' || style.id === 'iridescent' || style.id === 'ceramic' ||
          style.id === 'clay' || style.id === 'crystal';
        const lushScale = isPlumpMaterial ? 1.18 : 1.06;
        let base = mergeMeshData([
          buildProteinRibbon(mol, { entityIndices: polyIds, scale: lushScale, plump: isPlumpMaterial, waveAmp: artOn ? 0.25 : 0, flare: artOn ? 0.45 : 0 }),
          buildNucleicMesh(mol, { entityIndices: polyIds, scale: lushScale * 0.98, plump: isPlumpMaterial }),
        ]);

        // Set calibrated volumetric phys weights for surface-AO styles (preserving pLDDT/hydro in `elem.zw`!)
        if (style.mesh === 'surface') {
          const isCeramic = style.id === 'ceramic';
          const isClay = style.id === 'clay';
          const PH = new Float32Array(base.vertexCount * 4);
          const SU = new Float32Array(base.surf);
          for (let i = 0; i < base.vertexCount; i++) {
            const ss = base.surf[4 * i + 3];
            const across = base.surf[4 * i + 2];
            if (isCeramic) {
              // Kiln-fired celadon glaze pools rich jade across protein sheets/helices + cobalt underglaze accents!
              const groove = 0.56 + 0.36 * Math.abs(across - 0.5) * 2.0;
              PH[4 * i] = groove;
              PH[4 * i + 1] = Math.min(1.0, groove + 0.16);
              PH[4 * i + 2] = groove;
              PH[4 * i + 3] = ss > 1.5 ? 0.92 : ss > 0.5 ? 0.68 : 0.28;
            } else if (isClay) {
              PH[4 * i] = 0.24;
              PH[4 * i + 1] = 0.28;
              PH[4 * i + 2] = 0.22;
              PH[4 * i + 3] = ss > 1.5 ? 0.85 : ss > 0.5 ? 0.54 : 0.16;
            } else {
              PH[4 * i] = 0.12;
              PH[4 * i + 1] = 0.14;
              PH[4 * i + 2] = 0.12;
              PH[4 * i + 3] = ss > 1.5 ? 0.88 : ss > 0.5 ? 0.56 : 0.14;
            }
            SU[4 * i + 2] = ss > 1.5 ? 0.85 : ss > 0.5 ? 0.65 : 0.20;
          }
          base = { ...base, phys: PH, surf: SU };
        }

        // Apply Cartoon 3D emoji character heads + devil horns / barf / heart props directly onto the ribbon!
        if (style.faces && ctx.withFaces) {
          const { proxy, ctr, invScale } = buildPolymerProxy(mol, polymerEnts, 9.4);
          const plan = planFaces(proxy, ctx.frameAxes[2], ctx.seed);
          // Build plump cel-shaded 3D emoji head spheres ONLY at the picked landmark positions
          const pickedList = [...plan.pickedAtoms];
          const headCoords = new Float64Array(pickedList.length * 3);
          const headAtomList: Atom[] = [];
          const subHeadScales = new Map<number, number>();
          const subChars = new Map<number, { atomIndex: number; scale: number; mood: number; tilt: number }>();
          const subPicked = new Set<number>();
          for (let k = 0; k < pickedList.length; k++) {
            const origIdx = pickedList[k];
            const oa = proxy.atoms[origIdx];
            headCoords[3 * k] = proxy.coords[3 * origIdx];
            headCoords[3 * k + 1] = proxy.coords[3 * origIdx + 1];
            headCoords[3 * k + 2] = proxy.coords[3 * origIdx + 2];
            headAtomList.push(Object.freeze({ ...oa, index: k, t: k }));
            const sc = plan.headAtoms.get(origIdx) ?? 1.6;
            subHeadScales.set(k, sc * 0.92);
            subPicked.add(k);
            const ch = plan.characters.get(origIdx);
            if (ch) subChars.set(k, { atomIndex: k, scale: sc * 0.92, mood: ch.mood, tilt: ch.tilt });
          }
          const headsProxy: Molecule = Object.freeze({
            ...proxy,
            coords: headCoords,
            atoms: Object.freeze(headAtomList),
            bonds: Object.freeze([]),
            rings: Object.freeze([]),
          });
          let toonHeads = buildMoleculeMesh(headsProxy, {
            representation: 'ball-stick',
            showHydrogens: true,
            atomScale: style.molecule?.atomScale ?? 1.05,
            art: { headAtoms: subHeadScales },
            sphereLat: 16,
            sphereLon: 24,
            frameAxes: ctx.frameAxes,
          });
          const remappedPlan = {
            headAtoms: subHeadScales,
            pickedAtoms: subPicked,
            characters: subChars,
          };
          toonHeads.face = buildFaceAttribute(toonHeads, headsProxy, remappedPlan, ctx.frameAxes);
          toonHeads = appendToonProps(toonHeads, headsProxy, remappedPlan, ctx.frameAxes);
          if (toonHeads.vertexCount > 0) parts.push(transformMesh(toonHeads, ctr, invScale, polymerEnts[0].index));
          base.face = new Float32Array(base.vertexCount * 4);
        }

        // Native 1:1 motif-sculpted material upgrades for Blown Glass, Celadon Porcelain, Crystal Quartz & Soap Bubbles!
        if (style.id === 'crystal' || style.id === 'iridescent' || style.id === 'glass' || style.id === 'ceramic') {
          const motifs = extractMacroMotifs(mol, polymerEnts);
          const hasMotifs =
            motifs.helices.length > 0 ||
            motifs.strands.length > 0 ||
            motifs.loops.length > 0 ||
            motifs.rails.length > 0;
          if (hasMotifs) {
            base = style.id === 'crystal'
              ? buildMacroCrystal(base, motifs, ctx.seed)
              : style.id === 'glass'
                ? buildMacroGlass(motifs, ctx.seed, artOn)
                : style.id === 'ceramic'
                  ? buildMacroCeramic(motifs, ctx.seed, artOn)
                  : buildMacroSoapBubble(base, motifs, ctx.seed);
          }
        }

        // Apply Fine-Art 3D Modality-Native & Appended Sculptures for all Painter Masters!
        if (style.painterArt) {
          const motifs = extractMacroMotifs(mol, polymerEnts);
          const hasMotifs =
            motifs.helices.length > 0 ||
            motifs.strands.length > 0 ||
            motifs.loops.length > 0 ||
            motifs.rails.length > 0;

          if (hasMotifs && style.painterArt === 'mondrian') {
            // Pure 90-degree De Stijl primary-color framed cuboids & Manhattan steel rods (ZERO backdrop!)
            parts.push(buildMacroMondrian(motifs, ctx.seed, ctx.frameAxes));
            base = mergeMeshData([]);
          } else if (hasMotifs) {
            // Full 1:1 modality-native painter redraws for ALL 14 Master Artists (`matisse`, `picasso`,
            // `warhol`, `klimt`, `vangogh`, `hokusai`, `kandinsky`, `dali`, `monet`, `basquiat`,
            // `okeeffe`, `davinci`, `schiele`, `sumie`)!
            const nativePainter = buildMacroPainterNative(base, motifs, style.painterArt, ctx.seed, ctx.frameAxes, artOn);
            if (nativePainter && nativePainter.vertexCount > 0) {
              base = nativePainter;
            } else {
              const { proxy, ctr, invScale } = buildPolymerProxy(mol, polymerEnts, 9.4);
              const artProps = appendPainterArt(mergeMeshData([]), proxy, style.painterArt, { seed: ctx.seed, art: artOn, radius: 9.4, frameAxes: ctx.frameAxes });
              parts.push(transformMesh(artProps, ctr, invScale, polymerEnts[0].index));
            }
          } else {
            // Keep Dali's signature draped 3D melting pocket watches + melted native ribbon, or proxy fallback!
            const { proxy, ctr, invScale } = buildPolymerProxy(mol, polymerEnts, 9.4);
            if (style.painterArt === 'mondrian') {
              const mOnly = appendPainterArt(mergeMeshData([]), proxy, 'mondrian', { seed: ctx.seed, art: artOn, radius: 9.4, frameAxes: ctx.frameAxes });
              parts.push(transformMesh(mOnly, ctr, invScale, polymerEnts[0].index));
              base = mergeMeshData([]);
            } else {
              const artProps = appendPainterArt(mergeMeshData([]), proxy, style.painterArt, { seed: ctx.seed, art: artOn, radius: 9.4, frameAxes: ctx.frameAxes });
              parts.push(transformMesh(artProps, ctr, invScale, polymerEnts[0].index));
            }
          }
        }

        if (base.vertexCount > 0) {
          if (style.mesh === 'faceted' && style.deformable && ctx.deform > 0) base = cubistMesh(base, { amount: ctx.deform, seed: ctx.seed });
          if (style.mesh === 'faceted' || !!style.faceted || (artOn && !!style.art?.faceted)) base = flatten(base);
          if (style.mesh === 'splatter') {
            const { proxy, ctr, invScale } = buildPolymerProxy(mol, polymerEnts, 9.2);
            const sp = splatterMesh(mergeMeshData([]), proxy, { ...(style.splatter ?? {}), seed: ctx.seed }, 9.2);
            parts.push(transformMesh(sp, ctr, invScale, polymerEnts[0].index));
          }
          if (style.mesh === 'melted' && ctx.deform > 0) {
            const up = ctx.frameAxes[1];
            base = meltMesh(base, { amount: ctx.deform, gravity: [-up[0], -up[1], -up[2]], seed: ctx.seed, scale: ctx.frameRadius });
          }
          parts.push(base);
        }
      }
    }
  }

  return mergeMeshData(parts);
}
