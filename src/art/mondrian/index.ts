import { ArtStyle, baseInk } from '../types';

/**
 * Piet Mondrian: pure De Stijl Neoplasticist 90-degree orthogonal architecture
 * (Composition with Red, Blue, and Yellow / Broadway Boogie Woogie).
 * In Auto mode, replaces all curved ribbons with strictly 90-degree horizontal and
 * vertical black structural beams, squared primary-color blocks on every ring and hub,
 * and an asymmetrical De Stijl canvas grid behind.
 */
export const mondrianStyle: ArtStyle = {
  id: 'mondrian',
  label: 'Mondrian',
  technique: 'Pure De Stijl Neoplasticism: strictly 90-degree orthogonal Manhattan black beams, squared primary red/blue/yellow/white blocks on every ring and hub, and an asymmetrical De Stijl canvas grid.',
  mesh: 'smooth',
  painterArt: 'mondrian',
  molecule: { atomScale: 1.05, bondScale: 1.08, sphereLat: 6, sphereLon: 8, bondSegs: 4, aromaticRings: true },
  flow: { width: 0.68, thickness: 0.18, flatness: 16, smooth: 0.0, profileSegments: 4, taperEnds: false, faceCamera: true },
  palette: {
    colors: [[0.85, 0.14, 0.10], [0.08, 0.26, 0.58]],
    presets: [
      ['De Stijl Classic', '#d9241a', '#144294'],
      ['Broadway Boogie', '#f5cb1c', '#d9241a'],
      ['Composition II', '#cc1f14', '#0e2c6b'],
      ['Lozenge Study', '#1a1a1c', '#f2c629'],
    ],
  },
  art: {
    note: 'architectural neoplasticism: oversized orthogonal primary blocks and bold black De Stijl grid.',
    faceted: true,
    abstract: { kind: 'origami', intensity: 1.08 },
  },
  surfaceGLSL: /* glsl */ `
float fieldStart(float x, float unit, float salt){
  float k = floor(x / unit);
  for (int i = 0; i < 12; i++) { if (hash11(k * 1.37 + salt) < 0.62) break; k -= 1.0; }
  return k;
}
vec3 shadeSurface(Surface s){
  vec3 primRed   = uColA; // Mondrian Primary Red (or Boogie Yellow)
  vec3 primBlue  = uColB; // Mondrian Cobalt Blue
  vec3 primYel   = vec3(0.96, 0.80, 0.14);
  vec3 offWhite  = vec3(0.965, 0.958, 0.935);
  vec3 jetBlack  = vec3(0.045, 0.045, 0.05);
  float linen    = fbm2(vObjPos.xy * 18.0 + s.seed) * 0.04;

  if (s.ss > 4.5) {
    // ss = 5: Iconic Asymmetrical De Stijl Rectangular Canvas Grid Backdrop!
    vec2 uv = clamp(s.phys.xy, 0.0, 1.0);
    // Crisp asymmetrical vertical & horizontal black grid divisions (strictly 90 degrees!)
    float vx1 = 0.23, vx2 = 0.68, vx3 = 0.86;
    float hy1 = 0.22, hy2 = 0.66, hy3 = 0.84;
    float lw = 0.011;
    float isLine = step(abs(uv.x - vx1), lw) + step(abs(uv.x - vx2), lw) + step(abs(uv.x - vx3), lw)
                 + step(abs(uv.y - hy1), lw) + step(abs(uv.y - hy2), lw) + step(abs(uv.y - hy3), lw)
                 + step(uv.x, lw * 1.3) + step(1.0 - uv.x, lw * 1.3) + step(uv.y, lw * 1.3) + step(1.0 - uv.y, lw * 1.3);
    // Asymmetrical primary colour fields in classic Mondrian proportion (mostly serene white canvas!)
    vec3 col = offWhite;
    if (uv.x < vx1 && uv.y > hy2) col = primRed;
    else if (uv.x > vx2 && uv.x < vx3 && uv.y < hy1) col = primBlue;
    else if (uv.x > vx3 && uv.y > hy3) col = primYel;
    else if (uv.x < vx1 && uv.y < hy1) col = vec3(0.90, 0.90, 0.88);
    if (isLine > 0.5) col = jetBlack;
    return lin(col * (0.98 + linen));
  }
  if (s.ss > 3.5) {
    // ss = 4: Crisp squared primary-color Neoplasticist ring & hub blocks!
    float tone = s.across;
    vec3 col = tone < 0.25 ? primRed
             : (tone < 0.50 ? primBlue
             : (tone < 0.75 ? primYel : offWhite));
    // Subtle flat architectural facet distinction on block side faces
    float sideDim = abs(s.faceY) < 0.5 ? 0.86 : 1.0;
    return lin(col * sideDim * (0.98 + linen));
  }
  if (s.ss > 2.5) {
    // ss = 3: Pure jet-black 90-degree De Stijl structural beams & square frames!
    return lin(jetBlack);
  }

  // Fallback for non-Auto forms (Flow, Blob, Ball & Stick, Sticks, Spacefill): crisp orthogonal grid shader!
  float unit = 4.6, barW = 0.62;
  vec2 p = s.canvas;
  float sx = fieldStart(p.x, unit, s.seed + 3.0), sy = fieldStart(p.y, unit, s.seed + 71.0);
  float kx = floor(p.x / unit), ky = floor(p.y / unit);
  float onX = step(fract(p.x / unit) * unit, barW) * step(hash11(kx * 1.37 + s.seed + 3.0), 0.62);
  float onY = step(fract(p.y / unit) * unit, barW) * step(hash11(ky * 1.37 + s.seed + 71.0), 0.62);
  float h = hash12(vec2(sx, sy) * 1.31 + s.seed * 1.7);
  vec3 c = h < 0.50 ? offWhite : (h < 0.70 ? primRed : (h < 0.84 ? primBlue : (h < 0.96 ? primYel : jetBlack)));
  if (onX + onY > 0.5) c = jetBlack;
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.03, 0.03, 0.03], color2: [0.03, 0.03, 0.03], width: 1.35, widthVar: 0, softness: 0.25, crease: 0 },
};
