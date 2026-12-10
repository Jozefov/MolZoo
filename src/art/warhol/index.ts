import { ArtStyle, baseInk } from '../types';

/**
 * Andy Warhol: Pop-Art Factory Silkscreen (Marilyn Diptych, 1964 Flowers, Campbell's Soup).
 * In Auto mode, stages the molecule over a bold 2x2 Factory neon silkscreen grid with
 * clean 1964 graphic Pop Hibiscus flowers, vibrant flat neon colour blocks, and razor-sharp
 * screen-space 45-degree Ben-Day halftone dot shading!
 */
export const warholStyle: ArtStyle = {
  id: 'warhol',
  label: 'Warhol',
  technique: 'Pop-Art Factory silkscreen: 2x2 fluorescent screenprint panel grid, 1964 Pop Hibiscus flowers, flat neon colour blocks, and crisp screen-space Ben-Day halftone dot shading.',
  mesh: 'smooth',
  painterArt: 'warhol',
  molecule: { atomScale: 1.15, bondScale: 1.12, aromaticRings: true },
  flow: { width: 0.80, thickness: 0.18, flatness: 10, smooth: 0.26, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[0.98, 0.08, 0.56], [0.02, 0.76, 0.96]],
    presets: [
      ['Marilyn Neon', '#fa148f', '#05c2f5'],
      ['1964 Flowers', '#ff2957', '#ffe600'],
      ['Acid Factory', '#c8ff00', '#911aff'],
      ['Soup Can Pop', '#e81717', '#ffbe0b'],
      ['Velvet Banana', '#ffe119', '#00d9c0'],
    ],
  },
  art: {
    note: 'inflated Pop-Art screenprint: puffed chubby forms silkscreened in neon halftone blocks.',
    abstract: { kind: 'balloon', intensity: 1.05 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 popA = uColA; // Primary fluorescent silkscreen ink (Hot Magenta, Vermilion, Acid Lime)
  vec3 popB = uColB; // Secondary fluorescent silkscreen ink (Electric Cyan, Canary Yellow, Violet)
  vec3 popC = vec3(1.0, 0.90, 0.06);  // Acid Factory Yellow
  vec3 popD = vec3(0.46, 0.94, 0.16); // Electric Lime Pop
  vec3 popO = vec3(1.0, 0.42, 0.06);  // Tangerine Pop
  vec3 jetInk = vec3(0.05, 0.04, 0.07);

  // Wrapped bright Pop-Art studio Lambert so folds stay electric & legible (never dark muddy!)
  float L = clamp((dot(s.n, normalize(KEY)) + 0.42) / 1.42, 0.0, 1.0);
  float graze = 1.0 - abs(dot(s.n, s.v));

  // Crisp, scale-invariant, 45-degree screen-space Ben-Day halftone dot screen (ZERO stretching or moire!)
  vec2 hdRot = vec2(gl_FragCoord.x + gl_FragCoord.y, gl_FragCoord.y - gl_FragCoord.x) * 0.70710678;
  vec2 hdCell = fract(hdRot / 8.5) - 0.5;
  float hdDist = length(hdCell);

  if (s.ss > 4.5) {
    // ss = 5: Iconic 2x2 Warhol Factory Silkscreen Pop-Art Panel Backdrop!
    float qTone = s.across;
    vec3 panelCol = qTone < 0.25 ? popA
                  : (qTone < 0.50 ? popC
                  : (qTone < 0.75 ? popB : popD));
    float squeegee = fbm2(vec2(s.phys.x * 8.0, s.phys.y * 2.5) + s.seed + qTone * 5.0);
    float cornerR = length((s.phys.xy - 0.5) * 2.0);
    float cornerDots = 1.0 - smoothstep(0.18, 0.24, hdDist);
    vec3 c = panelCol * (0.96 + 0.06 * squeegee);
    c = mix(c, panelCol * 0.84, cornerDots * smoothstep(0.95, 1.38, cornerR) * 0.36);
    return lin(c);
  }
  if (s.ss > 3.5) {
    // ss = 4: Clean 1964 Warhol Pop-Art 4-petal Hibiscus Flowers in flat fluorescent neon!
    float fTone = s.across;
    vec3 flowerCol = fTone < 0.25 ? popA
                   : (fTone < 0.50 ? popC
                   : (fTone < 0.75 ? popO : popB));
    // Subtle clean Ben-Day dot halo radiating softly around the flower center (no Z-fight stripes!)
    float coreR = length((s.phys.xy - 0.5) * 2.0);
    float dotMask = 1.0 - smoothstep(0.17, 0.23, hdDist);
    vec3 c = mix(flowerCol, mix(flowerCol * 0.55, jetInk, 0.45), dotMask * (1.0 - smoothstep(0.18, 0.52, coreR)) * 0.48);
    return lin(c);
  }
  if (s.ss > 2.5) {
    // ss = 3: Crisp Jet-Black Silkscreen Flower Center Stamen Disc!
    return lin(jetInk);
  }

  // Main molecule: clean, vivid Pop-Art silkscreen colour blocks (zero muddy dark indigo!)
  float blockId = floor(s.phys.x / 20.0) + s.chain * 17.0 + s.ss * 7.0;
  float h = hash11(blockId + s.seed);
  vec3 flatCol = s.ss > 1.5
    ? (h < 0.5 ? popB : popC)
    : s.ss > 0.5
      ? (h < 0.55 ? popA : popC)
      : (h < 0.36 ? popB : (h < 0.70 ? popA : popC));

  // Bright, luminous contrasting second silkscreen colour plate (never dark muddy!)
  vec3 secondPlate = h < 0.36 ? mix(popA, popO, 0.45)
                   : (h < 0.70 ? mix(popA, vec3(0.96, 0.26, 0.68), 0.35)
                               : mix(popB, vec3(0.16, 0.52, 0.98), 0.35));
  float shadeVal = clamp(1.0 - L * (1.0 - 0.16 * graze), 0.0, 1.0);

  // Step 1: Crisp flat graphic second-plate shadow tone
  vec3 c = mix(flatCol, secondPlate, smoothstep(0.58, 0.68, shadeVal) * 0.78);
  // Step 2: Razor-sharp screen-space Ben-Day black halftone dots in deepest shadow contours only!
  float dotRadius = smoothstep(0.56, 0.98, shadeVal) * 0.30;
  float benDay = 1.0 - smoothstep(dotRadius - 0.04, dotRadius + 0.04, hdDist);
  c = mix(c, jetInk, benDay * smoothstep(0.56, 0.78, shadeVal) * 0.68);
  // Step 3: Crisp white screenprint pop specular flash on the brightest highlight!
  float popFlash = smoothstep(0.84, 0.94, L) * step(0.20, hdDist);
  c = mix(c, vec3(1.0, 0.99, 0.97), popFlash * 0.52);
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.04, 0.03, 0.05], color2: [0.04, 0.03, 0.05], width: 1.15, widthVar: 0.14, breaks: 0.0, wobble: 0.25, misregister: [0, 0], softness: 0.22, frequency: 0.8 },
};
