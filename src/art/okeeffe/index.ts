import { ArtStyle, baseInk } from '../types';

/**
 * Georgia O'Keeffe: magnified sculptural botanical oil glazes (Red Canna, Black Iris, Calla Lily, Ghost Ranch).
 * In Auto mode, unfurls luminous 3D sculpted ruffled flower petals, golden calla spadix & stamens,
 * and soft New Mexico desert-sky arcs directly out of the molecule.
 */
export const okeeffeStyle: ArtStyle = {
  id: 'okeeffe',
  label: "O'Keeffe",
  technique: 'Magnified botanical oil glazes: sculpted 3D Calla Lily & Canna petals unfurling from deep velvet throats to pearlescent ruffled rims, golden spadix stamens, and desert-sky arcs.',
  mesh: 'smooth',
  painterArt: 'okeeffe',
  molecule: { atomScale: 1.18, bondScale: 1.15, aromaticRings: true },
  flow: { width: 0.92, thickness: 0.16, flatness: 10, smooth: 0.44, flare: 0.58, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[0.84, 0.22, 0.28], [0.98, 0.84, 0.72]],
    presets: [
      ['Red Canna', '#d63847', '#fad6b8'],
      ['Black Iris', '#3b2459', '#f2e8f5'],
      ['Jimson Weed', '#769178', '#fcf8f0'],
      ['Ghost Ranch', '#c95c34', '#72b8c9'],
      ['Oriental Poppies', '#e63317', '#ffbe3b'],
    ],
  },
  art: {
    note: 'botanical abstraction: oversized voluptuous flower-petal sculpture.',
    surface: { sigma: 0.92, iso: 0.26, spacing: 0.22, maxPoints: 2.0e6, bondBridges: true, swellHetero: 1.38, irregular: 0.34, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 primaryCol = uColA; // Rich velvet bloom core (carmine, iris violet, vermilion)
  vec3 sunlitCol  = uColB; // Warm pearlescent peach/cream rim or desert sky accent
  float X = s.phys.x, Y = s.phys.y;
  float wrap = clamp((dot(s.n, normalize(KEY)) + 0.62) / 1.62, 0.0, 1.0);
  float graze = 1.0 - abs(dot(s.n, s.v));

  if (s.ss > 4.5) {
    // ss = 5: Luminous Ghost Ranch desert-sky turquoise / sunlit horizon cloud arcs
    vec3 skyA = mix(vec3(0.42, 0.74, 0.84), sunlitCol, 0.35);
    vec3 skyB = vec3(0.98, 0.95, 0.90);
    vec3 c = mix(skyA, skyB, 0.35 + 0.45 * wrap + 0.20 * graze);
    return lin(c);
  }
  if (s.ss > 3.5) {
    // ss = 4: Velvety golden-cadmium Calla Lily spadix & delicate stamen anthers
    vec3 goldDeep = vec3(0.76, 0.44, 0.06);
    vec3 goldLit  = vec3(0.99, 0.84, 0.24);
    float pollen = fbm2(vObjPos.xy * 18.0 + s.seed);
    vec3 c = mix(goldDeep, goldLit, clamp(0.28 + 0.62 * wrap + 0.20 * pollen, 0.0, 1.0));
    return lin(c);
  }
  if (s.ss > 2.5) {
    // ss = 3: Magnified sculpted O'Keeffe 3D petals (deep velvet throat -> glowing oil glaze -> pearlescent ruffled lip!)
    float uf = clamp(s.phys.x, 0.0, 1.0);
    float across = abs(s.phys.y);
    float tone = s.across;
    vec3 deepThroat = primaryCol * vec3(0.38, 0.24, 0.36);
    vec3 midPetal   = mix(primaryCol, mix(primaryCol, sunlitCol, 0.42), tone * 0.45 + 0.15);
    vec3 paleLip    = mix(sunlitCol, vec3(0.99, 0.96, 0.92), 0.58);
    // Silky smooth oil-glaze gradient from dark throat outward to translucent sunlit lip!
    float g = clamp(pow(uf, 0.72) * 0.86 + across * 0.22 + (wrap - 0.5) * 0.28, 0.0, 1.0);
    vec3 c = mix(deepThroat, midPetal, smoothstep(0.0, 0.42, g));
    c = mix(c, paleLip, smoothstep(0.45, 0.98, g));
    // Delicate fanning botanical petal veins & soft center midrib
    float veinWave = abs(fract(s.phys.y * (5.5 - 2.2 * uf) + 0.18 * sin(uf * 6.0 + tone * 8.0)) - 0.5);
    float vein = 1.0 - smoothstep(0.04, 0.16, veinWave);
    float rib  = 1.0 - smoothstep(0.02, 0.12, across);
    c = mix(c, deepThroat * 1.15, (vein * 0.16 + rib * 0.24) * (1.0 - 0.55 * uf));
    // Soft pearlescent rim translucency along the ruffled petal margin
    c = mix(c, vec3(0.99, 0.96, 0.92), graze * 0.36 * uf);
    c *= 0.80 + 0.24 * wrap;
    return lin(min(c, vec3(0.985, 0.95, 0.92)));
  }

  // Main flowing molecular ribbon glazed seamlessly in matching O'Keeffe petal tones
  float v = clamp(0.92 * (1.0 - wrap) + 0.12 * graze, 0.0, 1.0);
  float drift = vnoise1(X * 0.05 + s.seed);
  vec3 deep = primaryCol * vec3(0.48, 0.30, 0.40);
  vec3 mid  = mix(primaryCol, sunlitCol, 0.22 + 0.24 * drift);
  vec3 lit  = mix(sunlitCol, vec3(0.99, 0.96, 0.92), 0.55);
  vec3 c = mix(lit, mid, smoothstep(0.0, 0.52, v));
  c = mix(c, deep, smoothstep(0.50, 0.96, v));
  float rib = 1.0 - smoothstep(0.03, 0.14, abs(s.across));
  c = mix(c, deep, rib * 0.22);
  return lin(min(c, vec3(0.98, 0.94, 0.91)));
}`,
  ink: { ...baseInk, opacity: 0, width: 0, dissolve: 0.35, dissolveWidth: 1.8 },
};
