import * as THREE from 'three';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import type { Molecule } from '../model/molecule';
import { buildMoleculeMesh, flatten, MeshData, MoleculeMeshOptions, Representation } from '../geometry/moleculeMesh';
import { buildAbstractMesh } from '../geometry/abstractMesh';
import { buildFlowRibbon } from '../geometry/flowRibbon';
import { buildFurMesh } from '../geometry/furMesh';
import { buildCoralMesh } from '../geometry/coralMesh';
import { buildOrigamiMesh } from '../geometry/origamiMesh';
import { buildWoodMesh } from '../geometry/woodMesh';
import { buildBalloonMesh } from '../geometry/balloonMesh';
import { buildTerrariumMesh } from '../geometry/terrariumMesh';
import { buildBotanicalMesh } from '../geometry/botanicalMesh';
import { buildIceMesh } from '../geometry/iceMesh';
import { buildSlovakFolkMesh } from '../geometry/slovakFolkMesh';
import { buildCicmanyMesh } from '../geometry/cicmanyMesh';
import { buildKompotMesh } from '../geometry/kompotMesh';
import { buildBorneoMesh } from '../geometry/borneoMesh';
import { buildDimSumMesh } from '../geometry/dimsumMesh';
import { buildSpaghettiMesh } from '../geometry/spaghettiMesh';
import { buildChildrenMesh } from '../geometry/childrenMesh';
import { buildChristmasMesh, buildHalloweenMesh, buildValentineMesh, buildEasterMesh } from '../geometry/holidayMesh';
import { buildClayMesh } from '../geometry/clayMesh';
import { buildMacroLayerMesh } from '../geometry/macroArtMesh';
import { appendPainterArt } from '../geometry/painterArtMesh';
import { cubistMesh } from '../geometry/cubist';
import { meltMesh } from '../geometry/dali';
import { splatterMesh } from '../geometry/splatter';
import { appendToonProps, buildFaceAttribute, planFaces } from '../geometry/faces';
import { buildSurface, SurfaceOptions } from '../geometry/surface';
import { principalFrame, ViewFrame } from '../geometry/frame';
import type { ArtStyle } from '../art/types';
import { buildGlyphAtlas, GLYPH_ASPECT, GLYPH_RANGE } from '../art/asciifold/glyphs';
import { ASCII_FRAG, COMPOSITE_FRAG, DEPTH_FRAG, DOWNSAMPLE_FRAG, FULLSCREEN_VERT, GBUFFER_VERT, gbufferFrag } from './shaders';

export const RENDERER_VERSION = '0.1.0';

export interface SunLight { x: number; y: number; color: [number, number, number] }
export const MAX_LIGHTS = 4;

export function lightDir(x: number, y: number): [number, number, number] {
  const r = Math.hypot(x, y), f = r > 0.95 ? 0.95 / r : 1;
  const px = x * f, py = y * f;
  return [px, py, Math.sqrt(Math.max(0, 1 - px * px - py * py))];
}

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  fov: number;
}

export type MacroColorScheme = 'style' | 'ss' | 'chain' | 'plddt' | 'hydrophobicity' | 'rainbow' | 'base';

export const COLOR_SCHEME_CODE: Record<MacroColorScheme, number> = {
  style: 0,
  ss: 1,
  chain: 2,
  plddt: 3,
  hydrophobicity: 4,
  rainbow: 5,
  base: 6,
};

export interface EntityRenderConfig {
  style?: ArtStyle | null;
  representation?: Representation | null;
  colors?: [[number, number, number], [number, number, number]] | null;
  colorScheme?: MacroColorScheme | null;
  art?: boolean | null;
  visible?: boolean;
}

export interface RenderParams {
  seed: number;
  deform: number;
  representation?: Representation;
  showHydrogens?: boolean;
  colors?: [[number, number, number], [number, number, number]] | null;
  colorScheme?: MacroColorScheme;
  faces?: boolean;
  art?: boolean;
  ascii?: number | null;
  light?: SunLight[] | null;
}

