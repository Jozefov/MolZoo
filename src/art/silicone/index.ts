import { ArtStyle, baseInk } from '../types';

/**
 * Soft Silicone — Apple industrial-design liquid-silicone elastomer sculpture.
 * Seamless fillet-blended cushions with powdery matte velvet-touch subsurface lighting,
 * zero harsh outlines, and serene pastel elastomer palettes.
 */
export const siliconeStyle: ArtStyle = {
  id: 'silicone',
  label: 'Silicone',
  category: 'sculptural',
  technique: 'Soft-touch molded silicone elastomer: seamless pillowed cushions with powdery matte subsurface scatter, gentle ambient creases and whisper-soft studio light.',
  mesh: 'surface',
  surface: { sigma: 0.86, iso: 0.27, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.12, irregular: 0.08, softProbe: true },
  wax: { density: 1.45, clear: 0.38, layers: 0.0, frost: 0.65, behind: 0.22, soft: 2.8, gloss: 0.0 },
  palette: {
    colors: [[0.96, 0.64, 0.56], [0.94, 0.89, 0.83]],
    presets: [
      ['Coral & Cream', '#f5a38f', '#f0e3d4'],
      ['Sage & Mist', '#8eb8a2', '#dde8e1'],
      ['Lavender', '#b8a3e6', '#ebe4f7'],
      ['Sky & Cloud', '#7fb4e8', '#e0edf7'],
      ['Apricot', '#f2b179', '#f7e5cf'],
      ['Obsidian', '#3b3e47', '#6c7280'],
    ],
  },
  art: {
    note: 'inflated pillow object: hyper-smooth seamless silicone bean where every bond dissolves into a continuous tactile cushion.',
    surface: { sigma: 1.12, iso: 0.30, spacing: 0.22, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.32, irregular: 0.24, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y, wide = s.phys.z;
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);
  // Buttery-smooth airbrushed two-tone silicone molding using smooth Gaussian heteroatom & ring weights
  float ringW = clamp(s.across, 0.0, 1.0);
  float hetW = clamp(s.phys.w, 0.0, 1.0);
  float tone = clamp(0.12 + 0.82 * hetW + 0.30 * ringW + 0.16 * (fbm2(s.canvas * 0.14 + s.seed) - 0.5), 0.0, 1.0);
  vec3 base = mix(colB, colA, sstep(0.10, 0.90, tone));

  // Broad, ultra-soft studio dome + gentle warm key light (classic Apple product lighting)
  float L = clamp((dot(s.n, normalize(KEY)) + 0.85) / 1.85, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float shade = clamp(0.52 * L + 0.48 * sky, 0.0, 1.0);

  // Soft crevice occlusion that warms slightly instead of turning muddy grey
  float ao = clamp(0.35 * sstep(0.10, 0.72, near) + 0.45 * sstep(0.08, 0.62, far) + 0.40 * sstep(0.06, 0.45, wide), 0.0, 1.0);
  vec3 deep = base * base * 0.78;
  vec3 c = mix(deep, base * 1.06, shade * (1.0 - 0.52 * ao));

  // Powdery matte rubber micro-scatter + velvety soft Fresnel rim
  float e = 1.0 - clamp(dot(s.n, s.v), 0.0, 1.0);
  float rim = pow(e, 2.2);
  vec3 velvet = mix(base, vec3(1.0), 0.42);
  c = mix(c, velvet, rim * (0.48 - 0.28 * ao));

  // Ultra-fine matte elastomer bead texture (imperceptible up close, deeply tactile overall)
  float grain = vnoise2(s.canvas * 24.0 + s.on.xy * 6.0 + s.seed);
  c *= 0.975 + 0.05 * grain;
  return c;
}`,
  ink: { ...baseInk, color: [0.55, 0.46, 0.44], color2: [0.52, 0.48, 0.48], width: 0.4, opacity: 0.10, softness: 1.5 },
};
