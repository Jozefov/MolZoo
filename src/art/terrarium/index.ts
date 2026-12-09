import { ArtStyle, baseInk } from '../types';

/**
 * Forest Moss & Driftwood Ruin — floating architectural botanical terrarium:
 * Weathered brutalist stone/concrete slabs following the molecular graph, overgrown with
 * 11,000+ curved 3D moss & grass blades, jagged splintered dark-bark deadwood stumps,
 * clustered orange-cap forest mushrooms, pink heather wildflower spikes, and a colorful
 * 3D butterfly perched on the highest splintered wood peak!
 */
export const terrariumStyle: ArtStyle = {
  id: 'terrarium',
  label: 'Forest Moss',
  category: 'sculptural',
  technique: 'Overgrown floating botanical diorama: weathered stone ruin beams blanketed in 11,000+ 3D grass & moss blades, splintered deadwood stumps, red-cap mushrooms, pink heather flowers and a perched 3D butterfly.',
  mesh: 'terrarium',
  terrarium: { grassCount: 19500, stumps: 4, mushrooms: 12, flowers: 28, butterfly: true },
  palette: {
    colors: [[0.56, 0.78, 0.22], [0.92, 0.62, 0.80]],
    presets: [
      ['Meadow & Heather', '#8fc738', '#eb9ecc'],
      ['Autumn Lichen', '#c99732', '#e05b3a'],
      ['Emerald Fern', '#2ea85a', '#f5c2d7'],
      ['Alpine Frost', '#6ea88c', '#c7b8f5'],
      ['Golden Moss', '#a8b832', '#ff9466'],
    ],
  },
  art: {
    note: 'wild ancient forest ruin: dense towering moss meadows, extra deadwood stumps and lush heather blooms.',
    terrarium: { grassCount: 15000, stumps: 6, mushrooms: 15, flowers: 30, butterfly: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 mossLight = lin(uColA);
  vec3 flowerCol = lin(uColB);
  vec3 Ldir = normalize(KEY);
  float L = clamp((dot(s.n, Ldir) + 0.42) / 1.42, 0.0, 1.0);
  float sky = s.n.y * 0.5 + 0.5;
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.2);
  float ao = clamp(s.phys.x, 0.0, 1.0);
  float uVal = clamp(s.run.x, 0.0, 1.0);
  float vTone = clamp(s.across, 0.0, 1.0);

  // Fine 3D triplanar mineral/bark grain
  vec3 wp = vObjPos * 4.2 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float n3 = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;

  vec3 c;
  if (s.ss > 4.5) {
    // ss = 5: Perched 3D colorful butterfly! Painted-lady / monarch iridescent orange, turquoise & dark veins!
    if (vTone < 0.02) {
      // Dark velvety butterfly body & antennae
      c = lin(vec3(0.10, 0.08, 0.07)) * (0.4 + 0.7 * L);
    } else {
      float rad = uVal;
      float vein = abs(sin(vTone * 18.0 + rad * 4.0));
      vec3 wingOrange = lin(vec3(0.95, 0.36, 0.14));
      vec3 wingTeal   = lin(vec3(0.18, 0.78, 0.82));
      vec3 wingCream  = lin(vec3(0.98, 0.94, 0.84));
      vec3 wingBlack  = lin(vec3(0.06, 0.05, 0.06));
      vec3 col = mix(wingTeal, wingOrange, smoothstep(0.18, 0.72, vTone));
      col = mix(col, wingCream, smoothstep(0.76, 0.92, rad) * (1.0 - smoothstep(0.92, 0.99, rad)));
      // Dark wing margin border & delicate veins
      float border = smoothstep(0.84, 0.96, rad) + (1.0 - smoothstep(0.0, 0.14, vein)) * 0.55;
      col = mix(col, wingBlack, clamp(border, 0.0, 0.92));
      c = col * (0.55 + 0.65 * L) + col * fres * 0.32;
    }
  } else if (s.ss > 3.5) {
    // ss = 4: Pastel pink/lavender heather wildflower spikes & tiny crisp white star blooms!
    vec3 petal = vTone > 0.8 ? lin(vec3(0.98, 0.97, 0.93)) : mix(flowerCol * 0.78, mix(flowerCol, vec3(1.0, 0.95, 0.98), 0.45), uVal);
    c = petal * (0.58 + 0.54 * L);
    c = mix(c, mix(petal, vec3(1.0), 0.38), fres * 0.42);
  } else if (s.ss > 2.5) {
    // ss = 3: Miniature forest mushrooms — cream stalk (u < 0.52) + vibrant red-orange cap (u >= 0.52)!
    vec3 stalk = lin(vec3(0.93, 0.88, 0.78));
    vec3 capOrange = lin(vec3(0.88, 0.25, 0.09));
    vec3 capRim = lin(vec3(0.96, 0.54, 0.18));
    float isCap = smoothstep(0.48, 0.58, uVal);
    float spot = smoothstep(0.74, 0.82, vnoise2(vObjPos.xz * 14.0 + s.seed));
    vec3 cap = mix(mix(capRim, capOrange, smoothstep(0.55, 0.88, uVal)), stalk, spot * 0.42);
    vec3 col = mix(stalk, cap, isCap);
    c = col * (0.42 + 0.68 * L) * (1.0 - 0.48 * ao);
    c += vec3(0.95, 0.75, 0.6) * blinn(s.n, s.v, 36.0) * isCap * 0.22;
  } else if (s.ss > 1.5) {
    // ss = 2: Jagged splintered dark-bark rotting deadwood stumps with mossy base!
    float barkStreaks = fbm2(vec2(vTone * 16.0, uVal * 5.0) + s.seed);
    vec3 darkBark = lin(vec3(0.16, 0.11, 0.07));
    vec3 splitWood = lin(vec3(0.36, 0.24, 0.14));
    vec3 mossCreep = mossLight * 0.55;
    vec3 col = mix(darkBark, splitWood, 0.35 + 0.65 * barkStreaks);
    // Green moss creeping up the lower third of the rotting stump!
    col = mix(col, mossCreep, (1.0 - smoothstep(0.08, 0.48, uVal)) * smoothstep(0.38, 0.72, n3) * 0.78);
    c = col * (0.32 + 0.72 * L) * (1.0 - 0.38 * ao);
  } else if (s.ss > 0.5) {
    // ss = 1: Lush 3D moss & fine grass blades (deep forest emerald roots -> sunlit chartreuse tips!)
    vec3 deepMoss = lin(vec3(0.11, 0.24, 0.06));
    vec3 sunlitTip = mix(mossLight * 1.25, lin(vec3(0.95, 0.96, 0.58)), 0.32 + 0.25 * vTone);
    vec3 col = mix(deepMoss, sunlitTip, pow(uVal, 0.75));
    // Translucent backlit sunlight filtering through fine grass tips!
    float trans = fres * (0.35 + 0.65 * uVal);
    c = col * (0.44 + 0.72 * L + 0.14 * sky);
    c = mix(c, sunlitTip * 1.15, trans * 0.52);
  } else {
    // ss = 0: Weathered brutalist concrete/stone architectural ruin slabs with damp mossy top patina!
    vec3 stoneLight = lin(vec3(0.62, 0.63, 0.54));
    vec3 stoneDark  = lin(vec3(0.30, 0.32, 0.27));
    vec3 col = mix(stoneDark, stoneLight, 0.35 + 0.65 * n3);
    // Damp olive-green moss staining across upward-facing ledges
    float upMask = smoothstep(-0.05, 0.65, s.phys.y);
    col = mix(col, mossLight * 0.48, upMask * smoothstep(0.28, 0.75, n3) * 0.65);
    c = col * (0.34 + 0.74 * L + 0.12 * sky) * (1.0 - 0.42 * ao);
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.12, 0.15, 0.09], color2: [0.16, 0.14, 0.10], width: 0.35, opacity: 0.12, softness: 1.0 },
};