export function seedFor(moleculeId: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (const ch of `${moleculeId}:${seed}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100;
}

function toGeometry(m: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  g.setAttribute('aSurf', new THREE.BufferAttribute(m.surf, 4));
  g.setAttribute('aInfo', new THREE.BufferAttribute(m.info, 4));
  g.setAttribute('aTangent', new THREE.BufferAttribute(m.tangents, 3));
  g.setAttribute('aPhys', new THREE.BufferAttribute(m.phys, 4));
  g.setAttribute('aElem', new THREE.BufferAttribute(m.elem, 4));
  const run = new Float32Array(m.vertexCount * 2);
  if (m.run) run.set(m.run.subarray(0, Math.min(m.run.length, run.length)));
  g.setAttribute('aRun', new THREE.BufferAttribute(run, 2));
  g.setAttribute('aFacet', new THREE.BufferAttribute(m.facet ?? new Float32Array(m.vertexCount), 1));
  g.setAttribute('aFace', new THREE.BufferAttribute(m.face ?? new Float32Array(m.vertexCount * 4), 4));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  return g;
}

export class MolZooRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(22, 1, 0.1, 2000);
  readonly controls: TrackballControls;
  private scene = new THREE.Scene();
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private compositeMat: THREE.RawShaderMaterial;
  private downMat: THREE.RawShaderMaterial;
  private asciiMat: THREE.RawShaderMaterial;
  private layers: {
    style: ArtStyle;
    chains: number[];
    colors: [[number, number, number], [number, number, number]] | null;
    colorScheme: MacroColorScheme;
    mesh: THREE.Mesh;
    front: THREE.RawShaderMaterial;
    depth: THREE.RawShaderMaterial;
  }[] = [];
  private chainStyles = new Map<number, ArtStyle>();
  private chainArt = new Map<number, boolean>();
  private entityConfigs = new Map<number, EntityRenderConfig>();
  private chainTex = new THREE.DataTexture(new Uint8Array(1024), 1024, 1, THREE.RedFormat, THREE.UnsignedByteType);
  private chainTintTex = new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  private geomCache = new Map<string, THREE.BufferGeometry>();
  private matCache = new Map<string, THREE.RawShaderMaterial>();
  private sunU = {
    tShadow: { value: null as THREE.Texture | null },
    uShadowMat: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) },
    uShadowTile: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) },
    uLightDir: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 0, 1)) },
    uLightCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1, 1, 1)) },
    uLightN: { value: 0 },
    uShadowOn: { value: 0 },
    uShadowTexel: { value: 1 / 2048 },
    uShadowBias: { value: 0.06 },
  };
  private sunDirs: THREE.Vector3[] = [];
  private sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  private sunTarget: THREE.WebGLRenderTarget | null = null;
  private lights(): SunLight[] { return (this.params.light ?? []).slice(0, MAX_LIGHTS); }
  private gbuf: THREE.WebGLRenderTarget | null = null;
  private peelCache = new Map<string, THREE.RawShaderMaterial>();
  private dummyTex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private comp: THREE.WebGLRenderTarget | null = null;
  molecule: Molecule | null = null;
  frame: ViewFrame | null = null;
  style: ArtStyle | null = null;
  params: RenderParams = { seed: 1, deform: 0, representation: 'auto', showHydrogens: false };
  inkOverride: Partial<import('../art/types').InkParams> = {};
  private dirty = true;
  private lastMove = -1e9;
  private windTimeU = { value: 0 };
  private animStart = performance.now();
  private reducedMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private hasWindAnimation(): boolean {
    return !this.reducedMotion && this.layers.some((l) => l.style.mesh === 'terrarium');
  }
  private interacting = false;
  private lastGoodCamera: CameraState | null = null;
  private fastOut: THREE.WebGLRenderTarget | null = null;
  private aaMean: THREE.WebGLRenderTarget | null = null;
  private aaFrame: THREE.WebGLRenderTarget | null = null;
  private aaDone = 0;
  private maskOn = false;
  private maskSS: THREE.WebGLRenderTarget | null = null;
  private aaMask: THREE.WebGLRenderTarget | null = null;
  private maskMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `precision highp float; in vec2 vUv; uniform sampler2D tSurf; out vec4 outColor;
void main(){ outColor = vec4(vec3(1.0 - step(1e-4, texture(tSurf, vUv).w)), 1.0); }`,
    uniforms: { tSurf: { value: null } },
    depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
  });
  private aaJob: { w: number; h: number; ss: number; total: number } | null = null;
  private needsRefine = false;
  quality = { fastPixels: 1.4e6, fullPixels: 4.5e6, maxSupersampledPixels: 9e6 };
  private raf = 0;
  onAfterRender: (() => void) | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.compositeMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tColor: { value: null }, tSurf: { value: null }, tNormal: { value: null },
        uTexel: { value: new THREE.Vector2() }, uPx: { value: 1 }, uSeed: { value: 0 },
        uInk: { value: new THREE.Vector3() }, uInk2: { value: new THREE.Vector3() },
        uWidth: { value: 1 }, uWidthVar: { value: 0 }, uBreaks: { value: 0 }, uDouble: { value: 0 },
        uWobble: { value: 0 }, uCrease: { value: 0 }, uCreaseAll: { value: 0 },
        uMisreg: { value: new THREE.Vector2() }, uPooling: { value: 0 }, uOpacity: { value: 1 },
        uSoft: { value: 0.6 }, uFreq: { value: 1 }, uFast: { value: 0 }, uDissolve: { value: 0 }, uDissolveW: { value: 0 },
        tPeelColor: { value: null }, tPeelSurf: { value: null }, uTrans: { value: 0 },
        tPeelNormal: { value: null }, tPeel2Color: { value: null }, tPeel2Surf: { value: null }, tPeel2Normal: { value: null },
        uGlass: { value: 0 }, uRig: { value: new THREE.Vector2(1, 0) }, uRigCol: { value: new THREE.Vector3(1, 1, 1) },
        uWax: { value: new THREE.Vector2() }, uWaxLayers: { value: 0 }, uWaxCore: { value: 0 },
        uWaxFrost: { value: 0 }, uWaxBehind: { value: 0.82 }, uWaxSoft: { value: 0 }, uWaxGloss: { value: 0 },
        uGlassDensity: { value: 0 }, uGlassDeep: { value: new THREE.Vector3(1, 1, 1) },
        uGlassRefr: { value: 0 }, uGlassThick: { value: 0.5 },
      },
      depthTest: false, depthWrite: false,
    });
    this.downMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: DOWNSAMPLE_FRAG,
      uniforms: { tSrc: { value: null }, uSrcTexel: { value: new THREE.Vector2() }, uAlpha: { value: 1 } },
      depthTest: false, depthWrite: false,
    });
    const atlas = buildGlyphAtlas();
    const glyphTex = new THREE.DataTexture(atlas.data, atlas.width, atlas.height, THREE.RedFormat, THREE.UnsignedByteType);
    glyphTex.minFilter = glyphTex.magFilter = THREE.LinearFilter;
    glyphTex.needsUpdate = true;
    this.asciiMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ASCII_FRAG,
      uniforms: {
        tSrc: { value: null }, uSrcTexel: { value: new THREE.Vector2() }, tSurf: { value: null },
        tGlyph: { value: glyphTex }, uGlyphN: { value: atlas.count }, uGlyphRange: { value: GLYPH_RANGE },
        uCell: { value: new THREE.Vector2() }, uPxCell: { value: 0 }, uBlend: { value: new THREE.Vector2() },
      },
      depthTest: false, depthWrite: false,
    });
    this.controls = new TrackballControls(this.camera, canvas);
    this.controls.rotateSpeed = 3.0;
    this.controls.zoomSpeed = 1.0;
    this.controls.panSpeed = 0.6;
    this.controls.staticMoving = true;
    this.controls.addEventListener('start', () => { this.interacting = true; this.lastMove = performance.now(); });
    this.controls.addEventListener('end', () => { this.interacting = false; this.lastMove = performance.now(); });
    this.controls.addEventListener('change', () => { this.lastMove = performance.now(); this.invalidate(); });
    canvas.addEventListener('webglcontextrestored', () => {
      this.targetSets.clear();
      this.gbuf = this.comp = this.fastOut = this.aaMean = this.aaFrame = null;
      this.aaJob = null;
      this.needsRefine = true;
      this.invalidate();
    });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => { this.controls.handleResize(); this.invalidate(); }).observe(canvas);
    }
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.controls.update();
      const cs = this.getCameraState();
      if (MolZooRenderer.validCamera(cs)) this.lastGoodCamera = cs;
      else if (this.lastGoodCamera) this.setCameraState(this.lastGoodCamera);
      else this.resetCamera();
      const now = performance.now();
      const moving = this.interacting || now - this.lastMove < 180;
      const windLive = this.hasWindAnimation();
      if (windLive) {
        this.windTimeU.value = (now - this.animStart) * 0.001;
        this.dirty = true;
      }
      if (this.dirty) {
        this.dirty = false;
        this.renderToCanvas(moving ? 'fast' : windLive ? 'anim' : 'full');
        this.needsRefine = moving && !windLive;
      } else if (this.needsRefine && !moving) {
        this.needsRefine = false;
        this.renderToCanvas('full');
      } else if (!moving && !windLive) this.refine();
    };
    loop();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.controls.dispose();
    this.renderer.dispose();
  }

  invalidate() { this.dirty = true; }

  setMolecule(m: Molecule) {
    for (const g of this.geomCache.values()) g.dispose();
    this.geomCache.clear();
    this.molecule = m;
    this.chainStyles.clear();
    this.chainArt.clear();
    this.entityConfigs.clear();
    if (m.bio) {
      // Hide waters, crystallographic buffer artifacts, and optional pockets by default until toggled ON!
      for (const e of m.bio.entities) {
        if (e.kind === 'water' || e.isBufferArtifact || e.kind === 'pocket') {
          this.entityConfigs.set(e.index, { visible: false });
        }
      }
    }
    this.frame = principalFrame(m);
    this.sunU.uShadowBias.value = Math.max(0.03, Math.min(0.18, this.frame.radius * 0.008));
    this.resetCamera();
    this.updateMesh();
  }

  setStyle(style: ArtStyle, params?: Partial<RenderParams>) {
    this.style = style;
    if (params) this.params = { ...this.params, ...params };
    this.updateMesh();
  }

  setParams(params: Partial<RenderParams>) {
    this.params = { ...this.params, ...params };
    this.updateMesh();
  }

  frameComponents(componentIds: string[]) {
    if (!this.molecule) return;
    this.resetCamera(principalFrame(this.molecule, componentIds));
  }

  resetCamera(frame?: ViewFrame) {
    const f = frame ?? this.frame;
    if (!f) return;
    const [, ay, az] = f.axes;
    const aspect = Math.min(1, this.canvasAspect());
    const fovY = THREE.MathUtils.degToRad(this.camera.fov);
    const needY = f.extent[1] * 1.12, needX = f.extent[0] * 1.12;
    const halfY = Math.max(needY, needX / aspect);
    const dist = halfY / Math.tan(fovY / 2) + f.extent[2] * 0.45;
    this.setCameraState({
      position: [f.centre[0] + az[0] * dist, f.centre[1] + az[1] * dist, f.centre[2] + az[2] * dist],
      target: f.centre,
      up: ay,
      fov: this.camera.fov,
    });
  }

  /** If the current camera is behind/edge-on to +frame.axes[2] or panned far off-center, reset cleanly to centered front. */
  ensureFrontView(minDot = 0.28) {
    const f = this.frame;
    if (!f) return;
    const tx = this.controls.target.x - f.centre[0];
    const ty = this.controls.target.y - f.centre[1];
    const tz = this.controls.target.z - f.centre[2];
    if (Math.hypot(tx, ty, tz) > f.radius * 0.22) {
      this.resetCamera();
      return;
    }
    const dx = this.camera.position.x - this.controls.target.x;
    const dy = this.camera.position.y - this.controls.target.y;
    const dz = this.camera.position.z - this.controls.target.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const az = f.axes[2];
    const cos = (dx * az[0] + dy * az[1] + dz * az[2]) / len;
    if (cos < minDot) this.resetCamera();
  }

  /** Re-center camera if a restored saved camera was panned significantly off-center. */
  ensureCentered(maxDriftRatio = 0.22) {
    const f = this.frame;
    if (!f) return;
    const tx = this.controls.target.x - f.centre[0];
    const ty = this.controls.target.y - f.centre[1];
    const tz = this.controls.target.z - f.centre[2];
    if (Math.hypot(tx, ty, tz) > f.radius * maxDriftRatio) {
      this.resetCamera();
    }
  }

  getCameraState(): CameraState {
    const p = this.camera.position, t = this.controls.target, u = this.camera.up;
    const r = (x: number) => Math.round(x * 1e4) / 1e4;
    return { position: [r(p.x), r(p.y), r(p.z)], target: [r(t.x), r(t.y), r(t.z)], up: [r(u.x), r(u.y), r(u.z)], fov: this.camera.fov };
  }

  static validCamera(c: CameraState | null | undefined): boolean {
    if (!c || !Array.isArray(c.position) || !Array.isArray(c.target) || !Array.isArray(c.up)) return false;
    const nums = [...c.position, ...c.target, ...c.up, c.fov];
    if (nums.length !== 10 || !nums.every((x) => typeof x === 'number' && Number.isFinite(x))) return false;
    const d = new THREE.Vector3(...c.position).sub(new THREE.Vector3(...c.target));
    const len = d.length(), up = new THREE.Vector3(...c.up);
    if (len < 1e-2 || len > 1e5 || up.length() < 1e-6 || c.fov < 1 || c.fov > 170) return false;
    return d.normalize().cross(up.normalize()).length() > 1e-3;
  }

  setCameraState(c: CameraState) {
    if (!MolZooRenderer.validCamera(c)) {
      this.resetCamera();
      return;
    }
    this.camera.position.set(...c.position);
    this.camera.up.set(...c.up).normalize();
    this.controls.target.set(...c.target);
    this.camera.fov = c.fov;
    this.camera.lookAt(this.controls.target);
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  private canvasAspect() {
    const w = this.canvas.clientWidth || this.canvas.width, h = this.canvas.clientHeight || this.canvas.height;
    return w / Math.max(1, h);
  }

  private geometryFor(
    style: ArtStyle,
    art = !!this.params.art,
    chains?: readonly number[],
    repOverride?: Representation | null,
  ): THREE.BufferGeometry {
    const mol = this.molecule!;
    const artDeform = art && style.art?.deform ? style.art.deform : 0;
    const deform = style.deformable ? Math.round(Math.max(this.params.deform, artDeform) * 100) / 100 : 0;
    const withFaces = !!style.faces && this.params.faces !== false;
    const artOn = art && !!style.art;
    const rep: Representation = repOverride ?? this.params.representation ?? 'auto';
    const showH = this.params.showHydrogens ?? (mol.heavyAtomCount <= 2);

    // Macromolecular dispatch (Proteins, Enzymes, DNA, RNA, Complexes & Pockets)
    if (mol.bio) {
      const targetChains = chains && chains.length > 0 ? chains : mol.bio.entities.filter((e) => e.kind !== 'water' && !e.isBufferArtifact && e.kind !== 'pocket').map((e) => e.index);
      const key = [
        'bio',
        mol.id,
        targetChains.join(','),
        style.id,
        rep,
        artOn ? 'art' : 'sci',
        showH ? 'H' : 'noH',
        withFaces ? 'f' : '',
        deform,
        this.params.seed,
      ].join('|');
      let g = this.geomCache.get(key);
      if (g) {
        this.geomCache.delete(key);
        this.geomCache.set(key, g);
        return g;
      }
      const m = buildMacroLayerMesh(mol, targetChains, style, {
        rep,
        artOn,
        showH,
        seed: this.params.seed,
        deform,
        withFaces,
        frameAxes: this.frame!.axes,
        frameCentre: this.frame!.centre,
        frameRadius: this.frame!.radius,
      });
      g = toGeometry(m);
      this.geomCache.set(key, g);
      this.trimGeometryCache(g);
      return g;
    }

    // Universal Form × Style matrix (Small Molecules):
    // - When `rep === 'auto'`, each style uses its signature form (Surface, Abstract, Flow Ribbon, or Ball & Stick)
    // - When the user explicitly picks `flow`, `blob`, `ball-stick`, `sticks`, or `spacefill`, EVERY style obeys it!
    const normRep: Representation = rep === 'ribbon' ? 'flow' : rep === 'surface' ? 'blob' : rep;
    const useSurface = normRep === 'blob' || (normRep === 'auto' && ((artOn && !!style.art?.surface) || style.mesh === 'surface'));
    const useFur = !useSurface && rep === 'auto' && (style.mesh === 'fur' || (artOn && !!style.art?.fur));
    const useCoral = !useSurface && !useFur && rep === 'auto' && (style.mesh === 'coral' || (artOn && !!style.art?.coral));
    const useOrigami = !useSurface && !useFur && !useCoral && rep === 'auto' && (style.mesh === 'origami' || (artOn && !!style.art?.origami));
    const useWood = !useSurface && !useFur && !useCoral && !useOrigami && rep === 'auto' && (style.mesh === 'wood' || (artOn && !!style.art?.wood));
    const useBalloon = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && rep === 'auto' && (style.mesh === 'balloon' || (artOn && !!style.art?.balloon));
    const useTerrarium = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && rep === 'auto' && (style.mesh === 'terrarium' || (artOn && !!style.art?.terrarium));
    const useBotanical = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && rep === 'auto' && (style.mesh === 'botanical' || (artOn && !!style.art?.botanical));
    const useIce = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && rep === 'auto' && (style.mesh === 'ice' || (artOn && !!style.art?.ice));
    const useSlovakFolk = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && rep === 'auto' && (style.mesh === 'slovakfolk' || (artOn && !!style.art?.slovakfolk));
    const useCicmany = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && rep === 'auto' && (style.mesh === 'cicmany' || (artOn && !!style.art?.cicmany));
    const useKompot = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && rep === 'auto' && (style.mesh === 'kompot' || (artOn && !!style.art?.kompot));
    const useBorneo = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && rep === 'auto' && (style.mesh === 'borneo' || (artOn && !!style.art?.borneo));
    const useDimSum = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && rep === 'auto' && (style.mesh === 'dimsum' || (artOn && !!style.art?.dimsum));
    const useSpaghetti = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && rep === 'auto' && (style.mesh === 'spaghetti' || (artOn && !!style.art?.spaghetti));
    const useChildren = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && rep === 'auto' && (style.mesh === 'children' || (artOn && !!style.art?.children));
    const useChristmas = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && rep === 'auto' && (style.mesh === 'christmas' || (artOn && !!style.art?.christmas));
    const useHalloween = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useChristmas && rep === 'auto' && (style.mesh === 'halloween' || (artOn && !!style.art?.halloween));
    const useValentine = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useChristmas && !useHalloween && rep === 'auto' && (style.mesh === 'valentine' || (artOn && !!style.art?.valentine));
    const useEaster = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useChristmas && !useHalloween && !useValentine && rep === 'auto' && (style.mesh === 'easter' || (artOn && !!style.art?.easter));
    const useClay = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useChristmas && !useHalloween && !useValentine && !useEaster && rep === 'auto' && (style.mesh === 'clay' || (artOn && !!style.art?.clay));
    const useHoliday = useChristmas || useHalloween || useValentine || useEaster || useClay;
    const useFlow = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useHoliday && (rep === 'flow' || (rep === 'auto' && ((artOn && !!style.art?.flow) || !!style.flow)));
    const useAbstract = !useSurface && !useFur && !useCoral && !useOrigami && !useWood && !useBalloon && !useTerrarium && !useBotanical && !useIce && !useSlovakFolk && !useCicmany && !useKompot && !useBorneo && !useDimSum && !useSpaghetti && !useChildren && !useHoliday && !useFlow && rep === 'auto' && ((artOn && !!style.art?.abstract) || style.mesh === 'abstract');
    const abstractOpts = artOn && style.art?.abstract ? style.art.abstract : style.abstract;
    const furOpts = artOn && style.art?.fur ? { ...(style.fur ?? {}), ...style.art.fur } : style.fur;
    const coralOpts = artOn && style.art?.coral ? { ...(style.coral ?? {}), ...style.art.coral } : style.coral;
    const origamiOpts = artOn && style.art?.origami ? { ...(style.origami ?? {}), ...style.art.origami } : style.origami;
    const woodOpts = artOn && style.art?.wood ? { ...(style.wood ?? {}), ...style.art.wood } : style.wood;
    const balloonOpts = artOn && style.art?.balloon ? { ...(style.balloon ?? {}), ...style.art.balloon } : style.balloon;
    const terrariumOpts = artOn && style.art?.terrarium ? { ...(style.terrarium ?? {}), ...style.art.terrarium } : style.terrarium;
    const botanicalOpts = artOn && style.art?.botanical ? { ...(style.botanical ?? {}), ...style.art.botanical } : style.botanical;
    const iceOpts = artOn && style.art?.ice ? { ...(style.ice ?? {}), ...style.art.ice } : style.ice;
    const slovakFolkOpts = artOn && style.art?.slovakfolk ? { ...(style.slovakfolk ?? {}), ...style.art.slovakfolk } : style.slovakfolk;
    const cicmanyOpts = artOn && style.art?.cicmany ? { ...(style.cicmany ?? {}), ...style.art.cicmany } : style.cicmany;
    const kompotOpts = artOn && style.art?.kompot ? { ...(style.kompot ?? {}), ...style.art.kompot } : style.kompot;
    const borneoOpts = artOn && style.art?.borneo ? { ...(style.borneo ?? {}), ...style.art.borneo } : style.borneo;
    const dimsumOpts = artOn && style.art?.dimsum ? { ...(style.dimsum ?? {}), ...style.art.dimsum } : style.dimsum;
    const spaghettiOpts = artOn && style.art?.spaghetti ? { ...(style.spaghetti ?? {}), ...style.art.spaghetti } : style.spaghetti;
    const childrenOpts = artOn && style.art?.children ? { ...(style.children ?? {}), ...style.art.children } : style.children;
    const christmasOpts = artOn && style.art?.christmas ? { ...(style.christmas ?? {}), ...style.art.christmas } : style.christmas;
    const halloweenOpts = artOn && style.art?.halloween ? { ...(style.halloween ?? {}), ...style.art.halloween } : style.halloween;
    const valentineOpts = artOn && style.art?.valentine ? { ...(style.valentine ?? {}), ...style.art.valentine } : style.valentine;
    const easterOpts = artOn && style.art?.easter ? { ...(style.easter ?? {}), ...style.art.easter } : style.easter;
    const clayOpts = artOn && style.art?.clay ? { ...(style.clay ?? {}), ...style.art.clay, artOn: true } : style.clay;
    const flowOpts = artOn && style.art?.flow ? { ...(style.flow ?? {}), ...style.art.flow } : style.flow;
    const defaultBlobOpts: SurfaceOptions = { sigma: 0.80, iso: 0.26, spacing: 0.21, bondBridges: true, swellHetero: 1.16, softProbe: true };
    const surfaceOpts =
      artOn && style.art?.surface
        ? style.art.surface
        : style.surface ?? defaultBlobOpts;
    const isFaceted = style.mesh === 'faceted' || !!style.faceted || (artOn && !!style.art?.faceted);
    const isSurfaceAOStyle = style.mesh === 'surface';

    const meshRep: Representation = normRep === 'auto' || normRep === 'flow' || normRep === 'blob' ? 'ball-stick' : normRep;
    const meshOpts: MoleculeMeshOptions = {
      representation: meshRep,
      showHydrogens: showH,
      frameAxes: this.frame!.axes,
      ...(style.molecule ?? {}),
      ...(artOn && style.art?.mesh ? style.art.mesh : {}),
    };

    const usePainterArt = rep === 'auto' && !!style.painterArt;
    const usesSeed = style.deformable || style.mesh === 'splatter' || usePainterArt || useAbstract || useFur || useCoral || useOrigami || useWood || useBalloon || useTerrarium || useBotanical || useIce || useSlovakFolk || useCicmany || useKompot || useBorneo || useDimSum || useSpaghetti || useChildren || useHoliday || useFlow || (useSurface && ((surfaceOpts?.irregular ?? 0) > 0 || (surfaceOpts?.budding ?? 0) > 0));
    const key = [
      style.mesh,
      useSurface ? (isSurfaceAOStyle ? 'surf' : 'surfPaint') : useFur ? 'fur' : useCoral ? 'coral' : useOrigami ? 'origami' : useWood ? 'wood' : useBalloon ? 'balloon' : useTerrarium ? 'terrarium' : useBotanical ? 'botanical' : useIce ? 'ice' : useSlovakFolk ? 'slovakfolk' : useCicmany ? 'cicmany' : useKompot ? 'kompot' : useBorneo ? 'borneo' : useDimSum ? 'dimsum' : useSpaghetti ? 'spaghetti' : useChildren ? 'children' : useChristmas ? 'christmas' : useHalloween ? 'halloween' : useValentine ? 'valentine' : useEaster ? 'easter' : useClay ? 'clay' : useFlow ? 'flow' : useAbstract ? 'abs' : meshRep,
      usePainterArt ? 'pa:' + style.painterArt : '',
      showH ? 'H' : 'noH',
      withFaces ? 'f' : '',
      isFaceted ? 'flat' : '',
      artOn ? 'art' + (style.art!.stretch ?? 1) : '',
      JSON.stringify({ ...meshOpts, frameAxes: undefined }),
      JSON.stringify(furOpts ?? {}),
      JSON.stringify(coralOpts ?? {}),
      JSON.stringify(origamiOpts ?? {}),
      JSON.stringify(woodOpts ?? {}),
      JSON.stringify(balloonOpts ?? {}),
      JSON.stringify(terrariumOpts ?? {}),
      JSON.stringify(botanicalOpts ?? {}),
      JSON.stringify(iceOpts ?? {}),
      JSON.stringify(slovakFolkOpts ?? {}),
      JSON.stringify(cicmanyOpts ?? {}),
      JSON.stringify(kompotOpts ?? {}),
      JSON.stringify(borneoOpts ?? {}),
      JSON.stringify(dimsumOpts ?? {}),
      JSON.stringify(spaghettiOpts ?? {}),
      JSON.stringify(childrenOpts ?? {}),
      JSON.stringify(christmasOpts ?? {}),
      JSON.stringify(halloweenOpts ?? {}),
      JSON.stringify(valentineOpts ?? {}),
      JSON.stringify(easterOpts ?? {}),
      JSON.stringify(clayOpts ?? {}),
      JSON.stringify(flowOpts ?? {}),
      JSON.stringify(abstractOpts ?? {}),
      JSON.stringify(surfaceOpts ?? {}),
      deform,
      usesSeed ? this.params.seed : 0,
    ].join('|');

    let g = this.geomCache.get(key);
    if (g) {
      this.geomCache.delete(key);
      this.geomCache.set(key, g);
      return g;
    }

    let m: MeshData;
    if (useSurface) {
      m = buildSurface(mol, {
        ...(surfaceOpts ?? {}),
        showHydrogens: showH,
        seed: this.params.seed,
        painterlyCoords: !isSurfaceAOStyle,
        frameAxes: this.frame!.axes,
        frameCentre: this.frame!.centre,
      });
    } else if (useFur) {
      m = buildFurMesh(mol, { ...(furOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useCoral) {
      m = buildCoralMesh(mol, { ...(coralOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useOrigami) {
      m = buildOrigamiMesh(mol, { ...(origamiOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useWood) {
      m = buildWoodMesh(mol, { ...(woodOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useBalloon) {
      m = buildBalloonMesh(mol, { ...(balloonOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useTerrarium) {
      m = buildTerrariumMesh(mol, { ...(terrariumOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useBotanical) {
      m = buildBotanicalMesh(mol, { ...(botanicalOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useIce) {
      m = buildIceMesh(mol, { ...(iceOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useSlovakFolk) {
      m = buildSlovakFolkMesh(mol, { ...(slovakFolkOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useCicmany) {
      m = buildCicmanyMesh(mol, { ...(cicmanyOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useKompot) {
      m = buildKompotMesh(mol, { ...(kompotOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useBorneo) {
      m = buildBorneoMesh(mol, { ...(borneoOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useDimSum) {
      m = buildDimSumMesh(mol, { ...(dimsumOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useSpaghetti) {
      m = buildSpaghettiMesh(mol, { ...(spaghettiOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useChildren) {
      m = buildChildrenMesh(mol, { ...(childrenOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useChristmas) {
      m = buildChristmasMesh(mol, { ...(christmasOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useHalloween) {
      m = buildHalloweenMesh(mol, { ...(halloweenOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useValentine) {
      m = buildValentineMesh(mol, { ...(valentineOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useEaster) {
      m = buildEasterMesh(mol, { ...(easterOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else if (useClay) {
      m = buildClayMesh(mol, { ...(clayOpts ?? {}), showHydrogens: showH, seed: this.params.seed, artOn, frameAxes: this.frame!.axes });
    } else if (useFlow) {
      m = buildFlowRibbon(mol, { ...(flowOpts ?? {}), showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
      if (style.faces) {
        const plan = planFaces(mol, this.frame!.axes[2], this.params.seed);
        m.face = buildFaceAttribute(m, mol, withFaces ? plan : new Set(), this.frame!.axes);
      }
    } else if (useAbstract && abstractOpts) {
      m = buildAbstractMesh(mol, { ...abstractOpts, showHydrogens: showH, seed: this.params.seed, frameAxes: this.frame!.axes });
    } else {
      let plan: ReturnType<typeof planFaces> | null = null;
      if (style.faces) {
        plan = planFaces(mol, this.frame!.axes[2], this.params.seed);
        if (withFaces) {
          meshOpts.art = { ...(meshOpts.art ?? {}), headAtoms: plan.headAtoms };
        }
      }
      m = buildMoleculeMesh(mol, meshOpts);
      if (style.faces && plan) {
        m.face = buildFaceAttribute(m, mol, withFaces ? plan : new Set(), this.frame!.axes);
        if (withFaces && rep === 'auto') {
          m = appendToonProps(m, mol, plan, this.frame!.axes);
        }
      }
    }

    // When a surface-AO style (Gummy, Silicone, Chrome, Porcelain, Coral, Clay, Velvet, Frosted, Surface)
    // is explicitly rendered in Flow / Ball & Stick / Sticks / Spacefill mode, normalize `aPhys` and `aSurf.z`
    // so its translucency, crevices, and smooth role blends look luminous and crisp on ANY 3D form!
    if (isSurfaceAOStyle && !useSurface) {
      const PH = new Float32Array(m.vertexCount * 4);
      const SU = new Float32Array(m.surf);
      for (let i = 0; i < m.vertexCount; i++) {
        const ss = m.surf[4 * i + 3];
        const hetSmooth = Math.max(0, Math.min(1, ss - 1));
        const ringSmooth = ss <= 1 ? Math.max(0, ss) : Math.max(0, 2 - ss);
        PH[4 * i] = 0.16;     // subtle near-crevice AO
        PH[4 * i + 1] = 0.14; // subtle far-crevice AO
        PH[4 * i + 2] = 0.10; // open exposure
        PH[4 * i + 3] = hetSmooth;
        SU[4 * i + 2] = ringSmooth;
      }
      m = { ...m, phys: PH, surf: SU };
    }

    if (artOn && style.art!.stretch && style.art!.stretch !== 1) {
      const up = this.frame!.axes[1], c0 = this.frame!.centre, st = style.art!.stretch;
      const P = new Float32Array(m.positions), C = new Float32Array(m.centers), N = new Float32Array(m.normals);
      for (let i = 0; i < m.vertexCount; i++) {
        for (const A of [P, C]) {
          const rx = A[3 * i] - c0[0], ry = A[3 * i + 1] - c0[1], rz = A[3 * i + 2] - c0[2];
          const d = rx * up[0] + ry * up[1] + rz * up[2];
          A[3 * i] = c0[0] + d * up[0] + (rx - d * up[0]) / st;
          A[3 * i + 1] = c0[1] + d * up[1] + (ry - d * up[1]) / st;
          A[3 * i + 2] = c0[2] + d * up[2] + (rz - d * up[2]) / st;
        }
        const dn = N[3 * i] * up[0] + N[3 * i + 1] * up[1] + N[3 * i + 2] * up[2];
        const nx = st * N[3 * i] - (st - 1) * dn * up[0];
        const ny = st * N[3 * i + 1] - (st - 1) * dn * up[1];
        const nz = st * N[3 * i + 2] - (st - 1) * dn * up[2];
        const nl = Math.hypot(nx, ny, nz) || 1;
        N[3 * i] = nx / nl; N[3 * i + 1] = ny / nl; N[3 * i + 2] = nz / nl;
      }
      m = { ...m, positions: P, centers: C, normals: N };
    }

    if (style.mesh === 'faceted' && style.deformable && deform > 0) m = cubistMesh(m, { amount: deform, seed: this.params.seed });
    if (isFaceted && !useOrigami) m = flatten(m);
    if (style.mesh === 'splatter') m = splatterMesh(m, mol, { ...(style.splatter ?? {}), seed: this.params.seed }, this.frame!.radius);
    if (style.mesh === 'melted' && deform > 0) {
      const up = this.frame!.axes[1];
      m = meltMesh(m, { amount: deform, gravity: [-up[0], -up[1], -up[2]], seed: this.params.seed, scale: this.frame!.radius });
    }
    if (usePainterArt) {
      m = appendPainterArt(m, mol, style.painterArt!, {
        seed: this.params.seed,
        art: artOn,
        radius: this.frame!.radius,
        frameAxes: this.frame!.axes,
      });
    }

    g = toGeometry(m);
    this.geomCache.set(key, g);
    this.trimGeometryCache(g);
    return g;
  }

  private static geometryBytes(g: THREE.BufferGeometry) {
    let n = g.index ? g.index.array.byteLength : 0;
    for (const a of Object.values(g.attributes)) n += (a as THREE.BufferAttribute).array.byteLength;
    return n;
  }

  private trimGeometryCache(keep: THREE.BufferGeometry) {
    const BUDGET = 160 * 1024 * 1024, MAX = 8;
    const inUse = new Set<THREE.BufferGeometry>([keep, ...this.layers.map((l) => l.mesh.geometry)]);
    let total = 0;
    for (const g of this.geomCache.values()) total += MolZooRenderer.geometryBytes(g);
    for (const [k, g] of [...this.geomCache]) {
      if (total <= BUDGET && this.geomCache.size <= MAX) break;
      if (inUse.has(g)) continue;
      total -= MolZooRenderer.geometryBytes(g);
      g.dispose();
      this.geomCache.delete(k);
    }
  }

  private materialFor(style: ArtStyle, variant = ''): THREE.RawShaderMaterial {
    let m = this.matCache.get(style.id + variant);
    if (!m) {
      m = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: GBUFFER_VERT,
        fragmentShader: gbufferFrag(style.surfaceGLSL),
        uniforms: {
          tChainGroup: { value: this.chainTex }, uGroup: { value: -1 }, uSeed: { value: 0 },
          uColA: { value: new THREE.Vector3(1, 1, 1) }, uColB: { value: new THREE.Vector3(1, 1, 1) }, uColorMode: { value: 0 },
          tChainTint: { value: this.chainTintTex }, uComplexTint: { value: 0 },
          uObjKey: { value: new THREE.Vector3(0, 1, 0) }, uKey: { value: new THREE.Vector3(-0.42, 0.62, 0.66) },
          uSun: { value: new THREE.Vector3(1, 1, 1) }, uSunAmt: { value: style.glass ? 0.3 : 1 },
          ...this.sunU,
          uFrameX: { value: new THREE.Vector3(1, 0, 0) }, uFrameY: { value: new THREE.Vector3(0, 1, 0) }, uFrameC: { value: new THREE.Vector3() },
          uTime: this.windTimeU, uWind: { value: 0 }, uWindScale: { value: 1 },
        },
        side: THREE.DoubleSide,
      });
      this.matCache.set(style.id + variant, m);
    }
    return m;
  }

  private peelMaterialFor(style: ArtStyle, front: THREE.RawShaderMaterial): THREE.RawShaderMaterial {
    let m = this.peelCache.get(style.id);
    if (!m) {
      m = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: GBUFFER_VERT,
        fragmentShader: gbufferFrag(style.surfaceGLSL, true),
        uniforms: {
          tChainGroup: { value: this.chainTex }, uGroup: { value: -1 }, uSeed: { value: 0 },
          uColA: { value: new THREE.Vector3(1, 1, 1) }, uColB: { value: new THREE.Vector3(1, 1, 1) }, uColorMode: { value: 0 },
          tChainTint: { value: this.chainTintTex }, uComplexTint: { value: 0 },
          uObjKey: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3(-0.42, 0.62, 0.66) },
          uSun: { value: new THREE.Vector3(1, 1, 1) }, uSunAmt: { value: style.glass ? 0.3 : 1 },
          ...this.sunU,
          uFrameX: { value: new THREE.Vector3() }, uFrameY: { value: new THREE.Vector3() }, uFrameC: { value: new THREE.Vector3() },
          uTime: this.windTimeU, uWind: { value: 0 }, uWindScale: { value: 1 },
          tPrev: { value: null }, uRes: { value: new THREE.Vector2() },
        },
        side: THREE.DoubleSide,
      });
      this.peelCache.set(style.id, m);
    }
    m.uniforms.uSeed.value = front.uniforms.uSeed.value;
    m.uniforms.uGroup.value = front.uniforms.uGroup.value;
    m.uniforms.uColA.value.copy(front.uniforms.uColA.value);
    m.uniforms.uColB.value.copy(front.uniforms.uColB.value);
    m.uniforms.uColorMode.value = front.uniforms.uColorMode.value;
    m.uniforms.uComplexTint.value = front.uniforms.uComplexTint.value;
    m.uniforms.uObjKey.value.copy(front.uniforms.uObjKey.value);
    m.uniforms.uKey.value.copy(front.uniforms.uKey.value);
    m.uniforms.uSun.value.copy(front.uniforms.uSun.value);
    for (const k of ['uFrameX', 'uFrameY', 'uFrameC']) m.uniforms[k].value.copy(front.uniforms[k].value);
    m.uniforms.uWind.value = front.uniforms.uWind.value;
    m.uniforms.uWindScale.value = front.uniforms.uWindScale.value;
    return m;
  }

  styleColors(): [[number, number, number], [number, number, number]] | null {
    const grp = this.groups().find((g) => g.style.palette || g.style.glass);
    const def = grp?.style.palette?.colors ?? grp?.style.glass?.colors;
    if (!def) return null;
    return this.params.colors ?? def;
  }

  setComponentStyles(assign: Record<string, ArtStyle> | null) {
    this.chainStyles.clear();
    if (assign && this.molecule) {
      for (const c of this.molecule.components) if (assign[c.id]) this.chainStyles.set(c.index, assign[c.id]);
    }
    this.updateMesh();
  }

  setComponentArt(assign: Record<string, boolean> | null) {
    this.chainArt.clear();
    if (assign && this.molecule) {
      for (const c of this.molecule.components) if (typeof assign[c.id] === 'boolean') this.chainArt.set(c.index, assign[c.id]);
    }
    this.updateMesh();
  }

  setEntityConfig(entityId: string, patch: Partial<EntityRenderConfig> | null) {
    if (!this.molecule) return;
    const comp = this.molecule.components.find((c) => c.id === entityId);
    if (!comp) return;
    if (patch === null) {
      this.entityConfigs.delete(comp.index);
    } else {
      const prev = this.entityConfigs.get(comp.index) ?? {};
      this.entityConfigs.set(comp.index, { ...prev, ...patch });
    }
    this.updateMesh();
  }

  setEntityConfigs(map: Record<string, EntityRenderConfig> | null) {
    this.entityConfigs.clear();
    if (map && this.molecule) {
      for (const c of this.molecule.components) {
        if (map[c.id]) this.entityConfigs.set(c.index, { ...map[c.id] });
      }
    }
    this.updateMesh();
  }

  getEntityConfig(entityId: string): EntityRenderConfig {
    if (!this.molecule) return {};
    const comp = this.molecule.components.find((c) => c.id === entityId);
    if (!comp) return {};
    return this.entityConfigs.get(comp.index) ?? {};
  }

  getAllEntityConfigs(): Record<string, EntityRenderConfig> {
    const out: Record<string, EntityRenderConfig> = {};
    if (!this.molecule) return out;
    for (const c of this.molecule.components) {
      const cfg = this.entityConfigs.get(c.index);
      if (cfg) out[c.id] = { ...cfg };
    }
    return out;
  }

  private groups(): {
    style: ArtStyle;
    art: boolean;
    rep: Representation | null;
    colors: [[number, number, number], [number, number, number]] | null;
    colorScheme: MacroColorScheme;
    chains: number[];
  }[] {
    if (!this.molecule || !this.style) return [];
    const main = !!this.params.art;
    const globalScheme: MacroColorScheme = this.params.colorScheme ?? 'style';
    const by = new Map<
      string,
      {
        style: ArtStyle;
        art: boolean;
        rep: Representation | null;
        colors: [[number, number, number], [number, number, number]] | null;
        colorScheme: MacroColorScheme;
        chains: number[];
      }
    >();
    for (const c of this.molecule.components) {
      const cfg = this.entityConfigs.get(c.index);
      const ent = this.molecule.bio?.entities[c.index];
      const defaultVis = ent ? ent.kind !== 'water' && !ent.isBufferArtifact && ent.kind !== 'pocket' : true;
      if ((cfg?.visible ?? defaultVis) === false) continue;
      const st = cfg?.style ?? this.chainStyles.get(c.index) ?? this.style;
      const art = (cfg?.art ?? this.chainArt.get(c.index) ?? main) && !!st.art;
      const rep = cfg?.representation ?? null;
      const colors = cfg?.colors ?? (st === this.style ? this.params.colors ?? null : null);
      const colorScheme = cfg?.colorScheme ?? globalScheme;
      const colKey = colors ? colors.flat().map((v) => v.toFixed(2)).join(',') : '';
      const key = `${st.id}|${art}|${rep ?? ''}|${colKey}|${colorScheme}`;
      if (!by.has(key)) by.set(key, { style: st, art, rep, colors, colorScheme, chains: [] });
      by.get(key)!.chains.push(c.index);
    }
    const out = [...by.values()];
    out.sort((x, y) => Number(y.style === this.style) - Number(x.style === this.style));
    return out.length
      ? out
      : [{ style: this.style, art: main && !!this.style.art, rep: null, colors: this.params.colors ?? null, colorScheme: globalScheme, chains: [] }];
  }

  private updateMesh() {
    if (!this.molecule || !this.style) return;
    for (const l of this.layers) { this.scene.remove(l.mesh); l.depth.dispose(); }
    this.layers = [];
    const groups = this.groups();
    const multi = groups.length > 1;
    const tex = this.chainTex.image.data as Uint8Array;
    tex.fill(255);
    const tintData = this.chainTintTex.image.data as Uint8Array;
    for (let i = 0; i < 256; i++) {
      tintData[4 * i] = 128;     // 0 deg hue shift
      tintData[4 * i + 1] = 128; // 1.0 value
      tintData[4 * i + 2] = 128; // 1.0 saturation
      tintData[4 * i + 3] = 0;   // identity (no tint)
    }
    const setTint = (entIdx: number, hueDeg: number, valMul: number, satMul: number, strength: number) => {
      if (entIdx < 0 || entIdx >= 256) return;
      const clampB = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
      tintData[4 * entIdx] = clampB(0.5 + hueDeg / 180);
      tintData[4 * entIdx + 1] = clampB((valMul - 0.78) / 0.44);
      tintData[4 * entIdx + 2] = clampB((satMul - 0.75) / 0.50);
      tintData[4 * entIdx + 3] = clampB(strength);
    };
    const [ax, ay, az] = this.frame!.axes;
    const lights = this.lights();
    this.sunDirs = lights.map((l) => new THREE.Vector3(...lightDir(l.x, l.y)));
    const k = lights.length ? this.sunDirs[0].toArray() : [-0.42, 0.62, 0.66];
    const sun = (lights[0]?.color ?? [1, 1, 1]).map((v) => Math.pow(v, 2.2));
    this.sunU.uLightN.value = lights.length;
    lights.forEach((l, i) => {
      this.sunU.uLightDir.value[i].copy(this.sunDirs[i]);
      this.sunU.uLightCol.value[i].set(Math.pow(l.color[0], 2.2), Math.pow(l.color[1], 2.2), Math.pow(l.color[2], 2.2));
    });

    groups.forEach((g, gi) => {
      for (const c of g.chains) if (c < tex.length) tex[c] = gi;
      const geom = this.geometryFor(g.style, g.art, g.chains, g.rep);
      const variantKey = multi ? `|L${gi}` : '';
      const mat = this.materialFor(g.style, variantKey);
      mat.uniforms.uGroup.value = multi ? gi : -1;
      mat.uniforms.uSeed.value = seedFor(this.molecule!.id, this.params.seed);
      const layerCols = g.colors ?? g.style.palette?.colors ?? g.style.glass?.colors ?? null;
      if (layerCols && (g.style.glass || g.style.palette)) {
        mat.uniforms.uColA.value.set(...layerCols[0]);
        mat.uniforms.uColB.value.set(...layerCols[1]);
      }
      mat.uniforms.uColorMode.value = COLOR_SCHEME_CODE[g.colorScheme] ?? 0;

      // Harmonious per-entity palette nuance ONLY on true multi-component complexes sharing ONE style
      // (Protein+DNA, Protein+Ligand, Antibody+Antigen). Single-modality multi-chain proteins (e.g. 1TIM)
      // and B-DNA duplexes (1BNA) keep 100% pure canonical artist/material palettes (use "By Chain" to split chains).
      const bio = this.molecule!.bio;
      const useComplexTint = !!(bio && bio.modality === 'complex' && g.colorScheme === 'style' && g.chains.length >= 2);
      mat.uniforms.uComplexTint.value = useComplexTint ? 1 : 0;
      if (useComplexTint && bio) {
        const layerEnts = g.chains.map((ci) => bio.entities[ci]).filter(Boolean);
        const hasProt = layerEnts.some((e) => e.kind === 'protein');
        const protSlots: [number, number, number, number][] = [
          [0, 1.0, 1.0, 0.0],       // Primary subunit: pure canonical style palette
          [12, 0.90, 1.03, 0.24],   // Subunit 2: gentle depth/warmth nuance without breaking gold/blue palettes
          [-14, 1.07, 1.02, 0.24],  // Subunit 3: subtle lift
          [22, 0.86, 0.98, 0.30],   // Subunit 4
          [-22, 0.96, 1.04, 0.28],  // Subunit 5
          [8, 1.08, 0.96, 0.22],    // Subunit 6
        ];
        let pIdx = 0;
        let nIdx = 0;
        let lIdx = 0;
        for (const e of layerEnts) {
          if (e.kind === 'protein') {
            const [h, v, s, str] = protSlots[pIdx % protSlots.length];
            setTint(e.index, h, v, s, str);
            pIdx++;
          } else if (e.kind === 'dna' || e.kind === 'rna') {
            if (hasProt) {
              // Nucleic acid paired with protein: distinct cool/warm harmonic band
              const h = nIdx % 2 === 0 ? -48 : -22;
              setTint(e.index, h, nIdx % 2 === 0 ? 1.04 : 0.93, 1.12, 0.56);
            } else {
              // Pure DNA/RNA duplex strands: strand 1 pure canonical, strand 2 gentle harmonic twin
              if (nIdx === 0) setTint(e.index, 0, 1.0, 1.0, 0.0);
              else setTint(e.index, 28 * (nIdx % 2 === 1 ? 1 : -1), 0.92, 1.05, 0.40);
            }
            nIdx++;
          } else if (e.kind === 'ligand' || e.kind === 'glycan') {
            // Bound drug / cofactor: distinct analogous-warm/berry accent within the style's palette so it pops in the pocket!
            setTint(e.index, lIdx % 2 === 0 ? -44 : 46, 1.10, 1.20, 0.64);
            lIdx++;
          } else if (e.kind === 'pocket') {
            setTint(e.index, 38, 1.12, 1.14, 0.50);
          } else if (e.kind === 'ion') {
            setTint(e.index, -52, 1.14, 1.16, 0.60);
          }
        }
      }

      mat.uniforms.uObjKey.value.set(
        ax[0] * k[0] + ay[0] * k[1] + az[0] * k[2],
        ax[1] * k[0] + ay[1] * k[1] + az[1] * k[2],
        ax[2] * k[0] + ay[2] * k[1] + az[2] * k[2],
      );
      mat.uniforms.uKey.value.set(k[0], k[1], k[2]);
      mat.uniforms.uSun.value.set(sun[0], sun[1], sun[2]);
      mat.uniforms.uFrameX.value.set(ax[0], ax[1], ax[2]);
      mat.uniforms.uFrameY.value.set(ay[0], ay[1], ay[2]);
      mat.uniforms.uFrameC.value.set(...this.frame!.centre);
      const isWindStyle = g.style.mesh === 'terrarium' ? 1 : 0;
      const windScale = Math.max(0.85, Math.min(3.4, (this.frame?.radius ?? 8.5) / 8.5));
      mat.uniforms.uWind.value = isWindStyle;
      mat.uniforms.uWindScale.value = windScale;
      const depth = new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: GBUFFER_VERT,
        fragmentShader: DEPTH_FRAG,
        uniforms: {
          tChainGroup: { value: this.chainTex },
          uGroup: { value: gi },
          uFrameX: mat.uniforms.uFrameX,
          uFrameY: mat.uniforms.uFrameY,
          uTime: this.windTimeU,
          uWind: mat.uniforms.uWind,
          uWindScale: mat.uniforms.uWindScale,
        },
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.layers.push({ style: g.style, chains: g.chains, colors: layerCols, colorScheme: g.colorScheme, mesh, front: mat, depth });
    });
    this.chainTex.needsUpdate = true;
    this.chainTintTex.needsUpdate = true;
    this.invalidate();
  }

  private targetSets = new Map<string, { gbuf: THREE.WebGLRenderTarget; comp: THREE.WebGLRenderTarget; peel: THREE.WebGLRenderTarget | null; peel2?: THREE.WebGLRenderTarget | null; accum?: THREE.WebGLRenderTarget | null }>();
  private ensureTargets(w: number, h: number) {
    const key = `${w}x${h}`;
    let set = this.targetSets.get(key);
    if (!set) {
      const gbuf = new THREE.WebGLRenderTarget(w, h, { count: 3, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
      gbuf.textures[0].type = THREE.HalfFloatType;
      gbuf.textures[0].minFilter = THREE.LinearFilter;
      gbuf.textures[0].magFilter = THREE.LinearFilter;
      gbuf.textures[2].type = THREE.HalfFloatType;
      const comp = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      set = { gbuf, comp, peel: null };
      this.targetSets.set(key, set);
      for (const [k, v] of this.targetSets) {
        if (this.targetSets.size <= 3) break;
        if (k === key) continue;
        v.gbuf.dispose(); v.comp.dispose(); v.peel?.dispose(); v.peel2?.dispose(); v.accum?.dispose();
        this.targetSets.delete(k);
      }
    } else {
      this.targetSets.delete(key);
      this.targetSets.set(key, set);
    }
    this.gbuf = set.gbuf;
    this.comp = set.comp;
    return set;
  }

  private releaseTargets(w: number, h: number) {
    const key = `${w}x${h}`, set = this.targetSets.get(key);
    if (!set) return;
    set.gbuf.dispose(); set.comp.dispose(); set.peel?.dispose(); set.peel2?.dispose(); set.accum?.dispose();
    this.targetSets.delete(key);
    this.gbuf = this.comp = null;
  }

  private renderPipeline(w: number, h: number, ss: number, target: THREE.WebGLRenderTarget | null, aspectFit?: number) {
    if (!this.style || !this.layers.length) return;
    const gw = w * ss, gh = h * ss;
    const set = this.ensureTargets(gw, gh);
    const cam = this.camera;
    if (this.maskOn) {
      if (!this.maskSS || this.maskSS.width !== gw || this.maskSS.height !== gh) {
        this.maskSS?.dispose();
        this.maskSS = new THREE.WebGLRenderTarget(gw, gh, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      }
      this.renderer.setRenderTarget(this.maskSS);
      this.renderer.setClearColor(0xffffff, 1);
      this.renderer.clear(true, false, false);
    }
    const savedFov = cam.fov, savedAspect = cam.aspect;
    cam.aspect = w / h;
    if (aspectFit && cam.aspect < aspectFit) {
      const t = Math.tan(THREE.MathUtils.degToRad(savedFov) / 2) * (aspectFit / cam.aspect);
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(t));
    }
    cam.updateProjectionMatrix();
    const r = this.renderer;
    const multi = this.layers.length > 1;
    const mul = (m: THREE.RawShaderMaterial, on: boolean) => {
      m.blending = on ? THREE.CustomBlending : THREE.NormalBlending;
      m.blendSrc = on ? THREE.DstColorFactor : THREE.SrcAlphaFactor;
      m.blendDst = on ? THREE.ZeroFactor : THREE.OneMinusSrcAlphaFactor;
    };
    if (multi) {
      if (!set.accum) set.accum = new THREE.WebGLRenderTarget(gw, gh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      r.setRenderTarget(set.accum);
      r.setClearColor(0xffffff, 1);
      r.clear(true, false, false);
    }

    this.sunU.uShadowOn.value = 0;
    if (this.sunDirs.length) {
      if (!this.sunTarget) {
        this.sunTarget = new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
        this.sunTarget.depthTexture = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType);
      }
      const centre = new THREE.Vector3(...this.frame!.centre);
      let radius = 1;
      for (const l of this.layers) {
        const g = l.mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        radius = Math.max(radius, g.boundingSphere!.center.distanceTo(centre) + g.boundingSphere!.radius);
      }
      cam.updateMatrixWorld();
      this.layers.forEach((l) => { l.mesh.visible = true; l.mesh.material = l.depth; });
      const per = this.sunDirs.length > 1 ? 2 : 1, tile = 2048 / per, st = this.sunTarget;
      st.scissorTest = false; st.viewport.set(0, 0, 2048, 2048);
      r.setRenderTarget(st);
      r.setClearColor(0x000000, 0);
      r.clear(true, true, true);
      const sc = this.sunCam;
      this.sunDirs.forEach((d, i) => {
        const dir = d.clone().transformDirection(cam.matrixWorld);
        sc.left = sc.bottom = -radius; sc.right = sc.top = radius; sc.near = 0.05; sc.far = 4 * radius;
        sc.position.copy(centre).addScaledVector(dir, 2 * radius);
        sc.up.copy(cam.up);
        sc.lookAt(centre);
        sc.updateProjectionMatrix(); sc.updateMatrixWorld();
        const tx = i % per, ty = Math.floor(i / per);
        st.viewport.set(tx * tile, ty * tile, tile, tile); st.scissor.set(tx * tile, ty * tile, tile, tile); st.scissorTest = true;
        r.setRenderTarget(st);
        r.render(this.scene, sc);
        this.sunU.uShadowMat.value[i].multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
        this.sunU.uShadowTile.value[i].set(tx / per, ty / per, 1 / per);
      });
      st.scissorTest = false; st.viewport.set(0, 0, 2048, 2048);
      this.sunU.tShadow.value = st.depthTexture;
      this.sunU.uShadowOn.value = 1;
    }

    const occludes = (st: ArtStyle) => !st.glass && !(st.translucency && st.translucency > 0);
    for (let li = 0; li < this.layers.length; li++) {
      const layer = this.layers[li], style = layer.style;
      const show = (own: THREE.RawShaderMaterial) => {
        this.layers.forEach((l, k) => {
          l.mesh.visible = k === li || occludes(l.style);
          l.mesh.material = k === li ? own : l.depth;
        });
      };
      show(layer.front);
      r.setRenderTarget(this.gbuf);
      r.setClearColor(0x000000, 0);
      r.clear(true, true, true);
      r.render(this.scene, cam);
      if (this.maskOn) {
        this.maskMat.uniforms.tSurf.value = this.gbuf!.textures[1];
        this.quad.material = this.maskMat;
        r.setRenderTarget(this.maskSS);
        r.render(this.quadScene, this.quadCam);
      }
      const trans = style.translucency ?? 0;
      const glass = style.glass;
      const wax = style.wax;
      const peels = glass || wax ? 2 : trans > 0 ? 1 : 0;
      if (peels > 0) {
        const mk = () => {
          const t = new THREE.WebGLRenderTarget(gw, gh, { count: 3, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
          t.textures[1].type = THREE.FloatType;
          return t;
        };
        if (!set.peel) set.peel = mk();
        if (peels > 1 && !set.peel2) set.peel2 = mk();
        const pm = this.peelMaterialFor(style, layer.front);
        pm.uniforms.uRes.value.set(gw, gh);
        show(pm);
        pm.uniforms.tPrev.value = this.gbuf!.textures[1];
        r.setRenderTarget(set.peel);
        r.clear(true, true, true);
        r.render(this.scene, cam);
        if (peels > 1) {
          pm.uniforms.tPrev.value = set.peel.textures[1];
          r.setRenderTarget(set.peel2!);
          r.clear(true, true, true);
          r.render(this.scene, cam);
        }
      }

      const ink = { ...style.ink, ...(style === this.style ? this.inkOverride : {}) };
      if (glass && layer.colors) {
        const deep = (c: number[], k: number): [number, number, number] => {
          const m = Math.min(c[0], c[1], c[2]) * 0.6;
          return [(c[0] - m) * k, (c[1] - m) * k, (c[2] - m) * k];
        };
        ink.color = deep(layer.colors[0], 0.5);
        ink.color2 = deep(layer.colors[1], 0.5);
      }
      const u = this.compositeMat.uniforms;
      u.tColor.value = this.gbuf!.textures[0];
      u.tSurf.value = this.gbuf!.textures[1];
      u.tNormal.value = this.gbuf!.textures[2];
      u.uTrans.value = trans;
      u.tPeelColor.value = peels > 0 ? set.peel!.textures[0] : this.dummyTex;
      u.tPeelSurf.value = peels > 0 ? set.peel!.textures[1] : this.dummyTex;
      u.tPeelNormal.value = peels > 0 ? set.peel!.textures[2] : this.dummyTex;
      u.tPeel2Color.value = peels > 1 ? set.peel2!.textures[0] : this.dummyTex;
      u.tPeel2Surf.value = peels > 1 ? set.peel2!.textures[1] : this.dummyTex;
      u.tPeel2Normal.value = peels > 1 ? set.peel2!.textures[2] : this.dummyTex;
      u.uWax.value.set(wax?.density ?? 0, wax?.clear ?? 0);
      u.uWaxLayers.value = wax?.layers ?? 0;
      u.uWaxCore.value = wax?.core ? 1 : 0;
      u.uWaxFrost.value = wax?.frost ?? 0;
      u.uWaxBehind.value = wax?.behind ?? 0.82;
      u.uWaxSoft.value = wax?.soft ?? 0;
      u.uWaxGloss.value = wax?.gloss ?? 0;
      u.uGlass.value = glass ? 1 : 0;
      const key = this.lights()[0], keyDir = key ? lightDir(key.x, key.y) : null;
      const rigA = keyDir && Math.hypot(keyDir[0], keyDir[1]) > 0.05 ? Math.atan2(keyDir[1], keyDir[0]) - Math.atan2(0.62, -0.42) : 0;
      const rigC = key?.color ?? [1, 1, 1];
      u.uRig.value.set(Math.cos(rigA), Math.sin(rigA));
      u.uRigCol.value.set(Math.pow(rigC[0], 2.2), Math.pow(rigC[1], 2.2), Math.pow(rigC[2], 2.2));
      u.uGlassDensity.value = glass?.density ?? 0;
      const deep = (glass && layer.colors?.[1]) || glass?.colors[1] || [1, 1, 1];
      u.uGlassDeep.value.set(Math.pow(deep[0], 2.2), Math.pow(deep[1], 2.2), Math.pow(deep[2], 2.2));
      u.uGlassRefr.value = glass?.refraction ?? 0;
      u.uGlassThick.value = 0.5;
      u.uTexel.value.set(1 / gw, 1 / gh);
      u.uPx.value = gh / 1000;
      u.uSeed.value = seedFor(this.molecule!.id, this.params.seed);
      u.uInk.value.set(...ink.color);
      u.uInk2.value.set(...ink.color2);
      u.uWidth.value = ink.width;
      u.uWidthVar.value = ink.widthVar;
      u.uBreaks.value = ink.breaks;
      u.uDouble.value = ink.double;
      u.uWobble.value = ink.wobble;
      u.uCrease.value = ink.crease;
      u.uCreaseAll.value = ink.creaseAll ? 1 : 0;
      u.uMisreg.value.set(...ink.misregister);
      u.uPooling.value = ink.pooling;
      u.uOpacity.value = ink.opacity;
      u.uSoft.value = ink.softness;
      u.uFreq.value = ink.frequency;
      u.uDissolve.value = ink.dissolve ?? 0;
      u.uDissolveW.value = ink.dissolveWidth ?? 0;

      const ascii = style.ascii;
      this.quad.material = this.compositeMat;
      r.setRenderTarget(ss > 1 || ascii || multi ? this.comp : target);
      r.render(this.quadScene, this.quadCam);

      const dest = multi ? set.accum! : target;
      if (ascii) {
        const a = this.asciiMat.uniforms;
        const direct = multi || ss === 1;
        a.tSrc.value = this.comp!.texture;
        a.uSrcTexel.value.set(direct ? 0 : 1 / gw, direct ? 0 : 1 / gh);
        a.tSurf.value = this.gbuf!.textures[1];
        a.uCell.value.set((GLYPH_ASPECT * h) / (ascii.rows * w), 1 / ascii.rows);
        a.uPxCell.value = ascii.rows / (multi ? gh : h);
        const amt = this.params.ascii;
        if (typeof amt === 'number' && Number.isFinite(amt)) {
          let x0 = 1, x1 = 0;
          const mol = this.molecule!, v = new THREE.Vector3();
          for (const atom of mol.atoms) {
            if (!atom.isHeavy && mol.heavyAtomCount > 2) continue;
            v.set(mol.coords[3 * atom.index], mol.coords[3 * atom.index + 1], mol.coords[3 * atom.index + 2]);
            const x = v.project(cam).x * 0.5 + 0.5;
            x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          }
          x0 = Math.max(0, x0); x1 = Math.min(1, x1);
          if (!(x1 > x0)) { x0 = 0; x1 = 1; }
          const from = -0.55 + Math.min(1, Math.max(0, amt)) * 1.55;
          a.uBlend.value.set(x0 + from * (x1 - x0), x0 + (from + 0.55) * (x1 - x0));
        } else a.uBlend.value.set(...ascii.blend);
        mul(this.asciiMat, multi);
        this.quad.material = this.asciiMat;
        r.setRenderTarget(dest);
        r.render(this.quadScene, this.quadCam);
      } else if (multi) {
        this.downMat.uniforms.tSrc.value = this.comp!.texture;
        this.downMat.uniforms.uSrcTexel.value.set(0, 0);
        mul(this.downMat, true);
        this.quad.material = this.downMat;
        r.setRenderTarget(dest);
        r.render(this.quadScene, this.quadCam);
        mul(this.downMat, false);
      } else if (ss > 1) {
        this.downMat.uniforms.tSrc.value = this.comp!.texture;
        this.downMat.uniforms.uSrcTexel.value.set(1 / gw, 1 / gh);
        this.quad.material = this.downMat;
        r.setRenderTarget(target);
        r.render(this.quadScene, this.quadCam);
      }
    }
    if (multi) {
      this.downMat.uniforms.tSrc.value = set.accum!.texture;
      this.downMat.uniforms.uSrcTexel.value.set(ss > 1 ? 1 / gw : 0, ss > 1 ? 1 / gh : 0);
      this.quad.material = this.downMat;
      r.setRenderTarget(target);
      r.render(this.quadScene, this.quadCam);
    }
    for (const l of this.layers) { l.mesh.visible = true; l.mesh.material = l.front; }
    cam.fov = savedFov;
    cam.aspect = savedAspect;
    cam.updateProjectionMatrix();
    r.setRenderTarget(null);
  }

  private static aaFrames(ss: number) { return ss > 1 ? 4 : 8; }

  private accumulate(i: number, w: number, h: number, ss: number, present: THREE.WebGLRenderTarget | null | false, aspectFit?: number) {
    if (!this.style || !this.layers.length) return;
    if (!this.aaMean || this.aaMean.width !== w || this.aaMean.height !== h) {
      this.aaMean?.dispose(); this.aaFrame?.dispose();
      this.aaMean = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      this.aaFrame = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    }
    const halton = (n: number, b: number) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; };
    const jx = i === 0 ? 0 : (halton(i, 2) - 0.5) / ss, jy = i === 0 ? 0 : (halton(i, 3) - 0.5) / ss;
    const cam = this.camera, r = this.renderer, d = this.downMat;
    cam.setViewOffset(w, h, jx, jy, w, h);
    this.renderPipeline(w, h, ss, this.aaFrame, aspectFit);
    cam.clearViewOffset();
    d.uniforms.tSrc.value = this.aaFrame!.texture;
    d.uniforms.uSrcTexel.value.set(0, 0);
    d.uniforms.uAlpha.value = 1 / (i + 1);
    d.transparent = true;
    this.quad.material = d;
    r.setRenderTarget(this.aaMean);
    r.render(this.quadScene, this.quadCam);
    if (this.maskOn) {
      if (!this.aaMask || this.aaMask.width !== w || this.aaMask.height !== h) {
        this.aaMask?.dispose();
        this.aaMask = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      }
      d.uniforms.tSrc.value = this.maskSS!.texture;
      d.uniforms.uSrcTexel.value.set(ss > 1 ? 1 / (w * ss) : 0, ss > 1 ? 1 / (h * ss) : 0);
      r.setRenderTarget(this.aaMask);
      r.render(this.quadScene, this.quadCam);
      d.uniforms.uSrcTexel.value.set(0, 0);
    }
    d.transparent = false;
    d.uniforms.uAlpha.value = 1;
    if (present !== false) {
      d.uniforms.tSrc.value = this.aaMean.texture;
      r.setRenderTarget(present);
      r.render(this.quadScene, this.quadCam);
    }
    r.setRenderTarget(null);
  }

  refine(): boolean {
    const j = this.aaJob;
    if (!j || this.aaDone >= j.total) return false;
    this.accumulate(this.aaDone++, j.w, j.h, j.ss, null);
    this.onAfterRender?.();
    return this.aaDone < j.total;
  }

  renderToCanvas(mode: 'fast' | 'full' | 'anim' = 'full') {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, this.canvas.clientWidth), ch = Math.max(1, this.canvas.clientHeight);
    const scale = Math.min(dpr, Math.sqrt(this.quality.fullPixels / (cw * ch)));
    const w = Math.max(1, Math.round(cw * scale));
    const h = Math.max(1, Math.round(ch * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.controls.handleResize();
    }
    const fs = Math.min(1, Math.sqrt(this.quality.fastPixels / (w * h)));
    if (mode === 'fast' || mode === 'anim') this.aaJob = null;
    if (mode === 'fast' && fs < 0.95) {
      const fw = Math.max(1, Math.round(w * fs)), fh = Math.max(1, Math.round(h * fs));
      if (!this.fastOut || this.fastOut.width !== fw || this.fastOut.height !== fh) {
        this.fastOut?.dispose();
        this.fastOut = new THREE.WebGLRenderTarget(fw, fh, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      }
      this.compositeMat.uniforms.uFast.value = 1;
      this.renderPipeline(fw, fh, 1, this.fastOut);
      this.compositeMat.uniforms.uFast.value = 0;
      this.downMat.uniforms.tSrc.value = this.fastOut.texture;
      this.downMat.uniforms.uSrcTexel.value.set(0, 0);
      this.quad.material = this.downMat;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.quadScene, this.quadCam);
    } else if (mode === 'anim') {
      this.compositeMat.uniforms.uFast.value = 0;
      this.renderPipeline(w, h, 1, null);
    } else {
      const ss = mode === 'fast' || w * h * 4 > this.quality.maxSupersampledPixels ? 1 : 2;
      if (mode === 'fast') {
        this.compositeMat.uniforms.uFast.value = 1;
        this.renderPipeline(w, h, ss, null);
        this.compositeMat.uniforms.uFast.value = 0;
      } else {
        this.aaJob = { w, h, ss, total: MolZooRenderer.aaFrames(ss) };
        this.accumulate(0, w, h, ss, null);
        this.aaDone = 1;
      }
    }
    this.onAfterRender?.();
  }

  renderPixels(width: number, height: number, transparent = false): Uint8ClampedArray {
    const max = this.renderer.capabilities.maxTextureSize;
    if (width > max || height > max) throw new Error(`Requested ${width}×${height} exceeds GPU texture limit ${max}.`);
    const ss = width * 2 <= max && height * 2 <= max && width * height <= 4.2e6 ? 2 : 1;
    const out = new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer: false });
    const aspect = Math.min(1, this.canvasAspect());
    const frames = MolZooRenderer.aaFrames(ss);
    this.maskOn = transparent;
    try {
      for (let i = 0; i < frames; i++) this.accumulate(i, width, height, ss, i === frames - 1 ? out : false, aspect);
    } finally { this.maskOn = false; }
    this.aaJob = null;
    const buf = new Uint8Array(width * height * 4);
    this.renderer.readRenderTargetPixels(out, 0, 0, width, height, buf);
    if (transparent) {
      const paper = new Uint8Array(width * height * 4);
      this.downMat.uniforms.tSrc.value = this.aaMask!.texture;
      this.quad.material = this.downMat;
      this.renderer.setRenderTarget(out);
      this.renderer.render(this.quadScene, this.quadCam);
      this.renderer.setRenderTarget(null);
      this.renderer.readRenderTargetPixels(out, 0, 0, width, height, paper);
      for (let i = 0; i < buf.length; i += 4) {
        const a = Math.max(255 - paper[i], 255 - Math.min(buf[i], buf[i + 1], buf[i + 2]));
        if (a > 0 && a < 255) for (let k = 0; k < 3; k++) buf[i + k] = Math.max(0, Math.min(255, Math.round(((buf[i + k] - (255 - a)) * 255) / a)));
        buf[i + 3] = a;
      }
      this.aaMask!.dispose(); this.maskSS?.dispose(); this.aaMask = this.maskSS = null;
    }
    out.dispose();
    const px = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      const src = (height - 1 - y) * width * 4;
      px.set(buf.subarray(src, src + width * 4), y * width * 4);
    }
    if (!transparent) for (let i = 3; i < px.length; i += 4) px[i] = 255;
    if (width * height > 4.2e6) { this.releaseTargets(width * ss, height * ss); this.aaMean?.dispose(); this.aaFrame?.dispose(); this.aaMean = this.aaFrame = null; }
    this.invalidate();
    return px;
  }

  async exportPNG(width: number, height: number, transparent = false): Promise<Blob> {
    const px = this.renderPixels(width, height, transparent);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d', { alpha: transparent })!;
    ctx.putImageData(new ImageData(px as unknown as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG encoding failed'))), 'image/png'));
  }
}
