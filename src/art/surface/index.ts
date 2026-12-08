import { ArtStyle, baseInk } from '../types';

/**
 * Surface — soft, matte Gaussian molecular surface tuned for small molecules and natural products.
 */
export const surfaceStyle: ArtStyle = {
  id: 'surface',
  label: 'Surface',
  technique: 'Soft Gaussian molecular surface over all heavy atoms in pale lavender-white, with shaded pockets, violet-blue creases and a thin soft contour.',
  mesh: 'surface',
  surface: { sigma: 0.88, iso: 0.34, spacing: 0.22 },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y;
  vec3 lit = lin(vec3(0.955, 0.955, 0.985));
  vec3 mid = lin(vec3(0.85, 0.85, 0.93));
  vec3 shade = lin(vec3(0.60, 0.60, 0.77));
  vec3 crease = lin(vec3(0.50, 0.47, 0.90));
  float L = halfLambert(s.n);
  float sky = s.n.y * 0.5 + 0.5;
  float light = clamp(0.55 * L + 0.45 * sky, 0.0, 1.0);
  vec3 c = mix(shade, mid, sstep(0.18, 0.58, light));
  c = mix(c, lit, sstep(0.55, 0.9, light));
  float groove = sstep(0.06, 0.6, far);
  c = mix(c, shade * 0.9, groove * 0.75);
  c = mix(c, crease, sstep(0.45, 0.9, near) * 0.6);
  float rim = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.6);
  c = mix(c, lin(vec3(0.62, 0.62, 0.93)), rim * 0.62);
  return c;
}`,
  ink: { ...baseInk, color: [0.45, 0.43, 0.80], color2: [0.52, 0.5, 0.86], width: 0.9, opacity: 0.6, softness: 1.0 },
};
