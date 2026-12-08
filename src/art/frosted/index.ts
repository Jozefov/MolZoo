import { ArtStyle, baseInk } from '../types';

/**
 * Frosted — atom-level bumpy molecular surface in frosted orange glass, lit from within.
 */
export const frostedStyle: ArtStyle = {
  id: 'frosted',
  label: 'Frosted',
  technique: 'Bumpy atom-level surface in frosted orange glass: saturated middles, broad pale glowing rims, burnt orange recesses and translucent overlapping lobes.',
  mesh: 'surface',
  surface: { sigma: 0.56, iso: 0.14, spacing: 0.2, maxPoints: 2.0e6, irregular: 0.55, softProbe: true },
  wax: { density: 0.95, clear: 0.72, layers: 0.0, frost: 0.45, behind: 0.34, soft: 2.8 },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  vec3 umber = lin(vec3(0.66, 0.30, 0.08));
  vec3 deep = lin(vec3(0.78, 0.34, 0.08));
  vec3 orange = lin(vec3(0.90, 0.47, 0.16));
  vec3 apricot = lin(vec3(0.94, 0.60, 0.32));
  vec3 peach = lin(vec3(0.98, 0.80, 0.64));
  vec3 frostW = lin(vec3(1.00, 0.93, 0.86));
  vec3 key = normalize(vec3(-0.55, 0.62, 0.56));
  float d = dot(s.n, key);
  float wrap = clamp((d + 1.3) / 2.3, 0.0, 1.0);
  float contact = sstep(0.12, 0.70, near);
  float recess = sstep(0.08, 0.62, far);
  float cleft = sstep(0.05, 0.45, wide);
  float shadow = clamp(0.35 * contact + 0.60 * recess + 0.70 * cleft, 0.0, 1.0);
  float exposed = 1.0 - sstep(0.05, 0.28, wide);
  float patchy = clamp(0.5 + clamp(dot(s.canvas, vec2(-0.64, 0.77)) / 18.0, -0.32, 0.32) + 0.9 * (fbm2(s.canvas * 0.14 + s.seed * 1.7) - 0.5), 0.0, 1.0);
  float lit = clamp(wrap * (1.0 - 0.72 * shadow) * (0.62 + 0.38 * exposed) + 0.72 * (patchy - 0.5), 0.0, 1.0);
  vec3 c = mix(umber, deep, sstep(-0.05, 0.22, lit));
  c = mix(c, orange, sstep(0.08, 0.46, lit));
  c = mix(c, apricot, sstep(0.40, 0.68, lit));
  c = mix(c, peach, sstep(0.64, 0.94, lit) * 0.75);
  float mott = fbm2(s.canvas * 0.8 + s.on.xy * 1.9 + s.seed);
  c *= 1.0 + (mott - 0.5) * 0.32;
  c *= 1.0 + (vnoise2(s.canvas * 12.0 + s.on.xy * 2.5 + s.seed) - 0.5) * 0.20;
  float e = 1.0 - clamp(dot(s.n, s.v), 0.0, 1.0);
  float ring = sstep(0.10, 0.22, e) * (1.0 - sstep(0.26, 0.40, e));
  c = mix(c, c * vec3(0.95, 0.80, 0.66), ring * 0.40);
  float rim = sstep(0.28, 0.62, e);
  float uneven = 0.45 + 1.0 * vnoise2(s.canvas * 1.4 + s.on.yz * 2.3 + s.seed);
  vec3 glow = mix(mix(c, sqrt(c), 0.8), mix(peach, frostW, 0.55), 0.25 + 0.75 * (1.0 - shadow) * sstep(0.15, 0.5, lit));
  c = mix(c, glow, clamp(rim * uneven * (0.55 + 0.45 * lit) * (1.0 - 0.85 * shadow), 0.0, 1.0));
  float top = pow(max(dot(s.n, normalize(key + s.v)), 0.0), 2.0) * sstep(0.30, 0.62, vnoise2(s.canvas * 2.2 + s.on.xz * 2.7 + s.seed * 3.1));
  c = mix(c, mix(peach, frostW, 0.6), top * (0.15 + 0.35 * exposed) * patchy * (1.0 - shadow));
  return c;
}`,
  ink: { ...baseInk, color: [0.75, 0.38, 0.14], color2: [0.8, 0.42, 0.16], width: 0.6, opacity: 0.1, softness: 1.2 },
};
