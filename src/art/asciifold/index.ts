import { ArtStyle, baseInk } from '../types';

/**
 * ASCII Fold — the protein as coloured text that dissolves into a cartoon ribbon.
 * An homage to ascii-fold by Maxim Tsenkov (https://github.com/mitsenkov/ascii-fold, MIT): the idea, the
 * character ramp, the secondary-structure palette and the left-to-right dithered hand-over follow that
 * project; the implementation here is MolZoo's own (no code was copied). The ribbon is drawn by the normal
 * pipeline; a final pass then lays a character grid over the image, picks a character per cell from the
 * ribbon's brightness under it, and hands cells to text or ribbon with a fixed per-cell dither.
 * The grid is tied to the picture, not to the protein: characters change as the structure turns.
 */
export const asciiFoldStyle: ArtStyle = {
  id: 'asciifold',
  label: 'ASCII',
  technique: 'Coloured ASCII text (ramp .,:;-=+*x#%@) chosen per character cell from the molecule shading, dissolving left to right into flat-shaded atoms and bonds.',
  mesh: 'smooth',
  molecule: { atomScale: 1.05, bondScale: 1.05, aromaticRings: true },
  ascii: { rows: 64, blend: [0.225, 0.775] },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 cpk = lin(s.elem.rgb);
  vec3 ringTint = lin(vec3(0.22, 0.28, 0.42));
  vec3 base = (s.ss > 0.5 && s.ss < 1.5) ? mix(cpk, ringTint, 0.45) : cpk;
  float d = abs(dot(s.n, normalize(vec3(-0.35, 0.55, 0.75))));
  float lit = 0.25 + 0.75 * d;
  return base * (0.5 + 0.5 * lit) + (vec3(1.0) - base) * 0.28 * d * d * d;
}`,
  ink: { ...baseInk, width: 0.7, color: [0.25, 0.16, 0.12], color2: [0.25, 0.16, 0.12], opacity: 0.45 },
};
