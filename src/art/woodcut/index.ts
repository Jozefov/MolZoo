import { ArtStyle, baseInk } from '../types';

/**
 * Museum-Grade Hand-Carved Hardwood & Japanese Joinery ("Carved Wood").
 *
 * Crisp slöjd chisel facets, steam-bent Scandinavian hardwood coils & rails, chamfered
 * architectural timber planks, turned wooden mortise joinery, and TRUE 3D volumetric
 * cathedral wood grain with open oak pores, silky medullary rays, and satin beeswax luster.
 */
export const woodcutStyle: ArtStyle = {
  id: 'woodcut',
  label: 'Carved Wood',
  category: 'sculptural',
  technique: 'Hand-carved hardwood sculpture: slöjd chisel facets, steam-bent Scandinavian timber, Japanese two-tone joinery, true 3D cathedral wood grain, open pores, and satin beeswax luster.',
  mesh: 'wood',
  wood: { limbRadius: 0.42, facetSharpness: 0.72 },
  palette: {
    colors: [[0.43, 0.26, 0.15], [0.87, 0.72, 0.50]],
    presets: [
      ['Walnut & Honey Oak', '#6e4326', '#deb780'],
      ['Japanese Hinoki', '#8f6234', '#f2dbb0'],
      ['Cherry & Maple', '#8c3926', '#f0cf9e'],
      ['Weathered Driftwood', '#756a5d', '#dfd6c5'],
      ['Shou-Sugi-Ban & Cedar', '#362c27', '#d49d62'],
      ['Ebony & Birch', '#3b302b', '#f2e2c4'],
    ],
  },
  art: {
    note: 'deeply hand-gouged studio hardwood sculpture with bold chisel planes and warm oiled grain.',
    wood: { limbRadius: 0.46, facetSharpness: 0.85 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 walnut = uColA; // Rich hand-oiled dark hardwood (Walnut, Cherry, Shou-Sugi-Ban)
  vec3 oak    = uColB; // Luminous warm pale hardwood (Honey Oak, Hinoki, Maple, Birch)
  vec3 cherry = mix(walnut, oak, 0.46) * vec3(1.08, 0.94, 0.84);

  // Detect whether we have true scale-normalized solid-timber coords in s.face (native wood mesh)
  // or a fallback representation (Blob / Ball & Stick / Ribbon / Surface).
  float hasTimber = length(s.face.xyz) > 0.0001 ? 1.0 : 0.0;
  vec3 gPos = hasTimber > 0.5
    ? s.face.xyz
    : vec3(s.canvas.y * 0.22, s.on.z * 1.4, s.canvas.x * 0.22);
  float species = hasTimber > 0.5
    ? clamp(s.face.w, 0.0, 1.0)
    : (s.ss > 1.5 ? 1.0 : s.ss > 0.5 ? 0.48 : 0.0);

  // Choose base wood species palette (Honey Oak -> Warm Cherry -> Rich Hand-Oiled Walnut)
  vec3 baseWood = species < 0.5
    ? mix(oak, cherry, species * 2.0)
    : mix(cherry, walnut, (species - 0.5) * 2.0);
  // Earlywood (warm luminous heart) vs latewood (crisp dark annual growth ring)
  vec3 earlyWood = mix(baseWood, mix(baseWood, vec3(1.0, 0.96, 0.88), 0.22), 0.55);
  vec3 lateWood  = pow(max(baseWood, vec3(0.02)), vec3(1.52)) * vec3(0.84, 0.74, 0.66);

  // ---- True 3D Volumetric Cathedral Wood Grain (Finer, Silkier Real Hardwood!) ----
  float warpA = fbm2(vec2(gPos.z * 0.42, gPos.x * 0.55) + s.seed);
  float warpB = fbm2(vec2(gPos.z * 0.38 + 4.3, gPos.y * 0.52) + s.seed * 1.3);
  vec2 radialP = gPos.xy + vec2(warpA - 0.5, warpB - 0.5) * 0.36;
  float pithR = length(radialP);
  float isEndGrain = hasTimber > 0.5 ? clamp(s.phys.z, 0.0, 1.0) : 0.0;

  // Fine, authentic asymmetric annual growth rings (wide luminous earlywood -> thin sharp espresso latewood!)
  float ringFreq = mix(8.6, 11.8, isEndGrain);
  float ringPhase = pithR * ringFreq + (fbm2(vec2(gPos.x * 1.8, gPos.z * 0.7) + s.seed) - 0.5) * 0.42;
  float rf = fract(ringPhase);
  float lateBand = smoothstep(0.74, 0.88, rf) * (1.0 - smoothstep(0.91, 0.99, rf));
  float softGrad = smoothstep(0.0, 0.82, rf);

  // Fine longitudinal hardwood fibers & delicate open oak/walnut vessel pores aligned strictly with gPos.z!
  float fiber = fbm2(vec2((gPos.x * 1.3 + gPos.y * 0.9) * 18.0, gPos.z * 1.4) + s.seed);
  float fineFiber = vnoise2(vec2((gPos.x - gPos.y) * 44.0, gPos.z * 3.2) + s.seed * 1.7);
  float poreMask = smoothstep(0.76, 0.92, vnoise2(vec2((gPos.x + gPos.y) * 48.0, gPos.z * 4.4) + s.seed * 2.3)) * (1.0 - isEndGrain);
  // Subtle silky oak medullary ray shimmer
  float rayAng = atan(radialP.y, radialP.x);
  float medRay = smoothstep(0.74, 0.94, vnoise2(vec2(rayAng * 14.0, gPos.z * 7.5) + s.seed)) * 0.14;
  float endRays = isEndGrain * pow(0.5 + 0.5 * cos(rayAng * 26.0 + s.seed), 7.0) * 0.16;

  vec3 woodCol = mix(earlyWood, mix(baseWood, lateWood, 0.48), softGrad * 0.36);
  woodCol = mix(woodCol, lateWood, lateBand * 0.72);
  woodCol *= 0.94 + 0.12 * fiber + 0.045 * (fineFiber - 0.5);
  woodCol = mix(woodCol, lateWood * 0.62, poreMask * 0.48);
  woodCol = mix(woodCol, mix(earlyWood, vec3(1.0, 0.96, 0.88), 0.48), medRay + endRays);

  // Crisp subtle grain & pore micro-bump relief
  vec3 N = normalize(s.n);
  float grainH = lateBand * 0.30 - poreMask * 0.40 + fineFiber * 0.18;
  vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
  vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
  float det = dot(dPdx, r1);
  if (abs(det) > 1e-5) {
    vec3 g = sign(det) * (dFdx(grainH) * r1 + dFdy(grainH) * r2) / max(abs(det), 1e-3);
    N = normalize(N - clamp(g * 0.10, vec3(-0.20), vec3(0.20)));
  }

  // ---- Luminous Modern Gallery Studio Lighting (Warm Sunlit Key + Airy Fill + Satin Beeswax Sheen) ----
  vec3 keyDir  = normalize(vec3(0.46, 0.64, 0.62));
  vec3 fillDir = normalize(vec3(-0.76, 0.30, 0.56));
  vec3 rimDir  = normalize(vec3(0.55, 0.45, -0.70));

  float Lkey   = pow(clamp((dot(N, keyDir) + 0.28) / 1.28, 0.0, 1.0), 1.12);
  float Lfill  = clamp((dot(N, fillDir) + 0.50) / 1.50, 0.0, 1.0);
  float Lrim   = clamp((dot(N, rimDir) + 0.28) / 1.28, 0.0, 1.0);
  float sky    = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float bounce = clamp(-N.y * 0.5 + 0.5, 0.0, 1.0);
  float ndv    = clamp(dot(N, s.v), 0.0, 1.0);
  float fres   = pow(1.0 - ndv, 3.0);

  float ao = hasTimber > 0.5 ? clamp(s.phys.x, 0.0, 0.30) : clamp(s.phys.x * 0.25, 0.0, 0.24);
  float bevel = hasTimber > 0.5 ? clamp(s.phys.y, 0.0, 1.0) : 0.0;

  vec3 linWood = lin(clamp(woodCol, 0.02, 1.0));
  // Rich warm amber-mahogany shadow depth so oiled walnut glows instead of turning grey-brown!
  vec3 warmShadow = pow(max(linWood, vec3(0.006)), vec3(1.28)) * vec3(1.14, 0.96, 0.84);
  float shadeMix = clamp(0.70 * Lkey + 0.19 * Lfill + 0.11 * sky, 0.0, 1.0);
  vec3 col = mix(warmShadow * 0.58, linWood * 1.20, shadeMix);
  col += linWood * (bounce * 0.11 + Lrim * 0.13);
  col *= (1.0 - 0.22 * ao);

  // Silky hand-rubbed beeswax satin wood sheen (modulated by wood fiber chatoyancy!)
  vec3 waxCol = lin(mix(earlyWood, vec3(1.0, 0.97, 0.90), 0.72));
  float specTight = pow(max(dot(N, normalize(keyDir + s.v)), 0.0), 38.0);
  float specBroad = blinn(N, s.v, 12.0);
  float chatoyance = 0.86 + 0.38 * fiber + medRay * 1.5;
  col += waxCol * (specTight * 0.28 + specBroad * 0.085) * chatoyance;

  // Crisp sunlit golden catchlight right along hand-chiseled bevel ridges!
  col += waxCol * (bevel * (0.08 + 0.18 * Lkey) + fres * 0.14);

  return col;
}`,
  ink: { ...baseInk, width: 0, opacity: 0 },
};
