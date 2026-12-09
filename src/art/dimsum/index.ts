import { ArtStyle, baseInk } from '../types';

/**
 * Cantonese Dim Sum ("Yum Cha" / 飲茶):
 * Every chemical ring becomes a genuine woven Cantonese bamboo steamer basket (蒸籠)
 * holding a different sculpted 3D dim sum dish (Xiao Long Bao, Siu Mai with crab roe,
 * Jade Spinach Dumplings, Char Siu Bao, Har Gow crystal shrimp bonnets, Black Truffle
 * Dumplings with gold leaf, Dan Tat egg tarts, porcelain braised ribs, and Lo Mai Gai),
 * connected by lacquered rosewood chopsticks and miniature porcelain chili-oil saucers.
 */
export const dimsumStyle: ArtStyle = {
  id: 'dimsum',
  label: 'Dim Sum',
  category: 'sculptural',
  technique: 'Cantonese yum cha feast: each chemical ring becomes a woven bamboo steamer basket holding a different sculpted dim sum dish (xiao long bao, siu mai, jade dumplings, char siu bao, har gow, black truffle dumplings, egg tarts, braised ribs, lotus parcels), joined by lacquered chopsticks and dipping saucers.',
  mesh: 'dimsum',
  dimsum: { scale: 1.0, extraBaskets: 2 },
  palette: {
    colors: [[0.76, 0.56, 0.30], [0.34, 0.12, 0.08]],
    presets: [
      ['Yum Cha', '#c28f4d', '#571f14'],
      ['Jade Palace', '#b88948', '#1e7a48'],
      ['Midnight Tea', '#755436', '#262328'],
      ['Canton Porcelain', '#d8b377', '#1d4b8f'],
      ['Golden Brunch', '#c48238', '#8f3716'],
    ],
  },
  art: {
    note: 'full teahouse banquet: generous overflowing bamboo steamers across every ring and hub.',
    dimsum: { scale: 1.15, extraBaskets: 4 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 bambooBase = lin(uColA); // Warm toasted bamboo basket tone
  vec3 lacquerCol = lin(uColB); // Rosewood lacquer / Canton teahouse accent

  vec3 Lkey  = normalize(KEY);
  vec3 Lfill = normalize(vec3(-0.55, 0.65, 0.52));
  vec3 N     = normalize(s.n);
  vec3 V     = normalize(s.v);

  float uVal = clamp(s.run.x, 0.0, 1.0);
  float vVal = clamp(s.across, 0.0, 1.0);
  float ao   = clamp(s.phys.x, 0.0, 0.92);
  float aux  = s.phys.y;

  float grain   = fbm2(vec2(vVal * 36.0, uVal * 10.0) + s.seed);
  float fineTex = fbm2(vObjPos.xy * 11.0 + vObjPos.z * 7.0 + s.seed);

  // Subtle screen-space tactile bump on bamboo staves and rattan hoops
  if (s.ss < 1.5) {
    float hBump = s.ss < 0.5 ? (grain * 0.65 + 0.35 * sin(vVal * 110.0)) : sin((vVal * 72.0 + uVal * 5.0) * 3.14159) * (1.0 - step(0.5, s.elem.x));
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * 0.16, vec3(-0.28), vec3(0.28)));
    }
  }

  float ndl  = max(dot(N, Lkey), 0.0);
  float wrap = max((dot(N, Lkey) + 0.42) / 1.42, 0.0);
  float fill = max(dot(N, Lfill), 0.0);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);

  vec3 warmKey  = vec3(1.16, 1.07, 0.95);
  vec3 softFill = vec3(0.42, 0.44, 0.48);

  if (s.ss > 4.5) {
    // ss = 5: Soft crinkled white perforated parchment steamer paper (subtle realistic steam holes)
    vec2 pxy = s.elem.yz * 5.2;
    vec2 g1 = fract(pxy) - 0.5;
    vec2 g2 = fract(pxy + vec2(0.5, 0.5)) - 0.5;
    float dHole = min(length(g1), length(g2));
    float holeMask = (1.0 - smoothstep(0.065, 0.105, dHole)) * smoothstep(0.88, 0.65, length(s.elem.yz));
    float crinkle = fbm2(pxy * 2.8 + s.seed);
    vec3 paperCol = lin(vec3(0.95, 0.93, 0.89)) * (0.90 + 0.16 * crinkle);
    vec3 underSlat = bambooBase * 0.34;
    vec3 col = mix(paperCol, underSlat, holeMask * 0.62);
    vec3 c = col * (0.36 * softFill + 1.04 * warmKey * wrap) * (1.0 - 0.48 * ao);
    c += vec3(0.98, 0.96, 0.92) * blinn(N, V, 18.0) * 0.08 * (1.0 - holeMask);
    return c;
  } else if (s.ss > 3.5) {
    // ss = 4: Glazed white Cantonese porcelain saucer with delicate Ming cobalt rim hairline
    vec3 chinaWhite = lin(vec3(0.98, 0.97, 0.95));
    vec3 rimTint = mix(lin(vec3(0.14, 0.30, 0.64)), lacquerCol, 0.25);
    float rimStripe = smoothstep(0.76, 0.94, aux);
    vec3 col = mix(chinaWhite, rimTint, rimStripe * 0.72);
    vec3 c = col * (0.36 * softFill + 1.05 * warmKey * wrap) * (1.0 - 0.34 * ao);
    c += vec3(1.0, 0.99, 0.97) * blinn(N, V, 115.0) * 0.56;
    c += vec3(0.88, 0.92, 0.98) * fres * 0.18;
    return c;
  } else if (s.ss > 2.5) {
    // ss = 3: Savory & sweet dim sum fillings, glazes, roe, custard & garnishes
    float fType = s.elem.x;
    if (fType < 0.5) {
      // 0: Savory warm golden-pink minced pork & shrimp Siu Mai filling
      vec3 porkA = lin(vec3(0.86, 0.65, 0.48));
      vec3 porkB = lin(vec3(0.68, 0.46, 0.32));
      vec3 col = mix(porkB, porkA, 0.35 + 0.65 * fineTex);
      vec3 c = col * (0.30 * softFill + 1.08 * warmKey * wrap) * (1.0 - 0.42 * ao);
      c += vec3(1.0, 0.92, 0.82) * blinn(N, V, 42.0) * 0.28;
      return c;
    } else if (fType < 1.5) {
      // 1: Vivid translucent orange crab roe / tobiko pearls
      vec3 roe = lin(vec3(0.97, 0.34, 0.05));
      vec3 roeGlow = lin(vec3(1.0, 0.58, 0.14));
      vec3 col = mix(roe, roeGlow, fres * 0.55 + 0.25 * fineTex);
      vec3 c = col * (0.26 * softFill + 1.12 * warmKey * wrap) * (1.0 - 0.25 * ao);
      c += vec3(1.0, 0.95, 0.86) * blinn(N, V, 95.0) * 0.68;
      return c;
    } else if (fType < 2.5) {
      // 2: Glossy crimson-mahogany honey-glazed Char Siu BBQ pork
      vec3 bbq = mix(lin(vec3(0.46, 0.07, 0.04)), lin(vec3(0.74, 0.18, 0.07)), fineTex);
      vec3 c = bbq * (0.22 * softFill + 1.10 * warmKey * ndl) * (1.0 - 0.42 * ao);
      c += vec3(1.0, 0.86, 0.72) * blinn(N, V, 85.0) * 0.55;
      return c;
    } else if (fType < 3.5) {
      // 3: Silky mirror-glossy Dan Tat golden egg custard with subtle caramelized oven spots
      float spot = smoothstep(0.68, 0.88, fbm2(s.elem.yz * 6.5 + s.seed));
      vec3 cust = lin(vec3(0.96, 0.72, 0.14));
      vec3 brul = lin(vec3(0.54, 0.24, 0.04));
      vec3 col = mix(cust, brul, spot * 0.58);
      vec3 c = col * (0.30 * softFill + 1.12 * warmKey * wrap) * (1.0 - 0.22 * ao);
      c += vec3(1.0, 0.97, 0.88) * blinn(N, V, 125.0) * 0.72;
      c += lin(vec3(1.0, 0.82, 0.28)) * fres * 0.18;
      return c;
    } else if (fType < 4.5) {
      // 4: Glistening deep red-amber braised ribs / black-bean soy glaze
      vec3 glaze = mix(lin(vec3(0.24, 0.08, 0.04)), lin(vec3(0.64, 0.24, 0.06)), 0.35 + 0.65 * fineTex);
      vec3 c = glaze * (0.20 * softFill + 1.14 * warmKey * wrap) * (1.0 - 0.46 * ao);
      c += vec3(1.0, 0.90, 0.76) * blinn(N, V, 105.0) * 0.65;
      return c;
    } else if (fType < 5.5) {
      // 5: Fiery translucent ruby-crimson chili oil & fresh red chili slices
      vec3 chili = mix(lin(vec3(0.68, 0.04, 0.02)), lin(vec3(0.95, 0.16, 0.04)), fineTex);
      vec3 c = chili * (0.24 * softFill + 1.16 * warmKey * wrap) * (1.0 - 0.28 * ao);
      c += vec3(1.0, 0.92, 0.82) * blinn(N, V, 115.0) * 0.72;
      return c;
    } else {
      // 6: Crisp fresh emerald scallion rings & sweet green peas
      vec3 green = mix(lin(vec3(0.11, 0.46, 0.10)), lin(vec3(0.32, 0.74, 0.18)), fineTex);
      vec3 c = green * (0.30 * softFill + 1.08 * warmKey * wrap) * (1.0 - 0.30 * ao);
      c += vec3(0.92, 1.0, 0.86) * blinn(N, V, 48.0) * 0.28;
      return c;
    }
  } else if (s.ss > 1.5) {
    // ss = 2: Translucent steamed dumpling dough, crystal skins, buns, tart crusts & lotus leaves
    float dType   = s.elem.x;
    float crease  = clamp(s.elem.y, 0.0, 1.0);
    float blush   = clamp(s.elem.z, 0.0, 1.0);
    float finMask = clamp(s.elem.w, 0.0, 1.0);
    float sss     = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.8) * 0.55 + 0.45 * wrap;

    if (dType < 0.5) {
      // 0: Xiao Long Bao thin ivory pleated soup dumpling dough with crisp spiral fold depth & warm broth glow
      vec3 dough = lin(vec3(0.95, 0.90, 0.79)) * (0.94 + 0.12 * fineTex);
      vec3 broth = lin(vec3(0.84, 0.64, 0.38));
      vec3 col = mix(dough, broth, blush * 0.38);
      col *= (1.0 - 0.34 * crease);
      vec3 c = col * (0.34 * softFill + 1.06 * warmKey * wrap) * (1.0 - 0.46 * ao);
      c += lin(vec3(0.96, 0.82, 0.58)) * sss * blush * 0.18;
      c += vec3(1.0, 0.96, 0.90) * blinn(N, V, 34.0) * 0.24;
      return c;
    } else if (dType < 1.5) {
      // 1: Har Gow translucent pearlescent crystal wheat-starch skin with warm rosy coral shrimp blush!
      vec3 crystal = lin(vec3(0.96, 0.94, 0.92));
      vec3 shrimp  = lin(vec3(0.95, 0.48, 0.38));
      vec3 col = mix(crystal, shrimp, blush * 0.54);
      col = mix(col, lin(vec3(0.99, 0.98, 0.97)), finMask * 0.52);
      col *= (1.0 - 0.30 * crease);
      vec3 c = col * (0.34 * softFill + 1.04 * warmKey * wrap) * (1.0 - 0.40 * ao);
      c += shrimp * sss * blush * 0.26;
      c += vec3(1.0, 0.98, 0.96) * blinn(N, V, 62.0) * 0.38;
      c += vec3(0.96, 0.94, 0.92) * fres * 0.18;
      return c;
    } else if (dType < 2.5) {
      // 2: Vibrant translucent Jade Spinach / Chive crescent dumpling
      vec3 jadeCore = lin(vec3(0.14, 0.48, 0.11));
      vec3 jadeGlow = lin(vec3(0.36, 0.78, 0.18));
      vec3 col = mix(jadeCore, jadeGlow, 0.35 + 0.42 * finMask + 0.23 * fineTex);
      col *= (1.0 - 0.28 * crease);
      vec3 c = col * (0.30 * softFill + 1.08 * warmKey * wrap) * (1.0 - 0.38 * ao);
      c += jadeGlow * sss * (0.28 + 0.32 * finMask);
      c += vec3(0.94, 1.0, 0.88) * blinn(N, V, 54.0) * 0.34;
      return c;
    } else if (dType < 3.5) {
      // 3: Dramatic satin-obsidian Black Truffle / Squid-Ink dumpling with subtle 24k gold-leaf flecks!
      vec3 inkSkin = lin(vec3(0.11, 0.11, 0.13)) * (0.86 + 0.28 * fineTex);
      vec3 col = inkSkin * (1.0 - 0.30 * crease);
      float goldFleck = smoothstep(0.76, 0.90, fbm2(vObjPos.xy * 19.0 + s.seed)) * smoothstep(0.28, 0.72, finMask);
      vec3 goldCol = lin(vec3(0.96, 0.76, 0.24));
      col = mix(col, goldCol, goldFleck * 0.85);
      vec3 c = col * (0.28 * softFill + 1.12 * warmKey * wrap) * (1.0 - 0.38 * ao);
      c += vec3(0.86, 0.88, 0.94) * blinn(N, V, 52.0) * 0.34;
      c += goldCol * goldFleck * 0.65;
      c += vec3(0.42, 0.44, 0.50) * fres * 0.22;
      return c;
    } else if (dType < 4.5) {
      // 4: Pillowy matte snow-white Char Siu Bao steamed cloud bun
      vec3 bunWhite = lin(vec3(0.96, 0.94, 0.90)) * (0.94 + 0.10 * fineTex);
      vec3 splitTint = lin(vec3(0.84, 0.74, 0.64));
      vec3 col = mix(bunWhite, splitTint, crease * 0.45);
      vec3 c = col * (0.40 * softFill + 1.02 * warmKey * wrap) * (1.0 - 0.46 * ao);
      c += vec3(1.0, 0.98, 0.94) * fres * 0.12;
      return c;
    } else if (dType < 5.5) {
      // 5: Corrugated golden-yellow Siu Mai egg-noodle wrapper
      vec3 eggGold = lin(vec3(0.93, 0.72, 0.16));
      vec3 eggDeep = lin(vec3(0.74, 0.48, 0.08));
      vec3 col = mix(eggDeep, eggGold, 0.55 + 0.45 * fineTex);
      vec3 c = col * (0.30 * softFill + 1.10 * warmKey * wrap) * (1.0 - 0.44 * ao);
      c += vec3(1.0, 0.93, 0.72) * blinn(N, V, 34.0) * 0.22;
      return c;
    } else if (dType < 6.5) {
      // 6: Crisp toasted golden-brown Dan Tat puff-pastry tart crust (clear contrast against bright egg custard!)
      float layers = 0.5 + 0.5 * sin(uVal * 48.0 + fineTex * 4.5);
      vec3 pastryA = lin(vec3(0.76, 0.48, 0.16));
      vec3 pastryB = lin(vec3(0.46, 0.24, 0.06));
      vec3 col = mix(pastryB, pastryA, 0.42 + 0.38 * layers + 0.20 * fineTex);
      vec3 c = col * (0.26 * softFill + 1.12 * warmKey * wrap) * (1.0 - 0.46 * ao);
      c += vec3(0.98, 0.84, 0.58) * blinn(N, V, 22.0) * 0.14;
      return c;
    } else {
      // 7: Steamed sage-olive lotus leaf (Lo Mai Gai) with warm translucent glutinous rice glow & fine leaf veins
      float veins = 0.5 + 0.5 * sin((uVal * 28.0 + vVal * 18.0) + fineTex * 3.0);
      vec3 leafDark = lin(vec3(0.32, 0.38, 0.20));
      vec3 leafWarm = lin(vec3(0.58, 0.58, 0.36));
      vec3 col = mix(leafDark, leafWarm, 0.36 + 0.32 * veins + 0.32 * fineTex);
      col *= (1.0 - 0.26 * aux);
      vec3 c = col * (0.30 * softFill + 1.06 * warmKey * wrap) * (1.0 - 0.46 * ao);
      c += vec3(0.94, 0.96, 0.82) * blinn(N, V, 44.0) * 0.26;
      return c;
    }
  } else if (s.ss > 0.5) {
    // ss = 1: Woven rattan hoops (elem.x = 0), rosewood chopsticks (elem.x = 1), 24k gold bands (elem.x = 2)
    float mType = s.elem.x;
    if (mType < 0.5) {
      // Diagonal crisscross woven dark rattan binding hoops on bamboo steamers
      float weave = 0.5 + 0.5 * sin((vVal * 72.0 + uVal * 5.0) * 3.14159);
      vec3 rattanA = bambooBase * vec3(0.54, 0.44, 0.34);
      vec3 rattanB = bambooBase * vec3(0.30, 0.22, 0.16);
      vec3 col = mix(rattanB, rattanA, 0.35 + 0.65 * weave);
      vec3 c = col * (0.26 * softFill + 1.08 * warmKey * wrap) * (1.0 - 0.48 * ao);
      c += vec3(0.92, 0.82, 0.68) * blinn(N, V, 28.0) * 0.14;
      return c;
    } else if (mType < 1.5) {
      // Glossy lacquered dark rosewood chopsticks
      vec3 rosewood = mix(lacquerCol * 0.52, lacquerCol * 0.92, 0.35 + 0.65 * grain);
      vec3 c = rosewood * (0.24 * softFill + 1.12 * warmKey * wrap) * (1.0 - 0.40 * ao);
      c += vec3(1.0, 0.92, 0.86) * blinn(N, V, 76.0) * 0.42;
      c += lacquerCol * fres * 0.16;
      return c;
    } else {
      // Metallic 24k gold chopstick inlay collar band
      vec3 gold = lin(vec3(0.94, 0.74, 0.22));
      vec3 c = gold * (0.28 * softFill + 1.25 * warmKey * (0.45 + 0.55 * ndl));
      c += vec3(1.0, 0.96, 0.78) * blinn(N, V, 110.0) * 0.75;
      return c;
    }
  } else {
    // ss = 0: Laminated woven Cantonese bamboo steamer walls & recessed slatted grate
    float isSlat = s.elem.x;
    float fiber = 0.5 + 0.5 * sin(vVal * 110.0 + grain * 6.0);
    vec3 bLight = bambooBase * vec3(1.14, 1.06, 0.94);
    vec3 bDark  = bambooBase * vec3(0.68, 0.58, 0.44);
    vec3 col = mix(bDark, bLight, 0.42 + 0.36 * grain + 0.22 * fiber);
    // Slightly deeper roasted tone on bottom grate slats and moist rim edge
    col = mix(col, bDark * 0.76, isSlat * 0.55);
    col = mix(col, bLight * 1.08, aux * 0.35);
    vec3 c = col * (0.28 * softFill + 1.10 * warmKey * wrap + 0.18 * fill) * (1.0 - 0.58 * ao);
    c += vec3(0.96, 0.88, 0.74) * blinn(N, V, 26.0) * 0.14 * (1.0 - 0.5 * ao);
    return c;
  }
}`,
  ink: { ...baseInk, color: [0.16, 0.11, 0.08], color2: [0.28, 0.18, 0.12], width: 0.12, opacity: 0.0, softness: 1.0 },
};
