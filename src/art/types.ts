import type { MoleculeMeshOptions } from '../geometry/moleculeMesh';
import type { AbstractOptions } from '../geometry/abstractMesh';
import type { FlowRibbonOptions } from '../geometry/flowRibbon';
import type { FurOptions } from '../geometry/furMesh';
import type { CoralOptions } from '../geometry/coralMesh';
import type { OrigamiOptions } from '../geometry/origamiMesh';
import type { WoodOptions } from '../geometry/woodMesh';
import type { BalloonOptions } from '../geometry/balloonMesh';
import type { TerrariumOptions } from '../geometry/terrariumMesh';
import type { BotanicalOptions } from '../geometry/botanicalMesh';
import type { IceOptions } from '../geometry/iceMesh';
import type { SlovakFolkOptions } from '../geometry/slovakFolkMesh';
import type { CicmanyOptions } from '../geometry/cicmanyMesh';
import type { KompotOptions } from '../geometry/kompotMesh';
import type { BorneoOptions } from '../geometry/borneoMesh';
import type { DimSumOptions } from '../geometry/dimsumMesh';
import type { SpaghettiOptions } from '../geometry/spaghettiMesh';
import type { ChildrenOptions } from '../geometry/childrenMesh';
import type { ChristmasOptions, HalloweenOptions, ValentineOptions, EasterOptions } from '../geometry/holidayMesh';
import type { ClayOptions } from '../geometry/clayMesh';
import type { PainterArtKind } from '../geometry/painterArtMesh';

/** Ink (contour) parameters consumed by the shared screen-space composite pass. Widths are in
 *  reference pixels: 1 unit = 1/1000 of the output image height, so exports match the preview. */
export interface InkParams {
  color: [number, number, number]; // sRGB 0..1
  color2: [number, number, number]; // secondary ink, mixed along the molecule
  width: number;
  widthVar: number;
  breaks: number;
  double: number;
  wobble: number;
  crease: number;
  creaseAll?: boolean;
  misregister: [number, number];
  pooling: number;
  opacity: number;
  softness: number;
  frequency: number;
  dissolve: number;
  dissolveWidth: number;
}

export type MeshKind = 'smooth' | 'faceted' | 'melted' | 'splatter' | 'surface' | 'abstract' | 'fur' | 'coral' | 'origami' | 'wood' | 'balloon' | 'terrarium' | 'botanical' | 'ice' | 'slovakfolk' | 'cicmany' | 'kompot' | 'borneo' | 'dimsum' | 'spaghetti' | 'children' | 'christmas' | 'halloween' | 'valentine' | 'easter' | 'clay';

export interface PaletteConfig {
  /** Default two sRGB colours (0..1) passed to `uColA` and `uColB`. */
  colors: [[number, number, number], [number, number, number]];
  /** Named swatch presets: [label, hexA, hexB]. */
  presets: [string, string, string][];
}

