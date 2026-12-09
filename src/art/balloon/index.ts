import { ArtStyle, baseInk } from '../types';

/**
 * Twisted Jeff Koons Balloon — continuous over-inflated anodized balloon-animal sculpture:
 * Plump glossy sausage chambers pinched tightly into twisted knots with real 3D gathered
 * radial latex pleats and cute tied balloon nozzle tails at peripheral tips!
 */
export const balloonStyle: ArtStyle = {
  id: 'balloon',
  label: 'Balloon',
  category: 'sculptural',
  technique: 'Twisted Jeff Koons balloon-animal sculpture: continuous over-inflated glossy tubes pinched tightly at atom twist-knots with radial pleats and tied balloon tails.',
  mesh: 'balloon',
  balloon: { radius: 0.56, pinchRatio: 0.24, radialSegments: 24 },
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
    note: 'hyper-inflated parade float: oversized squeaky chambers with deep pinched twist-knots.',
    balloon: { radius: 0.72, pinchRatio: 0.19, radialSegments: 24 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);
  float pick = clamp(s.ss * 0.48, 0.0, 1.0);
  vec3 metal = mix(colA, colB, clamp(pick + 0.14 * sin(s.run.x * 5.0 + s.seed), 0.0, 1.0));

  // Extra micro-foil radial crinkles right around tight pinched twist-knots (s.across = pinchMask!)
  float pinch = clamp(s.across, 0.0, 1.0);
  float crinkle = sin(s.around * 52.0 + s.run.y * 2.1 + s.seed) * pinch * 0.12;
  vec3 n = normalize(s.n + s.tangent * crinkle);

  vec3 r = reflect(-s.v, n);
  float sky = sstep(-0.35, 0.75, r.y);
  float band = 1.0 - sstep(0.0, 0.24, abs(r.y + 0.08));
  float keyBox = sstep(-0.82, -0.32, r.x) * (1.0 - sstep(-0.04, 0.26, r.x)) * sstep(0.14, 0.44, r.y) * (1.0 - sstep(0.76, 0.96, r.y));
  float rimStrip = sstep(0.46, 0.56, r.x) * (1.0 - sstep(0.74, 0.84, r.x)) * sstep(-0.4, 0.72, r.y);

  // Mirror-glossy anodized Jeff Koons studio reflection + deep shadow inside pinched twist folds
  float L = halfLambert(n);
  float twistAO = 1.0 - 0.45 * pinch;
  vec3 c = metal * (0.34 + 0.88 * sky) * (0.72 + 0.45 * L) * twistAO;
  c *= 1.0 - 0.40 * band;
  c += mix(metal, vec3(1.0), 0.68) * (keyBox * 0.86 + rimStrip * 0.58) * (0.4 + 0.6 * twistAO);
  c += vec3(1.0) * blinn(n, s.v, 160.0) * 0.82 * twistAO;
  float fres = pow(1.0 - clamp(dot(n, s.v), 0.0, 1.0), 2.7);
  c = mix(c, mix(metal * 1.5, vec3(1.0), 0.55), fres * 0.55);
  return c;
}`,
  ink: { ...baseInk, color: [0.22, 0.06, 0.18], color2: [0.30, 0.16, 0.04], width: 0.45, opacity: 0.22, softness: 0.75 },
};
