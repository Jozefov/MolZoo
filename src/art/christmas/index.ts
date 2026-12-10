import { ArtStyle, baseInk } from '../types';

/**
 * Christmas — festive 3D evergreen pine garland, hand-blown ruby & emerald glass ornaments,
 * peppermint candy-cane spirals, warm glowing fairy lights, velvet bows, and a golden star crown.
 *
 * `s.ss` material map:
 *   0 = evergreen pine garland & needle boughs (spruce green + winter frost rim)
 *   1 = hand-blown glossy glass ornaments (ruby, emerald & sapphire via `s.across` + gold glitter band)
 *   2 = peppermint candy-cane swirl (glossy porcelain-white & cherry-red diagonal stripes)
 *   3 = brushed 18k champagne gold (star topper, ornament caps, tinsel wire)
 *   4 = warm glowing fairy-light bulbs (luminous golden-amber filament glow)
 *   5 = plush crimson velvet holiday bows & ribbon
 *   6 = glossy winter holly berries & fresh frosted snowdrifts
 */
export const christmasStyle: ArtStyle = {
  id: 'christmas',
  label: 'Christmas',
  category: 'sculptural',
  technique: 'Festive 3D holiday sculpture: evergreen pine garlands, peppermint candy-cane spirals, hand-blown glass baubles, glowing fairy lights, and a golden star topper.',
  mesh: 'christmas',
  christmas: { ornamentDensity: 1.0, lightGlow: 1.0 },
  art: {
    christmas: { ornamentDensity: 1.35, lightGlow: 1.3 },
    note: 'lavish Christmas showcase: extra-lush pine wreaths, larger glass ornaments, richer candy-cane swells, and bright golden starlight.',
  },
  palette: {
    colors: [[0.82, 0.11, 0.17], [0.10, 0.42, 0.22]],
    presets: [
      ['Classic Noel', '#d11c2b', '#1a6b38'],
      ['Winter Gold', '#c92434', '#165233'],
      ['Frost Pine', '#2a78b8', '#1f6454'],
      ['Cranberry Velvet', '#9c1438', '#1b4f2e'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 key = normalize(KEY);
  float ndl = dot(s.n, key);
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float wrap = clamp((ndl + 0.55) / 1.55, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - ndv, 3.0);
  vec3 r = reflect(-s.v, s.n);
  float softbox = sstep(-0.70, -0.18, r.x) * (1.0 - sstep(0.12, 0.48, r.x))
                * sstep(0.18, 0.52, r.y) * (1.0 - sstep(0.84, 0.98, r.y));
  float rimStrip = sstep(0.42, 0.58, r.x) * (1.0 - sstep(0.76, 0.90, r.x)) * sstep(-0.32, 0.76, r.y);
  float ao = clamp(s.phys.x, 0.0, 0.75);

  vec3 colRed = lin(uColA);
  vec3 colPine = lin(uColB);

  // 0: Evergreen Pine Garland & Needle Boughs
  if (s.ss < 0.5) {
    float needle = vnoise2(vec2(s.run.x * 6.0 + s.seed, s.across * 18.0));
    float tipFrost = sstep(0.68, 0.96, s.phys.y) * 0.45 + fres * 0.22;
    vec3 deepSpruce = colPine * vec3(0.42, 0.52, 0.48);
    vec3 brightNeed = colPine * vec3(1.18, 1.38, 0.96);
    vec3 base = mix(deepSpruce, brightNeed, clamp(0.35 + 0.45 * needle + 0.28 * s.phys.y, 0.0, 1.0));
    vec3 c = base * (0.34 + 0.66 * wrap) * (1.0 - 0.36 * ao);
    c = mix(c, vec3(0.88, 0.94, 0.99), tipFrost * 0.42);
    c += vec3(0.75, 0.92, 0.78) * blinn(s.n, s.v, 28.0) * 0.16;
    return c;
  }

  // 1: Hand-Blown Glossy Glass Ornaments (ruby, emerald, champagne-gold, cobalt via s.across)
  if (s.ss < 1.5) {
    float idx = fract(s.across);
    vec3 orb = idx < 0.36 ? colRed * 1.18
             : idx < 0.66 ? lin(vec3(0.08, 0.58, 0.30))
             : idx < 0.86 ? lin(vec3(0.92, 0.72, 0.20))
             : lin(vec3(0.14, 0.42, 0.84));
    // Crisp champagne-gold filigree equatorial belt on each bauble (using s.around = 0..1 pole-to-pole!)
    float eq = abs(s.around - 0.50);
    float belt = sstep(0.068, 0.036, eq) * (0.55 + 0.45 * sstep(0.014, 0.034, abs(eq - 0.028)));
    float sparkle = sstep(0.60, 0.92, vnoise2(vec2(s.phys.y * 28.0 + s.seed, s.around * 32.0)));
    vec3 gold = lin(vec3(0.99, 0.84, 0.36));
    vec3 base = mix(orb, gold * (1.05 + 0.30 * sparkle), belt * 0.88);
    vec3 deep = base * base * 0.42;
    vec3 c = mix(deep, base * 1.16, (0.60 * wrap + 0.40 * sky) * (1.0 - 0.32 * ao));
    c = mix(c, mix(base * 1.35, vec3(1.0, 0.98, 0.94), 0.72), fres * 0.68);
    c += vec3(1.0, 0.99, 0.96) * (softbox * 0.82 + rimStrip * 0.46) * (1.0 - 0.35 * ao);
    c += vec3(1.0) * blinn(s.n, s.v, 240.0) * 1.25;
    return c;
  }

  // 2: Peppermint Candy-Cane Diagonal Barber-Pole Swirl (true arc-length s.run.x!)
  if (s.ss < 2.5) {
    float phase = s.run.x * 2.15 + s.across * 6.2831853;
    float swirl = sin(phase);
    float pin   = sin(phase + 2.35);
    float redBand = sstep(-0.14, 0.22, swirl);
    float pinStripe = sstep(0.84, 0.95, pin);
    vec3 whiteSugar = lin(vec3(0.99, 0.97, 0.95));
    vec3 candyRed = colRed * 1.24;
    vec3 base = mix(whiteSugar, candyRed, clamp(redBand + pinStripe * 0.72, 0.0, 1.0));
    vec3 c = base * (0.44 + 0.56 * wrap + 0.14 * sky) * (1.0 - 0.26 * ao);
    c = mix(c, vec3(1.0, 0.99, 0.98), fres * 0.42);
    c += vec3(1.0) * (softbox * 0.62 + blinn(s.n, s.v, 190.0) * 0.95) * (1.0 - 0.30 * ao);
    return c;
  }

  // 3: Brushed 18k Champagne Gold (Star Topper, Bauble Caps, Tinsel)
  if (s.ss < 3.5) {
    vec3 gold = lin(vec3(0.99, 0.82, 0.32));
    vec3 amber = lin(vec3(0.72, 0.44, 0.08));
    float sheen = 0.5 + 0.5 * sin(r.x * 5.0 + r.y * 4.0);
    vec3 c = mix(amber, gold * 1.22, clamp(0.32 + 0.52 * wrap + 0.28 * sheen, 0.0, 1.0)) * (1.0 - 0.28 * ao);
    c += vec3(1.0, 0.96, 0.82) * (softbox * 0.75 + blinn(s.n, s.v, 160.0) * 1.15);
    c += gold * fres * 0.45;
    return c;
  }

  // 4: Warm Glowing Fairy-Light Bulbs
  if (s.ss < 4.5) {
    vec3 hotCore = lin(vec3(1.0, 0.97, 0.82)) * 1.65;
    vec3 warmGlow = lin(vec3(1.0, 0.72, 0.22)) * 1.15;
    vec3 c = mix(warmGlow, hotCore, pow(ndv, 0.65));
    c += vec3(1.0, 0.95, 0.78) * blinn(s.n, s.v, 90.0) * 0.65;
    return c;
  }

  // 5: Plush Crimson Velvet Holiday Ribbon & Bows
  if (s.ss < 5.5) {
    float edgeGold = sstep(0.84, 0.96, abs(s.across - 0.5) * 2.0);
    vec3 velvet = mix(colRed * 0.52, colRed * 1.12, pow(1.0 - ndv, 1.4) * 0.7 + wrap * 0.45);
    vec3 goldTrim = lin(vec3(0.96, 0.78, 0.30)) * (0.65 + 0.55 * wrap);
    vec3 c = mix(velvet, goldTrim, edgeGold) * (1.0 - 0.25 * ao);
    c += vec3(1.0, 0.86, 0.78) * blinn(s.n, s.v, 48.0) * (0.14 + 0.55 * edgeGold);
    return c;
  }

  // 6: Glossy Holly Berries & Fresh Snowdrifts
  if (s.across > 0.5) {
    // Crisp sunlit snowdrift
    vec3 snow = lin(vec3(0.96, 0.98, 1.0));
    vec3 coolShade = lin(vec3(0.74, 0.84, 0.96));
    float glint = sstep(0.84, 0.98, vnoise2(s.canvas * 18.0 + s.seed));
    return mix(coolShade, snow, clamp(0.35 + 0.65 * wrap, 0.0, 1.0)) + vec3(0.85) * glint * 0.35;
  }
  vec3 berry = lin(vec3(0.86, 0.06, 0.12));
  vec3 c = mix(berry * 0.38, berry * 1.18, wrap) * (1.0 - 0.25 * ao);
  c += vec3(1.0) * (softbox * 0.55 + blinn(s.n, s.v, 200.0) * 1.1);
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.22, 0.14], color2: [0.46, 0.12, 0.12], width: 0.55, opacity: 0.22, softness: 1.3 },
};
