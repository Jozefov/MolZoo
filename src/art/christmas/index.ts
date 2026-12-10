import { ArtStyle, baseInk } from '../types';

/**
 * Luxury Winter Holiday Sculpture ("Christmas" - Fortnum & Mason / Pixar Craft).
 *
 * Lush swept evergreen spruce garlands, glossy heirloom fluted & smooth blown-glass baubles,
 * artisan peppermint candy-cane coils, pleated crimson-velvet gold-trimmed ribbons,
 * sculpted frosted cedar pinecones, holly-leaf berry clusters, miniature wrapped gift boxes,
 * warm honey-amber fairy lights in brass sockets, and a faceted 8-pointed Moravian gold star.
 *
 * `s.ss` material map:
 *   0 = evergreen spruce pine needles & glossy scalloped holly leaves
 *   1 = heirloom hand-blown jewel-glass ornaments (cranberry ruby, champagne gold, forest emerald, frosted pearl)
 *   2 = artisan glossy peppermint candy-cane twist (porcelain ivory + cherry-red barber-pole swirl)
 *   3 = brushed 18k champagne gold & antique brass (8-pointed Moravian star, bauble crowns, sleigh bells, gift ribbons)
 *   4 = warm glowing honey-amber fairy-light glass bulbs
 *   5 = plush deep crimson velvet holiday ribbons, bows & luxury gift wrap
 *   6 = frosted cedar pinecones (`across > 0.5`) & glossy ruby holly berries (`across <= 0.5`)
 */
