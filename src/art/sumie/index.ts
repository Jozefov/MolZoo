import { ArtStyle, baseInk } from '../types';

/**
 * Sumi-e — black ink brush painting.
 * Each ribbon is a brush stroke: the brush is loaded with ink at the start of a stroke and runs
 * dry along it (ink load as a saw-tooth over arc length), so tone goes from wet black to grey
 * dry-brush with white bristle streaks along the chain; some strokes are diluted to grey; every
 * bristle runs dry at its own point, so strokes fray into streaks towards their end. Edges break up into the paper (dry brush), no separate outline.
 */
export const sumieStyle: ArtStyle = {
  id: 'sumie',
  label: 'Sumi-e',
  technique: 'Zen Sumi-e 3D brush painting: wet-to-dry black ink ribbons fraying into flying-white brush wisps, calligraphic bamboo leaves, ink spatter and a vermilion hanko stamp.',
  mesh: 'smooth',
  painterArt: 'sumie',
  palette: {
    colors: [[0.06, 0.06, 0.07], [0.82, 0.14, 0.10]],
    presets: [
      ['Kyoto Ink', '#0f0f12', '#d1241a'],
      ['Indigo Sumi', '#14264a', '#c92a20'],
      ['Pine Soot', '#162922', '#bf331f'],
      ['Sepia Scroll', '#3b281c', '#b8291c'],
      ['Plum Ink', '#331733', '#d93848'],
    ],
  },
  molecule: { atomScale: 1.05, bondScale: 1.05, aromaticRings: true },
  flow: { width: 0.64, thickness: 0.13, flatness: 10, smooth: 0.38, flare: 0.65, taperEnds: true, faceCamera: true },
  art: {
    note: 'wild zen calligraphy: sweeping continuous ink-brush ribbons flaring from wet black to dry-brush tips.',
    flow: { width: 0.90, thickness: 0.12, flatness: 12, smooth: 0.48, flare: 1.1, wave: { amp: 0.45, freq: 0.7 }, taperEnds: true, faceCamera: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  // Appended 3D Sumi-e flying-white ink wisps (ss=3), calligraphic bamboo leaves (ss=4) & vermilion Japanese hanko seal (ss=5)!
  if (s.ss > 4.5) {
    // Traditional carved vermilion Japanese hanko chop seal!
    float inner = step(0.12, X) * step(X, 0.88) * step(0.12, Y) * step(Y, 0.88);
    float sealStroke = step(0.50, vnoise2(vec2(X * 7.0, Y * 7.0) + s.seed * 3.0));
    vec3 verm = lin(uColB);
    return mix(verm, vec3(0.98, 0.96, 0.92), inner * sealStroke * 0.78);
  }
  if (s.ss > 3.5) {
    // Sleek Zen black-ink bamboo leaf & bold calligraphy brush flicks (rich wet ink -> tapering dry tip!)
    float u = clamp(s.run.x, 0.0, 1.0);
    float inkAmt = (0.96 - 0.38 * u) * (0.78 + 0.22 * clamp(s.across, 0.0, 1.0));
    return lin(mix(vec3(0.96, 0.95, 0.93), uColA, clamp(inkAmt, 0.0, 1.0)));
  }
  if (s.ss > 2.5) {
    // Flying-white dry-brush ink wisps & dynamic ink-fling splatter droplets
    float u = clamp(s.run.x, 0.0, 1.0);
    float inkAmt = 0.90 * (1.0 - 0.52 * u);
    return lin(mix(vec3(0.96, 0.95, 0.93), uColA, clamp(inkAmt, 0.0, 1.0)));
  }
  float off = hash11(s.chain + s.seed) * 3.0;
  float piece = step(0.5, s.run.y);   // art mode: every helix / strand / loop is one stroke, loaded once
  float id = mix(floor(X / 22.0 + off), s.run.y, piece);
  float u = mix(fract(X / 22.0 + off), s.run.x, piece);                       // 0 = brush lands, 1 = brush lifts
  float hh = hash11(id * 0.618 + s.chain * 1.37 + floor(s.seed));
  // Bold Zen contrast: most strokes carry rich loaded sumi ink, alternating with silver-charcoal ink wash (never invisible white!)
  float full = step(s.ss > 1.5 ? 0.16 : 0.28, hh);
  float faint = step(hash11(id * 2.9 + s.chain * 0.7 + 9.0), 0.32) * (1.0 - full);
  float load = mix(mix(0.76, 0.48, faint), 1.0, full) * (s.faceY < 0.0 ? 0.86 : 1.0);
  float wet = load * (1.0 - 0.26 * sstep(0.35, 1.0, u));
  // bristles: fine streaks along the stroke; each bristle runs out of ink at its own point
  float by = Y * (2.6 + 1.6 * hash11(id * 7.7 + 1.0)) + vnoise1(X * 0.07 + id) * 1.6;
  float bid = floor(by);
  float bh = hash11(bid * 1.7 + id * 3.1 + 0.5);
  float dryAt = 0.48 + 0.75 * bh;
  float dry = sstep(dryAt - 0.10, dryAt + 0.14, u + 0.20 * (vnoise1(X * 0.45 + bid * 7.0) - 0.5));
  float gapW = 0.08 + 0.26 * hash11(bid * 5.3 + id) * hash11(bid * 2.9 + id + 4.0);
  float white = dry * (1.0 - sstep(gapW - 0.08, gapW + 0.08, abs(fract(by) - 0.5)));
  // flying white: broken, skipping ink where the brush moves fast
  float a = abs(s.across);
  float skip = sstep(0.56, 0.72, vnoise2(vec2(X * 0.30, by * 0.9) + id * 3.0));
  white = max(white, skip * max(sstep(0.45, 1.0, u), sstep(0.68, 0.98, a)));
  float head = 1.0 - sstep(0.0, 0.12, u);
  float pool = sstep(0.70, 1.0, a) * (1.0 - sstep(0.1, 0.5, u));
  float tone = wet * (1.0 - 0.76 * white) + 0.14 * head + 0.12 * pool;
  tone += (vnoise2(vec2(X * 0.5, Y * 2.5) + id) - 0.5) * 0.08;
  tone *= 0.92 + 0.18 * fbm2(vec2(X * 0.04, Y * 0.2) + id);
  return lin(mix(vec3(0.97, 0.96, 0.94), uColA, clamp(tone, 0.0, 1.0)));
}`,
  ink: { ...baseInk, color: [0.05, 0.05, 0.06], color2: [0.25, 0.25, 0.27], width: 0, widthVar: 0, breaks: 0, opacity: 0, softness: 0.6, frequency: 1.2, dissolve: 0.0, dissolveWidth: 0.0 },
};
