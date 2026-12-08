import { ArtStyle, baseInk } from '../types';

/**
 * Scientific CPK pastel drawing: authentic element colours (charcoal carbon, crimson oxygen,
 * cobalt nitrogen, gold sulfur, tangerine phosphorus, emerald halogens) with soft hand-drawn
 * pastel-on-paper shading, crisp ink contours, and explicit multi-order / aromatic bonds.
 */
export const normalStyle: ArtStyle = {
  id: 'normal',
  label: 'Scientific',
  technique: 'Hand-drawn CPK chemistry: element-coloured atoms and multi-order/aromatic bonds, crisp pen contour and soft pastel-on-paper shading.',
  mesh: 'smooth',
  molecule: { aromaticRings: true },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  // Authentic CPK element colours lifted slightly into a warm pastel-on-paper palette
  vec3 cpk = mix(s.elem.rgb, vec3(0.95, 0.94, 0.92), 0.14);
  // Subtle warmth on aromatic ring carbons so conjugated scaffolds read gently against aliphatic chains
  float isRingC = step(0.5, s.ss) * step(s.ss, 1.5);
  vec3 base = mix(cpk, mix(cpk, vec3(0.42, 0.45, 0.50), 0.35), isRingC);
  float L = halfLambert(s.n);
  // Broad half-tone + deeper shade on turned-away faces + soft rim lift
  vec3 c = base * mix(0.68, 1.04, sstep(0.22, 0.78, L));
  c = mix(c, base * base * 0.88, 0.42 * (1.0 - sstep(0.05, 0.42, L)));
  // Pastel-on-paper grain and gentle specular highlight on lit atom crowns
  float X = s.phys.x, Y = s.phys.y;
  float stroke = fbm2(vec2(X * 0.55, Y * 2.8) + s.seed);
  float tooth = vnoise2(vec2(X, Y) * 6.5 + s.seed * 3.1);
  float bare = sstep(0.56, 0.88, 0.6 * stroke + 0.4 * tooth) * (0.10 + 0.30 * sstep(0.52, 0.95, L));
  c = mix(c, vec3(1.0), bare);
  c *= 0.96 + 0.08 * stroke;
  vec3 col = lin(clamp(c, 0.0, 1.0));
  col += vec3(0.16) * blinn(s.n, s.v, 42.0);
  return col;
}`,
  ink: {
    ...baseInk,
    width: 1.3,
    widthVar: 0.25,
    wobble: 0.3,
    crease: 0.55,
    softness: 0.45,
    frequency: 1.3,
    color: [0.13, 0.11, 0.10],
    color2: [0.13, 0.11, 0.10],
  },
};
