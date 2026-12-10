import { ArtStyle, baseInk } from '../types';

/**
 * Playful Hand-Sculpted Modeling Clay (Aardman / Play-Doh Stop-Motion)
 *
 * Tactile hand-rolled clay coils, squished medallions, two-finger pinched waists,
 * and REAL 3D concave human thumbprint scoops with pushed-up displaced clay rims
 * and continuous concentric dermatoglyphic fingerprint whorls under bright studio light.
 */
export const clayStyle: ArtStyle = {
  id: 'clay',
  label: 'Clay',
  category: 'sculptural',
  technique: 'Playful hand-sculpted modeling clay: rolled Play-Doh coils, pinched cushions, real 3D human thumbprint scoops with raised clay rims, concentric fingerprint whorls, and bright tabletop studio light.',
  mesh: 'clay',
  clay: { scale: 1.0, imprintDepth: 1.0 },
  palette: {
    colors: [[0.94, 0.34, 0.30], [0.24, 0.58, 0.92]],
    presets: [
      ['Primary Play-Doh', '#f0564d', '#3d94eb'],
      ['Terracotta & Sage', '#db6e48', '#5ba373'],
      ['Pastel Clay', '#f58ea8', '#78b9f0'],
      ['Sunset Ochre', '#f29438', '#8c5cc4'],
      ['Berry & Mint', '#e34f85', '#4bc796'],
    ],
  },
  art: {
    note: 'chunky stop-motion clay creature: deeper thumbprint scoops, bolder finger-pinched bulges, and extra playful clay buttons.',
    clay: { scale: 1.12, imprintDepth: 1.28, artOn: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  // 4 clean, cheerful modeling-clay sticks harmonized to user's uColA & uColB (zero muddy mixing!)
  vec3 c0 = uColA;
  vec3 c1 = mix(vec3(0.99, 0.80, 0.22), mix(uColA, vec3(1.0, 0.92, 0.56), 0.62), 0.32);
  vec3 c2 = uColB;
  vec3 c3 = mix(vec3(0.32, 0.80, 0.52), mix(uColB, vec3(0.58, 0.92, 0.70), 0.56), 0.28);

  // Pick crisp clay stick per hand-molded piece (or clean structural zone in fallback representations)
  float slot = s.face.w > 0.5
    ? s.phys.y
    : (s.ss > 1.5 ? 0.667 : s.ss > 0.5 ? 0.333 : fract(s.chain * 0.333 + s.across * 0.5));
  vec3 base = slot < 0.17 ? c0
            : slot < 0.50 ? c1
            : slot < 0.83 ? c2
            : c3;

  // Authentic matte polymer-clay micro-grain (subtle hand-kneaded waxiness, zero blotches!)
  float grain = vnoise2(s.canvas * 14.0 + s.on.xy * 5.5 + s.seed);
  float microDust = vnoise2(s.canvas * 36.0 + s.on.yz * 14.0 + s.seed * 1.9);
  base = clamp(base * (0.975 + 0.045 * grain) + (microDust - 0.5) * 0.018, 0.02, 1.0);

  // ---- Real Human Dermatoglyphic Thumbprint (U-Loop / Arch / Whorl, NOT Bullseye!) ----
  vec3 n = normalize(s.n);
  float ridgeTone = 1.0;
  float fpSpecBoost = 0.0;

  if (s.face.z > 0.1) {
    vec2 uv = s.face.xy;
    float r = length(uv);
    float fSeed = s.face.z;

    // Shift core slightly toward thumbtip & stretch into an authentic sweeping U-loop arch!
    vec2 p = uv - vec2(0.06 * sin(fSeed), 0.22);
    float archField = p.y > 0.0
      ? length(vec2(p.x * 1.28, p.y * 0.82))
      : length(vec2(p.x * 1.28, 0.0)) + abs(p.y) * 0.24 * (1.0 - 0.45 * exp(-p.x * p.x * 3.0));
    // Organic skin-ridge warp (natural loop asymmetry)
    float organicWarp = 0.42 * (fbm2(uv * 2.8 + fSeed) - 0.5) + 0.14 * sin(uv.x * 4.5 + fSeed);
    float phase = (archField + organicWarp) * 34.0;

    // Smooth feathering across the concave thumb scoop, fading softly out onto the raised clay rim
    float fpMask = (1.0 - sstep(0.58, 0.98, r)) * clamp(s.phys.z * 1.35 + 0.35, 0.0, 1.0);
    float ridge = sin(phase);
    float dRidge = cos(phase);

    // Compute smooth local ridge gradient for crisp tactile normal perturbation
    vec2 gradDir = p.y > 0.0
      ? normalize(vec2(p.x * 1.64, p.y * 0.67) + vec2(1e-4, 0.0))
      : normalize(vec2(sign(p.x) * 1.28, -0.22) + vec2(1e-4, 0.0));
    vec3 ridgePerturb = (s.tangent * gradDir.x + s.bin * gradDir.y) * (dRidge * fpMask * 0.25);
    n = normalize(n + ridgePerturb);

    // Subtle warm pressed-clay depth inside the concave scoop + bright rim lip catchlight!
    ridgeTone = 1.0 + ridge * fpMask * 0.085;
    fpSpecBoost = max(0.0, ridge) * fpMask * 0.14;

    float scoopDepth = clamp(s.phys.z, 0.0, 1.0);
    float rimLip = clamp(-s.phys.z, 0.0, 0.5) * 2.0;
    // Slight rich compressed pigment inside the thumb scoop, brighter stretched clay along the pushed-up rim
    base = mix(base, pow(base, vec3(1.22)) * vec3(1.03, 0.95, 0.90), scoopDepth * 0.34);
    base = mix(base, mix(base, vec3(1.0), 0.22), rimLip * 0.48);
  } else {
    // Subtle continuous palm-rolled clay texture + gentle micro-smudge outside hero thumbprints
    float smA = fbm2(s.canvas * 2.8 + s.on.xy * 1.6 + s.seed);
    float smB = fbm2(s.canvas * 2.8 + s.on.yz * 1.6 + s.seed + 5.7);
    float softBump = (smA - 0.5) * 0.07;
    n = normalize(n + s.tangent * softBump + s.bin * ((smB - 0.5) * 0.07 + (grain - 0.5) * 0.04));
  }

  // Slight warm pressed-crease richness at pinched waists & pressed clay seams
  float pinch = clamp(s.phys.w, 0.0, 1.0);
  float collarTag = s.face.w > 1.5 && s.face.w < 2.5 ? 1.0 : 0.0;
  base = mix(base, pow(base, vec3(1.12)), pinch * 0.12 + collarTag * 0.10);

  // ---- Rich, Tactile Aardman Stop-Motion Studio Softbox Lighting (Juicy 3D Form, Zero Mud!) ----
  vec3 keyDir = normalize(vec3(0.44, 0.62, 0.64));
  vec3 fillDir = normalize(vec3(-0.78, 0.26, 0.56));
  float ndlKey = dot(n, keyDir);
  float Lkey  = pow(clamp((ndlKey + 0.28) / 1.28, 0.0, 1.0), 1.14);
  float Lfill = clamp((dot(n, fillDir) + 0.45) / 1.45, 0.0, 1.0);
  float sky   = n.y * 0.5 + 0.5;
  float tableBounce = clamp(-n.y * 0.55 + 0.45, 0.0, 1.0);
  float ndv   = clamp(dot(n, s.v), 0.0, 1.0);

  // Crisp subtle crevice AO (gives clear 3D separation on dense folds without turning muddy!)
  float ao = s.face.w > 0.5
    ? clamp(s.phys.x, 0.0, 0.28)
    : clamp(0.18 * sstep(0.12, 0.78, s.phys.x), 0.0, 0.24);

  vec3 baseLin = lin(base);
  // Real polymer clay has RICH SATURATED subsurface shadows (cherry red, deep amber, royal blue, emerald) — never grey mud!
  vec3 deepClay = pow(max(baseLin, vec3(0.004)), vec3(1.48)) * vec3(1.08, 0.93, 0.87);
  vec3 litClay  = baseLin * 1.20;
  float shadeT = clamp(0.72 * Lkey + 0.17 * Lfill + 0.11 * sky, 0.0, 1.0);
  vec3 col = mix(deepClay * 0.68, litClay, shadeT);

  // Clean white tabletop bounce from below + subtle crevice definition
  col += baseLin * tableBounce * 0.10;
  col *= (1.0 - 0.22 * ao) * ridgeTone;

  // Creamy waxy plasticine specular highlight (makes concave thumb scoops & pushed-up clay rims POP!)
  vec3 waxSpec = lin(mix(base, vec3(1.0, 0.99, 0.95), 0.78));
  float specKey = pow(max(dot(n, normalize(keyDir + s.v)), 0.0), 28.0);
  float specBroad = blinn(n, s.v, 12.0);
  col += waxSpec * (specKey * (0.31 + fpSpecBoost) + specBroad * 0.075);
  // Soft velvety clay edge gleam
  col += lin(mix(base, vec3(1.0), 0.55)) * pow(1.0 - ndv, 3.0) * 0.14;

  return col;
}`,
  // Pure tactile clay with zero dark ink outlines!
  ink: { ...baseInk, width: 0, opacity: 0 },
};
