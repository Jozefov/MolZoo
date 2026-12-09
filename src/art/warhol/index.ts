import { ArtStyle, baseInk } from '../types';

/**
 * Andy Warhol: Pop-Art Factory Silkscreen (Marilyn Diptych, 1964 Flowers, Campbell's Soup).
 * In Auto mode, stages the molecule over a bold 2x2 Factory neon silkscreen grid with a
 * physical 3D off-register black shadow plate, 1964 graphic Pop Hibiscus flowers, and crisp
 * high-contrast Ben-Day halftone dot shading!
 */
export const warholStyle: ArtStyle = {
  id: 'warhol',
  label: 'Warhol',
  technique: 'Pop-Art Factory silkscreen: 2x2 fluorescent screenprint panel grid, off-register 3D black shadow plate, 1964 Pop Hibiscus flowers, flat neon colour blocks, and bold Ben-Day halftone dot shading.',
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
  vec3 popC = vec3(1.0, 0.90, 0.04);  // Acid Factory Yellow
  vec3 popD = vec3(0.48, 0.94, 0.14); // Electric Lime Pop
  vec3 jetInk = vec3(0.04, 0.03, 0.05);

  float L = lambert(s.n);
  float graze = 1.0 - abs(dot(s.n, s.v));

  // Crisp analytical Ben-Day halftone dot grid in object/screen coordinates!
  vec2 hdCoord = vObjPos.xy * 5.2;
  vec2 hdCell  = fract(hdCoord) - 0.5;
  float hdDist = length(hdCell);

  if (s.ss > 4.5) {
    // ss = 5: Iconic 2x2 Warhol Factory Silkscreen Pop-Art Panel Backdrop!
    float qTone = s.across;
    vec3 panelCol = qTone < 0.25 ? popA
                  : (qTone < 0.50 ? popC
                  : (qTone < 0.75 ? popB : popD));
    // Crisp flat silkscreen ink with subtle Ben-Day corner dot gradient (zero stretched stripes!)
    float squeegee = fbm2(vec2(s.phys.x * 10.0, s.phys.y * 3.0) + s.seed + qTone * 5.0);
    vec2 pGrid = fract(s.phys.xy * 26.0) - 0.5;
    float cornerR = length((s.phys.xy - 0.5) * 2.0);
    float cornerDots = 1.0 - smoothstep(0.16, 0.22, length(pGrid));
    vec3 c = panelCol * (0.95 + 0.08 * squeegee);
    c = mix(c, panelCol * 0.80, cornerDots * smoothstep(0.95, 1.38, cornerR) * 0.45);
    return lin(c);
  }
  if (s.ss > 3.5) {
    // ss = 4: Bold 1964 Warhol Pop-Art 4-petal Hibiscus Flowers in contrasting neon + halftone!
    float fTone = s.across;
    vec3 flowerCol = fTone < 0.25 ? popA
                   : (fTone < 0.50 ? popC
                   : (fTone < 0.75 ? vec3(1.0, 0.38, 0.04) : popB));
    float dotMask = 1.0 - smoothstep(0.20, 0.26, hdDist);
    vec3 c = mix(flowerCol, jetInk, dotMask * smoothstep(0.62, 0.22, L) * 0.75);
    return lin(c);
  }
  if (s.ss > 2.5) {
    // ss = 3: Physical 3D Off-Register Jet-Black Factory Silkscreen Shadow Plate!
    return lin(jetInk);
  }

  // Main molecule: high-contrast flat Pop-Art colour blocks + REAL Ben-Day halftone shadow plate!
  float blockId = floor(s.phys.x / 16.0) + s.chain * 19.0;
  float h = hash11(blockId + s.seed);
  vec3 flatCol = s.ss > 1.5 ? popB : (h < 0.36 ? popA : (h < 0.70 ? popC : popB));

  // Contrasting second silkscreen shadow colour plate (never muddy grey!)
  vec3 shadowPlate = h < 0.36 ? vec3(0.32, 0.04, 0.58)
                   : (h < 0.70 ? popA : vec3(0.10, 0.12, 0.62));
  float shadeVal = clamp(1.0 - L * (1.0 - 0.35 * graze), 0.0, 1.0);
  // Step 1: Crisp flat graphic mid-tone colour plate
  vec3 c = mix(flatCol, shadowPlate, smoothstep(0.46, 0.54, shadeVal));
  // Step 2: Unmistakable Pop-Art Ben-Day black halftone dots growing larger in deep shadows!
  float dotRadius = smoothstep(0.32, 0.92, shadeVal) * 0.42;
  float benDay = 1.0 - smoothstep(dotRadius - 0.04, dotRadius + 0.04, hdDist);
  c = mix(c, jetInk, benDay * smoothstep(0.30, 0.55, shadeVal) * 0.92);
  // Crisp white screenprint pop specular flash on the brightest highlight!
  float popFlash = smoothstep(0.86, 0.94, L) * step(0.24, hdDist);
  c = mix(c, vec3(1.0, 0.99, 0.96), popFlash * 0.55);
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.03, 0.02, 0.04], color2: [0.03, 0.02, 0.04], width: 1.45, widthVar: 0.25, breaks: 0.0, wobble: 0.9, misregister: [2.2, 1.8], softness: 0.25, frequency: 0.9 },
};
