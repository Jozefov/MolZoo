import { ArtStyle, baseInk } from '../types';

/**
 * Valentine — romantic 3D sculpted plush ruby hearts, satin blush-pink silk ribbons,
 * layered velvet crimson roses, gleaming rose-gold Cupid arrows, pearls, and chocolate truffles.
 *
 * `s.ss` material map:
 *   0 = lustrous satin blush-pink silk ribbon (anisotropic satin highlight)
 *   1 = plush 3D ruby-crimson velvet hearts (soft peach-velvet Fresnel bloom)
 *   2 = layered velvety scarlet rose petals (deep inner throat -> luminous curled rim)
 *   3 = brushed rose-gold metallic filigree & Cupid's arrow
 *   4 = glossy Belgian dark-chocolate truffles with creamy drizzle
 *   5 = sage-emerald rose leaves (across < 0.5) & lustrous pink freshwater pearls (across >= 0.5)
 */
export const valentineStyle: ArtStyle = {
  id: 'valentine',
  label: 'Valentine',
  category: 'sculptural',
  technique: 'Romantic 3D sculpture: sculpted plush ruby hearts, flowing blush-satin silk ribbons, blooming velvet roses, rose-gold Cupid arrows, and lustrous pearls.',
  mesh: 'valentine',
  valentine: { heartScale: 1.0, roseDensity: 1.0 },
  art: {
    valentine: { heartScale: 1.26, roseDensity: 1.35 },
    note: 'opulent Valentine bouquet: plumper plush hearts, fuller velvet roses, extra pearls, and bold rose-gold flourishes.',
  },
  palette: {
    colors: [[0.90, 0.12, 0.34], [1.0, 0.72, 0.80]],
    presets: [
      ['Ruby & Blush', '#e61f57', '#ffb8cc'],
      ['Rose Gold', '#d42048', '#f5c2b0'],
      ['Peony Silk', '#f04282', '#ffd6e6'],
      ['Velvet Burgundy', '#8c1030', '#f2a4b8'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 key = normalize(KEY);
  float ndl = dot(s.n, key);
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float wrap = clamp((ndl + 0.58) / 1.58, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - ndv, 2.8);
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.70, -0.18, r.x) * (1.0 - sstep(0.12, 0.48, r.x))
                * sstep(0.18, 0.52, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float ao = clamp(s.phys.x, 0.0, 0.72);

  vec3 colRuby = lin(uColA);
  vec3 colBlush = lin(uColB);

  // 0: Lustrous Satin Blush-Pink Silk Ribbon
  if (s.ss < 0.5) {
    float aniso = pow(clamp(1.0 - abs(dot(s.tangent, normalize(key + s.v))), 0.0, 1.0), 8.0);
    vec3 silkDeep = mix(colBlush * 0.68, colRuby * 0.45, 0.25);
    vec3 silkLit  = mix(colBlush * 1.12, vec3(1.0, 0.95, 0.97), 0.24);
    vec3 c = mix(silkDeep, silkLit, clamp(0.32 + 0.68 * wrap, 0.0, 1.0)) * (1.0 - 0.22 * ao);
    c += vec3(1.0, 0.94, 0.96) * (aniso * 0.32 + fres * 0.34 + blinn(s.n, s.v, 72.0) * 0.32);
    return c;
  }

  // 1: Plush 3D Velvet Ruby Hearts
  if (s.ss < 1.5) {
    vec3 heartDeep = colRuby * vec3(0.46, 0.24, 0.32);
    vec3 heartLit  = colRuby * vec3(1.18, 1.05, 1.08);
    vec3 c = mix(heartDeep, heartLit, (0.58 * wrap + 0.42 * sky) * (1.0 - 0.34 * ao));
    // Soft plush velvet peach-fuzz halo + glossy candy sheen
    vec3 velvetRim = mix(colBlush, vec3(1.0, 0.82, 0.88), 0.52);
    c = mix(c, velvetRim, pow(1.0 - ndv, 2.2) * 0.52);
    c += vec3(1.0, 0.96, 0.97) * (softbox * 0.48 + blinn(s.n, s.v, 140.0) * 0.62) * (1.0 - 0.35 * ao);
    return c;
  }

  // 2: Layered Velvet Crimson Rose Petals (s.around = 0 inner throat -> 1 curled rim!)
  if (s.ss < 2.5) {
    float radial = clamp(s.around, 0.0, 1.0);
    vec3 throat = colRuby * vec3(0.28, 0.07, 0.14);
    vec3 tip = mix(colRuby * 1.28, colBlush * 1.08, 0.28);
    vec3 base = mix(throat, tip, sstep(0.06, 0.92, radial));
    vec3 c = base * (0.36 + 0.64 * wrap) * (1.0 - 0.28 * ao);
    c += mix(colBlush, vec3(1.0, 0.86, 0.90), 0.5) * fres * 0.45;
    return c;
  }

  // 3: Brushed Rose-Gold Metallic Filigree & Cupid's Arrow
  if (s.ss < 3.5) {
    vec3 rgLit = lin(vec3(0.98, 0.76, 0.68));
    vec3 rgDeep = lin(vec3(0.66, 0.38, 0.34));
    float sheen = 0.5 + 0.5 * sin(r.x * 5.0 - r.y * 3.5);
    vec3 c = mix(rgDeep, rgLit * 1.20, clamp(0.32 + 0.50 * wrap + 0.28 * sheen, 0.0, 1.0)) * (1.0 - 0.24 * ao);
    c += vec3(1.0, 0.94, 0.90) * (softbox * 0.78 + blinn(s.n, s.v, 180.0) * 1.15);
    c += rgLit * fres * 0.42;
    return c;
  }

  // 4: Glossy Belgian Dark-Chocolate Truffle with Delicate White-Chocolate Drizzle
  if (s.ss < 4.5) {
    float drizzle = sstep(0.86, 0.95, sin(s.around * 28.0 + s.across * 18.85));
    vec3 cocoa = lin(vec3(0.26, 0.12, 0.08));
    vec3 whiteChoc = lin(vec3(0.99, 0.94, 0.86));
    vec3 base = mix(cocoa, whiteChoc, drizzle * 0.90);
    vec3 c = base * (0.42 + 0.58 * wrap) * (1.0 - 0.28 * ao);
    c += vec3(1.0, 0.96, 0.92) * (softbox * 0.56 + blinn(s.n, s.v, 180.0) * 0.95);
    return c;
  }

  // 5: Sage-Emerald Rose Leaves (across < 0.5) & Lustrous Pink Pearls (across >= 0.5)
  if (s.across < 0.5) {
    vec3 sage = lin(vec3(0.24, 0.48, 0.30));
    vec3 litSage = lin(vec3(0.40, 0.66, 0.42));
    return mix(sage, litSage, wrap) * (1.0 - 0.28 * ao) + vec3(0.72, 0.88, 0.76) * blinn(s.n, s.v, 36.0) * 0.14;
  }
  vec3 pearl = lin(vec3(0.99, 0.93, 0.95));
  vec3 irid  = lin(vec3(1.0, 0.82, 0.90));
  vec3 c = mix(pearl * 0.78, pearl * 1.08, wrap) * (1.0 - 0.18 * ao);
  c = mix(c, irid, fres * 0.52);
  c += vec3(1.0) * (softbox * 0.65 + blinn(s.n, s.v, 220.0) * 1.05);
  return c;
}`,
  ink: { ...baseInk, color: [0.46, 0.10, 0.22], color2: [0.58, 0.32, 0.36], width: 0.48, opacity: 0.18, softness: 1.4 },
};
