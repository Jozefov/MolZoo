/**
 * MolArt Zoo — Interactive 3D Spherical Constellation ("Atlas / Zoo") of Saved Molecular Artworks.
 *
 * Features:
 *   - Organic Fibonacci-sphere 3D ball layout with perspective projection, depth sorting & soft shadows
 *   - Apple Messages-style staggered elastic spring "Emoji Jump" entrance & hover/click bounce
 *   - Smooth automatic ball orbit + per-molecule gentle motion with one-click Rotate / Pause toggle
 *   - Drag anywhere to orbit the 3D ball (with inertia); switch to Arrange mode to drag any molecule on the sphere
 *   - Click any molecule to inspect & freely rotate it in a LIVE 3D WebGL2 mini-studio, update its angle in the Zoo,
 *     resize it, open it in the main studio, or remove it
 *   - Pre-built Default Zoo loaded instantaneously from `public/zoo/default-zoo.json` (zero client compute!)
 *   - Publication-grade PNG export (2400px / 3840px 4K, White / Transparent / Obsidian, optional labels & header)
 *     plus shareable `.molart-zoo.json` save & import
 */
import type { Representation } from '../geometry/moleculeMesh';
import { getStyle } from '../art/registry';
import { CURATED_SAMPLES } from '../io/naturalProducts';
import { fetchFromPubChem } from '../io/databases';
import { loadMolecule } from '../io/load';
import { MolartRenderer } from '../renderer/renderer';

export interface ZooItem {
  id: string;
  name: string;
  formula: string;
  mw: number;
  sampleId?: string;
  pubchemCid?: number;
  sdf?: string;
  style: string;
  styleLabel: string;
  representation: Representation;
  artMode: boolean;
  showHydrogens: boolean;
  seed: number;
  colors?: [string, string] | null;
  /** Relative asset path (`zoo/thumbs/...png`) or data URL (`data:image/png;base64,...`). */
  thumb: string;
  /** Optional custom unit-sphere position `[x, y, z]` set by user dragging in Arrange mode. */
  pos?: [number, number, number];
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
}

const STORAGE_KEY = 'molart.zoo.v1';

