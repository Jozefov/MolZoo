import { ArtStyle, baseInk } from '../types';

/**
 * Egon Schiele: expressive Viennese charcoal & watercolour (Self-Portrait with Physalis, Autumn Trees).
 * In Auto mode, slashes angular overshot charcoal searching lines, misregistered raw gouache shards,
 * and iconic flame-orange Physalis lantern pods across the molecular form.
 */
export const schieleStyle: ArtStyle = {
  id: 'schiele',
  label: 'Schiele',
  technique: 'Expressive Viennese charcoal & watercolour: jagged overshot searching contours, misregistered raw ochre/sienna/sage gouache planes, wet-edge washes, and Physalis lantern pods.',
  mesh: 'smooth',
  painterArt: 'schiele',
  molecule: { atomScale: 0.92, bondScale: 0.84, aromaticRings: true },
  flow: { width: 0.54, thickness: 0.11, flatness: 12, smooth: 0.12, flare: 0.42, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[0.82, 0.38, 0.15], [0.46, 0.54, 0.36]],
    presets: [
      ['Self-Portrait', '#d16126', '#758a5c'],
      ['Physalis', '#db421c', '#546148'],
      ['Autumn Ochre', '#c98826', '#5e4c59'],
      ['Vienna Charcoal', '#9e4b2b', '#6c7368'],
    ],
  },
  art: {
    note: 'gaunt and angular: elongated skeletal contours with dense searching charcoal overshoots.',
    stretch: 1.28,
    faceted: true,
    abstract: { kind: 'origami', intensity: 0.92 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 siennaCol = uColA; // Raw terracotta / burnt sienna / cadmium ochre
  vec3 sageCol   = uColB; // Bruised Viennese sage-olive / muted violet
  float X = s.phys.x, Y = s.phys.y;
  float L = halfLambert(s.n);
  float graze = 1.0 - abs(dot(s.n, s.v));
  vec3 paper   = vec3(0.975, 0.955, 0.91);
  vec3 charcoal = vec3(0.14, 0.10, 0.08);
  float tooth = fbm2(vObjPos.xy * 18.0 + s.seed);

  if (s.ss > 4.5) {
    // ss = 5: Iconic Schiele Physalis (Chinese Lantern) flame-orange angular calyx pods!
    vec3 lanternHi = vec3(0.96, 0.38, 0.08);
    vec3 lanternDk = vec3(0.68, 0.14, 0.06);
    float vein = 1.0 - smoothstep(0.03, 0.12, abs(fract(s.phys.y * 4.0) - 0.5));
    vec3 c = mix(lanternDk, lanternHi, 0.32 + 0.58 * L + 0.16 * tooth);
    c = mix(c, charcoal, vein * 0.45);
    return lin(c);
  }
  if (s.ss > 3.5) {
    // ss = 4: Off-register torn angular watercolour & chalky gouache pigment planes!
    float tone = s.across;
    float edge = max(abs(s.phys.x - 0.5), abs(s.phys.y - 0.5)) * 2.0;
    float wetRim = smoothstep(0.74, 0.96, edge);
    float wash = fbm2(vObjPos.xy * 4.5 + s.seed + tone * 7.0);
    vec3 pig = tone < 0.32 ? siennaCol
             : (tone < 0.58 ? vec3(0.92, 0.74, 0.30)
             : (tone < 0.80 ? sageCol : vec3(0.96, 0.94, 0.88)));
    vec3 c = mix(paper, pig, clamp(0.42 + 0.52 * wash, 0.15, 0.94));
    c = mix(c, pig * 0.65, wetRim * 0.55); // authentic dried watercolour wet-edge bloom!
    c *= 0.92 + 0.12 * tooth;
    return lin(c);
  }
  if (s.ss > 2.5) {
    // ss = 3: Raw Viennese dry-brush charcoal / black-chalk searching contours
    vec3 c = mix(charcoal, paper, smoothstep(0.65, 0.95, tooth) * 0.32);
    return lin(c);
  }

  // Main angular molecular ribbons: raw cotton paper with bruised translucent washes & dark turning edges!
  if (abs(s.faceY) < 0.42) return lin(mix(charcoal, siennaCol * 0.5, 0.25));
  float patch_ = fbm2(vec2(X * 0.18, Y * 0.85) + s.seed * 1.7);
  float cover = smoothstep(0.36, 0.70, patch_);
  float wetEdge = 1.0 - smoothstep(0.0, 0.10, abs(patch_ - 0.38));
  float v = clamp(0.12 + 1.05 * pow(graze, 1.1) + 0.42 * (1.0 - L) + (tooth - 0.5) * 0.25, 0.0, 1.0);
  vec3 pig = s.ss > 1.5
    ? mix(sageCol * 1.15, sageCol * 0.55, v)
    : mix(vec3(0.94, 0.78, 0.38), mix(siennaCol, vec3(0.32, 0.15, 0.08), smoothstep(0.55, 0.95, v)), smoothstep(0.15, 0.75, v));
  float alpha = max(cover * (0.45 + 0.55 * v), smoothstep(0.58, 0.88, v) * 0.92);
  vec3 c = mix(paper, pig, alpha);
  c = mix(c, pig * 0.72, wetEdge * 0.75);
  // Nervous dry-brush sepia hatching in deepest shadow turns
  float hl = abs(fract(X * 1.8 + Y * 0.6 + tooth * 0.8) - 0.5);
  c = mix(c, charcoal, (1.0 - smoothstep(0.02, 0.06, hl)) * smoothstep(0.68, 0.92, v) * 0.58);
  return lin(c);
}`,
  ink: {
    ...baseInk,
    color: [0.14, 0.10, 0.08],
    color2: [0.28, 0.14, 0.08],
    width: 0.78,
    widthVar: 0.65,
    breaks: 0.14,
    double: 0.85,
    wobble: 2.0,
    misregister: [1.3, -0.9],
    pooling: 0.12,
    softness: 0.28,
    frequency: 2.4,
  },
};
