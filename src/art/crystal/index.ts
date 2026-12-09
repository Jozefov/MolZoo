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
  glass: { colors: [[0.64, 0.36, 0.96], [0.95, 0.54, 0.82]], density: 1.25, refraction: 16 },
  palette: {
    colors: [[0.64, 0.36, 0.96], [0.95, 0.54, 0.82]],
    presets: [
      ['Amethyst & Rose', '#a35cf5', '#f28ad1'],
      ['Aquamarine', '#36d6e8', '#3c74f2'],
      ['Citrine & Amber', '#ffbc2b', '#f26a2e'],
      ['Emerald Geode', '#22cc88', '#1c85a6'],
      ['Clear Quartz', '#cfe2f5', '#8aa6d4'],
      ['Tourmaline', '#f03e88', '#22c79a'],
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
  // Each crystal prism facet gets a crisp mineral tint variation + internal growth phantom striations
  float stria = 0.5 + 0.5 * sin(s.phys.x * 4.5 + h * 12.0);
  float pick = clamp(0.25 + 0.55 * step(1.5, s.ss) + (h - 0.5) * 0.45, 0.0, 1.0);
  vec3 tint = mix(a, b, pick);
  tint = mix(tint, vec3(0.96, 0.98, 1.0), 0.18 + 0.16 * stria);
  // Subtle facet-angle brilliance
  float facing = clamp(abs(dot(s.n, s.v)), 0.0, 1.0);
  tint = mix(tint * 0.78, tint * 1.12, sstep(0.2, 0.9, facing));
  return clamp(tint, vec3(0.05), vec3(1.0));
}`,
  ink: {
    ...baseInk,
    color: [0.36, 0.22, 0.56],
    color2: [0.24, 0.34, 0.58],
    width: 0.7,
    crease: 0.95,
    opacity: 0.48,
    softness: 0.4,
  },
};
