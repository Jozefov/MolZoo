import { ArtStyle, baseInk } from '../types';

/**
 * Photorealistic Forest Moss & Driftwood Ruin — Cinema4D / Octane botanical diorama:
 * Crisp weathered architectural concrete girders & fractured dark-slate shards blanketed in
 * dense volumetric chartreuse/emerald velvet moss shoots, woodland fern sprays, 26,000+
 * hair-thin sunlit sedge filaments & hanging roots, lightning-split mossy oak deadwood snags,
 * burnt-sienna woodland toadstools, lilac-pink heather racemes, tiny white woodland stars,
 * and 3 photorealistic multi-species butterflies.
 */
export const terrariumStyle: ArtStyle = {
  id: 'terrarium',
  label: 'Forest Moss',
  category: 'sculptural',
  technique: 'Photorealistic floating botanical ruin: weathered concrete & dark slate blanketed in dense volumetric velvet moss, fern sprays, 26,000+ hair-thin sunlit sedge filaments, lightning-split mossy oak deadwood, woodland toadstools, lilac heather and 3 multi-species butterflies.',
  mesh: 'terrarium',
  terrarium: { grassCount: 26000, stumps: 3, mushrooms: 11, flowers: 34, butterfly: true },
  palette: {
    colors: [[0.52, 0.72, 0.16], [0.92, 0.70, 0.84]],
    presets: [
      ['Pacific Northwest', '#85b829', '#ebb3d6'],
      ['Autumn Lichen', '#b88a32', '#d65f3e'],
      ['Emerald Fern', '#308a4c', '#ebbdd0'],
      ['Misty Highland', '#5b8a70', '#bfaee8'],
      ['Golden Meadow', '#a6b834', '#f29b72'],
    ],
  },
  art: {
    note: 'wild ancient forest ruin: ultra-dense velvety moss & fern cascades, towering lightning-split deadwood and lush heather blooms.',
    terrarium: { grassCount: 28000, stumps: 4, mushrooms: 14, flowers: 40, butterfly: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 mossMid   = lin(uColA);
  vec3 flowerCol = lin(uColB);
  vec3 Ldir      = normalize(KEY);
  vec3 rimDir    = normalize(vec3(0.58, 0.48, -0.66));
  float ao       = clamp(s.phys.x, 0.0, 1.0);
  float uVal     = clamp(s.run.x, 0.0, 1.0);
  float vTone    = clamp(s.across, 0.0, 1.0);

  // Smooth multi-scale 3D triplanar natural concrete pitting, lichen, moss & wood grain
  vec3 wp = vObjPos * 3.4 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float fbm3  = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float fine3 = vnoise2(wp.yz * 4.5) * tw.x + vnoise2(wp.xz * 4.5) * tw.y + vnoise2(wp.xy * 4.5) * tw.z;

  // Clean non-aliased screen-space bump perturbation for stone & fissured oak bark relief
  vec3 N = s.n;
  if (s.ss < 0.5 || s.ss > 6.5 || (s.ss > 1.5 && s.ss < 2.5)) {
    float hBump = (s.ss > 1.5 && s.ss < 2.5)
      ? fbm2(vec2(vTone * 22.0, uVal * 4.5) + s.seed)
      : fbm3 * 0.70 + fine3 * 0.30;
    vec3 dPdx = dFdx(vObjPos);
    vec3 dPdy = dFdy(vObjPos);
    float dHdx = dFdx(hBump);
    float dHdy = dFdy(hBump);
    vec3 r1 = cross(dPdy, N);
    vec3 r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      float bStrength = (s.ss > 1.5 && s.ss < 2.5) ? 0.24 : 0.12;
      vec3 surfGrad = sign(det) * (dHdx * r1 + dHdy * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(surfGrad * bStrength, vec3(-0.35), vec3(0.35)));
    }
  }

  // Natural Octane daylight: crisp warm sun + soft sky fill + deep forest shadow undersides
  float ndl     = dot(N, Ldir);
  float sun     = clamp((ndl + 0.24) / 1.24, 0.0, 1.0);
  float wrapSun = clamp((ndl + 0.52) / 1.52, 0.0, 1.0);
  float rimL    = clamp((dot(N, rimDir) + 0.20) / 1.20, 0.0, 1.0);
  float sky     = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres    = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.3);
  vec3 sunTint  = vec3(1.06, 1.03, 0.94);
  vec3 skyTint  = vec3(0.84, 0.90, 0.96);

  vec3 c;
  if (s.ss > 6.5) {
    // ss = 7: Crisp fractured dark charcoal-slate rock shards wedged into moss pockets
    vec3 deepSlate  = lin(vec3(0.14, 0.15, 0.14));
    vec3 lightSlate = lin(vec3(0.42, 0.44, 0.40));
    vec3 edgeChip   = lin(vec3(0.62, 0.64, 0.58));
    vec3 col = mix(deepSlate, lightSlate, 0.26 + 0.74 * fbm3) * (0.88 + 0.24 * fine3);
    col = mix(col, edgeChip, smoothstep(0.64, 0.88, fine3) * 0.34);
    c = col * (0.20 * skyTint * sky + 1.18 * sunTint * sun + 0.18 * rimL) * (1.0 - 0.62 * ao);
    c += vec3(0.88, 0.90, 0.84) * blinn(N, s.v, 28.0) * 0.12;
  } else if (s.ss > 5.5) {
    // ss = 6: Dense velvety chartreuse/emerald moss shoots & woodland fern sprays!
    vec3 deepForest  = lin(vec3(0.05, 0.13, 0.02));
    vec3 lushEmerald = mix(mossMid * 0.88, lin(vec3(0.32, 0.62, 0.08)), 0.35 + 0.45 * vTone);
    vec3 sunlitLime  = mix(mossMid * 1.48, lin(vec3(0.80, 0.96, 0.26)), 0.48 + 0.35 * vTone);
    vec3 col = mix(deepForest, lushEmerald, smoothstep(0.0, 0.46, uVal));
    col = mix(col, sunlitLime, smoothstep(0.40, 1.0, uVal));
    float sss = pow(clamp(1.0 - abs(dot(N, s.v)), 0.0, 1.0), 1.8) * (0.35 + 0.65 * uVal);
    float shadow = 1.0 - 0.62 * ao;
    c = col * (0.24 * skyTint * sky + 1.18 * sunTint * wrapSun + 0.24 * rimL) * shadow;
    c += sunlitLime * sss * (0.32 + 0.42 * wrapSun);
  } else if (s.ss > 4.5) {
    // ss = 5: Three photorealistic multi-species butterflies!
    if (vTone < 0.02) {
      c = lin(vec3(0.06, 0.05, 0.05)) * (0.30 + 0.80 * sun);
    } else {
      float sp = mod(floor(s.run.y + 0.5), 3.0);
      float rad = uVal;
      float vein = abs(sin(vTone * 24.0 + rad * 3.6));
      float pearlDots = (1.0 - smoothstep(0.025, 0.055, length(vec2((rad - 0.91) * 1.4, fract(vTone * 9.0) - 0.5) * 0.35))) * step(0.84, rad);
      vec3 wingBlack = lin(vec3(0.05, 0.04, 0.05));
      vec3 wingPearl = lin(vec3(0.96, 0.95, 0.90));
      vec3 col;
      if (sp < 0.5) {
        // Velvet Blue Morpho
        vec3 deepIndigo = lin(vec3(0.08, 0.28, 0.68));
        vec3 morphoGlow = lin(vec3(0.24, 0.70, 0.94));
        col = mix(deepIndigo, morphoGlow, smoothstep(0.18, 0.76, rad) * (0.45 + 0.55 * fres));
      } else if (sp < 1.5) {
        // Natural Woodland Peach-Crimson-Mint Swallowtail (radial cream/mint inner -> rosy coral outer tips!)
        vec3 innerMint  = lin(vec3(0.68, 0.84, 0.74));
        vec3 creamMid   = lin(vec3(0.96, 0.86, 0.72));
        vec3 coralTip   = lin(vec3(0.86, 0.30, 0.22));
        float tipMix = smoothstep(0.32, 0.78, rad * 0.65 + vTone * 0.45);
        col = mix(innerMint, creamMid, smoothstep(0.15, 0.55, rad));
        col = mix(col, coralTip, tipMix);
      } else {
        // Warm Golden Autumn Monarch
        vec3 ochre  = lin(vec3(0.94, 0.64, 0.16));
        vec3 russet = lin(vec3(0.88, 0.34, 0.09));
        col = mix(ochre, russet, smoothstep(0.22, 0.82, rad * 0.5 + vTone * 0.5));
      }
      float border = smoothstep(0.78, 0.93, rad);
      float baseDark = 1.0 - smoothstep(0.06, 0.26, rad);
      float veinMask = (1.0 - smoothstep(0.0, 0.09, vein)) * 0.50 * (1.0 - border);
      col = mix(col, wingBlack, clamp(border + veinMask + baseDark * 0.65, 0.0, 0.95));
      col = mix(col, wingPearl, pearlDots * 0.90);
      c = col * (0.40 * skyTint + 0.95 * sunTint * wrapSun) + col * fres * 0.22;
    }
  } else if (s.ss > 3.5) {
    // ss = 4: Luminous pastel lilac-pink heather racemes & sparkling bright-white woodland stars!
    vec3 petal = vTone > 0.85
      ? lin(vec3(0.99, 0.99, 0.96))
      : mix(flowerCol * 0.86, mix(flowerCol, lin(vec3(0.99, 0.93, 0.97)), 0.55), uVal);
    float shadow = 1.0 - 0.28 * ao;
    c = petal * (0.46 * skyTint + 0.92 * sunTint * wrapSun + 0.16 * rimL) * shadow;
    c += petal * fres * 0.28;
  } else if (s.ss > 2.5) {
    // ss = 3: Glossy burnt-sienna woodland toadstools — curved ivory stalks + dewy russet caps!
    vec3 stalk   = lin(vec3(0.90, 0.84, 0.70));
    vec3 capDeep = lin(vec3(0.78, 0.20, 0.05));
    vec3 capRim  = lin(vec3(0.96, 0.46, 0.14));
    float isCap  = smoothstep(0.48, 0.58, uVal);
    vec3 cap = mix(capRim, capDeep, smoothstep(0.55, 0.90, uVal)) * (0.88 + 0.22 * fine3);
    vec3 col = mix(stalk, cap, isCap);
    c = col * (0.24 * skyTint * sky + 1.18 * sunTint * wrapSun) * (1.0 - 0.58 * ao);
    c += vec3(0.98, 0.88, 0.76) * blinn(N, s.v, 52.0) * isCap * 0.34;
  } else if (s.ss > 1.5) {
    // ss = 2: Deeply fissured lightning-split oak deadwood with fibrous weathered grain & mossy base!
    float barkStreaks = fbm2(vec2(vTone * 26.0, uVal * 5.5) + s.seed);
    vec3 charredGroove = lin(vec3(0.08, 0.05, 0.03));
    vec3 weatheredOak  = lin(vec3(0.32, 0.22, 0.13));
    vec3 silverSplint  = lin(vec3(0.64, 0.52, 0.38));
    vec3 col = mix(charredGroove, weatheredOak, (0.26 + 0.74 * barkStreaks) * (1.0 - 0.62 * ao));
    col = mix(col, silverSplint, smoothstep(0.54, 0.95, uVal) * smoothstep(0.36, 0.76, barkStreaks) * 0.78);
    float mossCrawl = (1.0 - smoothstep(0.06, 0.58, uVal)) * smoothstep(0.18, 0.66, fbm3);
    col = mix(col, mossMid * 0.82, mossCrawl * 0.92);
    c = col * (0.18 * skyTint * sky + 1.24 * sunTint * sun + 0.22 * rimL) * (1.0 - 0.46 * ao);
  } else if (s.ss > 0.5) {
    // ss = 1: Hair-thin silky sedge grass clouds (deep damp olive roots -> glowing sunlit pale-straw tips!)
    vec3 deepRoot    = lin(vec3(0.07, 0.16, 0.03));
    vec3 midOlive    = mix(mossMid * 0.92, lin(vec3(0.52, 0.68, 0.18)), vTone);
    vec3 sunlitStraw = mix(mossMid * 1.42, lin(vec3(0.94, 0.96, 0.62)), 0.48 + 0.34 * vTone);
    vec3 col = mix(deepRoot, midOlive, smoothstep(0.0, 0.42, uVal));
    col = mix(col, sunlitStraw, smoothstep(0.36, 1.0, uVal));
    float sss = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 1.9) * (0.30 + 0.70 * uVal);
    float shadow = 1.0 - 0.54 * ao;
    c = col * (0.24 * skyTint * sky + 1.18 * sunTint * wrapSun + 0.24 * rimL) * shadow;
    c += sunlitStraw * sss * (0.36 + 0.44 * wrapSun);
  } else {
    // ss = 0: Crisp weathered architectural limestone-concrete ruin girders (bright sunlit planes vs dark overhangs!)
    vec3 paleConcrete = lin(vec3(0.68, 0.69, 0.58));
    vec3 dampConcrete = lin(vec3(0.28, 0.30, 0.24));
    vec3 dryLichen    = lin(vec3(0.80, 0.82, 0.72));
    vec3 col = mix(dampConcrete, paleConcrete, 0.32 + 0.68 * fbm3);
    col *= 0.88 + 0.24 * fine3;
    col = mix(col, dryLichen, smoothstep(0.66, 0.88, fine3) * 0.34);
    float upMask = smoothstep(-0.06, 0.50, s.phys.y);
    col = mix(col, mossMid * 0.60, upMask * smoothstep(0.20, 0.70, fbm3) * 0.82);
    // Clean sunlit front & top stone faces, dramatic near-black underside overhangs!
    float shadow = 1.0 - 0.72 * ao;
    c = col * (0.20 * skyTint * sky + 1.20 * sunTint * sun + 0.16 * rimL) * shadow;
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.06, 0.08, 0.04], color2: [0.10, 0.09, 0.06], width: 0.15, opacity: 0.0, softness: 1.0 },
};
