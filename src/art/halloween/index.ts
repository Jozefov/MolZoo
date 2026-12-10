import { ArtStyle, baseInk } from '../types';

/**
 * Halloween — gnarled moonlit deadwood branches, ribbed 3D carved glowing Jack-o'-Lanterns,
 * swooping midnight bats, gossamer silver cobwebs, crooked witch hats, and cauldron-slime orbs.
 *
 * `s.ss` material map:
 *   0 = gnarled midnight deadwood bark (charcoal-plum grooves + eerie silver-violet moon rim)
 *   1 = ribbed pumpkin skin (burnt-tangerine organic rind + warm autumn shading)
 *   2 = glowing Jack-o'-Lantern carved candlelight (molten amber-gold fire inside eyes & grin)
 *   3 = gnarled woody pumpkin stem & mossy tendrils
 *   4 = midnight velvet witch's hat & bat wings (obsidian-indigo + eerie purple Fresnel rim)
 *   5 = gossamer silver cobweb silk & moonlit ghost wisps
 *   6 = luminous cauldron-brew neon-lime / spectral-violet magic orbs
 */
export const halloweenStyle: ArtStyle = {
  id: 'halloween',
  label: 'Halloween',
  category: 'sculptural',
  technique: 'Spooky 3D sculpture: gnarled midnight deadwood branches, ribbed glowing Jack-o-Lanterns, swooping bats, gossamer cobwebs, and luminous cauldron potion orbs.',
  mesh: 'halloween',
  halloween: { pumpkinScale: 1.0, batCount: 1.0 },
  art: {
    halloween: { pumpkinScale: 1.24, batCount: 1.45 },
    note: 'extra-spooky All Hallows Eve: larger glowing Jack-o-Lanterns, denser bat flocks, wilder cobwebs, and vivid cauldron glow.',
  },
  palette: {
    colors: [[0.96, 0.44, 0.08], [0.36, 0.16, 0.56]],
    presets: [
      ['Pumpkin Midnight', '#f57014', '#5c298f'],
      ['Cauldron Brew', '#f26b16', '#38b83c'],
      ['Blood Moon', '#d62828', '#331c4a'],
      ['Ghostly Violet', '#ff8c24', '#6b42c4'],
    ],
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 key = normalize(KEY);
  float ndl = dot(s.n, key);
  float ndv = clamp(dot(s.n, s.v), 0.0, 1.0);
  float wrap = clamp((ndl + 0.50) / 1.50, 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.8);
  float ao = clamp(s.phys.x, 0.0, 0.8);

  vec3 colPump = lin(uColA);
  vec3 colSpook = lin(uColB);

  // 0: Gnarled Haunted Deadwood Bark (arc-length grain!)
  if (s.ss < 0.5) {
    float grain = fbm2(vec2(s.run.x * 1.8 + s.seed, s.across * 18.0));
    float barkRidge = sstep(0.28, 0.78, grain);
    vec3 darkBark = mix(lin(vec3(0.11, 0.09, 0.14)), colSpook * 0.24, 0.45);
    vec3 paleBark = mix(lin(vec3(0.29, 0.24, 0.30)), colSpook * 0.50, 0.35);
    vec3 base = mix(darkBark, paleBark, barkRidge);
    vec3 c = base * (0.36 + 0.64 * wrap) * (1.0 - 0.42 * ao);
    // Cool silvery-violet moonlight rim
    c += mix(lin(vec3(0.58, 0.46, 0.92)), colSpook * 1.4, 0.45) * fres * 0.44;
    return c;
  }

  // 1: Ribbed Pumpkin Skin
  if (s.ss < 1.5) {
    float rib = clamp(s.phys.y, 0.0, 1.0);
    float speck = vnoise2(vec2(s.around * 22.0 + s.seed, s.across * 24.0));
    vec3 deepCrease = colPump * vec3(0.52, 0.26, 0.12);
    vec3 brightRind = colPump * vec3(1.18, 1.06, 0.82);
    vec3 base = mix(deepCrease, brightRind, clamp(0.28 + 0.64 * rib + 0.14 * speck, 0.0, 1.0));
    vec3 c = base * (0.38 + 0.62 * wrap) * (1.0 - 0.35 * ao);
    // Warm subsurface glow leaking subtly near pumpkin ribs
    c += lin(vec3(1.0, 0.58, 0.10)) * pow(1.0 - rib, 2.0) * 0.12;
    c += vec3(1.0, 0.90, 0.78) * blinn(s.n, s.v, 44.0) * 0.24;
    return c;
  }

  // 2: Glowing Carved Jack-o'-Lantern Eyes, Nose & Grin
  if (s.ss < 2.5) {
    vec3 blaze = lin(vec3(1.0, 0.94, 0.54)) * 1.55;
    vec3 ember = lin(vec3(1.0, 0.46, 0.05)) * 1.15;
    return mix(ember, blaze, pow(ndv, 0.55));
  }

  // 3: Woody Curled Pumpkin Stem
  if (s.ss < 3.5) {
    float stria = vnoise2(vec2(s.t * 18.0, s.across * 16.0));
    vec3 olive = lin(vec3(0.26, 0.31, 0.14));
    vec3 moss  = lin(vec3(0.42, 0.46, 0.22));
    return mix(olive, moss, stria) * (0.36 + 0.64 * wrap) * (1.0 - 0.30 * ao);
  }

  // 4: Midnight Velvet Bat Wings & Witch Hat
  if (s.ss < 4.5) {
    vec3 obsidian = lin(vec3(0.08, 0.06, 0.12));
    vec3 plumSheen = mix(lin(vec3(0.32, 0.16, 0.54)), colSpook * 1.15, 0.5);
    vec3 c = mix(obsidian, plumSheen, 0.22 + 0.52 * wrap) * (1.0 - 0.30 * ao);
    c += mix(lin(vec3(0.72, 0.46, 0.98)), colPump, 0.18) * fres * 0.62;
    c += vec3(0.82, 0.74, 0.98) * blinn(s.n, s.v, 54.0) * 0.18;
    return c;
  }

  // 5: Gossamer Silver Cobwebs & Ghostly Wisps
  if (s.ss < 5.5) {
    vec3 silk = lin(vec3(0.84, 0.86, 0.94));
    vec3 shadow = lin(vec3(0.54, 0.52, 0.68));
    return mix(shadow, silk, clamp(0.42 + 0.58 * wrap, 0.0, 1.0)) + vec3(0.9, 0.92, 1.0) * fres * 0.38;
  }

  // 6: Luminous Cauldron-Brew Slime & Spectral Potion Orbs
  float brewMix = s.across > 0.5 ? 1.0 : 0.0;
  vec3 lime = lin(vec3(0.46, 0.98, 0.18));
  vec3 violet = mix(lin(vec3(0.68, 0.24, 0.98)), colSpook * 1.5, 0.45);
  vec3 orb = mix(lime, violet, brewMix);
  vec3 c = mix(orb * 0.45, orb * 1.32, wrap) + orb * pow(ndv, 0.8) * 0.36;
  c += vec3(0.95, 1.0, 0.92) * (blinn(s.n, s.v, 160.0) * 0.95 + fres * 0.45);
  return c;
}`,
  ink: { ...baseInk, color: [0.10, 0.06, 0.16], color2: [0.28, 0.11, 0.04], width: 0.75, opacity: 0.34, softness: 1.2 },
};
