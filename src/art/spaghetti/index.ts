import { ArtStyle, baseInk } from '../types';

/**
 * Italian Spaghetti & Meatballs ("Spaghetti al Pomodoro e Polpette"):
 * Bundles of glossy al-dente semolina spaghetti strands wind along every molecular trail,
 * cradling pan-seared hand-rolled Italian meatballs ladled in thick San Marzano marinara
 * sauce oozing into viscous gravity-pulled drips & falling teardrops, garnished with fresh
 * cupped sweet basil leaves, grated Parmigiano-Reggiano curls, and glossy cherry tomatoes.
 */
export const spaghettiStyle: ArtStyle = {
  id: 'spaghetti',
  label: 'Spaghetti',
  category: 'sculptural',
  technique: 'Italian spaghetti and meatballs: intertwined al-dente semolina noodle bundles cradling pan-seared meatballs coated in glossy dripping marinara tomato sauce, hanging sauce teardrops, fresh sweet basil leaves, grated parmesan curls, and cherry tomatoes.',
  mesh: 'spaghetti',
  spaghetti: { strands: 5, scale: 1.0 },
  palette: {
    colors: [[0.64, 0.10, 0.06], [0.94, 0.77, 0.36]],
    presets: [
      ['Marinara', '#a31a0f', '#f0c45c'],
      ['Arrabbiata', '#c4160a', '#e8b546'],
      ['Bolognese', '#7d2212', '#f0c454'],
      ['Pesto Genovese', '#2b7320', '#edd074'],
      ['Squid Ink', '#b81e12', '#1d1e24'],
    ],
  },
  art: {
    note: 'full trattoria feast: thicker overflowing spaghetti bundles, oversized meatballs, and extra dripping sauce.',
    spaghetti: { strands: 6, scale: 1.15 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 sauceCol = lin(uColA); // Rich San Marzano marinara / arrabbiata / pesto
  vec3 pastaCol = lin(uColB); // Warm al-dente semolina wheat (or Nero di Seppia squid ink!)

  vec3 Lkey  = normalize(KEY);
  vec3 Lfill = normalize(vec3(-0.55, 0.62, 0.56));
  vec3 N     = normalize(s.n);
  vec3 V     = normalize(s.v);

  float uVal = clamp(s.run.x, 0.0, 1.0);
  float vVal = clamp(s.across, 0.0, 1.0);
  float ao   = clamp(s.phys.x, 0.0, 0.90);
  float aux  = s.phys.y;

  float nCoarse = fbm2(vObjPos.xy * 4.2 + vObjPos.z * 3.6 + s.seed);
  float nFine   = fbm2(vObjPos.xy * 15.0 + vObjPos.z * 13.0 + s.seed);
  float nMicro  = fbm2(vObjPos.xy * 34.0 - vObjPos.z * 28.0 + s.seed);

  // Tactile bump mapping on seared meatballs (ss = 1) and chunky marinara sauce (ss = 2)
  if (s.ss > 0.5 && s.ss < 2.5) {
    float hBump = s.ss < 1.5 ? (nFine * 0.60 + nMicro * 0.40) : (nCoarse * 0.65 + nFine * 0.35);
    float bAmt  = s.ss < 1.5 ? 0.32 : 0.14;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * bAmt, vec3(-0.38), vec3(0.38)));
    }
  }

  float ndl  = max(dot(N, Lkey), 0.0);
  float wrap = max((dot(N, Lkey) + 0.42) / 1.42, 0.0);
  float fill = max(dot(N, Lfill), 0.0);
  float ndv  = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.8);
  float sss  = pow(1.0 - ndv, 1.9) * 0.58 + 0.42 * wrap;

  vec3 warmKey  = vec3(1.18, 1.08, 0.94);
  vec3 softFill = vec3(0.42, 0.44, 0.48);

  if (s.ss > 4.5) {
    // ss = 5: Glossy roasted cherry tomato (pomodorino) with taut translucent skin!
    vec3 tomRed  = lin(vec3(0.86, 0.10, 0.05));
    vec3 tomGlow = lin(vec3(1.0, 0.34, 0.08));
    vec3 col = mix(tomRed, tomGlow, sss * 0.38 + 0.12 * nFine);
    vec3 c = col * (0.28 * softFill + 1.14 * warmKey * wrap + 0.14 * fill) * (1.0 - 0.36 * ao);
    c += tomGlow * fres * 0.24;
    c += vec3(1.0, 0.97, 0.94) * blinn(N, V, 150.0) * 0.88;
    return c;
  } else if (s.ss > 3.5) {
    // ss = 4: Freshly grated Parmigiano-Reggiano curls & snowy crumbs
    vec3 parmA = lin(vec3(0.97, 0.92, 0.77));
    vec3 parmB = lin(vec3(0.86, 0.76, 0.52));
    vec3 col = mix(parmB, parmA, 0.45 + 0.55 * nFine);
    vec3 c = col * (0.40 * softFill + 1.06 * warmKey * wrap) * (1.0 - 0.24 * ao);
    c += vec3(1.0, 0.98, 0.90) * blinn(N, V, 28.0) * 0.18;
    return c;
  } else if (s.ss > 2.5) {
    // ss = 3: Fresh cupped & quilted sweet Italian basil leaf (basilico)
    float midrib = clamp(s.elem.x, 0.0, 1.0);
    vec3 leafDeep = lin(vec3(0.08, 0.38, 0.07));
    vec3 leafLush = lin(vec3(0.22, 0.62, 0.12));
    vec3 veinCol  = lin(vec3(0.42, 0.74, 0.22));
    vec3 col = mix(leafDeep, leafLush, 0.42 + 0.38 * nFine + 0.20 * aux);
    col = mix(col, veinCol, midrib * 0.55);
    vec3 c = col * (0.30 * softFill + 1.10 * warmKey * wrap + 0.14 * fill) * (1.0 - 0.36 * ao);
    c += lin(vec3(0.38, 0.80, 0.18)) * sss * 0.24;
    c += vec3(0.92, 1.0, 0.88) * blinn(N, V, 64.0) * 0.38;
    return c;
  } else if (s.ss > 1.5) {
    // ss = 2: Rich slow-simmered San Marzano marinara tomato sauce, chunky pools & hanging drips!
    float herbFleck = smoothstep(0.70, 0.84, nMicro);
    float seedSpeck = smoothstep(0.80, 0.90, fbm2(vObjPos.xy * 26.0 + vObjPos.z * 21.0 + 3.7));
    vec3 deepMarinara = sauceCol * 0.54;
    vec3 rusticTomato = sauceCol * vec3(1.12, 0.98, 0.84);
    vec3 col = mix(deepMarinara, rusticTomato, 0.32 + 0.48 * nCoarse + 0.20 * nFine);
    // Visible finely chopped oregano/basil herbs & golden San Marzano tomato seeds!
    col = mix(col, lin(vec3(0.06, 0.20, 0.05)), herbFleck * 0.76);
    col = mix(col, lin(vec3(0.92, 0.72, 0.30)), seedSpeck * 0.48);

    vec3 c = col * (0.24 * softFill + 1.14 * warmKey * wrap + 0.15 * fill) * (1.0 - 0.36 * ao);
    c += rusticTomato * sss * (0.20 + 0.18 * s.elem.y);
    c += vec3(1.0, 0.95, 0.90) * blinn(N, V, 130.0) * 0.78;
    c += vec3(1.0, 0.86, 0.76) * fres * 0.18;
    return c;
  } else if (s.ss > 0.5) {
    // ss = 1: Craggy hand-rolled pan-seared Italian beef & pork meatball (warm savory roasted chestnut-brown!)
    float sear = clamp(s.elem.x, 0.0, 1.0);
    vec3 meatSavory = lin(vec3(0.56, 0.31, 0.17));
    vec3 meatSear   = lin(vec3(0.32, 0.15, 0.08));
    vec3 charCrust  = lin(vec3(0.16, 0.07, 0.04));
    vec3 crumbHi    = lin(vec3(0.70, 0.46, 0.26)); // warm toasted breadcrumb / garlic bits!
    vec3 col = mix(meatSavory, meatSear, 0.32 + 0.42 * nFine + 0.26 * sear);
    col = mix(col, charCrust, smoothstep(0.62, 0.94, sear * 0.7 + nMicro * 0.5) * 0.58);
    col = mix(col, crumbHi, smoothstep(0.76, 0.88, fbm2(vObjPos.xy * 22.0 + vObjPos.z * 19.0)) * 0.42);
    float parsley = smoothstep(0.78, 0.89, nMicro);
    col = mix(col, lin(vec3(0.14, 0.34, 0.10)), parsley * 0.52);
    float glaze = smoothstep(0.42, 0.86, s.elem.y * 0.65 + nCoarse * 0.42);
    col = mix(col, sauceCol * 0.72, glaze * 0.34);

    vec3 c = col * (0.28 * softFill + 1.14 * warmKey * wrap + 0.16 * fill) * (1.0 - 0.52 * ao);
    c += vec3(1.0, 0.90, 0.78) * blinn(N, V, 38.0) * (0.16 + 0.24 * glaze);
    return c;
  } else {
    // ss = 0: Glossy al-dente semolina spaghetti strands coated organically in olive oil, tomato emulsion & marinara!
    float sauceProx = clamp(s.elem.x, 0.0, 1.0);
    float emulsion  = smoothstep(0.16, 0.56, sauceProx * 0.85 + nCoarse * 0.38);
    float thickRed  = smoothstep(0.46, 0.82, sauceProx * 0.92 + nCoarse * 0.42 - 0.12);
    vec3 semolina   = mix(pastaCol * 0.85, pastaCol * 1.12, 0.45 + 0.35 * nFine + 0.20 * sin(uVal * 24.0 + vVal * 6.0));
    vec3 tomatoOil  = mix(semolina, sauceCol * vec3(1.25, 0.90, 0.55), 0.42);
    vec3 tomatoCoat = mix(sauceCol * 0.72, sauceCol * 1.10, nFine);
    float herb = smoothstep(0.76, 0.88, nMicro) * emulsion;
    vec3 col = mix(semolina, tomatoOil, emulsion * 0.65);
    col = mix(col, tomatoCoat, thickRed * 0.86);
    col = mix(col, lin(vec3(0.07, 0.24, 0.06)), herb * 0.70);

    vec3 c = col * (0.30 * softFill + 1.12 * warmKey * wrap + 0.16 * fill) * (1.0 - 0.40 * ao);
    c += vec3(1.0, 0.96, 0.88) * blinn(N, V, mix(48.0, 120.0, thickRed)) * mix(0.30, 0.72, thickRed);
    c += mix(pastaCol, sauceCol, thickRed) * sss * 0.16;
    return c;
  }
}`,
  ink: { ...baseInk, color: [0.18, 0.08, 0.05], color2: [0.34, 0.14, 0.08], width: 0.12, opacity: 0.0, softness: 1.0 },
};
