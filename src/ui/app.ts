import { loadMolecule, loadMoleculeFromBytes, LoadMetadata, serializePdb, serializeSdf } from '../io/load';
import { gunzipBytes } from '../io/gzip';
import { cacheStructureText, loadCachedStructure, normalizeThumbBlob } from '../io/zooStorage';
import { fetchFromPubChem, fetchNaturalProduct, suggestCompounds } from '../io/databases';
import { CURATED_SAMPLES, DEFAULT_EXEMPLAR_IDS, EXTRA_NATURAL_PRODUCTS } from '../io/naturalProducts';
import {
  BioSampleEntry,
  ComplexMixPreset,
  CURATED_BIO_SAMPLES,
  extraBioSamplesForModality,
  MODALITY_THEMES,
  samplesForModality,
} from '../io/biomoleculeCatalog';
import { fetchFromAlphaFold, fetchFromRCSB, looksLikePdbId, looksLikeUniProtId, searchRCSB } from '../io/macroDatabases';
import { isSceneRecipeJson, mergeDockedLigand, MolZooSceneRecipe, parseSceneRecipe, serializeEntityConfigs } from '../io/sceneRecipe';
import {
  blobToDataUrl,
  buildIllustratorSVG,
  buildLayeredPSD,
  pngBlobToRgba,
  PsdLayerInput,
  stampPngBlobDpi,
  SvgImageLayer,
  triggerFileDownload,
} from '../io/designExport';
import { coordinateFingerprint, Molecule } from '../model/molecule';
import type { EntityKind, Modality } from '../model/biomolecule';
import type { Representation } from '../geometry/moleculeMesh';
import { allStyles, getStyle, styleGroupOf } from '../art/registry';
import { CameraState, MacroColorScheme, EntityRenderConfig, MAX_LIGHTS, MolZooRenderer, RENDERER_VERSION } from '../renderer/renderer';
import { ZooItem, ZooKey, ZooManifest, ZooView, ZOO_DECKS } from './zoo';

interface Settings {
  style: string;
  seed: number;
  deform: number;
  deforms?: Record<string, number>;
  representation: Representation;
  colorScheme?: MacroColorScheme;
  showHydrogens: boolean;
  exportSize: number;
  exportTransparent?: boolean;
  colors?: Record<string, [string, string]>;
  chainStyles?: Record<string, Record<string, string>>;
  chainArt?: Record<string, Record<string, boolean>>;
  faces?: boolean;
  artMode?: boolean;
  asciiAmount?: number;
  lights?: PadLight[];
  sun?: boolean;
}

type RGB = [number, number, number];
const hexToRgb = (hex: string): RGB | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const rgbToHex = (c: readonly number[]) => '#' + c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('');

const GLASS_PRESETS: [string, string, string][] = [
  ['Rose', '#f25cbd', '#7861f2'],
  ['Aqua', '#5cc8e8', '#4a6cf0'],
  ['Emerald', '#5fd3a0', '#2f9fb0'],
  ['Amber', '#f5b54a', '#ee6a5a'],
  ['Violet', '#a98bf5', '#5b7cf0'],
  ['Smoke', '#a9b4c4', '#6f7f9a'],
];

const SETTINGS_KEY = 'molzoo.settings.v2';
const PENDING_KEY = 'molzoo.pending.v1';
const camKey = (id: string) => `molzoo.camera.v1.${id}`;
const FRONT_STAGED_STYLES = new Set([
  'botanical', 'terrarium', 'coral', 'borneo',
  'dimsum', 'spaghetti', 'kompot',
  'slovakfolk', 'cicmany',
  'christmas', 'halloween', 'valentine', 'easter',
  'children', 'toon', 'clay',
  'klimt', 'vangogh', 'monet', 'dali', 'picasso', 'hokusai', 'sumie',
  'davinci', 'schiele', 'okeeffe', 'matisse', 'kandinsky', 'mondrian',
  'pollock', 'warhol', 'basquiat',
]);

