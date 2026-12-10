import { ArtStyle, baseInk } from '../types';

/**
 * Gummy Bear — plump, squishy, translucent fruit-candy sculpture.
 * Fuses the molecular skeleton into chubby metaball candy cushions with depth-peeled
 * syrup thickness absorption, glowing backlit edges, and wet sugar-glaze studio reflections.
 */
export const gummyStyle: ArtStyle = {
  id: 'gummy',
  label: 'Gummy Bear',
  category: 'sculptural',
  technique: 'Translucent fruit-gummy candy sculpture: plump fused metaballs with glowing backlit syrup edges, deep jelly crevices and wet sugar-glaze studio highlights.',
  mesh: 'surface',
  surface: { sigma: 0.72, iso: 0.24, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.24, irregular: 0.22, softProbe: true },
  wax: { density: 0.85, clear: 0.62, layers: 0.14, frost: 0.0, behind: 0.58, soft: 1.3, gloss: 1.15 },
  palette: {
    colors: [[0.98, 0.18, 0.26], [1.0, 0.74, 0.08]],
    presets: [
      ['Haribo Mix', '#fa2e42', '#ffbd14'],
      ['Strawberry', '#f5274e', '#ff7096'],
      ['Green Apple', '#2bd45e', '#b5f238'],
      ['Tangerine', '#ff621f', '#ffc424'],
      ['Grape Berry', '#8c2cf5', '#e843c4'],
      ['Blue Raz', '#12a4f5', '#42f2d8'],
    ],
  },
  art: {
    note: 'extra-squishy melted gummy: hyper-inflated irregular candy blobs fused into a single playful jelly pillow.',
    surface: { sigma: 0.90, iso: 0.22, spacing: 0.22, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.45, irregular: 0.58, budding: 0.35, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);
  // Smooth Gaussian-weighted colour blend between the two fruit flavours (zero voxel seams!)
  float ringW = clamp(s.across, 0.0, 1.0);
  float hetW = clamp(s.phys.w, 0.0, 1.0);
  float flavorMix = clamp(
    0.42 * ringW
    + 0.95 * hetW
    + 0.28 * (fbm2(s.canvas * 0.22 + s.seed * 1.3) - 0.5),
    0.0, 1.0
  );
  vec3 base = mix(colB, colA, sstep(0.08, 0.92, flavorMix));
  // Third juicy accent tint in deep pockets for gummy-medley richness
  vec3 deepTint = base * base * vec3(0.75, 0.48, 0.52);

  // Soft wrap subsurface lighting (light pours straight through gelatin!)
  vec3 key = normalize(KEY);
  float ndl = dot(s.n, key);
  float wrap = clamp((ndl + 1.15) / 2.15, 0.0, 1.0);
  float recess = clamp(0.45 * sstep(0.10, 0.75, near) + 0.55 * sstep(0.08, 0.65, far) + 0.35 * sstep(0.08, 0.50, wide), 0.0, 1.0);

  // Inner syrup core deepens in creases; thin grazing edges glow neon-juicy
  vec3 c = mix(deepTint, base * 1.18, wrap * (1.0 - 0.52 * recess));
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float e = 1.0 - ndv;
  vec3 backlit = mix(sqrt(base), vec3(1.0, 0.96, 0.88), 0.30);
  c = mix(c, backlit, pow(e, 1.85) * (0.66 - 0.36 * recess));

  // Curved candy-studio overhead softbox & bouncy wet-jelly clearcoat highlights
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.74, -0.20, r.x) * (1.0 - sstep(0.10, 0.48, r.x))
                * sstep(0.18, 0.52, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float rimStrip = sstep(0.42, 0.58, r.x) * (1.0 - sstep(0.76, 0.90, r.x)) * sstep(-0.32, 0.76, r.y);
  float coatFres = 0.05 + 0.95 * pow(e, 3.3);
  c = mix(c, mix(backlit, vec3(1.0, 0.99, 0.98), 0.62), coatFres * (0.48 - 0.25 * recess));

  // Subtle gummy-mold micro-dimple + crisp wet sugar-glaze reflections
  float micro = vnoise2(s.canvas * 14.0 + s.on.xy * 4.0 + s.seed);
  c *= 0.97 + 0.06 * micro;
  c += vec3(1.0, 0.99, 0.97) * (softbox * 0.56 + rimStrip * 0.32) * (1.0 - 0.48 * recess);
  c += vec3(1.0, 0.99, 0.98) * (blinn(s.n, s.v, 190.0) * 0.92 + blinn(s.n, s.v, 36.0) * 0.24) * (1.0 - 0.42 * recess);
  return c;
}`,
  ink: { ...baseInk, color: [0.68, 0.12, 0.20], color2: [0.76, 0.42, 0.05], width: 0.45, opacity: 0.12, softness: 1.4 },
};
