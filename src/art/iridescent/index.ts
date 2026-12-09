import { ArtStyle, baseInk } from '../types';

/**
 * Soap Bubble / Iridescent Oil-Slick — giant coalescing soap-bubble clusters and thin curved
 * gossamer ring films with physical thin-film spectral interference.
 */
export const iridescentStyle: ArtStyle = {
  id: 'iridescent',
  label: 'Soap Bubble',
  category: 'sculptural',
  technique: 'Iridescent soap-bubble cluster: inflated floating spheres and thin ring films displaying thin-film spectral rainbow interference and crisp window reflections.',
  mesh: 'abstract',
  abstract: { kind: 'bubbles', intensity: 1.0 },
  glass: { colors: [[0.86, 0.94, 1.0], [0.78, 0.86, 0.98]], density: 0.22, refraction: 10 },
  art: {
    note: 'floating foam constellation: giant overlapping bubbles drifting beyond the bond skeleton.',
    abstract: { kind: 'bubbles', intensity: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
// Thin-film spectral interference approximation (cosine phase shift across R, G, B wavelengths)
vec3 thinFilm(float phase){
  return 0.55 + 0.45 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
}
vec3 shadeSurface(Surface s){
  float ndv = clamp(abs(dot(s.n, s.v)), 0.0, 1.0);
  float rim = pow(1.0 - ndv, 1.5);
  // Swirling soap-film thickness across the bubble surface
  float swirl = fbm2(s.canvas * 0.42 + s.on.xy * 1.8 + s.seed);
  float phase = 1.6 * ndv + 1.45 * swirl + 0.35 * sin(s.on.y * 4.0 + s.seed);
  vec3 rainbow = lin(thinFilm(phase));
  // Clear gossamer center, saturated prismatic rainbow bands toward the curved walls
  vec3 clearFilm = vec3(0.95, 0.97, 0.99);
  vec3 tint = mix(clearFilm, mix(vec3(0.92), rainbow, 0.85), clamp(0.28 + 0.72 * rim, 0.0, 1.0));
  return tint;
}`,
  ink: { ...baseInk, color: [0.42, 0.52, 0.72], color2: [0.68, 0.36, 0.66], width: 0.55, opacity: 0.28, softness: 0.65 },
};
