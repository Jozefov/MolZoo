import { ArtStyle, baseInk } from '../types';

/**
 * Folded Origami — authentic Japanese kami folded-paper sculpture (Laika / Kubo aesthetic):
 * Continuous V-pleated origami ribbons, pleated pinwheel ring rosettes, and sculpted crane
 * wings with dyed front faces, crisp bright white paper undersides, washi fiber grain, and
 * razor-sharp mountain/valley crease lines.
 */
export const origamiStyle: ArtStyle = {
  id: 'origami',
  label: 'Origami',
  category: 'sculptural',
  technique: 'True folded Japanese kami origami: continuous accordion-pleated paper ribbons, pinwheel ring rosettes, and crane-wing lapels with crisp white undersides and fold creases.',
  mesh: 'origami',
  origami: { width: 0.62, pleatDepth: 0.24, wingScale: 1.0 },
  faceted: true,
  palette: {
    colors: [[0.86, 0.25, 0.19], [0.16, 0.30, 0.56]],
    presets: [
      ['Crane Vermilion & Indigo', '#db4030', '#294d8f'],
      ['Sakura & Sage', '#e87ca0', '#4f8c73'],
      ['Gold Foil & Ink', '#d99e26', '#212b3d'],
      ['Persimmon & Teal', '#e8612c', '#1c7c85'],
      ['Wisteria & Plum', '#8c68c9', '#4a2159'],
      ['Matcha & Cream', '#629952', '#c78c3a'],
    ],
  },
  art: {
    note: 'grand museum origami installation: wide deeply-pleated paper ribbons and sweeping crane wings.',
    origami: { width: 0.78, pleatDepth: 0.34, wingScale: 1.38 },
    faceted: true,
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 colA = uColA;
  vec3 colB = uColB;
  vec3 washiWhite = vec3(0.97, 0.95, 0.91);

  // Assign cohesive dyed Japanese kami paper sheets across main ribbons, rosettes, and crane wings
  float h = hash11(s.run.y * 2.3 + s.seed);
  vec3 dyed;
  if (s.ss > 1.5) {
    dyed = colA;
  } else if (s.ss > 0.5) {
    dyed = mix(colB, colA, h > 0.55 ? 0.85 : 0.12);
  } else {
    dyed = h > 0.52 ? colA : colB;
  }

  // Real kami origami paper: colored front face (+1) and crisp bright white uncoated reverse (-1)!
  vec3 stock = s.faceY < 0.0 ? washiWhite : dyed;

  // Crisp flat directional studio lighting per paper facet + subtle warm paper bounce light
  float L = clamp(dot(s.n, normalize(KEY)), 0.0, 1.0);
  float fill = clamp(dot(s.n, normalize(vec3(0.70, -0.25, 0.65))), 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float lit = 0.42 + 0.58 * (0.68 * L + 0.18 * fill + 0.14 * sky);

  // Authentic handmade washi paper fibers (fine cross-laid mulberry strands)
  vec3 wp = vObjPos * 7.5 + s.seed;
  vec3 w = pow(abs(s.on), vec3(4.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  float fiber = (fbm2(wp.yz * vec2(1.0, 3.2)) * w.x + fbm2(wp.xz * vec2(3.2, 1.0)) * w.y + fbm2(wp.xy * vec2(1.0, 3.2)) * w.z);
  float paperGrain = 0.93 + 0.13 * fiber;

  vec3 c = lin(stock) * lit * paperGrain;
  // Crisp cool-violet shadow tint on turned-away valley folds so every mountain/valley pops!
  c = mix(c * vec3(0.76, 0.78, 0.88), c, sstep(0.05, 0.55, L));
  // Subtle matte paper sheen along grazing creases
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 3.0);
  c += lin(washiWhite) * fres * 0.08;
  gCreaseId = mod(s.facet, 1024.0);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.20, 0.17, 0.16],
    color2: [0.30, 0.26, 0.24],
    width: 0.92,
    crease: 0.95,
    creaseAll: true,
    opacity: 0.58,
    softness: 0.35,
  },
};
