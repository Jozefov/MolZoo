import type { MoleculeMeshOptions } from '../geometry/moleculeMesh';

/** Ink (contour) parameters consumed by the shared screen-space composite pass. Widths are in
 *  reference pixels: 1 unit = 1/1000 of the output image height, so exports match the preview. */
export interface InkParams {
  color: [number, number, number]; // sRGB 0..1
  color2: [number, number, number]; // secondary ink, mixed along the molecule
  width: number;
  /** 0..1 relative variation of width along the molecule. */
  widthVar: number;
  /** 0..1 fraction of contour that is broken (gaps). */
  breaks: number;
  /** Probability-like strength of a second, offset contour stroke. */
  double: number;
  /** Wobble of the contour offset (reference px). */
  wobble: number;
  /** Width of crease lines between facets / planes (0 disables). */
  crease: number;
  /** Draw creases wherever the style's own plane id changes, also between coplanar planes. */
  creaseAll?: boolean;
  /** Colour misregistration offset of the wash (reference px). */
  misregister: [number, number];
  /** Darkening of the wash along its own edge (watercolour pooling). */
  pooling: number;
  opacity: number;
  /** Edge softness in reference px. */
  softness: number;
  /** Frequency of width / break variation. */
  frequency: number;
  /** 0..1: dissolve the wash near its silhouette into paper (dry / soft edges), anchored noise. */
  dissolve: number;
  /** Depth of the dissolve band in reference px. */
  dissolveWidth: number;
}

export type MeshKind = 'smooth' | 'faceted' | 'melted' | 'splatter' | 'surface';

export interface ArtStyle {
  id: string;
  label: string;
  /** One-line description of the drawing logic (shown in UI and README). */
  technique: string;
  mesh: MeshKind;
  /** Small-molecule display geometry tweaks for this style. */
  molecule?: MoleculeMeshOptions;
  /** Options for the 'surface' mesh kind (a Gaussian molecular surface). */
  surface?: import('../geometry/surface').SurfaceOptions;
  /** GLSL defining `vec3 shadeSurface(Surface s)` returning LINEAR rgb. */
  surfaceGLSL: string;
  ink: InkParams;
  /** 0..1: how strongly the surface behind shows through (multiplicative glaze, one layer). */
  translucency?: number;
  /** Tinted glass material with depth-peel absorption, refraction and studio reflections. */
  glass?: { colors: [[number, number, number], [number, number, number]]; density: number; refraction: number };
  /** ASCII text overlay replacing character cells by glyphs picked from image brightness. */
  ascii?: { rows: number; blend: [number, number] };
  /** Translucent frosted-glass / wax material resolved across three depth layers. */
  wax?: {
    density: number;
    clear: number;
    layers?: number;
    core?: boolean;
    frost?: number;
    behind?: number;
    soft?: number;
  };
  /** Options for the 'splatter' mesh kind (display-only poured paint / sketch marks). */
  splatter?: import('../geometry/splatter').SplatterOptions;
  /** Character styles (Cartoon): add expressive faces on prominent atoms. */
  faces?: { enabled: boolean };
  /** Art mode (opt-in, global switch): sculpted medallions, disc atoms, boxy facets, or stretches. Display only. */
  art?: {
    mesh?: MoleculeMeshOptions;
    /** Elongate the drawn mesh along its principal up axis (1 = unchanged). Display only. */
    stretch?: number;
    /** Minimum deformation slider value used in art mode (for deformable styles such as Dalí / Picasso). */
    deform?: number;
    /** Short description shown in the UI when art mode is active. */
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
