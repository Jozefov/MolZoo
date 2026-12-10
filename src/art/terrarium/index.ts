import { ArtStyle, baseInk } from '../types';

/**
 * Serene Kyoto Forest Moss Sanctuary ("Forest Moss" - Studio Ghibli / Zen Moss Garden).
 *
 * Smooth, calm, sculpted living botanical sanctuary with gentle real-time forest breeze:
 *   - `ss = 0`: Smooth warm water-worn river basalt deeply carpeted in velvety micro-bumped Kyoto moss
 *   - `ss = 6`: Plump sunken velvet pillow-moss hills (`phys.w < 0.5`) & lush overlapping curved ferns (`phys.w >= 0.5`)
 *   - `ss = 1`: Broad, smooth sculpted botanical leaf rosettes, silky curved hosta/ribbon leaves & trailing ivy vines
 *   - `ss = 2`: Smooth water-worn mossy bonsai root-arches (never jagged or pointy)
 *   - `ss = 3`: Dewy translucent coral-apricot woodland toadstools with curved cream stems
 *   - `ss = 4`: Sculpted plump 5-petal woodland blossoms with warm golden hearts gently nodding in breeze
 *   - `ss = 5`: Three graceful living butterflies gently breathing their iridescent wings
 */
export const terrariumStyle: ArtStyle = {
  id: 'terrarium',
  label: 'Forest Moss',
  category: 'sculptural',
  technique: 'Serene Kyoto forest moss sanctuary: smooth water-worn river stone carpeted in plush velvet pillow moss, sculpted broad woodland leaf rosettes, lush overlapping ferns, trailing ivy vines, dewy toadstools, soft 5-petal blossoms, and 3 breathing butterflies gently swaying in a calm breeze.',
  mesh: 'terrarium',
  terrarium: { grassCount: 3800, stumps: 1, mushrooms: 9, flowers: 20, butterfly: true },
  palette: {
    colors: [[0.34, 0.58, 0.22], [0.94, 0.74, 0.84]],
    presets: [
      ['Kyoto Zen Moss', '#579438', '#f0bdd6'],
      ['Pacific Mist', '#3d7d4b', '#f2cedf'],
      ['Golden Glade', '#7ea130', '#f5b884'],
      ['Autumn Lichen', '#9e7f38', '#db7252'],
      ['Highland Heather', '#467862', '#cbb8ed'],
    ],
  },
  art: {
    note: 'lush ancient Zen moss sanctuary: deeper velvet moss hills, fuller cascading fern & botanical leaf rosettes, trailing ivy vines, and blooming meadow glades.',
    terrarium: { grassCount: 4800, stumps: 1, mushrooms: 12, flowers: 26, butterfly: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 mossMid   = lin(uColA);
  vec3 flowerCol = lin(uColB);
  vec3 Ldir      = normalize(KEY);
  vec3 fillDir   = normalize(vec3(0.64, 0.42, 0.64));
  vec3 rimDir    = normalize(vec3(0.42, 0.58, -0.69));
  float ao       = clamp(s.phys.x, 0.0, 0.85);
  float upness   = clamp(s.phys.y, -1.0, 1.0);
  float uVal     = clamp(s.run.x, 0.0, 1.0);
  float vTone    = clamp(s.across, 0.0, 1.0);

  // Smooth multi-scale 3D triplanar natural moss velvet & water-worn stone fields
  vec3 wp = vObjPos * 1.85 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float fbm3   = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float fine3  = fbm2(wp.yz * 3.8 + 4.1) * tw.x + fbm2(wp.xz * 3.8 + 4.1) * tw.y + fbm2(wp.xy * 3.8 + 4.1) * tw.z;
  float velvet = vnoise2(wp.yz * 11.5) * tw.x + vnoise2(wp.xz * 11.5) * tw.y + vnoise2(wp.xy * 11.5) * tw.z;

  // Screen-space procedural surface micro-bump (adds plush Pixar/Blender velvet & organic relief without any jagged geometry!)
  vec3 Nbase = normalize(s.n);
  vec3 dpdx  = dFdx(vViewPos);
  vec3 dpdy  = dFdy(vViewPos);
  float bumpField = (s.ss < 0.5 || (s.ss > 5.5 && s.phys.w < 0.5))
    ? (fine3 * 0.62 + velvet * 0.38)
    : (s.ss > 0.5 && s.ss < 1.5)
      ? (abs(vTone - 0.5) * 0.5 + sin(uVal * 26.0) * 0.08)
      : (fine3 * 0.40);
  float bumpAmp = (s.ss > 5.5 && s.phys.w < 0.5) ? 0.24
                : (s.ss < 0.5) ? 0.18
                : (s.ss > 1.5 && s.ss < 2.5) ? 0.14
                : 0.06;
  vec3 r1 = cross(dpdy, Nbase);
  vec3 r2 = cross(Nbase, dpdx);
  float det = dot(dpdx, r1);
  vec3 surfGrad = abs(det) > 1e-6
    ? (sign(det) * (dFdx(bumpField) * r1 + dFdy(bumpField) * r2)) / max(abs(det), 1e-4)
    : vec3(0.0);
  vec3 N = normalize(Nbase - clamp(surfGrad, vec3(-1.8), vec3(1.8)) * bumpAmp);

  // Calm morning-mist Kyoto forest light rig (luminous wrap sun + misty sky + warm moss ground bounce)
  float ndl      = dot(N, Ldir);
  float sun      = clamp((ndl + 0.34) / 1.34, 0.0, 1.0);
  float wrapSun  = clamp((ndl + 0.62) / 1.62, 0.0, 1.0);
  float fill     = clamp((dot(N, fillDir) + 0.55) / 1.55, 0.0, 1.0);
  float rimL     = clamp((dot(N, rimDir) + 0.28) / 1.28, 0.0, 1.0);
  float sky      = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float ndv      = clamp(abs(dot(N, s.v)), 0.0, 1.0);
  float fres     = pow(1.0 - ndv, 2.2);
  // Charlie velvet fuzz sheen (bright soft moss rim at grazing angles!)
  float charlie  = pow(1.0 - ndv, 1.85) * (0.55 + 0.45 * wrapSun);
  vec3 sunTint   = vec3(1.05, 1.02, 0.93);
  vec3 skyTint   = vec3(0.86, 0.93, 0.96);
  vec3 mossBounce = mossMid * vec3(0.45, 0.55, 0.36) * (1.0 - sky) * 0.32;

  vec3 c;
  if (s.ss > 5.5) {
    if (s.phys.w < 0.5) {
      // ss = 6 (phys.w = 0): Plush Kyoto Leucobryum Velvet Pillow-Moss Hills
      vec3 deepEmerald = mossMid * vec3(0.22, 0.34, 0.24);
      vec3 richMoss    = mix(mossMid * 0.80, mossMid * 1.12, 0.32 + 0.68 * fbm3);
      vec3 sunlitCrown = mix(mossMid * 1.48, lin(vec3(0.76, 0.90, 0.38)), 0.40);
      float tuft = 0.52 * fine3 + 0.48 * velvet;
      vec3 col = mix(deepEmerald, richMoss, clamp(0.24 + 0.52 * wrapSun + 0.26 * tuft, 0.0, 1.0));
      col = mix(col, sunlitCrown, clamp(smoothstep(0.18, 0.88, sky) * 0.44 + tuft * 0.16, 0.0, 0.68));
      float shadow = 1.0 - 0.40 * ao;
      c = col * (0.28 * skyTint * sky + 0.86 * sunTint * wrapSun + 0.20 * fill + 0.14 * rimL + mossBounce) * shadow;
      // Soft velvety dew-lit moss halo
      c += sunlitCrown * charlie * (0.30 + 0.24 * velvet);
    } else {
      // ss = 6 (phys.w = 1): Lush Overlapping Translucent Woodland Fern Fronds
      vec3 fernShade = mossMid * vec3(0.26, 0.40, 0.24);
      vec3 fernMid   = mix(mossMid * 0.88, lin(vec3(0.32, 0.64, 0.26)), 0.35 + 0.28 * vTone);
      vec3 fernGlow  = mix(mossMid * 1.42, lin(vec3(0.74, 0.90, 0.38)), 0.42);
      // Soft botanical leaflet vein shading
      float vein = smoothstep(0.0, 0.18, abs(vTone - 0.5)) * 0.16;
      vec3 col = mix(fernShade, fernMid, smoothstep(0.0, 0.42, uVal));
      col = mix(col, fernGlow, smoothstep(0.42, 1.0, uVal)) * (0.94 + vein);
      float sss = pow(1.0 - ndv, 1.6) * (0.36 + 0.64 * uVal);
      c = col * (0.28 * skyTint * sky + 0.94 * sunTint * wrapSun + 0.22 * fill + mossBounce) * (1.0 - 0.30 * ao);
      c += fernGlow * sss * (0.32 + 0.34 * wrapSun);
      c += vec3(0.96, 1.0, 0.92) * blinn(N, s.v, 36.0) * 0.10;
    }
  } else if (s.ss > 4.5) {
    // ss = 5: Three Graceful Living Multi-Species Butterflies
    if (vTone < 0.02) {
      c = lin(vec3(0.08, 0.07, 0.07)) * (0.38 + 0.72 * sun);
    } else {
      float sp = mod(floor(s.run.y + 0.5), 3.0);
      float rad = uVal;
      float vein = abs(sin(vTone * 24.0 + rad * 3.6));
      float pearlDots = (1.0 - smoothstep(0.025, 0.055, length(vec2((rad - 0.91) * 1.4, fract(vTone * 9.0) - 0.5) * 0.35))) * step(0.84, rad);
      vec3 wingBlack = lin(vec3(0.06, 0.05, 0.06));
      vec3 wingPearl = lin(vec3(0.96, 0.95, 0.90));
      vec3 col;
      if (sp < 0.5) {
        vec3 deepIndigo = lin(vec3(0.10, 0.32, 0.72));
        vec3 morphoGlow = lin(vec3(0.30, 0.76, 0.96));
        col = mix(deepIndigo, morphoGlow, smoothstep(0.16, 0.74, rad) * (0.50 + 0.50 * fres));
      } else if (sp < 1.5) {
        vec3 innerMint  = lin(vec3(0.68, 0.86, 0.76));
        vec3 creamMid   = lin(vec3(0.97, 0.88, 0.75));
        vec3 coralTip   = lin(vec3(0.88, 0.35, 0.27));
        float tipMix = smoothstep(0.32, 0.78, rad * 0.65 + vTone * 0.45);
        col = mix(innerMint, creamMid, smoothstep(0.15, 0.55, rad));
        col = mix(col, coralTip, tipMix);
      } else {
        vec3 ochre  = lin(vec3(0.96, 0.68, 0.20));
        vec3 russet = lin(vec3(0.89, 0.38, 0.12));
        col = mix(ochre, russet, smoothstep(0.22, 0.82, rad * 0.5 + vTone * 0.5));
      }
      float border = smoothstep(0.78, 0.93, rad);
      float baseDark = 1.0 - smoothstep(0.06, 0.26, rad);
      float veinMask = (1.0 - smoothstep(0.0, 0.09, vein)) * 0.45 * (1.0 - border);
      col = mix(col, wingBlack, clamp(border + veinMask + baseDark * 0.58, 0.0, 0.92));
      col = mix(col, wingPearl, pearlDots * 0.90);
      c = col * (0.46 * skyTint + 0.92 * sunTint * wrapSun) + col * fres * 0.24;
    }
  } else if (s.ss > 3.5) {
    // ss = 4: Plump Sculpted 5-Petal Woodland Blossoms (rich sakura-blush & dewy ivory with warm golden heart!)
    vec3 goldenHeart = lin(vec3(0.98, 0.78, 0.22));
    vec3 petalBase   = vTone > 0.72
      ? mix(lin(vec3(0.95, 0.96, 0.90)), lin(vec3(0.99, 0.99, 0.96)), uVal)
      : mix(flowerCol * 0.76, mix(flowerCol * 1.04, lin(vec3(0.99, 0.90, 0.94)), 0.32), uVal);
    vec3 col = mix(goldenHeart, petalBase, smoothstep(0.14, 0.38, uVal));
    c = col * (0.44 * skyTint + 0.88 * sunTint * wrapSun + 0.18 * fill) * (1.0 - 0.18 * ao);
    c += petalBase * fres * 0.24;
  } else if (s.ss > 2.5) {
    // ss = 3: Smooth Dewy Woodland Toadstools (creamy ivory stalks + satin translucent coral-apricot caps)
    vec3 stalk   = lin(vec3(0.95, 0.90, 0.80));
    vec3 capDeep = lin(vec3(0.82, 0.30, 0.13));
    vec3 capRim  = lin(vec3(0.96, 0.58, 0.26));
    float isCap  = smoothstep(0.45, 0.56, uVal);
    float spots  = smoothstep(0.83, 0.93, vnoise2(vec2(vTone * 16.0 + s.seed, uVal * 15.0))) * isCap;
    vec3 cap = mix(capRim, capDeep, smoothstep(0.52, 0.92, uVal)) * (0.93 + 0.12 * fine3);
    cap = mix(cap, lin(vec3(0.98, 0.95, 0.88)), spots * 0.68);
    vec3 col = mix(stalk, cap, isCap);
    c = col * (0.32 * skyTint * sky + 1.00 * sunTint * wrapSun + 0.20 * fill + mossBounce) * (1.0 - 0.32 * ao);
    c += vec3(1.0, 0.95, 0.88) * blinn(N, s.v, 58.0) * isCap * 0.34;
    c += capRim * fres * isCap * 0.22;
  } else if (s.ss > 1.5) {
    // ss = 2: Smooth Water-Worn Silver-Oak Bonsai Arch with Seamless Moss Crawl
    float grain = fbm2(vec2(vTone * 11.0 + s.seed, uVal * 3.8));
    vec3 warmBark  = lin(vec3(0.32, 0.25, 0.18));
    vec3 honeyOak  = lin(vec3(0.56, 0.47, 0.36));
    vec3 silverDry = lin(vec3(0.74, 0.70, 0.62));
    vec3 col = mix(warmBark, honeyOak, 0.30 + 0.70 * grain);
    col = mix(col, silverDry, smoothstep(0.45, 0.95, upness * 0.5 + 0.5) * 0.42);
    float mossCrawl = smoothstep(0.05, 0.62, upness + (fbm3 - 0.42) * 0.45);
    col = mix(col, mossMid * 0.90, mossCrawl * 0.84);
    c = col * (0.30 * skyTint * sky + 0.96 * sunTint * wrapSun + 0.22 * fill + mossBounce) * (1.0 - 0.30 * ao);
  } else if (s.ss > 0.5) {
    // ss = 1: Smooth Sculpted Botanical Leaf Rosettes, Broad Silky Leaves & Trailing Ivy Heart-Leaves!
    vec3 leafBase   = mossMid * vec3(0.28, 0.46, 0.24);
    vec3 leafRich   = mix(mossMid * 0.94, lin(vec3(0.34, 0.68, 0.28)), 0.35 + 0.35 * vTone);
    vec3 leafSunlit = mix(mossMid * 1.48, lin(vec3(0.76, 0.92, 0.42)), 0.42);
    // Subtle luminous central midrib + delicate lateral veins
    float midrib = exp(-pow((vTone - 0.5) * 7.5, 2.0)) * (1.0 - 0.5 * uVal);
    vec3 col = mix(leafBase, leafRich, smoothstep(0.0, 0.46, uVal));
    col = mix(col, leafSunlit, smoothstep(0.44, 1.0, uVal));
    col = mix(col, leafSunlit * 1.15, midrib * 0.26);
    float sss = pow(1.0 - ndv, 1.65) * (0.32 + 0.68 * uVal);
    c = col * (0.30 * skyTint * sky + 0.94 * sunTint * wrapSun + 0.22 * fill + 0.16 * rimL + mossBounce) * (1.0 - 0.28 * ao);
    // Dewy satin leaf sheen + soft backlit translucency
    c += leafSunlit * sss * (0.30 + 0.36 * wrapSun);
    c += vec3(0.96, 1.0, 0.92) * blinn(N, s.v, 42.0) * 0.16;
  } else {
    // ss = 0: Warm Sculpted Water-Worn Kyoto River Basalt Deeply Carpeted in Plush Velvet Moss!
    vec3 deepRiver  = lin(vec3(0.28, 0.31, 0.29));
    vec3 warmBasalt = lin(vec3(0.52, 0.53, 0.48));
    vec3 paleLichen = lin(vec3(0.74, 0.78, 0.68));
    vec3 stone = mix(deepRiver, warmBasalt, 0.28 + 0.72 * fbm3) * (0.94 + 0.12 * fine3);
    stone = mix(stone, paleLichen, smoothstep(0.64, 0.86, fine3) * 0.28);

    // Lush, thick, velvety moss carpet draping generously over upper & side curves (zero plain grey PVC pipe look!)
    float mossMask = smoothstep(-0.34, 0.26, upness + (fbm3 - 0.42) * 0.52);
    vec3 mossDeep  = mossMid * vec3(0.28, 0.42, 0.24);
    vec3 mossLush  = mix(mossMid * 0.84, mossMid * 1.28, 0.30 + 0.45 * fine3 + 0.25 * velvet);
    vec3 mossCrown = mix(mossMid * 1.46, lin(vec3(0.74, 0.88, 0.36)), 0.36);
    vec3 mossCol   = mix(mossDeep, mossLush, clamp(0.25 + 0.55 * wrapSun + 0.25 * fine3, 0.0, 1.0));
    mossCol        = mix(mossCol, mossCrown, smoothstep(0.20, 0.85, sky) * 0.42);

    vec3 col = mix(stone, mossCol, mossMask * 0.96);
    float shadow = 1.0 - 0.38 * ao;
    c = col * (0.30 * skyTint * sky + 0.94 * sunTint * wrapSun + 0.22 * fill + 0.16 * rimL + mossBounce) * shadow;
    // Plush Charlie velvet halo on the mossy upper carpet + wet satin sheen on exposed river stone below
    c += mossCrown * charlie * mossMask * (0.28 + 0.22 * velvet);
    c += vec3(0.90, 0.94, 0.90) * blinn(N, s.v, 28.0) * (1.0 - mossMask) * 0.14;
  }
  return c;
}`,
  ink: { ...baseInk, width: 0, opacity: 0 },
};
