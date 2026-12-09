import { ArtStyle, baseInk } from '../types';

/**
 * Carved Wood / Driftwood Totem — interlocking chiseled wooden slabs & twisted struts
 * with 3D procedural annual wood grain rings, warm walnut/birch/ebony contrast, and gouge marks.
 */
export const woodcutStyle: ArtStyle = {
  id: 'woodcut',
  label: 'Carved Wood',
  category: 'sculptural',
  technique: 'Hand-carved sculptural wood totem: irregular chiseled slabs and twisted struts in walnut, pale birch and charred ebony with 3D annual growth rings.',
  mesh: 'abstract',
  abstract: { kind: 'totem', intensity: 1.02 },
  art: {
    note: 'bold brutalist driftwood totem: oversized hand-hewn slabs and dramatic twisted carved beams.',
    stretch: 1.22,
    abstract: { kind: 'totem', intensity: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  // Three sculptural wood species by chemical role: warm walnut rings, pale birch chains, charred shou-sugi-ban heteroatoms
  vec3 birchLight = vec3(0.90, 0.78, 0.60), birchDark = vec3(0.68, 0.52, 0.34);
  vec3 walnutLight = vec3(0.60, 0.38, 0.22), walnutDark = vec3(0.28, 0.15, 0.08);
  vec3 charLight = vec3(0.24, 0.21, 0.19), charDark = vec3(0.08, 0.07, 0.07);

  vec3 lightW = s.ss > 1.5 ? charLight : (s.ss > 0.5 ? walnutLight : birchLight);
  vec3 darkW  = s.ss > 1.5 ? charDark  : (s.ss > 0.5 ? walnutDark  : birchDark);

  // 3D concentric annual wood grain rings warped along the sculpture
  vec2 wp = vec2(s.phys.x * 0.32, s.phys.y * 1.45 + s.phys.z * 0.4) + s.seed;
  float warp = fbm2(wp * 0.9) * 2.2;
  float rings = fract((length(vec2(wp.x * 0.5, wp.y * 2.4)) + warp) * 1.8);
  float grain = sstep(0.15, 0.55, rings) * (1.0 - sstep(0.75, 0.95, rings));
  // Fine longitudinal wood pores & hand-chisel gouge streaks
  float pores = vnoise2(vec2(s.phys.x * 1.8, s.phys.y * 18.0) + s.seed);
  float gouge = vnoise2(vec2(s.phys.x * 1.1, s.phys.y * 2.2) + s.seed * 3.1);

  vec3 wood = mix(darkW, lightW, grain * 0.78 + 0.22 * pores);
  wood *= 0.88 + 0.22 * gouge;

  float L = halfLambert(s.n);
  vec3 c = lin(wood) * (0.45 + 0.68 * L);
  // Subtle beeswax-rubbed satin sheen along the grain
  c += lin(lightW) * blinn(s.n, s.v, 28.0) * 0.18;
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.14, 0.09, 0.06],
    color2: [0.22, 0.14, 0.09],
    width: 1.15,
    widthVar: 0.35,
    wobble: 0.35,
    crease: 0.6,
    opacity: 0.78,
    softness: 0.45,
  },
};
