import { ArtStyle, baseInk } from '../types';

/**
 * Čičmany Folk Architecture & Geometric Ornament (Čičmiansky ornament — UNESCO Slovak heritage).
 *
 * Authentic white lime-painted geometric symbols on warm dark roasted-spruce log timber (drevenice),
 * plus Čičmany Ink (black on white), Modrotlač (Slovak indigo blueprint), and Výšivka embroidery
 * presets: 3D sculpted ram's-horn diamond medallions, diagonal notched cross-stars with tucked
 * square-spiral hooks, curling ram's-horn gable finials, and razor-sharp analytical SDF repeating
 * zig-zag, heart, arrow, chevron & triple-bar bands along every timber beam.
 */
export const cicmanyStyle: ArtStyle = {
  id: 'cicmany',
  label: 'Čičmany',
  category: 'sculptural',
  technique: 'Authentic Slovak Čičmany folk ornament: warm smoked-spruce timber beams painted with bold lime-white zig-zags, hearts, arrows, chevrons & triple bars, topped with 3D sculpted ram-horn diamond medallions, notched diagonal cross-stars and square-spiral hooks.',
  mesh: 'cicmany',
  cicmany: { density: 1.0 },
  palette: {
    colors: [[0.19, 0.13, 0.09], [0.98, 0.96, 0.92]],
    presets: [
      ['Drevenica', '#302117', '#faf6ec'],
      ['Čičmany Ink', '#f7f6f2', '#141414'],
      ['Modrotlač', '#162d61', '#f5f4ee'],
      ['Výšivka Red', '#f6f2e8', '#b52020'],
      ['Zlatá Výšivka', '#211c18', '#e3b436'],
    ],
  },
  art: {
    note: 'ceremonial Čičmany gable: extra-dense sculpted diamond medallions, cross-stars and intricate folk bands.',
    cicmany: { density: 1.35 },
  },
  surfaceGLSL: /* glsl */ `
float sdSeg2(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

// Analytical SDF mask (0..1) of bold authentic Čičmany horizontal painted bands across (uArc, v in 0..1)
float cicmanyBand(float uArc, float v, float kind){
  if (v < 0.0) return 0.0;
  float aa = max(0.014, fwidth(v) * 1.10);
  float d = 1.0;

  // 1. Bold crisp mountain zig-zag sawtooth borders (v ~ 0.11 and v ~ 0.89)
  float zu = fract(uArc * 1.9);
  float tri = abs(zu * 2.0 - 1.0);
  float zTop = abs(v - (0.08 + 0.068 * tri));
  float zBot = abs(v - (0.92 - 0.068 * tri));
  d = min(d, min(zTop, zBot) - 0.022);

  // 2. Crisp polka-dot framing rows tucked inside the zig-zags (v ~ 0.215 and v ~ 0.785)
  vec2 dpTop = vec2(fract(uArc * 1.9 + 0.5) - 0.5, (v - 0.215) * 2.0);
  vec2 dpBot = vec2(fract(uArc * 1.9 + 0.5) - 0.5, (v - 0.785) * 2.0);
  d = min(d, min(length(dpTop), length(dpBot)) - 0.095);

  // 3. Bold central Čičmany motif band (v in 0.27 .. 0.73) cycling across 4 iconic heritage bands!
  float k = mod(floor(kind + 0.5), 4.0);
  if (k < 0.5) {
    // Pattern 0: Repeating angular Čičmany hearts (srdiečka — Row 6 of reference!)
    vec2 q = vec2((fract(uArc * 1.25) - 0.5) * 2.0, (v - 0.5) * 2.4);
    vec2 qa = vec2(abs(q.x), q.y);
    float h1 = sdSeg2(qa, vec2(0.0, -0.46), vec2(0.62, 0.14));
    float h2 = sdSeg2(qa, vec2(0.62, 0.14), vec2(0.34, 0.46));
    float h3 = sdSeg2(qa, vec2(0.34, 0.46), vec2(0.0, 0.14));
    float h4 = sdSeg2(qa, vec2(0.0, -0.20), vec2(0.32, 0.10));
    float h5 = sdSeg2(qa, vec2(0.32, 0.10), vec2(0.16, 0.24));
    float h6 = sdSeg2(qa, vec2(0.16, 0.24), vec2(0.0, 0.05));
    float heart = min(min(h1, min(h2, h3)), min(h4, min(h5, h6)));
    d = min(d, heart - 0.072);
  } else if (k < 1.5) {
    // Pattern 1: Repeating directional arrow chain (→ → → — Row 7 of reference!)
    vec2 q = vec2((fract(uArc * 1.35) - 0.5) * 2.0, (v - 0.5) * 2.4);
    float shaft = sdSeg2(q, vec2(-0.58, 0.0), vec2(0.54, 0.0));
    float head1 = sdSeg2(q, vec2(0.08, 0.38), vec2(0.56, 0.0));
    float head2 = sdSeg2(q, vec2(0.08, -0.38), vec2(0.56, 0.0));
    d = min(d, min(shaft, min(head1, head2)) - 0.082);
  } else if (k < 2.5) {
    // Pattern 2: Double-chevron V-wave + center dot + triple tally bars (| | | — Row 3!)
    vec2 q = vec2((fract(uArc * 1.25) - 0.5) * 2.0, (v - 0.5) * 2.4);
    vec2 qa = vec2(abs(q.x), q.y);
    float v1 = sdSeg2(qa, vec2(0.0, -0.38), vec2(0.60, 0.26));
    float v2 = sdSeg2(qa, vec2(0.0, -0.10), vec2(0.38, 0.30));
    float cdot = length(q - vec2(0.0, 0.28)) - 0.11;
    // Triple vertical tally ticks flanking each chevron cell!
    float bar1 = sdSeg2(qa, vec2(0.84, -0.28), vec2(0.84, 0.28));
    d = min(d, min(min(min(v1, v2), bar1) - 0.068, cdot));
  } else {
    // Pattern 3: Repeating mini Čičmany lozenge diamonds (◇) with centered X & corner dots!
    vec2 q = vec2((fract(uArc * 1.2) - 0.5) * 2.0, (v - 0.5) * 2.4);
    vec2 qa = vec2(abs(q.x), abs(q.y));
    float dia = sdSeg2(qa, vec2(0.0, 0.46), vec2(0.58, 0.0));
    float xcr = sdSeg2(qa, vec2(0.0, 0.0), vec2(0.22, 0.20));
    float sdot = length(qa - vec2(0.78, 0.0)) - 0.11;
    d = min(d, min(min(dia, xcr) - 0.068, sdot));
  }

  return 1.0 - smoothstep(-aa, aa, d);
}

vec3 shadeSurface(Surface s){
  vec3 baseCol   = lin(uColA); // Warm roasted-spruce Čičmany timber (or white linen in Čičmany Ink preset!)
  vec3 motifCol  = lin(uColB); // Crisp lime-white chalk (or black ink / crimson / gold!)

  vec3 Ldir   = normalize(KEY);
  vec3 rimDir = normalize(vec3(0.55, 0.46, -0.68));
  float ndl   = dot(s.n, Ldir);
  float diff  = clamp((ndl + 0.42) / 1.42, 0.0, 1.0);
  float rimL  = clamp((dot(s.n, rimDir) + 0.24) / 1.24, 0.0, 1.0);
  float fres  = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.5);
  float ao    = clamp(s.phys.x, 0.0, 1.0);
  float uArc  = s.run.x;
  float vVal  = s.across;

  // Authentic hand-hewn spruce timber wood grain & matte chalky lime-paint texture
  float woodGrain = fbm2(vec2(uArc * 1.6 + s.seed, vVal * 16.0 + s.seed * 0.5));
  float chalkTex  = vnoise2(vObjPos.xy * 18.0 + vObjPos.z * 11.0);

  float baseLum = dot(baseCol, vec3(0.299, 0.587, 0.114));
  vec3 surfaceBase = mix(
    baseCol * (0.76 + 0.52 * woodGrain),
    baseCol * (0.95 + 0.08 * chalkTex),
    smoothstep(0.25, 0.65, baseLum)
  );
  vec3 surfaceMotif = motifCol * (0.94 + 0.10 * chalkTex);

  vec3 col;
  if (s.ss > 2.5 || (s.ss > 0.5 && s.ss < 1.5)) {
    // ss = 1 (3D raised lime-white relief bars/scrolls/crosses) & ss = 3 (raised pearl dots)
    col = surfaceMotif;
    vec3 c = col * (0.50 + 0.64 * diff + 0.16 * rimL) * (1.0 - 0.20 * ao);
    c += vec3(1.0, 0.99, 0.96) * blinn(s.n, s.v, 24.0) * 0.10;
    return c;
  } else if (s.ss > 1.5) {
    // ss = 2: Beveled warm timber backing plaques & finial framing flanges!
    col = surfaceBase;
  } else {
    // ss = 0: Timber log beam faces painted with bold analytical SDF Čičmany bands!
    float bandMask = cicmanyBand(uArc, vVal, s.phys.y);
    if (vVal >= 0.0 && vVal <= 1.0 && abs(s.phys.y) < 4.5 && s.run.y > 0.5) {
      col = mix(surfaceBase, surfaceMotif, bandMask * 0.97);
    } else {
      float pMask = cicmanyBand(vObjPos.x * 1.3 + vObjPos.z * 0.5, fract(vObjPos.y * 0.65), floor(mod(vObjPos.y * 0.65, 4.0)));
      col = mix(surfaceBase, surfaceMotif, pMask * 0.95);
    }
  }

  vec3 c = col * (0.42 + 0.72 * diff + 0.14 * rimL) * (1.0 - 0.38 * ao);
  c = mix(c, col * 1.16, fres * 0.14);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.10, 0.07, 0.05],
    color2: [0.18, 0.14, 0.11],
    width: 0.72,
    widthVar: 0.22,
    crease: 0.36,
    opacity: 0.54,
    softness: 0.65,
  },
};
