import { ArtStyle, baseInk } from '../types';

/**
 * Gothic Autumn Halloween Sculpture (Tim Burton / Laika Stop-Motion Craft).
 *
 * Forged wrought-iron & twisted gothic briar framework with hammered antique-copper collars,
 * 12-ribbed carved heirloom Jack-o'-Lanterns with recessed glowing candlelight faces,
 * melting ivory beeswax candles, corked glowing apothecary potion vials, Laika-style
 * billowing linen mini-ghosts, radial silver spiderwebs, anatomical curved-wing bats,
 * and a buckled midnight-velvet witch hat seated snugly at the crown.
 *
 * `s.ss` material map:
 *   0 = forged gothic wrought-iron & ebony briar (brushed obsidian metal + warm bronze & silver moonlight sheen)
 *   1 = heirloom ribbed pumpkin rind (burnt-autumn orange + natural mottling + warm inner candlelight SSS)
 *   2 = molten flickering candlelight core & teardrop flame (white-gold heart to fiery tangerine halo)
 *   3 = gnarled woody pumpkin stem, spiral tendril & rustic cork stopper
 *   4 = midnight plush velvet witch hat & curved anatomical bat wings (deep charcoal-plum + soft velvet rim)
 *   5 = creamy melting beeswax candle (`across < 0.5`), billowing linen ghost (`across ~ 0.15`), & silver spiderweb silk (`across > 0.7`)
 *   6 = glowing apothecary potion glass flask (luminous emerald-jade / amethyst glass with crisp speculars)
 *   7 = hammered antique brass & tarnished copper (witch hat buckle, hatband, gothic collars, candle saucers)
 */
