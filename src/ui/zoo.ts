/**
 * MolZoo: Interactive 3D Spherical Constellation & Single-Layer Circular Grid of Molecular Artworks.
 *
 * Features:
 *   - 6 dedicated curated Zoos: All, Small Molecules, Proteins, DNA, RNA, and Biomolecular Complexes
 *   - Organic Fibonacci-sphere 3D Orbit layout + non-overlapping single-layer Circle grid layout
 *   - Apple Messages-style staggered elastic spring "Emoji Jump" entrance & hover/click bounce
 *   - Smooth automatic ball orbit + per-molecule gentle motion with one-click Rotate / Pause toggle
 *   - Drag anywhere to orbit the 3D ball (with inertia); switch to Arrange mode to drag any molecule on the sphere
 *   - Click any molecule to inspect & freely rotate it in a LIVE 3D WebGL2 mini-studio, update its angle in the Zoo,
 *     resize it, open it in the main studio, or remove it
 *   - Pre-built modality Zoos loaded instantaneously from `public/zoo/*.json` (zero client compute!)
 *   - Publication-grade PNG export (2400px / 3840px 4K, White / Transparent / Obsidian, optional labels & header)
 *     plus shareable `.molzoo.json` save & import
 */
import type { Representation } from '../geometry/moleculeMesh';
import type { Modality } from '../model/biomolecule';
import { getStyle } from '../art/registry';
import { CURATED_SAMPLES } from '../io/naturalProducts';
import { CURATED_BIO_SAMPLES } from '../io/biomoleculeCatalog';
import { fetchFromPubChem } from '../io/databases';
import { fetchFromRCSB, fetchFromAlphaFold } from '../io/macroDatabases';
import { loadMolecule, loadMoleculeFromBytes } from '../io/load';
import {
  buildIllustratorSVG,
  buildLayeredPSD,
  PsdLayerInput,
  stampPngBlobDpi,
  SvgImageLayer,
  triggerFileDownload,
} from '../io/designExport';
import {
  cacheStructureText,
  clearAllZooCache,
  getZooCacheStats,
  loadCachedStructure,
  loadPersistedZooState,
  normalizeThumbBlob,
  SavedZooCollection,
  savePersistedZooState,
} from '../io/zooStorage';
import { CameraState, MacroColorScheme, EntityRenderConfig, MolZooRenderer } from '../renderer/renderer';

export type ZooKey = 'custom' | 'all' | 'small-molecule' | 'protein' | 'dna' | 'rna' | 'complex';

export interface ZooDeckMeta {
  key: ZooKey;
  label: string;
  manifestPath: string;
  defaultTitle: string;
}

export const ZOO_DECKS: readonly ZooDeckMeta[] = [
  { key: 'custom', label: 'My Zoo', manifestPath: '', defaultTitle: 'My Custom Molecular Zoo' },
  { key: 'small-molecule', label: 'Small Mol', manifestPath: 'zoo/zoo-small-molecule.json', defaultTitle: 'Small Molecules & Natural Products Zoo' },
  { key: 'protein', label: 'Proteins', manifestPath: 'zoo/zoo-protein.json', defaultTitle: 'Proteins & Enzymes Zoo' },
  { key: 'dna', label: 'DNA', manifestPath: 'zoo/zoo-dna.json', defaultTitle: 'DNA Structures Zoo' },
  { key: 'rna', label: 'RNA', manifestPath: 'zoo/zoo-rna.json', defaultTitle: 'RNA Folds Zoo' },
  { key: 'complex', label: 'Complexes', manifestPath: 'zoo/zoo-complex.json', defaultTitle: 'Biomolecular Complexes Zoo' },
  { key: 'all', label: 'All', manifestPath: 'zoo/default-zoo.json', defaultTitle: 'MolZoo Multi-Modality Zoo' },
];

export interface ZooEntityStyleSpec {
  style?: string;
  visible?: boolean;
  colorScheme?: MacroColorScheme;
  representation?: Representation;
  art?: boolean;
  colors?: [string, string];
}

export interface ZooItem {
  id: string;
  name: string;
  formula: string;
  mw: number;
  modality?: Modality;
  zooGroup?: Exclude<ZooKey, 'all' | 'custom'>;
  /** True when created/imported by the user (always shown in "My Zoo"). */
  isCustom?: boolean;
  sampleId?: string;
  bioSampleId?: string;
  pdbId?: string;
  bioAssembly?: boolean;
  uniprotId?: string;
  pubchemCid?: number;
  sdf?: string;
  /** Content-addressed IndexedDB key for uploaded/custom macromolecules or small molecules. */
  structureKey?: string;
  /** Inline structure text used when exporting/importing portable Zoo JSON files. */
  structureText?: string;
  /** Original filename for parsing cached/inline structure text (e.g. `my_protein.pdb`, `fold.cif`). */
  structureFileName?: string;
  style: string;
  styleLabel: string;
  representation: Representation;
  colorScheme?: MacroColorScheme;
  entityStyles?: Record<string, ZooEntityStyleSpec>;
  artMode: boolean;
  showHydrogens: boolean;
  seed: number;
  deform?: number;
  colors?: [string, string] | null;
  camera?: CameraState;
  /** Relative asset path (`zoo/thumbs/...png`) or data URL (`data:image/png;base64,...`). */
  thumb: string;
  /** Optional custom unit-sphere position `[x, y, z]` set by user dragging in Arrange mode (Orbit). */
  pos?: [number, number, number];
  /** Optional custom 2D flat disc position `[x, y]` set by user dragging in Arrange mode (Circle). */
  circlePos?: [number, number];
  /** Optional size multiplier (default 1.0). */
  scale?: number;
}

export interface ZooManifest {
  version: number;
  title: string;
  generatedAt?: string;
  items: ZooItem[];
}

export interface ZooCallbacks {
  onOpenInStudio: (item: ZooItem) => Promise<void>;
  onCountChange: (count: number) => void;
  onRequestUpload?: () => void;
}

const CUSTOM_STORAGE_KEY = 'molzoo.custom.v3';

export function inferZooGroup(item: ZooItem): Exclude<ZooKey, 'all' | 'custom'> {
  if (item.zooGroup && item.zooGroup !== ('custom' as string) && item.zooGroup !== ('all' as string)) {
    return item.zooGroup;
  }
  if (item.modality === 'protein') return 'protein';
  if (item.modality === 'complex') return 'complex';
  if (item.modality === 'nucleic') {
    const bio = item.bioSampleId ? CURATED_BIO_SAMPLES.find((s) => s.id === item.bioSampleId) : undefined;
    if (bio?.nucleicType === 'rna') return 'rna';
    if (bio?.nucleicType === 'dna') return 'dna';
    const text = `${item.name} ${item.formula}`.toUpperCase();
    if (/\bRNA\b|TRNA|RIBOSWITCH|RIBOZYME/.test(text)) return 'rna';
    return 'dna';
  }
  return 'small-molecule';
}

function itemVisualSignature(item: ZooItem): string {
  return JSON.stringify([
    item.name,
    item.style,
    item.representation,
    item.colorScheme ?? '',
    item.artMode,
    item.deform ?? 0,
    item.colors ?? null,
    item.entityStyles ?? null,
    item.structureKey ?? item.bioSampleId ?? item.pdbId ?? item.uniprotId ?? item.sampleId ?? item.pubchemCid ?? '',
  ]);
}

function formatMwLabel(mw: number): string {
  if (!mw || mw <= 0) return '';
  if (mw >= 10000) return `${(mw / 1000).toFixed(1)} kDa`;
  return `${Math.round(mw)} Da`;
}

type V3 = [number, number, number];
const norm3 = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function formatSubscripts(formula: string): string {
  // Only subscript digits inside chemical formulas (e.g. C47H51NO14), not macromolecular counts ("2464 aa · 238 nt")
  if (/\baa\b|\bnt\b|\bProtein\b|\bDNA\b|\bRNA\b|\bLigand\b|\bPocket\b/.test(formula)) return formula;
  const subs = '₀₁₂₃₄₅₆₇₈₉';
  return formula.replace(/\d/g, (d) => subs[Number(d)] ?? d);
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const k of kids) el.append(typeof k === 'string' ? document.createTextNode(k) : k);
  return el;
}

/** Fibonacci golden-angle distribution on a unit sphere for balanced organic ball packing. */
function fibonacciSpherePoint(i: number, n: number): V3 {
  if (n <= 1) return [0, 0, 1];
  const golden = Math.PI * (3 - Math.sqrt(5));
  // Keep small counts slightly front-weighted so sparse zoos form a lush bouquet instead of hiding behind the sphere
  const y = 1 - ((i + 0.5) / n) * (n <= 6 ? 1.35 : 1.92);
  const yc = Math.max(-0.96, Math.min(0.96, y));
  const r = Math.sqrt(Math.max(0, 1 - yc * yc));
  const theta = golden * i;
  return norm3([Math.sin(theta) * r, yc, Math.cos(theta) * r]);
}

function rotatePoint(p: V3, yaw: number, pitch: number): V3 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = p[0] * cy + p[2] * sy;
  const z1 = -p[0] * sy + p[2] * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const y2 = p[1] * cp - z1 * sp;
  const z2 = p[1] * sp + z1 * cp;
  return [x1, y2, z2];
}

function invRotatePoint(p: V3, yaw: number, pitch: number): V3 {
  const cp = Math.cos(-pitch), sp = Math.sin(-pitch);
  const y1 = p[1] * cp - p[2] * sp;
  const z1 = p[1] * sp + p[2] * cp;
  const cy = Math.cos(-yaw), sy = Math.sin(-yaw);
  const x2 = p[0] * cy + z1 * sy;
  const z2 = -p[0] * sy + z1 * cy;
  return [x2, y1, z2];
}

/** Underdamped Apple-Messages elastic bounce curve (0 -> ~1.25 -> ~0.94 -> 1.0). */
function emojiSpring(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-5.5 * t) * Math.cos(12.0 * t);
}

interface CircleLayout {
  /** Normalized 2D positions inside the unit disc (y-up). */
  points: [number, number][];
  /** Single-cell diameter in normalized disc-radius units (guaranteed non-overlapping). */
  cellDiam: number;
}

/**
 * Single-layer concentric circular grid packing.
 * Places every molecule side-by-side on one flat layer inside a balanced circular silhouette
 * with zero front/back overlap for any count n >= 1.
 */
