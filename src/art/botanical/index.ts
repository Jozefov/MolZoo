import { ArtStyle, baseInk } from '../types';

/**
 * Photorealistic Floral Vine & Garden Roses — Cinema4D / Octane botanical macro sculpture:
 * Thorny woody-green rose canes & curling tendrils wrapped in bump-mapped veined compound
 * rose leaves, lush 5-whorl cupped garden roses with velvety crimson hearts, golden stamen
 * crowns, furled rosebuds, and airy sprigs of ivory-white baby's-breath (Gypsophila).
 */
export const botanicalStyle: ArtStyle = {
  id: 'botanical',
  label: 'Floral Vine',
  category: 'sculptural',
  technique: 'Photorealistic living floral vine sculpture: thorny rose canes, curling tendrils, veined waxy compound rose leaves, 5-whorl cupped garden roses with velvety hearts & translucent petals, golden stamens and baby-breath sprigs.',
  mesh: 'botanical',
  botanical: { stemRadius: 0.13, leafDensity: 1.15, bloomScale: 1.05 },
  palette: {
    colors: [[0.96, 0.56, 0.68], [0.16, 0.46, 0.16]],
    presets: [
      ['Blush Rose & Ivy', '#f58fad', '#297529'],
      ['Peony Coral & Sage', '#f26b63', '#3b7849'],
      ['White Camellia', '#faf0e6', '#225e29'],
      ['Lavender Peony', '#c28ced', '#2e6e3e'],
      ['Sunlit Apricot', '#f79c59', '#397322'],
      ['Crimson Velvet', '#c91a3c', '#1e4d21'],
    ],
  },
  art: {
    note: 'full botanical garden bloom: oversized lush 5-whorl garden roses, dense veined foliage and baby-breath sprays.',
    botanical: { stemRadius: 0.14, leafDensity: 1.42, bloomScale: 1.28 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 petalMain = lin(uColA);
  vec3 leafBase  = lin(uColB);
  vec3 Ldir      = normalize(KEY);
  vec3 rimDir    = normalize(vec3(0.56, 0.50, -0.66));
  float ao       = clamp(s.phys.x, 0.0, 1.0);
  float aux      = clamp(s.phys.y, 0.0, 1.0);
  float uVal     = clamp(s.run.x, 0.0, 1.0);
  float vVal     = clamp(s.across, 0.0, 1.0);

  // Procedural botanical micro-relief (feathered leaf veins & silky radial rose-petal striation)
  vec3 N = s.n;
  float leafVeinMask = 0.0;
  float petalSilk = 0.0;

  if (s.ss > 0.5 && s.ss < 1.5) {
    // ss = 1: Crisp central midrib + feathered lateral chevron veins on glossy compound rose leaves!
    float dx = abs(vVal - 0.5) * 2.0; // 0 = central midrib, 1 = leaf edge
    float midrib = 1.0 - smoothstep(0.0, 0.09, dx);
    float latPhase = (uVal * 7.5 - dx * 2.4);
    float latVein = pow(0.5 + 0.5 * cos(latPhase * 6.28318), 6.0) * smoothstep(0.05, 0.25, dx) * (1.0 - smoothstep(0.75, 0.98, dx));
    leafVeinMask = clamp(midrib * 0.85 + latVein * 0.55, 0.0, 1.0);

    float hBump = leafVeinMask * 0.65 + vnoise2(vec2(uVal * 16.0, vVal * 16.0) + s.seed) * 0.18;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * 0.16, vec3(-0.35), vec3(0.35)));
    }
  } else if (s.ss > 1.5 && s.ss < 2.5) {
    // ss = 2: Silky delicate radial rose-petal striation & soft velvet micro-sheen!
    petalSilk = fbm2(vec2(vVal * 22.0 + s.seed, uVal * 5.0));
    float hBump = petalSilk * 0.45;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * 0.08, vec3(-0.22), vec3(0.22)));
    }
  }

  float ndl     = dot(N, Ldir);
  float sun     = clamp((ndl + 0.28) / 1.28, 0.0, 1.0);
  float wrapSun = clamp((ndl + 0.54) / 1.54, 0.0, 1.0);
  float rimL    = clamp((dot(N, rimDir) + 0.24) / 1.24, 0.0, 1.0);
  float sky     = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres    = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.2);
  vec3 sunTint  = vec3(1.06, 1.02, 0.96);
  vec3 skyTint  = vec3(0.86, 0.91, 0.98);

  vec3 c;
  if (s.ss > 3.5) {
    // ss = 4: Airy ivory-white Baby's-Breath (Gypsophila) micro-blossoms!
    vec3 creamBase = lin(vec3(0.92, 0.90, 0.78));
    vec3 snowPetal = lin(vec3(0.99, 0.98, 0.95));
    vec3 col = mix(creamBase, snowPetal, smoothstep(0.15, 0.85, uVal));
    c = col * (0.42 * skyTint + 0.86 * sunTint * wrapSun) * (1.0 - 0.35 * ao);
    c += snowPetal * fres * 0.22;
  } else if (s.ss > 2.5) {
    // ss = 3: Warm golden pollen stamen crown deep inside open garden roses!
    vec3 goldPollen = lin(vec3(0.98, 0.76, 0.14));
    vec3 amberBase  = lin(vec3(0.76, 0.42, 0.06));
    vec3 col = mix(amberBase, goldPollen, 0.4 + 0.6 * wrapSun);
    c = col * (0.34 + 0.96 * sunTint * wrapSun);
  } else if (s.ss > 1.5) {
    // ss = 2: Photorealistic velvety 5-whorl cupped English Garden Rose petals!
    // Rich velvety berry-crimson heart -> luminous blush-rose body -> soft pearl-pink rolled rim!
    vec3 deepVelvet = petalMain * petalMain * vec3(0.82, 0.10, 0.22) + vec3(0.10, 0.004, 0.014);
    vec3 midRose    = mix(deepVelvet, petalMain * 1.18, smoothstep(0.12, 0.72, uVal));
    vec3 pearlRim   = mix(petalMain * 1.24, lin(vec3(1.0, 0.94, 0.96)), 0.42);
    vec3 petal      = mix(midRose, pearlRim, smoothstep(0.66, 1.0, uVal)) * (0.94 + 0.12 * petalSilk);

    // Dramatic velvety crimson shadows inside overlapping rose cups + glowing backlit translucency!
    float sss = pow(clamp(1.0 - abs(dot(N, s.v)), 0.0, 1.0), 1.9) * (0.30 + 0.70 * uVal)
              + pow(clamp(-ndl, 0.0, 1.0), 1.6) * 0.34;
    float shadow = 1.0 - 0.76 * ao;
    c = petal * (0.20 * skyTint * sky + 1.16 * sunTint * wrapSun + 0.20 * rimL) * shadow;
    c += mix(petalMain, vec3(1.0, 0.90, 0.93), 0.30) * sss * (0.34 + 0.32 * wrapSun) * (1.0 - 0.58 * ao);
    c += pearlRim * blinn(N, s.v, 24.0) * 0.12 * (1.0 - 0.6 * ao);
  } else if (s.ss > 0.5) {
    // ss = 1: Glossy waxy veined compound Rose Leaves (deep forest underside -> bright emerald veins -> warm young-shoot margin!)
    vec3 deepLeaf   = leafBase * vec3(0.28, 0.42, 0.26);
    vec3 lushLeaf   = mix(leafBase * 1.08, lin(vec3(0.32, 0.62, 0.16)), 0.30 + 0.35 * aux);
    vec3 veinLime   = mix(leafBase * 1.65, lin(vec3(0.76, 0.92, 0.32)), 0.52);
    vec3 edgeBlush  = lin(vec3(0.54, 0.20, 0.18)); // subtle natural rose-leaf bronze-crimson serrated margin!
    float edgeMask  = smoothstep(0.84, 0.98, abs(vVal - 0.5) * 2.0) * step(0.45, aux);
    vec3 col = mix(deepLeaf, lushLeaf, smoothstep(0.0, 0.72, uVal));
    col = mix(col, veinLime, leafVeinMask * 0.42);
    col = mix(col, edgeBlush, edgeMask * 0.45);
    float sss = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.1) * (0.25 + 0.75 * uVal);
    float shadow = 1.0 - 0.52 * ao;
    c = col * (0.20 * skyTint * sky + 1.18 * sunTint * sun + 0.20 * rimL) * shadow;
    // Dewy glossy waxy rose-leaf cuticle reflection!
    c += vec3(0.94, 0.98, 0.88) * blinn(N, s.v, 58.0) * 0.28 * (1.0 - 0.5 * ao);
    c += veinLime * sss * 0.34;
  } else {
    // ss = 0: Woody thorny green rose canes & curved crimson-brown thorns (aux > 0.5)
    float bark = fbm2(vec2(uVal * 14.0, vVal * 8.0) + s.seed);
    vec3 caneDark  = leafBase * vec3(0.22, 0.32, 0.18);
    vec3 caneLight = leafBase * vec3(0.58, 0.76, 0.36);
    vec3 thornCol  = lin(vec3(0.44, 0.18, 0.14));
    vec3 col = mix(mix(caneDark, caneLight, 0.28 + 0.62 * bark), thornCol, smoothstep(0.3, 0.7, aux));
    c = col * (0.22 * skyTint * sky + 1.12 * sunTint * sun + 0.16 * rimL) * (1.0 - 0.42 * ao);
    c += vec3(0.90, 0.94, 0.84) * blinn(N, s.v, 36.0) * 0.14;
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.10, 0.18, 0.08], color2: [0.38, 0.12, 0.18], width: 0.15, opacity: 0.0, softness: 1.0 },
};
