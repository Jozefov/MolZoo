import { ArtStyle, baseInk } from '../types';

/**
 * Katsushika Hokusai — ukiyo-e woodblock.
 * Flat printed colour: cream paper on the outer faces of ribbons, Prussian/indigo on the
 * inner faces and on strands, with a bokashi (graded blue) wiped along each strand; carved
 * parallel lines in the shaded turns and rows of wave-crest scallops with pale foam edges on the
 * blue blocks (drawn on the ribbons only); crisp, even indigo key-block line.
 * No wave, cartouche or seal is drawn — only the protein.
 */
export const hokusaiStyle: ArtStyle = {
  id: 'hokusai',
  label: 'Hokusai',
  technique: 'The Great Wave 3D woodblock: curling Prussian-blue ocean wave crests bursting into jagged white sea-foam talons, airborne spray droplets and a vermilion Edo cartouche seal.',
  mesh: 'smooth',
  painterArt: 'hokusai',
  palette: {
    colors: [[0.13, 0.33, 0.56], [0.78, 0.14, 0.10]],
    presets: [
      ['Kanagawa Indigo', '#21548f', '#c7241a'],
      ['Red Fuji', '#b83724', '#1d4375'],
      ['Emerald Sea', '#1a6661', '#cc3b26'],
      ['Wisteria Wave', '#4a3a7d', '#c4334b'],
      ['Midnight Ink', '#1a2747', '#d94826'],
    ],
  },
  molecule: { atomScale: 1.05, bondScale: 1.05, aromaticRings: true },
  flow: { width: 0.72, thickness: 0.14, flatness: 12, smooth: 0.32, taperEnds: true, faceCamera: true },
  art: {
    note: 'the great wave: wide cresting woodblock ribbons curving continuously with carved ocean scallops.',
    flow: { width: 0.98, thickness: 0.15, flatness: 12, smooth: 0.42, flare: 0.9, wave: { amp: 0.62, freq: 0.75 }, taperEnds: true, faceCamera: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  vec3 paper = lin(vec3(0.96, 0.92, 0.82));
  vec3 paperShade = lin(vec3(0.86, 0.80, 0.68));
  vec3 indigo = lin(uColA * 0.48);
  vec3 prussian = lin(uColA);
  vec3 pale = lin(mix(uColA, vec3(0.86, 0.92, 0.95), 0.52));
  // Appended 3D Hokusai Great Wave crests (ss=3), jagged white sea-foam talons & spray (ss=4), vermilion Edo seal (ss=5)!
  if (s.ss > 4.5) {
    // Vermilion Japanese Edo woodblock cartouche seal with subtle carved calligraphy lines
    float border = step(0.10, X) * step(X, 0.90) * step(0.08, Y) * step(Y, 0.92);
    float glyph = step(0.54, vnoise2(vec2(X * 6.0, Y * 14.0) + s.seed));
    vec3 sealRed = lin(uColB);
    return mix(sealRed, paper, border * glyph * 0.72);
  }
  if (s.ss > 3.5) {
    // Jagged Great Wave white sea-foam talons & spray droplets
    return mix(paperShade, paper, 0.65 + 0.35 * halfLambert(s.n));
  }
  if (s.ss > 2.5) {
    // Curling 3D Great Wave body with iconic woodblock bokashi gradient & carved blue stripes!
    float fu = clamp(s.run.x, 0.0, 1.0);
    float stripe = 1.0 - sstep(0.08, 0.18, abs(fract(Y * 2.2 + 0.4 * sin(X * 0.6)) - 0.5));
    vec3 col = mix(indigo, prussian, smoothstep(0.0, 0.58, fu));
    col = mix(col, pale, smoothstep(0.52, 0.88, fu));
    col = mix(col, paper, smoothstep(0.82, 0.98, fu));
    col = mix(col, indigo * 0.75, stripe * 0.48 * (1.0 - smoothstep(0.75, 0.95, fu)));
    return col;
  }
  if (abs(s.faceY) < 0.45) return lin(uColA * 0.82);
  float L = halfLambert(s.n);
  vec3 deep = lin(uColA * 0.82), mid = lin(mix(uColA, vec3(0.55, 0.72, 0.86), 0.36));
  vec3 c;
  // carved lines: the block cutter's parallel strokes, following the ribbon in long gentle curves
  float carve = abs(fract(Y * 2.6 + 0.35 * sin(X * 0.22 + s.seed)) - 0.5);
  float line = 1.0 - sstep(0.06, 0.13, carve);
  // wave crests: rows of scallops (seigaiha) with pale foam edges, printed on the blue blocks
  float row = floor(X / 2.2);
  vec2 sp = vec2(fract(X / 2.2) - 0.5, fract(Y / 2.2 + 0.5 * mod(row, 2.0)) - 0.5) * 2.2;
  float sr = length(sp - vec2(-1.1, 0.0));
  float foam = 1.0 - sstep(0.07, 0.16, abs(fract(sr * 1.55) - 0.5));
  if (s.ss > 1.5) {
    // strands: Prussian blue with bokashi (wiped gradation) from deep at the tail to pale at the arrow, and wave scallops
    float bok = sstep(0.0, 1.0, fract(X / 26.0 + hash11(s.chain + s.seed)));
    c = mix(deep, mid, 0.25 + 0.75 * bok * step(0.5, L) + 0.2 * (1.0 - step(0.5, L)));
    c = mix(c, pale, foam * 0.75);
    c = mix(c, indigo, sstep(0.60, 0.90, abs(s.across)) * 0.8);   // straight bokashi along the edge
  } else if (s.ss > 0.5) {
    // helices: paper face with fine indigo carved lines in the shaded turns, blue underside with foam scallops
    vec3 face = mix(paper, paperShade, step(L, 0.42));
    face = mix(face, prussian, line * step(L, 0.52) * 0.85);
    vec3 under = mix(mix(deep, mid, step(0.45, L)), pale, foam * 0.7);
    c = s.faceY >= 0.0 ? face : under;
  } else {
    c = L < 0.42 ? mix(paperShade, prussian, line * 0.6) : paper;
  }
  // printed from wood: the block's grain shows in the colour, and the ink sits unevenly on the paper
  float grain = fbm2(vec2(X * 0.10 + s.seed, Y * 4.5));
  float blue = step(c.b, 0.6) * step(c.r, 0.5);
  c = mix(c, c * (0.80 + 0.40 * grain), 0.75 * blue);
  c = mix(c, paper, blue * 0.28 * sstep(0.62, 0.80, vnoise2(vec2(X * 0.9, Y * 3.0) + s.seed * 3.0)));
  return c;
}`,
  ink: { ...baseInk, color: [0.1, 0.11, 0.14], color2: [0.1, 0.11, 0.14], width: 1.55, widthVar: 0.18, softness: 0.25, frequency: 0.8, misregister: [0, 0] },
};