function concentricCircleLayout(n: number): CircleLayout {
  if (n <= 0) return { points: [], cellDiam: 1 };
  if (n === 1) return { points: [[0, 0]], cellDiam: 1.0 };

  let rings: number[];
  if (n <= 5) {
    rings = [n];
  } else if (n <= 9) {
    rings = [1, n - 1];
  } else {
    let R = 2;
    while (1 + 3 * R * (R + 1) < n) R++;
    const rem = n - 1;
    const sumWeights = (R * (R + 1)) / 2;
    const counts: number[] = [];
    let assigned = 0;
    for (let k = 1; k <= R; k++) {
      const ideal = (rem * k) / sumWeights;
      const c = Math.max(k === 1 ? 3 : 6, Math.floor(ideal));
      counts.push(c);
      assigned += c;
    }
    let diff = rem - assigned;
    while (diff > 0) {
      let best = R - 1;
      let bestDeficit = -Infinity;
      for (let k = 1; k <= R; k++) {
        const deficit = (rem * k) / sumWeights - counts[k - 1] + k * 0.01;
        if (deficit > bestDeficit) {
          bestDeficit = deficit;
          best = k - 1;
        }
      }
      counts[best]++;
      diff--;
    }
    while (diff < 0) {
      let best = 0;
      let bestExcess = -Infinity;
      for (let k = 1; k <= R; k++) {
        const minC = k === 1 ? 3 : 6;
        if (counts[k - 1] <= minC) continue;
        const excess = counts[k - 1] - (rem * k) / sumWeights;
        if (excess > bestExcess) {
          bestExcess = excess;
          best = k - 1;
        }
      }
      counts[best]--;
      diff++;
    }
    rings = [1, ...counts];
  }

  const radii: number[] = [];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const m = rings[rIdx];
    if (rIdx === 0 && m === 1) {
      radii.push(0);
    } else {
      const rTan = m <= 1 ? 0 : 0.5 / Math.sin(Math.PI / m);
      const rRad = rIdx === 0 ? 0 : radii[rIdx - 1] + 1.04;
      radii.push(Math.max(rRad, rTan));
    }
  }

  const maxCenterR = radii[radii.length - 1] || 0;
  const outerBound = maxCenterR + 0.52;
  const scale = 1 / outerBound;

  const points: [number, number][] = [];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const m = rings[rIdx];
    const r = radii[rIdx] * scale;
    if (m === 1 && r === 0) {
      points.push([0, 0]);
      continue;
    }
    const phase = Math.PI * 0.5 + (rIdx % 2 === 0 ? Math.PI / m : 0);
    for (let j = 0; j < m; j++) {
      const a = phase - (j / m) * Math.PI * 2;
      points.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }

  return { points, cellDiam: scale };
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

interface ProjectedItem {
  item: ZooItem;
  index: number;
  sx: number;
  sy: number;
  z: number;
  drawSize: number;
  alpha: number;
  wobbleRot: number;
  squashX: number;
  hopY: number;
}

export class ZooView {
  readonly el: HTMLElement;
  private items: ZooItem[] = [];
  private imgCache = new Map<string, HTMLImageElement>();
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private tooltip: HTMLElement;
  private countEl: HTMLElement;
  private rotateBtn: HTMLButtonElement;
  private layoutOrbitBtn: HTMLButtonElement;
  private layoutCircleBtn: HTMLButtonElement;
  private arrangeBtn: HTMLButtonElement;
  private labelsBtn: HTMLButtonElement;
  private hintEl: HTMLElement;
  private topBarEl!: HTMLElement;
  private inspector: HTMLElement;
  private exportPopover: HTMLElement;
  private titleInput: HTMLInputElement;
  private bgSelect: HTMLSelectElement;
  private resSelect: HTMLSelectElement;
  private exportLabelsChk: HTMLInputElement;
  private exportTitleChk: HTMLInputElement;

  private inspectorRenderer: MolZooRenderer | null = null;
  private inspectorCanvas: HTMLCanvasElement | null = null;
  private selectedId: string | null = null;

  private openState = false;
  private activeZoo: ZooKey = 'small-molecule';
  private pendingOpenDeck: ZooKey | null = null;
  private manifestCache = new Map<ZooKey, ZooManifest>();
  private customItems: ZooItem[] = [];
  private deckItems = new Map<ZooKey, ZooItem[]>();
  private deckOverrides = new Map<ZooKey, { items: ZooItem[]; title?: string }>();
  private savedZoos: SavedZooCollection[] = [];
  private filterBarEl!: HTMLElement;
  private savedZoosListEl!: HTMLElement;
  private cacheStatusEl!: HTMLElement;
  private emptyCardEl!: HTMLElement;
  private emptyRestoreBtn!: HTMLButtonElement;
  private importInputEl!: HTMLInputElement;
  private layout: 'orbit' | 'circle' = 'orbit';
  private layoutBlend = 0; // 0 = 3D Orbit sphere, 1 = single-layer Circle grid
  private rotating = true;
  private arrangeMode = false;
  private showLabels = false;
  private yaw = 0.28;
  private pitch = -0.10;
  private velYaw = 0;
  private velPitch = 0;
  private panX = 0;
  private panY = 0;
  private zoom = 1.0;

  private indivSpinTime = 0;
  private itemAngles = new Map<string, number>();
  private jumpStart = 0;
  private hoverId: string | null = null;
  private hoverBoost = new Map<string, number>();
  private lastProjected: ProjectedItem[] = [];

  private draggingBall = false;
  private draggingItemId: string | null = null;
  private pointerDownPos: [number, number] = [0, 0];
  private pointerMoved = false;
  private lastPointer: [number, number] = [0, 0];
  private rafId = 0;
  private lastFrame = 0;
  private lastDt = 1 / 60;
  private initPromise: Promise<void> | null = null;
  private persistChain: Promise<void> = Promise.resolve();

