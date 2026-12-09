import { ArtStyle, baseInk } from '../types';

/**
 * Gnarled Driftwood & Carved Wood — real 3D wooden botanical sculpture with structure
 * growing OUT of the molecule (zero smooth-blob wallpaper):
 *   - Deeply furrowed gnarled tree-bark limbs with 3D ridges
 *   - 35-50 branching bonsai driftwood twigs & snapped wood splinters protruding outward
 *   - Exposed saw-cut timber log ends with true concentric sapwood/heartwood annual rings
 *   - Curling blond carpenter wood shavings & tiered woody bracket fungi!
 */
export const woodcutStyle: ArtStyle = {
  id: 'woodcut',
  label: 'Carved Wood',
  category: 'sculptural',
  technique: 'Gnarled 3D driftwood & timber sculpture: deeply furrowed bark limbs, protruding forked bonsai twigs, exposed saw-cut log rings, curling wood shavings and woody bracket fungi.',
  mesh: 'wood',
  wood: { limbRadius: 0.44, twigs: 42, shavings: 14, fungi: 10 },
  palette: {
    colors: [[0.52, 0.34, 0.20], [0.88, 0.74, 0.52]],
    presets: [
      ['Walnut & Sapwood', '#855733', '#e0bd85'],
      ['Japanese Hinoki', '#9e7548', '#f0d9ad'],
      ['Weathered Driftwood', '#7a6e60', '#d4c9ba'],
      ['Redwood Bark', '#6e2c1d', '#e09a68'],
      ['Shou-Sugi-Ban Char', '#2b2420', '#c79b63'],
      ['Oak & Birch', '#6b4d2e', '#f2e0be'],
    ],
  },
  art: {
    note: 'wild ancient bonsai driftwood: dense gnarled twisting branches, dramatic wood curls and shelf fungi.',
    wood: { limbRadius: 0.48, twigs: 58, shavings: 20, fungi: 15 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 barkCol = lin(uColA);
  vec3 sapCol  = lin(uColB);
  vec3 Ldir = normalize(KEY);
  float L = clamp((dot(s.n, Ldir) + 0.36) / 1.36, 0.0, 1.0);
  float rimL = clamp((dot(s.n, normalize(vec3(0.60, 0.42, -0.68))) + 0.3) / 1.3, 0.0, 1.0);
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.4);
  float ao = clamp(s.phys.x, 0.0, 1.0);
  float uVal = clamp(s.run.x, 0.0, 1.0);
  float vVal = clamp(s.across, 0.0, 1.0);

  vec3 c;
  if (s.ss > 2.5) {
    // ss = 3: Tiered Trametes turkey-tail woody shelf fungi — concentric cream/amber/espresso bands!
    float band = fract(uVal * 4.5 + 0.12 * sin(vVal * 12.0));
    vec3 rimCream = lin(vec3(0.95, 0.90, 0.78));
    vec3 midAmber = mix(barkCol, sapCol, 0.45);
    vec3 darkBand = barkCol * 0.25;
    vec3 col = mix(darkBand, midAmber, smoothstep(0.15, 0.55, band));
    col = mix(col, rimCream, smoothstep(0.76, 0.98, uVal));
    c = col * (0.42 + 0.70 * L) * (1.0 - 0.48 * ao);
  } else if (s.ss > 1.5) {
    // ss = 2: Curling blond carpenter wood-shaving ribbons — translucent pale freshly-planed timber!
    float streak = fbm2(vec2(uVal * 4.0, vVal * 18.0) + s.seed);
    vec3 col = mix(sapCol * 0.82, mix(sapCol, vec3(1.0, 0.96, 0.86), 0.35), streak);
    c = col * (0.50 + 0.62 * L);
    c = mix(c, sapCol * 1.25, fres * 0.42);
  } else if (s.ss > 0.5) {
    // ss = 1: Exposed flat saw-cut log end-grain! Concentric annual tree rings + darker heartwood center!
    float r = uVal;
    float wobble = (fbm2(vec2(vVal * 6.0, r * 4.0) + s.seed) - 0.5) * 0.08;
    float ring = smoothstep(0.15, 0.45, fract((r + wobble) * 6.5));
    vec3 heart = mix(barkCol * 0.72, sapCol * 0.85, smoothstep(0.0, 0.72, r));
    vec3 ringDark = barkCol * 0.38;
    vec3 col = mix(ringDark, mix(heart, sapCol, 0.65), 0.35 + 0.65 * ring);
    // Thin dark outer bark rim around r > 0.90
    col = mix(col, barkCol * 0.28, smoothstep(0.88, 0.98, r));
    c = col * (0.46 + 0.66 * L);
  } else {
    // ss = 0: Deeply furrowed 3D tree bark & gnarled branching driftwood twigs!
    float barkTex = fbm2(vec2(vVal * 18.0, uVal * 9.0) + s.seed);
    float fineFib = vnoise2(vec2(vVal * 32.0, uVal * 24.0) + s.seed * 2.0);
    vec3 ridgeWood = mix(barkCol * 1.15, sapCol * 0.68, 0.22 + 0.35 * barkTex);
    vec3 crevice = barkCol * 0.18;
    vec3 col = mix(ridgeWood, crevice, smoothstep(0.15, 0.85, ao) * 0.86);
    col *= 0.86 + 0.26 * fineFib;
    c = col * (0.34 + 0.78 * L + 0.16 * rimL);
    // Subtle sun-bleached silver-tan driftwood rim sheen along raised bark edges
    c = mix(c, mix(sapCol, vec3(0.85, 0.82, 0.76), 0.45), fres * 0.24 * (1.0 - ao));
  }
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.14, 0.08, 0.04],
    color2: [0.22, 0.14, 0.08],
    width: 0.42,
    opacity: 0.18,
    softness: 0.8,
  },
};
