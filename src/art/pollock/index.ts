import { ArtStyle, baseInk } from '../types';

/**
 * Jackson Pollock — poured paint anchored to the fold (follows the owner's concept sheet).
 * The fold itself is a bold, saturated chrome-yellow/orange poured ribbon, mottled with navy and
 * red-orange paint that pooled on it. Around it (display geometry from geometry/splatter.ts):
 * thin looping navy/red skeins that follow the backbone, long flung lines that end in round
 * blobs, and fine round spatter — all built from the backbone spline, never a background.
 */
export const pollockStyle: ArtStyle = {
  id: 'pollock',
  label: 'Pollock',
  technique: 'Action painting: chrome-yellow/orange enamel over the molecular skeleton with looping navy and red paint skeins, flung lines and spatter droplets.',
  mesh: 'splatter',
  palette: {
    colors: [[0.97, 0.74, 0.05], [0.89, 0.27, 0.10]],
    presets: [
      ['No. 5 Gold & Red', '#f7bd0d', '#e3451a'],
      ['Blue Poles', '#1c4da8', '#eb4028'],
      ['Autumn Rhythm', '#d99843', '#291e17'],
      ['Convergence', '#f2cf1d', '#2466cc'],
      ['Neon Drip', '#e62e8a', '#00c2b8'],
    ],
  },
  splatter: { seed: 0, layers: 5, drops: 9, dropReach: 10, dropSize: 0.45, flickReach: 34, density: 1.3, flickDots: true },
  molecule: { atomScale: 0.92, bondScale: 0.98, aromaticRings: false },
  flow: { width: 0.48, thickness: 0.22, flatness: 4, smooth: 0.42, flare: 0.7, taperEnds: true, faceCamera: false },
  art: {
    note: 'poured action gesture: whiplash undulating enamel ribbons tangled in flung paint skeins.',
    flow: { width: 0.62, thickness: 0.24, flatness: 4, smooth: 0.5, flare: 1.1, wave: { amp: 0.58, freq: 1.05 }, taperEnds: true, faceCamera: false },
  },
  surfaceGLSL: /* glsl */ `
vec3 paint(float layer){
  // navy, primary pour (uColA), accent splatter (uColB), bright highlight, navy-black
  return layer < 0.5 ? vec3(0.08, 0.13, 0.30) : (layer < 1.5 ? uColA : (layer < 2.5 ? uColB : (layer < 3.5 ? mix(uColA, vec3(1.0, 0.94, 0.62), 0.35) : vec3(0.06, 0.08, 0.18))));
}
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  vec3 c;
  if (s.ss > 2.5) {
    c = paint(s.ss - 3.0);
    return lin(c);                                   // skeins, flung lines and spatter: flat enamel
  }
  // the poured ribbon: chrome yellow with orange streaks along the pour
  // flat poured enamel: chrome yellow, with irregular orange pools (no lengthwise airbrush streaks)
  float bleed = (vnoise2(vec2(X * 6.0, Y * 6.0) + s.seed) - 0.5) * 0.05;   // ragged pool edges
  float pool = fbm2(vec2(X * 0.45, Y * 0.9) + s.seed) + bleed;
  c = uColA;   // primary pour leads
  if (pool > 0.74) c = mix(uColA, uColB, 0.45);
  // navy and accent paint pooled on the ribbon in irregular patches
  float navy = fbm2(vec2(X * 0.42, Y * 1.0) + s.seed * 3.0 + s.chain * 7.0);
  float red = fbm2(vec2(X * 0.45, Y * 1.4) + s.seed * 5.0 + 40.0);
  navy += bleed;
  if (navy > 0.57) c = vec3(0.11, 0.16, 0.29);
  else if (red > 0.62) c = uColB;
  // fine flicked dots on the ribbon
  vec2 g = vec2(X, Y) * 2.2;
  vec2 gi = floor(g);
  vec2 o = hash22(gi + s.seed) - 0.5;
  if (length(fract(g) - 0.5 - o * 0.5) < 0.1 * hash12(gi * 1.7)) c = paint(hash12(gi) > 0.5 ? 0.0 : 2.0);
  // enamel has some body: gentle light, a wet sheen on top
  return lin(c);   // flat enamel, no modelling
}`,
  ink: { ...baseInk, color: [0.06, 0.08, 0.18], color2: [0.06, 0.08, 0.18], width: 0.7, widthVar: 0.6, breaks: 0.35, opacity: 0.8, softness: 0.4, frequency: 2.0 },
};
