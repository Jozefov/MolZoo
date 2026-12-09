import { ArtStyle, baseInk } from '../types';

/**
 * Borneo Burn — Conservation Art Statement (Malaysian / Bornean Rainforest Burn).
 *
 * The molecule stands as the last scorched rainforest tree in the haze: pale ash-grey
 * dead canopy twigs, blackened charred lower trunks with subtle smoldering ember cracks,
 * an abandoned woven twig nest, shrivelled dead leaves, drifting ash & embers, and a
 * solitary sad Bornean orangutan with 3,400+ shaggy rust-copper fur strands clinging to
 * the burned molecular branches.
 */
export const borneoStyle: ArtStyle = {
  id: 'borneo',
  label: 'Borneo Burn',
  category: 'sculptural',
  technique: 'Conservation statement sculpture: the molecule as a scorched Malaysian rainforest tree with lacy ash-grey dead twigs, smoldering charred lower bark, an abandoned stick nest, drifting embers, and a solitary sad Bornean orangutan with 3,400+ shaggy copper fur strands clinging to the branches.',
  mesh: 'borneo',
  borneo: { canopyDensity: 1.0, furStrands: 7200 },
  palette: {
    colors: [[0.38, 0.34, 0.30], [0.46, 0.19, 0.08]],
    presets: [
      ['Borneo Haze', '#61574d', '#753014'],
      ['Peat Fire Night', '#1f1a17', '#8c3512'],
      ['Ashen Mist', '#7a736a', '#632912'],
      ['After the Fire', '#2e2723', '#853d18'],
    ],
  },
  art: {
    note: 'dense scorched rainforest canopy with extra filigree deadwood and fuller shaggy orangutan coat.',
    borneo: { canopyDensity: 1.30, furStrands: 6600 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 ashWood  = lin(uColA); // Weathered pale ash-grey / scorched rainforest deadwood
  vec3 furCol   = lin(uColB); // Rich Bornean rust-copper / burnt-auburn orangutan fur
  vec3 emberCol = lin(vec3(1.0, 0.34, 0.04));

  vec3 Ldir   = normalize(KEY);
  vec3 rimDir = normalize(vec3(0.58, 0.45, -0.66));
  float ao    = clamp(s.phys.x, 0.0, 1.0);
  float aux   = clamp(s.phys.y, 0.0, 1.0);
  float uVal  = clamp(s.run.x, 0.0, 1.0);
  float vVal  = clamp(s.across, 0.0, 1.0);

  vec3 wp = vObjPos * 4.5 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float fbm3  = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float fiber = fbm2(vec2(vVal * 28.0 + s.seed, uVal * 5.0));

  vec3 N = s.n;
  if (s.ss < 0.5) {
    // Crisp screen-space bump relief on scorched cracked rainforest bark
    float hBump = fiber * 0.65 + fbm3 * 0.35;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * 0.24, vec3(-0.36), vec3(0.36)));
    }
  }

  float ndl     = dot(N, Ldir);
  float sun     = clamp((ndl + 0.26) / 1.26, 0.0, 1.0);
  float wrapSun = clamp((ndl + 0.48) / 1.48, 0.0, 1.0);
  float rimL    = clamp((dot(N, rimDir) + 0.24) / 1.24, 0.0, 1.0);
  float sky     = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres    = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.3);
  // Somber hazy overcast smoke-filtered daylight (matching the Malaysian burn photo!)
  vec3 hazeSun  = vec3(1.04, 0.96, 0.86);
  vec3 hazeSky  = vec3(0.84, 0.82, 0.78);

  if (s.ss > 4.5) {
    // ss = 5: Floating glowing orange peat-fire embers (aux > 0.5) & drifting ash flakes (aux <= 0.5)
    if (aux > 0.5) {
      return mix(emberCol * 1.4, vec3(1.0, 0.82, 0.28), 0.45 + 0.45 * fres);
    }
    vec3 ashFlake = lin(vec3(0.56, 0.54, 0.51));
    return ashFlake * (0.35 + 0.75 * wrapSun);
  } else if (s.ss > 3.5) {
    // ss = 4: 3,400+ Long shaggy rust-copper Bornean orangutan fur strands!
    // Deep espresso-mahogany inner roots -> rich burnt rust-auburn body -> sunlit wispy copper tips!
    vec3 deepRoot  = furCol * vec3(0.24, 0.16, 0.12);
    vec3 midRust   = mix(furCol * 0.85, furCol * 1.25, vVal);
    vec3 copperTip = mix(furCol * 1.45, lin(vec3(0.84, 0.46, 0.20)), 0.42 + 0.25 * vVal);
    vec3 col = mix(deepRoot, midRust, smoothstep(0.0, 0.50, uVal));
    col = mix(col, copperTip, smoothstep(0.46, 1.0, uVal));
    // Soft backlit hair-strand translucency catching the hazy sky light!
    float hairSSS = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 1.9) * (0.28 + 0.72 * uVal);
    float shadow = 1.0 - 0.65 * ao;
    vec3 c = col * (0.22 * hazeSky * sky + 1.12 * hazeSun * wrapSun + 0.22 * rimL) * shadow;
    c += copperTip * hairSSS * 0.42;
    c += vec3(0.92, 0.70, 0.48) * blinn(N, s.v, 28.0) * 0.12 * uVal;
    return c;
  } else if (s.ss > 2.5) {
    // ss = 3: Bornean Orangutan Body, Hands & Expressive Soulful Downcast Face!
    if (s.phys.y > 1.5) {
      // Bare weathered Bornean orangutan face with realistic skin wrinkles & deeply sad soulful gaze!
      float lx = s.elem.x;
      float ly = s.elem.y;
      float wrinkle = fbm2(vec2(lx * 14.0, ly * 22.0) + s.seed);
      vec3 darkSkin = lin(vec3(0.14, 0.10, 0.08));
      vec3 warmSkin = lin(vec3(0.32, 0.22, 0.16));
      vec3 skin = mix(darkSkin, warmSkin, (0.35 + 0.45 * wrinkle) * smoothstep(-0.55, 0.25, ly));
      // Soft feathered edge blending face skin organically into the surrounding dark auburn fur!
      float faceEdge = smoothstep(0.46, 0.64, length(vec2(lx * 0.95, (ly + 0.04) * 0.85)));
      skin = mix(skin, furCol * 0.38, faceEdge * 0.85);

      // Heavy sorrowful eye sockets & quiet dark glossy eyes (realistic size, subtle natural moist glint!)
      float dEye = length(vec2((abs(lx) - 0.23) * 1.25, (ly - 0.06) * 1.50));
      float socket = 1.0 - smoothstep(0.08, 0.20, dEye);
      float iris = 1.0 - smoothstep(0.055, 0.082, dEye);
      float glint = 1.0 - smoothstep(0.010, 0.022, length(vec2(abs(lx) - 0.215, ly - 0.080)));
      // Sorrowful upturned inner brow crease
      float browCrease = (1.0 - smoothstep(0.0, 0.035, abs(ly - (0.21 - 0.18 * abs(lx))))) * (1.0 - smoothstep(0.15, 0.48, abs(lx)));

      // Broad ape nostrils & somber downcast mouth
      float nostril = 1.0 - smoothstep(0.022, 0.048, length(vec2((abs(lx) - 0.082) * 1.4, (ly + 0.15) * 1.8)));
      float mouthY = -0.34 - 0.22 * lx * lx;
      float mouth = (1.0 - smoothstep(0.012, 0.032, abs(ly - mouthY))) * (1.0 - smoothstep(0.16, 0.28, abs(lx)));

      skin = mix(skin, darkSkin * 0.55, clamp(socket * 0.65 + browCrease * 0.72, 0.0, 0.85));
      skin = mix(skin, vec3(0.012, 0.010, 0.008), clamp(iris + nostril * 0.85 + mouth * 0.85, 0.0, 0.96));

      vec3 c = skin * (0.26 * hazeSky + 1.10 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
      c += vec3(0.85, 0.82, 0.78) * glint * iris * 0.62;
      c += vec3(0.70, 0.60, 0.52) * blinn(N, s.v, 18.0) * 0.07;
      return c;
    } else if (s.phys.y > 0.5) {
      // Bare weathered dark charcoal-brown gripping ape hands & feet
      vec3 handSkin = lin(vec3(0.15, 0.11, 0.09)) * (0.85 + 0.30 * fbm3);
      return handSkin * (0.24 * hazeSky + 1.04 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
    } else {
      // Deep auburn-mahogany base coat beneath the shaggy fur strands
      vec3 underCoat = furCol * vec3(0.32, 0.22, 0.16) * (0.82 + 0.36 * fiber);
      return underCoat * (0.20 * hazeSky + 0.95 * hazeSun * wrapSun) * (1.0 - 0.52 * ao);
    }
  } else if (s.ss > 1.5) {
    // ss = 2: Shrivelled curled burnt-brown dead rainforest leaves clinging to bare twigs
    vec3 burntLeaf = mix(lin(vec3(0.24, 0.14, 0.07)), lin(vec3(0.42, 0.26, 0.13)), uVal * 0.7 + 0.3 * fbm3);
    return burntLeaf * (0.24 * hazeSky + 1.08 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
  } else {
    // ss = 0: Scorched Malaysian rainforest deadwood!
    // Pale bleached ash-grey upper dead twigs -> blackened charcoal lower trunks with subtle glowing smoldering ember fissures!
    vec3 paleAsh   = mix(ashWood * 1.15, lin(vec3(0.66, 0.62, 0.56)), 0.42);
    vec3 charred   = lin(vec3(0.055, 0.048, 0.044));
    float charMask = clamp(aux * (0.62 + 0.55 * fbm3), 0.0, 0.95);
    vec3 col = mix(paleAsh, charred, charMask) * (0.80 + 0.36 * fiber);
    // Deep darkened bark crevices
    col = mix(col, charred * 0.5, smoothstep(0.35, 0.85, ao) * 0.78);

    vec3 c = col * (0.22 * hazeSky * sky + 1.16 * hazeSun * sun + 0.16 * rimL) * (1.0 - 0.55 * ao);

    // Subtle, haunting smoldering orange-crimson peat-fire embers glowing inside the deepest lower charred bark fissures!
    float emberCrack = smoothstep(0.58, 0.92, aux) * smoothstep(0.56, 0.84, ao) * smoothstep(0.46, 0.76, fbm3);
    c += emberCol * emberCrack * 1.85;
    c = mix(c, paleAsh * 1.05, fres * 0.14 * (1.0 - charMask));
    return c;
  }
}`,
  ink: { ...baseInk, color: [0.09, 0.08, 0.07], color2: [0.18, 0.14, 0.10], width: 0.15, opacity: 0.0, softness: 1.0 },
};
