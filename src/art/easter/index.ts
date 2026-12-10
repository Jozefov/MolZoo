import { ArtStyle, baseInk } from '../types';

/**
 * Easter — braided golden willow basketry, hand-painted pastel kraslice Easter eggs
 * (mint, lilac, buttercup, blossom pink & sky blue with painted folk-chevron & polka-dot bands),
 * sunlit spring grass, blooming daisies, pastel ribbons, and plush sculpted 3D bunny ears.
 *
 * `s.ss` material map:
 *   0 = braided golden willow wicker basketry (interlaced warm honey-straw weave)
 *   1 = hand-painted glossy pastel Easter eggs (5 spring pastel glazes + chevron/polka-dot bands)
 *   2 = sunlit spring meadow grass & tender willow leaves
 *   3 = plush snow-white bunny ears (across < 0.5) & soft pink inner-ear suede (across >= 0.5)
 *   4 = spring daisies & tulip petals (white/buttercup/lilac petals + golden pollen core)
 *   5 = pastel spring satin basket ribbons
 */
export const easterStyle: ArtStyle = {
  id: 'easter',
  label: 'Easter',
  category: 'sculptural',
  technique: 'Joyful 3D spring sculpture: braided golden willow wicker, hand-painted pastel Easter eggs with painted patterns, blooming daisies, pastel ribbons, and plush bunny ears.',
  mesh: 'easter',
  easter: { eggScale: 1.0, flowerDensity: 1.0 },
  art: {
    easter: { eggScale: 1.24, flowerDensity: 1.38 },
    note: 'festive Easter basket: plumper painted kraslice eggs, lush spring blossoms, and taller playful bunny ears.',
  },
  palette: {
    colors: [[0.48, 0.88, 0.80], [0.80, 0.62, 0.98]],
    presets: [
      ['Spring Pastel', '#7ae0cc', '#cc9efa'],
      ['Meadow Daisy', '#ffe066', '#ff9ec4'],
      ['Sky & Mint', '#7cc4ff', '#7ce6b8'],
      ['Lilac Blossom', '#c68eff', '#ffacc8'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 key = normalize(KEY);
  float ndl = dot(s.n, key);
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float wrap = clamp((ndl + 0.58) / 1.58, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - ndv, 3.0);
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.70, -0.18, r.x) * (1.0 - sstep(0.12, 0.48, r.x))
                * sstep(0.18, 0.52, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float ao = clamp(s.phys.x, 0.0, 0.72);

  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);

  // 0: Braided Golden Willow Wicker Basketry (true arc-length s.run.x braid!)
  if (s.ss < 0.5) {
    float braid = sin(s.run.x * 3.8 + s.across * 12.566) * sin(s.run.x * 2.2 - s.across * 6.283);
    float weave = clamp(0.5 + 0.5 * braid, 0.0, 1.0);
    vec3 honey = lin(vec3(0.84, 0.64, 0.32));
    vec3 straw = lin(vec3(0.95, 0.82, 0.52));
    vec3 groove = lin(vec3(0.50, 0.33, 0.14));
    vec3 base = mix(groove, mix(honey, straw, weave), 0.35 + 0.65 * weave);
    vec3 c = base * (0.40 + 0.60 * wrap) * (1.0 - 0.30 * ao);
    c += vec3(1.0, 0.94, 0.78) * blinn(s.n, s.v, 32.0) * 0.16;
    return c;
  }

  // 1: Hand-Painted Glossy Pastel Easter Eggs (Pisanki / Kraslice! Using s.around = 0..1 pole-to-pole!)
  if (s.ss < 1.5) {
    float idx = fract(s.across);
    vec3 eggBase = idx < 0.20 ? colA
                 : idx < 0.40 ? colB
                 : idx < 0.60 ? lin(vec3(1.0, 0.86, 0.34))
                 : idx < 0.80 ? lin(vec3(1.0, 0.64, 0.78))
                 : lin(vec3(0.50, 0.78, 1.0));
    // Bold hand-painted folk-Easter equatorial chevron + twin border bands + polka dots!
    // Uses continuous (cos, sin) in s.phys.yz so there is ZERO UV wrap seam at any zoom!
    float v = s.around; // 0 = bottom pole, 1 = top pole
    float ang = atan(s.phys.z, s.phys.y); // -PI..PI continuous around egg
    float zig = abs(sin(ang * 3.0)) * 0.085;
    float chevron = 1.0 - sstep(0.024, 0.044, abs(v - 0.50 - zig + 0.042));
    float stripe1 = 1.0 - sstep(0.016, 0.032, abs(v - 0.31));
    float stripe2 = 1.0 - sstep(0.016, 0.032, abs(v - 0.69));
    // Seamless 8-fold folk polka dots along upper & lower bands
    float dotU1 = cos(ang * 8.0) * 0.5 + 0.5;
    float dotU2 = cos(ang * 8.0 + 3.14159265) * 0.5 + 0.5;
    float dRing1 = 1.0 - sstep(0.022, 0.048, abs(v - 0.20));
    float dRing2 = 1.0 - sstep(0.022, 0.048, abs(v - 0.80));
    float dots = max(dRing1 * sstep(0.62, 0.86, dotU1), dRing2 * sstep(0.62, 0.86, dotU2));

    vec3 paintCream = lin(vec3(1.0, 0.99, 0.94));
    vec3 paintAccent = idx < 0.40 ? lin(vec3(0.98, 0.44, 0.62))
                     : idx < 0.60 ? lin(vec3(0.32, 0.58, 0.96))
                     : lin(vec3(1.0, 0.84, 0.24));
    vec3 base = mix(eggBase, paintCream, clamp(chevron * 0.94 + dots * 0.90, 0.0, 1.0));
    base = mix(base, paintAccent, clamp((stripe1 + stripe2) * 0.88, 0.0, 1.0));

    vec3 c = base * (0.42 + 0.58 * wrap + 0.14 * sky) * (1.0 - 0.24 * ao);
    c = mix(c, vec3(1.0, 0.99, 0.97), fres * 0.40);
    c += vec3(1.0, 0.99, 0.97) * (softbox * 0.66 + blinn(s.n, s.v, 210.0) * 1.05) * (1.0 - 0.28 * ao);
    return c;
  }

  // 2: Sunlit Spring Grass & Willow Leaves
  if (s.ss < 2.5) {
    vec3 fresh = lin(vec3(0.36, 0.78, 0.26));
    vec3 sunlit = lin(vec3(0.68, 0.92, 0.34));
    vec3 c = mix(fresh, sunlit, clamp(0.25 + 0.55 * s.around + 0.30 * wrap, 0.0, 1.0)) * (1.0 - 0.26 * ao);
    c += vec3(0.88, 0.98, 0.70) * blinn(s.n, s.v, 30.0) * 0.12;
    return c;
  }

  // 3: Plush Snow-White Bunny Ears + Soft Pink Inner Suede
  if (s.ss < 3.5) {
    float isInner = sstep(0.45, 0.55, s.across);
    vec3 whiteFur = lin(vec3(0.99, 0.97, 0.95));
    vec3 pinkInner = lin(vec3(1.0, 0.72, 0.80));
    vec3 base = mix(whiteFur, pinkInner, isInner);
    vec3 c = base * (0.48 + 0.52 * wrap) * (1.0 - 0.22 * ao);
    c += vec3(1.0, 0.97, 0.98) * pow(1.0 - ndv, 2.0) * 0.28;
    return c;
  }

  // 4: Spring Daisies & Blossoms (across > 0.75 = golden pollen center!)
  if (s.ss < 4.5) {
    if (s.across > 0.75) {
      vec3 pollen = lin(vec3(1.0, 0.80, 0.14));
      return pollen * (0.50 + 0.50 * wrap) + vec3(1.0, 0.94, 0.60) * blinn(s.n, s.v, 48.0) * 0.22;
    }
    vec3 petal = s.across < 0.25 ? lin(vec3(1.0, 0.99, 0.96))
               : s.across < 0.50 ? lin(vec3(1.0, 0.82, 0.90))
               : colB * 1.12;
    return petal * (0.48 + 0.52 * wrap) * (1.0 - 0.18 * ao) + vec3(1.0) * fres * 0.22;
  }

  // 5: Pastel Spring Satin Ribbon
  vec3 rib = mix(colA, colB, sstep(0.15, 0.85, fract(s.across)));
  vec3 c = rib * (0.44 + 0.56 * wrap) * (1.0 - 0.22 * ao);
  c += vec3(1.0, 0.98, 1.0) * (blinn(s.n, s.v, 80.0) * 0.36 + fres * 0.30);
  return c;
}`,
  ink: { ...baseInk, color: [0.34, 0.24, 0.14], color2: [0.36, 0.28, 0.48], width: 0.48, opacity: 0.18, softness: 1.4 },
};