export const halloweenStyle: ArtStyle = {
  id: 'halloween',
  label: 'Halloween',
  category: 'sculptural',
  technique: 'Gothic autumn stop-motion sculpture: forged wrought-iron briars, carved 12-ribbed glowing heirloom Jack-o-Lanterns, melting beeswax candles, corked potion vials, radial spiderwebs, anatomical bats, and a buckled velvet witch hat.',
  mesh: 'halloween',
  halloween: { pumpkinScale: 1.0, batCount: 1.0 },
  art: {
    halloween: { pumpkinScale: 1.22, batCount: 1.35 },
    note: 'lavish All Hallows Eve: larger heirloom Jack-o-Lanterns, extra melting candles, denser radial spiderwebs, and dramatic gothic bats.',
  },
  palette: {
    colors: [[0.94, 0.44, 0.10], [0.34, 0.18, 0.50]],
    presets: [
      ['Autumn Lantern', '#f0701a', '#572e80'],
      ['Apothecary Brew', '#e8681c', '#2e9e54'],
      ['Crimson Gothic', '#cc2b2b', '#3a224a'],
      ['Moonlit Violet', '#f5882a', '#6340b5'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 keyDir  = normalize(vec3(0.45, 0.64, 0.62));
  vec3 fillDir = normalize(vec3(-0.75, 0.28, 0.58));
  vec3 N = normalize(s.n);
  float ndl = dot(N, keyDir);
  float ndv = clamp(dot(N, s.v), 0.0, 1.0);
  float Lkey = pow(clamp((ndl + 0.36) / 1.36, 0.0, 1.0), 1.08);
  float Lfill = clamp((dot(N, fillDir) + 0.50) / 1.50, 0.0, 1.0);
  float sky = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.5);
  float ao = clamp(s.phys.x, 0.0, 0.65);

  vec3 colPump = lin(uColA);
  vec3 colSpook = lin(uColB);

  // 0: Forged Gothic Wrought-Iron & Ebony Briar (brushed dark gunmetal + cool moonlit specular + warm bronze bounce)
  if (s.ss < 0.5) {
    float hammer = fbm2(vec2(s.run.x * 3.5 + s.seed, s.across * 16.0));
    float fine = vnoise2(vec2(s.run.x * 14.0, s.across * 28.0) + s.seed);
    vec3 ironDark = mix(lin(vec3(0.11, 0.10, 0.14)), colSpook * 0.22, 0.35);
    vec3 ironMid  = mix(lin(vec3(0.24, 0.22, 0.28)), colSpook * 0.42, 0.32);
    vec3 base = mix(ironDark, ironMid, 0.32 + 0.52 * hammer + 0.16 * fine);
    vec3 c = base * (0.44 + 0.72 * (0.72 * Lkey + 0.28 * Lfill)) * (1.0 - 0.30 * ao);
    // Warm subtle candlelight bounce from nearby pumpkins + silvery moonlight metallic sheen
    c += colPump * clamp(-N.y * 0.5 + 0.5, 0.0, 1.0) * 0.10;
    c += mix(lin(vec3(0.74, 0.72, 0.88)), colSpook * 1.45, 0.32) * (blinn(N, s.v, 44.0) * 0.32 + fres * 0.34);
    return c;
  }

  // 1: Heirloom 12-Ribbed Pumpkin Rind (rich autumn mottled skin + deep rib creases + warm candle SSS!)
  if (s.ss < 1.5) {
    float rib = clamp(s.phys.y, 0.0, 1.0);
    float mottle = fbm2(vec2(s.around * 16.0 + s.seed, s.across * 14.0));
    float speck  = vnoise2(vec2(s.around * 42.0, s.across * 36.0) + s.seed);
    vec3 grooveCol = colPump * vec3(0.46, 0.22, 0.08);
    vec3 rindCol   = colPump * vec3(1.16, 1.04, 0.84);
    vec3 warmGold  = mix(colPump, lin(vec3(1.0, 0.74, 0.22)), 0.45);
    vec3 base = mix(grooveCol, rindCol, clamp(0.24 + 0.68 * rib, 0.0, 1.0));
    base = mix(base, warmGold, smoothstep(0.55, 0.85, mottle) * 0.32);
    base *= 0.94 + 0.12 * speck;
    vec3 deepShadow = pow(max(base, vec3(0.005)), vec3(1.32)) * vec3(1.08, 0.92, 0.82);
    vec3 c = mix(deepShadow * 0.62, base * 1.18, 0.72 * Lkey + 0.20 * Lfill + 0.08 * sky) * (1.0 - 0.28 * ao);
    // Warm flickering candlelight subsurface glow bleeding subtly through deep ribs
    c += lin(vec3(1.0, 0.56, 0.10)) * (pow(1.0 - rib, 2.2) * 0.14 + fres * 0.10);
    // Natural waxy heirloom pumpkin sheen
    c += vec3(1.0, 0.93, 0.82) * (blinn(N, s.v, 36.0) * 0.28 + blinn(N, s.v, 10.0) * 0.06);
    return c;
  }

  // 2: Molten Glowing Candlelight Core & Teardrop Flame (white-gold core -> fiery amber-orange edge!)
  if (s.ss < 2.5) {
    vec3 whiteGold = lin(vec3(1.0, 0.96, 0.66)) * 1.72;
    vec3 warmAmber = lin(vec3(1.0, 0.62, 0.12)) * 1.32;
    vec3 deepFlame = lin(vec3(0.95, 0.34, 0.04)) * 1.02;
    float hot = clamp(pow(abs(dot(N, s.v)), 0.55), 0.0, 1.0);
    vec3 c = mix(deepFlame, warmAmber, smoothstep(0.0, 0.42, hot));
    c = mix(c, whiteGold, smoothstep(0.32, 0.88, hot));
    return c;
  }

  // 3: Woody Curled Pumpkin Stem, Dark-Charred Carved Cavity Rim & Cork Stopper
  if (s.ss < 3.5) {
    float isCutRim = s.phys.y > 0.75 ? 1.0 : 0.0;
    float stria = vnoise2(vec2(s.t * 22.0 + s.seed, s.across * 18.0));
    vec3 stemCol = mix(lin(vec3(0.24, 0.27, 0.12)), lin(vec3(0.44, 0.42, 0.20)), stria);
    // Deep charred-umber carved pumpkin-wall bevel right around glowing eyes & grin (gives crisp 3D recessed depth!)
    vec3 cutRim = mix(lin(vec3(0.16, 0.05, 0.02)), colPump * vec3(0.42, 0.16, 0.04), 0.52);
    vec3 base = mix(stemCol, cutRim, isCutRim);
    vec3 c = base * (0.44 + 0.66 * (0.72 * Lkey + 0.28 * Lfill)) * (1.0 - 0.20 * ao);
    return c;
  }

  // 4: Midnight Plush Brocade Velvet Witch Hat, Gothic Beta-Scrolls & Curved Anatomical Bat Wings
  if (s.ss < 4.5) {
    float velvetNoise = vnoise2(vec2(s.around * 28.0 + s.seed, s.across * 28.0));
    // Subtle Victorian damask brocade swirl catching velvet light on ribbons & witch hat
    float damask = smoothstep(0.48, 0.72, fbm2(vec2(s.t * 8.0 + s.seed, s.around * 10.0)));
    vec3 deepVelvet = mix(lin(vec3(0.06, 0.04, 0.10)), colSpook * 0.24, 0.42);
    vec3 sheenVelvet = mix(lin(vec3(0.28, 0.14, 0.44)), colSpook * 0.92, 0.46);
    vec3 base = mix(deepVelvet, sheenVelvet, clamp(0.16 + 0.52 * Lkey + 0.16 * velvetNoise + 0.16 * damask, 0.0, 1.0));
    vec3 c = base * (0.50 + 0.64 * (0.70 * Lkey + 0.30 * Lfill)) * (1.0 - 0.24 * ao);
    c += mix(lin(vec3(0.64, 0.36, 0.90)), colPump * 0.85, 0.22) * pow(1.0 - ndv, 2.0) * 0.58;
    c += vec3(0.86, 0.80, 0.98) * blinn(N, s.v, 48.0) * (0.14 + 0.12 * damask);
    return c;
  }

  // 5: Creamy Melting Beeswax Candles, Billowing Linen Mini-Ghosts & Silver Spiderweb Silk
  if (s.ss < 5.5) {
    float isSilk = s.across > 0.70 ? 1.0 : 0.0;
    vec3 waxCream = lin(vec3(0.96, 0.92, 0.82));
    vec3 waxShade = lin(vec3(0.76, 0.68, 0.56));
    vec3 silkCol  = lin(vec3(0.86, 0.88, 0.95));
    vec3 base = mix(mix(waxShade, waxCream, 0.35 + 0.65 * Lkey), silkCol, isSilk);
    vec3 c = base * (0.56 + 0.58 * (0.72 * Lkey + 0.28 * Lfill)) * (1.0 - 0.18 * ao);
    // Warm waxy candle subsurface glow near top of candle (s.phys.y)
    float flameGlow = (1.0 - isSilk) * clamp(s.phys.y, 0.0, 1.0);
    c += lin(vec3(1.0, 0.72, 0.28)) * flameGlow * 0.34;
    c += vec3(1.0, 0.98, 0.94) * (blinn(N, s.v, 30.0) * 0.18 + fres * (0.20 + 0.28 * isSilk));
    return c;
  }

  // 6: Glowing Apothecary Potion Flask Glass (translucent emerald-jade / spectral amethyst!)
  if (s.ss < 6.5) {
    float vialHue = s.across > 0.5 ? 1.0 : 0.0;
    vec3 emerald  = lin(vec3(0.18, 0.84, 0.44));
    vec3 amethyst = mix(lin(vec3(0.58, 0.24, 0.92)), colSpook * 1.35, 0.45);
    vec3 potion = mix(emerald, amethyst, vialHue);
    vec3 deepGlass = potion * 0.36;
    vec3 glowCore  = mix(potion * 1.28, vec3(0.95, 1.0, 0.92), 0.22);
    vec3 c = mix(deepGlass, glowCore, clamp(0.32 + 0.68 * pow(ndv, 0.75), 0.0, 1.0));
    c *= 0.68 + 0.45 * Lkey;
    // Crisp glossy blown-glass specular highlight & fresnel rim
    c += vec3(0.96, 1.0, 0.98) * (blinn(N, s.v, 140.0) * 0.88 + fres * 0.42);
    return c;
  }

  // 7: Hammered Antique Brass & Tarnished Autumn Copper (witch hat buckle, hatband, gothic iron collars!)
  float patina = vnoise2(vec2(s.around * 24.0 + s.seed, s.across * 24.0));
  vec3 brassDark = lin(vec3(0.46, 0.28, 0.10));
  vec3 brassGold = lin(vec3(0.92, 0.70, 0.30));
  vec3 base = mix(brassDark, brassGold, 0.35 + 0.55 * Lkey + 0.12 * patina);
  vec3 c = base * (0.55 + 0.65 * (0.74 * Lkey + 0.26 * Lfill)) * (1.0 - 0.22 * ao);
  c += lin(vec3(1.0, 0.92, 0.66)) * (blinn(N, s.v, 68.0) * 0.65 + fres * 0.28);
  return c;
}`,
  // Clean crisp rendering with zero muddy ink outlines
  ink: { ...baseInk, width: 0, opacity: 0 },
};
