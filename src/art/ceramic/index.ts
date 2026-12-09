import { ArtStyle, baseInk } from '../types';

/**
 * Glazed Porcelain / Celadon Ceramic — kiln-fired Japanese celadon glaze pooling deep jade
 * in crevices, creamy ivory over high ridges, fine dark crazing crackle, and wet gloss.
 */
export const ceramicStyle: ArtStyle = {
  id: 'ceramic',
  label: 'Porcelain',
  category: 'sculptural',
  technique: 'Kiln-fired celadon porcelain sculpture: glossy jade-green glaze pooling deep in crevices, milky ivory over ridges, fine crackle crazing and stoneware undertones.',
  mesh: 'surface',
  surface: { sigma: 0.80, iso: 0.28, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.15, irregular: 0.18, softProbe: true },
  art: {
    note: 'hand-pinched raku stoneware: organic asymmetric glazed vessels and bold kiln-pooled lobes.',
    surface: { sigma: 0.94, iso: 0.26, spacing: 0.22, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.38, irregular: 0.48, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
float crackleEdge(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 r = o + hash22(i + o) * 0.86 - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  // Glaze pools thicker & deeper jade in every recess, thins to warm ivory/terracotta over ridges
  float pool = clamp(0.42 * sstep(0.08, 0.70, near) + 0.58 * sstep(0.08, 0.62, far) + 0.40 * sstep(0.05, 0.45, wide), 0.0, 1.0);
  vec3 ivory = lin(vec3(0.95, 0.95, 0.91));
  vec3 celadon = lin(vec3(0.60, 0.78, 0.72));
  vec3 deepJade = lin(vec3(0.18, 0.42, 0.38));
  vec3 cobalt = lin(vec3(0.16, 0.30, 0.60));
  vec3 clayRim = lin(vec3(0.68, 0.48, 0.36));

  vec3 glaze = mix(ivory, celadon, sstep(0.05, 0.55, pool + 0.22 * fbm2(s.canvas * 0.4 + s.seed)));
  glaze = mix(glaze, deepJade, sstep(0.45, 0.95, pool));
  // Smooth cobalt blue underglaze brush wash around heteroatom lobes
  float blueBrush = sstep(0.25, 0.78, s.phys.w) * sstep(0.32, 0.72, fbm2(s.canvas * 0.55 + s.seed * 2.1));
  glaze = mix(glaze, cobalt, blueBrush * 0.52);
  // Raw unglazed stoneware peeking slightly on bottom undersides
  float underside = sstep(0.3, 0.9, -s.on.y) * 0.35;
  glaze = mix(glaze, clayRim, underside);

  // Fine dark kannyu crazing crackle network in the glaze
  float cr = crackleEdge(s.canvas * 1.9 + s.on.xy * 1.6 + s.seed);
  float crack = (1.0 - sstep(0.012, 0.042, cr)) * 0.38;
  glaze = mix(glaze, lin(vec3(0.24, 0.22, 0.18)), crack);

  float L = halfLambert(s.n);
  vec3 c = glaze * (0.58 + 0.52 * L);
  // Wet kiln-fired glassy clearcoat specular + crisp Fresnel studio sheen
  vec3 r = reflect(-s.v, s.n);
  float win = sstep(-0.75, -0.35, r.x) * (1.0 - sstep(-0.05, 0.20, r.x)) * sstep(0.15, 0.45, r.y) * (1.0 - sstep(0.75, 0.95, r.y));
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 4.5);
  c = mix(c, vec3(0.98, 0.99, 1.0), fres * 0.52 + win * 0.48);
  c += vec3(1.0) * blinn(s.n, s.v, 180.0) * 0.75;
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.28, 0.26], color2: [0.22, 0.30, 0.42], width: 0.65, opacity: 0.30, softness: 0.7 },
};
