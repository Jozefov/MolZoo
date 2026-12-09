import { ArtStyle, baseInk } from '../types';

/**
 * Photorealistic Gnarled Driftwood & Carved Timber — Cinema4D / Megascans wood sculpture:
 * Deeply fissured bump-mapped ancient oak bark limbs with exposed chisel-carved heartwood
 * facets, natural gnarled forked bonsai branches & split-timber snags, authentic annual-ring
 * saw-cut ends with radial drying checks, translucent curling carpenter wood shavings,
 * ruffled Trametes turkey-tail bracket fungi, and sparse velvet bark-crevice moss tufts.
 */
export const woodcutStyle: ArtStyle = {
  id: 'woodcut',
  label: 'Carved Wood',
  category: 'sculptural',
  technique: 'Photorealistic gnarled driftwood & carved timber: bump-mapped fissured oak bark, exposed chisel-carved heartwood, forked gnarled bonsai branches, annual-ring saw-cut ends with drying cracks, translucent wood shavings and Trametes bracket fungi.',
  mesh: 'wood',
  wood: { limbRadius: 0.44, twigs: 32, shavings: 6, fungi: 15 },
  palette: {
    colors: [[0.34, 0.22, 0.14], [0.82, 0.68, 0.48]],
    presets: [
      ['Walnut & Sapwood', '#573824', '#d1ad7a'],
      ['Weathered Driftwood', '#635a4f', '#d4cab8'],
      ['Japanese Hinoki', '#876038', '#edd4a4'],
      ['Redwood Bark', '#5c2316', '#db905e'],
      ['Shou-Sugi-Ban Char', '#211b18', '#c4965a'],
      ['Oak & Birch', '#523a22', '#f0dcb8'],
    ],
  },
  art: {
    note: 'wild ancient bonsai driftwood: dense gnarled twisting branches, dramatic shelf fungi and weathered bark.',
    wood: { limbRadius: 0.48, twigs: 44, shavings: 9, fungi: 20 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 barkCol = lin(uColA);
  vec3 sapCol  = lin(uColB);
  vec3 Ldir    = normalize(KEY);
  vec3 rimDir  = normalize(vec3(0.58, 0.46, -0.66));
  float ao     = clamp(s.phys.x, 0.0, 1.0);
  float aux    = clamp(s.phys.y, 0.0, 1.0);
  float uVal   = clamp(s.run.x, 0.0, 1.0);
  float vVal   = clamp(s.across, 0.0, 1.0);

  // Clean multi-scale triplanar bark-plate & fine fibrous wood-grain bump relief
  vec3 wp = vObjPos * 5.2 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float fbm3  = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float crack3 = vnoise2(wp.yz * 3.2) * tw.x + vnoise2(wp.xz * 3.2) * tw.y + vnoise2(wp.xy * 3.2) * tw.z;
  float fiber = fbm2(vec2(vVal * 34.0 + s.seed, uVal * 5.8));
  float fineG = vnoise2(vec2(vVal * 54.0, uVal * 16.0) + s.seed * 1.7);

  vec3 N = s.n;
  if (s.ss < 1.5) {
    float hBump = (s.ss < 0.5)
      ? mix(fiber * 0.55 + fbm3 * 0.30 + crack3 * 0.25, fineG * 0.35 + fiber * 0.25, aux)
      : fbm3 * 0.45 + fineG * 0.25;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      float bAmt = (s.ss < 0.5) ? mix(0.32, 0.08, aux) : 0.14;
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * bAmt, vec3(-0.42), vec3(0.42)));
    }
  }

  float ndl     = dot(N, Ldir);
  float sun     = clamp((ndl + 0.22) / 1.22, 0.0, 1.0);
  float wrapSun = clamp((ndl + 0.46) / 1.46, 0.0, 1.0);
  float rimL    = clamp((dot(N, rimDir) + 0.22) / 1.22, 0.0, 1.0);
  float sky     = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres    = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.4);
  vec3 sunTint  = vec3(1.06, 1.02, 0.93);
  vec3 skyTint  = vec3(0.84, 0.90, 0.96);

  vec3 c;
  if (s.ss > 3.5) {
    // ss = 4: Sparse velvety dark-olive moss & pale-sage lichen tucked inside bark forks!
    vec3 deepMoss = lin(vec3(0.08, 0.16, 0.04));
    vec3 tipMoss  = mix(lin(vec3(0.42, 0.58, 0.16)), lin(vec3(0.68, 0.76, 0.58)), step(0.62, aux));
    vec3 col = mix(deepMoss, tipMoss, smoothstep(0.0, 0.9, uVal));
    c = col * (0.24 * skyTint * sky + 1.12 * sunTint * wrapSun) * (1.0 - 0.55 * ao);
  } else if (s.ss > 2.5) {
    // ss = 3: Photorealistic velvety Trametes turkey-tail woody shelf fungi!
    float band = fract(uVal * 4.8 + 0.14 * sin(vVal * 14.0 + s.seed));
    vec3 rimCream = lin(vec3(0.96, 0.91, 0.79));
    vec3 rustBand = mix(barkCol * 1.15, lin(vec3(0.66, 0.30, 0.12)), 0.45);
    vec3 darkZone = barkCol * 0.16;
    vec3 topCol = mix(darkZone, rustBand, smoothstep(0.14, 0.54, band));
    topCol = mix(topCol, sapCol * 0.92, smoothstep(0.55, 0.80, band) * 0.55);
    topCol = mix(topCol, rimCream, smoothstep(0.78, 0.98, uVal));
    // Pale porous spore underside vs velvety striped upper cap
    vec3 col = mix(lin(vec3(0.64, 0.56, 0.44)), topCol, aux) * (0.90 + 0.18 * fineG);
    c = col * (0.20 * skyTint * sky + 1.18 * sunTint * wrapSun + 0.16 * rimL) * (1.0 - 0.62 * ao);
    c += rimCream * fres * 0.18 * aux;
  } else if (s.ss > 1.5) {
    // ss = 2: Ultra-thin translucent freshly-planed golden carpenter wood shavings!
    float streak = fbm2(vec2(uVal * 4.5, vVal * 22.0) + s.seed);
    vec3 col = mix(sapCol * 0.84, mix(sapCol, lin(vec3(1.0, 0.96, 0.84)), 0.42), streak);
    float sss = pow(1.0 - clamp(abs(dot(N, s.v)), 0.0, 1.0), 1.8) * 0.55 + pow(clamp(-ndl, 0.0, 1.0), 1.5) * 0.35;
    c = col * (0.34 * skyTint + 1.05 * sunTint * wrapSun) * (1.0 - 0.35 * ao);
    c += mix(sapCol, vec3(1.0, 0.92, 0.72), 0.45) * sss * 0.42;
  } else if (s.ss > 0.5) {
    // ss = 1: Exposed saw-cut timber end-grain — concentric annual tree rings, radial rays & drying check cracks!
    float r = uVal;
    float wobble = (fbm2(vec2(vVal * 7.0, r * 4.5) + s.seed) - 0.5) * 0.09;
    float ring = smoothstep(0.12, 0.48, fract((r + wobble) * 7.5));
    float ray  = pow(0.5 + 0.5 * cos(vVal * 6.28318 * 24.0 + s.seed), 8.0) * 0.18;
    // Authentic radial heartwood drying check fissure!
    float crackAngle = abs(fract(vVal + 0.37) - 0.5);
    float crack = (1.0 - smoothstep(0.0, 0.014, crackAngle)) * smoothstep(0.08, 0.20, r) * (1.0 - smoothstep(0.72, 0.88, r));
    vec3 heart = mix(barkCol * 0.64, sapCol * 0.92, smoothstep(0.0, 0.74, r));
    vec3 ringDark = barkCol * 0.32;
    vec3 col = mix(ringDark, mix(heart, sapCol, 0.68), 0.30 + 0.70 * ring);
    col = mix(col, sapCol * 1.15, ray);
    col = mix(col, barkCol * 0.08, crack * 0.92);
    col = mix(col, barkCol * 0.22, smoothstep(0.88, 0.98, r));
    c = col * (0.24 * skyTint * sky + 1.18 * sunTint * sun + 0.12 * rimL);
  } else {
    // ss = 0: Dry, craggy, deeply fissured ancient oak bark + subtle silky chisel-carved heartwood facets (aux)!
    vec3 dryBark    = mix(barkCol * 0.92, barkCol * 1.32, 0.25 + 0.75 * fiber);
    vec3 silverDry  = mix(sapCol * 0.72, lin(vec3(0.68, 0.66, 0.60)), 0.65); // weathered dry driftwood silver!
    vec3 lichenSpot = lin(vec3(0.56, 0.62, 0.48)); // subtle natural pale-sage crustose oak bark lichen!
    vec3 deepCrack  = barkCol * 0.06;
    float crackMask = clamp(smoothstep(0.18, 0.84, ao) * 0.94 + (1.0 - smoothstep(0.08, 0.24, crack3)) * 0.45, 0.0, 0.96);
    vec3 barkSurface = mix(dryBark, deepCrack, crackMask);
    barkSurface = mix(barkSurface, silverDry, smoothstep(0.56, 0.86, fiber) * (1.0 - ao) * 0.48);
    barkSurface = mix(barkSurface, lichenSpot, smoothstep(0.72, 0.88, fbm3) * smoothstep(0.1, 0.7, N.y) * 0.36);

    // Warm freshly-carved golden heartwood ONLY where carved flat (aux > 0)!
    vec3 carvedWood = mix(barkCol * 0.78, sapCol * 1.05, 0.52 + 0.38 * fiber) * (0.90 + 0.18 * fineG);
    vec3 col = mix(barkSurface, carvedWood, smoothstep(0.18, 0.78, aux));
    col *= 0.84 + 0.30 * fineG;

    float shadow = 1.0 - 0.72 * ao;
    c = col * (0.16 * skyTint * sky + 1.28 * sunTint * sun + 0.20 * rimL) * shadow;
    // Matte dry rough bark (zero glossy clay look!), subtle satin wood sheen ONLY on carved heartwood!
    c += mix(sapCol, vec3(1.0, 0.96, 0.88), 0.4) * blinn(N, s.v, 44.0) * (aux * 0.20);
    c = mix(c, silverDry * 1.05, fres * 0.14 * (1.0 - ao));
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.10, 0.06, 0.03], color2: [0.18, 0.12, 0.06], width: 0.15, opacity: 0.0, softness: 1.0 },
};
