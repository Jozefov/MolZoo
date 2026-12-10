import { ArtStyle, baseInk } from '../types';

/**
 * Salvador Dalí — surreal, polished, soft.
 * Scientific by default (deform = 0): only material/softness changes — liquid honey-gold
 * enamel with long sliding bands of reflected light along the ribbons, strands painted as a
 * teal sky with cream clouds, soft thin
 * contour. The opt-in "melt" slider deforms a *separate display mesh* (gravity sag + teardrop
 * drips, see geometry/dali.ts); atomic coordinates are never touched and the UI labels the
 * result as artistic interpretation.
 */
export const daliStyle: ArtStyle = {
  id: 'dali',
  label: 'Dalí',
  technique: 'Surrealist melting watches: draped 3D molten-gold pocket watches with Roman dials and bent hands, dripping liquid stalactites, and slender wooden crutches.',
  mesh: 'melted',
  painterArt: 'dali',
  palette: {
    colors: [[0.88, 0.60, 0.16], [0.33, 0.45, 0.57]],
    presets: [
      ['Persistence Gold', '#e09929', '#547391'],
      ['Catalan Sunset', '#e0632e', '#385680'],
      ['Desert Mirage', '#d9a852', '#2f7a7a'],
      ['Surreal Rose', '#d95b7a', '#4a558c'],
      ['Obsidian Gold', '#f0b83a', '#262b38'],
    ],
  },
  deformable: true,
  deformHint: 'Off at 0. Move the slider to melt the molecule: sag and drips are where this style comes alive.',
  molecule: { atomScale: 1.08, bondScale: 1.08, aromaticRings: true },
  flow: { width: 0.68, thickness: 0.16, flatness: 8, smooth: 0.34, taperEnds: true, faceCamera: true },
  art: {
    note: 'soft watches: wide undulating liquid-gold ribbons sagging and dripping downward (Melt on).',
    stretch: 1.30,
    deform: 0.80,
    flow: { width: 0.94, thickness: 0.18, flatness: 8, smooth: 0.45, flare: 0.85, wave: { amp: 0.48, freq: 0.6 }, taperEnds: true, faceCamera: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 ramp3(float w, vec3 dk, vec3 md, vec3 lt){
  vec3 c = mix(dk, md, sstep(0.05, 0.5, w));
  return mix(c, lt, sstep(0.55, 0.95, w));
}
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  float wrap = clamp((dot(s.n, normalize(KEY)) + 0.4) / 1.4, 0.0, 1.0);
  float graze = 1.0 - abs(dot(s.n, s.v));

  // Appended 3D Dalí surrealist sculptures (Auto mode):
  //   ss=4: mirror-liquid 24k molten gold watch bezel, crown & floating droplets
  //   ss=5: melting alabaster & Catalan-twilight pocket-watch dial with crisp 12 Roman ticks
  //   ss=6: bent jet-black clock hands & crawling Persistence-of-Memory ants
  //   ss=7: weathered Catalan olive branch & articulated surrealist stilt-crutches
  //   ss=8: glowing burnished orange-copper closed pocket-watch case (ant host!)
  //   ss=9: iridescent turquoise-and-gold Dalí surrealist butterfly wings
  if (s.ss > 8.5) {
    // Iridescent Dalí butterfly wings (cerulean-teal -> sunset gold rim + dark velvet eye-spot!)
    vec2 uv = clamp(vec2(s.around, s.across), 0.0, 1.0);
    float eye = 1.0 - smoothstep(0.11, 0.17, length(uv - vec2(0.62, 0.54)));
    float pupil = 1.0 - smoothstep(0.04, 0.08, length(uv - vec2(0.62, 0.54)));
    float rim = smoothstep(0.76, 0.96, uv.x);
    vec3 wing = mix(lin(mix(uColB, vec3(0.10, 0.62, 0.78), 0.55)), lin(uColA * 1.15), rim * 0.85);
    wing = mix(wing, lin(vec3(0.98, 0.86, 0.34)), eye * 0.85);
    wing = mix(wing, lin(vec3(0.06, 0.05, 0.08)), pupil * 0.92);
    return wing * (0.58 + 0.52 * wrap) + vec3(0.32) * blinn(s.n, s.v, 48.0);
  }
  if (s.ss > 7.5) {
    // Glowing burnished orange-copper closed pocket-watch case (iconic Persistence of Memory ant watch!)
    vec3 copDk = lin(vec3(0.42, 0.12, 0.03));
    vec3 copMd = lin(vec3(0.86, 0.34, 0.08));
    vec3 copHi = lin(vec3(1.00, 0.72, 0.34));
    vec3 col = ramp3(wrap, copDk, copMd, copHi);
    col += lin(vec3(1.0, 0.86, 0.62)) * blinn(s.n, s.v, 54.0) * 0.72;
    return col;
  }
  if (s.ss > 6.5) {
    // Weathered Catalan olive-wood dead branch & slender articulated surrealist stilt-crutches
    float grain = fbm2(vec2(X * 1.4, Y * 11.0) + s.seed);
    vec3 wood = mix(lin(vec3(0.26, 0.16, 0.09)), lin(vec3(0.58, 0.40, 0.23)), 0.28 + 0.72 * grain);
    return wood * (0.42 + 0.72 * wrap) + lin(vec3(0.96, 0.82, 0.54)) * pow(graze, 2.4) * 0.16;
  }
  if (s.ss > 5.5) {
    // Bent jet-black surrealist clock hands & glossy crawling Persistence-of-Memory ants
    return lin(vec3(0.04, 0.035, 0.05)) * (0.45 + 0.55 * wrap) + vec3(0.45) * blinn(s.n, s.v, 56.0);
  }
  if (s.ss > 4.5) {
    // Melting ivory-and-Catalan-blue pocket-watch dial with crisp 12 Roman ticks & inner minute rail!
    float r = length(vec2(X, Y));
    float ang = atan(Y, X);
    float sector = abs(fract((ang / 6.2831853) * 12.0 + 0.5) - 0.5);
    float tick = step(0.55, r) * step(r, 0.81) * (1.0 - sstep(0.045, 0.105, sector));
    float subSector = abs(fract((ang / 6.2831853) * 60.0 + 0.5) - 0.5);
    float minTick = step(0.79, r) * step(r, 0.86) * (1.0 - sstep(0.08, 0.18, subSector));
    float innerRing = 1.0 - sstep(0.014, 0.030, abs(r - 0.52));
    float outerRing = 1.0 - sstep(0.015, 0.032, abs(r - 0.85));
    // Subtle translucent twilight-blue melt wash across the drooping lower face (signature Persistence of Memory!)
    vec3 ivory = mix(lin(vec3(0.97, 0.94, 0.86)), lin(vec3(0.62, 0.80, 0.90)), smoothstep(0.15, -0.85, Y) * 0.45 + 0.14 * r);
    vec3 ink = lin(vec3(0.07, 0.06, 0.07));
    vec3 col = mix(ivory, ink, clamp(tick + minTick * 0.55 + innerRing * 0.72 + outerRing * 0.88, 0.0, 1.0));
    return col * (0.62 + 0.46 * wrap) + vec3(0.30) * blinn(s.n, s.v, 42.0);
  }
  if (s.ss > 3.5) {
    // Mirror-gleaming 24k molten-gold pocket-watch bezel, rim, crown & liquid-gold pearls!
    vec3 gold = ramp3(wrap, lin(uColA * 0.44), lin(uColA * 1.06), lin(mix(uColA, vec3(1.0, 0.96, 0.72), 0.72)));
    gold += lin(vec3(1.0, 0.98, 0.88)) * blinn(s.n, s.v, 80.0) * 0.82;
    gold += lin(vec3(0.55, 0.74, 0.86)) * pow(graze, 2.5) * 0.18;
    return gold;
  }

  vec3 c;
  if (s.ss > 1.5 && s.ss < 2.5) {
    // Catalan Port Lligat twilight cerulean-teal sky with luminous warm cream desert clouds
    float sky = sstep(0.18, 0.82, vnoise1(X * 0.05 + s.chain * 2.0 + s.seed));
    vec3 skyLo = mix(lin(mix(uColB, vec3(0.18, 0.50, 0.66), 0.48)), lin(uColB * 0.82), sky);
    vec3 skyHi = mix(lin(mix(uColB, vec3(0.84, 0.92, 0.94), 0.58)), lin(mix(uColB, vec3(0.58, 0.78, 0.88), 0.5)), sky);
    c = ramp3(wrap, skyLo * 0.72, skyLo, skyHi);
    float cloud = sstep(0.50, 0.74, fbm2(vec2(X * 0.10, Y * 0.55) + s.seed * 2.3));
    c = mix(c, lin(vec3(0.99, 0.94, 0.80)) * (0.74 + 0.28 * wrap), cloud * 0.85);
  } else {
    // Rich molten Catalan sunset gold flowing smoothly into twilight Port Lligat blue
    vec3 gold = ramp3(wrap, lin(uColA * 0.50), lin(uColA * 1.05), lin(mix(uColA, vec3(1.0, 0.94, 0.66), 0.65)));
    vec3 slate = ramp3(wrap, lin(uColB * 0.48), lin(uColB * 1.04), lin(mix(uColB, vec3(0.76, 0.86, 0.94), 0.48)));
    float b = sstep(0.46, 0.82, vnoise1(X * 0.07 + s.chain * 3.0 + s.seed));
    b *= 1.0 - sstep(0.6, 1.0, abs(s.across)) * 0.3;
    c = lin(mix(pow(gold, vec3(1.0 / 2.2)), pow(slate, vec3(1.0 / 2.2)), s.ss > 2.5 ? 0.0 : b));
  }
  c = mix(c, c * 0.52, graze * graze * 0.42);
  float flow = fbm2(vec2(X * 0.045 + s.seed, Y * 0.9 + 0.6 * sin(X * 0.11)));
  c *= 0.82 + 0.42 * sstep(0.30, 0.72, flow);
  c += lin(vec3(1.0, 0.95, 0.80)) * 0.22 * sstep(0.70, 0.86, flow) * wrap;
  c += lin(vec3(1.0, 0.97, 0.88)) * (blinn(s.n, s.v, 22.0) * 0.22 + step(0.93, max(dot(s.n, normalize(normalize(KEY) + s.v)), 0.0)) * 0.68);
  c *= 0.97 + 0.05 * vnoise2(vec2(X * 0.5, Y * 3.0) + s.seed);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.3, 0.2, 0.12],
    color2: [0.22, 0.28, 0.3],
    width: 1.0,
    widthVar: 0.2,
    opacity: 0.8,
    softness: 0.4,
    pooling: 0.08,
  },
};
