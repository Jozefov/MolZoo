import { loadMolecule, LoadMetadata, serializeSdf } from '../io/load';
import { fetchFromPubChem, fetchNaturalProduct, suggestCompounds } from '../io/databases';
import { CURATED_SAMPLES, DEFAULT_EXEMPLAR_IDS, EXTRA_NATURAL_PRODUCTS } from '../io/naturalProducts';
import { coordinateFingerprint, Molecule } from '../model/molecule';
import type { Representation } from '../geometry/moleculeMesh';
import { allStyles, getStyle, styleGroupOf } from '../art/registry';
import { CameraState, MAX_LIGHTS, MolartRenderer, RENDERER_VERSION } from '../renderer/renderer';
import { ZooItem, ZooView } from './zoo';

interface Settings {
  style: string;
  seed: number;
  deform: number;
  deforms?: Record<string, number>;
  representation: Representation;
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

const SETTINGS_KEY = 'molart.small.settings.v2';
const PENDING_KEY = 'molart.small.pending.v1';
const camKey = (id: string) => `molart.small.camera.v1.${id}`;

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
  const subs = '₀₁₂₃₄₅₆₇₈₉';
  return formula.replace(/\d/g, (d) => subs[Number(d)] ?? d);
}

export class App {
  r: MolartRenderer;
  molecule: Molecule | null = null;
  fileName = '';
  isSample = false;
  activeSampleId = '';
  settings: Settings;
  private els: Record<string, HTMLElement> = {};
  private camSaveTimer = 0;
  private safeStartNote = '';
  private target = '';
  private pendingTimer = 0;
  private suggestTimer = 0;
  private closeDrawer: () => void = () => {};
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
      this.safeStartNote = `MolArt did not finish drawing “${label}”${pend.art ? ' in art mode' : ''} last time, so it started in Scientific instead.`;
      this.settings.style = 'normal';
      this.settings.artMode = false;
      store.set(SETTINGS_KEY, this.settings);
    }
    store.set(PENDING_KEY, null);
    window.addEventListener('pagehide', () => store.set(PENDING_KEY, null));

    if (params.get('style')) this.settings.style = params.get('style')!;
    if (params.get('seed')) this.settings.seed = parseInt(params.get('seed')!, 10) || 0;
    if (params.get('rep') && ['auto', 'flow', 'blob', 'ball-stick', 'sticks', 'spacefill'].includes(params.get('rep')!)) {
      this.settings.representation = params.get('rep') as Representation;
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
    const main = h('main', {}, canvas, h('div', { class: 'drop hidden', id: 'drop' }, 'Drop .sdf / .mol / .mol2 / .cif / .xyz / .pdb / .smi'));
    const ui = this.buildPanel();
    this.els.canvasLabel = h('div', { class: 'canvas-label hidden', 'aria-live': 'polite' });
    main.append(ui.top, this.els.canvasLabel, this.els.status, this.els.error);
    this.zoo = new ZooView({
      onOpenInStudio: (item) => this.openZooItemInStudio(item),
      onCountChange: (count) => {
        const badge = this.els.zooBadge;
        if (badge) badge.textContent = count > 0 ? String(count) : '';
      },
    });
    root.append(main, ui.dock, ui.scrim, ui.drawer, this.zoo.el);

    this.r = new MolartRenderer(canvas);
    this.r.style = getStyle(this.settings.style);
    this.r.params = {
      seed: this.settings.seed,
      deform: this.settings.deform,
      representation: this.settings.representation,
      showHydrogens: this.settings.showHydrogens,
      light: this.lightParam(),
    };
    this.r.controls.addEventListener('change', () => this.scheduleCameraSave());
    this.bindDrop(main);
    this.bindKeys(canvas);
    new ResizeObserver(() => this.r.invalidate()).observe(main);
    this.refreshStyleUI();

    const cidParam = params.get('cid') ?? params.get('pubchem');
    const npParam = params.get('np');
    const directStudio = params.has('empty') || params.has('studio') || params.has('style') || params.has('sample') || !!cidParam || !!npParam;
    const startInZoo = params.has('zoo') || !directStudio;
    const sample = params.get('sample') ?? (params.has('empty') || cidParam || npParam ? null : 'paclitaxel');
    if (cidParam) void this.fetchPubChem(cidParam);
    else if (npParam) void this.fetchNP(npParam);
    else if (sample) void this.loadSample(sample).then(() => this.safeStartNote && this.showError(this.safeStartNote));
    else if (this.safeStartNote) this.showError(this.safeStartNote);

    if (startInZoo) void this.zoo.open();
  }

  private buildPanel(): { top: HTMLElement; dock: HTMLElement; drawer: HTMLElement; scrim: HTMLElement } {
    const els = this.els;
    const file = h('input', { type: 'file', accept: '.sdf,.mol,.mol2,.xyz,.pdb,.cif,.mmcif,.smi,.smiles', class: 'hidden', id: 'file' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (f) await this.loadUploadedFile(f);
      file.value = '';
    });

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

    // Universal 3D Form selector (works across ALL 33 styles!): Auto | Flow | Blob | Ball & Stick | Sticks | Spacefill
    const repBtns = h('div', { class: 'mode', role: 'group', 'aria-label': '3D molecular form' });
    const reps: [Representation, string, string][] = [
      ['auto', 'Auto', 'Use this style’s signature 3D form'],
      ['flow', 'Flow', 'Continuous unbroken calligraphic ribbon (zero atom/bond seams)'],
      ['blob', 'Blob', 'One unified organic metaball sculpture'],
      ['ball-stick', 'Ball & Stick', 'Classic atoms and multi-order bonds'],
      ['sticks', 'Sticks', 'Licorice smooth rods'],
      ['spacefill', 'Spacefill', 'Van der Waals spheres'],
    ];
    for (const [id, label, title] of reps) {
      const b = h('button', { 'data-rep': id, 'aria-pressed': String(this.settings.representation === id), title }, label);
      b.addEventListener('click', () => this.setRepresentation(id));
      repBtns.append(b);
    }
    const hBtn = h('button', { class: 'toggle', 'aria-pressed': String(this.settings.showHydrogens), title: 'Show or hide hydrogen atoms (key H)' }, 'H');
    hBtn.addEventListener('click', () => this.setShowHydrogens(!this.settings.showHydrogens));

    Object.assign(els, { facesBox, faces, asciiBox, ascii, asciiOut, artBox, art, modeSci, modeArt, repBtns, hBtn });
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
    const exportBtn = h('button', { class: 'primary' }, 'Export');
    exportBtn.addEventListener('click', () => void this.downloadPNG());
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
    const downloadSdfBtn = h('button', { type: 'button', title: 'Download the loaded 3D molecule structure as standard .sdf' }, 'Download .sdf');
    downloadSdfBtn.addEventListener('click', () => this.downloadSDF());
    openBtn.addEventListener('click', () => file.click());
    const searchBtn = h('button', {}, 'Search');
    const addZooBtn = h('button', { type: 'button', class: 'zoo-add-btn', title: 'Save the current molecule and style into your 3D Molecular Zoo' }, '+ Zoo') as HTMLButtonElement;
    addZooBtn.addEventListener('click', () => void this.addCurrentToZoo(addZooBtn));
    const zooBadge = h('span', { class: 'zoo-badge' }, '');
    els.zooBadge = zooBadge;
    const zooBtn = h('button', { type: 'button', class: 'zoo-open-btn', title: 'Open your 3D spherical Molecular Zoo atlas' }, 'Zoo', zooBadge);
    zooBtn.addEventListener('click', () => void this.zoo.open());
    const moreBtn = h('button', { id: 'moreBtn', class: 'round', 'aria-label': 'More', 'aria-expanded': 'false', title: 'More' }, '···');
    const closeBtn = h('button', { class: 'round', 'aria-label': 'Close' }, '×');
    const scrim = h('div', { class: 'scrim hidden' });

    const drawer = h(
      'aside',
      { class: 'drawer', 'aria-label': 'More', inert: '' },
      h('header', {}, h('h1', {}, 'MolArt'), closeBtn),
      h(
        'section',
        {},
        h('h2', {}, 'PubChem'),
        h('div', { class: 'row nowrap' }, pubchemInput, pubchemList, pubchemBtn),
      ),
      h(
        'section',
        {},
        h('h2', {}, 'Natural Products'),
        h('div', { class: 'row nowrap' }, npInput, npBtn),
        npQuick,
        sampleSel,
        h('div', { class: 'row' }, openBtn, downloadSdfBtn, file),
      ),
      h('section', {}, h('h2', {}, 'Picture'), h('div', { class: 'row' }, h('label', {}, 'Seed ', seed), size), h('div', { class: 'row' }, clearBox), h('div', { class: 'row' }, resetBtn, camBtn, galleryBtn)),
      h('section', {}, h('h2', {}, 'Light'), h('div', { class: 'row light' }, lightPad, h('div', { class: 'lightside' }, lightOn, h('div', { class: 'row' }, lightAdd, lightDel, lightColor)))),
      h('section', {}, h('h2', {}, 'Style'), technique),
      h('section', {}, h('h2', {}, 'Molecule'), els.info, h('p', { class: 'technique' }, 'Drag to rotate, scroll to zoom, right-drag to pan. R resets view; H toggles hydrogens; keys 1–9 and 0 switch styles.')),
    );

    const setDrawer = (open: boolean) => {
      drawer.classList.toggle('open', open);
      drawer.toggleAttribute('inert', !open);
      scrim.classList.toggle('hidden', !open);
      drawer.parentElement?.classList.toggle('sheet-open', open);
      moreBtn.setAttribute('aria-expanded', String(open));
    };
    this.closeDrawer = () => setDrawer(false);
    moreBtn.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
    searchBtn.addEventListener('click', () => { setDrawer(true); setTimeout(() => pubchemInput.focus(), 120); });
    closeBtn.addEventListener('click', () => setDrawer(false));
    scrim.addEventListener('click', () => setDrawer(false));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        setDrawer(false);
        if (this.zoo?.isOpen()) this.zoo.close();
      }
    });

    // Five always-available large (>460–1355 Da) exemplar molecules right in the top bar,
    // preceded by a dynamic active pill whenever the user searches or uploads another molecule!
    const exemplarBtns = h('div', { class: 'exemplars', role: 'group', 'aria-label': 'Molecules' });
    const customPill = h('button', { type: 'button', class: 'ex-pill custom-pill hidden', 'aria-pressed': 'true' });
    customPill.addEventListener('click', () => this.r.resetCamera());
    exemplarBtns.append(customPill);
    els.customPill = customPill;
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
      exemplarBtns.append(b);
    }
    els.exemplarBtns = exemplarBtns;

    const top = h(
      'div',
      { class: 'top' },
      h('div', { class: 'brand' }, h('h1', {}, 'MolArt'), els.name, els.hint),
      exemplarBtns,
      h('div', { class: 'row' }, addZooBtn, zooBtn, searchBtn, moreBtn, exportBtn),
    );
    const statement = h('div', { class: 'statement hidden', role: 'note', 'aria-live': 'polite' });
    els.statement = statement;
    const dock = h(
      'footer',
      { class: 'dock' },
      statement,
      h('div', { class: 'context' }, deformBox, colorBox, facesBox, asciiBox),
      styleBtns,
      h('div', { class: 'bar' }, artBox, repBtns, hBtn, els.chainBox, artWarn, deformWarn),
    );
    return { top, dock, drawer, scrim };
  }

  private refreshStyleUI() {
    const st = getStyle(this.settings.style);
    const assigned = this.chainAssign();
    const shownStyle = this.target ? assigned[this.target] ?? st.id : Object.keys(assigned).length ? '' : st.id;
    const row = this.els.styleBtns;
    row.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.style === shownStyle;
      b.setAttribute('aria-pressed', String(on));
      if (on && row.clientWidth > 0) row.scrollLeft = Math.max(0, b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2);
    });
    this.els.deformBox.classList.toggle('hidden', !st.deformable);
    const dt = document.getElementById('deformTitle');
    if (dt) dt.textContent = st.deformLabel ?? 'Melt';
    this.els.deform.title = st.deformHint ?? 'Artistic deformation (opt-in)';
    (this.els.deform as HTMLInputElement).value = String(this.settings.deform);
    document.getElementById('deformWarn')?.classList.toggle('hidden', !(st.deformable && this.settings.deform > 0));

    const used = [st, ...Object.values(assigned).map((id) => getStyle(id))];
    this.els.facesBox.classList.toggle('hidden', !used.some((x) => x.faces));
    const modes = this.chainArtAssign();
    const mainArt = !!this.settings.artMode;
    const shownArt: boolean | null = this.target ? modes[this.target] ?? mainArt : Object.keys(modes).length ? null : mainArt;
    const compIds = this.molecule ? this.molecule.components.map((c) => c.id) : [];
    const anyArt = compIds.length
      ? compIds.some((c) => (modes[c] ?? mainArt) && !!getStyle(assigned[c] ?? st.id).art)
      : mainArt && !!st.art;

    const cap = getStyle(shownStyle || st.id);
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
    this.els.modeArt.classList.toggle('none', !hasArt);
    document.getElementById('artWarn')?.classList.toggle('hidden', !anyArt);

    // Form controls stay ALWAYS visible so Flow, Blob, Ball & Stick, Sticks, Spacefill can be combined with ANY of the 33 styles!
    this.els.repBtns.classList.remove('hidden');
    this.els.repBtns.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rep === this.settings.representation));
    });
    this.els.hBtn.setAttribute('aria-pressed', String(this.settings.showHydrogens));

    (this.els.faces as HTMLInputElement).checked = this.settings.faces !== false;
    this.els.asciiBox.classList.toggle('hidden', !used.some((x) => x.ascii));
    const amt = this.settings.asciiAmount ?? 0.5;
    (this.els.ascii as HTMLInputElement).value = String(amt);
    this.els.asciiOut.textContent = amt <= 0 ? 'molecule only' : amt >= 1 ? 'text only' : `${Math.round(amt * 100)}% text`;

    const gs = this.paletteStyleInUse();
    const def = gs?.palette?.colors ?? gs?.glass?.colors;
    this.els.colorBox.classList.toggle('hidden', !def);
    if (def && gs) {
      const presetList = gs.palette?.presets ?? GLASS_PRESETS;
      const cur = this.colorsFor(gs.id) ?? [rgbToHex(def[0]), rgbToHex(def[1])];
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

  private refreshExemplarUI() {
    const isDefaultEx = this.isSample && (DEFAULT_EXEMPLAR_IDS as readonly string[]).includes(this.activeSampleId);
    const cp = this.els.customPill;
    if (cp) {
      if (this.molecule && !isDefaultEx) {
        const rawName = this.molecule.id;
        cp.textContent = rawName.length > 26 ? rawName.slice(0, 25) + '…' : rawName;
        cp.title = `${rawName} · ${formatSubscripts(this.molecule.formula)} · ${Math.round(this.molecule.molecularWeight)} Da`;
        cp.setAttribute('aria-pressed', 'true');
        cp.classList.remove('hidden');
      } else {
        cp.classList.add('hidden');
      }
    }
    this.els.exemplarBtns?.querySelectorAll<HTMLButtonElement>('button[data-sample]').forEach((b) => {
      b.setAttribute('aria-pressed', String(isDefaultEx && b.dataset.sample === this.activeSampleId));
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

  private refreshChainUI() {
    const m = this.molecule, box = this.els.chainBox;
    box.innerHTML = '';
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
    if (this.target && this.molecule) return this.setChainStyles({ [this.target]: id === this.settings.style ? null : id });
    if (this.molecule && Object.keys(this.chainAssign()).length) this.setChainStyles(null);
    this.setStyle(id);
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
    const colors = { ...(this.settings.colors ?? {}) };
    if (a && b && hexToRgb(a) && hexToRgb(b)) colors[st.id] = [a, b];
    else delete colors[st.id];
    this.settings.colors = colors;
    this.r.setParams({ colors: this.activeColors() });
    this.refreshStyleUI();
    this.saveSettings();
  }

  setRepresentation(rep: Representation) {
    this.settings.representation = rep;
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
    const formulaPretty = formatSubscripts(m.formula);
    this.els.name.textContent = `${m.id} · ${formulaPretty} · ${Math.round(m.molecularWeight)} Da`;
    if (this.els.canvasLabel) {
      const detail = m.npClass
        ? m.npClass
        : m.pubchemCid
          ? `PubChem CID ${m.pubchemCid}`
          : '';
      const metaLine = `${formulaPretty} · ${Math.round(m.molecularWeight)} Da${detail ? ` · ${detail}` : ''}`;
      this.els.canvasLabel.replaceChildren(
        h('div', { class: 'cl-title' }, m.id),
        h('div', { class: 'cl-meta' }, metaLine),
      );
      this.els.canvasLabel.classList.remove('hidden');
    }
    const line = (k: string, v: string | Node) => this.els.info.append(h('div', {}, h('b', {}, k + ': '), v));
    line('Name', `${m.id}${this.fileName ? ` (${this.fileName})` : ''}`);
    if (m.title && m.title !== m.id) line('IUPAC / Title', m.title);
    line('Formula', `${formulaPretty} · ${m.molecularWeight.toFixed(2)} Da`);
    const aromCount = m.rings.filter((r) => r.isAromatic).length;
    line('Graph', `${m.heavyAtomCount} heavy atoms (${m.atoms.length} total) · ${m.bonds.length} bonds · ${m.rings.length} rings${aromCount ? ` (${aromCount} aromatic)` : ''}`);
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

  async loadText(text: string, name: string, meta: LoadMetadata = {}) {
    try {
      const m = loadMolecule(text, name.replace(/ \(.*\)$/, ''), meta);
      this.molecule = m;
      this.fileName = name;
      this.isSample = false;
      this.activeSampleId = '';
      this.refreshExemplarUI();
      this.els.hint.classList.add('hidden');
      this.guard();
      this.showError('');
      this.r.setMolecule(m);
      const cam = store.get<CameraState>(camKey(m.id));
      if (cam && MolartRenderer.validCamera(cam)) this.r.setCameraState(cam);
      else if (cam) store.set(camKey(m.id), null);
      this.r.setStyle(getStyle(this.settings.style), {
        seed: this.settings.seed,
        deform: this.settings.deform,
        representation: this.settings.representation,
        showHydrogens: this.settings.showHydrogens,
        colors: this.colorParam(this.settings.style),
        faces: this.settings.faces !== false,
        ascii: this.settings.asciiAmount ?? 0.5,
        art: !!this.settings.artMode,
      });
      this.applyChainStyles();
      this.refreshChainUI();
      this.refreshStyleUI();
      this.refreshInfo();
      this.closeDrawer();
      document.title = `MolArt · ${m.id}`;
    } catch (e) {
      this.showError((e as Error).message);
      throw e;
    }
  }

  private async addCurrentToZoo(btn: HTMLButtonElement) {
    const m = this.molecule;
    if (!m) return;
    const prev = btn.textContent || '+ Zoo';
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      const blob = await this.r.exportPNG(512, 512, true);
      const thumb = await new Promise<string>((resolve) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.readAsDataURL(blob);
      });
      const st = getStyle(this.settings.style);
      const colors = this.colorsFor(st.id);
      const sampleId = this.isSample && this.activeSampleId ? this.activeSampleId : undefined;
      const item: ZooItem = {
        id: `${m.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${st.id}-${Date.now().toString(36)}`,
        name: m.id,
        formula: m.formula,
        mw: Math.round(m.molecularWeight),
        sampleId,
        pubchemCid: m.pubchemCid,
        sdf: !sampleId && !m.pubchemCid ? serializeSdf(m) : undefined,
        style: st.id,
        styleLabel: st.label,
        representation: this.settings.representation,
        artMode: !!this.settings.artMode,
        showHydrogens: !!this.settings.showHydrogens,
        seed: this.settings.seed,
        colors,
        thumb,
      };
      this.zoo.addItem(item);
      btn.textContent = 'Saved!';
      this.els.zooBadge?.classList.remove('pop');
      void this.els.zooBadge?.offsetWidth;
      this.els.zooBadge?.classList.add('pop');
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
    this.settings.artMode = item.artMode;
    this.settings.showHydrogens = item.showHydrogens;
    this.settings.seed = item.seed;
    if (item.colors) {
      this.settings.colors = { ...(this.settings.colors ?? {}), [item.style]: item.colors };
    }
    this.saveSettings();
    if (item.sdf) {
      await this.loadText(item.sdf, `${item.name}.sdf`, { id: item.name, pubchemCid: item.pubchemCid });
    } else if (item.sampleId) {
      await this.loadSample(item.sampleId);
    } else if (item.pubchemCid) {
      await this.fetchPubChem(String(item.pubchemCid));
    } else {
      await this.fetchPubChem(item.name);
    }
    this.r.resetCamera();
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
    this.r.setStyle(st, { colors: this.colorParam(st.id), deform: this.settings.deform });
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
    const text = await f.text();
    const lower = f.name.toLowerCase();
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
    await this.loadText(text, f.name).catch(() => undefined);
  }

  downloadSDF() {
    if (!this.molecule) return;
    const sdf = serializeSdf(this.molecule);
    const blob = new Blob([sdf], { type: 'chemical/x-mdl-sdfile;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
    const a = h('a', { href: url, download: `${slug}.sdf` }) as HTMLAnchorElement;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async downloadPNG() {
    if (!this.molecule) return;
    const n = this.settings.exportSize;
    const clear = !!this.settings.exportTransparent;
    const blob = await this.r.exportPNG(n, n, clear);
    const slug = this.molecule.id.replace(/[^A-Za-z0-9._-]+/g, '-');
    const name = `${slug}-${this.settings.style}-seed${this.settings.seed}-${n}${clear ? '-transparent' : ''}.png`;
    this.showImageDialog(blob, name, `${name} · ${n} × ${n} px · ${clear ? 'transparent background' : 'opaque white background'}`, `Exported ${this.settings.style} rendering of ${this.molecule.id}`);
  }

  private showImageDialog(blob: Blob, name: string, title: string, alt: string) {
    const url = URL.createObjectURL(blob);
    const close = h('button', {}, 'Close');
    const dl = h('a', { href: url, download: name }, 'Download');
    dl.className = 'primary';
    dl.setAttribute('style', 'font-size:13px;padding:6px 12px;border-radius:8px;background:var(--ink);color:var(--on-ink);text-decoration:none');
    const box = h(
      'div',
      { class: 'exportbox', role: 'dialog', 'aria-label': title },
      h('header', {}, h('h2', {}, title), h('div', { class: 'row' }, dl, close)),
      h('p', {}, 'If the download button does nothing here, right-click the image and save it. The saved file is the full-resolution PNG.'),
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
  private saveSettings() { store.set(SETTINGS_KEY, this.settings); }

  private scheduleCameraSave() {
    clearTimeout(this.camSaveTimer);
    this.camSaveTimer = window.setTimeout(() => {
      const c = this.r.getCameraState();
      if (this.molecule && MolartRenderer.validCamera(c)) store.set(camKey(this.molecule.id), c);
    }, 300);
  }

  private bindDrop(main: HTMLElement) {
    const drop = document.getElementById('drop')!;
    main.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.remove('hidden'); });
    main.addEventListener('dragleave', () => drop.classList.add('hidden'));
    main.addEventListener('drop', async (e) => {
      e.preventDefault();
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
