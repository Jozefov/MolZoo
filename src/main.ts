import './ui/style.css';
import { App } from './ui/app';
import { allStyles, getStyle, styleGroupOf } from './art/registry';
import { CURATED_SAMPLES } from './io/naturalProducts';
import { CURATED_BIO_SAMPLES } from './io/biomoleculeCatalog';
import { parseSceneRecipe, type MolZooSceneRecipe } from './io/sceneRecipe';
import { coordinateFingerprint } from './model/molecule';
import type { Representation } from './geometry/moleculeMesh';
import type { CameraState, MacroColorScheme } from './renderer/renderer';
import { RENDERER_VERSION } from './renderer/renderer';
import type { ZooKey, ZooManifest } from './ui/zoo';

const app = new App(document.getElementById('app')!);

const blobToBase64 = async (b: Blob) => {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Automation & Scripting API (`window.molzoo`, with `window.molart` alias) used by humans, AI agents, CLI, and browser tests. */
const api = {
  version: RENDERER_VERSION,
  styles: () =>
    allStyles().map((s) => ({
      id: s.id,
      label: s.label,
      group: styleGroupOf(s.id),
      deformable: !!s.deformable,
      hasPalette: !!(s.palette || s.glass),
      hasArt: !!s.art,
      technique: s.technique,
    })),
  samples: () => ({
    smallMolecules: CURATED_SAMPLES.map((s) => ({
      id: s.id,
      name: s.name,
      mw: s.mw,
      cid: s.cid,
      npClass: s.npClass,
      organism: s.organism,
      file: s.file,
    })),
    bio: CURATED_BIO_SAMPLES.map((s) => ({
      id: s.id,
      name: s.name,
      shortName: s.shortName,
      modality: s.modality,
      nucleicType: s.nucleicType,
      pdbId: s.pdbId,
      uniprotId: s.uniprotId,
      tag: s.tag,
      file: s.file,
      mixPresets: s.mixPresets?.map((p) => ({ id: p.id, label: p.label, description: p.description })) ?? [],
    })),
  }),
  loadSample: async (id: string) => {
    await app.loadSample(id);
    return api.info();
  },
  loadText: async (text: string, name: string) => {
    await app.loadText(text, name);
    return api.info();
  },
  fetchPubChem: async (query: string) => {
    await app.fetchPubChem(query);
    return api.info();
  },
  fetchNaturalProduct: async (query: string) => {
    await app.fetchNP(query);
    return api.info();
  },
  loadBioSample: async (id: string) => {
    await app.loadBioSample(id);
    return api.info();
  },
  fetchRCSB: async (pdbId: string, bioAssembly = false) => {
    await app.fetchRCSB(pdbId, bioAssembly);
    return api.info();
  },
  fetchAlphaFold: async (uniprotId: string) => {
    await app.fetchAlphaFold(uniprotId);
    return api.info();
  },
  switchModality: async (mod: 'small-molecule' | 'protein' | 'nucleic' | 'complex') => {
    await app.switchModality(mod);
    return api.info();
  },
  entities: () => app.getEntitiesInfo(),
  applyMixPreset: (idOrIndex: string | number) => app.applyMixPresetById(idOrIndex),
  autoMixComplex: () => app.autoMixComplex(),
  exportRecipe: () => app.exportRecipe(),
  applyRecipe: async (recipe: MolZooSceneRecipe | string) => {
    const parsed = typeof recipe === 'string' ? parseSceneRecipe(recipe) : recipe;
    await app.applySceneRecipe(parsed);
    return api.info();
  },
  setStyle: (id: string) => app.setStyle(getStyle(id).id),
  setRepresentation: (rep: Representation) => app.setRepresentation(rep),
  setShowHydrogens: (show: boolean) => app.setShowHydrogens(show),
  setSeed: (seed: number) => app.setSeed(seed),
  setLights: (lights: { x: number; y: number; color: string }[] | null) => app.setLights(lights),
  setDeform: (v: number) => app.setDeform(v, true),
  setColors: (a: string | null, b?: string) => app.setColors(a, b),
  setComponentStyles: (m: Record<string, string | null> | null) => app.setChainStyles(m),
  /** Accepts an exact entity ID or prefix (e.g. "MK1", "POCKET", "759", "A"). Returns matched IDs. */
  setEntityStyle: (
    entityIdOrPrefix: string,
    styleId: string | null,
    opts?: {
      visible?: boolean;
      rep?: Representation;
      colorScheme?: MacroColorScheme;
      colors?: [[number, number, number], [number, number, number]] | null;
    },
  ) =>
    app.setEntityStyleByQuery(entityIdOrPrefix, styleId, {
      ...(opts?.visible !== undefined ? { visible: opts.visible } : {}),
      ...(opts?.rep ? { representation: opts.rep } : {}),
      ...(opts?.colorScheme ? { colorScheme: opts.colorScheme } : {}),
      ...(opts?.colors !== undefined ? { colors: opts.colors } : {}),
    }),
  setColorScheme: (scheme: MacroColorScheme) => app.setColorScheme(scheme),
  setFaces: (on: boolean) => app.setFaces(on),
  setArtMode: (on: boolean) => app.setArtMode(on),
  setAsciiAmount: (v: number) => app.setAsciiAmount(v),
  getCamera: () => app.r.getCameraState(),
  setCamera: (c: CameraState) => app.r.setCameraState(c),
  resetCamera: () => app.r.resetCamera(),
  resetScene: () => app.resetScene(),
  frameComponents: (ids: string[]) => app.r.frameComponents(ids),
  openZoo: async (zooKey?: ZooKey) => {
    await app.zoo.open(zooKey);
    return api.zooInfo();
  },
  closeZoo: () => app.zoo.close(),
  switchZoo: async (zooKey: ZooKey) => {
    await app.zoo.switchZoo(zooKey);
    return api.zooInfo();
  },
  addToZoo: async () => {
    const saved = await app.addCurrentToZooItem();
    return saved
      ? { id: saved.id, name: saved.name, modality: saved.modality ?? 'small-molecule', zooGroup: saved.zooGroup, style: saved.style, styleLabel: saved.styleLabel, hasCachedStructure: !!(saved.structureKey || saved.sdf) }
      : null;
  },
  exportZooJson: () => app.zoo.buildExportManifest(),
  importZooJson: async (manifest: ZooManifest | string) => {
    const parsed = typeof manifest === 'string' ? (JSON.parse(manifest) as ZooManifest) : manifest;
    const imported = await app.zoo.importManifest(parsed);
    return { imported, ...api.zooInfo() };
  },
  saveNamedZoo: async (name: string) => {
    const rec = app.zoo.saveNamedZoo(name);
    await app.zoo.flushPersist();
    return rec;
  },
  listSavedZoos: () => app.zoo.listSavedZoos(),
  loadSavedZoo: async (id: string) => {
    const ok = await app.zoo.loadSavedZoo(id);
    await app.zoo.flushPersist();
    return { ok, ...api.zooInfo() };
  },
  clearZooCache: () => app.zoo.clearLocalCache(),
  setZooLayout: (layout: 'orbit' | 'circle') => app.zoo.setLayout(layout),
  setZooLabels: (on: boolean) => app.zoo.setLabels(on),
  zooInfo: () => ({
    open: app.zoo.isOpen(),
    activeZoo: app.zoo.getActiveZoo(),
    count: app.zoo.getCount(),
    customCount: app.zoo.getCustomCount(),
    savedZoos: app.zoo.listSavedZoos(),
    items: app.zoo.getItems().map((x) => ({
      id: x.id,
      name: x.name,
      modality: x.modality ?? 'small-molecule',
      zooGroup: x.zooGroup,
      isCustom: !!x.isCustom,
      hasCachedStructure: !!(x.structureKey || x.sdf),
      style: x.style,
      styleLabel: x.styleLabel,
    })),
  }),
  fingerprint: () => (app.molecule ? coordinateFingerprint(app.molecule) : null),
  info: () => {
    const m = app.molecule;
    if (!m) return null;
    return {
      id: m.id,
      formula: m.formula,
      molecularWeight: m.molecularWeight,
      atoms: m.atoms.length,
      heavyAtoms: m.heavyAtomCount,
      bonds: m.bonds.length,
      rings: m.rings.length,
      components: m.components.map((c) => c.id),
      modality: m.bio?.modality ?? 'small-molecule',
      entities: app.getEntitiesInfo(),
      pubchemCid: m.pubchemCid,
      organism: m.organism,
      npClass: m.npClass,
      notes: [...m.notes],
      fingerprint: coordinateFingerprint(m),
    };
  },
  exportPNGBase64: async (w: number, h: number, opts?: { transparent?: boolean }) => blobToBase64(await app.r.exportPNG(w, h, !!opts?.transparent)),
  exportStats: (w: number, h: number, transparent = false) => {
    const px = app.r.renderPixels(w, h, transparent);
    const at = (x: number, y: number) => Array.from(px.subarray((y * w + x) * 4, (y * w + x) * 4 + 4));
    let minA = 255, nonWhite = 0;
    for (let i = 0; i < px.length; i += 4) {
      minA = Math.min(minA, px[i + 3]);
      if (px[i] < 250 || px[i + 1] < 250 || px[i + 2] < 250) nonWhite++;
    }
    let hsh = 2166136261;
    for (let i = 0; i < px.length; i += 7) hsh = Math.imul(hsh ^ px[i], 16777619);
    return { corners: [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)], minAlpha: minA, nonWhiteFraction: nonWhite / (w * h), hash: (hsh >>> 0).toString(16) };
  },
  ready: () => !!app.molecule,
};
(window as unknown as { molzoo: typeof api; molart: typeof api }).molzoo = api;
(window as unknown as { molzoo: typeof api; molart: typeof api }).molart = api;
