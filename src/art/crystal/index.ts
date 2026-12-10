import { ArtStyle, baseInk } from '../types';

/**
 * Quartz Crystal — jagged faceted hexagonal mineral crystal spires erupting from every atom,
 * rendered as depth-peeled translucent refractive crystal with razor-sharp facet glints.
 */
export const crystalStyle: ArtStyle = {
  id: 'crystal',
  label: 'Crystal',
  category: 'sculptural',
  technique: 'Translucent quartz crystal cluster: sharp faceted hexagonal spires erupting from the molecular scaffold with refracted internal planes and crisp facet edges.',
  mesh: 'abstract',
  abstract: { kind: 'crystal', intensity: 1.05 },
  faceted: true,
  glass: { colors: [[0.60, 0.28, 0.96], [0.95, 0.46, 0.80]], density: 1.75, refraction: 22 },
  palette: {
    colors: [[0.60, 0.28, 0.96], [0.95, 0.46, 0.80]],
    presets: [
      ['Amethyst & Rose', '#9947f5', '#f275cc'],
      ['Aquamarine', '#26cce8', '#2e66f0'],
      ['Citrine & Amber', '#ffb51f', '#f05e24'],
      ['Emerald Geode', '#19c480', '#167da3'],
      ['Clear Quartz', '#bdd8f5', '#6e94cc'],
      ['Tourmaline', '#f03482', '#1ac494'],
    ],
  },
  art: {
    note: 'wild mineral geode: oversized dramatic crystal spires bursting outward along every axis.',
    abstract: { kind: 'crystal', intensity: 1.45 },
    faceted: true,
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 a = lin(uColA), b = lin(uColB);
  float h = hash11(s.facet * 1.37 + s.seed);
  float h2 = hash11(s.facet * 3.71 + s.seed * 2.1);
  // Crisp flat-faceted mineral cleavage planes + internal crystal growth phantom striations!
  float stria = 0.5 + 0.5 * sin(s.phys.x * 8.0 + s.around * 14.0 + h * 12.0);
  float pick = clamp(0.18 + 0.62 * step(1.5, s.ss) + (h - 0.5) * 0.55, 0.0, 1.0);
  vec3 tint = mix(a, b, pick);
  // Deep jewel-like mineral core at base -> luminous icy crystal termination tip (s.around = 0..1)
  float tipGlow = smoothstep(0.55, 1.0, s.around);
  tint = mix(tint * 0.72, mix(tint, vec3(0.95, 0.97, 1.0), 0.48), tipGlow);
  // Razor-sharp facet-angle directional sparkle & specular mineral flashes!
  float ndl = max(dot(s.n, normalize(KEY)), 0.0);
  float facing = clamp(abs(dot(s.n, s.v)), 0.0, 1.0);
  float glint = blinn(s.n, s.v, 90.0) * (0.55 + 0.45 * h2) + pow(1.0 - facing, 2.8) * 0.35;
  vec3 col = tint * (0.58 + 0.56 * ndl + 0.14 * stria) + vec3(0.96, 0.98, 1.0) * glint;
  return clamp(col, vec3(0.04), vec3(1.0));
}`,
  ink: {
    ...baseInk,
    color: [0.24, 0.12, 0.44],
    color2: [0.16, 0.24, 0.50],
    width: 0.85,
    crease: 1.15,
    creaseAll: true,
    opacity: 0.62,
    softness: 0.28,
  },
};
