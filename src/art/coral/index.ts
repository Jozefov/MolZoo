import { ArtStyle, baseInk } from '../types';

/**
 * Living Coral Reef — Pixar-grade 3D marine ecosystem growing directly out of the molecule:
 * 3D-sculpted brain-coral labyrinth base, plump branching Acropora staghorn coral with
 * rounded calcified ivory tips, ruffled Montipora plating-coral shelves, clustered round
 * tubular polyp chimneys, and blooming sea-anemone tentacle bouquets.
 */
export const coralStyle: ArtStyle = {
  id: 'coral',
  label: 'Coral Reef',
  category: 'sculptural',
  technique: 'Living 3D coral reef ecosystem: 3D-sculpted brain-coral ridges, branching staghorn coral, ruffled plating shelves, clustered polyp chimneys, blooming sea anemones and swimming 3D Nemo clownfish!',
  mesh: 'coral',
  coral: { antlers: 42, corallites: 28, plates: 14, anemones: 22, fish: 3, growth: 1.12 },
  palette: {
    colors: [[0.94, 0.36, 0.28], [0.98, 0.76, 0.34]],
    presets: [
      ['Great Barrier', '#f05c47', '#fac257'],
      ['Anemone Rose', '#e63975', '#52e3d5'],
      ['Abyssal Violet', '#7e48d6', '#ff8566'],
      ['Sunlit Kelp', '#26a682', '#f7c548'],
      ['Bleached Bone', '#d9cab8', '#f28b79'],
      ['Fire Coral', '#f24b1d', '#ffd43b'],
    ],
  },
  art: {
    note: 'wild reef overgrowth: towering staghorn antlers, tiered plating shelves and lush sea-anemone gardens.',
    coral: { antlers: 40, corallites: 32, plates: 20, anemones: 26, growth: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 reefCol = lin(uColA);
  vec3 anemCol = lin(uColB);
  vec3 bone = lin(vec3(0.98, 0.94, 0.87));
  vec3 deepShade = reefCol * reefCol * vec3(0.42, 0.16, 0.28) + vec3(0.015, 0.03, 0.05);
  // Subtle natural marine coralline patina variation across different reef colonies
  float patchN = vnoise2(vObjPos.xy * 0.45 + vObjPos.z * 0.35 + s.seed);
  vec3 reefTint = mix(reefCol, mix(reefCol, anemCol, 0.34), smoothstep(0.32, 0.78, patchN));

  float uVal = clamp(s.run.x, 0.0, 1.0);
  float L = clamp((dot(s.n, normalize(KEY)) + 0.45) / 1.45, 0.0, 1.0);
  float rimL = clamp((dot(s.n, normalize(vec3(0.65, 0.35, -0.68))) + 0.35) / 1.35, 0.0, 1.0);
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.4);
  float ao = clamp(s.phys.x, 0.0, 1.0);

  // Subtle fine 3D triplanar calcareous sand/mineral roughness (micro-texture only, never giant dots!)
  vec3 wp = vObjPos * 5.5 + s.seed;
  vec3 w = pow(abs(s.on), vec3(4.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  float mineral = fbm2(wp.yz) * w.x + fbm2(wp.xz) * w.y + fbm2(wp.xy) * w.z;
  float micro = 0.88 + 0.22 * mineral;

  vec3 c;
  if (s.ss > 2.5) {
    // ss = 3: Playful 3D Pixar "Nemo" Clownfish! Bright tangerine-orange, 3 white bands with crisp black borders, black fin tips & shiny eyes!
    vec3 nemoOrange = lin(vec3(1.0, 0.36, 0.06));
    vec3 nemoWhite  = lin(vec3(0.99, 0.98, 0.95));
    vec3 nemoBlack  = lin(vec3(0.04, 0.04, 0.05));
    float tag = s.phys.w;
    if (tag > 1.5) {
      // Dorsal & pectoral fins: bright orange fading cleanly to crisp jet-black Nemo fin borders!
      vec3 finCol = mix(nemoOrange, nemoBlack, smoothstep(0.62, 0.90, uVal));
      c = finCol * (0.58 + 0.56 * L) + vec3(0.95) * blinn(s.n, s.v, 48.0) * 0.28;
    } else {
      // Clownfish torso & tail fin (uVal = 0 nose -> 1 tail tip, tag = vertical height -1 belly..+1 top)
      float band1 = 1.0 - smoothstep(0.050, 0.064, abs(uVal - 0.25));
      float band2 = 1.0 - smoothstep(0.058, 0.072, abs(uVal - 0.51));
      float band3 = 1.0 - smoothstep(0.036, 0.048, abs(uVal - 0.75));
      float whiteBand = clamp(band1 + band2 + band3, 0.0, 1.0);
      // Thin crisp black outline bordering every white Nemo stripe + black tail fin edge!
      float blk1 = (1.0 - smoothstep(0.064, 0.084, abs(uVal - 0.25))) * (1.0 - band1);
      float blk2 = (1.0 - smoothstep(0.072, 0.094, abs(uVal - 0.51))) * (1.0 - band2);
      float blk3 = (1.0 - smoothstep(0.048, 0.068, abs(uVal - 0.75))) * (1.0 - band3);
      float tailBlk = smoothstep(0.90, 0.98, uVal);
      float blackEdge = clamp(blk1 + blk2 + blk3 + tailBlk, 0.0, 1.0);

      vec3 col = mix(nemoOrange, nemoWhite, whiteBand);
      col = mix(col, nemoBlack, blackEdge);

      // Cute shiny clownfish eyes on both flanks near the snout (uVal ~ 0.13, tag ~ 0.22)!
      float eyeDist = length(vec2((uVal - 0.13) * 1.8, (tag - 0.22) * 0.55));
      float eyeIris = 1.0 - smoothstep(0.055, 0.072, eyeDist);
      float eyePupil = 1.0 - smoothstep(0.032, 0.044, eyeDist);
      float eyeGlint = 1.0 - smoothstep(0.012, 0.022, length(vec2((uVal - 0.12) * 1.8, (tag - 0.27) * 0.55)));
      col = mix(col, lin(vec3(0.98, 0.76, 0.22)), eyeIris);
      col = mix(col, nemoBlack, eyePupil);
      col = mix(col, nemoWhite, eyeGlint);

      c = col * (0.55 + 0.58 * L + 0.16 * rimL) + vec3(1.0, 0.96, 0.92) * blinn(s.n, s.v, 64.0) * 0.42;
    }
  } else if (s.ss > 1.5) {
    // Sea-anemone waving tentacles: soft glowing marine flesh with luminous backlit bulb tips!
    vec3 tentBase = mix(reefCol, anemCol, 0.62);
    vec3 tentTip = mix(anemCol * 1.45, vec3(1.0, 0.97, 0.90), 0.42);
    vec3 col = mix(tentBase, tentTip, pow(uVal, 1.15));
    c = col * (0.55 + 0.56 * L);
    // Translucent subsurface glow on waving tentacle edges
    c = mix(c, tentTip, fres * 0.58);
    c += tentTip * blinn(s.n, s.v, 28.0) * 0.24;
  } else if (s.ss > 0.5) {
    // Clustered round tubular polyp chimneys: velvety coral sides, pale flared rim, deep crimson inner throat!
    float rim = sstep(0.54, 0.74, uVal) * (1.0 - sstep(0.80, 0.92, uVal));
    float throat = sstep(0.76, 0.98, uVal);
    vec3 col = mix(mix(reefTint, anemCol, 0.22), bone, rim * 0.68);
    col = mix(col, deepShade * 0.28, throat);
    c = col * micro * (0.44 + 0.68 * L + 0.14 * rimL) * (1.0 - 0.58 * throat);
    c = mix(c, mix(col, bone, 0.55), fres * 0.28 * (1.0 - throat));
  } else {
    // 3D-sculpted brain-coral labyrinth base, ruffled plating shelves, and plump staghorn coral buds!
    float tipMask = sstep(0.56, 0.96, uVal);
    vec3 col = mix(reefTint, mix(reefTint, bone, 0.84), tipMask);
    // Deepen sculpted brain-coral valleys & shelf crevices so physical 3D relief pops crisply!
    col = mix(col, deepShade, sstep(0.18, 0.82, ao) * 0.78 * (1.0 - tipMask * 0.85));
    c = col * micro * (0.40 + 0.72 * L + 0.16 * rimL);
    // Subtle sunlit underwater caustic-ivory sheen on exposed coral ridges
    c = mix(c, mix(reefTint, bone, 0.65), fres * 0.34 * (1.0 - ao * 0.7));
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.32, 0.10, 0.12], color2: [0.48, 0.24, 0.12], width: 0.40, opacity: 0.14, softness: 1.0 },
};
