import { ArtStyle, baseInk } from '../types';

/**
 * Bioluminescent Velvet / Neon Plush — dark lush deep-velvet cores exploding into
 * glowing peach-fuzz / neon microfiber halos along every grazing silhouette edge!
 */
export const velvetStyle: ArtStyle = {
  id: 'velvet',
  label: 'Velvet Fuzz',
  category: 'sculptural',
  technique: 'Bioluminescent plush velvet sculpture: puffy irregular organic clusters with deep nocturnal cores, glowing inverted-Fresnel peach-fuzz halos and fine microfiber nap.',
  mesh: 'surface',
  surface: { sigma: 0.74, iso: 0.24, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, budding: 0.58, irregular: 0.42, swellHetero: 1.24, softProbe: true },
  palette: {
    colors: [[0.14, 0.07, 0.28], [0.24, 0.96, 0.76]],
    presets: [
      ['Plum & Neon Mint', '#241247', '#3df5c2'],
      ['Indigo & Orchid', '#161b4d', '#ff5ce8'],
      ['Forest & Lime', '#0e2e24', '#b8ff42'],
      ['Burgundy & Peach', '#420d22', '#ffad85'],
      ['Midnight & Gold', '#11162b', '#ffd147'],
      ['Espresso & Cream', '#2b1b14', '#f5dec4'],
    ],
  },
  art: {
    note: 'fluffy moss cloud: extra-tufted irregular organic clusters glowing with bioluminescent fuzz.',
    surface: { sigma: 0.68, iso: 0.20, spacing: 0.20, maxPoints: 2.4e6, bondBridges: true, budding: 0.92, irregular: 0.68, swellHetero: 1.38, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y;
  vec3 core = lin(uColA);
  vec3 fuzz = lin(uColB);

  // Microfiber plush nap texture (fine directional velvet hairs)
  float nap = vnoise2(s.canvas * 28.0 + s.on.xy * 9.0 + s.seed);
  float tuft = fbm2(s.canvas * 4.5 + s.on.yz * 2.5 + s.seed * 1.7);

  // Signature velvet / bioluminescent fuzz optics: dark saturated core facing camera, luminous fuzz at grazing angles!
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float sheen = pow(1.0 - ndv, 1.75);
  float superRim = pow(1.0 - ndv, 3.6);
  float L = halfLambert(s.n);
  float ao = clamp(0.45 * sstep(0.10, 0.72, near) + 0.55 * sstep(0.08, 0.62, far), 0.0, 1.0);

  // Smooth glowing bioluminescent accent around heteroatom clusters (zero hard borders!)
  float boost = sstep(0.20, 0.82, s.phys.w) * 0.34;
  vec3 c = mix(core * (0.45 + 0.75 * L), fuzz * 1.15, clamp((sheen * 0.92 + boost) * (1.0 - 0.45 * ao), 0.0, 1.0));
  c = mix(c, mix(fuzz, vec3(1.0), 0.45), superRim * 0.68 * (1.0 - 0.5 * ao));
  c *= 0.86 + 0.26 * nap * (0.5 + 0.5 * tuft);
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.10, 0.26], color2: [0.10, 0.36, 0.32], width: 0.6, opacity: 0.16, softness: 1.2 },
};
