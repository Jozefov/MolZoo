import { ArtStyle, baseInk } from '../types';

/**
 * Glass — blown dichroic glass atoms and rods with depth-peeled absorption, refraction, and studio highlights.
 */
export const glassStyle: ArtStyle = {
  id: 'glass',
  label: 'Glass',
  technique: 'Tinted blown glass: rings and heteroatoms take colour A, aliphatic chains colour B; colour deepens with glass thickness with refracted see-through layers and studio highlights.',
  mesh: 'smooth',
  molecule: { atomScale: 1.15, bondScale: 1.15, sphereLat: 18, sphereLon: 26, bondSegs: 18, aromaticRings: true },
  glass: { colors: [[0.95, 0.36, 0.74], [0.47, 0.38, 0.95]], density: 1.45, refraction: 14 },
  art: {
    note: 'hand-blown Murano glass: bonds dissolve into a single continuous molten dichroic glass sculpture.',
    surface: { sigma: 0.78, iso: 0.26, spacing: 0.20, maxPoints: 2.0e6, bondBridges: true, swellHetero: 1.28, irregular: 0.24 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  // Smooth blend when in Murano surface Art mode (avoids voxel seams), crisp role split on rods/atoms
  float isSurf = step(0.999, s.faceY) * (1.0 - step(1e-4, s.around));
  float body = mix(sstep(0.5, 1.5, s.ss + 0.5), sstep(0.15, 0.85, clamp(s.across + s.phys.w, 0.0, 1.0)), isSurf);
  float top = sstep(0.45, 0.8, abs(s.faceY));
  float facing = clamp(dot(s.n, s.v), 0.0, 1.0);
  vec3 a = lin(uColA), b = lin(uColB);
  float turn = pow(1.0 - facing, 1.4);
  vec3 bar = mix(a, b, clamp(turn * 0.35 + (1.0 - top) * 0.25, 0.0, 1.0));
  float e = abs(s.across);
  float edge = top * sstep(0.84, 0.93, e);
  float seam = top * sstep(0.66, 0.76, e) * (1.0 - sstep(0.78, 0.86, e));
  bar = mix(bar, vec3(1.0), edge * 0.45) * (1.0 - seam * 0.10);
  vec3 loop = mix(b, a, 0.25 + 0.6 * sstep(0.3, 0.7, vnoise1(s.t * 0.35 + s.seed)));
  loop = loop * loop * mix(loop, vec3(1.0), 0.35);
  vec3 t = mix(loop, bar, body);
  float cut = step(0.5, s.arrow);
  return mix(t, a * a * 0.16, cut);
}`,
  ink: { ...baseInk, color: [0.36, 0.06, 0.36], color2: [0.24, 0.1, 0.5], width: 0.6, opacity: 0.55, softness: 0.4 },
};
