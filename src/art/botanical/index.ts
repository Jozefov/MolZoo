import { ArtStyle, baseInk } from '../types';

/**
 * Floral Vine & Blooming Roses — delicate botanical sculpture inspired by living floral DNA/molecules:
 * Slender dark-green twisting vine stems wrapped in hundreds of curved 3D pointed leaves
 * and multi-layered blooming 3D roses with deep velvet crimson hearts and luminous blush petals.
 */
export const botanicalStyle: ArtStyle = {
  id: 'botanical',
  label: 'Floral Vine',
  category: 'sculptural',
  technique: 'Living floral vine sculpture: slender twisting botanical stems wrapped in curved 3D leaves and multi-layered blooming roses with crimson hearts and translucent blush petals.',
  mesh: 'botanical',
  botanical: { stemRadius: 0.14, leafDensity: 1.05, bloomScale: 1.05 },
  palette: {
    colors: [[0.96, 0.72, 0.78], [0.24, 0.56, 0.20]],
    presets: [
      ['Blush Rose & Ivy', '#f5b8c7', '#3d8f33'],
      ['Peony Coral & Sage', '#f5766e', '#4d8a5c'],
      ['White Camellia', '#faf3eb', '#2f6e34'],
      ['Lavender Peony', '#c99ef2', '#387d4a'],
      ['Sunlit Apricot', '#fab06e', '#4a852b'],
      ['Crimson Velvet', '#c91e3e', '#265928'],
    ],
  },
  art: {
    note: 'full botanical garden bloom: oversized lush multi-petal roses and dense trailing foliage.',
    botanical: { stemRadius: 0.15, leafDensity: 1.38, bloomScale: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 petalOuter = lin(uColA);
  vec3 leafBase   = lin(uColB);
  vec3 Ldir = normalize(KEY);
  float L = clamp((dot(s.n, Ldir) + 0.48) / 1.48, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.1);
  float ao = clamp(s.phys.x, 0.0, 1.0);
  float uVal = clamp(s.run.x, 0.0, 1.0);
  float tone = clamp(s.across, 0.0, 1.0);

  vec3 c;
  if (s.ss > 1.5) {
    // ss = 2: Multi-layered 3D blooming rose petals!
    // Deep velvety saturated rose-crimson heart -> luminous pastel blush translucent outer rim!
    vec3 heart = petalOuter * petalOuter * vec3(0.75, 0.16, 0.22) + vec3(0.08, 0.005, 0.015);
    vec3 rimCol = mix(petalOuter, vec3(1.0, 0.96, 0.97), 0.38);
    vec3 petal = mix(heart, rimCol, pow(uVal, 0.85));
    // Soft backlit subsurface translucency on delicate flower petals
    float sss = pow(1.0 - clamp(dot(s.n, Ldir), 0.0, 1.0), 2.0) * 0.35 + fres * 0.45;
    c = petal * (0.46 + 0.64 * L + 0.12 * sky) * (1.0 - 0.52 * ao);
    c = mix(c, mix(rimCol, vec3(1.0, 0.96, 0.98), 0.4), sss * 0.48 * uVal);
    c += rimCol * blinn(s.n, s.v, 24.0) * 0.10;
  } else if (s.ss > 0.5) {
    // ss = 1: Curved 3D pointed botanical leaves with fresh chartreuse-sunlit tips & soft waxy leaf sheen!
    vec3 darkLeaf = leafBase * vec3(0.38, 0.50, 0.36);
    vec3 brightLeaf = mix(leafBase * 1.45, lin(vec3(0.72, 0.90, 0.30)), 0.32 + 0.25 * tone);
    vec3 col = mix(darkLeaf, brightLeaf, pow(uVal, 0.78));
    c = col * (0.44 + 0.68 * L + 0.12 * sky) * (1.0 - 0.32 * ao);
    // Soft waxy cuticle leaf specular & sunlit backlit edge
    c += mix(brightLeaf, vec3(1.0, 0.98, 0.85), 0.45) * blinn(s.n, s.v, 42.0) * 0.16;
    c = mix(c, brightLeaf * 1.2, fres * 0.34 * uVal);
  } else {
    // ss = 0: Slender woody dark-green vine stems
    vec3 stemDark = leafBase * vec3(0.28, 0.36, 0.22);
    vec3 stemLight = leafBase * vec3(0.68, 0.82, 0.48);
    float bark = fbm2(vec2(uVal * 12.0, tone * 6.0) + s.seed);
    vec3 col = mix(stemDark, stemLight, 0.3 + 0.55 * bark);
    c = col * (0.42 + 0.68 * L);
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.14, 0.24, 0.12], color2: [0.46, 0.18, 0.26], width: 0.35, opacity: 0.12, softness: 1.0 },
};