type V3 = [number, number, number];
const norm3 = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function formatSubscripts(formula: string): string {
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

/** Underdamped Apple-Messages elastic bounce curve (0 -> ~1.22 -> ~0.95 -> 1.0). */
function emojiSpring(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-6.2 * t) * Math.cos(11.5 * t);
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
  private modeOrbitBtn: HTMLButtonElement;
  private modeArrangeBtn: HTMLButtonElement;
  private labelsBtn: HTMLButtonElement;
  private inspector: HTMLElement;
  private exportPopover: HTMLElement;
  private titleInput: HTMLInputElement;
  private bgSelect: HTMLSelectElement;
  private resSelect: HTMLSelectElement;
  private exportLabelsChk: HTMLInputElement;
  private exportTitleChk: HTMLInputElement;

  private inspectorRenderer: MolartRenderer | null = null;
  private inspectorCanvas: HTMLCanvasElement | null = null;
  private selectedId: string | null = null;

  private openState = false;
  private rotating = true;
  private arrangeMode = false;
  private showLabels = false;
  private yaw = 0.28;
  private pitch = -0.10;
  private velYaw = 0;
  private velPitch = 0;
  private zoom = 1.0;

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
  private loaded = false;

  constructor(private cb: ZooCallbacks) {
    this.canvas = h('canvas', { class: 'zoo-canvas', 'aria-label': 'Interactive 3D Molecular Zoo sphere' }) as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.tooltip = h('div', { class: 'zoo-tooltip hidden' });
    this.countEl = h('span', { class: 'zoo-count' }, '0 molecules');

    const closeBtn = h('button', { type: 'button', class: 'zoo-close', 'aria-label': 'Open MolArt Studio' }, 'Open Studio →');
    closeBtn.addEventListener('click', () => this.close());

    this.rotateBtn = h('button', { type: 'button', 'aria-pressed': 'true', title: 'Toggle automatic 3D rotation' }, 'Pause') as HTMLButtonElement;
    this.rotateBtn.addEventListener('click', () => this.setRotating(!this.rotating));

    const jumpBtn = h('button', { type: 'button', title: 'Replay spring jump animation' }, 'Jump');
    jumpBtn.addEventListener('click', () => this.triggerJump());

    const resetViewBtn = h('button', { type: 'button', title: 'Reset sphere view, zoom, and all rearranged molecule positions & sizes' }, 'Reset');
    resetViewBtn.addEventListener('click', () => this.resetLayout());

    this.modeOrbitBtn = h('button', { type: 'button', 'aria-pressed': 'true', title: 'Drag to orbit the 3D ball; click any molecule to inspect in 3D' }, 'Orbit') as HTMLButtonElement;
    this.modeArrangeBtn = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Drag individual molecules directly on the sphere' }, 'Arrange') as HTMLButtonElement;
    this.modeOrbitBtn.addEventListener('click', () => this.setArrangeMode(false));
    this.modeArrangeBtn.addEventListener('click', () => this.setArrangeMode(true));
    const modeSwitch = h('div', { class: 'mode', role: 'group', 'aria-label': 'Interaction mode' }, this.modeOrbitBtn, this.modeArrangeBtn);

    this.labelsBtn = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Show molecule names on the sphere' }, 'Labels') as HTMLButtonElement;
    this.labelsBtn.addEventListener('click', () => {
      this.showLabels = !this.showLabels;
      this.labelsBtn.setAttribute('aria-pressed', String(this.showLabels));
    });

    const exportToggle = h('button', { type: 'button', class: 'primary' }, 'Export Zoo');
    exportToggle.addEventListener('click', () => this.exportPopover.classList.toggle('hidden'));

    // Publication Export Popover
    this.titleInput = h('input', { type: 'text', value: 'MolArt Molecular Zoo', 'aria-label': 'Poster title' }) as HTMLInputElement;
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

    const dlPngBtn = h('button', { type: 'button', class: 'primary' }, 'Download PNG');
    dlPngBtn.addEventListener('click', () => void this.downloadPublicationPNG());

    const saveJsonBtn = h('button', { type: 'button' }, 'Save .json');
    saveJsonBtn.addEventListener('click', () => this.downloadJson());

    const importFile = h('input', { type: 'file', accept: '.json', class: 'hidden' }) as HTMLInputElement;
    importFile.addEventListener('change', () => {
      const f = importFile.files?.[0];
      if (f) void this.importJsonFile(f);
      importFile.value = '';
    });
    const importBtn = h('button', { type: 'button' }, 'Import .json');
    importBtn.addEventListener('click', () => importFile.click());

    const resetBtn = h('button', { type: 'button', title: 'Restore the pre-built 18-molecule Default Zoo' }, 'Default Zoo');
    resetBtn.addEventListener('click', () => void this.resetToDefault());

    const clearBtn = h('button', { type: 'button', title: 'Remove all molecules from your Zoo' }, 'Clear');
    clearBtn.addEventListener('click', () => {
      this.items = [];
      this.closeInspector();
      this.persist();
      this.syncHeader();
    });

    this.exportPopover = h(
      'div',
      { class: 'zoo-export hidden', role: 'dialog', 'aria-label': 'Export Molecular Zoo' },
      h('h3', {}, 'Export Zoo for Publication'),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Resolution'), this.resSelect),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Background'), this.bgSelect),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Title'), this.titleInput),
      h('div', { class: 'row' },
        h('label', { class: 'check' }, this.exportLabelsChk, ' Molecule labels'),
        h('label', { class: 'check' }, this.exportTitleChk, ' Header title'),
      ),
      h('div', { class: 'row' }, dlPngBtn, saveJsonBtn, importBtn, importFile),
      h('div', { class: 'row zoo-danger-row' }, resetBtn, clearBtn),
    );

    // Individual 3D Specimen Inspector Drawer (right side of Zoo)
    this.inspector = h('aside', { class: 'zoo-inspector hidden', 'aria-label': 'Inspect molecule' });

    const topBar = h(
      'header',
      { class: 'zoo-top' },
      h('div', { class: 'zoo-brand' }, h('h2', {}, 'MolArt Zoo'), this.countEl, closeBtn),
      h('div', { class: 'zoo-controls' }, modeSwitch, this.rotateBtn, this.labelsBtn, jumpBtn, resetViewBtn, exportToggle),
    );

    const hint = h(
      'div',
      { class: 'zoo-hint' },
      'Drag to orbit the 3D sphere · Scroll to zoom · Click any molecule to manipulate it in live 3D · Switch to Arrange to reposition specimens',
    );

    this.el = h(
      'section',
      { class: 'zoo-overlay hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'MolArt Molecular Zoo' },
      this.canvas,
      this.tooltip,
      topBar,
      this.exportPopover,
      this.inspector,
      hint,
    );

    this.bindPointerEvents();
    void this.initLoad();
  }

  /** Load persisted Zoo from localStorage, or instantaneously load the pre-built Default Zoo on GitHub. */
  async initLoad(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ZooManifest;
        if (parsed && Array.isArray(parsed.items)) {
          this.items = parsed.items;
          this.preloadThumbs();
          this.syncHeader();
          return;
        }
      }
    } catch {
      /* ignore corrupt storage and fall back to default */
    }
    await this.loadDefaultManifest();
  }

  private async loadDefaultManifest(): Promise<void> {
    try {
      const res = await fetch('zoo/default-zoo.json');
      if (!res.ok) return;
      const manifest = (await res.json()) as ZooManifest;
      if (Array.isArray(manifest.items)) {
        this.items = manifest.items;
        this.preloadThumbs();
        this.syncHeader();
      }
    } catch {
      /* offline or not yet generated */
    }
  }

  /** Reset sphere orientation, zoom, and all manually moved/resized molecules back to a clean golden-sphere layout. */
  resetLayout(): void {
    for (const item of this.items) {
      delete item.pos;
      delete item.scale;
    }
    this.yaw = 0.28;
    this.pitch = -0.10;
    this.velYaw = 0;
    this.velPitch = 0;
    this.zoom = 1.0;
    this.persist();
    this.triggerJump();
  }

  async resetToDefault(): Promise<void> {
    this.closeInspector();
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    await this.loadDefaultManifest();
    this.yaw = 0.28;
    this.pitch = -0.10;
    this.zoom = 1.0;
    this.triggerJump();
  }

  getCount(): number {
    return this.items.length;
  }

  /** Add (or update) a user's current molecule + style snapshot directly into the Zoo. */
  addItem(item: ZooItem): void {
    const existingIdx = this.items.findIndex((x) => x.name === item.name && x.style === item.style && x.representation === item.representation);
    if (existingIdx >= 0) {
      this.items[existingIdx] = { ...this.items[existingIdx], ...item };
    } else {
      // Place newly added specimens near the front of the sphere so they greet the user immediately!
      this.items.unshift(item);
    }
    this.preloadImage(item.thumb);
    this.persist();
    this.syncHeader();
  }

  isOpen(): boolean {
    return this.openState;
  }

  async open(): Promise<void> {
    await this.initLoad();
    this.openState = true;
    this.el.classList.remove('hidden');
    this.exportPopover.classList.add('hidden');
    this.resizeCanvas();
    this.triggerJump();
    this.lastFrame = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((t) => this.tick(t));
  }

  close(): void {
    this.openState = false;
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
    this.modeOrbitBtn.setAttribute('aria-pressed', String(!on));
    this.modeArrangeBtn.setAttribute('aria-pressed', String(on));
    this.canvas.style.cursor = on ? 'grab' : 'grab';
  }

  triggerJump(): void {
    this.jumpStart = performance.now();
  }

  private persist(): void {
    const payload: ZooManifest = {
      version: 1,
      title: this.titleInput.value || 'MolArt Molecular Zoo',
      items: this.items,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // If localStorage is full due to many large uploaded data URLs, strip heavy SDF payloads first
      try {
        const slim = { ...payload, items: payload.items.map((x) => ({ ...x, sdf: undefined })) };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      } catch {
        /* still keep in-memory for the session */
      }
    }
  }

  private syncHeader(): void {
    const n = this.items.length;
    this.countEl.textContent = `${n} ${n === 1 ? 'molecule' : 'molecules'}`;
    this.cb.onCountChange(n);
  }

  private preloadThumbs(): void {
    for (const item of this.items) this.preloadImage(item.thumb);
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

  private projectAll(w: number, hPx: number, now: number, forExport = false): ProjectedItem[] {
    const n = this.items.length;
    if (n === 0) return [];
    const minDim = Math.min(w, hPx);
    const sphereR = minDim * 0.325 * (forExport ? 1.0 : this.zoom);
    const cx = w * 0.5;
    const cy = hPx * (forExport ? 0.52 : 0.51);
    const camDist = 3.15;
    const focal = 2.65;
    // Scale each specimen gracefully with count so the spherical orb feels lush & publication-ready
    const baseItemPx = minDim * Math.max(0.16, Math.min(0.32, 0.84 / Math.sqrt(Math.max(3, n)))) * (forExport ? 1.0 : this.zoom);
    const tSec = now * 0.001;
    const jumpElapsed = forExport ? 10 : (now - this.jumpStart) * 0.001;

    const out: ProjectedItem[] = [];
    for (let i = 0; i < n; i++) {
      const item = this.items[i];
      const baseP = this.itemSpherePos(item, i, n);
      const rp = rotatePoint(baseP, this.yaw, this.pitch);

      // Apple Messages "Emoji Jump" staggered spring entrance (front-center pops first, rippling outward!)
      const radialDist = Math.hypot(rp[0], rp[1]);
      const delay = forExport ? 0 : Math.min(0.55, radialDist * 0.34 + i * 0.022);
      const jt = Math.max(0, Math.min(1, (jumpElapsed - delay) / 0.72));
      const spring = forExport ? 1 : emojiSpring(jt);
      const hopY = forExport || jt >= 1 ? 0 : -Math.sin(jt * Math.PI) * minDim * 0.055 * (1 - jt * 0.5);
      const jumpTilt = forExport || jt >= 1 ? 0 : Math.sin(jt * Math.PI * 2.5) * (1 - jt) * 0.24 * (i % 2 === 0 ? 1 : -1);

      const depth = camDist - rp[2];
      const persp = focal / Math.max(0.8, depth);
      const sx = cx + rp[0] * sphereR * persp;
      const sy = cy - rp[1] * sphereR * persp;

      // Subtle individual specimen breathing / gentle turntable sway when rotation is active
      const phase = i * 1.618;
      const liveWobble = !forExport && this.rotating ? Math.sin(tSec * 0.95 + phase) * 0.09 : 0;
      const liveSpin = !forExport && this.rotating ? 0.94 + 0.06 * Math.cos(tSec * 0.85 + phase) : 1.0;

      // Smooth hover spring boost
      const targetHover = !forExport && (this.hoverId === item.id || this.selectedId === item.id) ? 1 : 0;
      const curHover = this.hoverBoost.get(item.id) ?? 0;
      const nextHover = forExport ? 0 : curHover + (targetHover - curHover) * 0.18;
      if (!forExport) this.hoverBoost.set(item.id, nextHover);

      const itemScale = (item.scale ?? 1.0) * (1 + 0.14 * nextHover);
      const drawSize = baseItemPx * persp * itemScale * Math.max(0, spring);
      const depthNorm = (rp[2] + 1) * 0.5; // 0 = far back, 1 = front
      const alpha = Math.max(0.28, Math.min(1.0, (forExport ? 0.45 + 0.55 * depthNorm : 0.36 + 0.64 * depthNorm) * Math.min(1, jt * 3.5)));

      out.push({
        item,
        index: i,
        sx,
        sy,
        z: rp[2],
        drawSize,
        alpha,
        wobbleRot: liveWobble + jumpTilt,
        squashX: liveSpin,
        hopY,
      });
    }

    // Painter's sort: back-to-front so front specimens naturally overlap back specimens!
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

    // Subtle spherical orbital halo behind the molecular ball so the "orb" form feels unmistakable!
    const minDim = Math.min(w, hPx);
    const haloR = minDim * 0.375 * (opts.forExport ? 1.0 : this.zoom);
    const cx = w * 0.5;
    const cy = hPx * (opts.forExport ? 0.52 : 0.51);
    const halo = ctx.createRadialGradient(cx, cy, haloR * 0.15, cx, cy, haloR * 1.15);
    if (opts.bg === 'obsidian') {
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
      halo.addColorStop(0.75, 'rgba(180, 195, 230, 0.03)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (opts.bg === 'white') {
      halo.addColorStop(0, 'rgba(0, 0, 0, 0.032)');
      halo.addColorStop(0.72, 'rgba(0, 0, 0, 0.014)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    if (opts.bg !== 'transparent') {
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Empty state message
    if (this.items.length === 0) {
      ctx.fillStyle = opts.bg === 'obsidian' ? '#9aa0ad' : '#6e6e73';
      ctx.font = `500 ${Math.round(minDim * 0.022)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Your Molecular Zoo is empty. Click "+ Zoo" in the studio or restore Default Zoo.', cx, cy);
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
        const fSize = Math.max(10, Math.round(p.drawSize * 0.080));
        const subSize = Math.max(9, Math.round(fSize * 0.80));
        const subText = `${formatSubscripts(p.item.formula)} · ${p.item.styleLabel}`;
        ctx.font = `600 ${fSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const w1 = ctx.measureText(p.item.name).width;
        ctx.font = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        const w2 = ctx.measureText(subText).width;
        const padX = Math.max(6, fSize * 0.6);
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
        ctx.font = `600 ${fSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        ctx.fillStyle = opts.bg === 'obsidian' ? '#f5f5f7' : '#1d1d1f';
        ctx.fillText(p.item.name, p.sx, labelY);
        ctx.font = `400 ${subSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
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
      ctx.fillText(`${this.items.length} small-molecule artworks · MolArt`, Math.round(w * 0.045), Math.round(hPx * 0.062 + titlePx * 0.72));
      ctx.restore();
    }

    ctx.restore();
    return projected;
  }

  private tick(now: number): void {
    if (!this.openState) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) * 0.001));
    this.lastFrame = now;

    if (!this.draggingBall && !this.draggingItemId) {
      if (this.rotating) {
        this.yaw += dt * 0.24;
      }
      this.yaw += this.velYaw * dt;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + this.velPitch * dt));
      this.velYaw *= Math.pow(0.06, dt);
      this.velPitch *= Math.pow(0.06, dt);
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
          const sphereR = minDim * 0.30 * this.zoom;
          const curWorld = rotatePoint(this.itemSpherePos(item, idx, this.items.length), this.yaw, this.pitch);
          const nx = Math.max(-0.98, Math.min(0.98, curWorld[0] + dx / Math.max(60, sphereR)));
          const ny = Math.max(-0.98, Math.min(0.98, curWorld[1] - dy / Math.max(60, sphereR)));
          const nz = Math.sign(curWorld[2] || 1) * Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
          item.pos = norm3(invRotatePoint([nx, ny, nz], this.yaw, this.pitch));
        }
        return;
      }

      if (this.draggingBall) {
        const scale = 0.0062;
        this.yaw += dx * scale;
        this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy * scale));
        this.velYaw = dx * 0.08;
        this.velPitch = dy * 0.08;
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
      const wasDraggingItem = !!this.draggingItemId;
      this.draggingBall = false;
      this.draggingItemId = null;
      this.canvas.style.cursor = this.hoverId ? 'pointer' : 'grab';
      if (wasDraggingItem) this.persist();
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
      this.persist();
    });

    const updateAngleBtn = h('button', { type: 'button', class: 'primary', disabled: 'true' }, 'Save 3D Angle to Zoo') as HTMLButtonElement;
    updateAngleBtn.addEventListener('click', async () => {
      if (!this.inspectorRenderer) return;
      updateAngleBtn.textContent = 'Updating…';
      updateAngleBtn.disabled = true;
      try {
        const blob = await this.inspectorRenderer.exportPNG(512, 512, true);
        const dataUrl = await new Promise<string>((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result));
          fr.readAsDataURL(blob);
        });
        item.thumb = dataUrl;
        this.imgCache.delete(dataUrl);
        this.preloadImage(dataUrl);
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

    const removeBtn = h('button', { type: 'button', class: 'zoo-remove-btn' }, 'Remove');
    removeBtn.addEventListener('click', () => {
      this.items = this.items.filter((x) => x.id !== item.id);
      this.closeInspector();
      this.persist();
      this.syncHeader();
    });

    const closeInsBtn = h('button', { type: 'button', class: 'round', 'aria-label': 'Close inspector' }, '×');
    closeInsBtn.addEventListener('click', () => this.closeInspector());

    this.inspector.replaceChildren(
      h('header', {},
        h('div', {},
          h('h3', {}, item.name),
          h('div', { class: 'zoo-ins-sub' }, `${formatSubscripts(item.formula)} · ${item.mw} Da · ${item.styleLabel}`),
        ),
        closeInsBtn,
      ),
      h('div', { class: 'zoo-mini-stage' }, miniCanvas, statusLine),
      h('p', { class: 'zoo-ins-tip' }, 'Drag inside the preview to rotate this molecule in real 3D, then save its angle back to the Zoo.'),
      h('label', { class: 'zoo-field' }, h('span', {}, 'Size in Ball'), sizeRange),
      h('div', { class: 'row' }, updateAngleBtn, openStudioBtn),
      h('div', { class: 'row zoo-danger-row' }, removeBtn),
    );
    this.inspector.classList.remove('hidden');

    // Mount live WebGL2 MolartRenderer inside the mini-canvas so the user can manipulate this exact molecule in 3D!
    try {
      const mol = await this.resolveMoleculeForItem(item);
      if (this.selectedId !== item.id || !this.inspectorCanvas) return;
      const r = new MolartRenderer(miniCanvas);
      this.inspectorRenderer = r;
      r.setMolecule(mol);
      const colors = item.colors ? [hexToRgb(item.colors[0]), hexToRgb(item.colors[1])] : null;
      const validColors = colors && colors[0] && colors[1] ? ([colors[0], colors[1]] as [[number, number, number], [number, number, number]]) : null;
      r.setStyle(getStyle(item.style), {
        seed: item.seed,
        deform: 0,
        representation: item.representation,
        showHydrogens: item.showHydrogens,
        colors: validColors,
        faces: true,
        ascii: 0.5,
        art: item.artMode,
      });
      r.resetCamera();
      statusLine.classList.add('hidden');
      updateAngleBtn.disabled = false;
    } catch (err) {
      statusLine.textContent = (err as Error).message || 'Could not load 3D coordinates for live edit.';
    }
  }

  private async resolveMoleculeForItem(item: ZooItem) {
    if (item.sdf) {
      return loadMolecule(item.sdf, `${item.name}.sdf`, { id: item.name, pubchemCid: item.pubchemCid });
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
    const headerTitle = this.exportTitleChk.checked ? (this.titleInput.value.trim() || 'MolArt Molecular Zoo') : undefined;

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

    const blob = await new Promise<Blob>((res, rej) => off.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'));
    const slug = (this.titleInput.value.trim() || 'molart-zoo').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug}-${this.items.length}mol-${size}px-${bg}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.exportPopover.classList.add('hidden');
  }

  private downloadJson(): void {
    const payload: ZooManifest = {
      version: 1,
      title: this.titleInput.value.trim() || 'MolArt Molecular Zoo',
      generatedAt: new Date().toISOString().slice(0, 10),
      items: this.items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `molart-zoo-${this.items.length}mol.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  private async importJsonFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ZooManifest;
      if (!parsed || !Array.isArray(parsed.items)) throw new Error('Invalid Zoo JSON file.');
      this.items = parsed.items;
      if (parsed.title) this.titleInput.value = parsed.title;
      this.preloadThumbs();
      this.persist();
      this.syncHeader();
      this.triggerJump();
      this.exportPopover.classList.add('hidden');
    } catch {
      /* ignore invalid file */
    }
  }
}
