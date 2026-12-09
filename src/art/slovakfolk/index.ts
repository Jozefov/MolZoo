import { ArtStyle, baseInk } from '../types';

/**
 * Slovak Folk Ornament (Slovenský ľudový ornament — Vajnory / Modra / Detva tradition).
 *
 * Hand-painted polychrome folk ornament celebrating Slovak folk painting, ceramic & textile
 * heritage: wide-blooming 3D sculpted tulips, plump scalloped Vajnory poppy roses & sun-rosettes,
 * rhythmic feathered meadow-green leaf plumes, curling S-scroll vines, folk daisies, and crisp
 * hand-painted cream-white kontúry & dot garlands.
 */
export const slovakFolkStyle: ArtStyle = {
  id: 'slovakfolk',
  label: 'Slovak Folk',
  category: 'sculptural',
  technique: 'Traditional Slovak polychrome folk ornament (Vajnory / Modra / Detva): wide-blooming 3D sculpted tulips, swirled poppy roses & sun-rosettes, feathered brushstroke leaf plumes, folk daisies, curling vine scrolls and hand-painted cream-white kontúry.',
  mesh: 'slovakfolk',
  slovakfolk: { density: 1.0, dots: true },
  palette: {
    colors: [[0.88, 0.20, 0.14], [0.14, 0.30, 0.66]],
    presets: [
      ['Vajnory', '#e03324', '#244da8'],
      ['Modra Majolika', '#1f4999', '#f0ae22'],
      ['Detva', '#d42228', '#f5be1e'],
      ['Piešťany', '#e03826', '#28823c'],
      ['Liptov', '#7d1e2e', '#325eb0'],
    ],
  },
  art: {
    note: 'festive ceremonial Slovak embroidery: lush blooming tulips, swirled roses, dense feathered foliage and bright dot garlands.',
    slovakfolk: { density: 1.35, dots: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 poppyRed   = lin(uColA);
  vec3 cobaltBlue = lin(uColB);
  vec3 meadowGrn  = lin(vec3(0.16, 0.54, 0.24));
  vec3 marigold   = lin(vec3(0.97, 0.76, 0.14));
  vec3 burgundy   = lin(vec3(0.50, 0.11, 0.17));
  vec3 creamInk   = lin(vec3(0.99, 0.96, 0.89));

  vec3 Ldir   = normalize(KEY);
  vec3 rimDir = normalize(vec3(0.55, 0.48, -0.68));
  float ndl   = dot(s.n, Ldir);
  float diff  = clamp((ndl + 0.48) / 1.48, 0.0, 1.0);
  float rimL  = clamp((dot(s.n, rimDir) + 0.28) / 1.28, 0.0, 1.0);
  float fres  = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.4);
  float ao    = clamp(s.phys.x, 0.0, 1.0);
  float uVal  = clamp(s.run.x, 0.0, 1.0);
  float vVal  = clamp(s.across, 0.0, 1.0);
  float colId = floor(s.phys.y + 0.5);

  float brush = fbm2(vec2(uVal * 9.0 + s.seed, vVal * 16.0 - s.seed * 0.7));
  float paperGrain = vnoise2(vObjPos.xy * 11.0 + vObjPos.z * 7.0);

  vec3 baseCol = poppyRed;
  if (colId > 4.5) baseCol = creamInk;
  else if (colId > 3.5) baseCol = burgundy;
  else if (colId > 2.5) baseCol = marigold;
  else if (colId > 1.5) baseCol = meadowGrn;
  else if (colId > 0.5) baseCol = cobaltBlue;

  vec3 col = baseCol * (0.93 + 0.15 * brush);

  if (s.ss > 3.5) {
    // ss = 4: Glossy painted berries, teardrop buds & folk polka dots
    float tipGlow = smoothstep(0.55, 0.95, uVal);
    col = mix(col, mix(col, creamInk, 0.36), tipGlow * 0.45);
  } else if (s.ss > 2.5) {
    // ss = 3: Feathered calligraphic folk leaves with crisp cream-white midrib brushstroke!
    float midrib = (1.0 - smoothstep(0.0, 0.08, abs(vVal - 0.5))) * smoothstep(0.10, 0.24, uVal) * (1.0 - smoothstep(0.74, 0.92, uVal));
    col = mix(baseCol * 0.78, mix(baseCol, marigold, 0.18), smoothstep(0.0, 0.85, uVal));
    col = mix(col, creamInk, midrib * 0.86);
  } else if (s.ss > 1.5) {
    // ss = 2: Plump scalloped Vajnory folk roses & rosettes — concentric hand-painted white arc strokes!
    float edgeDist = min(vVal, 1.0 - vVal);
    float innerRim = (1.0 - smoothstep(0.0, 0.06, abs(edgeDist - 0.12))) * smoothstep(0.18, 0.34, uVal) * (1.0 - smoothstep(0.84, 0.96, uVal));
    float arcStroke = (1.0 - smoothstep(0.0, 0.055, abs(uVal - 0.72))) * smoothstep(0.16, 0.30, edgeDist);
    float midVein   = (1.0 - smoothstep(0.0, 0.045, abs(vVal - 0.5))) * smoothstep(0.12, 0.30, uVal) * (1.0 - smoothstep(0.58, 0.74, uVal));
    col = mix(baseCol * 0.74, baseCol * 1.18, smoothstep(0.06, 0.78, uVal));
    col = mix(col, creamInk, clamp(innerRim * 0.90 + arcStroke * 0.84 + midVein * 0.72, 0.0, 0.94));
  } else if (s.ss > 0.5) {
    // ss = 1: Wide-blooming Slovak Folk Tulips — crisp cream-white kontúry + cobalt dots on golden cheeks!
    float edgeDist = min(vVal, 1.0 - vVal);
    float innerLine = (1.0 - smoothstep(0.0, 0.06, abs(edgeDist - 0.12))) * smoothstep(0.10, 0.24, uVal) * (1.0 - smoothstep(0.84, 0.96, uVal));
    float centerTeardrop = 1.0 - smoothstep(0.0, 0.10, length(vec2((vVal - 0.5) * 2.1, (uVal - 0.46) * 1.25)));
    col = mix(baseCol * 0.76, baseCol * 1.18, smoothstep(0.05, 0.76, uVal));
    if (colId > 2.5 && colId < 3.5) {
      float dotCell = length(vec2((vVal - 0.5) * 2.8, fract(uVal * 4.6) - 0.5));
      float folkDots = (1.0 - smoothstep(0.20, 0.30, dotCell)) * smoothstep(0.14, 0.24, uVal) * (1.0 - smoothstep(0.82, 0.92, uVal));
      col = mix(col, cobaltBlue, folkDots * 0.94);
    } else {
      col = mix(col, creamInk, clamp(innerLine * 0.92 + centerTeardrop * 0.82, 0.0, 0.96));
    }
  } else {
    // ss = 0: Painted calligraphic vine stems & curling tendrils
    float stripe = 1.0 - smoothstep(0.0, 0.08, abs(fract(vVal + 0.25) - 0.5));
    col = mix(baseCol * 0.86, baseCol * 1.10, 0.5 + 0.5 * brush);
    col = mix(col, creamInk, stripe * 0.46);
  }

  // Joyful sunlit Slovak folk tempera / glazed majolica illumination
  vec3 c = col * (0.50 + 0.66 * diff + 0.14 * rimL) * (1.0 - 0.26 * ao);
  c *= 0.96 + 0.06 * paperGrain;
  float glaze = blinn(s.n, s.v, 36.0) * (s.ss > 3.5 ? 0.36 : 0.14);
  c += vec3(1.0, 0.97, 0.90) * glaze;
  c = mix(c, mix(c, creamInk, 0.20), fres * 0.16);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.18, 0.12, 0.10],
    color2: [0.14, 0.20, 0.36],
    width: 0.56,
    widthVar: 0.30,
    crease: 0.36,
    opacity: 0.26,
    softness: 0.72,
  },
};
