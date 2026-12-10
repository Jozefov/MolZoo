import { ArtStyle, baseInk } from '../types';

/**
 * Leonardo da Vinci: Codex Atlanticus Renaissance pen-and-ink & red-chalk study.
 * In Auto mode, stages the molecule on an aged Florentine rag-parchment folio with analytical
 * Vitruvian compass circles, inscribed square, mirror-script marginalia, wooden cogwheels,
 * and ornithopter flying-machine wing ribs.
 */
export const davinciStyle: ArtStyle = {
  id: 'davinci',
  label: 'da Vinci',
  technique: 'Codex Atlanticus folio: aged Florentine parchment with Vitruvian compass geometry, mirror-script marginalia, mechanical cogwheels, ornithopter wing ribs, and left-handed iron-gall pen hatching.',
  mesh: 'smooth',
  painterArt: 'davinci',
  molecule: { atomScale: 0.96, bondScale: 0.90, aromaticRings: true },
  flow: { width: 0.64, thickness: 0.15, flatness: 10, smooth: 0.24, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[0.92, 0.84, 0.68], [0.24, 0.13, 0.06]],
    presets: [
      ['Codex Atlanticus', '#ebd6ad', '#3d210f'],
      ['Sanguigna Chalk', '#f0dec0', '#8c2c1c'],
      ['Vitruvian Sepia', '#e8d0a2', '#2e1a0c'],
      ['Silverpoint Azure', '#dce4eb', '#26364a'],
    ],
  },
  art: {
    note: 'codex mechanical study: faceted drafting prisms with expanded gears and wing ribs.',
    faceted: true,
    abstract: { kind: 'crystal', intensity: 0.90 },
  },
  surfaceGLSL: /* glsl */ `
float leoHatch(vec2 p, float angle, float spacing, float width, float seed){
  float u = cos(angle) * p.x + sin(angle) * p.y;
  float w = -sin(angle) * p.x + cos(angle) * p.y;
  float k = floor(u / spacing);
  float jit = (hash11(k * 1.37 + seed) - 0.5) * 0.35;
  float f = fract(u / spacing + jit + 0.04 * sin(w * 1.4 + k));
  float d = abs(f - 0.5) * spacing;
  float seg = fract(w / (1.8 + 1.5 * hash11(k * 3.7 + seed)) + hash11(k * 5.3));
  float lift = step(0.06, seg);
  return (1.0 - smoothstep(width * 0.45, width * 0.5 + 0.015, d)) * lift;
}

vec3 shadeSurface(Surface s){
  vec3 parchCol = uColA; // Warm aged Florentine rag parchment
  vec3 inkCol   = uColB; // Iron-gall sepia ink / Sanguigna red chalk
  float X = s.phys.x, Y = s.phys.y;
  float L = halfLambert(s.n);
  float graze = 1.0 - abs(dot(s.n, s.v));

  if (s.ss > 4.5) {
    // ss = 5: Aged Florentine Codex Rag-Parchment Folio with Vitruvian geometry & mirror-script marginalia!
    vec2 uv = clamp(s.phys.xy, 0.0, 1.0);
    vec2 q = (uv - 0.5) * 2.0; // -1..1 across folio
    float stain = fbm2(uv * 5.2 + s.seed);
    float fine  = fbm2(uv * 28.0 + s.seed * 2.1);
    float border = max(abs(q.x), abs(q.y));
    float ageEdge = smoothstep(0.76, 1.0, border);
    vec3 paper = mix(parchCol * 1.05, parchCol * 0.80, stain * 0.45 + ageEdge * 0.58) * (0.95 + 0.10 * fine);

    // 1. Subtle outer manuscript frame & golden-ratio Vitruvian circle + inscribed square!
    float frame = 1.0 - smoothstep(0.002, 0.008, abs(border - 0.91));
    float rCirc = length(q * vec2(1.06, 1.0));
    float vitCircle = 1.0 - smoothstep(0.002, 0.007, abs(rCirc - 0.72));
    float vitInner  = 1.0 - smoothstep(0.002, 0.006, abs(rCirc - 0.46));
    float sqDist = max(abs(q.x * 1.06), abs(q.y + 0.05));
    float vitSquare = 1.0 - smoothstep(0.002, 0.007, abs(sqDist - 0.60));
    float diagCross = (1.0 - smoothstep(0.001, 0.005, abs(q.x))) * step(border, 0.86)
                    + (1.0 - smoothstep(0.001, 0.005, abs(q.y))) * step(border, 0.86);

    // 2. Delicate authentic Leonardo mirror-script calligraphic marginalia lines in top-left & bottom-right!
    float rowIdx = floor(uv.y * 86.0);
    float rowFrac = fract(uv.y * 86.0);
    float lineLen = 0.16 + 0.12 * hash11(rowIdx * 3.17 + s.seed);
    float inTopNotes = step(0.08, uv.x) * step(uv.x, 0.08 + lineLen) * step(0.75, uv.y) * step(uv.y, 0.89);
    float inBotNotes = step(0.91 - lineLen, uv.x) * step(uv.x, 0.91) * step(0.09, uv.y) * step(uv.y, 0.23);
    float noteMask = max(inTopNotes, inBotNotes);
    float wordGap = step(0.26, fbm2(vec2(uv.x * 38.0, rowIdx * 2.3 + s.seed)));
    float quill = sin(uv.x * 420.0 + rowIdx * 1.9) * cos(uv.x * 175.0 - rowIdx * 3.1);
    float scriptInk = noteMask * wordGap * (1.0 - smoothstep(0.05, 0.16, abs(rowFrac - 0.5 + quill * 0.12)));

    float inkLine = clamp(frame * 0.36 + vitCircle * 0.44 + vitInner * 0.24 + vitSquare * 0.34 + diagCross * 0.16 + scriptInk * 0.44, 0.0, 0.72);
    vec3 c = mix(paper, inkCol, inkLine);
    return lin(c);
  }
  if (s.ss > 3.5) {
    // ss = 4: Da Vinci carved wooden cogwheels & ornithopter wing struts in warm bistre wash + diagonal hatching
    float shade = clamp(1.0 - L + 0.35 * graze, 0.0, 1.0);
    vec3 woodLit = mix(parchCol * 0.96, vec3(0.86, 0.68, 0.42), 0.55);
    vec3 woodDk  = mix(inkCol, vec3(0.46, 0.27, 0.12), 0.5);
    vec3 c = mix(woodLit, woodDk, smoothstep(0.20, 0.90, shade));
    float h = leoHatch(s.canvas * 1.45, 0.82, 0.22, 0.055, s.seed);
    c = mix(c, inkCol, h * smoothstep(0.28, 0.78, shade) * 0.72);
    return lin(c);
  }
  if (s.ss > 2.5) {
    // ss = 3: Fine dark iron-gall ink compass circles, protractor arcs & plumb lines
    return lin(inkCol * 1.05);
  }

  // Main molecule: luminous parchment-toned highlights -> warm bistre/chalk midtones -> left-handed 45-deg pen hatching!
  // Uses scale-invariant s.canvas so Taxol (8 A) and 1TIM (36 A) get identical crisp Renaissance penwork!
  float shade = clamp(1.0 - L + 0.42 * graze * graze, 0.0, 1.12);
  vec3 litCol = mix(parchCol * 1.08, vec3(0.99, 0.96, 0.88), 0.50);
  vec3 midCol = mix(parchCol * 0.80, inkCol * 1.65, 0.34);
  vec3 dkCol  = mix(inkCol, midCol * 0.62, 0.38);
  vec3 c = mix(litCol, midCol, smoothstep(0.26, 0.68, shade));
  c = mix(c, dkCol, smoothstep(0.70, 1.08, shade));
  c *= 0.95 + 0.08 * fbm2(s.canvas * 0.55 + s.seed);

  // Leonardo's signature left-handed diagonal parallel hatching (top-left to bottom-right!)
  vec2 hp = s.canvas * 1.12;
  float h1 = leoHatch(hp, 0.80, 0.22, 0.052, s.seed) * smoothstep(0.22, 0.48, shade);
  float h2 = leoHatch(hp, 0.92, 0.17, 0.044, s.seed + 5.0) * smoothstep(0.54, 0.78, shade);
  float h3 = leoHatch(hp, -0.58, 0.23, 0.046, s.seed + 9.0) * smoothstep(0.80, 0.98, shade);
  float ink = max(max(h1 * 0.76, h2 * 0.86), h3 * 0.82);
  c = mix(c, inkCol, ink * 0.82);
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.19, 0.11, 0.05], color2: [0.32, 0.18, 0.08], width: 0.78, widthVar: 0.35, breaks: 0.06, double: 0.0, wobble: 0.7, softness: 0.24, frequency: 2.0 },
};
