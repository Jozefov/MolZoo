import { ArtStyle, baseInk } from '../types';

/**
 * Andy Warhol — silkscreen pop.
 * Flat, unmodulated neon inks laid in blocks: each helix half-turn alternates magenta /
 * yellow / cyan / violet, strands are solid cyan-blue, loops run in striped neon bands; colour
 * boundaries are dragged screen-print streaks (squeegee drag in ribbon coordinates); shadows
 * are a second flat violet plate with anchored halftone dots; plates slightly off-register.
 */
export const warholStyle: ArtStyle = {
  id: 'warhol',
  label: 'Warhol',
  technique: 'Pop-art silkscreen: flat neon magenta, yellow, cyan and violet blocks with halftone shadow plates and off-register screen printing.',
  mesh: 'smooth',
  molecule: { atomScale: 1.14, bondScale: 1.12, aromaticRings: true },
  flow: { width: 0.76, thickness: 0.16, flatness: 10, smooth: 0.28, taperEnds: true, faceCamera: true },
  art: {
    note: 'inflated Pop-Art screenprint: puffed chubby forms silkscreened in neon halftone blocks.',
    abstract: { kind: 'balloon', intensity: 1.05 },
  },
  surfaceGLSL: /* glsl */ `
vec3 pop(int i){
  return i == 0 ? vec3(1.0, 0.10, 0.62) : (i == 1 ? vec3(1.0, 0.90, 0.05) : (i == 2 ? vec3(0.05, 0.75, 0.95) : (i == 3 ? vec3(0.10, 0.85, 0.75) : vec3(1.0, 0.45, 0.10))));
}
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  // squeegee-dragged block boundaries: the cut position wobbles across the ribbon
  float drag = 0.0;
  // one flat ink per element (approximate element id from arc length), cyan / magenta / yellow
  float el = floor(X / 24.0) + s.chain * 31.0;   // large flat colour zones
  int i = int(mod(floor(hash11(el + s.seed) * 3.0) + (s.ss > 1.5 ? 2.0 : 0.0), 3.0));
  vec3 c = i == 0 ? vec3(0.93, 0.0, 0.55) : (i == 1 ? vec3(1.0, 0.90, 0.0) : vec3(0.0, 0.68, 0.94));
  // flat shadow plate (violet) where the ribbon faces away, filled with halftone dots
  float L = lambert(s.n);
  float graze = 1.0 - abs(dot(s.n, s.v));
  float shadow = sstep(0.16, 0.08, L * (1.0 - graze * 0.5));
  vec2 g = fract(vec2(X, Y) * 2.2) - 0.5;
  float dotR = mix(0.15, 0.45, shadow);
  float dots = step(length(g), dotR);
  vec3 plate = (c.r > 0.9 && c.g > 0.8) ? pop(0) : c * 0.6;   // yellow's shadow is a flat pink plate, never a murky mix
  c = mix(c, vec3(0.02), dots * sstep(0.7, 0.9, 1.0 - L) * 0.0);   // flat inks only
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.02, 0.02, 0.02], color2: [0.02, 0.02, 0.02], width: 1.8, widthVar: 0.3, breaks: 0.0, wobble: 1.6, misregister: [9.0, 7.0], softness: 0.4, frequency: 0.8 },
};
