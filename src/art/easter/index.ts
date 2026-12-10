import { ArtStyle, baseInk } from '../types';

/**
 * Easter: luminous spring porcelain-and-pastel sculpture with champagne-ivory silk lace,
 * Faberge-smooth hand-painted pastel kraslice Easter eggs (mint, lilac, buttercup,
 * blossom pink & sky blue with painted folk-chevron, floral diamond & gold-trim bands),
 * sunlit spring botanical stems & curved leaves, cupped 3D daisies, pastel satin ribbons,
 * and plush velvety 3D bunny ears.
 *
 * `s.ss` material map:
 *   0 = sunlit champagne-ivory silk-lace cord & warm pearl basket trim (NO muddy brown!)
 *   1 = hand-painted glossy pastel kraslice Easter eggs (5 spring porcelain glazes + folk bands + gold trim)
 *   2 = sunlit spring meadow vine stems & curved tender sprout leaves
 *   3 = plush velvety snow-white bunny ears (across < 0.5) & blush-pink velvet inner ear (across >= 0.5)
 *   4 = sculpted 3D cupped spring daisies & pastel blossoms (white/blossom/lilac petals + golden pollen dome)
 *   5 = glossy pastel spring satin ribbons (smoothly shaded silk with soft pearl-gold edge sheen)
 */
