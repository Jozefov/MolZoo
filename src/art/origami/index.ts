import { ArtStyle, baseInk } from '../types';

/**
 * Origami — razor-creased folded paper sculpture (zero spheres or round rods!).
 * Every ring becomes a pleated paper rosette and every bond a folded diamond wing.
 */
export const origamiStyle: ArtStyle = {
  id: 'origami',
  label: 'Origami',
  category: 'sculptural',
  technique: 'Folded Japanese washi paper sculpture: pleated ring rosettes, creased diamond bond bridges and protruding paper crane wings with crisp fold lines.',
  mesh: 'abstract',
  abstract: { kind: 'origami', intensity: 1.05 },
  faceted: true,
  art: {
    note: 'dramatic paper crane burst: wide cantilevered origami wings and deep pleated folds.',
    abstract: { kind: 'origami', intensity: 1.38 },
    faceted: true,
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  // Hand-dyed Japanese washi paper stocks: warm ivory, vermilion-red, indigo, muted ochre
  vec3 cream = vec3(0.96, 0.94, 0.89);
  vec3 vermilion = vec3(0.86, 0.27, 0.20);
  vec3 indigo = vec3(0.18, 0.30, 0.54);
  vec3 ochre = vec3(0.92, 0.72, 0.30);

  float h = hash11(s.run.y * 3.7 + s.seed);
  vec3 stock;
  if (s.ss > 1.5) stock = h > 0.4 ? vermilion : indigo;
  else if (s.ss > 0.5) stock = h > 0.68 ? ochre : cream;
  else stock = h > 0.5 ? cream : mix(cream, indigo, 0.22);

  // Back side of origami paper is always white/cream!
  if (s.faceY < 0.0) stock = mix(cream, stock, 0.18);

  // Crisp flat directional lighting per folded triangle + subtle paper bounce light
  float L = clamp(dot(s.n, normalize(KEY)), 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float lit = 0.56 + 0.44 * (0.72 * L + 0.28 * sky);

  // Cotton paper fiber texture
  float fiber = fbm2(s.canvas * 6.5 + s.seed) * 0.5 + vnoise2(s.canvas * 24.0 + s.seed * 2.0) * 0.5;
  vec3 c = lin(stock) * lit * (0.94 + 0.11 * fiber);
  // Subtle crisp warm shadow on turned-away folds
  c = mix(c * vec3(0.84, 0.85, 0.92), c, sstep(0.1, 0.6, L));
  gCreaseId = mod(s.facet, 1024.0);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.22, 0.18, 0.16],
    color2: [0.30, 0.26, 0.24],
    width: 1.0,
    crease: 0.85,
    opacity: 0.68,
    softness: 0.35,
  },
};