export interface ArtStyle {
  id: string;
  label: string;
  /** Optional category tag for UI grouping/tooltip. */
  category?: 'sculptural' | 'artist' | 'scientific';
  /** One-line description of the drawing logic (shown in UI and README). */
  technique: string;
  /** Optional editorial / conservation statement displayed as a quiet gallery caption when this style is active. */
  statement?: { title: string; body: string };
  mesh: MeshKind;
  /** Small-molecule display geometry tweaks for this style. */
  molecule?: MoleculeMeshOptions;
  /** Continuous Flow-Ribbon options (when present, used by default in Auto mode for seamless brushstroke flow). */
  flow?: FlowRibbonOptions;
  /** Abstract sculptural mesh options (for `mesh: 'abstract'`). */
  abstract?: AbstractOptions;
  /** Real 3D groomed fur options (for `mesh: 'fur'`). */
  fur?: FurOptions;
  /** Real 3D living coral reef ecosystem options (for `mesh: 'coral'`). */
  coral?: CoralOptions;
  /** Real 3D folded Japanese kami origami options (for `mesh: 'origami'`). */
  origami?: OrigamiOptions;
  /** Real 3D chisel-carved timber options (for `mesh: 'wood'`). */
  wood?: WoodOptions;
  /** Real 3D twisted Jeff Koons balloon options (for `mesh: 'balloon'`). */
  balloon?: BalloonOptions;
  /** Real 3D overgrown forest moss, stumps, mushrooms, flowers & butterfly options (for `mesh: 'terrarium'`). */
  terrarium?: TerrariumOptions;
  /** Real 3D botanical vine, leaves & multi-petal blooming roses options (for `mesh: 'botanical'`). */
  botanical?: BotanicalOptions;
  /** Real 3D frozen glacier ice, icicles, snowflakes & hoarfrost options (for `mesh: 'ice'`). */
  ice?: IceOptions;
  /** Real 3D Slovak polychrome folk floral ornament options (for `mesh: 'slovakfolk'`). */
  slovakfolk?: SlovakFolkOptions;
  /** Real 3D Čičmany architectural timber & geometric ornament options (for `mesh: 'cicmany'`). */
  cicmany?: CicmanyOptions;
  /** Real 3D Slavic homemade kompót glass jars, crimped red-and-gold lids & cherries (for `mesh: 'kompot'`). */
  kompot?: KompotOptions;
  /** Conservation statement: burned Malaysian rainforest canopy with clinging sad orangutan (for `mesh: 'borneo'`). */
  borneo?: BorneoOptions;
  /** Cantonese dim sum bamboo steamers per chemical ring (for `mesh: 'dimsum'`). */
  dimsum?: DimSumOptions;
  /** Italian spaghetti, meatballs, dripping marinara sauce & basil (for `mesh: 'spaghetti'`). */
  spaghetti?: SpaghettiOptions;
  /** Hand-drawn colored-pencil and marker children's drawing illustration (for `mesh: 'children'`). */
  children?: ChildrenOptions;
  /** Festive Christmas 3D pine garland, baubles, candy canes, fairy lights & golden star (for `mesh: 'christmas'`). */
  christmas?: ChristmasOptions;
  /** Spooky Halloween 3D deadwood, glowing Jack-o'-Lanterns, bats, cobwebs & witch hat (for `mesh: 'halloween'`). */
  halloween?: HalloweenOptions;
  /** Romantic Valentine 3D plush hearts, satin ribbons, velvet roses, pearls & Cupid arrow (for `mesh: 'valentine'`). */
  valentine?: ValentineOptions;
  /** Spring Easter 3D willow wicker, painted pastel Easter eggs, daisies & plush bunny ears (for `mesh: 'easter'`). */
  easter?: EasterOptions;
  /** Hand-sculpted modeling clay coils, medallions & real 3D human thumbprint scoops (for `mesh: 'clay'`). */
  clay?: ClayOptions;
  /** Fine-art 3D appended sculpture elements activated in `Auto` mode (Dalí watches, Van Gogh starry swirls, Hokusai waves, etc.). */
  painterArt?: PainterArtKind;
  /** Force crisp flat per-triangle normals + facet IDs (e.g. Crystal, Origami). */
  faceted?: boolean;
  /** Options for the 'surface' mesh kind (a Gaussian molecular surface / metaball body). */
  surface?: import('../geometry/surface').SurfaceOptions;
  /** GLSL defining `vec3 shadeSurface(Surface s)` returning LINEAR rgb. */
  surfaceGLSL: string;
  ink: InkParams;
  /** 0..1: how strongly the surface behind shows through (multiplicative glaze, one layer). */
  translucency?: number;
  /** User-selectable colour/flavor palette (passed to `uColA`, `uColB`). */
  palette?: PaletteConfig;
  /** Tinted glass material with depth-peel absorption, refraction and studio reflections. */
  glass?: { colors: [[number, number, number], [number, number, number]]; density: number; refraction: number };
  /** ASCII text overlay replacing character cells by glyphs picked from image brightness. */
  ascii?: { rows: number; blend: [number, number] };
  /** Translucent frosted-glass / gummy / silicone material resolved across three depth layers. */
  wax?: {
    density: number;
    clear: number;
    layers?: number;
    core?: boolean;
    frost?: number;
    behind?: number;
    soft?: number;
    /** 0..1 wet studio candy/glaze specular sheen layered on top of translucent body (Gummy Bear!). */
    gloss?: number;
  };
  /** Options for the 'splatter' mesh kind (display-only poured paint / sketch marks). */
  splatter?: import('../geometry/splatter').SplatterOptions;
  /** Character styles (Cartoon): add expressive faces on prominent atoms. */
  faces?: { enabled: boolean };
  /** Art mode (opt-in, global switch): bold abstract sculptural reshaping. Display only. */
  art?: {
    mesh?: MoleculeMeshOptions;
    flow?: FlowRibbonOptions;
    abstract?: AbstractOptions;
    fur?: FurOptions;
    coral?: CoralOptions;
    origami?: OrigamiOptions;
    wood?: WoodOptions;
    balloon?: BalloonOptions;
    terrarium?: TerrariumOptions;
    botanical?: BotanicalOptions;
    ice?: IceOptions;
    slovakfolk?: SlovakFolkOptions;
    cicmany?: CicmanyOptions;
    kompot?: KompotOptions;
    borneo?: BorneoOptions;
    dimsum?: DimSumOptions;
    spaghetti?: SpaghettiOptions;
    children?: ChildrenOptions;
    christmas?: ChristmasOptions;
    halloween?: HalloweenOptions;
    valentine?: ValentineOptions;
    easter?: EasterOptions;
    clay?: ClayOptions;
    surface?: import('../geometry/surface').SurfaceOptions;
    faceted?: boolean;
    stretch?: number;
    deform?: number;
    note: string;
  };
  /** True if the style supports opt-in artistic deformation (Dalí melt, Picasso viewpoints). */
  deformable?: boolean;
  deformLabel?: string;
  deformHint?: string;
}

export const baseInk: InkParams = {
  color: [0.12, 0.1, 0.09],
  color2: [0.12, 0.1, 0.09],
  width: 1.5,
  widthVar: 0,
  breaks: 0,
  double: 0,
  wobble: 0,
  crease: 0,
  misregister: [0, 0],
  pooling: 0,
  opacity: 0.92,
  softness: 0.6,
  frequency: 1.0,
  dissolve: 0,
  dissolveWidth: 0,
};