  constructor(private cb: ZooCallbacks) {
    this.canvas = h('canvas', { class: 'zoo-canvas', 'aria-label': 'Interactive 3D Molecular Zoo sphere' }) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.tooltip = h('div', { class: 'zoo-tooltip hidden' });
    this.countEl = h('span', { class: 'zoo-count' }, '0 molecules');

    const closeBtn = h('button', { type: 'button', class: 'zoo-close', 'aria-label': 'Open MolZoo Studio' }, 'Open Studio →');
    closeBtn.addEventListener('click', () => this.close());

    this.rotateBtn = h('button', { type: 'button', 'aria-pressed': 'true', title: 'Toggle automatic rotation' }, 'Pause') as HTMLButtonElement;
    this.rotateBtn.addEventListener('click', () => this.setRotating(!this.rotating));

    const jumpBtn = h('button', { type: 'button', title: 'Replay spring jump animation' }, 'Jump');
    jumpBtn.addEventListener('click', () => this.triggerJump());

    const resetViewBtn = h('button', { type: 'button', title: 'Reset view, zoom, and all rearranged molecule positions & sizes' }, 'Reset');
    resetViewBtn.addEventListener('click', () => this.resetLayout());

    this.layoutOrbitBtn = h('button', { type: 'button', 'aria-pressed': 'true', title: '3D spherical Orbit ball; drag to orbit in 3D' }, 'Orbit') as HTMLButtonElement;
    this.layoutCircleBtn = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Single-layer circular grid: all molecules side-by-side, rotating individually' }, 'Circle') as HTMLButtonElement;
    this.layoutOrbitBtn.addEventListener('click', () => this.setLayout('orbit'));
    this.layoutCircleBtn.addEventListener('click', () => this.setLayout('circle'));
    const layoutSwitch = h('div', { class: 'mode', role: 'group', 'aria-label': 'Zoo layout' }, this.layoutOrbitBtn, this.layoutCircleBtn);

    this.arrangeBtn = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Drag individual molecules directly to reposition them' }, 'Arrange') as HTMLButtonElement;
    this.arrangeBtn.addEventListener('click', () => this.setArrangeMode(!this.arrangeMode));

    this.labelsBtn = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Show molecule names in the Zoo' }, 'Labels') as HTMLButtonElement;
    this.labelsBtn.addEventListener('click', () => {
      this.showLabels = !this.showLabels;
      this.labelsBtn.setAttribute('aria-pressed', String(this.showLabels));
    });

    const exportToggle = h('button', { type: 'button', class: 'primary' }, 'Export & Zoos');
    exportToggle.addEventListener('click', () => {
      this.exportPopover.classList.toggle('hidden');
      if (!this.exportPopover.classList.contains('hidden')) {
        this.renderSavedZoosList();
        void this.refreshCacheStatus();
      }
    });

    // Publication Export & Custom Zoo Collections Popover
    this.titleInput = h('input', { type: 'text', value: 'MolZoo', 'aria-label': 'Zoo title' }) as HTMLInputElement;
    this.titleInput.addEventListener('change', () => {
      if (this.activeZoo === 'custom' || this.deckOverrides.has(this.activeZoo)) {
        this.markDeckEdited(this.activeZoo);
        this.persist();
      }
    });
    this.bgSelect = h(
      'select',
      { 'aria-label': 'Export background' },
      h('option', { value: 'white' }, 'White (Publication)'),
      h('option', { value: 'transparent' }, 'Transparent PNG'),
      h('option', { value: 'obsidian' }, 'Dark Obsidian Poster'),
    ) as HTMLSelectElement;
    this.resSelect = h(
      'select',
      { 'aria-label': 'Export resolution' },
      h('option', { value: '2400' }, '2400 × 2400 px (Slide / Web)'),
      h('option', { value: '3840' }, '3840 × 3840 px (4K Print / Cover)'),
    ) as HTMLSelectElement;
    this.exportLabelsChk = h('input', { type: 'checkbox', checked: 'true' }) as HTMLInputElement;
    this.exportTitleChk = h('input', { type: 'checkbox', checked: 'true' }) as HTMLInputElement;

    const dlPngBtn = h('button', { type: 'button', class: 'primary', title: '300-DPI print-ready PNG for slides, web, and print' }, 'PNG (300 DPI)');
    dlPngBtn.addEventListener('click', () => void this.downloadPublicationPNG());

    const dlPsdBtn = h('button', { type: 'button', title: 'Layered 300-DPI Adobe Photoshop .psd (each specimen on its own layer)' }, 'Photoshop (.psd)');
    dlPsdBtn.addEventListener('click', () => void this.downloadPublicationPSD(dlPsdBtn as HTMLButtonElement));

    const dlSvgBtn = h('button', { type: 'button', title: 'Editable 300-DPI Adobe Illustrator .svg (independent movable groups & live text labels)' }, 'Illustrator (.svg)');
    dlSvgBtn.addEventListener('click', () => void this.downloadPublicationSVG(dlSvgBtn as HTMLButtonElement));

    const saveJsonBtn = h('button', { type: 'button', title: 'Download a portable .json Zoo file including uploaded structures' }, 'Save .json');
    saveJsonBtn.addEventListener('click', () => void this.downloadJson());

    const importFile = h('input', { type: 'file', accept: '.json', class: 'hidden' }) as HTMLInputElement;
    importFile.addEventListener('change', () => {
      const f = importFile.files?.[0];
      if (f) void this.importJsonFile(f);
      importFile.value = '';
    });
    this.importInputEl = importFile;
    const importBtn = h('button', { type: 'button', title: 'Import a saved MolZoo .json collection into My Zoo' }, 'Import .json');
    importBtn.addEventListener('click', () => importFile.click());

    const saveNamedBtn = h('button', { type: 'button', title: 'Save the current Zoo into local browser storage so you can switch between multiple personal Zoos' }, 'Save to Library');
    saveNamedBtn.addEventListener('click', () => {
      const name = this.titleInput.value.trim() || `My Zoo ${this.savedZoos.length + 1}`;
      this.saveNamedZoo(name);
      saveNamedBtn.textContent = 'Saved!';
      setTimeout(() => { saveNamedBtn.textContent = 'Save to Library'; }, 900);
    });

    this.savedZoosListEl = h('div', { class: 'zoo-saved-list' });
    this.cacheStatusEl = h('div', { class: 'zoo-cache-note' }, 'Local cache ready');

    const resetBtn = h('button', { type: 'button', title: 'Restore the curated Zoo for the current tab' }, 'Default Zoo');
    resetBtn.addEventListener('click', () => void this.resetToDefault());

    const clearBtn = h('button', { type: 'button', title: 'Remove all specimens from the current Zoo tab' }, 'Clear Tab');
    clearBtn.addEventListener('click', () => {
      this.items = [];
      if (this.activeZoo === 'custom') {
        this.customItems = [];
      }
      this.deckItems.set(this.activeZoo, []);
      this.markDeckEdited(this.activeZoo);
      this.closeInspector();
      this.persist();
      this.syncHeader();
    });

    const clearCacheBtn = h('button', { type: 'button', class: 'zoo-remove-btn', title: 'Clear all locally cached structures, custom Zoos, and saved edits' }, 'Clear Cache');
    clearCacheBtn.addEventListener('click', () => void this.clearLocalCache());

    this.exportPopover = h(
      'div',
      { class: 'zoo-export hidden', role: 'dialog', 'aria-label': 'Export & Manage Molecular Zoo' },
      h('h3', {}, 'Export & Manage Zoo'),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Zoo Title'), this.titleInput),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Resolution'), this.resSelect),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Background'), this.bgSelect),
      h('div', { class: 'row' },
        h('label', { class: 'check' }, this.exportLabelsChk, ' Specimen labels'),
        h('label', { class: 'check' }, this.exportTitleChk, ' Header title'),
      ),
      h('div', { class: 'row' }, dlPngBtn, dlPsdBtn, dlSvgBtn),
      h('div', { class: 'row' }, saveNamedBtn, saveJsonBtn, importBtn, importFile),
      this.savedZoosListEl,
      this.cacheStatusEl,
      h('div', { class: 'row zoo-danger-row' }, resetBtn, clearBtn, clearCacheBtn),
    );

    // Interactive empty-state overlay card (shown when My Zoo or a cleared tab has 0 specimens)
    const emptyUploadBtn = h('button', { type: 'button', class: 'primary' }, 'Upload File (.pdb / .cif / .sdf)');
    emptyUploadBtn.addEventListener('click', () => {
      this.close();
      this.cb.onRequestUpload?.();
    });
    const emptyStudioBtn = h('button', { type: 'button' }, 'Open Studio');
    emptyStudioBtn.addEventListener('click', () => this.close());
    const emptyImportBtn = h('button', { type: 'button' }, 'Import .json');
    emptyImportBtn.addEventListener('click', () => this.importInputEl.click());
    this.emptyRestoreBtn = h('button', { type: 'button' }, 'Restore Default Zoo') as HTMLButtonElement;
    this.emptyRestoreBtn.addEventListener('click', () => void this.resetToDefault());
    this.emptyCardEl = h(
      'div',
      { class: 'zoo-empty-card hidden' },
      h('h3', {}, 'Build Your Personal Molecular Zoo'),
      h('p', {}, 'Upload your own proteins, DNA, RNA, complexes, or small molecules (or style any template in Studio) and click "+ Zoo" to collect and mix them here.'),
      h('div', { class: 'row' }, emptyUploadBtn, emptyStudioBtn, emptyImportBtn, this.emptyRestoreBtn),
    );

    // Individual 3D Specimen Inspector Drawer (right side of Zoo)
    this.inspector = h('aside', { class: 'zoo-inspector hidden', 'aria-label': 'Inspect molecule' });

    const filterBar = h('div', { class: 'zoo-filter', role: 'tablist', 'aria-label': 'Select Molecular Zoo' });
    for (const deck of ZOO_DECKS) {
      const isInit = deck.key === this.activeZoo;
      const fb = h('button', { type: 'button', role: 'tab', 'data-zoo': deck.key, 'aria-pressed': String(isInit), 'aria-selected': String(isInit), title: deck.defaultTitle }, deck.label);
      fb.addEventListener('click', () => void this.switchZoo(deck.key));
      filterBar.append(fb);
    }
    this.filterBarEl = filterBar;

    const topBar = h(
      'header',
      { class: 'zoo-top' },
      h('div', { class: 'zoo-brand' }, h('h2', {}, 'MolZoo'), this.countEl, closeBtn),
      filterBar,
      h('div', { class: 'zoo-controls' }, layoutSwitch, this.arrangeBtn, this.rotateBtn, this.labelsBtn, jumpBtn, resetViewBtn, exportToggle),
    );
    this.topBarEl = topBar;

    this.hintEl = h(
      'div',
      { class: 'zoo-hint' },
      'Drag to orbit the 3D sphere · Scroll to zoom · Click any molecule to manipulate in live 3D · Toggle Arrange to reposition',
    );

    this.el = h(
      'section',
      { class: 'zoo-overlay hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'MolZoo' },
      this.canvas,
      this.emptyCardEl,
      this.tooltip,
      topBar,
      this.exportPopover,
      this.inspector,
      this.hintEl,
    );

    this.bindPointerEvents();
    void this.initLoad();
  }

  /** Load persisted custom additions, saved Zoos & deck edits from IndexedDB (migrating legacy localStorage). */
  initLoad(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        const inMemoryCustom = [...this.customItems];
        const persisted = await loadPersistedZooState();
        if (persisted && persisted.version >= 4) {
          if (Array.isArray(persisted.customItems)) {
            const loadedCustom = (persisted.customItems as ZooItem[]).map((it) => ({
              ...it,
              isCustom: true,
              zooGroup: inferZooGroup(it),
            }));
            const loadedIds = new Set(loadedCustom.map((x) => x.id));
            this.customItems = [
              ...inMemoryCustom.filter((x) => !loadedIds.has(x.id)),
              ...loadedCustom,
            ];
          }
          if (persisted.deckOverrides && typeof persisted.deckOverrides === 'object') {
            for (const [k, ov] of Object.entries(persisted.deckOverrides)) {
              if (ZOO_DECKS.some((d) => d.key === k) && Array.isArray(ov?.items)) {
                this.deckOverrides.set(k as ZooKey, { items: ov.items as ZooItem[], title: ov.title });
              }
            }
          }
          if (Array.isArray(persisted.savedZoos)) {
            this.savedZoos = persisted.savedZoos;
          }
        } else {
          // One-time migration from legacy localStorage storage
          const legacy = localStorage.getItem(CUSTOM_STORAGE_KEY);
          if (legacy) {
            const parsed = JSON.parse(legacy) as { customItems?: ZooItem[] };
            if (parsed && Array.isArray(parsed.customItems)) {
              const migrated = parsed.customItems.map((it) => ({
                ...it,
                isCustom: true,
                zooGroup: inferZooGroup(it),
              }));
              const migIds = new Set(migrated.map((x) => x.id));
              this.customItems = [
                ...inMemoryCustom.filter((x) => !migIds.has(x.id)),
                ...migrated,
              ];
              this.persist();
            }
          }
        }
      } catch {
        /* ignore corrupt storage */
      }
      this.renderSavedZoosList();
      await this.switchZoo(this.activeZoo, false);
    })();
    return this.initPromise;
  }

  /** Wait briefly for active Zoo thumbnails to decode so the Emoji Jump reveals crisp art instead of placeholder orbs. */
  private waitThumbsReady(items: ZooItem[], timeoutMs = 260): Promise<void> {
    const imgs = items.map((it) => this.preloadImage(it.thumb)).filter((im): im is HTMLImageElement => !!im);
    if (imgs.every((im) => im.complete && im.naturalWidth > 0)) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = window.setTimeout(done, timeoutMs);
      let remaining = imgs.filter((im) => !(im.complete && im.naturalWidth > 0)).length;
      if (remaining === 0) {
        clearTimeout(timer);
        done();
        return;
      }
      const onOne = () => {
        if (--remaining <= 0) {
          clearTimeout(timer);
          done();
        }
      };
      for (const im of imgs) {
        if (im.complete && im.naturalWidth > 0) continue;
        im.addEventListener('load', onOne, { once: true });
        im.addEventListener('error', onOne, { once: true });
      }
    });
  }

  private async fetchDeckManifest(key: ZooKey): Promise<ZooManifest | null> {
    const cached = this.manifestCache.get(key);
    if (cached) return cached;
    const meta = ZOO_DECKS.find((d) => d.key === key) ?? ZOO_DECKS[0];
    try {
      const res = await fetch(meta.manifestPath);
      if (!res.ok) return null;
      const manifest = (await res.json()) as ZooManifest;
      if (Array.isArray(manifest.items)) {
        this.manifestCache.set(key, manifest);
        return manifest;
      }
    } catch {
      /* offline or not yet generated */
    }
    return null;
  }

  private mergeCustomForDeck(key: ZooKey, baseItems: ZooItem[]): ZooItem[] {
    if (key === 'custom') return this.customItems.map((x) => ({ ...x }));
    const matchingCustom = this.customItems.filter((it) => key === 'all' || inferZooGroup(it) === key);
    const seen = new Set(matchingCustom.map((x) => x.id));
    return [...matchingCustom, ...baseItems.filter((x) => !seen.has(x.id)).map((x) => ({ ...x }))];
  }

  private markDeckEdited(key: ZooKey): void {
    const list = this.deckItems.get(key) ?? (key === this.activeZoo ? this.items : []);
    this.deckOverrides.set(key, {
      items: list.map((x) => ({ ...x })),
      title: key === this.activeZoo ? (this.titleInput.value.trim() || undefined) : this.deckOverrides.get(key)?.title,
    });
  }

  async switchZoo(key: ZooKey, triggerAnimation = true): Promise<void> {
    const validKey: ZooKey = ZOO_DECKS.some((d) => d.key === key) ? key : 'all';
    this.activeZoo = validKey;
    this.pendingOpenDeck = null;
    this.closeInspector();
    this.hoverId = null;

    if (this.filterBarEl) {
      this.filterBarEl.querySelectorAll<HTMLButtonElement>('button[data-zoo]').forEach((b) => {
        const on = b.dataset.zoo === validKey;
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-selected', String(on));
      });
    }

    const meta = ZOO_DECKS.find((d) => d.key === validKey) ?? ZOO_DECKS[0];
    let list = this.deckItems.get(validKey);
    if (!list) {
      const override = this.deckOverrides.get(validKey);
      if (validKey === 'custom') {
        list = override ? override.items.map((x) => ({ ...x })) : this.customItems.map((x) => ({ ...x }));
        this.deckItems.set(validKey, list);
        this.titleInput.value = override?.title || meta.defaultTitle;
      } else if (override) {
        list = override.items.map((x) => ({ ...x }));
        this.deckItems.set(validKey, list);
        this.titleInput.value = override.title || meta.defaultTitle;
      } else {
        const manifest = await this.fetchDeckManifest(validKey);
        if (manifest) {
          list = this.mergeCustomForDeck(validKey, manifest.items);
          this.deckItems.set(validKey, list);
          this.titleInput.value = manifest.title || meta.defaultTitle;
        } else {
          // Fallback: filter from the default 'all' manifest if a dedicated file is missing
          const fallback = await this.fetchDeckManifest('all');
          const base = (fallback?.items ?? []).filter((it) => validKey === 'all' || inferZooGroup(it) === validKey);
          list = this.mergeCustomForDeck(validKey, base);
          this.deckItems.set(validKey, list);
          this.titleInput.value = meta.defaultTitle;
        }
      }
    } else {
      const override = this.deckOverrides.get(validKey);
      const manifest = this.manifestCache.get(validKey);
      this.titleInput.value = override?.title || manifest?.title || meta.defaultTitle;
    }

    // Preload & briefly decode the new deck's thumbnails BEFORE swapping so the Emoji Jump starts cleanly from 0 with zero flicker!
    for (const item of list) this.preloadImage(item.thumb);
    if (triggerAnimation) {
      await this.waitThumbsReady(list, 260);
      if (this.activeZoo !== validKey) return;
    }

    this.items = list;
    this.panX = 0;
    this.panY = 0;
    this.syncHeader();
    if (triggerAnimation) this.triggerJump();
  }

  getActiveZoo(): ZooKey {
    return this.activeZoo;
  }

  getItems(): ZooItem[] {
    return this.items;
  }

  setLabels(on: boolean): void {
    this.showLabels = !!on;
    this.labelsBtn.setAttribute('aria-pressed', String(this.showLabels));
  }

  /** Reset orientation, pan, zoom, and all manually moved/resized molecules back to a clean layout. */
  resetLayout(): void {
    for (const item of this.items) {
      delete item.pos;
      delete item.circlePos;
      delete item.scale;
      this.syncItemEditAcrossDecks(item);
    }
    if (this.deckOverrides.has(this.activeZoo) || this.activeZoo === 'custom') {
      this.markDeckEdited(this.activeZoo);
    }
    this.yaw = 0.28;
    this.pitch = -0.10;
    this.velYaw = 0;
    this.velPitch = 0;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1.0;
    this.persist();
    this.triggerJump();
  }

  setLayout(mode: 'orbit' | 'circle'): void {
    if (this.layout === mode) return;
    this.layout = mode;
    this.layoutOrbitBtn.setAttribute('aria-pressed', String(mode === 'orbit'));
    this.layoutCircleBtn.setAttribute('aria-pressed', String(mode === 'circle'));
    this.hintEl.textContent = mode === 'circle'
      ? 'Single-layer circular grid · Each molecule rotates individually · Drag to pan · Scroll to zoom · Click any molecule for live 3D'
      : 'Drag to orbit the 3D sphere · Scroll to zoom · Click any molecule to manipulate in live 3D · Toggle Arrange to reposition';
    if (mode === 'orbit') {
      // Wrap accumulated individual angles so returning to Orbit settles smoothly without spinning back many turns
      for (const [id, a] of this.itemAngles) {
        this.itemAngles.set(id, wrapAngle(a));
      }
      this.panX = 0;
      this.panY = 0;
    } else {
      this.velYaw = 0;
      this.velPitch = 0;
    }
  }

  async resetToDefault(): Promise<void> {
    this.closeInspector();
    this.deckItems.delete(this.activeZoo);
    this.deckOverrides.delete(this.activeZoo);
    this.manifestCache.delete(this.activeZoo);
    if (this.activeZoo === 'custom') {
      this.customItems = [];
    }
    this.persist();
    await this.switchZoo(this.activeZoo, false);
    this.yaw = 0.28;
    this.pitch = -0.10;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1.0;
    this.triggerJump();
  }

  getCount(): number {
    return this.items.length;
  }

  getCustomCount(): number {
    return this.customItems.length;
  }

  /** Add (or update exact-duplicate) a user's current specimen + style snapshot into My Zoo and its modality deck. */
  addItem(item: ZooItem): ZooItem {
    const group = inferZooGroup(item);
    const enriched: ZooItem = { ...item, isCustom: true, zooGroup: group };
    const sig = itemVisualSignature(enriched);

    const existingCustom = this.customItems.findIndex((x) => x.id === enriched.id || itemVisualSignature(x) === sig);
    if (existingCustom >= 0) {
      this.customItems[existingCustom] = { ...this.customItems[existingCustom], ...enriched, id: this.customItems[existingCustom].id };
    } else {
      this.customItems.unshift(enriched);
    }
    const saved = existingCustom >= 0 ? this.customItems[existingCustom] : enriched;

    // Ensure 'custom' (My Zoo), 'all', and the matching modality deck stay immediately synchronized!
    const targetDecks: ZooKey[] = ['custom', 'all', group];
    for (const key of targetDecks) {
      const list = this.deckItems.get(key);
      if (list) {
        const idx = list.findIndex((x) => x.id === saved.id || itemVisualSignature(x) === sig);
        if (idx >= 0) list[idx] = { ...list[idx], ...saved };
        else list.unshift({ ...saved });
        if (this.deckOverrides.has(key)) this.markDeckEdited(key);
      } else if (this.deckOverrides.has(key)) {
        const ov = this.deckOverrides.get(key)!;
        const idx = ov.items.findIndex((x) => x.id === saved.id || itemVisualSignature(x) === sig);
        if (idx >= 0) ov.items[idx] = { ...ov.items[idx], ...saved };
        else ov.items.unshift({ ...saved });
      }
    }

    // If the user adds a specimen while in Studio, make opening Zoo land right on "My Zoo" so they immediately see it!
    if (!this.openState) {
      this.pendingOpenDeck = 'custom';
      this.activeZoo = 'custom';
      const customList = this.deckItems.get('custom') ?? this.customItems.map((x) => ({ ...x }));
      this.deckItems.set('custom', customList);
      this.items = customList;
    } else if (this.activeZoo === 'custom' || this.activeZoo === 'all' || this.activeZoo === group) {
      this.items = this.deckItems.get(this.activeZoo) ?? this.items;
    }

    this.preloadImage(saved.thumb);
    this.persist();
    this.syncHeader();
    return saved;
  }

  isOpen(): boolean {
    return this.openState;
  }

  async open(zooKey?: ZooKey): Promise<void> {
    await this.initLoad();
    const targetDeck = zooKey ?? this.pendingOpenDeck ?? undefined;
    this.pendingOpenDeck = null;
    if (targetDeck && (targetDeck !== this.activeZoo || this.items !== this.deckItems.get(targetDeck))) {
      await this.switchZoo(targetDeck, false);
    } else if (this.activeZoo === 'custom') {
      await this.switchZoo('custom', false);
    }
    this.openState = true;
    this.selectedId = null;
    this.hoverId = null;
    document.querySelector('.zoo-toast')?.classList.add('hidden');
    this.el.classList.remove('hidden');
    this.exportPopover.classList.add('hidden');
    this.resizeCanvas();
    await this.waitThumbsReady(this.items, 320);
    if (!this.openState) return;
    this.triggerJump();
    this.lastFrame = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((t) => this.tick(t));
  }

  close(): void {
    this.openState = false;
    this.selectedId = null;
    this.hoverId = null;
    this.el.classList.add('hidden');
    this.exportPopover.classList.add('hidden');
    this.closeInspector();
    cancelAnimationFrame(this.rafId);
  }

  setRotating(on: boolean): void {
    this.rotating = on;
    this.rotateBtn.setAttribute('aria-pressed', String(on));
    this.rotateBtn.textContent = on ? 'Pause' : 'Rotate';
  }

  setArrangeMode(on: boolean): void {
    this.arrangeMode = on;
    this.arrangeBtn.setAttribute('aria-pressed', String(on));
    this.canvas.style.cursor = 'grab';
  }

  triggerJump(): void {
    this.jumpStart = performance.now();
  }

  flushPersist(): Promise<void> {
    return this.persistChain;
  }

  private persist(): void {
    const overridesObj: Record<string, { items: ZooItem[]; title?: string }> = {};
    for (const [k, v] of this.deckOverrides.entries()) {
      overridesObj[k] = {
        items: v.items.map((x) => ({ ...x, structureText: undefined })),
        ...(v.title ? { title: v.title } : {}),
      };
    }
    const cleanCustom = this.customItems.map((x) => ({ ...x, structureText: undefined }));
    const snapSaved = this.savedZoos.map((z) => ({ ...z, items: [...z.items] }));
    this.persistChain = this.persistChain.then(() =>
      savePersistedZooState({
        version: 4,
        customItems: cleanCustom,
        deckOverrides: overridesObj,
        savedZoos: snapSaved,
      }),
    );
    // Remove legacy localStorage key once migrated cleanly into IndexedDB
    try { localStorage.removeItem(CUSTOM_STORAGE_KEY); } catch { /* ignore */ }
  }

  private syncHeader(): void {
    const total = this.items.length;
    this.countEl.textContent = `${total} ${total === 1 ? 'specimen' : 'specimens'}`;
    // Update the "My Zoo" tab label with live custom count so saved specimens are always discoverable!
    const customBtn = this.filterBarEl?.querySelector<HTMLButtonElement>('button[data-zoo="custom"]');
    if (customBtn) {
      const nCustom = this.customItems.length;
      customBtn.textContent = nCustom > 0 ? `My Zoo (${nCustom})` : 'My Zoo';
    }
    if (this.emptyCardEl) {
      this.emptyCardEl.classList.toggle('hidden', total > 0);
      if (this.emptyRestoreBtn) {
        this.emptyRestoreBtn.classList.toggle('hidden', this.activeZoo === 'custom');
      }
    }
    this.cb.onCountChange(total);
  }

  saveNamedZoo(name: string): SavedZooCollection {
    const cleanName = name.trim() || `Custom Zoo ${this.savedZoos.length + 1}`;
    const snapItems = this.items.map((x) => ({ ...x, structureText: undefined }));
    const existingIdx = this.savedZoos.findIndex((z) => z.name.toLowerCase() === cleanName.toLowerCase());
    const rec: SavedZooCollection = {
      id: existingIdx >= 0 ? this.savedZoos[existingIdx].id : `zoo-${Date.now().toString(36)}`,
      name: cleanName,
      savedAt: new Date().toISOString().slice(0, 10),
      items: snapItems,
    };
    if (existingIdx >= 0) this.savedZoos[existingIdx] = rec;
    else this.savedZoos.unshift(rec);
    this.persist();
    this.renderSavedZoosList();
    return rec;
  }

  listSavedZoos(): { id: string; name: string; count: number; savedAt: string }[] {
    return this.savedZoos.map((z) => ({ id: z.id, name: z.name, count: z.items.length, savedAt: z.savedAt }));
  }

  async loadSavedZoo(id: string): Promise<boolean> {
    const rec = this.savedZoos.find((z) => z.id === id);
    if (!rec) return false;
    const loaded = (rec.items as ZooItem[]).map((it) => ({ ...it, isCustom: true, zooGroup: inferZooGroup(it) }));
    this.customItems = loaded;
    this.deckItems.set('custom', loaded.map((x) => ({ ...x })));
    this.deckOverrides.set('custom', { items: loaded.map((x) => ({ ...x })), title: rec.name });
    this.titleInput.value = rec.name;
    this.persist();
    await this.switchZoo('custom', true);
    this.exportPopover.classList.add('hidden');
    return true;
  }

  private deleteSavedZoo(id: string): void {
    this.savedZoos = this.savedZoos.filter((z) => z.id !== id);
    this.persist();
    this.renderSavedZoosList();
  }

  private renderSavedZoosList(): void {
    if (!this.savedZoosListEl) return;
    if (this.savedZoos.length === 0) {
      this.savedZoosListEl.replaceChildren();
      this.savedZoosListEl.classList.add('hidden');
      return;
    }
    this.savedZoosListEl.classList.remove('hidden');
    const rows = this.savedZoos.map((z) => {
      const openBtn = h('button', { type: 'button', class: 'chip', title: `Load "${z.name}" into My Zoo` }, `${z.name} (${z.items.length})`);
      openBtn.addEventListener('click', () => void this.loadSavedZoo(z.id));
      const delBtn = h('button', { type: 'button', class: 'quiet zoo-saved-del', 'aria-label': `Delete ${z.name}` }, '×');
      delBtn.addEventListener('click', () => this.deleteSavedZoo(z.id));
      return h('div', { class: 'zoo-saved-row' }, openBtn, delBtn);
    });
    this.savedZoosListEl.replaceChildren(h('div', { class: 'zoo-saved-hdr' }, 'Saved Personal Zoos'), ...rows);
  }

  private async refreshCacheStatus(): Promise<void> {
    if (!this.cacheStatusEl) return;
    const stats = await getZooCacheStats();
    this.cacheStatusEl.textContent =
      stats.structures > 0
        ? `Local IndexedDB cache: ${stats.structures} uploaded ${stats.structures === 1 ? 'structure' : 'structures'} (${stats.approxMB.toFixed(2)} MB) · ${this.customItems.length} in My Zoo`
        : `Local IndexedDB cache: ${this.customItems.length} ${this.customItems.length === 1 ? 'specimen' : 'specimens'} in My Zoo`;
  }

  async clearLocalCache(): Promise<void> {
    await clearAllZooCache();
    this.customItems = [];
    this.savedZoos = [];
    this.deckOverrides.clear();
    this.deckItems.clear();
    this.renderSavedZoosList();
    await this.switchZoo(this.activeZoo, false);
    await this.refreshCacheStatus();
    this.exportPopover.classList.add('hidden');
  }

  private preloadImage(src: string): HTMLImageElement | null {
    if (!src) return null;
    const cached = this.imgCache.get(src);
    if (cached) return cached;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;
    this.imgCache.set(src, img);
    return img;
  }

  private resizeCanvas(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.el.clientWidth || window.innerWidth;
    const hPx = this.el.clientHeight || window.innerHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(hPx * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(hPx * dpr);
    }
  }

  private itemSpherePos(item: ZooItem, index: number, total: number): V3 {
    return item.pos ? norm3(item.pos) : fibonacciSpherePoint(index, total);
  }

  private itemCirclePos(item: ZooItem, index: number, layout: CircleLayout): [number, number] {
    return item.circlePos ?? layout.points[index] ?? [0, 0];
  }

  /** Compute safe vertical center and radius for the Circle grid so it clears the top bar and bottom hint on any viewport. */
  private circleMetrics(w: number, hPx: number, forExport: boolean): { cx: number; cy: number; discR: number } {
    const zoomFactor = forExport ? 1.0 : this.zoom;
    if (forExport) {
      const minDim = Math.min(w, hPx);
      return { cx: w * 0.5, cy: hPx * 0.525, discR: minDim * 0.415 };
    }
    const dpr = this.canvas.width / Math.max(1, this.el.clientWidth || window.innerWidth);
    const topSafe = (this.topBarEl ? this.topBarEl.getBoundingClientRect().height : 64) * dpr + 14 * dpr;
    const bottomSafe = 54 * dpr;
    const availH = Math.max(200, hPx - topSafe - bottomSafe);
    const availW = Math.max(200, w - 36 * dpr);
    const discR = Math.min(availW, availH) * 0.465 * zoomFactor;
    return {
      cx: w * 0.5 + this.panX,
      cy: topSafe + availH * 0.5 + this.panY,
      discR,
    };
  }

  private visibleItems(): ZooItem[] {
    return this.items;
  }

  private projectAll(w: number, hPx: number, now: number, forExport = false): ProjectedItem[] {
    const list = this.visibleItems();
    const n = list.length;
    if (n === 0) return [];
    const minDim = Math.min(w, hPx);
    const zoomFactor = forExport ? 1.0 : this.zoom;
    const blend = forExport ? (this.layout === 'circle' ? 1 : 0) : this.layoutBlend;
    // Smooth cubic Hermite ease for crisp morph between 3D Orbit sphere and single-layer Circle grid
    const ease = blend * blend * (3 - 2 * blend);

    const sphereR = minDim * 0.325 * zoomFactor;
    const cm = this.circleMetrics(w, hPx, forExport);
    const discR = cm.discR;
    const cx = cm.cx;
    const cy = cm.cy;
    const camDist = 3.15;
    const focal = 2.65;
    // Scale each specimen gracefully with count so the spherical orb feels lush & publication-ready
    const baseOrbitPx = minDim * Math.max(0.16, Math.min(0.32, 0.84 / Math.sqrt(Math.max(3, n)))) * zoomFactor;
    const circleLayout = concentricCircleLayout(n);
    const baseCirclePx = discR * circleLayout.cellDiam * 1.14;

    const tSec = this.indivSpinTime;
    const jumpElapsed = forExport ? 10 : (now - this.jumpStart) * 0.001;

    const out: ProjectedItem[] = [];
    for (let i = 0; i < n; i++) {
      const item = list[i];
      const baseP = this.itemSpherePos(item, i, n);
      const rp = rotatePoint(baseP, this.yaw, this.pitch);
      const cp = this.itemCirclePos(item, i, circleLayout);

      // Orbit 3D perspective projection
      const depth = camDist - rp[2];
      const persp = focal / Math.max(0.8, depth);
      const orbitSx = w * 0.5 + rp[0] * sphereR * persp;
      const orbitSy = hPx * (forExport ? 0.52 : 0.51) - rp[1] * sphereR * persp;

      // Single-layer Circle flat projection (all molecules on one crisp plane, zero occlusion!)
      const circleSx = cx + cp[0] * discR;
      const circleSy = cy - cp[1] * discR;

      const sx = orbitSx + (circleSx - orbitSx) * ease;
      const sy = orbitSy + (circleSy - orbitSy) * ease;

      // Apple Messages "Emoji Jump" staggered spring entrance (center pops first, rippling smoothly outward!)
      const orbitRad = Math.hypot(rp[0], rp[1]);
      const circleRad = Math.hypot(cp[0], cp[1]);
      const radialDist = orbitRad + (circleRad - orbitRad) * ease;
      const delay = forExport ? 0 : Math.min(0.62, radialDist * 0.38 + (i / Math.max(1, n)) * 0.22);
      const jt = Math.max(0, Math.min(1, (jumpElapsed - delay) / 0.72));
      const spring = forExport ? 1 : emojiSpring(jt);
      const hopY = forExport || jt >= 1 ? 0 : -Math.sin(jt * Math.PI) * minDim * 0.072 * (1 - jt * 0.38);
      const jumpTilt = forExport || jt >= 1 ? 0 : Math.sin(jt * Math.PI * 2.5) * (1 - jt) * 0.26 * (i % 2 === 0 ? 1 : -1);

      // Frame-rate independent smooth hover spring boost
      const targetHover = !forExport && (this.hoverId === item.id || this.selectedId === item.id) ? 1 : 0;
      const curHover = this.hoverBoost.get(item.id) ?? 0;
      const hoverStep = 1 - Math.exp(-14 * this.lastDt);
      const nextHover = forExport ? 0 : curHover + (targetHover - curHover) * hoverStep;
      if (!forExport) this.hoverBoost.set(item.id, nextHover);

      // Motion: gentle sway/breathing in Orbit, continuous individual 360-degree rotation per molecule in Circle.
      // Because tSec (indivSpinTime) pauses cleanly when rotating === false, pausing freezes molecules in place with zero snap!
      const phase = i * 1.618;
      const orbitWobble = !forExport ? Math.sin(tSec * 0.95 + phase) * 0.095 : 0;
      const orbitSquash = !forExport ? 0.94 + 0.06 * Math.cos(tSec * 0.85 + phase) : 1.0;
      const circleAngle = forExport ? 0 : (this.itemAngles.get(item.id) ?? 0);
      const circleSquash = !forExport ? 0.96 + 0.04 * Math.cos(tSec * 1.15 + phase) : 1.0;
      const circleFloatY = !forExport ? Math.sin(tSec * 1.1 + phase) * minDim * 0.004 * ease : 0;

      const itemScale = (item.scale ?? 1.0) * (1 + 0.14 * nextHover);
      const orbitSize = baseOrbitPx * persp * itemScale * Math.max(0, spring);
      const circleSize = baseCirclePx * itemScale * Math.max(0, spring);
      const drawSize = orbitSize + (circleSize - orbitSize) * ease;

      const depthNorm = (rp[2] + 1) * 0.5; // 0 = far back, 1 = front
      const fadeIn = forExport ? 1 : Math.min(1, jt * 3.5);
      const baseOrbitAlpha = Math.max(0.28, Math.min(1.0, forExport ? 0.45 + 0.55 * depthNorm : 0.36 + 0.64 * depthNorm));
      const orbitAlpha = baseOrbitAlpha * fadeIn;
      const circleAlpha = fadeIn;
      const alpha = orbitAlpha + (circleAlpha - orbitAlpha) * ease;

      // In Circle mode every molecule sits on the single front layer (hovered/selected pops cleanly to top)
      const circleZ = 0.5 + nextHover * 0.5;
      const z = rp[2] + (circleZ - rp[2]) * ease;

      out.push({
        item,
        index: i,
        sx,
        sy: sy + circleFloatY,
        z,
        drawSize,
        alpha,
        wobbleRot: orbitWobble * (1 - ease) + circleAngle * ease + jumpTilt,
        squashX: orbitSquash + (circleSquash - orbitSquash) * ease,
        hopY,
      });
    }

    // Painter's sort: back-to-front in Orbit, hovered/selected on top in Circle
    out.sort((a, b) => a.z - b.z);
    return out;
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    hPx: number,
    now: number,
    opts: { bg: 'white' | 'transparent' | 'obsidian'; labels: boolean; headerTitle?: string; forExport?: boolean },
  ): ProjectedItem[] {
    ctx.save();
    if (opts.bg === 'transparent') {
      ctx.clearRect(0, 0, w, hPx);
    } else if (opts.bg === 'obsidian') {
      const grad = ctx.createRadialGradient(w * 0.5, hPx * 0.48, w * 0.05, w * 0.5, hPx * 0.5, w * 0.68);
      grad.addColorStop(0, '#1e2028');
      grad.addColorStop(1, '#0c0d11');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, hPx);
    } else {
      const grad = ctx.createRadialGradient(w * 0.5, hPx * 0.48, w * 0.04, w * 0.5, hPx * 0.5, w * 0.65);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#f4f5f7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, hPx);
    }

    // Subtle orbital halo (Orbit) or refined circular plate backdrop (Circle)
    const minDim = Math.min(w, hPx);
    const blend = opts.forExport ? (this.layout === 'circle' ? 1 : 0) : this.layoutBlend;
    const ease = blend * blend * (3 - 2 * blend);
    const zoomFactor = opts.forExport ? 1.0 : this.zoom;
    const cm = this.circleMetrics(w, hPx, !!opts.forExport);
    const orbitCx = w * 0.5;
    const orbitCy = hPx * (opts.forExport ? 0.52 : 0.51);
    const cx = orbitCx + (cm.cx - orbitCx) * ease;
    const cy = orbitCy + (cm.cy - orbitCy) * ease;
    const orbitHaloR = minDim * 0.375 * zoomFactor;
    const circleHaloR = cm.discR * 1.035;
    const haloR = orbitHaloR + (circleHaloR - orbitHaloR) * ease;
    const halo = ctx.createRadialGradient(cx, cy, haloR * 0.15, cx, cy, haloR * 1.12);
    if (opts.bg === 'obsidian') {
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
      halo.addColorStop(0.75, 'rgba(180, 195, 230, 0.03)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (opts.bg === 'white') {
      halo.addColorStop(0, 'rgba(0, 0, 0, 0.028)');
      halo.addColorStop(0.76, 'rgba(0, 0, 0, 0.012)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    if (opts.bg !== 'transparent') {
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR * 1.12, 0, Math.PI * 2);
      ctx.fill();
    }

    // Empty state message (interactive card handles live view; draw subtle text only on static export)
    if (this.items.length === 0) {
      if (opts.forExport) {
        ctx.fillStyle = opts.bg === 'obsidian' ? '#9aa0ad' : '#6e6e73';
        ctx.font = `500 ${Math.round(minDim * 0.022)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('Your Molecular Zoo is empty.', cx, cy);
      }
      ctx.restore();
      return [];
    }

    const projected = this.projectAll(w, hPx, now, !!opts.forExport);

    for (const p of projected) {
      if (p.drawSize < 2) continue;
      const img = this.preloadImage(p.item.thumb);
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.sx, p.sy + p.hopY);
      ctx.rotate(p.wobbleRot);
      ctx.scale(p.squashX, 1);

      // Soft ambient drop shadow for floating 3D depth
      if (opts.bg !== 'transparent') {
        ctx.shadowColor = opts.bg === 'obsidian' ? 'rgba(0,0,0,0.55)' : 'rgba(18, 22, 30, 0.14)';
        ctx.shadowBlur = p.drawSize * 0.12;
        ctx.shadowOffsetY = p.drawSize * 0.04;
      }

      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -p.drawSize * 0.5, -p.drawSize * 0.5, p.drawSize, p.drawSize);
      } else {
        // Gentle placeholder orb while thumbnail finishes decoding
        ctx.fillStyle = opts.bg === 'obsidian' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
        ctx.beginPath();
        ctx.arc(0, 0, p.drawSize * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }

      // Highlight ring around selected or hovered specimen (never on publication export!)
      if (!opts.forExport && (this.selectedId === p.item.id || this.hoverId === p.item.id)) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = this.selectedId === p.item.id ? 'rgba(17, 17, 17, 0.55)' : 'rgba(17, 17, 17, 0.22)';
        ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
        ctx.setLineDash(this.arrangeMode ? [5, 4] : []);
        ctx.beginPath();
        ctx.arc(0, 0, p.drawSize * 0.46, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();

      // Optional crisp publication specimen caption beneath each front-hemisphere molecule
      if (opts.labels && p.z > -0.05) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.alpha * 1.15);
        const fSize = Math.max(9.5, Math.min(15, Math.round(p.drawSize * 0.072)));
        const subSize = Math.max(8.5, Math.round(fSize * 0.80));
        const padX = Math.max(5, fSize * 0.52);
        // Keep caption cleanly within each cell width in Circle mode so adjacent labels never overlap!
        const maxTextW = this.layout === 'circle' ? Math.max(70, p.drawSize * 0.88 - padX * 2) : Math.max(120, p.drawSize * 1.15);
        const fitText = (txt: string, font: string) => {
          ctx.font = font;
          if (ctx.measureText(txt).width <= maxTextW) return txt;
          let lo = 4, hi = txt.length;
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (ctx.measureText(txt.slice(0, mid) + '…').width <= maxTextW) lo = mid;
            else hi = mid - 1;
          }
          return txt.slice(0, lo) + '…';
        };
        const fontMain = `600 ${fSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const fontSub = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const titleText = fitText(p.item.name, fontMain);
        const subText = fitText(`${formatSubscripts(p.item.formula)} · ${p.item.styleLabel}`, fontSub);
        ctx.font = fontMain;
        const w1 = ctx.measureText(titleText).width;
        ctx.font = fontSub;
        const w2 = ctx.measureText(subText).width;
        const boxW = Math.max(w1, w2) + padX * 2;
        const boxH = fSize + subSize * 1.35 + 8;
        const labelY = p.sy + p.hopY + p.drawSize * 0.45;
        if (opts.bg !== 'transparent') {
          ctx.fillStyle = opts.bg === 'obsidian' ? 'rgba(18, 20, 26, 0.78)' : 'rgba(255, 255, 255, 0.84)';
          ctx.beginPath();
          ctx.roundRect(p.sx - boxW * 0.5, labelY - fSize * 0.92, boxW, boxH, 8);
          ctx.fill();
        }
        ctx.textAlign = 'center';
        ctx.font = fontMain;
        ctx.fillStyle = opts.bg === 'obsidian' ? '#f5f5f7' : '#1d1d1f';
        ctx.fillText(titleText, p.sx, labelY);
        ctx.font = fontSub;
        ctx.fillStyle = opts.bg === 'obsidian' ? '#a1a1a6' : '#6e6e73';
        ctx.fillText(subText, p.sx, labelY + fSize * 1.12);
        ctx.restore();
      }
    }

    // Optional Publication Header & Footer Legend (for exported poster PNGs)
    if (opts.forExport && opts.headerTitle) {
      ctx.save();
      const titlePx = Math.round(w * 0.028);
      ctx.font = `600 ${titlePx}px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif`;
      ctx.fillStyle = opts.bg === 'obsidian' ? '#f5f5f7' : '#1d1d1f';
      ctx.textAlign = 'left';
      ctx.fillText(opts.headerTitle, Math.round(w * 0.045), Math.round(hPx * 0.062));
      ctx.font = `400 ${Math.round(titlePx * 0.48)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
      ctx.fillStyle = opts.bg === 'obsidian' ? '#98989d' : '#6e6e73';
      ctx.fillText(`${this.items.length} molecular artworks · MolZoo`, Math.round(w * 0.045), Math.round(hPx * 0.062 + titlePx * 0.72));
      ctx.restore();
    }

    ctx.restore();
    return projected;
  }

  private tick(now: number): void {
    if (!this.openState) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) * 0.001));
    this.lastDt = dt;
    this.lastFrame = now;

    // Smooth morph blend between Orbit (0) and Circle (1)
    const targetBlend = this.layout === 'circle' ? 1 : 0;
    const blendStep = 1 - Math.exp(-7.5 * dt);
    this.layoutBlend += (targetBlend - this.layoutBlend) * blendStep;
    if (Math.abs(targetBlend - this.layoutBlend) < 0.001) this.layoutBlend = targetBlend;

    if (this.rotating) {
      this.indivSpinTime += dt;
    }

    if (this.layout === 'circle') {
      // Advance each molecule's own independent rotation angle in Circle mode!
      if (this.rotating) {
        for (let i = 0; i < this.items.length; i++) {
          const item = this.items[i];
          const dir = i % 2 === 0 ? 1 : -1;
          const baseSpeed = 0.30 + ((i * 7) % 5) * 0.055; // varied 0.30..0.52 rad/s
          const hoverSlow = this.hoverId === item.id || this.selectedId === item.id ? 0.25 : 1.0;
          const prev = this.itemAngles.get(item.id) ?? 0;
          this.itemAngles.set(item.id, prev + dt * baseSpeed * dir * hoverSlow);
        }
      }
    } else {
      // Smoothly settle individual spin angles back toward upright in Orbit mode
      for (const [id, a] of this.itemAngles) {
        const next = a * Math.pow(0.003, dt);
        if (Math.abs(next) < 0.001) this.itemAngles.delete(id);
        else this.itemAngles.set(id, next);
      }
      if (!this.draggingBall && !this.draggingItemId) {
        if (this.rotating) {
          this.yaw += dt * 0.24;
        }
        this.yaw += this.velYaw * dt;
        this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + this.velPitch * dt));
        this.velYaw *= Math.pow(0.06, dt);
        this.velPitch *= Math.pow(0.06, dt);
      }
    }

    this.resizeCanvas();
    this.lastProjected = this.drawScene(this.ctx, this.canvas.width, this.canvas.height, now, {
      bg: 'white',
      labels: this.showLabels,
      forExport: false,
    });

    this.rafId = requestAnimationFrame((t) => this.tick(t));
  }

  private hitTest(clientX: number, clientY: number): ProjectedItem | null {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, rect.width);
    const x = (clientX - rect.left) * dpr;
    const y = (clientY - rect.top) * dpr;
    // Test front-to-back (reverse of painter's order!)
    for (let i = this.lastProjected.length - 1; i >= 0; i--) {
      const p = this.lastProjected[i];
      const d = Math.hypot(x - p.sx, y - (p.sy + p.hopY));
      if (d <= p.drawSize * 0.44) return p;
    }
    return null;
  }

  private bindPointerEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.exportPopover.classList.add('hidden');
      this.pointerDownPos = [e.clientX, e.clientY];
      this.lastPointer = [e.clientX, e.clientY];
      this.pointerMoved = false;
      this.velYaw = 0;
      this.velPitch = 0;

      const hit = this.hitTest(e.clientX, e.clientY);
      if (hit && (this.arrangeMode || e.shiftKey)) {
        this.draggingItemId = hit.item.id;
        this.selectedId = hit.item.id;
      } else {
        this.draggingBall = true;
      }
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = 'grabbing';
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const dx = e.clientX - this.lastPointer[0];
      const dy = e.clientY - this.lastPointer[1];
      this.lastPointer = [e.clientX, e.clientY];
      if (Math.hypot(e.clientX - this.pointerDownPos[0], e.clientY - this.pointerDownPos[1]) > 5) {
        this.pointerMoved = true;
      }

      if (this.draggingItemId) {
        const idx = this.items.findIndex((x) => x.id === this.draggingItemId);
        if (idx >= 0) {
          const item = this.items[idx];
          const rect = this.canvas.getBoundingClientRect();
          const minDim = Math.min(rect.width, rect.height);
          if (this.layout === 'circle') {
            const dpr = this.canvas.width / Math.max(1, rect.width);
            const discR = this.circleMetrics(this.canvas.width, this.canvas.height, false).discR / Math.max(1, dpr);
            const layout = concentricCircleLayout(this.items.length);
            const cur = this.itemCirclePos(item, idx, layout);
            const nx = Math.max(-1.6, Math.min(1.6, cur[0] + dx / Math.max(60, discR)));
            const ny = Math.max(-1.6, Math.min(1.6, cur[1] - dy / Math.max(60, discR)));
            item.circlePos = [nx, ny];
          } else {
            const sphereR = minDim * 0.30 * this.zoom;
            const curWorld = rotatePoint(this.itemSpherePos(item, idx, this.items.length), this.yaw, this.pitch);
            const nx = Math.max(-0.98, Math.min(0.98, curWorld[0] + dx / Math.max(60, sphereR)));
            const ny = Math.max(-0.98, Math.min(0.98, curWorld[1] - dy / Math.max(60, sphereR)));
            const nz = Math.sign(curWorld[2] || 1) * Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
            item.pos = norm3(invRotatePoint([nx, ny, nz], this.yaw, this.pitch));
          }
        }
        return;
      }

      if (this.draggingBall) {
        if (this.layout === 'circle') {
          const rect = this.canvas.getBoundingClientRect();
          const dpr = this.canvas.width / Math.max(1, rect.width);
          const maxPan = Math.min(this.canvas.width, this.canvas.height) * 0.48;
          this.panX = Math.max(-maxPan, Math.min(maxPan, this.panX + dx * dpr));
          this.panY = Math.max(-maxPan, Math.min(maxPan, this.panY + dy * dpr));
        } else {
          const scale = 0.0062;
          this.yaw += dx * scale;
          this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy * scale));
          this.velYaw = dx * 0.08;
          this.velPitch = dy * 0.08;
        }
        return;
      }

      // Hover hit-test & floating pill tooltip
      const hit = this.hitTest(e.clientX, e.clientY);
      this.hoverId = hit ? hit.item.id : null;
      this.canvas.style.cursor = hit ? (this.arrangeMode ? 'move' : 'pointer') : 'grab';
      if (hit) {
        this.tooltip.textContent = `${hit.item.name} · ${formatSubscripts(hit.item.formula)} · ${hit.item.styleLabel}`;
        this.tooltip.style.left = `${Math.min(window.innerWidth - 260, e.clientX + 14)}px`;
        this.tooltip.style.top = `${Math.max(64, e.clientY - 34)}px`;
        this.tooltip.classList.remove('hidden');
      } else {
        this.tooltip.classList.add('hidden');
      }
    });

    const endDrag = (e: PointerEvent) => {
      const draggedId = this.draggingItemId;
      this.draggingBall = false;
      this.draggingItemId = null;
      this.canvas.style.cursor = this.hoverId ? 'pointer' : 'grab';
      if (draggedId) {
        const dragged = this.items.find((x) => x.id === draggedId);
        if (dragged) this.syncItemEditAcrossDecks(dragged);
        this.markDeckEdited(this.activeZoo);
        this.persist();
      }
      if (!this.pointerMoved) {
        const hit = this.hitTest(e.clientX, e.clientY);
        if (hit) void this.openInspector(hit.item);
        else this.closeInspector();
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.55, Math.min(1.85, this.zoom * (1 - e.deltaY * 0.0009)));
    }, { passive: false });
  }

  // =========================================================================
  // INDIVIDUAL MOLECULE 3D INSPECTOR (Live Interactive WebGL2 Manipulation!)
  // =========================================================================
  private async openInspector(item: ZooItem): Promise<void> {
    this.selectedId = item.id;
    this.tooltip.classList.add('hidden');
    this.disposeInspectorRenderer();

    const miniCanvas = h('canvas', { class: 'zoo-mini-canvas', 'aria-label': `3D preview of ${item.name}` }) as HTMLCanvasElement;
    this.inspectorCanvas = miniCanvas;

    const statusLine = h('div', { class: 'zoo-mini-status' }, 'Loading live 3D model…');
    const sizeRange = h('input', {
      type: 'range',
      min: '0.6',
      max: '1.6',
      step: '0.05',
      value: String(item.scale ?? 1.0),
      'aria-label': 'Specimen size in Zoo',
    }) as HTMLInputElement;
    sizeRange.addEventListener('input', () => {
      item.scale = parseFloat(sizeRange.value);
      this.syncItemEditAcrossDecks(item);
      this.markDeckEdited(this.activeZoo);
      this.persist();
    });

    const updateAngleBtn = h('button', { type: 'button', class: 'primary', disabled: 'true' }, 'Save 3D Angle to Zoo') as HTMLButtonElement;
    updateAngleBtn.addEventListener('click', async () => {
      if (!this.inspectorRenderer) return;
      updateAngleBtn.textContent = 'Updating…';
      updateAngleBtn.disabled = true;
      try {
        const blob = await this.inspectorRenderer.exportPNG(512, 512, true);
        const dataUrl = await normalizeThumbBlob(blob, 512);
        item.thumb = dataUrl;
        item.camera = this.inspectorRenderer.getCameraState();
        this.syncItemEditAcrossDecks(item);
        this.imgCache.delete(dataUrl);
        this.preloadImage(dataUrl);
        this.markDeckEdited(this.activeZoo);
        this.persist();
        updateAngleBtn.textContent = 'Saved!';
        setTimeout(() => {
          updateAngleBtn.textContent = 'Save 3D Angle to Zoo';
          updateAngleBtn.disabled = false;
        }, 900);
      } catch {
        updateAngleBtn.textContent = 'Save 3D Angle to Zoo';
        updateAngleBtn.disabled = false;
      }
    });

    const openStudioBtn = h('button', { type: 'button' }, 'Open in Studio');
    openStudioBtn.addEventListener('click', async () => {
      this.close();
      await this.cb.onOpenInStudio(item);
    });

    const alreadyInMyZoo = this.customItems.some((x) => x.id === item.id || itemVisualSignature(x) === itemVisualSignature(item));
    const addMyZooBtn =
      this.activeZoo !== 'custom'
        ? (h(
            'button',
            { type: 'button', title: 'Copy this specimen into your personal My Zoo collection' },
            alreadyInMyZoo ? 'In My Zoo' : '+ My Zoo',
          ) as HTMLButtonElement)
        : null;
    if (addMyZooBtn) {
      if (alreadyInMyZoo) addMyZooBtn.disabled = true;
      addMyZooBtn.addEventListener('click', () => {
        this.addItem({ ...item, isCustom: true });
        addMyZooBtn.textContent = 'Added to My Zoo!';
        addMyZooBtn.disabled = true;
      });
    }

    const removeBtn = h('button', { type: 'button', class: 'zoo-remove-btn' }, 'Remove');
    removeBtn.addEventListener('click', () => {
      this.items = this.items.filter((x) => x.id !== item.id);
      this.deckItems.set(this.activeZoo, this.items);
      this.markDeckEdited(this.activeZoo);
      if (item.isCustom || this.activeZoo === 'custom') {
        this.customItems = this.customItems.filter((x) => x.id !== item.id);
        for (const [k, list] of this.deckItems.entries()) {
          if (k === this.activeZoo) continue;
          const filtered = list.filter((x) => x.id !== item.id);
          if (filtered.length !== list.length) this.deckItems.set(k, filtered);
        }
      }
      this.closeInspector();
      this.persist();
      this.syncHeader();
    });

    const closeInsBtn = h('button', { type: 'button', class: 'round', 'aria-label': 'Close inspector' }, '×');
    closeInsBtn.addEventListener('click', () => this.closeInspector());

    const mwStr = formatMwLabel(item.mw);
    const insSub = [formatSubscripts(item.formula), mwStr, item.styleLabel].filter(Boolean).join(' · ');

    this.inspector.replaceChildren(
      h('header', {},
        h('div', {},
          h('h3', {}, item.name),
          h('div', { class: 'zoo-ins-sub' }, insSub),
        ),
        closeInsBtn,
      ),
      h('div', { class: 'zoo-mini-stage' }, miniCanvas, statusLine),
      h('p', { class: 'zoo-ins-tip' }, 'Drag inside the preview to rotate this molecule in real 3D, then save its angle back to the Zoo.'),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Size in Zoo'), sizeRange),
      h('div', { class: 'row' }, updateAngleBtn, openStudioBtn),
      h('div', { class: 'row zoo-danger-row' }, ...(addMyZooBtn ? [addMyZooBtn] : []), removeBtn),
    );
    this.inspector.classList.remove('hidden');

    // Mount live WebGL2 MolZooRenderer inside the mini-canvas so the user can manipulate this exact molecule in 3D!
    try {
      const mol = await this.resolveMoleculeForItem(item);
      if (this.selectedId !== item.id || !this.inspectorCanvas) return;
      const r = new MolZooRenderer(miniCanvas);
      this.inspectorRenderer = r;
      r.setMolecule(mol);
      const colors = item.colors ? [hexToRgb(item.colors[0]), hexToRgb(item.colors[1])] : null;
      const validColors = colors && colors[0] && colors[1] ? ([colors[0], colors[1]] as [[number, number, number], [number, number, number]]) : null;
      r.setStyle(getStyle(item.style), {
        seed: item.seed,
        deform: item.deform ?? 0,
        representation: item.representation,
        colorScheme: item.colorScheme ?? 'style',
        showHydrogens: item.showHydrogens,
        colors: validColors,
        faces: true,
        ascii: 0.5,
        art: item.artMode,
      });
      if (item.entityStyles) {
        const cfgMap: Record<string, EntityRenderConfig> = {};
        let hiddenSome = false;
        for (const [eid, ec] of Object.entries(item.entityStyles)) {
          if (ec.visible === false) hiddenSome = true;
          const cA = ec.colors?.[0] ? hexToRgb(ec.colors[0]) : null;
          const cB = ec.colors?.[1] ? hexToRgb(ec.colors[1]) : null;
          cfgMap[eid] = {
            ...(ec.style ? { style: getStyle(ec.style) } : {}),
            ...(typeof ec.visible === 'boolean' ? { visible: ec.visible } : {}),
            ...(ec.colorScheme ? { colorScheme: ec.colorScheme } : {}),
            ...(ec.representation ? { representation: ec.representation } : {}),
            ...(typeof ec.art === 'boolean' ? { art: ec.art } : {}),
            ...(cA && cB ? { colors: [cA, cB] } : {}),
          };
        }
        r.setEntityConfigs(cfgMap);
        if (item.camera && MolZooRenderer.validCamera(item.camera)) {
          r.setCameraState(item.camera);
        } else if (hiddenSome && mol.bio) {
          const visIds = mol.bio.entities
            .filter((e) => {
              if (e.kind === 'water' || e.isBufferArtifact) return false;
              const ov = cfgMap[e.id];
              if (ov && typeof ov.visible === 'boolean') return ov.visible;
              return e.kind !== 'pocket';
            })
            .map((e) => e.id);
          if (visIds.length > 0) r.frameComponents(visIds);
          else r.resetCamera();
        } else {
          r.resetCamera();
        }
      } else if (item.camera && MolZooRenderer.validCamera(item.camera)) {
        r.setCameraState(item.camera);
      } else {
        r.resetCamera();
      }
      statusLine.classList.add('hidden');
      updateAngleBtn.disabled = false;
    } catch (err) {
      statusLine.textContent = (err as Error).message || 'Could not load 3D coordinates for live edit.';
    }
  }

  private syncItemEditAcrossDecks(edited: ZooItem): void {
    const patch = (list: ZooItem[]) => {
      const idx = list.findIndex((x) => x.id === edited.id);
      if (idx >= 0) {
        list[idx] = {
          ...list[idx],
          scale: edited.scale,
          thumb: edited.thumb,
          camera: edited.camera,
          pos: edited.pos,
          circlePos: edited.circlePos,
        };
      }
    };
    patch(this.customItems);
    for (const list of this.deckItems.values()) patch(list);
  }

  private async resolveMoleculeForItem(item: ZooItem) {
    if (item.structureText) {
      return loadMolecule(item.structureText, item.structureFileName || `${item.name}.pdb`, { id: item.name });
    }
    if (item.structureKey) {
      const cached = await loadCachedStructure(item.structureKey);
      if (cached) {
        return loadMolecule(cached.text, item.structureFileName || cached.fileName || `${item.name}.pdb`, { id: item.name });
      }
    }
    if (item.sdf) {
      return loadMolecule(item.sdf, `${item.name}.sdf`, { id: item.name, pubchemCid: item.pubchemCid });
    }
    if (item.bioSampleId) {
      const entry = CURATED_BIO_SAMPLES.find((s) => s.id === item.bioSampleId);
      if (entry) {
        const res = await fetch(`samples/${entry.file}`);
        if (!res.ok) throw new Error(`Biomolecular sample "${entry.id}" not found.`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        return loadMoleculeFromBytes(bytes, entry.file, { id: entry.name, title: entry.description });
      }
    }
    if (item.pdbId) {
      const fetched = await fetchFromRCSB(item.pdbId, { bioAssembly: item.bioAssembly });
      return loadMolecule(fetched.text, fetched.fileName, fetched.meta);
    }
    if (item.uniprotId) {
      const fetched = await fetchFromAlphaFold(item.uniprotId);
      return loadMolecule(fetched.text, fetched.fileName, fetched.meta);
    }
    if (item.sampleId) {
      const entry = CURATED_SAMPLES.find((s) => s.id === item.sampleId);
      const file = entry?.file ?? `${item.sampleId}.sdf`;
      const res = await fetch(`samples/${file}`);
      if (!res.ok) throw new Error(`Sample "${item.sampleId}" not found.`);
      return loadMolecule(await res.text(), file, {
        id: entry?.name ?? item.name,
        pubchemCid: entry?.cid ?? item.pubchemCid,
        npClass: entry?.npClass,
        organism: entry?.organism,
      });
    }
    if (item.pubchemCid) {
      const fetched = await fetchFromPubChem(String(item.pubchemCid));
      return loadMolecule(fetched.sdf, fetched.fileName, fetched.meta);
    }
    if (item.modality && item.modality !== 'small-molecule') {
      throw new Error(`3D coordinates for "${item.name}" are no longer in local cache. Re-upload the file to edit in live 3D.`);
    }
    const fetched = await fetchFromPubChem(item.name);
    return loadMolecule(fetched.sdf, fetched.fileName, fetched.meta);
  }

  private closeInspector(): void {
    this.selectedId = null;
    this.inspector.classList.add('hidden');
    this.disposeInspectorRenderer();
  }

  private disposeInspectorRenderer(): void {
    if (this.inspectorRenderer) {
      try {
        this.inspectorRenderer.renderer.dispose();
        this.inspectorRenderer.controls.dispose();
      } catch { /* ignore */ }
      this.inspectorRenderer = null;
    }
    this.inspectorCanvas = null;
  }

  // =========================================================================
  // PUBLICATION-GRADE HIGH-RES PNG & JSON EXPORT
  // =========================================================================
  private async downloadPublicationPNG(): Promise<void> {
    const size = parseInt(this.resSelect.value, 10) || 2400;
    const bg = (this.bgSelect.value as 'white' | 'transparent' | 'obsidian') || 'white';
    const labels = this.exportLabelsChk.checked;
    const headerTitle = this.exportTitleChk.checked ? (this.titleInput.value.trim() || 'MolZoo') : undefined;

    // Ensure every thumbnail image has fully loaded before compositing the publication poster
    await Promise.all(
      this.items.map(
        (it) =>
          new Promise<void>((res) => {
            const img = this.preloadImage(it.thumb);
            if (!img || (img.complete && img.naturalWidth > 0)) return res();
            img.addEventListener('load', () => res(), { once: true });
            img.addEventListener('error', () => res(), { once: true });
          }),
      ),
    );

    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const octx = off.getContext('2d', { alpha: bg === 'transparent' })!;
    this.drawScene(octx, size, size, performance.now(), {
      bg,
      labels,
      headerTitle,
      forExport: true,
    });

    const rawBlob = await new Promise<Blob>((res, rej) => off.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'));
    const blob = await stampPngBlobDpi(rawBlob, 300);
    const slug = (this.titleInput.value.trim() || 'molzoo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerFileDownload(blob, `${slug}-${this.items.length}mol-${size}px-300dpi-${bg}.png`);
    this.exportPopover.classList.add('hidden');
  }

  private async ensureAllThumbsLoaded(): Promise<void> {
    await Promise.all(
      this.items.map(
        (it) =>
          new Promise<void>((res) => {
            const img = this.preloadImage(it.thumb);
            if (!img || (img.complete && img.naturalWidth > 0)) return res();
            img.addEventListener('load', () => res(), { once: true });
            img.addEventListener('error', () => res(), { once: true });
          }),
      ),
    );
  }

  /** Export a real multi-layer 300-DPI Adobe Photoshop `.psd` with every Zoo specimen on its own named layer! */
  private async downloadPublicationPSD(btn?: HTMLButtonElement): Promise<void> {
    const prevTxt = btn?.textContent ?? 'Photoshop (.psd)';
    if (btn) { btn.disabled = true; btn.textContent = 'Building PSD…'; }
    try {
      const size = Math.min(2400, parseInt(this.resSelect.value, 10) || 2400);
      const bg = (this.bgSelect.value as 'white' | 'transparent' | 'obsidian') || 'white';
      const labels = this.exportLabelsChk.checked;
      const headerTitle = this.exportTitleChk.checked ? (this.titleInput.value.trim() || 'MolZoo') : undefined;
      await this.ensureAllThumbsLoaded();

      const layers: PsdLayerInput[] = [];
      // 1) Toggleable Background layer
      const bgRgba = new Uint8ClampedArray(size * size * 4);
      const isDark = bg === 'obsidian';
      const r0 = isDark ? 16 : 255, g0 = isDark ? 18 : 255, b0 = isDark ? 24 : 255;
      for (let i = 0; i < size * size; i++) {
        bgRgba[4 * i] = r0;
        bgRgba[4 * i + 1] = g0;
        bgRgba[4 * i + 2] = b0;
        bgRgba[4 * i + 3] = 255;
      }
      layers.push({ name: 'Background', left: 0, top: 0, width: size, height: size, rgba: bgRgba, visible: bg !== 'transparent' });

      // 2) One independent named Photoshop layer per Zoo specimen (exact Orbit/Circle coordinates!)
      const projected = this.projectAll(size, size, performance.now(), true);
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = size;
      labelCanvas.height = size;
      const lctx = labelCanvas.getContext('2d')!;

      for (const p of projected) {
        const img = this.preloadImage(p.item.thumb);
        if (!img || !img.complete || img.naturalWidth <= 0) continue;
        const lw = Math.max(8, Math.round(p.drawSize));
        const lh = lw;
        const left = Math.round(p.sx - lw * 0.5);
        const top = Math.round(p.sy - lh * 0.5);
        const sc = document.createElement('canvas');
        sc.width = lw;
        sc.height = lh;
        const sctx = sc.getContext('2d', { willReadFrequently: true })!;
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(img, 0, 0, lw, lh);
        layers.push({
          name: `${p.item.name} - ${p.item.styleLabel}`,
          left,
          top,
          width: lw,
          height: lh,
          rgba: sctx.getImageData(0, 0, lw, lh).data,
          opacity: Math.round(Math.max(0.25, Math.min(1, p.alpha)) * 255),
        });

        if (labels) {
          const fs = Math.max(18, Math.round(size * 0.0115));
          lctx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif`;
          lctx.textAlign = 'center';
          lctx.fillStyle = isDark ? '#f5f5f7' : '#1d1d1f';
          lctx.fillText(p.item.name, p.sx, top + lh + fs * 1.05);
          lctx.font = `400 ${Math.round(fs * 0.82)}px -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif`;
          lctx.fillStyle = isDark ? '#a1a1aa' : '#6e6e73';
          lctx.fillText(p.item.styleLabel, p.sx, top + lh + fs * 2.1);
        }
      }

      // 3) Optional crisp Header & Labels overlay layer
      if (headerTitle) {
        const hfs = Math.max(36, Math.round(size * 0.025));
        lctx.font = `600 ${hfs}px -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif`;
        lctx.textAlign = 'left';
        lctx.fillStyle = isDark ? '#ffffff' : '#1d1d1f';
        lctx.fillText(headerTitle, Math.round(size * 0.04), Math.round(size * 0.055));
        lctx.font = `400 ${Math.round(hfs * 0.48)}px -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif`;
        lctx.fillStyle = isDark ? '#a1a1aa' : '#6e6e73';
        lctx.fillText(`${this.items.length} specimens · MolZoo 300 DPI Layered PSD`, Math.round(size * 0.04), Math.round(size * 0.055 + hfs * 0.72));
      }
      if (labels || headerTitle) {
        layers.push({
          name: 'Header and Labels',
          left: 0,
          top: 0,
          width: size,
          height: size,
          rgba: lctx.getImageData(0, 0, size, size).data,
        });
      }

      const psdBytes = buildLayeredPSD(size, size, layers, 300);
      const slug = (this.titleInput.value.trim() || 'molzoo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      triggerFileDownload(
        new Blob([psdBytes.buffer as ArrayBuffer], { type: 'image/vnd.adobe.photoshop' }),
        `${slug}-${this.items.length}mol-layered-300dpi.psd`,
      );
      this.exportPopover.classList.add('hidden');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevTxt; }
    }
  }

  /** Export an Adobe Illustrator-native 300-DPI `.svg` with every Zoo specimen as a movable `<g>` + editable `<text>` labels! */
  private async downloadPublicationSVG(btn?: HTMLButtonElement): Promise<void> {
    const prevTxt = btn?.textContent ?? 'Illustrator (.svg)';
    if (btn) { btn.disabled = true; btn.textContent = 'Building SVG…'; }
    try {
      const size = parseInt(this.resSelect.value, 10) || 2400;
      const bg = (this.bgSelect.value as 'white' | 'transparent' | 'obsidian') || 'white';
      const labels = this.exportLabelsChk.checked;
      const headerTitle = this.exportTitleChk.checked ? (this.titleInput.value.trim() || 'MolZoo') : undefined;
      await this.ensureAllThumbsLoaded();

      const projected = this.projectAll(size, size, performance.now(), true);
      const isDark = bg === 'obsidian';
      const svgLayers: SvgImageLayer[] = [];

      for (const p of projected) {
        const img = this.preloadImage(p.item.thumb);
        if (!img || !img.complete || img.naturalWidth <= 0) continue;
        // Re-encode each crisp thumbnail as an inline lossless PNG data URL
        const tc = document.createElement('canvas');
        tc.width = img.naturalWidth;
        tc.height = img.naturalHeight;
        tc.getContext('2d')!.drawImage(img, 0, 0);
        const dataUrl = tc.toDataURL('image/png');
        const lw = p.drawSize;
        const left = p.sx - lw * 0.5;
        const top = p.sy - lw * 0.5;
        const fs = Math.max(18, Math.round(size * 0.0115));
        svgLayers.push({
          id: p.item.id,
          label: p.item.name,
          dataUrl,
          x: left,
          y: top,
          width: lw,
          height: lw,
          ...(labels
            ? {
                caption: p.item.name,
                subCaption: p.item.styleLabel,
                captionX: p.sx,
                captionY: top + lw + fs * 1.05,
                captionFontSize: fs,
                captionColor: isDark ? '#f5f5f7' : '#1d1d1f',
                subCaptionColor: isDark ? '#a1a1aa' : '#6e6e73',
              }
            : {}),
        });
      }

      const svgText = buildIllustratorSVG({
        width: size,
        height: size,
        dpi: 300,
        background: bg === 'transparent' ? null : isDark ? '#101218' : '#ffffff',
        title: headerTitle,
        subtitle: headerTitle ? `${this.items.length} specimens · Editable Adobe Illustrator SVG (300 DPI)` : undefined,
        titleColor: isDark ? '#ffffff' : '#1d1d1f',
        subtitleColor: isDark ? '#a1a1aa' : '#6e6e73',
        layers: svgLayers,
      });
      const slug = (this.titleInput.value.trim() || 'molzoo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      triggerFileDownload(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }), `${slug}-${this.items.length}mol-illustrator.svg`);
      this.exportPopover.classList.add('hidden');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prevTxt; }
    }
  }

  async buildExportManifest(): Promise<ZooManifest> {
    const portableItems = await Promise.all(
      this.items.map(async (it) => {
        if (it.structureKey && !it.structureText) {
          const cached = await loadCachedStructure(it.structureKey);
          if (cached) {
            return { ...it, structureText: cached.text, structureFileName: it.structureFileName || cached.fileName };
          }
        }
        return { ...it };
      }),
    );
    return {
      version: 4,
      title: this.titleInput.value.trim() || 'MolZoo',
      generatedAt: new Date().toISOString().slice(0, 10),
      items: portableItems,
    };
  }

  private async downloadJson(): Promise<void> {
    const payload = await this.buildExportManifest();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const slug = (payload.title || 'molzoo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${slug}-${this.items.length}mol.zoo.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  async importManifest(parsed: ZooManifest): Promise<number> {
    if (!parsed || !Array.isArray(parsed.items)) throw new Error('Invalid MolZoo JSON file.');
    await this.initLoad();
    const hydrated: ZooItem[] = [];
    for (const raw of parsed.items) {
      const item: ZooItem = { ...raw, isCustom: true, zooGroup: inferZooGroup(raw) };
      if (item.structureText) {
        const key = await cacheStructureText(item.structureText, item.structureFileName || `${item.name}.pdb`);
        item.structureKey = key;
        delete item.structureText;
      }
      hydrated.push(item);
    }
    this.customItems = hydrated;
    this.deckItems.set('custom', hydrated.map((x) => ({ ...x })));
    const title = parsed.title || 'Imported Molecular Zoo';
    this.deckOverrides.set('custom', { items: hydrated.map((x) => ({ ...x })), title });
    this.titleInput.value = title;
    this.persist();
    await this.flushPersist();
    await this.switchZoo('custom', true);
    this.exportPopover.classList.add('hidden');
    return hydrated.length;
  }

  private async importJsonFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ZooManifest;
      await this.importManifest(parsed);
    } catch {
      /* ignore invalid file */
    }
  }
}
