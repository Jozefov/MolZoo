import './ui/style.css';
import { App } from './ui/app';
import { allStyles, getStyle } from './art/registry';
import { coordinateFingerprint } from './model/molecule';
import type { Representation } from './geometry/moleculeMesh';
import type { CameraState, MacroColorScheme } from './renderer/renderer';
import { RENDERER_VERSION } from './renderer/renderer';

const app = new App(document.getElementById('app')!);

const blobToBase64 = async (b: Blob) => {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Automation API (used by the CLI and browser tests). */
const api = {
  version: RENDERER_VERSION,
  styles: () => allStyles().map((s) => ({ id: s.id, label: s.label, deformable: !!s.deformable, technique: s.technique })),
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
  autoMixComplex: () => app.autoMixComplex(),
  exportRecipe: () => app.exportRecipe(),
  setStyle: (id: string) => app.setStyle(getStyle(id).id),
  setRepresentation: (rep: Representation) => app.setRepresentation(rep),
  setShowHydrogens: (show: boolean) => app.setShowHydrogens(show),
  setSeed: (seed: number) => app.setSeed(seed),
  setLights: (lights: { x: number; y: number; color: string }[] | null) => app.setLights(lights),
  setDeform: (v: number) => app.setDeform(v, true),
  setColors: (a: string | null, b?: string) => app.setColors(a, b),
  setComponentStyles: (m: Record<string, string | null> | null) => app.setChainStyles(m),
  setEntityStyle: (entityId: string, styleId: string | null, opts?: { visible?: boolean; rep?: Representation; colorScheme?: MacroColorScheme; colors?: [[number, number, number], [number, number, number]] | null }) => {
    app.setEntityStyle(entityId, styleId, {
      ...(opts?.visible !== undefined ? { visible: opts.visible } : {}),
      ...(opts?.rep ? { representation: opts.rep } : {}),
      ...(opts?.colorScheme ? { colorScheme: opts.colorScheme } : {}),
      ...(opts?.colors !== undefined ? { colors: opts.colors } : {}),
    });
  },
  setColorScheme: (scheme: MacroColorScheme) => app.setColorScheme(scheme),
  setFaces: (on: boolean) => app.setFaces(on),
  setArtMode: (on: boolean) => app.setArtMode(on),
  setAsciiAmount: (v: number) => app.setAsciiAmount(v),
  getCamera: () => app.r.getCameraState(),
  setCamera: (c: CameraState) => app.r.setCameraState(c),
  resetCamera: () => app.r.resetCamera(),
  frameComponents: (ids: string[]) => app.r.frameComponents(ids),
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
      entities: m.bio?.entities.map((e) => ({ id: e.id, kind: e.kind, label: e.label })) ?? [],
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
(window as unknown as { molart: typeof api }).molart = api;
