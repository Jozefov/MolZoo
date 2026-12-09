import { ArtStyle, baseInk } from '../types';

/**
 * Glossy Apple Silicone — ultra-slippery, wet-gloss clearcoat liquid-silicone sculpture:
 * Seamless fillet-blended cushions with juicy subsurface translucency, crisp overhead Apple
 * studio softbox reflections, razor-sharp wet clearcoat speculars, and vivid elastomer hues.
 */
export const siliconeStyle: ArtStyle = {
  id: 'silicone',
  label: 'Silicone',
  category: 'sculptural',
  technique: 'Slippery wet-gloss Apple silicone: seamless pillowed elastomer cushions with juicy translucent depth, overhead studio softbox reflections and razor-sharp clearcoat highlights.',
  mesh: 'surface',
  surface: { sigma: 0.86, iso: 0.27, spacing: 0.19, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.14, irregular: 0.06, softProbe: true },
  wax: { density: 1.02, clear: 0.60, layers: 0.0, frost: 0.12, behind: 0.28, soft: 1.2, gloss: 0.96 },
  palette: {
    colors: [[0.98, 0.44, 0.36], [0.98, 0.78, 0.72]],
    presets: [
      ['Coral Gloss', '#fa705c', '#fac7b8'],
      ['Aqua Liquid', '#1fc4eb', '#b8f0ff'],
      ['Lavender Jelly', '#9b72f2', '#e4d6ff'],
      ['Obsidian Piano', '#1c1f26', '#4a5263'],
      ['Matcha Glaze', '#56c27c', '#cff5dc'],
      ['Citrus Pop', '#ff991f', '#ffe39e'],
    ],
  },
  art: {
    note: 'inflated wet-gloss sculpture: hyper-smooth slippery liquid-silicone cushions merging seamlessly.',
    surface: { sigma: 1.12, iso: 0.30, spacing: 0.21, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.32, irregular: 0.22, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);

  // Seamless airbrushed two-tone elastomer blend from smooth Gaussian heteroatom & ring weights
  float ringW = clamp(s.across, 0.0, 1.0);
  float hetW  = clamp(s.phys.w, 0.0, 1.0);
  float tone  = clamp(0.14 + 0.80 * hetW + 0.28 * ringW, 0.0, 1.0);
  vec3 base   = mix(colB, colA, sstep(0.08, 0.92, tone));

  // Juicy subsurface-lit elastomer core with rich saturated depth inside valleys
  float L = clamp((dot(s.n, normalize(KEY)) + 0.55) / 1.55, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float ao = clamp(0.35 * sstep(0.10, 0.72, near) + 0.45 * sstep(0.08, 0.62, far) + 0.35 * sstep(0.06, 0.45, wide), 0.0, 1.0);
  vec3 deep = base * base * 0.58;
  vec3 c = mix(deep, base * 1.12, (0.58 * L + 0.42 * sky) * (1.0 - 0.58 * ao));

  // Slippery wet clearcoat studio reflection (overhead Apple softbox + side rim strip!)
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.75, -0.22, r.x) * (1.0 - sstep(0.08, 0.45, r.x))
                * sstep(0.20, 0.52, r.y) * (1.0 - sstep(0.82, 0.98, r.y));
  float rimStrip = sstep(0.42, 0.56, r.x) * (1.0 - sstep(0.76, 0.88, r.x)) * sstep(-0.35, 0.75, r.y);
  float horizon = smoothstep(-0.2, 0.65, r.y);

  // Schlick Fresnel clearcoat reflectivity (high specular at grazing angles = ultra-slippery look!)
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float fres = 0.06 + 0.94 * pow(1.0 - ndv, 3.2);

  // Layer crisp clearcoat reflections cleanly over the juicy tinted elastomer body
  vec3 coatRefl = mix(base * 1.25 + vec3(0.08), vec3(1.0, 0.99, 0.98), 0.78);
  c = mix(c, coatRefl * (0.65 + 0.45 * horizon), fres * (0.72 - 0.35 * ao));
  c += vec3(1.0, 0.99, 0.98) * (softbox * 0.76 + rimStrip * 0.44) * (1.0 - 0.5 * ao);
  // Razor-sharp wet clearcoat pinpoint + silky broad glaze highlight
  c += vec3(1.0) * (blinn(s.n, s.v, 220.0) * 1.15 + blinn(s.n, s.v, 36.0) * 0.28) * (1.0 - 0.45 * ao);
  return c;
}`,
  ink: { ...baseInk, color: [0.45, 0.36, 0.36], color2: [0.42, 0.40, 0.42], width: 0.35, opacity: 0.08, softness: 1.5 },
};
