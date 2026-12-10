import { ArtStyle, baseInk } from '../types';

/**
 * Leonardo da Vinci: Codex Atlanticus Renaissance pen-and-ink, bistre wash & red-chalk study.
 * Renders molecules as true 3D Florentine anatomical/mechanical drawings with left-handed
 * 45-degree iron-gall hatching, biacca white-chalk highlights, sanguigna heteroatom accents,
 * solid carved wooden clockwork gears, translucent vellum ornithopter wings, delicate compass
 * arcs with degree ticks, and an aged laid-paper Fabriano rag-parchment folio with mirror script.
 *
 * `s.ss` material map:
 *   0,1,2 = Main 3D molecular / biomolecular anatomy (iron-gall hatching + bistre/sanguigna wash)
 *   3     = Fine hairline iron-gall drafting compass arcs, degree ticks & rigging cords
 *   4     = Carved Florentine oak clockwork gears & ornithopter wing spars
 *   5     = Aged Florentine Fabriano laid rag-parchment folio with Vitruvian geometry & mirror script
 *   6     = Translucent cream-vellum ornithopter wing membranes
 */
export const davinciStyle: ArtStyle = {
  id: 'davinci',
  label: 'da Vinci',
  technique: 'Codex Atlanticus folio: true 3D Renaissance pen-and-ink anatomical shading, biacca chalk highlights, sanguigna accents, carved wooden clockwork gears, vellum ornithopter wings, and aged laid rag parchment with mirror-script marginalia.',
  mesh: 'smooth',
  painterArt: 'davinci',
  molecule: { atomScale: 0.88, bondScale: 0.78, aromaticRings: true },
  palette: {
    colors: [[0.92, 0.85, 0.70], [0.25, 0.14, 0.07]],
    presets: [
      ['Codex Atlanticus', '#ebd9b3', '#402412'],
      ['Sanguigna Chalk', '#f2e2c6', '#8a2d1d'],
      ['Vitruvian Sepia', '#e9d3a8', '#301c0e'],
      ['Silverpoint Azure', '#dfe7ee', '#26384d'],
    ],
  },
  art: {
    note: 'grand Codex mechanical folio: expanded carved clockwork gears, sweeping vellum ornithopter wings, and rich quill hatching.',
  },
  surfaceGLSL: /* glsl */ `
// Authentic left-handed Renaissance iron-gall quill hatching with natural nib pressure & stroke breaks
float leoHatch(vec2 p, float angle, float spacing, float width, float seed){
  float c = cos(angle), sn = sin(angle);
  float u = c * p.x + sn * p.y;
  float w = -sn * p.x + c * p.y;
  float k = floor(u / spacing);
  float jit = (hash11(k * 1.73 + seed) - 0.5) * 0.28;
  float wave = 0.032 * sin(w * 1.15 + k * 0.85) + 0.014 * cos(w * 2.9 - k);
  float f = fract(u / spacing + jit + wave);
  float d = abs(f - 0.5) * spacing;
  // Subtle organic quill lift & ink taper along each stroke
  float seg = fract(w / (2.4 + 2.2 * hash11(k * 3.7 + seed)) + hash11(k * 5.3 + seed));
  float lift = smoothstep(0.02, 0.09, seg) * (1.0 - smoothstep(0.92, 0.99, seg));
  float nibW = width * (0.78 + 0.44 * hash11(k * 7.1 + seed));
  return (1.0 - smoothstep(nibW * 0.35, nibW * 0.55 + 0.008, d)) * lift;
}

// Procedural Florentine Renaissance mirror-script calligraphic line (varied ascenders, descenders & word rhythm!)
float leoCalligraphy(vec2 uv, float rowY, float x0, float x1, float seed) {
  if (uv.x < x0 || uv.x > x1) return 0.0;
  float rowIdx = floor(rowY);
  float rf = fract(rowY); // 0..1 within line height
  // Right-aligned organic mirror-script line length jitter
  float lenCut = mix(x0, x1, 0.72 + 0.28 * hash11(rowIdx * 4.13 + seed));
  if (uv.x > lenCut) return 0.0;
  // Crisp natural word gaps + tiny punctuation spaces
  float wordCell = floor(uv.x * 46.0 + hash11(rowIdx * 2.71 + seed) * 3.0);
  float wordKeep = step(0.24, hash11(wordCell * 11.7 + rowIdx * 5.3 + seed));
  if (wordKeep < 0.5) return 0.0;
  // Slanted left-handed Renaissance cursive strokes with varied letter x-height, ascenders & descenders
  float slantX = uv.x * 165.0 - (rf - 0.5) * 2.1;
  float glyph = floor(slantX);
  float gx = fract(slantX);
  float h1 = hash11(glyph * 3.1 + rowIdx * 17.3 + seed);
  float h2 = hash11(glyph * 7.9 + rowIdx * 9.1 + seed);
  float body = smoothstep(0.26, 0.34, rf) * (1.0 - smoothstep(0.64, 0.74, rf));
  float asc  = step(0.76, h1) * smoothstep(0.55, 0.62, rf) * (1.0 - smoothstep(0.84, 0.93, rf));
  float desc = step(0.80, h2) * smoothstep(0.08, 0.16, rf) * (1.0 - smoothstep(0.36, 0.44, rf));
  float verticalMask = clamp(body + asc + desc, 0.0, 1.0);
  // Flowing italic loop stroke + cross-bar
  float stroke = abs(sin((gx + h1) * 3.14159 * 1.4) * 0.34 + (rf - 0.5) * 1.25);
  float quillLine = 1.0 - smoothstep(0.05, 0.18, stroke);
  float stem = (1.0 - smoothstep(0.08, 0.24, abs(gx - 0.45))) * (asc + desc);
  return clamp(max(quillLine * verticalMask, stem * 0.85), 0.0, 1.0) * (0.68 + 0.32 * h2);
}

vec3 shadeSurface(Surface s){
  vec3 parchCol = uColA; // Warm aged Florentine Fabriano rag parchment
  vec3 inkCol   = uColB; // Antique iron-gall sepia ink
  vec3 sangCol  = mix(vec3(0.62, 0.23, 0.13), inkCol, 0.28); // Warm Florentine Sanguigna red chalk accent!
  vec3 N = normalize(s.n);
  // Respect interactive studio light key (uKey) with true Renaissance half-Lambert wrap so
  // curved protein ribbons, helices, DNA, and small-molecule atoms share luminous bistre/ivory tone!
  vec3 keyDir = normalize(KEY);
  float L = halfLambert(N);
  float ndv = clamp(abs(dot(N, s.v)), 0.0, 1.0);
  float graze = 1.0 - ndv;

  // ---- ss = 5: Authentic 15th-Century Florentine Fabriano Laid Rag-Parchment Codex Folio ----
  if (s.ss > 4.5 && s.ss < 5.5) {
    vec2 uv = clamp(s.phys.xy, 0.0, 1.0);
    vec2 q = (uv - 0.5) * 2.0; // -1..1 across folio
    // Whisper-fine archival Fabriano laid-paper texture: subtle horizontal wire ribs + faint vertical chain lines
    float laidWire  = sin(uv.y * 420.0 + fbm2(uv * 8.0) * 1.1) * 0.010;
    float chainLine = (1.0 - smoothstep(0.0, 0.015, abs(fract(uv.x * 7.0 + 0.5) - 0.5))) * 0.020;
    float softWash  = fbm2(uv * 2.2 + s.seed * 0.7) * 0.14 + fbm2(uv * 11.0 + s.seed) * 0.04;
    float finePulp  = vnoise2(uv * 95.0 + s.seed) * 0.038;
    // Delicate antique foxing specks scattered sparsely near margins
    float border = max(abs(q.x), abs(q.y));
    float foxing = smoothstep(0.84, 0.96, vnoise2(uv * 38.0 + s.seed * 3.1)) * smoothstep(0.48, 0.96, border) * 0.12;
    float ageEdge = smoothstep(0.75, 1.0, border);
    float deckleDark = smoothstep(0.95, 1.0, border) * 0.20;

    vec3 paper = mix(parchCol * 1.05, parchCol * 0.86, softWash + ageEdge * 0.30 + deckleDark);
    paper = mix(paper, vec3(0.62, 0.42, 0.22), foxing);
    paper *= (0.98 + laidWire - chainLine + finePulp);

    // Subtle antique double-hairline manuscript border
    float frameOut = 1.0 - smoothstep(0.0012, 0.0046, abs(border - 0.935));
    float frameIn  = 1.0 - smoothstep(0.0010, 0.0038, abs(border - 0.915));

    // Delicate Vitruvian golden-ratio compass circle, inscribed square & subtle degree ticks!
    float rCirc = length(q * vec2(1.06, 1.0));
    float ang = atan(q.y, q.x * 1.06);
    float vitCircle = 1.0 - smoothstep(0.0012, 0.0044, abs(rCirc - 0.74));
    float vitInner  = 1.0 - smoothstep(0.0010, 0.0036, abs(rCirc - 0.48));
    // Subtle protractor graduation ticks around outer Vitruvian ring
    float tickBand = smoothstep(0.718, 0.726, rCirc) * (1.0 - smoothstep(0.754, 0.762, rCirc));
    float ticks = tickBand * (1.0 - smoothstep(0.04, 0.14, abs(fract(ang * 11.459155) - 0.5)));
    float sqDist = max(abs(q.x * 1.06), abs(q.y + 0.04));
    float vitSquare = 1.0 - smoothstep(0.0012, 0.0042, abs(sqDist - 0.61));
    float diagCross = ((1.0 - smoothstep(0.0008, 0.0030, abs(q.x))) + (1.0 - smoothstep(0.0008, 0.0030, abs(q.y))))
                    * step(border, 0.88) * 0.42;

    // Authentic Florentine mirror-script calligraphic marginalia blocks (top-left & bottom-right)
    float topScript = step(0.76, uv.y) * step(uv.y, 0.90) * leoCalligraphy(uv, uv.y * 74.0, 0.075, 0.34, s.seed);
    float botScript = step(0.08, uv.y) * step(uv.y, 0.22) * leoCalligraphy(uv, uv.y * 74.0, 0.65, 0.925, s.seed + 13.0);
    float folioMark = step(0.86, uv.y) * step(uv.y, 0.90) * leoCalligraphy(uv, uv.y * 62.0, 0.85, 0.915, s.seed + 29.0);

    float inkLine = clamp(
      frameOut * 0.30 + frameIn * 0.16 +
      vitCircle * 0.32 + vitInner * 0.18 + ticks * 0.22 +
      vitSquare * 0.24 + diagCross * 0.16 +
      (topScript + botScript + folioMark) * 0.46,
      0.0, 0.66
    );
    vec3 c = mix(paper, mix(inkCol, sangCol, 0.18), inkLine);
    return lin(c);
  }

  // ---- ss = 6: Sunlit Translucent Cream-Vellum Ornithopter Wing Membranes ----
  if (s.ss > 5.5) {
    float ribVein = sin(s.phys.x * 24.0) * 0.025;
    float tex = fbm2(s.canvas * 2.4 + s.seed);
    // Thin translucent stretched vellum transmits warm light symmetrically across left & right wings!
    float vLit = 0.58 + 0.42 * abs(dot(N, keyDir));
    float shade = clamp(1.0 - vLit + 0.22 * graze, 0.0, 1.0);
    vec3 vellumLit = mix(parchCol * 1.08, vec3(0.99, 0.96, 0.88), 0.56);
    vec3 vellumShd = mix(parchCol * 0.84, sangCol * 1.35, 0.20);
    vec3 c = mix(vellumLit, vellumShd, smoothstep(0.15, 0.85, shade)) * (0.97 + 0.06 * tex + ribVein);
    float h = leoHatch(s.canvas * 1.65, 0.80, 0.20, 0.036, s.seed + 2.0);
    c = mix(c, inkCol, h * smoothstep(0.32, 0.82, shade) * 0.48);
    return lin(c);
  }

  // ---- ss = 4: Carved Florentine Oak Clockwork Gears & Ornithopter Wooden Spars ----
  if (s.ss > 3.5) {
    float shade = clamp(1.0 - L + 0.26 * graze, 0.0, 1.0);
    float grain = fbm2(vec2(s.t * 14.0 + s.seed, s.around * 22.0));
    vec3 woodLit = mix(parchCol * 0.96, vec3(0.86, 0.68, 0.42), 0.60) * (0.95 + 0.10 * grain);
    vec3 woodDk  = mix(inkCol, vec3(0.48, 0.29, 0.14), 0.56);
    vec3 c = mix(woodLit, woodDk, smoothstep(0.18, 0.90, shade));
    float h1 = leoHatch(s.canvas * 1.85, 0.80, 0.18, 0.040, s.seed);
    float h2 = leoHatch(s.canvas * 1.85, -0.58, 0.22, 0.034, s.seed + 4.0);
    float hMask = max(h1 * smoothstep(0.28, 0.74, shade), h2 * smoothstep(0.66, 0.94, shade) * 0.72);
    c = mix(c, inkCol, hMask * 0.70);
    c += vec3(0.98, 0.92, 0.78) * blinn(N, s.v, 28.0) * 0.10;
    return lin(c);
  }

  // ---- ss = 3: Delicate Hairline Iron-Gall Drafting Arcs, Degree Ticks & Wing Rigging ----
  if (s.ss > 2.5) {
    vec3 draftInk = mix(inkCol, parchCol * 0.55, 0.30);
    return lin(draftInk);
  }

  // ---- ss = 0,1,2: Main 3D Molecular / Biomolecular Anatomy ----
  // Luminous Florentine parchment highlights -> warm golden bistre/sanguigna midtones -> crisp left-handed quill hatching!
  float shade = clamp(1.0 - L + 0.30 * graze * graze, 0.0, 1.08);
  // Subtle Sanguigna red-chalk warmth on distinct chemical heteroatoms (keeps protein ribbons light & luminous!)
  float isHetero = smoothstep(0.16, 0.50, length(s.elem.rgb - vec3(0.32, 0.32, 0.32))) * step(0.05, s.elem.a) * 0.42;
  vec3 biaccaHi  = mix(parchCol * 1.09, vec3(0.995, 0.978, 0.925), 0.60);
  vec3 bistreMid = mix(mix(parchCol * 0.84, inkCol * 1.85, 0.30), mix(parchCol * 0.86, sangCol * 1.48, 0.42), isHetero);
  vec3 umberDk   = mix(inkCol * 1.15, bistreMid * 0.58, 0.42);

  vec3 c = mix(biaccaHi, bistreMid, smoothstep(0.22, 0.68, shade));
  c = mix(c, umberDk, smoothstep(0.72, 1.08, shade));
  c *= 0.96 + 0.07 * fbm2(s.canvas * 0.85 + s.seed);

  // Leonardo's iconic left-handed diagonal quill pen hatching (crisp fine Renaissance line density!)
  vec2 hp = s.canvas * 1.42;
  float h1 = leoHatch(hp, 0.79, 0.19, 0.040, s.seed) * smoothstep(0.22, 0.50, shade);
  float h2 = leoHatch(hp, 0.90, 0.145, 0.034, s.seed + 5.0) * smoothstep(0.54, 0.80, shade);
  float h3 = leoHatch(hp, -0.58, 0.19, 0.036, s.seed + 9.0) * smoothstep(0.78, 0.98, shade);
  float inkAmt = max(max(h1 * 0.76, h2 * 0.86), h3 * 0.80);
  vec3 strokeInk = mix(inkCol, sangCol * 0.90, isHetero * 0.55);
  c = mix(c, strokeInk, inkAmt * 0.82);

  // Crisp subtle biacca chalk heightening right on sunlit 3D crests!
  float chalkSpec = pow(clamp(dot(N, normalize(keyDir + s.v)), 0.0, 1.0), 18.0);
  c = mix(c, vec3(1.0, 0.985, 0.94), chalkSpec * 0.28 * (1.0 - inkAmt));
  return lin(c);
}`,
  // Delicate Florentine quill outline (fine antique sepia, never heavy 90s cartoon black!)
  ink: { ...baseInk, color: [0.22, 0.12, 0.06], color2: [0.36, 0.20, 0.10], width: 0.62, widthVar: 0.32, breaks: 0.05, double: 0.0, wobble: 0.48, softness: 0.28, frequency: 2.2 },
};
