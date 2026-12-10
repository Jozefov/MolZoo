import { ArtStyle, baseInk } from '../types';

/**
 * Vincent van Gogh — directed impasto.
 * The ribbon surface is tiled with long, thick strokes laid in staggered, swaying rows along the chain
 * that swirl in rings around each star
 * (arc length × width, Å): each dab is its own colour, sits slightly apart from its neighbours
 * (dark underpaint shows in the gaps), carries a raised ridge plus bristle grooves that perturb
 * the normal (impasto relief and glints), and is oriented by the local chain tangent. Colours are
 * picked per dab from 6-step complementary ramps by the relit tone with a random ±1 step, so
 * neighbouring strokes visibly differ. Contour: broken, dashed dark-blue line.
 */
export const vanGoghStyle: ArtStyle = {
  id: 'vangogh',
  label: 'Van Gogh',
  technique: '3D Starry Night impasto canvas: hundreds of thick oil brushstroke slabs sweeping in turbulent currents with concentric swirling golden star halos.',
  mesh: 'smooth',
  painterArt: 'vangogh',
  palette: {
    colors: [[0.18, 0.35, 0.76], [0.98, 0.78, 0.18]],
    presets: [
      ['Starry Night', '#2e59c2', '#fac72e'],
      ['Sunflowers', '#e8a81c', '#9e5418'],
      ['Irises', '#4f46a8', '#529c5c'],
      ['Almond Blossom', '#52a6b8', '#f5ded8'],
      ['Wheatfield', '#d99e26', '#214585'],
    ],
  },
  molecule: { atomScale: 1.12, bondScale: 1.12, aromaticRings: true },
  flow: { width: 0.68, thickness: 0.19, flatness: 7, smooth: 0.36, taperEnds: true, faceCamera: true },
  art: {
    note: 'starry turbulence: wide undulating impasto ribbons swirling continuously across the molecule.',
    flow: { width: 0.94, thickness: 0.24, flatness: 5, smooth: 0.46, flare: 0.85, wave: { amp: 0.55, freq: 0.85 }, twist: 0.32, taperEnds: true, faceCamera: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 pickN(float k, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f){
  // branch-free selection (nested ternaries over vec3 are mis-compiled by some macOS GL drivers)
  vec3 r = a;
  r = mix(r, b, step(1.0, k));
  r = mix(r, c, step(2.0, k));
  r = mix(r, d, step(3.0, k));
  r = mix(r, e, step(4.0, k));
  return mix(r, f, step(5.0, k));
}
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  // Appended 3D thick-oil Starry Night impasto brushstrokes & glowing golden star halos (Auto mode)!
  if (s.ss > 2.5) {
    float tone = clamp(s.across, 0.0, 1.0);
    float bristle = sin(s.phys.y * 14.0 + s.run.y * 3.7) * 0.5 + 0.5;
    float lit = halfLambert(s.n);
    vec3 col;
    if (s.ss > 4.5) {
      // ss = 5: Incandescent Starry Night cadmium-yellow, amber-orange & cream-lemon star strokes!
      col = mix(uColB * 0.85, mix(uColB, vec3(1.0, 0.92, 0.38), 0.45), smoothstep(0.0, 0.55, tone));
      col = mix(col, vec3(0.99, 0.96, 0.72), smoothstep(0.55, 1.0, tone));
    } else if (s.ss > 3.5) {
      // ss = 4: Luminous turquoise, cerulean & pale moonlit-sky swirling impasto strokes!
      col = mix(mix(uColA, vec3(0.18, 0.58, 0.72), 0.45), mix(uColA, vec3(0.82, 0.92, 0.90), 0.62), tone);
    } else {
      // ss = 3: Deep Prussian blue & rich cobalt swirling night-sky impasto strokes!
      col = mix(uColA * 0.45, uColA * 1.12, tone);
    }
    vec3 lc = lin(col) * (0.68 + 0.48 * lit) * (0.88 + 0.22 * bristle);
    lc += vec3(1.0, 0.97, 0.88) * blinn(s.n, s.v, 28.0) * 0.36;
    return lc;
  }
  // stars first: the strokes around a star swirl around it
  float sc = 9.0;
  float sid = floor(X / sc);
  float hasStar = step(0.55, hash11(sid * 4.7 + s.chain * 13.0 + s.seed));   // a vortex of strokes on about half the stretches
  float cx = (sid + 0.5 + (hash11(sid * 2.3 + s.seed) - 0.5) * 0.4) * sc;
  float rs = length(vec2(X - cx, Y));
  float swirl = hasStar * (1.0 - step(3.4, rs));
  float sx = mix(X, atan(Y, X - cx) * max(rs, 0.6) + cx, swirl);     // along the stroke: around the star
  float sy = mix(Y, rs + 0.4 * sin(atan(Y, X - cx) * 2.0), swirl);   // across the strokes: outwards, slightly spiralled
  // long swirling stroke lanes along the ribbon
  float Yw = sy + (1.0 - swirl) * (0.42 * sin(mod(X * 0.42 + s.seed, 6.2831853)) + 0.14 * sin(mod(X * 1.3 + s.chain, 6.2831853)));
  float lane = floor(Yw / 0.38);
  float lx = sx / 2.3 + hash11(lane * 1.7 + s.seed) * 7.0;
  float cell = floor(lx);
  float id = hash11(lane * 3.3 + cell * 0.71 + s.seed);
  // tapered, lens-shaped strokes of random length and offset
  float len = 0.75 + 0.6 * hash11(cell * 5.1 + lane * 2.3 + s.seed);
  float st = (hash11(cell * 2.9 + lane + 11.0) - 0.5) * 0.4;
  float u = (fract(lx) - 0.5 - st) / (len * 1.15) + 0.5;
  float vy = fract(Yw / 0.38) - 0.5 + (hash11(cell * 7.7 + lane) - 0.5) * 0.25;
  float halfW = 0.6 * sqrt(max(0.0, sin(3.14159 * clamp(u, 0.0, 1.0))));
  float rag = (vnoise2(vec2(u * 6.0, id * 13.0)) - 0.5) * 0.12;
  float inU = step(0.0, u) * step(u, 1.0);
  float dash = inU * sstep(halfW + rag, halfW + rag - 0.06, abs(vy));
  float lit = halfLambert(s.n);
  float graze = 1.0 - abs(dot(s.n, s.v));
  // each stroke is ONE unblended colour, chosen by light with a random step
  float tone = clamp(lit * 1.25 - 0.1 - 0.4 * graze * graze + 0.30 * swirl * (1.0 - rs / 3.4), 0.0, 0.999);
  float k = clamp(floor(tone * 6.0 + (id - 0.5) * 2.2), 0.0, 5.0);
  vec3 c, gap;
  if (s.ss > 1.5) {
    // strands: night sky blues with cream-white swirl strokes
    c = pickN(k, vec3(0.09, 0.16, 0.46), vec3(0.18, 0.33, 0.70), vec3(0.34, 0.54, 0.84), vec3(0.55, 0.72, 0.90), vec3(0.80, 0.88, 0.90), vec3(0.96, 0.94, 0.80));
    c = mix(c, vec3(0.34, 0.62, 0.62), step(0.88, id));   // teal accent
    c = mix(c, vec3(0.95, 0.72, 0.18), step(id, 0.06) * step(2.5, k));   // a few yellow strokes in the lights
    gap = vec3(0.08, 0.13, 0.34);
  } else if (s.ss > 0.5) {
    // helices: wheat and sun - red-brown shadows through orange to chrome yellow and pale straw, with strokes of the
    // strands' blue laid into the shadows (complementary contrast inside one form)
    c = pickN(k, vec3(0.42, 0.16, 0.10), vec3(0.72, 0.30, 0.10), vec3(0.90, 0.50, 0.10), vec3(0.96, 0.68, 0.14), vec3(0.98, 0.82, 0.26), vec3(0.98, 0.92, 0.60));
    c = mix(c, vec3(0.16, 0.30, 0.66), step(0.80, id) * step(k, 2.5));   // blue strokes in the shadows
    c = mix(c, vec3(0.36, 0.52, 0.22), step(id, 0.07));                   // rare olive green
    gap = vec3(0.30, 0.14, 0.10);
  } else {
    // loops: cypress darks and night blues
    c = pickN(k, vec3(0.10, 0.12, 0.20), vec3(0.18, 0.24, 0.22), vec3(0.14, 0.24, 0.52), vec3(0.24, 0.38, 0.68), vec3(0.40, 0.55, 0.78), vec3(0.62, 0.72, 0.84));
    gap = vec3(0.14, 0.18, 0.30);
  }
  // impasto: each stroke is a raised ridge of oil paint with bristle grooves running along it
  float across = clamp(vy / max(halfW, 1e-3), -1.0, 1.0);
  float drag = vnoise2(vec2(u * 3.0, vy * 9.0) + id * 17.0) - 0.5;
  float bristle = sin(vy * 26.0 + id * 31.0 + drag * 3.0) * 0.6 + sin(vy * 61.0 + id * 11.0) * 0.3;
  float slopeA = -across * 0.7 + bristle * 0.9 + drag * 0.6;
  float slopeU = (step(u, 0.25) - step(0.8, u)) * 0.6;          // loaded start, dragged end
  vec3 npr = s.n + (s.bin * slopeA + s.tangent * slopeU) * dash * 1.3;
  vec3 np = npr / max(length(npr), 1e-4);
  float relief = 0.88 + 0.3 * (dot(np, normalize(KEY)) - dot(s.n, normalize(KEY)));
  c *= mix(1.0, relief, dash);
  c *= 1.0 - 0.14 * max(-bristle, 0.0) * dash;
  // stars: occasional round yellow bursts with an orange core and a pale halo (the only yellow in the picture)
  float sr = rs / (0.75 + 0.4 * hash11(sid * 6.1));
  float inStar = hasStar * (1.0 - step(1.25, sr));
  vec3 star = mix(vec3(0.94, 0.52, 0.10), vec3(0.98, 0.80, 0.20), sstep(0.2, 0.45, sr));
  star = mix(star, vec3(0.99, 0.92, 0.62), sstep(0.6, 0.8, sr));
  star = mix(star, vec3(0.85, 0.90, 0.78), sstep(0.95, 1.1, sr));
  float ring = 0.85 + 0.15 * sin(sr * 18.0);
  // (no star discs: the vortices are made of strokes alone, lighter towards their centre)
  vec3 lc = lin(mix(gap, c, dash));
  // wet oil sheen on the ridge tops
  lc += vec3(1.0, 0.97, 0.9) * pow(max(dot(np, normalize(normalize(KEY) + s.v)), 0.0), 22.0) * 0.5 * dash * sstep(-0.1, 0.3, bristle);
  return clamp(lc, 0.0, 4.0);
}`,
  ink: {
    ...baseInk,
    color: [0.05, 0.07, 0.18],
    color2: [0.05, 0.07, 0.18],
    width: 0.9,
    widthVar: 0.6,
    breaks: 0.22,
    softness: 0.45,
    frequency: 3.0,
  },
};
