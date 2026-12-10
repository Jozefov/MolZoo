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
  palette: {
    colors: [[0.60, 0.78, 0.72], [0.16, 0.30, 0.60]],
    presets: [
      ['Celadon Jade', '#99c7b8', '#294d99'],
      ['Ming Cobalt', '#e8eef5', '#1d479c'],
      ['Sakura Glaze', '#f2ced6', '#9e3858'],
      ['Tenmoku Amber', '#d4a36a', '#3d2415'],
      ['Delft Azure', '#d9e8f5', '#2158a8'],
    ],
  },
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
  vec3 ivory = lin(mix(vec3(0.95, 0.95, 0.91), uColA, 0.18));
  vec3 celadon = lin(uColA);
  vec3 deepJade = lin(uColA * 0.44);
  vec3 cobalt = lin(uColB);
  vec3 clayRim = lin(vec3(0.68, 0.48, 0.36));

  vec3 glaze = mix(ivory, celadon, sstep(0.08, 0.58, pool + 0.22 * fbm2(s.canvas * 0.28 + s.seed)));
  glaze = mix(glaze, deepJade, sstep(0.50, 0.96, pool));
  // Rich Ming cobalt-blue underglaze brush wash across ceramic accents & ridges
  float blueBrush = sstep(0.28, 0.78, s.phys.w) * (0.45 + 0.55 * sstep(0.28, 0.72, fbm2(s.canvas * 0.34 + s.seed * 2.1)));
  glaze = mix(glaze, cobalt, blueBrush * 0.68);
  // Warm unglazed biscuit stoneware peeking subtly on bottom undersides
  float underside = sstep(0.35, 0.92, -s.on.y) * 0.32;
  glaze = mix(glaze, clayRim, underside);

  // Crisp kiln-fired kannyu crazing crackle network (object-normal + gentle canvas scale so crackle reads cleanly on both Taxol and 1TIM!)
  vec2 crUv = s.on.xy * 3.8 + s.canvas * 0.55 + s.seed;
  float cr = crackleEdge(crUv);
  float crack = (1.0 - sstep(0.018, 0.068, cr)) * 0.62;
  glaze = mix(glaze, lin(vec3(0.18, 0.16, 0.12)), crack);

  float L = halfLambert(s.n);
  vec3 c = glaze * (0.56 + 0.54 * L);
  // Wet kiln-fired glassy clearcoat specular + crisp dual studio window reflections!
  vec3 r = reflect(-s.v, s.n);
  float win = sstep(-0.75, -0.32, r.x) * (1.0 - sstep(-0.04, 0.22, r.x)) * sstep(0.14, 0.46, r.y) * (1.0 - sstep(0.76, 0.96, r.y));
  float win2 = sstep(0.26, 0.52, r.x) * (1.0 - sstep(0.68, 0.88, r.x)) * sstep(0.22, 0.50, r.y) * (1.0 - sstep(0.70, 0.90, r.y));
  float fres = 0.05 + 0.95 * pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 4.0);
  c = mix(c, vec3(0.98, 0.99, 1.0), fres * 0.54 + win * 0.54 + win2 * 0.24);
  c += vec3(1.0) * blinn(s.n, s.v, 180.0) * 0.82;
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.28, 0.26], color2: [0.22, 0.30, 0.42], width: 0.65, opacity: 0.30, softness: 0.7 },
};