export const easterStyle: ArtStyle = {
  id: 'easter',
  label: 'Easter',
  category: 'sculptural',
  technique: 'Pixar-grade 3D spring sculpture: pastel satin ribbons, champagne-ivory silk lace, hand-painted glossy kraslice Easter eggs, cupped 3D spring daisies, tender sprout vines, and velvety bunny ears.',
  mesh: 'easter',
  easter: { eggScale: 1.0, flowerDensity: 1.0 },
  art: {
    easter: { eggScale: 1.24, flowerDensity: 1.38 },
    note: 'festive Easter centerpiece: plumper painted kraslice eggs, lush spring blossoms, and taller velvety bunny ears.',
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
  float wrap = clamp((ndl + 0.62) / 1.62, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - ndv, 3.0);
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.72, -0.16, r.x) * (1.0 - sstep(0.10, 0.48, r.x))
                * sstep(0.16, 0.50, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float softbox2 = sstep(0.28, 0.54, r.x) * (1.0 - sstep(0.74, 0.92, r.x))
                 * sstep(-0.08, 0.24, r.y) * (1.0 - sstep(0.56, 0.78, r.y));
  float ao = clamp(s.phys.x, 0.0, 0.65);

  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);

  // 0: Luminous Champagne-Ivory Silk-Lace Cord & Warm Pearl Trim (airy, bright, zero muddy brown!)
  if (s.ss < 0.5) {
    float braid = 0.5 + 0.5 * sin(s.run.x * 4.5 + s.across * 12.566) * cos(s.run.x * 2.8 - s.across * 6.283);
    vec3 ivory = lin(vec3(0.99, 0.96, 0.90));
    vec3 champagne = lin(vec3(0.95, 0.87, 0.72));
    vec3 warmGold = lin(vec3(0.90, 0.76, 0.50));
    vec3 base = mix(warmGold, mix(champagne, ivory, braid), 0.45 + 0.55 * braid);
    vec3 c = base * (0.48 + 0.52 * wrap + 0.12 * sky) * (1.0 - 0.22 * ao);
    c = mix(c, vec3(1.0, 0.99, 0.95), fres * 0.34);
    c += vec3(1.0, 0.97, 0.88) * (blinn(s.n, s.v, 72.0) * 0.36 + softbox * 0.22);
    return c;
  }

  // 1: Faberge-Smooth Hand-Painted Glossy Pastel Kraslice Easter Eggs (continuous seamless UV!)
  if (s.ss < 1.5) {
    float idx = fract(s.across);
    vec3 eggBase = idx < 0.20 ? colA
                 : idx < 0.40 ? colB
                 : idx < 0.60 ? lin(vec3(1.0, 0.84, 0.28))
                 : idx < 0.80 ? lin(vec3(1.0, 0.58, 0.76))
                 : lin(vec3(0.46, 0.78, 1.0));
    // Seamless continuous angle (atan of phys.yz) + pole-to-pole v = s.around
    float v = s.around;
    float ang = atan(s.phys.z, s.phys.y);
    // Delicate scalloped folk rickrack wave + subtle diamond lattice + twin gold-leaf fillets + pearl dots
    float zig = abs(sin(ang * 4.0)) * 0.068;
    float chevron = 1.0 - sstep(0.016, 0.032, abs(v - 0.50 - zig + 0.034));
    float chevron2 = 1.0 - sstep(0.014, 0.028, abs(v - 0.50 + zig - 0.034));
    float goldLine1 = 1.0 - sstep(0.012, 0.025, abs(v - 0.33));
    float goldLine2 = 1.0 - sstep(0.012, 0.025, abs(v - 0.67));
    float bandFill = sstep(0.34, 0.37, v) * (1.0 - sstep(0.63, 0.66, v));
    // Crisp 10-fold floral pearl beads along upper & lower crowns
    float dotU1 = cos(ang * 10.0) * 0.5 + 0.5;
    float dotU2 = cos(ang * 10.0 + 3.14159265) * 0.5 + 0.5;
    float dRing1 = 1.0 - sstep(0.018, 0.038, abs(v - 0.23));
    float dRing2 = 1.0 - sstep(0.018, 0.038, abs(v - 0.77));
    float dots = max(dRing1 * sstep(0.66, 0.88, dotU1), dRing2 * sstep(0.66, 0.88, dotU2));

    vec3 paintCream = lin(vec3(1.0, 0.995, 0.96));
    vec3 goldLeaf = lin(vec3(0.96, 0.74, 0.22));
    vec3 bandTint = mix(eggBase, paintCream, 0.20);
    vec3 base = mix(eggBase, bandTint, bandFill * 0.55);
    base = mix(base, paintCream, clamp((chevron + chevron2 * 0.55) * 0.94 + dots * 0.94, 0.0, 1.0));
    base = mix(base, goldLeaf, clamp((goldLine1 + goldLine2) * 0.94, 0.0, 1.0));

    // Luminous pastel porcelain glaze + crisp 3D studio depth + double softbox clearcoat!
    vec3 c = base * (0.36 + 0.64 * wrap + 0.14 * sky) * (1.0 - 0.24 * ao);
    c = mix(c, vec3(1.0, 0.995, 0.98), fres * 0.38);
    c += vec3(1.0, 0.995, 0.97) * (softbox * 0.78 + softbox2 * 0.36 + blinn(s.n, s.v, 240.0) * 1.18) * (1.0 - 0.22 * ao);
    return c;
  }

  // 2: Sunlit Tender Spring Meadow Vine Stems & Curved Dewy Leaves
  if (s.ss < 2.5) {
    float vein = 0.5 + 0.5 * sin(s.across * 18.0 + s.run.x * 2.0);
    vec3 sage = lin(vec3(0.28, 0.68, 0.30));
    vec3 sprout = lin(vec3(0.56, 0.86, 0.34));
    vec3 dewTip = lin(vec3(0.78, 0.95, 0.54));
    vec3 base = mix(sage, sprout, clamp(0.28 + 0.50 * s.around + 0.22 * vein, 0.0, 1.0));
    base = mix(base, dewTip, sstep(0.72, 1.0, s.around) * 0.36);
    vec3 c = base * (0.38 + 0.62 * wrap + 0.10 * sky) * (1.0 - 0.24 * ao);
    c = mix(c, vec3(0.90, 0.99, 0.76), fres * 0.24);
    c += vec3(0.94, 1.0, 0.82) * (blinn(s.n, s.v, 68.0) * 0.28 + softbox * 0.18);
    return c;
  }

  // 3: Plush Velvety Snow-White Bunny Ears + Soft Blush-Pink Velvet Inner Ear
  if (s.ss < 3.5) {
    float isInner = sstep(0.45, 0.55, s.across);
    float microPlush = 0.95 + 0.05 * sin(s.run.x * 22.0 + s.around * 28.0);
    vec3 whiteFur = lin(vec3(0.98, 0.96, 0.94)) * microPlush;
    vec3 pinkInner = lin(vec3(1.0, 0.66, 0.78));
    vec3 base = mix(whiteFur, pinkInner, isInner);
    vec3 c = base * (0.42 + 0.58 * wrap + 0.08 * sky) * (1.0 - 0.22 * ao);
    // Soft Pixar velvet-fuzz rim glow!
    c += mix(vec3(1.0, 0.98, 0.99), vec3(1.0, 0.84, 0.90), isInner) * pow(1.0 - ndv, 1.9) * 0.30;
    return c;
  }

  // 4: Sculpted 3D Cupped Spring Daisies & Blossoms (across > 0.75 = tufted golden pollen cushion!)
  if (s.ss < 4.5) {
    if (s.across > 0.75) {
      float tuft = 0.90 + 0.10 * sin(s.canvas.x * 26.0) * cos(s.canvas.y * 26.0);
      vec3 honey = lin(vec3(1.0, 0.72, 0.10));
      vec3 sunlitPollen = lin(vec3(1.0, 0.90, 0.36));
      vec3 base = mix(honey, sunlitPollen, clamp(0.35 + 0.55 * wrap, 0.0, 1.0)) * tuft;
      return base * (0.48 + 0.52 * wrap) + vec3(1.0, 0.96, 0.68) * blinn(s.n, s.v, 54.0) * 0.30;
    }
    vec3 petal = s.across < 0.25 ? lin(vec3(0.99, 0.98, 0.95))
               : s.across < 0.50 ? lin(vec3(1.0, 0.76, 0.86))
               : colB;
    // Warm sunlit translucency at petal base
    vec3 warmCore = lin(vec3(1.0, 0.92, 0.68));
    petal = mix(warmCore, petal, sstep(0.05, 0.42, s.around));
    vec3 c = petal * (0.42 + 0.58 * wrap + 0.10 * sky) * (1.0 - 0.20 * ao);
    c += vec3(1.0, 0.99, 0.98) * (fres * 0.26 + blinn(s.n, s.v, 70.0) * 0.22);
    return c;
  }

  // 5: Glossy Pastel Spring Satin Ribbons (silky multi-tone pastel gradient + rich 3D depth & pearl sheen!)
  float slot = fract(s.across);
  vec3 ribCol = slot < 0.25 ? mix(colA, lin(vec3(0.56, 0.90, 0.82)), 0.08)
              : slot < 0.50 ? mix(colB, lin(vec3(0.76, 0.58, 0.98)), 0.08)
              : slot < 0.75 ? lin(vec3(1.0, 0.66, 0.78))
              : lin(vec3(1.0, 0.86, 0.38));
  float silkRipple = 0.95 + 0.05 * sin(s.run.x * 3.2 + s.around * 6.283);
  vec3 c = ribCol * silkRipple * (0.36 + 0.64 * wrap + 0.12 * sky) * (1.0 - 0.22 * ao);
  c = mix(c, vec3(1.0, 0.99, 1.0), fres * 0.34);
  c += vec3(1.0, 0.99, 0.98) * (blinn(s.n, s.v, 118.0) * 0.56 + softbox * 0.38);
  return c;
}`,
  ink: { ...baseInk, color: [0.40, 0.32, 0.48], color2: [0.28, 0.42, 0.40], width: 0.48, opacity: 0.20, softness: 1.5 },
};
