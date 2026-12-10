import { ArtStyle, baseInk } from '../types';

/**
 * Museum-Grade Japanese Origami ("Origami" - Yoshizawa / Kyoto Washi Gallery).
 *
 * Curved-crease & architectural folded Japanese Washi and Chiyogami paper sculpture:
 * continuous smooth-cambered paper panels joined along razor-sharp mountain/valley creases,
 * authentic sculpted 3D Orizuru paper cranes, two-tier folded Kusudama lotus blossoms,
 * Tomoko-Fuse spiral origami helices, and pleated accordion fan bridges.
 *
 * Single-sheet watertight geometry using `gl_FrontFacing` for zero Z-fighting:
 * colored dyed Chiyogami/Washi front face paired with luminous uncoated cream mulberry Washi reverse.
 *
 * `s.ss` material map:
 *   0 = Dyed Color A handmade Kozo Washi (delicate mulberry fibers + sparse gold flecks)
 *   1 = Dyed Color B Chiyogami Washi (subtle embossed Japanese Asanoha star-hemp gold linework)
 *   2 = Hero Dyed Color A Chiyogami (rich Vermilion Washi dusted with Kinpaku gold-leaf flakes, for cranes & petals)
 *   3 = Soft Satin Japanese Kinpaku Gold-Leaf Washi (lotus jewel cores & accent folds)
 */
