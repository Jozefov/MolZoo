import { ArtStyle, baseInk } from '../types';

/**
 * Living Coral — organic reef / calcareous polyp growth sprouting irregularly over the molecule.
 */
export const coralStyle: ArtStyle = {
  id: 'coral',
  label: 'Coral',
  category: 'sculptural',
  technique: 'Organic reef coral sculpture: irregular budding polyps with porous Voronoi sponge cavities, sun-bleached ivory tips, warm terracotta bodies and crimson crevices.',
  mesh: 'surface',
  surface: { sigma: 0.64, iso: 0.22, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, budding: 0.85, irregular: 0.65, swellHetero: 1.25, softProbe: true },
  art: {
    note: 'wild reef bloom: dense branching coral nodules completely transforming the silhouette into a deep-sea organism.',
    surface: { sigma: 0.58, iso: 0.19, spacing: 0.20, maxPoints: 2.4e6, bondBridges: true, budding: 1.0, irregular: 0.85, swellHetero: 1.4, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
float voronoiPore(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 r = o + hash22(i + o) * 0.82 - f;
    d1 = min(d1, dot(r, r));
  }
  return sqrt(d1);
}
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  vec3 crimson = lin(vec3(0.56, 0.12, 0.14));
  vec3 coral = lin(vec3(0.92, 0.38, 0.30));
  vec3 peach = lin(vec3(0.97, 0.68, 0.54));
  vec3 bone = lin(vec3(0.96, 0.92, 0.84));

  // True 3D triplanar porous coral skeleton texture (zero stretching on steep walls!)
  vec3 wp = vObjPos * 1.9 + s.seed;
  vec3 w = abs(s.on);
  w = pow(w, vec3(4.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  float pore = voronoiPore(wp.yz) * w.x + voronoiPore(wp.xz) * w.y + voronoiPore(wp.xy) * w.z;
  float hole = 1.0 - sstep(0.16, 0.36, pore);
  float ridge = sstep(0.34, 0.54, pore);

  // Calcareous tips bleach toward warm bone-ivory; deep recesses turn rich anemone crimson
  float recess = clamp(0.45 * sstep(0.10, 0.72, near) + 0.55 * sstep(0.08, 0.62, far) + 0.45 * sstep(0.06, 0.45, wide), 0.0, 1.0);
  float exposed = 1.0 - sstep(0.05, 0.34, wide);
  float L = clamp((dot(s.n, normalize(KEY)) + 0.55) / 1.55, 0.0, 1.0);

  vec3 base = mix(coral, peach, exposed * 0.55 + 0.25 * fbm2(s.canvas * 0.5 + s.seed));
  base = mix(base, bone, exposed * sstep(0.55, 0.92, L) * 0.65);
  base = mix(base, crimson, recess * 0.85);
  // Darken inside every coral polyp pore, lighten calcareous ridges
  base *= 1.0 - 0.52 * hole;
  base = mix(base, bone, ridge * 0.18 * (1.0 - recess));

  vec3 c = base * (0.48 + 0.62 * L);
  float rim = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.5);
  c = mix(c, peach, rim * 0.35 * (1.0 - recess));
  return c;
}`,
  ink: { ...baseInk, color: [0.42, 0.12, 0.12], color2: [0.62, 0.26, 0.20], width: 0.65, opacity: 0.28, softness: 0.9 },
};