export const christmasStyle: ArtStyle = {
  id: 'christmas',
  label: 'Christmas',
  category: 'sculptural',
  technique: 'Luxury winter holiday sculpture: lush swept spruce garlands, fluted heirloom jewel-glass baubles, gold-trimmed crimson velvet ribbons, frosted cedar pinecones, wrapped gift boxes, warm amber fairy lights, and an 8-pointed Moravian gold star.',
  mesh: 'christmas',
  christmas: { ornamentDensity: 1.0, lightGlow: 1.0 },
  art: {
    christmas: { ornamentDensity: 1.32, lightGlow: 1.25 },
    note: 'lavish winter gala: fuller frosted spruce boughs, larger fluted heirloom baubles, extra wrapped gifts, and radiant golden starlight.',
  },
  palette: {
    colors: [[0.76, 0.10, 0.16], [0.09, 0.36, 0.21]],
    presets: [
      ['Classic Noel', '#c21a29', '#175c36'],
      ['Winter Gold', '#a81c2b', '#144a2e'],
      ['Nordic Frost', '#27659e', '#1b5748'],
      ['Cranberry Velvet', '#8f1334', '#18472b'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 keyDir  = normalize(vec3(0.45, 0.64, 0.62));
  vec3 fillDir = normalize(vec3(-0.76, 0.28, 0.58));
  vec3 N = normalize(s.n);
  float ndl = dot(N, keyDir);
  float ndv = clamp(dot(N, s.v), 0.0, 1.0);
  float Lkey  = pow(clamp((ndl + 0.34) / 1.34, 0.0, 1.0), 1.10);
  float Lfill = clamp((dot(N, fillDir) + 0.50) / 1.50, 0.0, 1.0);
  float sky   = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres  = pow(1.0 - ndv, 2.8);
  vec3 r = reflect(-s.v, N);
  float softbox = sstep(-0.68, -0.16, r.x) * (1.0 - sstep(0.12, 0.46, r.x))
                * sstep(0.18, 0.52, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float rimStrip = sstep(0.42, 0.58, r.x) * (1.0 - sstep(0.76, 0.90, r.x)) * sstep(-0.32, 0.76, r.y);
  float ao = clamp(s.phys.x, 0.0, 0.68);

  vec3 colRed  = lin(uColA);
  vec3 colPine = lin(uColB);

  // 0: Lush Norway Spruce Evergreen Garlands & Glossy Dark Holly Leaves (tactile needle texture + gentle winter frost, ZERO plastic hose!)
  if (s.ss < 0.5) {
    float chev = sin(s.run.x * 16.0 - abs(s.across - 0.5) * 18.0 + s.seed * 3.0);
    float fineN = fbm2(vec2(s.run.x * 14.0 + s.seed, s.around * 26.0));
    float needleTex = clamp(0.45 + 0.30 * chev + 0.35 * (fineN - 0.5), 0.0, 1.0);
    // Subtle pine-needle bump along tangent/bitangent for tactile matte-waxy evergreen depth
    vec3 Np = normalize(N + s.tangent * (chev * 0.14) + s.bin * ((fineN - 0.5) * 0.18));
    float ndlP = dot(Np, keyDir);
    float LkeyP = pow(clamp((ndlP + 0.38) / 1.38, 0.0, 1.0), 1.08);
    float tipFrost = sstep(0.68, 0.96, s.phys.y) * 0.52;
    float topSnow = sstep(0.48, 0.88, Np.y) * sstep(0.32, 0.78, fbm2(s.canvas * 1.45 + s.seed));
    vec3 deepSpruce = colPine * vec3(0.24, 0.38, 0.34);
    vec3 midSpruce  = colPine * vec3(0.76, 1.05, 0.72);
    vec3 tipSage    = colPine * vec3(1.16, 1.44, 0.94);
    vec3 base = mix(deepSpruce, midSpruce, needleTex);
    base = mix(base, tipSage, clamp(s.phys.y * 0.72, 0.0, 0.76));
    vec3 c = base * (0.34 + 0.80 * (0.72 * LkeyP + 0.28 * Lfill)) * (1.0 - 0.36 * ao);
    // Delicate natural winter hoarfrost dusting on needle tips & upward-facing boughs
    float frost = clamp(tipFrost * 0.34 + topSnow * 0.30, 0.0, 0.52);
    c = mix(c, lin(vec3(0.92, 0.96, 0.99)), frost);
    // Soft waxy evergreen sheen (NOT glossy plastic pipe!)
    c += vec3(0.78, 0.92, 0.82) * (blinn(Np, s.v, 22.0) * 0.09 + fres * 0.08);
    return c;
  }

  // 1: Heirloom Hand-Blown Jewel-Glass Ornaments (Cranberry Ruby, Antique Champagne Gold, Forest Emerald, Midnight Sapphire)
  if (s.ss < 1.5) {
    float idx = fract(s.across);
    vec3 orb = idx < 0.32 ? colRed * 1.12
             : idx < 0.58 ? lin(vec3(0.88, 0.66, 0.22))
             : idx < 0.80 ? colPine * vec3(0.92, 1.38, 1.04)
             : lin(vec3(0.14, 0.30, 0.66));
    // Delicate embossed gold diamond-filigree belt & starlight flecks around equator
    float eq = abs(s.around - 0.50);
    float band = sstep(0.052, 0.022, eq);
    float diamond = sstep(0.45, 0.82, abs(sin(s.phys.y * 36.0 + s.around * 22.0)));
    float filigree = band * (0.55 + 0.45 * diamond);
    float sparkle = sstep(0.74, 0.96, vnoise2(vec2(s.phys.y * 34.0 + s.seed, s.around * 38.0)));
    vec3 gold = lin(vec3(0.98, 0.82, 0.36));
    vec3 base = mix(orb, gold * (1.08 + 0.30 * sparkle), clamp(filigree * 0.78, 0.0, 0.85));

    // Rich deep jewel-glass shading with crisp studio window reflections
    vec3 deepGlass = pow(max(base, vec3(0.005)), vec3(1.52)) * 0.48;
    vec3 c = mix(deepGlass, base * 1.18, clamp(0.62 * Lkey + 0.24 * Lfill + 0.14 * sky, 0.0, 1.0)) * (1.0 - 0.24 * ao);
    c = mix(c, mix(base * 1.24, vec3(1.0, 0.98, 0.92), 0.68), fres * 0.56);
    c += vec3(1.0, 0.99, 0.95) * (softbox * 0.90 + rimStrip * 0.48) * (1.0 - 0.26 * ao);
    c += vec3(1.0) * blinn(N, s.v, 240.0) * 1.35;
    return c;
  }

  // 2: Artisan Glossy Peppermint Candy-Cane Swirl (porcelain cream + rich ruby ribbon + fine pinstripe)
  if (s.ss < 2.5) {
    float phase = s.run.x * 2.25 + s.across * 6.2831853;
    float swirl = sin(phase);
    float pin   = sin(phase + 2.45);
    float redBand = sstep(-0.10, 0.16, swirl);
    float pinStripe = sstep(0.84, 0.95, pin);
    vec3 porcelain = lin(vec3(0.97, 0.95, 0.90));
    vec3 cherryRed = colRed * 1.16;
    vec3 base = mix(porcelain, cherryRed, clamp(redBand + pinStripe * 0.78, 0.0, 1.0));
    vec3 warmShade = mix(base * 0.56, base * 1.12, 0.68 * Lkey + 0.22 * Lfill + 0.10 * sky);
    vec3 c = warmShade * (1.0 - 0.22 * ao);
    c = mix(c, vec3(1.0, 0.98, 0.94), fres * 0.32);
    c += vec3(1.0) * (softbox * 0.68 + blinn(N, s.v, 200.0) * 1.05) * (1.0 - 0.24 * ao);
    return c;
  }

  // 3: Brushed 18k Champagne Gold & Antique Brass (Moravian Star, Bauble Crowns, Gift Ribbons)
  if (s.ss < 3.5) {
    float brush = vnoise2(vec2(s.t * 36.0 + s.seed, s.across * 28.0));
    vec3 deepBronze = lin(vec3(0.44, 0.26, 0.05));
    vec3 richGold   = lin(vec3(0.94, 0.73, 0.24));
    vec3 champHi    = lin(vec3(1.00, 0.93, 0.66));
    float envBand = 0.5 + 0.5 * sin(r.x * 6.0 + r.y * 4.5 + 0.6);
    vec3 metal = mix(deepBronze, richGold, clamp(0.28 + 0.58 * Lkey + 0.22 * envBand + 0.08 * brush, 0.0, 1.0));
    vec3 c = metal * (1.0 - 0.24 * ao);
    c += champHi * (softbox * 0.86 + rimStrip * 0.38 + blinn(N, s.v, 130.0) * 1.18);
    c += richGold * fres * 0.38;
    return c;
  }

  // 4: Warm Edison Honey-Amber Glowing Fairy-Light Bulbs (rich dark-amber glass rim framing incandescent filament core!)
  if (s.ss < 4.5) {
    float ndvA = clamp(abs(dot(N, s.v)), 0.0, 1.0);
    vec3 amberRim = lin(vec3(0.74, 0.30, 0.02)) * 1.08;
    vec3 honeyMid = lin(vec3(0.98, 0.68, 0.14)) * 1.32;
    vec3 filament = lin(vec3(1.00, 0.94, 0.66)) * 1.56;
    float core = clamp(pow(ndvA, 0.82), 0.0, 1.0);
    vec3 c = mix(amberRim, honeyMid, smoothstep(0.05, 0.56, core));
    c = mix(c, filament, smoothstep(0.52, 0.94, core));
    c += vec3(1.0, 0.96, 0.80) * blinn(N, s.v, 110.0) * 0.58;
    return c;
  }

  // 5: Plush Deep Crimson Velvet Holiday Ribbon, Pleated Bows & Luxury Gift Wrap (with woven Champagne-Gold trim!)
  if (s.ss < 5.5) {
    float edgeGold = sstep(0.83, 0.95, abs(s.across - 0.5) * 2.0);
    float twill = 0.5 + 0.5 * sin((s.t * 48.0 + s.across * 42.0) * 3.14159);
    float nap = vnoise2(vec2(s.t * 36.0 + s.seed, s.across * 36.0));
    // Rich deep ruby-velvet Charlie sheen (saturated deep wine folds -> jewel crimson -> luminous ruby rim, zero washed-out salmon!)
    float vSheen = pow(1.0 - ndv, 2.4);
    vec3 deepVelvet = colRed * 0.22;
    vec3 plushRed   = colRed * 0.98;
    vec3 rubySheen  = mix(colRed * 1.32, lin(vec3(0.95, 0.34, 0.30)), 0.16);
    vec3 velvet = mix(deepVelvet, plushRed, clamp(0.18 + 0.62 * Lkey + 0.14 * Lfill + 0.08 * nap, 0.0, 1.0));
    velvet = mix(velvet, rubySheen, vSheen * 0.32);
    vec3 goldTrim = lin(vec3(0.96, 0.78, 0.28)) * (0.50 + 0.70 * Lkey + 0.14 * twill);
    vec3 c = mix(velvet, goldTrim, edgeGold) * (1.0 - 0.30 * ao);
    c += vec3(1.0, 0.88, 0.76) * blinn(N, s.v, 60.0) * (0.12 + 0.70 * edgeGold);
    return c;
  }

  // 6: Sculpted Frosted Cedar Pinecones (across > 0.5) & Glossy Ruby Holly Berries (across <= 0.5)
  if (s.across > 0.5) {
    float tipSnow = sstep(0.64, 0.94, s.phys.y);
    float grain = vnoise2(vec2(s.around * 28.0 + s.seed, s.phys.y * 20.0));
    vec3 deepCone = lin(vec3(0.22, 0.11, 0.05));
    vec3 warmCedar = lin(vec3(0.64, 0.38, 0.19));
    vec3 lightLip = lin(vec3(0.82, 0.62, 0.40));
    vec3 base = mix(deepCone, warmCedar, clamp(0.22 + 0.66 * s.phys.y + 0.14 * grain, 0.0, 1.0));
    base = mix(base, lightLip, sstep(0.56, 0.88, s.phys.y) * 0.55);
    vec3 c = base * (0.42 + 0.76 * (0.72 * Lkey + 0.28 * Lfill)) * (1.0 - 0.34 * ao);
    // Crisp frosted winter-snow rim right along the curled outer tip of each cedar scale!
    c = mix(c, lin(vec3(0.95, 0.97, 1.00)), tipSnow * 0.68);
    return c;
  }
  vec3 berry = lin(vec3(0.84, 0.06, 0.12));
  vec3 c = mix(berry * 0.36, berry * 1.18, 0.72 * Lkey + 0.28 * Lfill) * (1.0 - 0.22 * ao);
  c += vec3(1.0) * (softbox * 0.58 + blinn(N, s.v, 200.0) * 1.15);
  return c;
}`,
  // Crisp clean luxury holiday rendering with zero muddy ink outlines
  ink: { ...baseInk, width: 0, opacity: 0 },
};