export const origamiStyle: ArtStyle = {
  id: 'origami',
  label: 'Origami',
  category: 'sculptural',
  technique: 'Japanese Washi and Chiyogami folded-paper sculpture: curved-crease folded ribbons, sculpted 3D Orizuru paper cranes, layered Kusudama lotus blossoms, and spiral origami helices with mulberry paper grain and subtle gold-leaf accents.',
  mesh: 'origami',
  origami: { width: 0.56, pleatDepth: 0.24, wingScale: 1.0 },
  palette: {
    colors: [[0.85, 0.24, 0.20], [0.16, 0.31, 0.54]],
    presets: [
      ['Crane Vermilion & Indigo', '#d93d33', '#294f8a'],
      ['Sakura & Matcha', '#e37a9c', '#4b856b'],
      ['Kinpaku Gold & Sumi', '#cc9224', '#263247'],
      ['Persimmon & Celadon', '#e06030', '#2a7b80'],
      ['Wisteria & Plum', '#8663bd', '#4f2660'],
      ['Terracotta & Ochre', '#c95334', '#c98e3a'],
    ],
  },
  art: {
    note: 'grand Kyoto gallery origami installation: sweeping curved-crease Washi ribbons, soaring Orizuru paper cranes, and layered Kusudama lotuses.',
    origami: { width: 0.68, pleatDepth: 0.30, wingScale: 1.24 },
  },
  surfaceGLSL: /* glsl */ `
// Delicate traditional Japanese Asanoha (geometric star-hemp leaf) Chiyogami gold-foil micro-pattern
float asanohaPattern(vec2 p) {
  vec2 g = p * 2.6;
  // Hexagonal-triangular lattice lines
  float a = abs(fract(g.x) - 0.5);
  float b = abs(fract(0.5 * g.x + 0.866025 * g.y) - 0.5);
  float c = abs(fract(-0.5 * g.x + 0.866025 * g.y) - 0.5);
  float d = abs(fract(g.y * 1.73205) - 0.5);
  float tri = min(min(a, b), c);
  float star = min(tri, abs(fract(g.x * 1.5 - g.y * 0.866025) - 0.5));
  float line1 = 1.0 - sstep(0.025, 0.068, tri);
  float line2 = (1.0 - sstep(0.018, 0.052, min(star, d))) * 0.55;
  return clamp(max(line1, line2), 0.0, 1.0);
}

vec3 shadeSurface(Surface s) {
  vec3 keyDir    = normalize(vec3(0.42, 0.68, 0.60));
  vec3 fillDir   = normalize(vec3(-0.74, 0.36, 0.56));
  vec3 bounceDir = normalize(vec3(0.10, -0.82, 0.56));
  vec3 N = normalize(s.n);
  float ndl  = dot(N, keyDir);
  float ndv  = clamp(dot(N, s.v), 0.0, 1.0);
  // Soft gallery light with gentle paper-fiber wrap diffuse (keeps Washi bright & airy, never muddy 90s grey!)
  float Lkey    = pow(clamp((ndl + 0.36) / 1.36, 0.0, 1.0), 1.04);
  float Lfill   = clamp((dot(N, fillDir) + 0.54) / 1.54, 0.0, 1.0);
  float Lbounce = clamp((dot(N, bounceDir) + 0.45) / 1.45, 0.0, 1.0);
  float sky     = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float fres    = pow(1.0 - ndv, 2.8);

  // Subtle paper backlighting translucency when thin Washi catches gallery light at grazing angles
  float backLit = pow(clamp(dot(-keyDir, s.v) * 0.5 + 0.5, 0.0, 1.0), 2.2) * (0.25 + 0.75 * fres);

  // Determine dyed front vs luminous warm cream mulberry Washi reverse via gl_FrontFacing (ZERO Z-fighting!)
  bool isFront = (s.faceY >= 0.0) ? gl_FrontFacing : !gl_FrontFacing;

  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);
  // Warm Japanese handmade mulberry Washi ivory (distinct warm cream against pure white background!)
  vec3 washiCream = lin(vec3(0.975, 0.948, 0.896));
  vec3 kinpakuGold = lin(vec3(0.96, 0.78, 0.32));

  // Tactile handmade Kozo mulberry Washi fibers (scale-invariant blend of screen-stable canvas & local coords)
  vec2 fUv = s.canvas * 1.15 + vec2(s.run.y * 1.37, s.seed * 0.71);
  float longFiberA = fbm2(fUv * vec2(1.4, 9.5));
  float longFiberB = fbm2(fUv * vec2(9.2, 1.5) + vec2(3.7, 1.9));
  float fineTooth  = vnoise2(fUv * 18.0 + s.t * 4.0);
  float kozoStrand = sstep(0.66, 0.86, max(longFiberA, longFiberB));
  float paperGrain = 0.94 + 0.09 * (0.5 * longFiberA + 0.5 * fineTooth);

  // Subtle architectural scored-paper Miura-ori cross-crease texture along curved ribbons
  float scoreWave = abs(fract(s.t * 7.0 + abs(s.across - 0.5) * 0.45) - 0.5);
  float microScore = (1.0 - sstep(0.015, 0.055, scoreWave)) * (1.0 - sstep(0.10, 0.35, s.phys.x)) * 0.14;

  // Physical fold geometry cues from origamiMesh (phys.x=valley AO, phys.y=mountain ridge, phys.z=valley seam)
  float foldAO       = clamp(s.phys.x, 0.0, 0.75);
  float ridgeCrease  = sstep(0.72, 0.98, s.phys.y);
  float valleyCrease = sstep(0.72, 0.98, s.phys.z);

  vec3 stock;
  float goldMask = 0.0;

  if (s.ss > 2.5) {
    // 3: Soft Satin Japanese Kinpaku Gold-Leaf Washi (both sides golden)
    stock = kinpakuGold * (0.92 + 0.14 * fineTooth);
    goldMask = 0.90;
  } else if (!isFront) {
    // Reverse uncoated warm cream mulberry Washi paper (visible warm ivory + natural kozo mulberry strands!)
    stock = mix(washiCream, lin(vec3(0.89, 0.83, 0.73)), kozoStrand * 0.30);
  } else if (s.ss > 1.5) {
    // 2: Hero Crane / Lotus Dyed Chiyogami Washi (rich Color A + crisp Kinpaku gold-leaf flakes & subtle star weave!)
    stock = colA * (0.94 + 0.12 * fineTooth);
    float flake = sstep(0.82, 0.94, vnoise2(fUv * 7.2 + 11.3));
    float dust  = sstep(0.78, 0.94, vnoise2(fUv * 15.0 + 4.1)) * 0.52;
    float pat   = asanohaPattern(fUv * 0.95) * 0.24;
    goldMask = clamp(max(max(flake, dust) * 0.75, pat), 0.0, 0.80);
    stock = mix(stock, kinpakuGold, goldMask * 0.86);
  } else if (s.ss > 0.5) {
    // 1: Color B Chiyogami Washi with ultra-delicate embossed Asanoha geometric gold-foil linework!
    stock = colB * (0.94 + 0.12 * fineTooth);
    float pat = asanohaPattern(fUv * 1.15);
    goldMask = pat * 0.46;
    stock = mix(stock, mix(colB * 1.45, kinpakuGold, 0.80), goldMask);
  } else {
    // 0: Color A Handmade Dyed Kozo Washi with delicate Chiyogami Asanoha whisper & Kinpaku flecks
    stock = colA * (0.94 + 0.12 * fineTooth);
    float fleck = sstep(0.86, 0.96, vnoise2(fUv * 8.8 + 6.2));
    float pat   = asanohaPattern(fUv * 1.05) * 0.22;
    goldMask = clamp(max(fleck * 0.58, pat), 0.0, 0.65);
    stock = mix(stock, mix(colA * 1.40, kinpakuGold, 0.82), goldMask);
  }

  // Sunlit Kyoto gallery studio illumination: crisp faceted tonal separation so every fold reads sharply!
  vec3 lightCol = vec3(1.05, 1.01, 0.96) * (0.72 * Lkey)
                + vec3(0.86, 0.91, 1.00) * (0.20 * Lfill)
                + vec3(1.00, 0.93, 0.82) * (0.12 * Lbounce)
                + vec3(0.95, 0.96, 1.00) * (0.10 * sky);
  float baseFloor = isFront ? 0.22 : 0.34;
  vec3 lit = baseFloor + (1.0 - baseFloor) * lightCol;

  vec3 c = stock * lit * paperGrain;

  // Crisp architectural shadow contrast inside valley folds & turned-away facets (warm parchment shadow on cream Washi!)
  vec3 shadowTint = isFront ? vec3(0.68, 0.72, 0.84) : vec3(0.84, 0.80, 0.74);
  c = mix(c * shadowTint, c, sstep(-0.10, 0.52, ndl));
  c *= (1.0 - 0.42 * foldAO);
  c *= (1.0 - 0.28 * valleyCrease);
  c *= (1.0 - microScore);

  // Razor-crisp bright paper-fiber highlight right along sharp mountain fold ridges (real stretched Washi fibers!)
  vec3 ridgeLight = mix(stock * 1.48, washiCream, isFront ? 0.46 : 0.74);
  c = mix(c, ridgeLight * (0.76 + 0.36 * Lkey), ridgeCrease * 0.54);

  // Subtle paper-edge crisp rim so cream Washi stays cleanly legible against pure white canvas
  if (!isFront) {
    c = mix(c, c * vec3(0.84, 0.79, 0.72), fres * 0.32);
  } else {
    c += mix(stock, washiCream, 0.55) * (fres * 0.08 + backLit * 0.08);
  }

  // Warm anisotropic metallic shimmer ONLY on Kinpaku gold-leaf flakes & Asanoha gold lines!
  if (goldMask > 0.05) {
    float goldSpec = blinn(N, s.v, 54.0) * 0.95 + blinn(N, s.v, 18.0) * 0.28;
    c += vec3(1.00, 0.90, 0.56) * goldMask * goldSpec;
  }
  return c;
}`,
  // Zero harsh 1990s polygon wireframe ink: crisp light, crease highlights & valley AO define every fold cleanly!
  ink: { ...baseInk, width: 0, opacity: 0 },
};