const store = {
  get<T>(k: string): T | null {
    try {
      const v = localStorage.getItem(k);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  set(k: string, v: unknown) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  },
};

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

export interface PadLight { x: number; y: number; color: string }
const LIGHT_DEFAULTS: PadLight[] = [
  { x: -0.52, y: 0.77, color: '#ffffff' },
  { x: 0.72, y: 0.3, color: '#ffb060' },
  { x: -0.62, y: -0.5, color: '#7fb4ff' },
  { x: 0.3, y: -0.8, color: '#ff8fb0' },
];
const onPad = (x: number, y: number) => {
  const r = Math.hypot(x, y), f = r > 0.95 ? 0.95 / r : 1;
  return { x: Math.round(x * f * 1000) / 1000, y: Math.round(y * f * 1000) / 1000 };
};

function formatSubscripts(formula: string): string {
  if (/\baa\b|\bnt\b|\bProtein\b|\bDNA\b|\bRNA\b|\bLigand\b|\bPocket\b/.test(formula)) return formula;
  const subs = '₀₁₂₃₄₅₆₇₈₉';
  return formula.replace(/\d/g, (d) => subs[Number(d)] ?? d);
}

export class App {
  r: MolZooRenderer;
  molecule: Molecule | null = null;
  fileName = '';
  isSample = false;
  activeSampleId = '';
  activeBioSampleId = '';
  activePdbId = '';
  activeUniProtId = '';
  activeBioAssembly = false;
  private defaultComplexSnapshot = '';
  activeModality: Modality = 'small-molecule';
  private rawLoadedText = '';
  private entityOverrides: Record<string, EntityRenderConfig> = {};
  settings: Settings;
  private els: Record<string, HTMLElement> = {};
  private camSaveTimer = 0;
  private safeStartNote = '';
  private target = '';
  private pendingTimer = 0;
  private suggestTimer = 0;
  private toastTimer = 0;
  private openDrawer: (focusSection?: string) => void = () => {};
  private closeDrawer: () => void = () => {};
  private syncDrawerDbTab: (mod: Modality) => void = () => {};
  zoo!: ZooView;

  private guard() {
    store.set(PENDING_KEY, { style: this.settings.style, art: !!this.settings.artMode });
    clearTimeout(this.pendingTimer);
    this.pendingTimer = window.setTimeout(() => store.set(PENDING_KEY, null), 5000);
  }

  constructor(root: HTMLElement) {
    const params = new URLSearchParams(location.search);
    this.settings = {
      style: 'normal',
      seed: 7,
      deform: 0,
      representation: 'auto',
      showHydrogens: false,
      exportSize: 2048,
      ...(store.get<Settings>(SETTINGS_KEY) ?? {}),
    };
    const pend = store.get<{ style?: string; art?: boolean }>(PENDING_KEY);
    if (pend && typeof pend.style === 'string') {
      const label = allStyles().find((x) => x.id === pend.style)?.label ?? pend.style;
      this.safeStartNote = `MolZoo did not finish drawing “${label}”${pend.art ? ' in art mode' : ''} last time, so it started in Scientific instead.`;
      this.settings.style = 'normal';
      this.settings.artMode = false;
      store.set(SETTINGS_KEY, this.settings);
    }
    store.set(PENDING_KEY, null);
    window.addEventListener('pagehide', () => store.set(PENDING_KEY, null));

    if (params.get('style')) this.settings.style = params.get('style')!;
    if (params.get('seed')) this.settings.seed = parseInt(params.get('seed')!, 10) || 0;
    if (params.get('rep') && ['auto', 'ribbon', 'surface', 'flow', 'blob', 'ball-stick', 'sticks', 'spacefill'].includes(params.get('rep')!)) {
      this.settings.representation = params.get('rep') as Representation;
    }
    if (params.get('scheme') && ['style', 'ss', 'chain', 'plddt', 'hydrophobicity', 'rainbow', 'base'].includes(params.get('scheme')!)) {
      this.settings.colorScheme = params.get('scheme') as MacroColorScheme;
    }
    if (!allStyles().some((s) => s.id === this.settings.style)) this.settings.style = 'normal';

    const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
    this.settings.seed = Math.round(num(this.settings.seed, 7, 0, 2 ** 31));
    this.settings.deform = num(this.settings.deform, 0, 0, 1);
    if (!this.settings.deforms) this.settings.deforms = this.settings.deform > 0 ? { dali: this.settings.deform } : {};
    this.settings.deform = this.deformFor(this.settings.style);
    this.settings.exportSize = Math.round(num(this.settings.exportSize, 2048, 256, 8192));
    if (!this.settings.colors || typeof this.settings.colors !== 'object') this.settings.colors = {};
    this.settings.faces = this.settings.faces !== false;
    this.settings.asciiAmount = num(this.settings.asciiAmount, 0.5, 0, 1);

    const canvas = h('canvas', { id: 'view', tabindex: '0', 'aria-label': 'Molecule view. Drag to rotate, scroll to zoom, right-drag to pan.' }) as HTMLCanvasElement;
    const dropOverlay = h('div', { class: 'drop hidden', id: 'drop' }, 'Drop .pdb / .cif / .cif.gz / .bcif / .sdf / .mol2 / .xyz / .molzoo.json / .zoo.json');
    const toastEl = h('div', { class: 'zoo-toast hidden', role: 'status', 'aria-live': 'polite' });
    this.els.toast = toastEl;
    const main = h('main', {}, canvas);
    const ui = this.buildPanel();
    this.els.canvasLabel = h('div', { class: 'canvas-label hidden', 'aria-live': 'polite' });
    main.append(this.els.canvasLabel, this.els.status, this.els.error);
    this.zoo = new ZooView({
      onOpenInStudio: (item) => this.openZooItemInStudio(item),
      onRequestUpload: () => (document.getElementById('file') as HTMLInputElement | null)?.click(),
      onCountChange: (count) => {
        const badge = this.els.zooBadge;
        if (badge) badge.textContent = count > 0 ? String(count) : '';
      },
    });
    root.append(ui.top, main, ui.dock, ui.scrim, ui.drawer, this.zoo.el, dropOverlay, toastEl);

    this.r = new MolZooRenderer(canvas);
    this.r.style = getStyle(this.settings.style);
    this.r.params = {
      seed: this.settings.seed,
      deform: this.settings.deform,
      representation: this.settings.representation,
      showHydrogens: this.settings.showHydrogens,
      light: this.lightParam(),
    };
    this.r.controls.addEventListener('change', () => this.scheduleCameraSave());
    this.bindDrop(root);
    this.bindKeys(canvas);
    new ResizeObserver(() => this.r.invalidate()).observe(main);
    this.refreshStyleUI();

    const cidParam = params.get('cid') ?? params.get('pubchem');
    const npParam = params.get('np');
    const bioParam = params.get('bio');
    const pdbParam = params.get('pdb');
    const uniprotParam = params.get('uniprot') ?? params.get('af');
    const directStudio = params.has('empty') || params.has('studio') || params.has('style') || params.has('sample') || !!cidParam || !!npParam || !!bioParam || !!pdbParam || !!uniprotParam;
    const zooParamRaw = (params.get('zoo') ?? '').toLowerCase();
    const zooDisabled = params.has('zoo') && (zooParamRaw === '0' || zooParamRaw === 'false' || zooParamRaw === 'off');
    const startInZoo = !zooDisabled && (params.has('zoo') || !directStudio);
    const initialZoo: ZooKey | undefined = ZOO_DECKS.some((d) => d.key === zooParamRaw) ? (zooParamRaw as ZooKey) : undefined;
    const layoutParam = (params.get('layout') ?? '').toLowerCase();
    if (layoutParam === 'circle' || layoutParam === 'orbit') {
      this.zoo.setLayout(layoutParam);
    }
    const sample = params.get('sample') ?? (params.has('empty') || cidParam || npParam || bioParam || pdbParam || uniprotParam ? null : 'paclitaxel');
    if (pdbParam) void this.fetchRCSB(pdbParam, params.get('assembly') === '1');
    else if (uniprotParam) void this.fetchAlphaFold(uniprotParam);
    else if (bioParam) void this.loadBioSample(bioParam);
    else if (cidParam) void this.fetchPubChem(cidParam);
    else if (npParam) void this.fetchNP(npParam);
    else if (sample) void this.loadSample(sample).then(() => this.safeStartNote && this.showError(this.safeStartNote));
    else if (this.safeStartNote) this.showError(this.safeStartNote);

    if (startInZoo) void this.zoo.open(initialZoo);
  }

  private buildPanel(): { top: HTMLElement; dock: HTMLElement; drawer: HTMLElement; scrim: HTMLElement } {
    const els = this.els;
    const file = h('input', { type: 'file', accept: '.sdf,.mol,.mol2,.xyz,.pdb,.pdb.gz,.ent,.cif,.mmcif,.cif.gz,.bcif,.smi,.smiles,.json', class: 'hidden', id: 'file' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (f) await this.loadUploadedFile(f);
      file.value = '';
    });

    const overlayLigFile = h('input', { type: 'file', accept: '.sdf,.mol,.mol2,.xyz,.pdb', class: 'hidden', id: 'overlayLigFile' }) as HTMLInputElement;
    overlayLigFile.addEventListener('change', async () => {
      const f = overlayLigFile.files?.[0];
      if (f) await this.overlayDockedLigandFile(f);
      overlayLigFile.value = '';
    });
    els.overlayLigFile = overlayLigFile;

    // Reusable RCSB PDB live lookup helper (4-char PDB ID, UniProt ID, or keyword search with clickable hits)
    const makeRcsbLookup = (
      placeholder: string,
      ariaLabel: string,
      opts: { withAssemblyToggle?: boolean; defaultAssembly?: boolean } = {},
    ) => {
      const input = h('input', { class: 'grow', placeholder, 'aria-label': ariaLabel }) as HTMLInputElement;
      const btn = h('button', { type: 'button' }, 'RCSB PDB');
      const hitsBox = h('div', { class: 'pdb-hits hidden' });
      const asmChk = opts.withAssemblyToggle
        ? (h('input', { type: 'checkbox', ...(opts.defaultAssembly ? { checked: 'true' } : {}) }) as HTMLInputElement)
        : null;
      const useAsm = () => (asmChk ? asmChk.checked : !!opts.defaultAssembly);
      const run = async () => {
        const q = input.value.trim();
        if (!q) return;
        hitsBox.classList.add('hidden');
        if (looksLikePdbId(q)) {
          await this.fetchRCSB(q, useAsm());
        } else if (looksLikeUniProtId(q)) {
          await this.fetchAlphaFold(q);
        } else {
          this.showStatus(`Searching RCSB PDB for "${q}"…`);
          try {
            const hits = await searchRCSB(q, 6);
            if (hits.length === 0) {
              this.showError(`No RCSB PDB structures found for "${q}".`);
            } else {
              hitsBox.replaceChildren(
                ...hits.map((hit) => {
                  const meta = [hit.method, hit.resolution ? `${hit.resolution.toFixed(1)} A` : ''].filter(Boolean).join(' · ');
                  const row = h(
                    'button',
                    { type: 'button', class: 'pdb-hit' },
                    h('span', { class: 'pdb-hit-id' }, hit.pdbId),
                    h('span', { class: 'pdb-hit-title' }, hit.title.length > 56 ? hit.title.slice(0, 55) + '…' : hit.title),
                    ...(meta ? [h('span', { class: 'pdb-hit-meta' }, meta)] : []),
                  );
                  row.addEventListener('click', () => {
                    input.value = hit.pdbId;
                    hitsBox.classList.add('hidden');
                    void this.fetchRCSB(hit.pdbId, useAsm());
                  });
                  return row;
                }),
              );
              hitsBox.classList.remove('hidden');
            }
          } catch (e) {
            this.showError((e as Error).message);
          } finally {
            this.showStatus('');
          }
        }
      };
      btn.addEventListener('click', () => void run());
      input.addEventListener('keydown', (e) => e.key === 'Enter' && void run());
      return { input, btn, hitsBox, asmChk };
    };

    const loadBioSelectValue = (val: string) => {
      if (!val) return;
      if (val.startsWith('bio:')) void this.loadBioSample(val.slice(4));
      else if (val.startsWith('pdb:')) void this.fetchRCSB(val.slice(4), false);
      else if (val.startsWith('pdbasm:')) void this.fetchRCSB(val.slice(7), true);
      else if (val.startsWith('af:')) void this.fetchAlphaFold(val.slice(3));
    };

    // ---- 1) PROTEINS & ENZYMES DATABASE + CURATED GALLERY ----
    const protPdb = makeRcsbLookup('PDB ID (1LYZ, 1TIM) or protein name…', 'Search Proteins in RCSB PDB', { withAssemblyToggle: true });
    els.pdbInput = protPdb.input;
    els.pdbAsmChk = protPdb.asmChk!;

    const afInput = h('input', {
      class: 'grow',
      placeholder: 'UniProt ID (P04637, P01308, P00533)…',
      'aria-label': 'Fetch AlphaFold structure by UniProt ID',
    }) as HTMLInputElement;
    const afBtn = h('button', { type: 'button' }, 'AlphaFold');
    const doAF = () => void this.fetchAlphaFold(afInput.value);
    afBtn.addEventListener('click', doAF);
    afInput.addEventListener('keydown', (e) => e.key === 'Enter' && doAF());
    els.afInput = afInput;

    const protQuick = h(
      'div',
      { class: 'chips' },
      ...[
        { label: 'TIM Barrel', action: () => void this.loadBioSample('1tim') },
        { label: 'Ubiquitin', action: () => void this.loadBioSample('1ubq') },
        { label: 'GFP Barrel', action: () => void this.loadBioSample('1ema') },
        { label: 'Lysozyme (1LYZ)', action: () => void this.fetchRCSB('1LYZ', false) },
        { label: 'Myoglobin (1MBN)', action: () => void this.fetchRCSB('1MBN', false) },
        { label: 'Insulin (AF)', action: () => { afInput.value = 'P01308'; void this.fetchAlphaFold('P01308'); } },
        { label: 'p53 (AF)', action: () => { afInput.value = 'P04637'; void this.fetchAlphaFold('P04637'); } },
        { label: 'EGFR (AF)', action: () => { afInput.value = 'P00533'; void this.fetchAlphaFold('P00533'); } },
      ].map((c) => {
        const b = h('button', { class: 'chip', type: 'button' }, c.label);
        b.addEventListener('click', c.action);
        return b;
      }),
    );

    const protGallerySel = h(
      'select',
      { 'aria-label': 'Proteins and enzymes gallery' },
      h('option', { value: '' }, 'Proteins & enzymes gallery…'),
      h(
        'optgroup',
        { label: 'Bundled 3D Proteins (instant)' },
        ...samplesForModality('protein').map((s) => h('option', { value: `bio:${s.id}` }, `${s.name} · ${s.tag}`)),
      ),
      h(
        'optgroup',
        { label: 'More Proteins (live RCSB / AlphaFold fetch)' },
        ...extraBioSamplesForModality('protein').map((s) =>
          h('option', { value: s.source === 'alphafold' ? `af:${s.accession}` : `${s.bioAssembly ? 'pdbasm' : 'pdb'}:${s.accession}` }, s.label),
        ),
      ),
    ) as HTMLSelectElement;
    protGallerySel.addEventListener('change', () => {
      loadBioSelectValue(protGallerySel.value);
      protGallerySel.value = '';
    });

    // ---- 2) DNA & RNA DATABASE + CURATED GALLERY ----
    const naPdb = makeRcsbLookup('PDB ID (1BNA, 1DCG, 2OEU) or RNA/DNA keyword…', 'Search DNA and RNA in RCSB PDB');
    els.naPdbInput = naPdb.input;

    const naQuick = h(
      'div',
      { class: 'chips' },
      ...[
        { label: 'B-DNA (1BNA)', action: () => void this.loadBioSample('1bna') },
        { label: 'Z-DNA (1DCG)', action: () => void this.loadBioSample('1dcg') },
        { label: 'G-Quad (1KF1)', action: () => void this.loadBioSample('1kf1') },
        { label: 'tRNA (1EHZ)', action: () => void this.loadBioSample('1ehz') },
        { label: 'Riboswitch (2GIS)', action: () => void this.loadBioSample('2gis') },
        { label: 'Ribozyme (2OEU)', action: () => void this.loadBioSample('2oeu') },
        { label: 'A-DNA (1ANA)', action: () => void this.fetchRCSB('1ANA', false) },
        { label: 'HIV TAR RNA', action: () => void this.fetchRCSB('1ANR', false) },
      ].map((c) => {
        const b = h('button', { class: 'chip', type: 'button' }, c.label);
        b.addEventListener('click', c.action);
        return b;
      }),
    );

    const bundledDna = samplesForModality('nucleic').filter((s) => s.nucleicType === 'dna');
    const bundledRna = samplesForModality('nucleic').filter((s) => s.nucleicType === 'rna');
    const extraDna = extraBioSamplesForModality('nucleic').filter((s) => s.nucleicType === 'dna');
    const extraRna = extraBioSamplesForModality('nucleic').filter((s) => s.nucleicType === 'rna');
    const naGallerySel = h(
      'select',
      { 'aria-label': 'DNA and RNA gallery' },
      h('option', { value: '' }, 'DNA & RNA gallery…'),
      h('optgroup', { label: 'Bundled 3D DNA Folds (instant)' }, ...bundledDna.map((s) => h('option', { value: `bio:${s.id}` }, `${s.name} · ${s.tag}`))),
      h('optgroup', { label: 'Bundled 3D RNA Folds (instant)' }, ...bundledRna.map((s) => h('option', { value: `bio:${s.id}` }, `${s.name} · ${s.tag}`))),
      h('optgroup', { label: 'More DNA (live RCSB fetch)' }, ...extraDna.map((s) => h('option', { value: `pdb:${s.accession}` }, s.label))),
      h('optgroup', { label: 'More RNA (live RCSB fetch)' }, ...extraRna.map((s) => h('option', { value: `pdb:${s.accession}` }, s.label))),
    ) as HTMLSelectElement;
    naGallerySel.addEventListener('change', () => {
      loadBioSelectValue(naGallerySel.value);
      naGallerySel.value = '';
    });

    // ---- 3) BIOMOLECULAR COMPLEXES DATABASE + CURATED GALLERY ----
    const cxPdb = makeRcsbLookup('PDB ID (1HSG, 4OO8, 5GGS) or complex keyword…', 'Search Biomolecular Complexes in RCSB PDB', {
      withAssemblyToggle: true,
      defaultAssembly: false,
    });
    els.cxPdbInput = cxPdb.input;

    const cxQuick = h(
      'div',
      { class: 'chips' },
      ...[
        { label: 'HIV Protease+Drug', action: () => void this.loadBioSample('1hsg') },
        { label: 'Zinc Finger+DNA', action: () => void this.loadBioSample('1zaa') },
        { label: 'CRISPR-Cas9', action: () => void this.loadBioSample('4oo8') },
        { label: 'Antibody (7E23)', action: () => void this.loadBioSample('7e23') },
        { label: 'PROTAC (5T35)', action: () => void this.loadBioSample('5t35') },
        { label: 'Kinase+Gleevec', action: () => void this.fetchRCSB('1IEP', false) },
        { label: 'Spike+ACE2', action: () => void this.fetchRCSB('6M0J', false) },
        { label: 'Nucleosome', action: () => void this.loadBioSample('1aoi') },
      ].map((c) => {
        const b = h('button', { class: 'chip', type: 'button' }, c.label);
        b.addEventListener('click', c.action);
        return b;
      }),
    );

    const cxGallerySel = h(
      'select',
      { 'aria-label': 'Biomolecular complexes gallery' },
      h('option', { value: '' }, 'Biomolecular complexes gallery…'),
      h(
        'optgroup',
        { label: 'Bundled 3D Complexes (instant)' },
        ...samplesForModality('complex').map((s) => h('option', { value: `bio:${s.id}` }, `${s.name} · ${s.tag}`)),
      ),
      h(
        'optgroup',
        { label: 'More Iconic Complexes (live RCSB fetch)' },
        ...extraBioSamplesForModality('complex').map((s) =>
          h('option', { value: `${s.bioAssembly ? 'pdbasm' : 'pdb'}:${s.accession}` }, s.label),
        ),
      ),
    ) as HTMLSelectElement;
    cxGallerySel.addEventListener('change', () => {
      loadBioSelectValue(cxGallerySel.value);
      cxGallerySel.value = '';
    });

    // Biomolecular Chains, Ligands & Binding Pockets Studio section (inside drawer!)
    const chainsStudioList = h('div', { class: 'entity-list' });
    const mixPresetsRow = h('div', { class: 'mix-presets' });
    const chainsStudioSec = h(
      'section',
      { class: 'chains-studio hidden', id: 'chainsStudioSec' },
      h('h2', {}, 'Chains, Ligands & Binding Pockets'),
      mixPresetsRow,
      chainsStudioList,
    );
    els.chainsStudioSec = chainsStudioSec;
    els.chainsStudioList = chainsStudioList;
    els.mixPresetsRow = mixPresetsRow;

    // Curated Natural Products dropdown (bundled 3D + on-demand natural products)
    const sampleSel = h(
      'select',
      { 'aria-label': 'Natural product gallery' },
      h('option', { value: '' }, 'Natural products gallery…'),
      h('optgroup', { label: 'Bundled 3D Natural Products' }, ...CURATED_SAMPLES.map((s) => h('option', { value: `sample:${s.id}` }, s.label))),
      h('optgroup', { label: 'More Natural Products (live fetch)' }, ...EXTRA_NATURAL_PRODUCTS.map((s) => h('option', { value: `np:${s.id}` }, s.label))),
    ) as HTMLSelectElement;
    sampleSel.addEventListener('change', () => {
      const v = sampleSel.value;
      if (!v) return;
      if (v.startsWith('sample:')) void this.loadSample(v.slice(7));
      else if (v.startsWith('np:')) void this.fetchNP(v.slice(3));
    });

    // PubChem search (Name, CID, InChIKey, or SMILES) + live autocomplete
    const pubchemList = h('datalist', { id: 'pubchem-suggest' });
    const pubchemInput = h('input', {
      class: 'grow',
      list: 'pubchem-suggest',
      placeholder: 'Name, CID, InChIKey, or SMILES…',
      'aria-label': 'Fetch from PubChem',
    }) as HTMLInputElement;
    const pubchemBtn = h('button', {}, 'PubChem');
    const doPubChem = () => void this.fetchPubChem(pubchemInput.value);
    pubchemBtn.addEventListener('click', doPubChem);
    pubchemInput.addEventListener('keydown', (e) => e.key === 'Enter' && doPubChem());
    pubchemInput.addEventListener('input', () => {
      clearTimeout(this.suggestTimer);
      const q = pubchemInput.value;
      this.suggestTimer = window.setTimeout(async () => {
        const items = await suggestCompounds(q);
        pubchemList.replaceChildren(...items.map((x) => h('option', { value: x })));
      }, 220);
    });

    // Natural Products search (COCONUT / NPAtlas / ChEMBL Natural Products / common names)
    const npInput = h('input', {
      class: 'grow',
      placeholder: 'Natural product, NPAtlas, ChEMBL…',
      'aria-label': 'Search natural products',
    }) as HTMLInputElement;
    const npBtn = h('button', {}, 'Fetch NP');
    const doNP = () => void this.fetchNP(npInput.value);
    npBtn.addEventListener('click', doNP);
    npInput.addEventListener('keydown', (e) => e.key === 'Enter' && doNP());

    const npQuick = h(
      'div',
      { class: 'chips' },
      ...['Artemisinin', 'Quercetin', 'Berberine', 'Morphine', 'Cholesterol', 'Lycopene'].map((name) => {
        const b = h('button', { class: 'chip', type: 'button' }, name);
        b.addEventListener('click', () => {
          npInput.value = name;
          void this.fetchNP(name);
        });
        return b;
      }),
    );

    const styleBtns = h('div', { class: 'styles', role: 'group', 'aria-label': 'Artistic style' });
    let lastGroup: string | null = null;
    allStyles().forEach((s, i) => {
      const grp = styleGroupOf(s.id);
      if (grp !== lastGroup) {
        if (lastGroup !== null) styleBtns.append(h('span', { class: 'sep', 'aria-hidden': 'true' }));
        styleBtns.append(h('span', { class: 'group-label', 'aria-hidden': 'true' }, grp));
        lastGroup = grp;
      }
      const b = h('button', { 'data-style': s.id, 'aria-pressed': 'false', title: i < 10 ? `${s.label} (${grp}, key ${i === 9 ? 0 : i + 1})` : `${s.label} (${grp})` }, s.label);
      b.addEventListener('click', () => this.chooseStyle(s.id));
      styleBtns.append(b);
    });
    styleBtns.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      styleBtns.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });

    const technique = h('p', { class: 'technique' });
    const seed = h('input', { type: 'number', value: String(this.settings.seed), min: '0', step: '1', style: 'width:80px', 'aria-label': 'Seed' }) as HTMLInputElement;
    seed.addEventListener('change', () => this.setSeed(parseInt(seed.value, 10) || 0));

    const deform = h('input', { id: 'deformRange', type: 'range', min: '0', max: '1', step: '0.05', value: String(this.settings.deform), 'aria-label': 'Artistic deformation amount' }) as HTMLInputElement;
    deform.addEventListener('change', () => this.setDeform(parseFloat(deform.value)));
    const deformBox = h('section', { class: 'ctl hidden' }, h('label', { id: 'deformTitle', for: 'deformRange' }, 'Melt'), deform);
    const deformWarn = h('span', { class: 'warn hidden', id: 'deformWarn', title: 'Artistic deformation: display mesh reshaped; atomic coordinates are unchanged.' }, 'Shape altered for art');

    const mkColor = (label: string) => h('input', { type: 'color', 'aria-label': label, title: label }) as HTMLInputElement;
    const colA = mkColor('Colour of rings and heteroatoms'), colB = mkColor('Colour of chains and edges');
    const onPick = () => this.setColors(colA.value, colB.value);
    colA.addEventListener('input', onPick);
    colB.addEventListener('input', onPick);
    const presets = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colour presets' });
    for (const [name, a, b] of GLASS_PRESETS) {
      const sw = h('button', { class: 'swatch', title: name, 'aria-label': `${name} glass`, 'data-a': a, 'data-b': b });
      sw.style.background = `linear-gradient(135deg, ${a} 0 55%, ${b} 55% 100%)`;
      sw.addEventListener('click', () => this.setColors(a, b));
      presets.append(sw);
    }
    const colReset = h('button', { class: 'quiet' }, 'Reset');
    colReset.addEventListener('click', () => this.setColors(null));
    const colorBox = h('section', { class: 'ctl hidden' }, presets, colA, colB, colReset);
    els.colorBox = colorBox;

    const faces = h('input', { type: 'checkbox', id: 'facesToggle' }) as HTMLInputElement;
    faces.checked = this.settings.faces !== false;
    faces.addEventListener('change', () => this.setFaces(faces.checked));
    const facesBox = h('section', { class: 'ctl hidden' }, h('label', { class: 'check' }, faces, ' Cartoon faces'));

    const ascii = h('input', { type: 'range', min: '0', max: '1', step: '0.01', value: String(this.settings.asciiAmount ?? 0.5), 'aria-label': 'Share of the picture drawn as text' }) as HTMLInputElement;
    const asciiOut = h('span', { class: 'note' }, '');
    ascii.addEventListener('input', () => this.setAsciiAmount(parseFloat(ascii.value)));
    const asciiBox = h('section', { class: 'ctl hidden' }, h('label', {}, 'Text'), ascii, asciiOut);

    const art = h('input', { type: 'checkbox', id: 'artToggle', class: 'hidden', tabindex: '-1', 'aria-hidden': 'true' }) as HTMLInputElement;
    art.checked = !!this.settings.artMode;
    art.addEventListener('change', () => this.setArtMode(art.checked));
    const modeSci = h('button', { id: 'modeScience', 'aria-pressed': 'true', title: 'Draw accurate molecular geometry' }, 'Science');
    const modeArt = h('button', { id: 'modeArt', 'aria-pressed': 'false', title: 'Sculpted art interpretation (ring medallions, disc atoms, etc.)' }, 'Art');
    modeSci.addEventListener('click', () => this.chooseMode(false));
    modeArt.addEventListener('click', () => this.chooseMode(true));
    const artBox = h('div', { class: 'mode', role: 'group', 'aria-label': 'Mode' }, modeSci, modeArt, art);
    const artWarn = h('span', { class: 'warn hidden', id: 'artWarn', title: 'Art mode: display mesh is reshaped for expression. Atomic coordinates are unchanged.' }, 'Shape altered for art');

    // Universal 3D Form selector: adapts cleanly between Small Molecules and Macromolecules (Ribbon / Surface)
    const repBtns = h('div', { class: 'mode', role: 'group', 'aria-label': '3D molecular form' });
    const reps: [Representation, string, string, string][] = [
      ['auto', 'Auto', 'Use this style’s signature 3D form', 'both'],
      ['ribbon', 'Ribbon', 'Richardson protein cartoon / nucleic base-pair ladder', 'macro'],
      ['surface', 'Surface', 'Adaptive Gaussian molecular surface', 'macro'],
      ['flow', 'Flow', 'Continuous unbroken calligraphic ribbon', 'small'],
      ['blob', 'Blob', 'One unified organic metaball sculpture', 'small'],
      ['ball-stick', 'Ball & Stick', 'Classic atoms and bonds', 'atomic'],
      ['sticks', 'Sticks', 'Licorice smooth rods', 'atomic'],
      ['spacefill', 'Spacefill', 'Van der Waals spheres', 'small'],
    ];
    for (const [id, label, title, scope] of reps) {
      const b = h('button', { 'data-rep': id, 'data-scope': scope, 'aria-pressed': String(this.settings.representation === id), title }, label);
      b.addEventListener('click', () => this.setRepresentation(id));
      repBtns.append(b);
    }

    // Scientific coloring schemes for macromolecules (Style | SS | Chain | pLDDT | Hydro | Rainbow | Base)
    const schemeBtns = h('div', { class: 'mode scheme-bar hidden', role: 'group', 'aria-label': 'Biomolecular coloring scheme' });
    const schemes: [MacroColorScheme, string, string][] = [
      ['style', 'Style', 'Use the artistic style palette'],
      ['ss', 'SS', 'Color by Secondary Structure (helix / sheet / loop)'],
      ['chain', 'Chain', 'Color each chain or entity distinctly'],
      ['plddt', 'pLDDT', 'AlphaFold / Boltz per-residue confidence'],
      ['hydrophobicity', 'Hydro', 'Kyte-Doolittle hydrophobicity'],
      ['rainbow', 'Rainbow', 'Sequence N-terminus to C-terminus spectrum'],
      ['base', 'Base', 'Nucleobase identity (A / T,U / G / C)'],
    ];
    for (const [sid, slabel, stitle] of schemes) {
      const b = h('button', { 'data-scheme': sid, 'aria-pressed': String((this.settings.colorScheme ?? 'style') === sid), title: stitle }, slabel);
      b.addEventListener('click', () => this.setColorScheme(sid));
      schemeBtns.append(b);
    }
    const hBtn = h('button', { class: 'toggle', 'aria-pressed': String(this.settings.showHydrogens), title: 'Show or hide hydrogen atoms (key H)' }, 'H');
    hBtn.addEventListener('click', () => this.setShowHydrogens(!this.settings.showHydrogens));

    const pocketQuickBtn = h('button', { type: 'button', class: 'toggle pocket-btn hidden', 'aria-pressed': 'false', title: 'Toggle 4.5 A binding pocket sidechains & non-covalent contacts' }, 'Pocket');
    pocketQuickBtn.addEventListener('click', () => this.toggleAllPockets());

    const chainsStudioBtn = h('button', { type: 'button', class: 'chains-open-btn hidden', title: 'Customize per-chain styles, binding pockets, and multi-style mix recipes' }, 'Chains & Mix');
    chainsStudioBtn.addEventListener('click', () => this.openDrawer('chains'));

    const resetSceneBtn = h('button', { type: 'button', class: 'quiet reset-scene-btn hidden', title: 'Reset styles, chains, pockets, 3D form & camera back to default' }, 'Reset');
    resetSceneBtn.addEventListener('click', () => this.resetScene());

    Object.assign(els, { facesBox, faces, asciiBox, ascii, asciiOut, artBox, art, modeSci, modeArt, repBtns, schemeBtns, hBtn, pocketQuickBtn, chainsStudioBtn, resetSceneBtn });
    els.chainBox = h('div', { class: 'mode targets hidden', role: 'group', 'aria-label': 'Apply style to component' });
    els.colA = colA;
    els.colB = colB;
    els.presets = presets;

    const size = h('select', { 'aria-label': 'Export size' }, ...[1024, 2048, 3072, 4096].map((n) => h('option', { value: String(n) }, `${n} × ${n}`))) as HTMLSelectElement;
    size.value = String(this.settings.exportSize);
    size.addEventListener('change', () => { this.settings.exportSize = parseInt(size.value, 10); this.saveSettings(); });
    const clear = h('input', { type: 'checkbox', id: 'exportTransparent' }) as HTMLInputElement;
    clear.checked = !!this.settings.exportTransparent;
    clear.addEventListener('change', () => { this.settings.exportTransparent = clear.checked; this.saveSettings(); });
    const clearBox = h('label', { class: 'check', title: 'Export without the white paper background' }, clear, ' Transparent background');
    const exportBtn = h('button', { class: 'primary', title: 'Export 300-DPI PNG, layered Photoshop (.psd), or Adobe Illustrator (.svg)' }, 'Export');
    exportBtn.addEventListener('click', () => void this.downloadPNG());
    const psdDrawerBtn = h('button', { type: 'button', title: 'Export layered 300-DPI Adobe Photoshop .psd (separate layers per chain/ligand on complexes)' }, 'Photoshop (.psd)') as HTMLButtonElement;
    psdDrawerBtn.addEventListener('click', () => void this.downloadPSD(psdDrawerBtn));
    const svgDrawerBtn = h('button', { type: 'button', title: 'Export editable 300-DPI Adobe Illustrator .svg (separate <g> layers & live vector text)' }, 'Illustrator (.svg)') as HTMLButtonElement;
    svgDrawerBtn.addEventListener('click', () => void this.downloadSVG(svgDrawerBtn));
    const galleryBtn = h('button', {}, 'Same-view gallery');
    galleryBtn.addEventListener('click', () => void this.showGallery());
    const resetBtn = h('button', {}, 'Reset view');
    resetBtn.addEventListener('click', () => this.r.resetCamera());
    const camBtn = h('button', {}, 'Copy camera');
    camBtn.addEventListener('click', () => {
      const json = JSON.stringify(this.r.getCameraState());
      (navigator.clipboard ? navigator.clipboard.writeText(json) : Promise.reject(new Error('no clipboard')))
        .then(() => (camBtn.textContent = 'Copied'))
        .catch(() => { camBtn.textContent = 'Copy blocked'; this.showError(`Camera: ${json}`); });
      setTimeout(() => (camBtn.textContent = 'Copy camera'), 1200);
    });

    els.styleBtns = styleBtns;
    els.technique = technique;
    els.deformBox = deformBox;
    els.deform = deform;
    els.seed = seed;
    els.info = h('div', { class: 'info' }, 'No molecule loaded.');
    els.error = h('div', { class: 'error' });
    els.status = h('div', { class: 'status-pill' });
    els.sampleSel = sampleSel;

    const lightPad = h('div', { id: 'lightPad', class: 'pad', role: 'group', 'aria-label': 'Where the lights stand' });
    const lightColor = h('input', { id: 'lightColor', type: 'color', value: '#ffffff', 'aria-label': 'Colour of the selected light', title: 'Colour of the selected light' }) as HTMLInputElement;
    const lightOn = h('button', { id: 'sunBtn', 'aria-pressed': 'false', title: 'Sunlight with cast shadows' }, 'Sun');
    const lightAdd = h('button', { id: 'lightAdd', title: 'Add a light', 'aria-label': 'Add a light' }, '+');
    const lightDel = h('button', { id: 'lightDel', title: 'Remove the selected light', 'aria-label': 'Remove the selected light' }, '−');
    const padXY = (e: PointerEvent) => {
      const b = lightPad.getBoundingClientRect(), R = b.width / 2;
      return onPad((e.clientX - b.left - R) / R, -(e.clientY - b.top - R) / R);
    };
    const moveSel = (x: number, y: number) => {
      const ls = this.padLights().map((l) => ({ ...l }));
      ls[this.lightSel] = { ...ls[this.lightSel], ...onPad(x, y) };
      this.setLights(ls);
    };
    let dragging = false;
    lightPad.addEventListener('pointerdown', (e) => {
      const dot = (e.target as HTMLElement).closest('.dot') as HTMLElement | null;
      if (dot) this.lightSel = Number(dot.dataset.i);
      const p = padXY(e);
      if (!dot) moveSel(p.x, p.y);
      else this.setLights(this.padLights());
      dragging = true;
      lightPad.setPointerCapture(e.pointerId);
      e.preventDefault();
      (lightPad.children[this.lightSel] as HTMLElement | undefined)?.focus();
    });
    lightPad.addEventListener('pointermove', (e) => { if (dragging) { const p = padXY(e); moveSel(p.x, p.y); } });
    const endDrag = () => { dragging = false; };
    lightPad.addEventListener('pointerup', endDrag);
    lightPad.addEventListener('pointercancel', endDrag);
    lightColor.addEventListener('input', () => {
      const ls = this.padLights().map((l) => ({ ...l }));
      ls[this.lightSel].color = lightColor.value;
      this.setLights(ls);
    });
    lightOn.addEventListener('click', () => this.setLights(this.settings.sun ? null : this.padLights()));
    lightAdd.addEventListener('click', () => this.addLight());
    lightDel.addEventListener('click', () => this.removeLight());
    Object.assign(els, { lightOn, lightPad, lightAdd, lightDel, lightColor });
    this.syncLightUI();

    els.name = h('span', { class: 'name' });
    const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
    els.hint = h('button', { class: 'quiet hint hidden', id: 'ownHint', title: 'Open a local .sdf, .mol, .mol2, .xyz or .pdb file.' }, touch ? 'or open a file' : 'or drop an .sdf / .xyz');
    els.hint.addEventListener('click', () => file.click());

    const openBtn = h('button', {}, 'Open file…');
    const uploadTopBtn = h('button', { type: 'button', title: 'Upload local .pdb, .cif, .cif.gz, .bcif, .sdf, .mol2, .xyz, .molzoo.json or .zoo.json' }, 'Upload');
    uploadTopBtn.addEventListener('click', () => file.click());
    const downloadSdfBtn = h('button', { type: 'button', title: 'Download the loaded 3D structure (.sdf for small molecules, .pdb for macromolecules)' }, 'Download .sdf');
    downloadSdfBtn.addEventListener('click', () => this.downloadStructure());
    els.downloadStructBtn = downloadSdfBtn;
    const saveRecipeBtn = h('button', { type: 'button', title: 'Save shareable multi-style scene recipe (.molzoo.json)' }, 'Save Recipe');
    saveRecipeBtn.addEventListener('click', () => this.downloadRecipe());
    openBtn.addEventListener('click', () => file.click());
    const searchBtn = h('button', {}, 'Databases');
    const addZooBtn = h('button', { type: 'button', class: 'zoo-add-btn', title: 'Save the current specimen and styles into your 3D Molecular Zoo' }, '+ Zoo') as HTMLButtonElement;
    addZooBtn.addEventListener('click', () => void this.addCurrentToZoo(addZooBtn));
    const zooBadge = h('span', { class: 'zoo-badge' }, '');
    els.zooBadge = zooBadge;
    const zooBtn = h('button', { type: 'button', class: 'zoo-open-btn', title: 'Open your 3D spherical Molecular Zoo atlas' }, 'Zoo', zooBadge);
    zooBtn.addEventListener('click', () => {
      this.els.toast?.classList.add('hidden');
      void this.zoo.open();
    });
    const moreBtn = h('button', { id: 'moreBtn', class: 'round', 'aria-label': 'More', 'aria-expanded': 'false', title: 'More' }, '···');
    const closeBtn = h('button', { class: 'round', 'aria-label': 'Close' }, '×');
    const scrim = h('div', { class: 'scrim hidden' });

    // Modality-aware Databases & Curated Galleries switcher inside the Studio Drawer
    const dbTabs = h('div', { class: 'db-tabs', role: 'tablist', 'aria-label': 'Database modality' });
    const dbPaneSmall = h(
      'div',
      { class: 'db-pane', 'data-db-mod': 'small-molecule' },
      h('h3', { class: 'db-sub' }, 'PubChem'),
      h('div', { class: 'row nowrap' }, pubchemInput, pubchemList, pubchemBtn),
      h('h3', { class: 'db-sub' }, 'Natural Products'),
      h('div', { class: 'row nowrap' }, npInput, npBtn),
      npQuick,
      sampleSel,
    );
    const dbPaneProt = h(
      'div',
      { class: 'db-pane hidden', 'data-db-mod': 'protein' },
      h('h3', { class: 'db-sub' }, 'RCSB PDB'),
      h('div', { class: 'row nowrap' }, protPdb.input, protPdb.btn),
      h('label', { class: 'check' }, protPdb.asmChk!, ' Prefer Biological Assembly'),
      protPdb.hitsBox,
      h('h3', { class: 'db-sub' }, 'AlphaFold DB (pLDDT)'),
      h('div', { class: 'row nowrap' }, afInput, afBtn),
      protQuick,
      protGallerySel,
    );
    const dbPaneNucleic = h(
      'div',
      { class: 'db-pane hidden', 'data-db-mod': 'nucleic' },
      h('h3', { class: 'db-sub' }, 'RCSB PDB (DNA & RNA)'),
      h('div', { class: 'row nowrap' }, naPdb.input, naPdb.btn),
      naPdb.hitsBox,
      naQuick,
      naGallerySel,
    );
    const dbPaneComplex = h(
      'div',
      { class: 'db-pane hidden', 'data-db-mod': 'complex' },
      h('h3', { class: 'db-sub' }, 'RCSB PDB (Complexes)'),
      h('div', { class: 'row nowrap' }, cxPdb.input, cxPdb.btn),
      h('label', { class: 'check' }, cxPdb.asmChk!, ' Prefer Biological Assembly'),
      cxPdb.hitsBox,
      cxQuick,
      cxGallerySel,
    );
    const dbPanes: Record<Modality, HTMLElement> = {
      'small-molecule': dbPaneSmall,
      protein: dbPaneProt,
      nucleic: dbPaneNucleic,
      complex: dbPaneComplex,
    };
    const setDrawerDbMod = (mod: Modality) => {
      dbTabs.querySelectorAll<HTMLButtonElement>('button[data-db-mod]').forEach((b) => {
        b.setAttribute('aria-selected', String(b.dataset.dbMod === mod));
      });
      for (const [k, pane] of Object.entries(dbPanes)) {
        pane.classList.toggle('hidden', k !== mod);
      }
    };
    for (const mod of ['small-molecule', 'protein', 'nucleic', 'complex'] as Modality[]) {
      const th = MODALITY_THEMES[mod];
      const tb = h(
        'button',
        { type: 'button', role: 'tab', class: 'db-tab', 'data-db-mod': mod, 'aria-selected': String(mod === this.activeModality) },
        th.shortLabel,
      );
      tb.style.setProperty('--tab-accent', th.accent);
      tb.style.setProperty('--tab-tint', th.tint);
      tb.addEventListener('click', () => setDrawerDbMod(mod));
      dbTabs.append(tb);
    }
    els.dbTabs = dbTabs;
    this.syncDrawerDbTab = setDrawerDbMod;

    const martinLink = h('a', { href: 'https://martin-steinegger.github.io/molart/', target: '_blank', rel: 'noopener noreferrer' }, 'Martin Steinegger\'s MolArt');
    const drawer = h(
      'aside',
      { class: 'drawer', 'aria-label': 'More', inert: '' },
      h('header', {}, h('h1', {}, 'MolZoo Studio'), closeBtn),
      chainsStudioSec,
      h(
        'section',
        { id: 'bioDbSec' },
        h('h2', {}, 'Databases & Galleries'),
        dbTabs,
        dbPaneSmall,
        dbPaneProt,
        dbPaneNucleic,
        dbPaneComplex,
      ),
      h(
        'section',
        {},
        h('h2', {}, 'Files & Scene Recipes'),
        h('div', { class: 'row' }, openBtn, downloadSdfBtn, saveRecipeBtn, file, overlayLigFile),
      ),
      h(
        'section',
        {},
        h('h2', {}, 'Picture & Design Export'),
        h('div', { class: 'row' }, h('label', {}, 'Seed ', seed), size),
        h('div', { class: 'row' }, clearBox),
        h('div', { class: 'row' }, psdDrawerBtn, svgDrawerBtn),
        h('div', { class: 'row' }, resetBtn, camBtn, galleryBtn),
      ),
      h('section', {}, h('h2', {}, 'Light'), h('div', { class: 'row light' }, lightPad, h('div', { class: 'lightside' }, lightOn, h('div', { class: 'row' }, lightAdd, lightDel, lightColor)))),
      h('section', {}, h('h2', {}, 'Style'), technique),
      h('section', {}, h('h2', {}, 'Specimen Details'), els.info, h('p', { class: 'technique' }, 'Drag to rotate, scroll to zoom, right-drag to pan. R resets view; H toggles hydrogens; keys 1-9 and 0 switch styles.')),
      h('section', {}, h('h2', {}, 'Inspiration & Credits'), h('p', { class: 'technique' }, 'MolZoo was highly inspired by ', martinLink, '. Thank you for creating such an inspiring foundation.')),
    );

    const setDrawer = (open: boolean) => {
      drawer.classList.toggle('open', open);
      drawer.toggleAttribute('inert', !open);
      scrim.classList.toggle('hidden', !open);
      drawer.parentElement?.classList.toggle('sheet-open', open);
      moreBtn.setAttribute('aria-expanded', String(open));
    };
    this.openDrawer = (focusSection?: string) => {
      setDrawerDbMod(this.activeModality);
      setDrawer(true);
      setTimeout(() => {
        if (focusSection === 'chains') {
          chainsStudioSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (this.activeModality === 'small-molecule') {
          pubchemInput.focus();
        } else if (this.activeModality === 'protein') {
          protPdb.input.focus();
        } else if (this.activeModality === 'nucleic') {
          naPdb.input.focus();
        } else {
          cxPdb.input.focus();
        }
      }, 120);
    };
    this.closeDrawer = () => setDrawer(false);
    moreBtn.addEventListener('click', () => {
      const opening = !drawer.classList.contains('open');
      if (opening) setDrawerDbMod(this.activeModality);
      setDrawer(opening);
    });
    searchBtn.addEventListener('click', () => this.openDrawer('db'));
    closeBtn.addEventListener('click', () => setDrawer(false));
    scrim.addEventListener('click', () => setDrawer(false));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        setDrawer(false);
        if (this.zoo?.isOpen()) this.zoo.close();
      }
    });

    // Color-Coded Top Modality Switcher ("Where am I?": Small Molecules | Proteins | DNA & RNA | Complexes)
    const modalityTabs = h('div', { class: 'modality-tabs', role: 'tablist', 'aria-label': 'Molecular modality' });
    for (const mod of ['small-molecule', 'protein', 'nucleic', 'complex'] as Modality[]) {
      const th = MODALITY_THEMES[mod];
      const iconWrap = h('span', { class: 'mod-icon', 'aria-hidden': 'true' });
      iconWrap.innerHTML = th.iconSvg;
      const tb = h(
        'button',
        {
          type: 'button',
          role: 'tab',
          class: 'mod-tab',
          'data-mod': mod,
          'aria-selected': String(mod === this.activeModality),
          title: th.description,
        },
        iconWrap,
        h('span', {}, th.shortLabel),
      );
      tb.style.setProperty('--tab-accent', th.accent);
      tb.style.setProperty('--tab-tint', th.tint);
      tb.addEventListener('click', () => void this.switchModality(mod));
      modalityTabs.append(tb);
    }
    els.modalityTabs = modalityTabs;

    // Context-aware quick starter specimen pills (updates automatically when switching modality!)
    const exemplarBtns = h('div', { class: 'exemplars', role: 'group', 'aria-label': 'Curated specimens' });
    const customPill = h('button', { type: 'button', class: 'ex-pill custom-pill hidden', 'aria-pressed': 'true' });
    customPill.addEventListener('click', () => this.r.resetCamera());
    els.customPill = customPill;
    els.exemplarBtns = exemplarBtns;
    this.rebuildExemplarBar();

    const top = h(
      'div',
      { class: 'top' },
      h('div', { class: 'brand' }, h('h1', {}, 'MolZoo'), els.name, els.hint),
      h('div', { class: 'nav-center' }, modalityTabs, exemplarBtns),
      h('div', { class: 'row' }, addZooBtn, zooBtn, uploadTopBtn, searchBtn, moreBtn, exportBtn),
    );
    const statement = h('div', { class: 'statement hidden', role: 'note', 'aria-live': 'polite' });
    els.statement = statement;
    const dock = h(
      'footer',
      { class: 'dock' },
      statement,
      h('div', { class: 'context' }, deformBox, colorBox, facesBox, asciiBox),
      styleBtns,
      h('div', { class: 'bar' }, artBox, repBtns, schemeBtns, hBtn, pocketQuickBtn, chainsStudioBtn, els.chainBox, resetSceneBtn, artWarn, deformWarn),
    );
    return { top, dock, drawer, scrim };
  }

  private refreshStyleUI() {
    const st = getStyle(this.settings.style);
    const assigned = this.chainAssign();
    const hasEntityMix = this.molecule?.bio
      ? Object.values(this.entityOverrides).some((o) => !!o.style && o.style.id !== st.id)
      : false;
    const targetOverride = this.target ? this.entityOverrides[this.target]?.style?.id : undefined;
    const shownStyle = this.target
      ? targetOverride ?? assigned[this.target] ?? st.id
      : Object.keys(assigned).length || hasEntityMix
        ? ''
        : st.id;
    const usedStyleIds = new Set<string>();
    if (this.molecule?.bio) {
      for (const e of this.molecule.bio.entities) {
        const ov = this.entityOverrides[e.id];
        const vis = ov && typeof ov.visible === 'boolean' ? ov.visible : (e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket');
        if (!vis) continue;
        usedStyleIds.add(ov?.style?.id ?? assigned[e.id] ?? st.id);
      }
    }
    const row = this.els.styleBtns;
    let firstInUse: HTMLButtonElement | null = null;
    row.querySelectorAll('button').forEach((b) => {
      const sid = b.dataset.style ?? '';
      const on = sid === shownStyle;
      const inUse = !shownStyle && usedStyleIds.has(sid);
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('in-use', inUse);
      if (inUse && !firstInUse) firstInUse = b;
      if (on && row.clientWidth > 0) row.scrollLeft = Math.max(0, b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2);
    });
    if (!shownStyle && firstInUse && row.clientWidth > 0) {
      const b = firstInUse as HTMLButtonElement;
      const visLeft = row.scrollLeft;
      const visRight = visLeft + row.clientWidth;
      const bLeft = b.offsetLeft - row.offsetLeft;
      if (bLeft < visLeft || bLeft + b.offsetWidth > visRight) {
        row.scrollLeft = Math.max(0, bLeft - (row.clientWidth - b.offsetWidth) / 2);
      }
    }
    const cap = getStyle(shownStyle || st.id);
    this.els.deformBox.classList.toggle('hidden', !cap.deformable);
    const dt = document.getElementById('deformTitle');
    if (dt) dt.textContent = cap.deformLabel ?? 'Melt';
    this.els.deform.title = cap.deformHint ?? 'Artistic deformation (opt-in)';
    (this.els.deform as HTMLInputElement).value = String(this.settings.deform);
    document.getElementById('deformWarn')?.classList.toggle('hidden', !(cap.deformable && this.settings.deform > 0));

    const used = [
      st,
      ...Object.values(assigned).map((id) => getStyle(id)),
      ...Object.values(this.entityOverrides).filter((o) => !!o.style).map((o) => o.style!),
    ];
    this.els.facesBox.classList.toggle('hidden', !used.some((x) => x.faces));
    const modes = this.chainArtAssign();
    const mainArt = !!this.settings.artMode;
    const shownArt: boolean | null = this.target ? modes[this.target] ?? mainArt : Object.keys(modes).length ? null : mainArt;
    const compIds = this.molecule ? this.molecule.components.map((c) => c.id) : [];
    const anyArt = compIds.length
      ? compIds.some((c) => (modes[c] ?? mainArt) && !!getStyle(assigned[c] ?? st.id).art)
      : mainArt && !!st.art;

    this.els.technique.textContent = shownArt && cap.art ? cap.art.note : cap.technique;
    this.els.technique.title = this.els.technique.textContent;
    if (this.els.statement) {
      if (cap.statement) {
        this.els.statement.replaceChildren(
          h('strong', {}, cap.statement.title),
          document.createTextNode(': ' + cap.statement.body),
        );
        this.els.statement.classList.remove('hidden');
      } else {
        this.els.statement.classList.add('hidden');
      }
    }
    this.els.modeSci.setAttribute('aria-pressed', String(shownArt === false));
    this.els.modeArt.setAttribute('aria-pressed', String(shownArt === true));
    const hasArt = shownStyle ? !!cap.art : used.some((x) => x.art);
    // Hide the Science/Art toggle completely when the active style has no Art mode (zero dead/no-op buttons!)
    this.els.artBox.classList.toggle('hidden', !hasArt);
    this.els.modeArt.classList.toggle('none', !hasArt);
    document.getElementById('artWarn')?.classList.toggle('hidden', !anyArt);

    // Adapt representation pills & scientific color scheme pills strictly to what is clickable & real for the loaded modality & target!
    const bio = this.molecule?.bio;
    const isMacro = !!bio;
    const targetOv = this.target ? this.entityOverrides[this.target] : undefined;
    const visibleBioEntities = bio
      ? bio.entities.filter((e) => {
          const ov = this.entityOverrides[e.id];
          if (ov && typeof ov.visible === 'boolean') return ov.visible;
          return e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket';
        })
      : [];
    const visiblePolyAtoms = bio
      ? visibleBioEntities
          .filter((e) => e.kind === 'protein' || e.kind === 'dna' || e.kind === 'rna')
          .reduce((s, e) => s + e.atomIndices.length, 0)
      : 0;
    const targetEnt = bio && this.target ? bio.entities.find((e) => e.id === this.target) : null;
    const isSmallForm = !isMacro || (targetEnt != null && (targetEnt.kind === 'ligand' || targetEnt.kind === 'glycan'));
    const isIonTarget = targetEnt?.kind === 'ion';
    const isPocketTarget = targetEnt?.kind === 'pocket';
    const isPureNucleic = isMacro && (targetEnt
      ? targetEnt.kind === 'dna' || targetEnt.kind === 'rna'
      : bio!.summary.proteins === 0 && (bio!.summary.dna > 0 || bio!.summary.rna > 0));
    const supportsAtomicMacro = isSmallForm || (targetEnt ? targetEnt.atomIndices.length <= 4500 : visiblePolyAtoms <= 4500);

    const isRepHidden = (id: string, scope: string): boolean => {
      if (isIonTarget) return true;
      if (isPocketTarget) return id !== 'auto' && id !== 'surface';
      if (isSmallForm) return scope === 'macro';
      return scope === 'small' || (scope === 'atomic' && !supportsAtomicMacro);
    };

    // If user switched from a small/compact structure or target into an incompatible form, snap back to 'auto'
    const curRep = targetOv?.representation ?? this.settings.representation;
    const curBtn = this.els.repBtns.querySelector<HTMLButtonElement>(`button[data-rep="${curRep}"]`);
    const repHiddenNow = !curBtn || isRepHidden(curRep, curBtn.dataset.scope ?? 'both');
    if (repHiddenNow && curRep !== 'auto') {
      if (targetOv?.representation) {
        delete targetOv.representation;
        this.applyEntityOverrides();
      } else {
        this.settings.representation = 'auto';
        this.r.setParams({ representation: 'auto' });
      }
    }

    const activeRep = targetOv?.representation ?? this.settings.representation;
    this.els.repBtns.classList.toggle('hidden', isIonTarget);
    this.els.repBtns.querySelectorAll<HTMLButtonElement>('button[data-rep]').forEach((b) => {
      const id = b.dataset.rep ?? '';
      const scope = b.dataset.scope ?? 'both';
      if (id === 'ribbon') {
        b.textContent = isPureNucleic ? 'Ladder' : 'Ribbon';
        b.title = isPureNucleic ? 'Nucleic acid backbone ribbon and base-pair ladder' : 'Richardson protein cartoon / nucleic base-pair ladder';
      }
      b.classList.toggle('hidden', isRepHidden(id, scope));
      b.setAttribute('aria-pressed', String(id === activeRep));
    });

    if (this.els.schemeBtns) {
      const targetIsPolymer = !targetEnt || targetEnt.kind === 'protein' || targetEnt.kind === 'dna' || targetEnt.kind === 'rna';
      const hasNucleic = !!(bio && (targetEnt
        ? targetEnt.kind === 'dna' || targetEnt.kind === 'rna'
        : bio.summary.dna > 0 || bio.summary.rna > 0));
      const hasProtein = !!(bio && (targetEnt ? targetEnt.kind === 'protein' : bio.summary.proteins > 0));
      const hasPlddt = !!(bio && hasProtein && bio.isPredictedConfidence);
      const hasMultiEntity = !targetEnt && visibleBioEntities.length >= 2;
      let curScheme = targetOv?.colorScheme ?? this.settings.colorScheme ?? 'style';
      const schemeUnavailable = (sid: string) =>
        (sid === 'base' && !hasNucleic) ||
        ((sid === 'ss' || sid === 'hydrophobicity') && !hasProtein) ||
        (sid === 'plddt' && !hasPlddt) ||
        (sid === 'chain' && !hasMultiEntity);
      if (isMacro && targetIsPolymer && schemeUnavailable(curScheme)) {
        curScheme = 'style';
        if (targetOv?.colorScheme) {
          delete targetOv.colorScheme;
          this.applyEntityOverrides();
        } else {
          this.settings.colorScheme = 'style';
          this.r.setParams({ colorScheme: 'style' });
        }
      }
      let visibleSchemeCount = 0;
      this.els.schemeBtns.querySelectorAll<HTMLButtonElement>('button[data-scheme]').forEach((b) => {
        const sid = b.dataset.scheme!;
        const hide = schemeUnavailable(sid);
        if (!hide) visibleSchemeCount++;
        b.classList.toggle('hidden', hide);
        b.setAttribute('aria-pressed', String(sid === curScheme));
      });
      this.els.schemeBtns.classList.toggle('hidden', !isMacro || !targetIsPolymer || visibleSchemeCount <= 1);
    }
    this.els.hBtn.classList.toggle('hidden', isMacro);
    this.els.hBtn.setAttribute('aria-pressed', String(this.settings.showHydrogens));
    if (this.els.pocketQuickBtn) {
      const hasPockets = !!(bio && bio.pockets.length > 0);
      this.els.pocketQuickBtn.classList.toggle('hidden', !hasPockets);
      const anyPocketOn = hasPockets && bio!.pockets.some((pk) => this.entityOverrides[pk.id]?.visible === true);
      this.els.pocketQuickBtn.setAttribute('aria-pressed', String(anyPocketOn));
    }
    if (this.els.chainsStudioBtn) {
      // Show "Chains & Mix" shortcut in bottom bar for multi-part structures or ligand-bound proteins (single-chain still accessible in More drawer!)
      const hasComplexParts = !!(bio && (visibleBioEntities.length >= 2 || bio.pockets.length > 0));
      this.els.chainsStudioBtn.classList.toggle('hidden', !hasComplexParts);
    }
    if (this.els.resetSceneBtn) {
      const activeBioSample = CURATED_BIO_SAMPLES.find((s) => s.id === this.activeBioSampleId);
      const defaultScheme: MacroColorScheme = activeBioSample?.defaultColorScheme ?? (bio?.isPredictedConfidence ? 'plddt' : 'style');
      const curSnapshot = this.captureEntityStateKey();
      const matchesDefaultMix = !!this.defaultComplexSnapshot && curSnapshot === this.defaultComplexSnapshot;
      const hasEntityOv = Object.values(this.entityOverrides).some(
        (o) => !!o.style || o.visible !== undefined || !!o.representation || !!o.colorScheme || !!o.colors,
      );
      const hasCustomState =
        (this.defaultComplexSnapshot ? !matchesDefaultMix : hasEntityOv || Object.keys(assigned).length > 0) ||
        !!this.target ||
        this.settings.representation !== 'auto' ||
        (isMacro && (this.settings.colorScheme ?? 'style') !== defaultScheme) ||
        (!isMacro && !!this.settings.showHydrogens) ||
        !!this.settings.artMode ||
        (cap.deformable && this.settings.deform > 0) ||
        !!this.colorsFor(st.id);
      this.els.resetSceneBtn.classList.toggle('hidden', !hasCustomState);
    }
    if (this.els.downloadStructBtn) {
      this.els.downloadStructBtn.textContent = isMacro ? 'Download .pdb' : 'Download .sdf';
    }
    if (this.els.hint) {
      const touch = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
      this.els.hint.textContent = touch ? 'or open a file' : isMacro ? 'or drop a .cif / .pdb' : 'or drop an .sdf / .xyz';
      this.els.hint.title = isMacro
        ? 'Open a local .cif, .mmcif, .bcif, .pdb or .cif.gz biomolecular structure.'
        : 'Open a local .sdf, .mol, .mol2, .xyz or .pdb file.';
    }

    (this.els.faces as HTMLInputElement).checked = this.settings.faces !== false;
    this.els.asciiBox.classList.toggle('hidden', !used.some((x) => x.ascii));
    const amt = this.settings.asciiAmount ?? 0.5;
    (this.els.ascii as HTMLInputElement).value = String(amt);
    this.els.asciiOut.textContent = amt <= 0 ? 'molecule only' : amt >= 1 ? 'text only' : `${Math.round(amt * 100)}% text`;

    const gs = this.paletteStyleInUse();
    const def = gs?.palette?.colors ?? gs?.glass?.colors;
    const hideColorBox = !def;
    this.els.colorBox.classList.toggle('hidden', hideColorBox);
    if (!hideColorBox && def && gs) {
      const presetList = gs.palette?.presets ?? GLASS_PRESETS;
      const targetColors = this.target && this.entityOverrides[this.target]?.colors;
      const cur = targetColors
        ? [rgbToHex(targetColors[0]), rgbToHex(targetColors[1])]
        : this.colorsFor(gs.id) ?? [rgbToHex(def[0]), rgbToHex(def[1])];
      (this.els.colA as HTMLInputElement).value = cur[0];
      (this.els.colB as HTMLInputElement).value = cur[1];
      this.els.presets.replaceChildren(
        ...presetList.map(([name, a, b]) => {
          const sw = h('button', {
            class: 'swatch',
            title: name,
            'aria-label': `${name} palette`,
            'aria-pressed': String(a.toLowerCase() === cur[0].toLowerCase() && b.toLowerCase() === cur[1].toLowerCase()),
            'data-a': a,
            'data-b': b,
          });
          sw.style.background = `linear-gradient(135deg, ${a} 0 55%, ${b} 55% 100%)`;
          sw.addEventListener('click', () => this.setColors(a, b));
          return sw;
        }),
      );
    }
    this.refreshExemplarUI();
  }

  private setActiveModality(mod: Modality) {
    if (this.activeModality !== mod) {
      this.activeModality = mod;
      this.rebuildExemplarBar();
    }
    const th = MODALITY_THEMES[mod];
    document.documentElement.style.setProperty('--mod-accent', th.accent);
    document.documentElement.style.setProperty('--mod-tint', th.tint);
    this.els.modalityTabs?.querySelectorAll<HTMLButtonElement>('button[data-mod]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.mod === mod));
    });
    this.syncDrawerDbTab(mod);
  }

  async switchModality(mod: Modality) {
    this.setActiveModality(mod);
    const curMod: Modality = this.molecule?.bio ? this.molecule.bio.modality : 'small-molecule';
    if (!this.molecule || curMod !== mod) {
      if (mod === 'small-molecule') {
        await this.loadSample('paclitaxel');
      } else {
        const first = samplesForModality(mod)[0];
        if (first) await this.loadBioSample(first.id);
      }
    }
  }

  private rebuildExemplarBar() {
    const bar = this.els.exemplarBtns;
    const cp = this.els.customPill;
    if (!bar || !cp) return;
    bar.replaceChildren(cp);
    if (this.activeModality === 'small-molecule') {
      for (const exId of DEFAULT_EXEMPLAR_IDS) {
        const entry = CURATED_SAMPLES.find((s) => s.id === exId);
        if (!entry) continue;
        const b = h(
          'button',
          {
            type: 'button',
            class: 'ex-pill',
            'data-sample': entry.id,
            'aria-pressed': 'false',
            title: `${entry.name} (${entry.mw} Da · ${entry.npClass} · ${entry.organism})`,
          },
          entry.shortName ?? entry.name,
        );
        b.addEventListener('click', () => void this.loadSample(entry.id));
        bar.append(b);
      }
    } else {
      for (const entry of samplesForModality(this.activeModality).filter((s) => !s.barHidden)) {
        const b = h(
          'button',
          {
            type: 'button',
            class: 'ex-pill',
            'data-bio': entry.id,
            'aria-pressed': 'false',
            title: `${entry.name} · ${entry.tag} · ${entry.description}`,
          },
          entry.shortName,
        );
        b.addEventListener('click', () => void this.loadBioSample(entry.id));
        bar.append(b);
      }
    }
    this.refreshExemplarUI();
  }

  private refreshExemplarUI() {
    const isDefaultSmall = this.activeModality === 'small-molecule' && this.isSample && (DEFAULT_EXEMPLAR_IDS as readonly string[]).includes(this.activeSampleId);
    const isDefaultBio = this.activeModality !== 'small-molecule' && !!this.activeBioSampleId && samplesForModality(this.activeModality).some((s) => s.id === this.activeBioSampleId);
    const isCuratedShown = isDefaultSmall || isDefaultBio;
    const cp = this.els.customPill;
    if (cp) {
      if (this.molecule && !isCuratedShown) {
        const rawName = this.molecule.id;
        cp.textContent = rawName.length > 26 ? rawName.slice(0, 25) + '…' : rawName;
        cp.title = `${rawName} · ${this.molecule.bio ? this.bioSummaryText(this.molecule) : `${formatSubscripts(this.molecule.formula)} · ${Math.round(this.molecule.molecularWeight)} Da`}`;
        cp.setAttribute('aria-pressed', 'true');
        cp.classList.remove('hidden');
      } else {
        cp.classList.add('hidden');
      }
    }
    this.els.exemplarBtns?.querySelectorAll<HTMLButtonElement>('button[data-sample]').forEach((b) => {
      b.setAttribute('aria-pressed', String(isDefaultSmall && b.dataset.sample === this.activeSampleId));
    });
    this.els.exemplarBtns?.querySelectorAll<HTMLButtonElement>('button[data-bio]').forEach((b) => {
      b.setAttribute('aria-pressed', String(isDefaultBio && b.dataset.bio === this.activeBioSampleId));
    });
  }

  chainAssign(): Record<string, string> {
    const m = this.molecule;
    const saved = m ? this.settings.chainStyles?.[m.id] : null;
    const out: Record<string, string> = {};
    if (!m || !saved || typeof saved !== 'object') return out;
    const known = new Set(allStyles().map((x) => x.id));
    for (const c of m.components) {
      const id = saved[c.id];
      if (typeof id === 'string' && known.has(id) && id !== this.settings.style) out[c.id] = id;
    }
    return out;
  }

  chainArtAssign(): Record<string, boolean> {
    const m = this.molecule;
    const saved = m ? this.settings.chainArt?.[m.id] : null;
    const out: Record<string, boolean> = {};
    if (!m || !saved || typeof saved !== 'object') return out;
    for (const c of m.components) if (typeof saved[c.id] === 'boolean' && saved[c.id] !== !!this.settings.artMode) out[c.id] = saved[c.id];
    return out;
  }

  setChainArt(assign: Record<string, boolean | null> | null) {
    const m = this.molecule;
    if (!m) return;
    const all = { ...(this.settings.chainArt ?? {}) };
    if (!assign) delete all[m.id];
    else {
      const cur: Record<string, boolean> = { ...(all[m.id] ?? {}) };
      for (const [c, on] of Object.entries(assign)) {
        if (typeof on === 'boolean') cur[c] = on;
        else delete cur[c];
      }
      all[m.id] = cur;
    }
    this.settings.chainArt = all;
    this.guard();
    this.r.setComponentArt(this.chainArtAssign());
    this.refreshStyleUI();
    this.saveSettings();
  }

  chooseMode(on: boolean) {
    if (this.target && this.molecule) return this.setChainArt({ [this.target]: on });
    if (this.molecule && Object.keys(this.chainArtAssign()).length) this.setChainArt(null);
    this.setArtMode(on);
  }

  private paletteStyleInUse() {
    if (this.target) {
      const tOv = this.entityOverrides[this.target]?.style;
      const tSt = tOv ?? getStyle(this.chainAssign()[this.target] ?? this.settings.style);
      return tSt.palette || tSt.glass ? tSt : null;
    }
    if (this.molecule?.bio) {
      // Check actually visible entities first (handles multi-style complexes cleanly!)
      for (const ent of this.molecule.bio.entities) {
        const ov = this.entityOverrides[ent.id];
        const defaultVis = ent.kind !== 'water' && !ent.isBufferArtifact && ent.kind !== 'pocket';
        if ((ov?.visible ?? defaultVis) === false) continue;
        const s = ov?.style ?? getStyle(this.chainAssign()[ent.id] ?? this.settings.style);
        if (s.palette || s.glass) return s;
      }
      return null;
    }
    const main = getStyle(this.settings.style);
    if (main.palette || main.glass) return main;
    for (const id of Object.values(this.chainAssign())) {
      const s = getStyle(id);
      if (s.palette || s.glass) return s;
    }
    return null;
  }
  private activeColors(): [RGB, RGB] | null {
    const gs = this.paletteStyleInUse();
    return gs ? this.colorParam(gs.id) : null;
  }
  private applyChainStyles() {
    const a = this.chainAssign();
    this.r.setComponentStyles(Object.fromEntries(Object.entries(a).map(([c, id]) => [c, getStyle(id)])));
    this.r.setComponentArt(this.chainArtAssign());
    this.r.setParams({ colors: this.activeColors() });
  }

  setChainStyles(assign: Record<string, string | null> | null) {
    const m = this.molecule;
    if (!m) return;
    const all = { ...(this.settings.chainStyles ?? {}) };
    if (!assign) delete all[m.id];
    else {
      const cur: Record<string, string> = { ...(all[m.id] ?? {}) };
      for (const [c, id] of Object.entries(assign)) {
        if (id) cur[c] = getStyle(id).id;
        else delete cur[c];
      }
      all[m.id] = cur;
    }
    this.settings.chainStyles = all;
    this.applyChainStyles();
    this.refreshChainUI();
    this.refreshStyleUI();
    this.saveSettings();
  }

  private entityKindColor(kind: EntityKind): string {
    if (kind === 'protein') return '#1d5bbf';
    if (kind === 'dna' || kind === 'rna') return '#0f7b6c';
    if (kind === 'ligand' || kind === 'glycan') return '#c26018';
    if (kind === 'pocket') return '#c8345a';
    if (kind === 'ion') return '#6d39b8';
    return '#8a8a8f';
  }

  private bioSummaryText(m: Molecule): string {
    const b = m.bio;
    if (!b) return `${formatSubscripts(m.formula)} · ${Math.round(m.molecularWeight)} Da`;
    const parts: string[] = [];
    if (b.summary.proteins) parts.push(`${b.summary.proteins} Protein`);
    if (b.summary.dna) parts.push(`${b.summary.dna} DNA`);
    if (b.summary.rna) parts.push(`${b.summary.rna} RNA`);
    if (b.summary.ligands) parts.push(`${b.summary.ligands} Ligand`);
    if (b.summary.glycans) parts.push(`${b.summary.glycans} Glycan`);
    if (b.pockets.length) parts.push(`${b.pockets.length} Pocket`);
    if (b.summary.ions) parts.push(`${b.summary.ions} Ion`);
    return parts.join(' · ') || `${b.residues.length} residues`;
  }

  private applyEntityOverrides() {
    if (!this.molecule?.bio) return;
    this.r.setEntityConfigs(this.entityOverrides);
  }

  getEntitiesInfo() {
    const bio = this.molecule?.bio;
    if (!bio) return [];
    const assigned = this.chainAssign();
    return bio.entities.map((e) => {
      const ov = this.entityOverrides[e.id];
      const defaultVis = e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket';
      return {
        id: e.id,
        kind: e.kind,
        chainId: e.chainId,
        label: e.label,
        residues: e.residueIndices.length,
        heavyAtoms: e.heavyCount,
        visible: ov?.visible ?? defaultVis,
        style: ov?.style?.id ?? assigned[e.id] ?? this.settings.style,
        colorScheme: ov?.colorScheme ?? this.settings.colorScheme ?? 'style',
      };
    });
  }

  /** Match exact entity ID, multi-copy ligand/pocket siblings (e.g. "HEM" -> HEM, HEM_2..4), or prefix. */
  resolveEntityIds(query: string): string[] {
    const bio = this.molecule?.bio;
    if (!bio) return [];
    const exact = bio.entities.filter((e) => e.id === query);
    if (exact.length) {
      if (exact[0].kind === 'ligand' || exact[0].kind === 'pocket') {
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`^${escaped}_\\d+$`);
        const copies = bio.entities.filter((e) => e.id === query || re.test(e.id));
        if (copies.length > exact.length) return copies.map((e) => e.id);
      }
      return exact.map((e) => e.id);
    }
    const byPrefix = bio.entities.filter((e) => e.id.startsWith(query) || (e.kind !== 'pocket' && e.chainId === query));
    return byPrefix.map((e) => e.id);
  }

  setEntityStyleByQuery(
    query: string,
    styleId: string | null,
    extra: Partial<Omit<EntityRenderConfig, 'style'>> = {},
  ): string[] {
    const targets = this.resolveEntityIds(query);
    const ids = targets.length ? targets : [query];
    for (const id of ids) {
      this.setEntityStyle(id, styleId, extra);
    }
    return ids;
  }

  applyMixPresetById(idOrIndex: string | number): boolean {
    const entry = CURATED_BIO_SAMPLES.find((s) => s.id === this.activeBioSampleId);
    const presets = entry?.mixPresets;
    if (!presets || presets.length === 0) return false;
    const preset =
      typeof idOrIndex === 'number'
        ? presets[idOrIndex]
        : presets.find((p) => p.id === idOrIndex || p.label.toLowerCase() === idOrIndex.toLowerCase());
    if (!preset) return false;
    this.applyMixPreset(preset);
    return true;
  }

  setEntityStyle(
    entityId: string,
    styleId: string | null,
    extra: Partial<Omit<EntityRenderConfig, 'style'>> = {},
  ) {
    const m = this.molecule;
    if (!m?.bio) return;
    const prev = this.entityOverrides[entityId] ?? {};
    const next: EntityRenderConfig = { ...prev, ...extra };
    if (styleId === null) delete next.style;
    else if (styleId) {
      next.style = getStyle(styleId);
      // When applying an artistic style to an entity while global scheme is auto-scientific (`base`/`plddt`),
      // default that entity to `style` so the chosen artistic palette shines immediately.
      if (
        !extra.colorScheme &&
        styleId !== 'normal' &&
        styleId !== 'surface' &&
        !next.colorScheme &&
        (this.settings.colorScheme === 'base' || this.settings.colorScheme === 'plddt')
      ) {
        next.colorScheme = 'style';
      }
    }
    this.entityOverrides[entityId] = next;
    // Also mirror into chainStyles for consistent target bar readout
    if (styleId !== undefined) {
      const all = { ...(this.settings.chainStyles ?? {}) };
      const cur = { ...(all[m.id] ?? {}) };
      if (styleId && styleId !== this.settings.style) cur[entityId] = getStyle(styleId).id;
      else delete cur[entityId];
      all[m.id] = cur;
      this.settings.chainStyles = all;
    }
    this.guard();
    this.applyEntityOverrides();
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.saveSettings();
  }

  setColorScheme(scheme: MacroColorScheme) {
    if (this.target && this.molecule?.bio) {
      this.setEntityStyle(this.target, undefined as unknown as string | null, { colorScheme: scheme });
      return;
    }
    this.settings.colorScheme = scheme;
    // Clear per-entity scheme overrides when changing global scheme
    for (const cfg of Object.values(this.entityOverrides)) delete cfg.colorScheme;
    this.r.setParams({ colorScheme: scheme });
    this.applyEntityOverrides();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.saveSettings();
  }

  toggleAllPockets() {
    const bio = this.molecule?.bio;
    if (!bio || bio.pockets.length === 0) return;
    const anyOn = bio.pockets.some((pk) => this.entityOverrides[pk.id]?.visible === true);
    for (const pk of bio.pockets) {
      this.entityOverrides[pk.id] = { ...(this.entityOverrides[pk.id] ?? {}), visible: !anyOn };
    }
    this.applyEntityOverrides();
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
  }

  private captureEntityStateKey(): string {
    const entries = Object.entries(this.entityOverrides)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, cfg]) => [
        id,
        cfg.style?.id ?? '',
        cfg.visible === undefined ? '' : cfg.visible ? '1' : '0',
        cfg.representation ?? '',
        cfg.colorScheme ?? '',
        cfg.colors ? JSON.stringify(cfg.colors) : '',
      ]);
    return JSON.stringify(entries);
  }

  private applyDefaultComplexMix(entry?: BioSampleEntry) {
    const bio = this.molecule?.bio;
    if (!bio || bio.modality !== 'complex') {
      this.defaultComplexSnapshot = '';
      return;
    }
    if (entry?.mixPresets?.length) {
      this.applyMixPreset(entry.mixPresets[0]);
    } else {
      this.autoMixComplex({ includePockets: false });
    }
    this.defaultComplexSnapshot = this.captureEntityStateKey();
    this.refreshStyleUI();
  }

  /** Quiet one-click Reset: clears per-chain overrides, pockets, form, scheme, colors & camera back to a clean default view. */
  resetScene() {
    const m = this.molecule;
    const bio = m?.bio;
    const activeBioSample = CURATED_BIO_SAMPLES.find((s) => s.id === this.activeBioSampleId);
    const defaultScheme: MacroColorScheme = activeBioSample?.defaultColorScheme ?? (bio?.isPredictedConfidence ? 'plddt' : 'style');

    this.entityOverrides = {};
    this.target = '';
    if (m) {
      const all = { ...(this.settings.chainStyles ?? {}) };
      delete all[m.id];
      this.settings.chainStyles = all;
      const artAll = { ...(this.settings.chainArt ?? {}) };
      delete artAll[m.id];
      this.settings.chainArt = artAll;
    }
    this.settings.representation = 'auto';
    this.settings.colorScheme = bio ? defaultScheme : 'style';
    this.settings.artMode = false;
    this.settings.deform = 0;
    this.settings.showHydrogens = false;
    if (this.settings.colors?.[this.settings.style]) {
      const colors = { ...this.settings.colors };
      delete colors[this.settings.style];
      this.settings.colors = colors;
    }

    if (bio && bio.modality === 'complex') {
      this.r.setParams({
        representation: 'auto',
        colorScheme: 'style',
        art: false,
        deform: 0,
        showHydrogens: false,
        colors: null,
      });
      this.applyDefaultComplexMix(activeBioSample);
      if (!Object.values(this.entityOverrides).some((v) => v.visible === false)) {
        this.r.resetCamera();
      }
      this.saveSettings();
      return;
    }

    if (bio) {
      // Re-apply default hidden entities (waters, buffer artifacts, optional pockets)
      const defaults: Record<string, EntityRenderConfig> = {};
      for (const e of bio.entities) {
        if (e.kind === 'water' || e.isBufferArtifact || e.kind === 'pocket') {
          defaults[e.id] = { visible: false };
        }
      }
      this.r.setEntityConfigs(defaults);
    } else {
      this.r.setComponentStyles(null);
      this.r.setComponentArt(null);
    }
    this.r.setParams({
      representation: 'auto',
      colorScheme: bio ? defaultScheme : 'style',
      art: false,
      deform: 0,
      showHydrogens: false,
      colors: null,
    });
    this.r.resetCamera();
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.saveSettings();
  }

  applyMixPreset(preset: ComplexMixPreset) {
    const bio = this.molecule?.bio;
    if (!bio) return;
    const next: Record<string, EntityRenderConfig> = {};
    const chainMap: Record<string, string> = {};
    for (const ent of bio.entities) {
      if (ent.kind === 'water' || ent.isBufferArtifact) continue;
      const matchKey =
        preset.entities[ent.id]
          ? ent.id
          : Object.keys(preset.entities).find((k) => ent.id.startsWith(k) || (ent.kind !== 'pocket' && ent.chainId === k));
      if (matchKey) {
        const spec = preset.entities[matchKey];
        next[ent.id] = {
          ...(spec.style ? { style: getStyle(spec.style) } : {}),
          ...(typeof spec.visible === 'boolean' ? { visible: spec.visible } : {}),
          ...(spec.colorScheme ? { colorScheme: spec.colorScheme as MacroColorScheme } : {}),
        };
        if (spec.style) chainMap[ent.id] = spec.style;
      }
    }
    this.entityOverrides = next;
    this.settings.chainStyles = { ...(this.settings.chainStyles ?? {}), [this.molecule!.id]: chainMap };
    this.settings.colorScheme = 'style';
    this.r.setParams({ colorScheme: 'style' });
    this.applyEntityOverrides();
    // If preset isolates one biological copy (hides others), frame cleanly on the visible entities!
    const hiddenSome = Object.values(next).some((v) => v.visible === false);
    if (hiddenSome) {
      const visIds = bio.entities
        .filter((e) => {
          if (e.kind === 'water' || e.isBufferArtifact) return false;
          const ov = next[e.id];
          if (ov && typeof ov.visible === 'boolean') return ov.visible;
          return e.kind !== 'pocket';
        })
        .map((e) => e.id);
      if (visIds.length > 0) this.r.frameComponents(visIds);
    }
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.saveSettings();
  }

  autoMixComplex(opts: { includePockets?: boolean } = {}) {
    const bio = this.molecule?.bio;
    if (!bio) return;
    const includePockets = opts.includePockets ?? true;
    const proteinPalette = ['ceramic', 'frosted', 'silicone', 'velvet', 'hokusai', 'origami'];
    const nucleicPalette = ['glass', 'gummy', 'coral', 'terrarium'];
    const next: Record<string, EntityRenderConfig> = {};
    const chainMap: Record<string, string> = {};
    let pIdx = 0;
    let nIdx = 0;
    for (const ent of bio.entities) {
      if (ent.kind === 'water' || ent.isBufferArtifact) continue;
      if (ent.kind === 'pocket' && !includePockets) {
        next[ent.id] = { visible: false };
        continue;
      }
      let stId = this.settings.style;
      if (ent.kind === 'protein') stId = proteinPalette[pIdx++ % proteinPalette.length];
      else if (ent.kind === 'dna' || ent.kind === 'rna') stId = nucleicPalette[nIdx++ % nucleicPalette.length];
      else if (ent.kind === 'ligand' || ent.kind === 'glycan') stId = 'gummy';
      else if (ent.kind === 'pocket') stId = 'coral';
      else if (ent.kind === 'ion') stId = 'chrome';
      next[ent.id] = { style: getStyle(stId), visible: true };
      chainMap[ent.id] = stId;
    }
    this.entityOverrides = next;
    this.settings.chainStyles = { ...(this.settings.chainStyles ?? {}), [this.molecule!.id]: chainMap };
    this.settings.colorScheme = 'style';
    this.r.setParams({ colorScheme: 'style' });
    this.applyEntityOverrides();
    // If preset isolates one biological copy (hides others), frame cleanly on the visible entities!
    const hiddenSome = Object.values(next).some((v) => v.visible === false);
    if (hiddenSome) {
      const visIds = bio.entities
        .filter((e) => {
          if (e.kind === 'water' || e.isBufferArtifact) return false;
          const ov = next[e.id];
          if (ov && typeof ov.visible === 'boolean') return ov.visible;
          return e.kind !== 'pocket';
        })
        .map((e) => e.id);
      if (visIds.length > 0) this.r.frameComponents(visIds);
    }
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.saveSettings();
  }

  private refreshChainsStudio() {
    const sec = this.els.chainsStudioSec;
    const list = this.els.chainsStudioList;
    const mixRow = this.els.mixPresetsRow;
    if (!sec || !list || !mixRow) return;
    const bio = this.molecule?.bio;
    sec.classList.toggle('hidden', !bio);
    if (!bio) return;

    // 1) Multi-Style Mix Presets + Auto Mix + Overlay Docked Ligand + Reset
    const activeSample: BioSampleEntry | undefined = CURATED_BIO_SAMPLES.find((s) => s.id === this.activeBioSampleId);
    const presetBtns: HTMLElement[] = [];
    if (activeSample?.mixPresets?.length) {
      for (const mp of activeSample.mixPresets) {
        const b = h('button', { type: 'button', class: 'chip mix-chip', title: mp.description }, mp.label);
        b.addEventListener('click', () => this.applyMixPreset(mp));
        presetBtns.push(b);
      }
    }
    if (bio.entities.filter((e) => e.kind !== 'water' && !e.isBufferArtifact).length >= 2) {
      const autoBtn = h('button', { type: 'button', class: 'chip mix-chip', title: 'Assign contrasting tactile materials to each chain, ligand & pocket' }, 'Auto Mix Styles');
      autoBtn.addEventListener('click', () => this.autoMixComplex());
      presetBtns.push(autoBtn);
    }
    const overlayBtn = h('button', { type: 'button', class: 'chip', title: 'Overlay a local .sdf or .mol2 docked ligand onto this macromolecule' }, '+ Overlay Ligand');
    overlayBtn.addEventListener('click', () => (this.els.overlayLigFile as HTMLInputElement).click());
    presetBtns.push(overlayBtn);

    const hasOverrides = Object.keys(this.entityOverrides).length > 0 || Object.keys(this.chainAssign()).length > 0;
    if (hasOverrides) {
      const resetAllBtn = h('button', { type: 'button', class: 'chip', title: 'Reset every chain back to the global style' }, 'Reset Chains');
      resetAllBtn.addEventListener('click', () => {
        this.entityOverrides = {};
        this.setChainStyles(null);
        this.applyEntityOverrides();
        this.refreshChainsStudio();
      });
      presetBtns.push(resetAllBtn);
    }
    mixRow.replaceChildren(...presetBtns);

    // 2) Entity rows (Polymers -> Ligands -> Pockets -> Ions -> Waters)
    const styles = allStyles();
    const rows: HTMLElement[] = [];
    for (const ent of bio.entities) {
      const ov = this.entityOverrides[ent.id];
      const defaultVis = ent.kind !== 'water' && !ent.isBufferArtifact && ent.kind !== 'pocket';
      const isVis = ov?.visible ?? defaultVis;
      const curStyleId = ov?.style?.id ?? this.chainAssign()[ent.id] ?? this.settings.style;

      const visChk = h('input', { type: 'checkbox', title: `Show or hide ${ent.label}` }) as HTMLInputElement;
      visChk.checked = isVis;
      visChk.addEventListener('change', () => {
        this.entityOverrides[ent.id] = { ...(this.entityOverrides[ent.id] ?? {}), visible: visChk.checked };
        this.applyEntityOverrides();
        this.refreshChainUI();
        this.refreshStyleUI();
      });

      const dot = h('span', { class: 'ent-dot' });
      dot.style.background = this.entityKindColor(ent.kind);

      const styleSel = h(
        'select',
        { class: 'ent-style-sel', 'aria-label': `Style for ${ent.label}` },
        ...styles.map((st) => h('option', { value: st.id }, st.label)),
      ) as HTMLSelectElement;
      styleSel.value = curStyleId;
      styleSel.addEventListener('change', () => {
        this.setEntityStyle(ent.id, styleSel.value, { visible: true });
        visChk.checked = true;
      });

      const meta =
        ent.kind === 'protein'
          ? `${ent.residueIndices.length} aa`
          : ent.kind === 'dna' || ent.kind === 'rna'
            ? `${ent.residueIndices.length} nt`
            : ent.kind === 'pocket'
              ? `${ent.residueIndices.length} res`
              : `${ent.heavyCount} at`;

      const row = h(
        'div',
        { class: `ent-row${isVis ? '' : ' ent-off'}` },
        visChk,
        dot,
        h('div', { class: 'ent-info' },
          h('div', { class: 'ent-title' }, ent.label),
          h('div', { class: 'ent-sub' }, `${ent.kind.toUpperCase()} · ${meta}`),
        ),
        styleSel,
      );
      rows.push(row);
    }
    list.replaceChildren(...rows);
  }

  private refreshChainUI() {
    const m = this.molecule, box = this.els.chainBox;
    box.innerHTML = '';
    const bio = m?.bio;
    if (bio) {
      // Show active non-water entities with color-coded kind dots and inline style badges in the bottom bar!
      const shown = bio.entities.filter((e) => {
        const ov = this.entityOverrides[e.id];
        if (ov && typeof ov.visible === 'boolean') return ov.visible;
        return e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket';
      });
      const ids = shown.map((e) => e.id);
      if (this.target && !ids.includes(this.target)) this.target = '';
      box.classList.toggle('hidden', shown.length < 2);
      if (shown.length < 2) return;

      const assign = this.chainAssign();
      const styleFor = (eid: string) => getStyle(this.entityOverrides[eid]?.style?.id ?? assign[eid] ?? this.settings.style);
      const distinctStyles = new Set(shown.map((e) => styleFor(e.id).id));
      const hasPerPartStyles = distinctStyles.size > 1 || shown.some((e) => !!this.entityOverrides[e.id]?.style);

      const chip = (
        id: string,
        text: string,
        title: string,
        dotColor?: string,
        styleTag?: string,
        styledActive = false,
      ) => {
        const dot = dotColor ? h('span', { class: 'chip-dot' }) : null;
        if (dot && dotColor) dot.style.background = dotColor;
        const tag = styleTag ? h('span', { class: 'chip-style' }, styleTag) : null;
        const isSelected = id === '' ? (this.target === '' && !hasPerPartStyles) : this.target === id;
        const cls = styledActive ? 'part-styled' : '';
        const attrs: Record<string, string> = { 'data-chain': id, 'aria-pressed': String(isSelected), title };
        if (cls) attrs.class = cls;
        const b = h(
          'button',
          attrs,
          ...(dot ? [dot] : []),
          h('span', { class: 'chip-name' }, text),
          ...(tag ? [tag] : []),
        );
        b.addEventListener('click', () => {
          // Clicking an already-selected part chip returns to All; otherwise selects that part to edit its style
          this.target = id && this.target === id ? '' : id;
          this.refreshChainUI();
          this.refreshStyleUI();
        });
        box.append(b);
      };

      chip('', 'All', hasPerPartStyles ? 'Select All parts to unify under one style' : 'Apply style to every chain');
      for (const e of shown.slice(0, 8)) {
        const st = styleFor(e.id);
        const shortLbl =
          e.kind === 'pocket'
            ? 'Pocket'
            : e.kind === 'dna'
              ? `DNA ${e.chainId}`
              : e.kind === 'rna'
                ? `RNA ${e.chainId}`
                : e.kind === 'protein'
                  ? `Ch ${e.chainId}`
                  : e.id.split('_')[0];
        const showTag = hasPerPartStyles || this.target === e.id;
        chip(
          e.id,
          shortLbl,
          `${e.label}: ${st.label} (click to restyle this part)`,
          this.entityKindColor(e.kind),
          showTag ? st.label : undefined,
          hasPerPartStyles,
        );
      }
      if (shown.length > 8) {
        const more = h('button', { type: 'button', title: `View all ${shown.length} chains in Chains & Mix` }, `+${shown.length - 8} more`);
        more.addEventListener('click', () => this.openDrawer('chains'));
        box.append(more);
      }
      return;
    }

    const ids = m ? m.components.map((c) => c.id) : [];
    if (!ids.includes(this.target)) this.target = '';
    box.classList.toggle('hidden', ids.length < 2);
    if (!m || ids.length < 2) return;
    const a = this.chainAssign();
    const chip = (id: string, text: string, title: string) => {
      const b = h('button', { 'data-chain': id, 'aria-pressed': String(this.target === id), title }, text);
      b.addEventListener('click', () => {
        this.target = id;
        this.refreshChainUI();
        this.refreshStyleUI();
      });
      box.append(b);
    };
    chip('', 'All', 'Apply style to every component');
    for (const c of m.components) chip(c.id, `${c.id} (${c.formula})`, `Component ${c.id}: ${getStyle(a[c.id] ?? this.settings.style).label}`);
  }

  chooseStyle(id: string) {
    if (this.target && this.molecule) {
      if (this.molecule.bio) return this.setEntityStyle(this.target, id, { visible: true });
      return this.setChainStyles({ [this.target]: id === this.settings.style ? null : id });
    }
    if (this.molecule?.bio) {
      // Clear per-entity style overrides when applying one unified style to All
      for (const cfg of Object.values(this.entityOverrides)) delete cfg.style;
      // When switching from default scientific Base/pLDDT view into any artistic style,
      // switch back to Style colors so the artistic material palette appears immediately
      // (the user can still re-enable Base/pLDDT from the Color bar at any time!).
      if (
        id !== 'normal' &&
        id !== 'surface' &&
        (this.settings.colorScheme === 'base' || this.settings.colorScheme === 'plddt')
      ) {
        this.settings.colorScheme = 'style';
        for (const cfg of Object.values(this.entityOverrides)) delete cfg.colorScheme;
        this.r.setParams({ colorScheme: 'style' });
      }
      this.applyEntityOverrides();
    }
    if (this.molecule && Object.keys(this.chainAssign()).length) this.setChainStyles(null);
    this.setStyle(id);
    if (this.molecule?.bio) this.refreshChainsStudio();
  }

  private colorsFor(id: string): [string, string] | null {
    const c = this.settings.colors?.[id];
    return Array.isArray(c) && c.length === 2 && hexToRgb(String(c[0])) && hexToRgb(String(c[1])) ? [rgbToHex(hexToRgb(c[0])!), rgbToHex(hexToRgb(c[1])!)] : null;
  }
  private colorParam(id: string): [RGB, RGB] | null {
    const c = this.colorsFor(id);
    return c ? [hexToRgb(c[0])!, hexToRgb(c[1])!] : null;
  }

  setColors(a: string | null, b?: string) {
    const st = this.paletteStyleInUse();
    if (!st) return;
    if (this.target && this.molecule?.bio) {
      const rgbA = a ? hexToRgb(a) : null;
      const rgbB = b ? hexToRgb(b) : null;
      const prev = this.entityOverrides[this.target] ?? {};
      const next: EntityRenderConfig = { ...prev };
      if (rgbA && rgbB) {
        next.colors = [rgbA, rgbB];
        next.colorScheme = 'style';
      } else {
        delete next.colors;
      }
      this.entityOverrides[this.target] = next;
      this.applyEntityOverrides();
      this.refreshStyleUI();
      this.saveSettings();
      return;
    }
    const colors = { ...(this.settings.colors ?? {}) };
    if (a && b && hexToRgb(a) && hexToRgb(b)) colors[st.id] = [a, b];
    else delete colors[st.id];
    this.settings.colors = colors;
    // Clear stale per-entity color overrides & switch back to Style colors so chosen colors show immediately!
    if (this.molecule?.bio) {
      if (a && b && this.settings.colorScheme && this.settings.colorScheme !== 'style') {
        this.settings.colorScheme = 'style';
        this.r.setParams({ colorScheme: 'style' });
      }
      for (const cfg of Object.values(this.entityOverrides)) {
        if (!cfg.style || cfg.style.id === st.id) {
          delete cfg.colors;
          if (a && b && cfg.colorScheme && cfg.colorScheme !== 'style') delete cfg.colorScheme;
        }
      }
      this.applyEntityOverrides();
    }
    this.r.setParams({ colors: this.activeColors() });
    this.refreshStyleUI();
    this.saveSettings();
  }

  setRepresentation(rep: Representation) {
    if (this.target && this.molecule?.bio) {
      this.setEntityStyle(this.target, undefined as unknown as string | null, { representation: rep });
      return;
    }
    this.settings.representation = rep;
    if (this.molecule?.bio) {
      for (const cfg of Object.values(this.entityOverrides)) delete cfg.representation;
      this.applyEntityOverrides();
    }
    this.r.setParams({ representation: rep });
    this.refreshStyleUI();
    this.saveSettings();
  }

  setShowHydrogens(show: boolean) {
    this.settings.showHydrogens = !!show;
    this.r.setParams({ showHydrogens: this.settings.showHydrogens });
    this.refreshStyleUI();
    this.saveSettings();
  }

  private refreshInfo() {
    const m = this.molecule;
    if (!m) return;
    this.els.info.innerHTML = '';
    const bio = m.bio;
    const mod: Modality = this.activeModality;
    const th = MODALITY_THEMES[mod];
    const formulaPretty = formatSubscripts(m.formula);
    this.els.name.textContent = bio
      ? `${m.id} · ${this.bioSummaryText(m)}`
      : `${m.id} · ${formulaPretty} · ${Math.round(m.molecularWeight)} Da`;

    if (this.els.canvasLabel) {
      const badge = h('span', { class: 'cl-badge' }, th.label);
      badge.style.color = th.accent;
      badge.style.background = th.tint;
      const metaLine = bio
        ? [
            this.bioSummaryText(m),
            bio.isPredictedConfidence ? 'AlphaFold pLDDT' : bio.resolution ? `${bio.resolution.toFixed(2)} A` : bio.expMethod ?? '',
          ]
            .filter(Boolean)
            .join(' · ')
        : `${formulaPretty} · ${Math.round(m.molecularWeight)} Da${m.npClass ? ` · ${m.npClass}` : m.pubchemCid ? ` · PubChem CID ${m.pubchemCid}` : ''}`;
      this.els.canvasLabel.replaceChildren(
        h('div', { class: 'cl-head' }, badge, h('div', { class: 'cl-title' }, m.id)),
        h('div', { class: 'cl-meta' }, metaLine),
      );
      this.els.canvasLabel.classList.remove('hidden');
    }

    const line = (k: string, v: string | Node) => this.els.info.append(h('div', {}, h('b', {}, k + ': '), v));
    line('Modality', th.label);
    line('Name', `${m.id}${this.fileName ? ` (${this.fileName})` : ''}`);
    if (m.title && m.title !== m.id) line('Title', m.title);
    if (bio) {
      line('Composition', `${this.bioSummaryText(m)} (${bio.residues.length} residues, ${m.heavyAtomCount} heavy atoms)`);
      if (bio.pdbId) {
        line('RCSB PDB', h('a', { href: `https://www.rcsb.org/structure/${bio.pdbId}`, target: '_blank', rel: 'noopener noreferrer' }, bio.pdbId));
      }
      if (bio.uniprotId) {
        line('AlphaFold DB', h('a', { href: `https://alphafold.ebi.ac.uk/entry/${bio.uniprotId}`, target: '_blank', rel: 'noopener noreferrer' }, `UniProt ${bio.uniprotId}`));
      }
      if (bio.expMethod) line('Method', `${bio.expMethod}${bio.resolution ? ` (${bio.resolution.toFixed(2)} A)` : ''}`);
      if (bio.pockets.length > 0) line('Binding Pockets', `${bio.pockets.length} detected (4.5 A cutoff)`);
    } else {
      line('Formula', `${formulaPretty} · ${m.molecularWeight.toFixed(2)} Da`);
      const aromCount = m.rings.filter((r) => r.isAromatic).length;
      line('Graph', `${m.heavyAtomCount} heavy atoms (${m.atoms.length} total) · ${m.bonds.length} bonds · ${m.rings.length} rings${aromCount ? ` (${aromCount} aromatic)` : ''}`);
    }
    if (m.npClass) line('Class', m.npClass);
    if (m.organism) line('Organism', m.organism);
    if (m.pubchemCid) {
      const link = h('a', { href: `https://pubchem.ncbi.nlm.nih.gov/compound/${m.pubchemCid}`, target: '_blank', rel: 'noopener noreferrer' }, `CID ${m.pubchemCid}`);
      line('PubChem', link);
    }
    if (m.naturalProductId) line('NP ID', m.naturalProductId);
    if (m.inchiKey) line('InChIKey', m.inchiKey);
    if (m.smiles) line('SMILES', m.smiles);
    line('Source', m.source);
    line('Coordinates', `${m.is2D ? '2D' : '3D'} · fingerprint ${coordinateFingerprint(m)}`);
    line('Renderer', `v${RENDERER_VERSION}`);
    for (const n of m.notes) this.els.info.append(h('div', { class: 'warn' }, n));
  }

  async loadBioSample(id: string, opts: { skipDefaultMix?: boolean } = {}) {
    const entry = CURATED_BIO_SAMPLES.find((s) => s.id === id);
    if (!entry) return;
    this.showError('');
    this.showStatus(`Loading ${entry.name}…`);
    try {
      const res = await fetch(`samples/${entry.file}`);
      if (!res.ok) throw new Error(`Biomolecular sample "${id}" not found.`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const m = await loadMoleculeFromBytes(bytes, entry.file, {
        id: entry.name,
        title: entry.description,
        source: entry.pdbId ? `Bundled RCSB PDB ${entry.pdbId}` : entry.uniprotId ? `Bundled AlphaFold DB ${entry.uniprotId}` : 'Bundled MolZoo Bio',
      });
      this.activeBioSampleId = entry.id;
      this.activePdbId = entry.pdbId ?? '';
      this.activeUniProtId = entry.uniprotId ?? '';
      this.activeBioAssembly = false;
      this.rawLoadedText = '';
      const isSciStyle = this.settings.style === 'normal' || this.settings.style === 'surface';
      this.settings.colorScheme = isSciStyle ? (entry.defaultColorScheme ?? 'style') : 'style';
      this.mountMolecule(m, entry.file, false, '', entry.id, entry.modality, !opts.skipDefaultMix);
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  async fetchRCSB(pdbId: string, bioAssembly = false, opts: { skipDefaultMix?: boolean } = {}) {
    this.showError('');
    this.showStatus(`Fetching RCSB PDB ${pdbId.trim().toUpperCase()}…`);
    try {
      const res = await fetchFromRCSB(pdbId, { bioAssembly });
      this.activeBioSampleId = '';
      this.activePdbId = res.pdbId ?? '';
      this.activeUniProtId = '';
      this.activeBioAssembly = !!res.bioAssembly;
      this.rawLoadedText = res.text;
      this.settings.colorScheme = 'style';
      const m = loadMolecule(res.text, res.fileName, res.meta);
      this.mountMolecule(m, res.fileName, false, '', '', undefined, !opts.skipDefaultMix);
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  async fetchAlphaFold(uniprotId: string) {
    this.showError('');
    this.showStatus(`Fetching AlphaFold DB ${uniprotId.trim().toUpperCase()}…`);
    try {
      const res = await fetchFromAlphaFold(uniprotId);
      this.activeBioSampleId = '';
      this.activePdbId = '';
      this.activeUniProtId = res.uniprotId ?? '';
      this.activeBioAssembly = false;
      this.rawLoadedText = res.text;
      const isSciStyle = this.settings.style === 'normal' || this.settings.style === 'surface';
      this.settings.colorScheme = isSciStyle ? 'plddt' : 'style';
      const m = loadMolecule(res.text, res.fileName, res.meta);
      this.mountMolecule(m, res.fileName, false, '', '');
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  async loadSample(id: string) {
    const entry = CURATED_SAMPLES.find((s) => s.id === id);
    const file = entry?.file ?? `${id}.sdf`;
    this.showStatus(`Loading ${entry?.name ?? id}…`);
    try {
      const res = await fetch(`samples/${file}`);
      if (!res.ok) throw new Error(`Sample "${id}" not found.`);
      await this.loadText(await res.text(), file, entry ? {
        id: entry.name,
        source: entry.ccd ? `Natural Product · PubChem CID ${entry.cid} / CCD ${entry.ccd}` : `Natural Product · PubChem CID ${entry.cid}`,
        pubchemCid: entry.cid,
        organism: entry.organism,
        npClass: entry.npClass,
      } : {});
      this.isSample = true;
      this.activeSampleId = entry?.id ?? id;
      this.refreshExemplarUI();
      this.els.hint.classList.remove('hidden');
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  async fetchPubChem(query: string) {
    this.showError('');
    this.showStatus(`Fetching "${query.trim()}" from PubChem…`);
    try {
      const res = await fetchFromPubChem(query);
      await this.loadText(res.sdf, res.fileName, res.meta);
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  async fetchNP(query: string) {
    this.showError('');
    this.showStatus(`Searching natural products for "${query.trim()}"…`);
    try {
      const res = await fetchNaturalProduct(query);
      await this.loadText(res.sdf, res.fileName, res.meta);
    } catch (e) {
      this.showError((e as Error).message);
    } finally {
      this.showStatus('');
    }
  }

  private mountMolecule(
    m: Molecule,
    name: string,
    isSample = false,
    sampleId = '',
    bioSampleId = '',
    explicitModality?: Modality,
    autoMixComplexes = false,
  ) {
    this.molecule = m;
    this.fileName = name;
    this.isSample = isSample;
    this.activeSampleId = sampleId;
    this.activeBioSampleId = bioSampleId;
    this.entityOverrides = {};
    this.defaultComplexSnapshot = '';
    this.target = '';

    // Auto-reset macromolecule-incompatible representations cleanly
    if (m.bio && (this.settings.representation === 'blob' || this.settings.representation === 'spacefill')) {
      this.settings.representation = 'auto';
    } else if (!m.bio && (this.settings.representation === 'ribbon' || this.settings.representation === 'surface')) {
      this.settings.representation = 'auto';
    }
    const isSciStyle = this.settings.style === 'normal' || this.settings.style === 'surface';
    if (!m.bio || !isSciStyle) this.settings.colorScheme = 'style';
    else if (m.bio.isPredictedConfidence && (!this.settings.colorScheme || this.settings.colorScheme === 'style')) {
      this.settings.colorScheme = 'plddt';
    }

    const detectedMod: Modality = explicitModality ?? (m.bio ? m.bio.modality : 'small-molecule');
    this.setActiveModality(detectedMod);

    this.els.hint.classList.toggle('hidden', !isSample);
    this.guard();
    this.showError('');
    this.r.setMolecule(m);
    const cam = store.get<CameraState>(camKey(m.id));
    if (cam && MolZooRenderer.validCamera(cam)) {
      this.r.setCameraState(cam);
      this.r.ensureCentered();
    } else if (cam) {
      store.set(camKey(m.id), null);
    }
    if (FRONT_STAGED_STYLES.has(this.settings.style)) {
      this.r.ensureFrontView();
    }
    this.r.setStyle(getStyle(this.settings.style), {
      seed: this.settings.seed,
      deform: this.settings.deform,
      representation: this.settings.representation,
      colorScheme: m.bio ? (this.settings.colorScheme ?? 'style') : 'style',
      showHydrogens: this.settings.showHydrogens,
      colors: this.colorParam(this.settings.style),
      faces: this.settings.faces !== false,
      ascii: this.settings.asciiAmount ?? 0.5,
      art: !!this.settings.artMode,
    });
    if (m.bio) {
      if (autoMixComplexes && detectedMod === 'complex') {
        const bioEntry = bioSampleId ? CURATED_BIO_SAMPLES.find((s) => s.id === bioSampleId) : undefined;
        this.applyDefaultComplexMix(bioEntry);
      } else {
        this.r.setEntityConfigs(this.entityOverrides);
      }
    } else {
      this.applyChainStyles();
    }
    this.refreshChainUI();
    this.refreshChainsStudio();
    this.refreshStyleUI();
    this.refreshInfo();
    this.closeDrawer();
    document.title = `MolZoo · ${m.id}`;
  }

  async loadText(text: string, name: string, meta: LoadMetadata = {}, opts: { autoMix?: boolean } = {}) {
    try {
      const m = loadMolecule(text, name.replace(/ \(.*\)$/, ''), meta);
      this.rawLoadedText = text;
      this.activePdbId = '';
      this.activeUniProtId = '';
      this.activeBioAssembly = false;
      this.mountMolecule(m, name, false, '', '', undefined, !!opts.autoMix);
    } catch (e) {
      this.showError((e as Error).message);
      throw e;
    }
  }

  async addCurrentToZooItem(): Promise<ZooItem | null> {
    const m = this.molecule;
    if (!m) return null;
    await this.zoo.initLoad();
    const rawBlob = await this.r.exportPNG(512, 512, true);
    const thumb = await normalizeThumbBlob(rawBlob, 512);
    const st = getStyle(this.settings.style);
    const colors = this.colorsFor(st.id);
    const sampleId = this.isSample && this.activeSampleId ? this.activeSampleId : undefined;
    const bioSampleId = this.activeBioSampleId || undefined;
    const pdbId = this.activePdbId || undefined;
    const uniprotId = this.activeUniProtId || undefined;
    const modality: Modality = m.bio ? m.bio.modality : 'small-molecule';
    const zooGroup: ZooItem['zooGroup'] =
      modality === 'nucleic'
        ? (m.bio && m.bio.summary.rna > m.bio.summary.dna ? 'rna' : 'dna')
        : modality;

    let structureKey: string | undefined;
    let structureFileName: string | undefined;
    if (m.bio && !bioSampleId && !pdbId && !uniprotId) {
      const rawText = this.rawLoadedText || serializePdb(m);
      structureFileName = this.rawLoadedText && this.fileName ? this.fileName : `${m.id}.pdb`;
      structureKey = await cacheStructureText(rawText, structureFileName);
    }

    const entityStyles: ZooItem['entityStyles'] = m.bio && Object.keys(this.entityOverrides).length
      ? Object.fromEntries(
          Object.entries(this.entityOverrides).map(([k, v]) => [
            k,
            {
              ...(v.style ? { style: v.style.id } : {}),
              ...(typeof v.visible === 'boolean' ? { visible: v.visible } : {}),
              ...(v.colorScheme ? { colorScheme: v.colorScheme } : {}),
              ...(v.representation ? { representation: v.representation } : {}),
              ...(typeof v.art === 'boolean' ? { art: v.art } : {}),
              ...(v.colors ? { colors: [rgbToHex(v.colors[0]), rgbToHex(v.colors[1])] as [string, string] } : {}),
            },
          ]),
        )
      : undefined;

    let styleLabel = st.label;
    if (m.bio && entityStyles) {
      const visStyles = new Set<string>();
      for (const e of m.bio.entities) {
        const ov = this.entityOverrides[e.id];
        const vis = ov && typeof ov.visible === 'boolean' ? ov.visible : (e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket');
        if (!vis) continue;
        visStyles.add(ov?.style?.id ?? st.id);
      }
      if (visStyles.size > 1) styleLabel = 'Mixed Styles';
      else if (visStyles.size === 1) styleLabel = getStyle([...visStyles][0]).label;
    }

    const item: ZooItem = {
      id: `${m.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${st.id}-${Date.now().toString(36)}`,
      name: m.id,
      formula: m.bio ? this.bioSummaryText(m) : m.formula,
      mw: Math.round(m.molecularWeight),
      modality,
      zooGroup,
      isCustom: true,
      sampleId,
      bioSampleId,
      pdbId,
      bioAssembly: this.activeBioAssembly || undefined,
      uniprotId,
      pubchemCid: m.pubchemCid,
      sdf: !m.bio && !sampleId ? serializeSdf(m) : undefined,
      structureKey,
      structureFileName,
      style: st.id,
      styleLabel,
      representation: this.settings.representation,
      colorScheme: m.bio ? (this.settings.colorScheme ?? 'style') : undefined,
      entityStyles,
      artMode: !!this.settings.artMode,
      showHydrogens: !!this.settings.showHydrogens,
      seed: this.settings.seed,
      deform: this.settings.deform,
      colors,
      camera: this.r.getCameraState(),
      thumb,
    };
    const saved = this.zoo.addItem(item);
    await this.zoo.flushPersist();
    this.els.zooBadge?.classList.remove('pop');
    void this.els.zooBadge?.offsetWidth;
    this.els.zooBadge?.classList.add('pop');
    this.showToast(`Saved "${m.id}" to My Zoo`, 'Open My Zoo', () => void this.zoo.open('custom'));
    return saved;
  }

  private async addCurrentToZoo(btn: HTMLButtonElement) {
    if (!this.molecule) return;
    const prev = btn.textContent || '+ Zoo';
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      await this.addCurrentToZooItem();
      btn.textContent = 'Saved!';
      setTimeout(() => {
        btn.textContent = prev;
        btn.disabled = false;
      }, 900);
    } catch (e) {
      this.showError((e as Error).message);
      btn.textContent = prev;
      btn.disabled = false;
    }
  }

  private async openZooItemInStudio(item: ZooItem) {
    this.settings.style = item.style;
    this.settings.representation = item.representation;
    this.settings.colorScheme = item.colorScheme ?? 'style';
    this.settings.artMode = item.artMode;
    this.settings.showHydrogens = item.showHydrogens;
    this.settings.seed = item.seed;
    const dVal = typeof item.deform === 'number' && Number.isFinite(item.deform) ? item.deform : 0;
    this.settings.deform = dVal;
    this.settings.deforms = { ...(this.settings.deforms ?? {}), [item.style]: dVal };
    if (item.colors) {
      this.settings.colors = { ...(this.settings.colors ?? {}), [item.style]: item.colors };
    }
    this.saveSettings();
    let loadedFromCache = false;
    if (item.structureText) {
      await this.loadText(item.structureText, item.structureFileName || `${item.name}.pdb`, { id: item.name, pubchemCid: item.pubchemCid });
      loadedFromCache = true;
    } else if (item.structureKey) {
      const cached = await loadCachedStructure(item.structureKey);
      if (cached) {
        await this.loadText(cached.text, item.structureFileName || cached.fileName || `${item.name}.pdb`, { id: item.name, pubchemCid: item.pubchemCid });
        loadedFromCache = true;
      }
    }
    if (!loadedFromCache) {
      if (item.bioSampleId) {
        await this.loadBioSample(item.bioSampleId, { skipDefaultMix: true });
      } else if (item.pdbId) {
        await this.fetchRCSB(item.pdbId, !!item.bioAssembly, { skipDefaultMix: true });
      } else if (item.uniprotId) {
        await this.fetchAlphaFold(item.uniprotId);
      } else if (item.sdf) {
        await this.loadText(item.sdf, `${item.name}.sdf`, { id: item.name, pubchemCid: item.pubchemCid });
      } else if (item.sampleId) {
        await this.loadSample(item.sampleId);
      } else if (item.pubchemCid) {
        await this.fetchPubChem(String(item.pubchemCid));
      } else if (!item.modality || item.modality === 'small-molecule') {
        await this.fetchPubChem(item.name);
      } else {
        this.showError(`Cached 3D coordinates for "${item.name}" are not available locally. Please re-upload the structure.`);
        return;
      }
    }
    if (item.modality) {
      this.setActiveModality(item.modality);
      this.refreshInfo();
    }
    if (item.entityStyles && this.molecule?.bio) {
      const chainMap: Record<string, string> = {};
      let hiddenSome = false;
      for (const [eid, ec] of Object.entries(item.entityStyles)) {
        if (ec.visible === false) hiddenSome = true;
        const cA = ec.colors?.[0] ? hexToRgb(ec.colors[0]) : null;
        const cB = ec.colors?.[1] ? hexToRgb(ec.colors[1]) : null;
        this.entityOverrides[eid] = {
          ...(ec.style ? { style: getStyle(ec.style) } : {}),
          ...(typeof ec.visible === 'boolean' ? { visible: ec.visible } : {}),
          ...(ec.colorScheme ? { colorScheme: ec.colorScheme } : {}),
          ...(ec.representation ? { representation: ec.representation } : {}),
          ...(typeof ec.art === 'boolean' ? { art: ec.art } : {}),
          ...(cA && cB ? { colors: [cA, cB] } : {}),
        };
        if (ec.style) chainMap[eid] = ec.style;
      }
      this.settings.chainStyles = { ...(this.settings.chainStyles ?? {}), [this.molecule.id]: chainMap };
      this.applyEntityOverrides();
      if (item.camera && MolZooRenderer.validCamera(item.camera)) {
        this.r.setCameraState(item.camera);
      } else if (hiddenSome) {
        const visIds = this.molecule.bio.entities
          .filter((e) => {
            if (e.kind === 'water' || e.isBufferArtifact) return false;
            const ov = this.entityOverrides[e.id];
            if (ov && typeof ov.visible === 'boolean') return ov.visible;
            return e.kind !== 'pocket';
          })
          .map((e) => e.id);
        if (visIds.length > 0) this.r.frameComponents(visIds);
        else this.r.resetCamera();
      } else {
        this.r.resetCamera();
      }
      this.refreshChainUI();
      this.refreshChainsStudio();
      this.refreshStyleUI();
    } else if (item.camera && MolZooRenderer.validCamera(item.camera)) {
      this.r.setCameraState(item.camera);
    } else {
      this.r.resetCamera();
    }
  }

  private deformFor(id: string): number {
    const v = this.settings.deforms?.[id] ?? 0;
    return getStyle(id).deformable ? Math.max(0, Math.min(1, v)) : 0;
  }

  setStyle(id: string) {
    const st = getStyle(id);
    this.settings.style = st.id;
    this.guard();
    this.settings.deform = this.deformFor(st.id);
    if (
      this.molecule?.bio &&
      st.id !== 'normal' &&
      st.id !== 'surface' &&
      (this.settings.colorScheme === 'base' || this.settings.colorScheme === 'plddt')
    ) {
      this.settings.colorScheme = 'style';
      this.r.setParams({ colorScheme: 'style' });
    }
    this.r.setStyle(st, { colors: this.colorParam(st.id), deform: this.settings.deform });
    if (FRONT_STAGED_STYLES.has(st.id)) {
      this.r.ensureFrontView();
    }
    this.applyChainStyles();
    this.refreshChainUI();
    this.refreshStyleUI();
    this.saveSettings();
  }

  setArtMode(on: boolean) {
    this.settings.artMode = !!on;
    this.guard();
    (this.els.art as HTMLInputElement).checked = this.settings.artMode;
    this.r.setParams({ art: this.settings.artMode });
    this.r.setComponentArt(this.chainArtAssign());
    this.refreshStyleUI();
    this.saveSettings();
  }

  setFaces(on: boolean) {
    this.settings.faces = !!on;
    this.r.setParams({ faces: this.settings.faces });
    this.refreshStyleUI();
    this.saveSettings();
  }

  setAsciiAmount(v: number) {
    this.settings.asciiAmount = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
    this.r.setParams({ ascii: this.settings.asciiAmount });
    this.refreshStyleUI();
    this.saveSettings();
  }

  private lightSel = 0;
  private padLights(): PadLight[] {
    const ls = this.settings.lights;
    return ls && ls.length ? ls : [{ ...LIGHT_DEFAULTS[0] }];
  }
  private lightParam() {
    if (!this.settings.sun) return null;
    const out = this.padLights().map((l) => ({ x: l.x, y: l.y, color: hexToRgb(l.color) ?? ([1, 1, 1] as RGB) }));
    return out.length ? out : null;
  }
  private syncLightUI() {
    const pad = this.els.lightPad, ls = this.padLights();
    this.lightSel = Math.max(0, Math.min(ls.length - 1, this.lightSel));
    while (pad.children.length > ls.length) pad.lastElementChild!.remove();
    while (pad.children.length < ls.length) pad.append(h('button', { class: 'dot', type: 'button' }));
    ls.forEach((l, i) => {
      const d = pad.children[i] as HTMLElement;
      d.dataset.i = String(i);
      d.style.left = `${50 + l.x * 50}%`;
      d.style.top = `${50 - l.y * 50}%`;
      d.style.background = l.color;
      d.setAttribute('aria-pressed', String(i === this.lightSel));
    });
    pad.classList.toggle('off', !this.settings.sun);
    (this.els.lightColor as HTMLInputElement).value = ls[this.lightSel].color;
    this.els.lightOn.setAttribute('aria-pressed', String(!!this.settings.sun));
    (this.els.lightAdd as HTMLButtonElement).disabled = ls.length >= MAX_LIGHTS;
    (this.els.lightDel as HTMLButtonElement).disabled = ls.length <= 1;
  }
  setLights(lights: PadLight[] | null) {
    if (lights === null) this.settings.sun = false;
    else {
      this.settings.lights = lights.slice(0, MAX_LIGHTS).map((l) => ({ ...onPad(l.x, l.y), color: hexToRgb(l.color) ? l.color : '#ffffff' }));
      this.settings.sun = this.settings.lights.length > 0;
    }
    this.syncLightUI();
    this.r.setParams({ light: this.lightParam() });
    this.saveSettings();
  }
  addLight() {
    const ls = this.padLights();
    if (ls.length >= MAX_LIGHTS) return;
    const far = (d: PadLight) => Math.min(...ls.map((l) => Math.hypot(l.x - d.x, l.y - d.y)));
    const next = LIGHT_DEFAULTS.slice().sort((a, b) => far(b) - far(a))[0];
    this.lightSel = ls.length;
    const color = LIGHT_DEFAULTS.map((d) => d.color).find((c) => !ls.some((l) => l.color.toLowerCase() === c)) ?? next.color;
    this.setLights([...ls, { x: next.x, y: next.y, color }]);
  }
  removeLight() {
    const ls = this.padLights();
    if (ls.length <= 1) return;
    const i = this.lightSel;
    this.lightSel = Math.max(0, i - 1);
    this.setLights(ls.filter((_, j) => j !== i));
  }

  setSeed(seed: number) {
    this.settings.seed = seed;
    (this.els.seed as HTMLInputElement).value = String(seed);
    this.r.setParams({ seed });
    this.saveSettings();
  }

  setDeform(v: number, everyStyle = false) {
    const amount = Math.max(0, Math.min(1, v));
    const d = (this.settings.deforms ??= {});
    if (everyStyle) for (const st of allStyles()) if (st.deformable) d[st.id] = amount;
    d[this.settings.style] = amount;
    this.settings.deform = this.deformFor(this.settings.style);
    this.r.setParams({ deform: this.settings.deform });
    this.refreshStyleUI();
    this.saveSettings();
  }

  async loadUploadedFile(f: File) {
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.json')) {
      const text = await f.text();
      if (isSceneRecipeJson(text)) {
        if (this.zoo?.isOpen()) this.zoo.close();
        await this.applySceneRecipe(parseSceneRecipe(text));
        return;
      }
      try {
        const parsed = JSON.parse(text) as ZooManifest;
        if (parsed && Array.isArray(parsed.items)) {
          const n = await this.zoo.importManifest(parsed);
          await this.zoo.open('custom');
          this.showToast(`Imported ${n} ${n === 1 ? 'specimen' : 'specimens'} into My Zoo`);
          return;
        }
      } catch {
        /* fall through to error */
      }
      this.showError('Unrecognized JSON file (expected a .molzoo.json scene recipe or a .zoo.json Zoo manifest).');
      return;
    }
    if (this.zoo?.isOpen()) this.zoo.close();
    if (lower.endsWith('.gz') || lower.endsWith('.bcif')) {
      this.showStatus(`Loading ${f.name}…`);
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const m = await loadMoleculeFromBytes(bytes, f.name);
        let rawText = '';
        if (lower.endsWith('.gz') && !lower.endsWith('.bcif.gz')) {
          try {
            const plain = await gunzipBytes(bytes);
            if (plain.byteLength <= 12 * 1024 * 1024) {
              rawText = new TextDecoder('utf-8').decode(plain);
            }
          } catch {
            /* fallback to serializePdb when caching */
          }
        }
        this.rawLoadedText = rawText;
        this.activePdbId = '';
        this.activeUniProtId = '';
        this.activeBioAssembly = false;
        this.mountMolecule(m, f.name, false, '', '', undefined, true);
      } catch (e) {
        this.showError((e as Error).message);
      } finally {
        this.showStatus('');
      }
      return;
    }
    const text = await f.text();
    if (lower.endsWith('.smi') || lower.endsWith('.smiles')) {
      const firstLine = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('#'));
      const smiles = firstLine?.split(/\s+/)[0];
      if (!smiles) {
        this.showError('SMILES file is empty.');
        return;
      }
      await this.fetchPubChem(smiles);
      return;
    }
    await this.loadText(text, f.name, {}, { autoMix: true }).catch(() => undefined);
  }

  async overlayDockedLigandFile(f: File) {
    if (!this.molecule?.bio) return this.loadUploadedFile(f);
    try {
      const text = await f.text();
      const lig = loadMolecule(text, f.name);
      const merged = mergeDockedLigand(this.molecule, lig, f.name);
      const newEnt = merged.bio!.entities[merged.bio!.entities.length - 1];
      const prevOverrides = { ...this.entityOverrides };
      this.rawLoadedText = '';
      this.activeBioSampleId = '';
      this.activePdbId = '';
      this.activeUniProtId = '';
      this.activeBioAssembly = false;
      this.mountMolecule(merged, `${this.fileName} + ${f.name}`, false, '', '', 'complex');
      this.entityOverrides = { ...prevOverrides, [newEnt.id]: { style: getStyle('gummy'), visible: true } };
      this.applyEntityOverrides();
      this.refreshChainUI();
      this.refreshChainsStudio();
      this.refreshStyleUI();
      this.showToast(`Overlaid docked ligand "${lig.id}" onto complex`);
    } catch (e) {
      this.showError((e as Error).message);
    }
  }

  downloadStructure() {
    if (!this.molecule) return;
    const isMacro = !!this.molecule.bio;
    const content = isMacro ? serializePdb(this.molecule) : serializeSdf(this.molecule);
    const ext = isMacro ? 'pdb' : 'sdf';
    const mime = isMacro ? 'chemical/x-pdb;charset=utf-8' : 'chemical/x-mdl-sdfile;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
    const a = h('a', { href: url, download: `${slug}.${ext}` }) as HTMLAnchorElement;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  downloadSDF() {
    this.downloadStructure();
  }

  exportRecipe(): MolZooSceneRecipe | null {
    const m = this.molecule;
    if (!m) return null;
    const hasExternalSource = !!(this.activeBioSampleId || this.activeSampleId || this.activePdbId || this.activeUniProtId || m.pubchemCid);
    return {
      format: 'molzoo-scene',
      version: 1,
      savedAt: new Date().toISOString(),
      name: m.id,
      modality: m.bio ? m.bio.modality : 'small-molecule',
      source: {
        ...(this.isSample && this.activeSampleId ? { sampleId: this.activeSampleId } : {}),
        ...(this.activeBioSampleId ? { bioSampleId: this.activeBioSampleId } : {}),
        ...(this.activePdbId ? { pdbId: this.activePdbId, bioAssembly: this.activeBioAssembly } : {}),
        ...(this.activeUniProtId ? { uniprotId: this.activeUniProtId } : {}),
        ...(m.pubchemCid ? { pubchemCid: m.pubchemCid } : {}),
        fileName: this.fileName,
        ...(!hasExternalSource ? { embeddedText: this.rawLoadedText || (m.bio ? serializePdb(m) : serializeSdf(m)) } : {}),
      },
      global: {
        style: this.settings.style,
        representation: this.settings.representation,
        colorScheme: this.settings.colorScheme ?? 'style',
        artMode: !!this.settings.artMode,
        showHydrogens: !!this.settings.showHydrogens,
        seed: this.settings.seed,
        deform: this.settings.deform,
        colors: this.settings.colors,
      },
      entities: serializeEntityConfigs(this.entityOverrides, rgbToHex),
      camera: this.r.getCameraState(),
    };
  }

  downloadRecipe() {
    const rec = this.exportRecipe();
    if (!rec) return;
    const blob = new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = rec.name.replace(/[^A-Za-z0-9._-]+/g, '-');
    const a = h('a', { href: url, download: `${slug}.molzoo.json` }) as HTMLAnchorElement;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async applySceneRecipe(rec: MolZooSceneRecipe) {
    this.settings.style = rec.global.style || 'normal';
    this.settings.representation = rec.global.representation || 'auto';
    this.settings.colorScheme = rec.global.colorScheme || 'style';
    this.settings.artMode = !!rec.global.artMode;
    this.settings.showHydrogens = !!rec.global.showHydrogens;
    this.settings.seed = rec.global.seed ?? 7;
    this.settings.deform = rec.global.deform ?? 0;
    if (rec.global.colors) this.settings.colors = { ...this.settings.colors, ...rec.global.colors };
    this.saveSettings();

    if (rec.source.bioSampleId) await this.loadBioSample(rec.source.bioSampleId, { skipDefaultMix: true });
    else if (rec.source.pdbId) await this.fetchRCSB(rec.source.pdbId, !!rec.source.bioAssembly, { skipDefaultMix: true });
    else if (rec.source.uniprotId) await this.fetchAlphaFold(rec.source.uniprotId);
    else if (rec.source.sampleId) await this.loadSample(rec.source.sampleId);
    else if (rec.source.pubchemCid) await this.fetchPubChem(String(rec.source.pubchemCid));
    else if (rec.source.embeddedText) await this.loadText(rec.source.embeddedText, rec.source.fileName || `${rec.name}.pdb`, { id: rec.name });

    if (this.molecule?.bio && rec.entities) {
      const next: Record<string, EntityRenderConfig> = {};
      for (const [eid, ec] of Object.entries(rec.entities)) {
        const cA = ec.colors?.[0] ? hexToRgb(ec.colors[0]) : null;
        const cB = ec.colors?.[1] ? hexToRgb(ec.colors[1]) : null;
        next[eid] = {
          ...(ec.style ? { style: getStyle(ec.style) } : {}),
          ...(ec.representation ? { representation: ec.representation } : {}),
          ...(ec.colorScheme ? { colorScheme: ec.colorScheme } : {}),
          ...(typeof ec.visible === 'boolean' ? { visible: ec.visible } : {}),
          ...(typeof ec.art === 'boolean' ? { art: ec.art } : {}),
          ...(cA && cB ? { colors: [cA, cB] } : {}),
        };
      }
      this.entityOverrides = next;
      this.applyEntityOverrides();
      this.refreshChainUI();
      this.refreshChainsStudio();
      this.refreshStyleUI();
    }
    if (rec.camera && MolZooRenderer.validCamera(rec.camera)) {
      this.r.setCameraState(rec.camera);
    }
  }

  async downloadPNG() {
    if (!this.molecule) return;
    const n = this.settings.exportSize;
    const clear = !!this.settings.exportTransparent;
    const rawBlob = await this.r.exportPNG(n, n, clear);
    const blob = await stampPngBlobDpi(rawBlob, 300);
    const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
    const name = `${slug}-${this.settings.style}-seed${this.settings.seed}-${n}-300dpi${clear ? '-transparent' : ''}.png`;
    this.showImageDialog(
      blob,
      name,
      `${name} · ${n} × ${n} px · 300 DPI · ${clear ? 'transparent' : 'white paper'}`,
      `Exported ${this.settings.style} rendering of ${this.molecule.id}`,
    );
  }

  /**
   * Capture transparent PNG blobs per visible entity (for Complexes with 2..10 visible entities)
   * or a single transparent artwork layer (for single molecules/proteins), restoring exact camera & state!
   */
  private async captureExportLayers(targetSize: number): Promise<{ id: string; label: string; blob: Blob }[]> {
    const m = this.molecule;
    if (!m) return [];
    const bio = m.bio;
    if (bio) {
      const visEnts = bio.entities.filter((e) => {
        const ov = this.entityOverrides[e.id];
        if (ov && typeof ov.visible === 'boolean') return ov.visible;
        return e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket';
      });
      if (visEnts.length >= 2 && visEnts.length <= 10) {
        const layerSize = visEnts.length >= 5 ? Math.min(targetSize, 1536) : Math.min(targetSize, 2048);
        const savedConfigs = this.r.getAllEntityConfigs();
        const savedCam = this.r.getCameraState();
        const out: { id: string; label: string; blob: Blob }[] = [];
        try {
          for (const ent of visEnts) {
            const iso: Record<string, EntityRenderConfig> = {};
            for (const other of bio.entities) {
              const prev = savedConfigs[other.id] ?? {};
              iso[other.id] = { ...prev, visible: other.id === ent.id };
            }
            this.r.setEntityConfigs(iso);
            this.r.setCameraState(savedCam);
            const raw = await this.r.exportPNG(layerSize, layerSize, true);
            out.push({ id: ent.id, label: ent.label, blob: await stampPngBlobDpi(raw, 300) });
          }
        } finally {
          this.r.setEntityConfigs(savedConfigs);
          this.r.setCameraState(savedCam);
        }
        return out;
      }
    }
    const raw = await this.r.exportPNG(targetSize, targetSize, true);
    return [{ id: 'Artwork', label: m.id, blob: await stampPngBlobDpi(raw, 300) }];
  }

  /** Export a layered 300-DPI Adobe Photoshop `.psd` (separate named layers per complex subunit/ligand + toggleable Background!). */
  async downloadPSD(btn?: HTMLButtonElement) {
    if (!this.molecule) return;
    const prevTxt = btn?.textContent ?? 'Photoshop (.psd)';
    if (btn) { btn.disabled = true; btn.textContent = 'Building PSD…'; }
    try {
      const reqSize = Math.min(2048, this.settings.exportSize);
      const captured = await this.captureExportLayers(reqSize);
      const isMulti = captured.length > 1;
      const size = isMulti && captured.length >= 5 ? Math.min(reqSize, 1536) : reqSize;
      const clear = !!this.settings.exportTransparent;

      const psdLayers: PsdLayerInput[] = [];
      const bgRgba = new Uint8ClampedArray(size * size * 4);
      bgRgba.fill(255);
      psdLayers.push({ name: 'Background', left: 0, top: 0, width: size, height: size, rgba: bgRgba, visible: !clear });

      for (const item of captured) {
        const rgba = await pngBlobToRgba(item.blob, size, size);
        psdLayers.push({ name: item.label, left: 0, top: 0, width: size, height: size, rgba, visible: true });
      }

      const psdBytes = buildLayeredPSD(size, size, psdLayers, 300);
      const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
      triggerFileDownload(
        new Blob([psdBytes.buffer as ArrayBuffer], { type: 'image/vnd.adobe.photoshop' }),
        `${slug}-${this.settings.style}-${isMulti ? `${captured.length}layers-` : ''}300dpi.psd`,
      );
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevTxt; }
    }
  }

  /** Export an Adobe Illustrator-native 300-DPI `.svg` (separate `<g>` layers per subunit + live editable vector caption!). */
  async downloadSVG(btn?: HTMLButtonElement) {
    if (!this.molecule) return;
    const prevTxt = btn?.textContent ?? 'Illustrator (.svg)';
    if (btn) { btn.disabled = true; btn.textContent = 'Building SVG…'; }
    try {
      const reqSize = Math.min(2048, this.settings.exportSize);
      const captured = await this.captureExportLayers(reqSize);
      const size = captured.length >= 5 ? Math.min(reqSize, 1536) : reqSize;
      const clear = !!this.settings.exportTransparent;

      const svgLayers: SvgImageLayer[] = [];
      for (const item of captured) {
        svgLayers.push({
          id: item.id,
          label: item.label,
          dataUrl: await blobToDataUrl(item.blob),
          x: 0,
          y: 0,
          width: size,
          height: size,
        });
      }

      const subtitle = this.molecule.bio
        ? `${this.bioSummaryText(this.molecule)} · ${getStyle(this.settings.style).label} · MolZoo 300 DPI`
        : `${this.molecule.formula} · ${Math.round(this.molecule.molecularWeight)} Da · ${getStyle(this.settings.style).label}`;
      const svgText = buildIllustratorSVG({
        width: size,
        height: size,
        dpi: 300,
        background: clear ? null : '#ffffff',
        title: this.molecule.id,
        subtitle,
        layers: svgLayers,
      });
      const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
      triggerFileDownload(
        new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }),
        `${slug}-${this.settings.style}-illustrator.svg`,
      );
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevTxt; }
    }
  }

  private showImageDialog(blob: Blob, name: string, title: string, alt: string) {
    const url = URL.createObjectURL(blob);
    const close = h('button', {}, 'Close');
    const dl = h('a', { href: url, download: name }, 'PNG (300 DPI)');
    dl.className = 'primary';
    dl.setAttribute('style', 'font-size:13px;padding:6px 12px;border-radius:999px;background:var(--ink);color:var(--on-ink);text-decoration:none');
    const psdBtn = h('button', { type: 'button', title: 'Download layered 300-DPI Adobe Photoshop .psd' }, 'Photoshop (.psd)') as HTMLButtonElement;
    psdBtn.addEventListener('click', () => void this.downloadPSD(psdBtn));
    const svgBtn = h('button', { type: 'button', title: 'Download editable 300-DPI Adobe Illustrator .svg' }, 'Illustrator (.svg)') as HTMLButtonElement;
    svgBtn.addEventListener('click', () => void this.downloadSVG(svgBtn));
    const hasMultiLayers = !!(this.molecule?.bio && this.molecule.bio.entities.filter((e) => {
      const ov = this.entityOverrides[e.id];
      if (ov && typeof ov.visible === 'boolean') return ov.visible;
      return e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket';
    }).length >= 2);
    const noteText = hasMultiLayers
      ? 'Ready for Photoshop & Adobe Illustrator at 300 DPI. Photoshop (.psd) and Illustrator (.svg) export each visible chain, ligand, and binding pocket on its own separate editable layer.'
      : 'Ready for Photoshop & Adobe Illustrator at 300 DPI. Photoshop (.psd) exports transparent artwork over a toggleable white background; Illustrator (.svg) adds editable vector labels.';
    const box = h(
      'div',
      { class: 'exportbox', role: 'dialog', 'aria-label': title },
      h('header', {}, h('h2', {}, title), h('div', { class: 'row' }, dl, psdBtn, svgBtn, close)),
      h('p', {}, noteText),
      h('div', { class: 'frame' }, h('img', { src: url, alt })),
    );
    const done = () => { box.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', esc, true); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
    close.addEventListener('click', done);
    document.addEventListener('keydown', esc, true);
    document.body.append(box);
    close.focus();
  }

  private tileAspect() {
    const v = document.getElementById('view') as HTMLElement;
    const a = v.clientWidth / Math.max(1, v.clientHeight);
    return Math.min(2, Math.max(0.75, a || 1));
  }

  async renderGallery(
    width = 640,
    ids = allStyles().map((s) => s.id),
    onTile?: (i: number, t: { id: string; label: string; blob: Blob }) => void,
    cancelled: () => boolean = () => false,
  ) {
    const current = this.settings.style;
    const height = Math.round(width / this.tileAspect());
    const out: { id: string; label: string; blob: Blob }[] = [];
    try {
      this.r.setComponentStyles(null);
      this.r.setComponentArt(null);
      for (let i = 0; i < ids.length && !cancelled(); i++) {
        const st = getStyle(ids[i]);
        this.r.setStyle(st, { colors: this.colorParam(st.id), deform: this.deformFor(st.id) });
        const blob = await this.r.exportPNG(width, height);
        const t = { id: ids[i], label: st.label + (this.settings.artMode && st.art ? ' · art' : ''), blob };
        out.push(t);
        onTile?.(i, t);
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
    } finally {
      this.r.setStyle(getStyle(current), { colors: this.colorParam(current), deform: this.deformFor(current) });
      this.applyChainStyles();
    }
    return out;
  }

  private async composeSheet(tiles: { label: string; blob: Blob }[]): Promise<Blob> {
    const imgs = await Promise.all(tiles.map((t) => createImageBitmap(t.blob)));
    const tw = imgs[0].width, th = imgs[0].height;
    let cols = 1, bestScore = Infinity;
    for (let k = 2; k <= 8; k++) {
      const r = Math.ceil(tiles.length / k);
      const score = Math.abs(Math.log((k * tw) / (r * th * 1.12) / 1.35)) + 0.35 * ((r * k - tiles.length) / k);
      if (score < bestScore) { bestScore = score; cols = k; }
    }
    const rows = Math.ceil(tiles.length / cols);
    const pad = Math.round(tw * 0.04), cap = Math.round(tw * 0.075), head = Math.round(tw * 0.12);
    const c = document.createElement('canvas');
    c.width = cols * tw + (cols + 1) * pad;
    c.height = head + rows * (th + cap) + rows * pad;
    const ctx = c.getContext('2d', { alpha: false })!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = '#2b2622';
    ctx.font = `600 ${Math.round(cap * 0.62)}px ${font}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.molecule!.id} (${this.molecule!.formula}) · ${tiles.length} styles · identical camera`, pad, head * 0.55);
    ctx.font = `${Math.round(cap * 0.5)}px ${font}`;
    imgs.forEach((im, i) => {
      const x = pad + (i % cols) * (tw + pad), y = head + Math.floor(i / cols) * (th + cap + pad);
      ctx.drawImage(im, x, y);
      ctx.fillStyle = '#6f655d';
      ctx.fillText(tiles[i].label, x + 4, y + th + cap * 0.5);
      im.close();
    });
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'));
  }

  async showGallery() {
    if (!this.molecule || document.querySelector('.gallery')) return;
    const styles = allStyles();
    const aspect = this.tileAspect();
    let closed = false;
    const urls: string[] = [];
    const tiles: { label: string; blob: Blob }[] = [];

    const close = h('button', {}, 'Close');
    const save = h('button', { disabled: '' }, 'Save overview PNG');
    const status = h('span', { class: 'status' }, `Rendering 0 / ${styles.length}…`);
    const figs = styles.map((st) => {
      const fig = h('figure', { 'data-style': st.id, title: `Switch to ${st.label}` }, h('div', { class: 'tile' }), h('figcaption', {}, st.label));
      fig.addEventListener('click', () => {
        if (!fig.querySelector('img')) return;
        this.setStyle(st.id);
        done();
      });
      return fig;
    });
    const grid = h('div', { class: 'grid' }, ...figs);
    grid.style.setProperty('--tile-aspect', String(aspect));
    const overlay = h(
      'div',
      { class: 'gallery', role: 'dialog', 'aria-label': 'Same-view gallery' },
      h('header', {}, h('h2', {}, `${this.molecule.id} · seed ${this.settings.seed} · identical camera`), h('div', { class: 'row' }, status, save, close)),
      grid,
    );

    const layout = () => {
      const W = grid.clientWidth, H = grid.clientHeight, gap = 12, capH = 26, n = figs.length;
      let best = { cols: 1, w: 0 }, bestEmpty = 0;
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols);
        const w = Math.min((W - gap * (cols - 1)) / cols, ((H - gap * (rows - 1)) / rows - capH) * aspect);
        const empty = (rows * cols - n) / cols;
        if (w * (1 - 0.12 * empty) > best.w * (1 - 0.12 * bestEmpty)) { best = { cols, w }; bestEmpty = empty; }
      }
      if (best.w < 150) best.cols = Math.max(1, Math.floor((W + gap) / (180 + gap)));
      grid.style.gridTemplateColumns = `repeat(${best.cols}, minmax(0, 1fr))`;
      grid.style.maxWidth = best.w >= 150 ? `${Math.ceil(best.cols * best.w + gap * (best.cols - 1))}px` : '';
    };
    const ro = new ResizeObserver(layout);
    const done = () => { closed = true; ro.disconnect(); overlay.remove(); urls.forEach((u) => URL.revokeObjectURL(u)); document.removeEventListener('keydown', esc, true); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.exportbox')) done(); };
    close.addEventListener('click', done);
    document.addEventListener('keydown', esc, true);
    save.addEventListener('click', async () => {
      save.setAttribute('disabled', '');
      try {
        const sheet = await this.composeSheet(tiles);
        const slug = this.molecule!.id.replace(/[^A-Za-z0-9._-]+/g, '-');
        const name = `${slug}-gallery-seed${this.settings.seed}.png`;
        this.showImageDialog(sheet, name, `${name} · all styles, identical camera`, `Overview of all styles for ${this.molecule!.id}`);
      } finally { save.removeAttribute('disabled'); }
    });
    document.body.append(overlay);
    ro.observe(grid);
    layout();
    close.focus();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    await this.renderGallery(
      Math.round(Math.min(900, Math.max(480, (grid.clientWidth / 3) * Math.min(2, devicePixelRatio || 1)))),
      styles.map((s) => s.id),
      (i, t) => {
        const url = URL.createObjectURL(t.blob);
        urls.push(url);
        tiles.push(t);
        const tile = figs[i].querySelector('.tile')!;
        tile.replaceChildren(h('img', { src: url, alt: `${t.label} rendering of ${this.molecule!.id}` }));
        figs[i].querySelector('figcaption')!.textContent = t.label;
        status.textContent = i + 1 < styles.length ? `Rendering ${i + 1} / ${styles.length}…` : `${styles.length} styles · click one to use it`;
      },
      () => closed,
    );
    if (!closed) save.removeAttribute('disabled');
  }

  private showError(msg: string) { this.els.error.textContent = msg; }
  private showStatus(msg: string) { this.els.status.textContent = msg; }
  private showToast(msg: string, actionLabel?: string, onAction?: () => void) {
    const el = this.els.toast;
    if (!el) return;
    clearTimeout(this.toastTimer);
    el.replaceChildren(h('span', { class: 'zoo-toast-msg' }, msg));
    if (actionLabel && onAction) {
      const btn = h('button', { type: 'button', class: 'zoo-toast-btn' }, actionLabel);
      btn.addEventListener('click', () => {
        el.classList.add('hidden');
        onAction();
      });
      el.append(btn);
    }
    el.classList.remove('hidden');
    this.toastTimer = window.setTimeout(() => el.classList.add('hidden'), actionLabel ? 5200 : 3200);
  }
  private saveSettings() { store.set(SETTINGS_KEY, this.settings); }

  private scheduleCameraSave() {
    clearTimeout(this.camSaveTimer);
    this.camSaveTimer = window.setTimeout(() => {
      const c = this.r.getCameraState();
      if (this.molecule && MolZooRenderer.validCamera(c)) store.set(camKey(this.molecule.id), c);
    }, 300);
  }

  private bindDrop(host: HTMLElement) {
    const drop = document.getElementById('drop')!;
    let dragDepth = 0;
    host.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth++;
      drop.classList.remove('hidden');
    });
    host.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      drop.classList.remove('hidden');
    });
    host.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) drop.classList.add('hidden');
    });
    host.addEventListener('drop', async (e) => {
      e.preventDefault();
      dragDepth = 0;
      drop.classList.add('hidden');
      const f = e.dataTransfer?.files?.[0];
      if (f) await this.loadUploadedFile(f);
    });
  }

  private bindKeys(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'SELECT') return;
      const styles = allStyles();
      const n = e.key === '0' ? 10 : parseInt(e.key, 10);
      if (n >= 1 && n <= Math.min(10, styles.length)) return this.chooseStyle(styles[n - 1].id);
      if (e.key === 'r' || e.key === 'R') return this.r.resetCamera();
      if (e.key === 'h' || e.key === 'H') return this.setShowHydrogens(!this.settings.showHydrogens);
      const cam = this.r.camera, target = this.r.controls.target;
      const rot = (axis: 'x' | 'y', ang: number) => {
        const offset = cam.position.clone().sub(target);
        const ax = axis === 'y' ? cam.up.clone().normalize() : cam.up.clone().cross(offset).normalize();
        offset.applyAxisAngle(ax, ang);
        if (axis === 'x') cam.up.applyAxisAngle(ax, ang);
        cam.position.copy(target).add(offset);
        cam.lookAt(target);
        this.r.invalidate();
        this.scheduleCameraSave();
      };
      const step = 0.08;
      if (e.key === 'ArrowLeft') rot('y', -step);
      else if (e.key === 'ArrowRight') rot('y', step);
      else if (e.key === 'ArrowUp') rot('x', -step);
      else if (e.key === 'ArrowDown') rot('x', step);
      else if (e.key === '+' || e.key === '=' || e.key === '-') {
        const f = e.key === '-' ? 1.1 : 1 / 1.1;
        cam.position.copy(target).add(cam.position.clone().sub(target).multiplyScalar(f));
        this.r.invalidate();
        this.scheduleCameraSave();
      } else return;
      e.preventDefault();
    });
    canvas.addEventListener('pointerdown', () => canvas.focus());
  }
}
