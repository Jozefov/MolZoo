import { ArtStyle, baseInk } from '../types';

/**
 * Foil Balloon — over-inflated Jeff Koons anodized mylar balloon-animal sculpture.
 * Puffed chambers, pinched seam creases, radial crinkles, and bold metallic sheen.
 */
export const balloonStyle: ArtStyle = {
  id: 'balloon',
  label: 'Balloon',
  category: 'sculptural',
  technique: 'Inflated anodized mylar balloon sculpture: chubby puffed chambers with pinched bond seams, subtle foil crinkles and bright metallic studio reflections.',
  mesh: 'abstract',
  abstract: { kind: 'balloon', intensity: 1.05 },
  palette: {
    colors: [[0.96, 0.18, 0.56], [0.98, 0.76, 0.18]],
    presets: [
      ['Koons Pink & Gold', '#f52e8f', '#fac22e'],
      ['Cyan & Violet', '#16c8f5', '#7e42f5'],
      ['Acid Lime & Orange', '#7ce822', '#ff6e24'],
      ['Cobalt & Silver', '#1e58f2', '#cdd8eb'],
      ['Crimson & Rose', '#e61c34', '#ff9eb8'],
      ['Emerald & Gold', '#12b878', '#f7c839'],
    ],
  },
  art: {
    note: 'hyper-inflated parade float: oversized squeaky chambers bursting outward.',
    abstract: { kind: 'balloon', intensity: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);
  float pick = s.ss > 1.5 ? 0.0 : (s.ss > 0.5 ? 0.35 : 0.85);
  vec3 metal = mix(colA, colB, clamp(pick + 0.15 * sin(s.t * 0.9 + s.seed), 0.0, 1.0));

  // Pinched radial foil crinkles near chamber poles / seams (around * 18)
  float seam = sstep(0.62, 1.0, abs(s.across));
  float crinkle = sin(s.around * 44.0 + vnoise1(s.t * 3.0 + s.seed) * 6.0) * seam * 0.16;
  vec3 n = normalize(s.n + s.tangent * crinkle + s.bin * (vnoise2(s.phys.xy * 1.4 + s.seed) - 0.5) * 0.05);

  vec3 r = reflect(-s.v, n);
  float sky = sstep(-0.35, 0.75, r.y);
  float band = 1.0 - sstep(0.0, 0.24, abs(r.y + 0.08));
  float keyBox = sstep(-0.8, -0.35, r.x) * (1.0 - sstep(-0.05, 0.25, r.x)) * sstep(0.15, 0.45, r.y) * (1.0 - sstep(0.75, 0.95, r.y));
  float rimStrip = sstep(0.45, 0.55, r.x) * (1.0 - sstep(0.72, 0.82, r.x)) * sstep(-0.4, 0.7, r.y);

  // Anodized metallic reflection: coloured mirror core + crisp white specular windows
  float L = halfLambert(n);
  vec3 c = metal * (0.34 + 0.85 * sky) * (0.72 + 0.45 * L);
  c *= 1.0 - 0.42 * band;
  c += mix(metal, vec3(1.0), 0.65) * (keyBox * 0.82 + rimStrip * 0.55);
  c += vec3(1.0) * blinn(n, s.v, 140.0) * 0.75;
  float fres = pow(1.0 - clamp(dot(n, s.v), 0.0, 1.0), 2.8);
  c = mix(c, mix(metal * 1.5, vec3(1.0), 0.55), fres * 0.55);
  return c;
}`,
  ink: { ...baseInk, color: [0.22, 0.06, 0.18], color2: [0.30, 0.16, 0.04], width: 0.7, opacity: 0.32, softness: 0.65 },
};
