import { ArtStyle, baseInk } from '../types';

/**
 * Silky Plush Fur — Cinema4D / Pixar-grade ultra-fine velvety fur coat:
 * 18,500+ hair-thin curved 3D strands radiating off continuous sinuous molecular tubes
 * with Kajiya-Kay anisotropic hair sheen, soft velvet root depth, and luminous backlit tips.
 */
export const velvetStyle: ArtStyle = {
  id: 'velvet',
  label: 'Plush Fur',
  category: 'sculptural',
  technique: 'Cinema4D-grade silky plush fur: 18,500+ hair-thin curved 3D fibers radiating off continuous flowing molecular tubes with Kajiya-Kay sheen and luminous backlit tips.',
  mesh: 'fur',
  fur: { strands: 18500, length: 0.62, thickness: 0.036, flow: 0.42, clump: 0.22, coreKind: 'rope' },
  palette: {
    colors: [[0.58, 0.78, 0.18], [0.95, 0.96, 0.56]],
    presets: [
      ['Chartreuse Velvet', '#94c72e', '#f2f58f'],
      ['Sulley Cyan & Plum', '#2ea8c7', '#8f52bf'],
      ['Blush Mohair', '#f279a8', '#ffd9e8'],
      ['Tangerine Plush', '#f26a2e', '#ffe08a'],
      ['Lavender Cloud', '#7b68ee', '#dcd6ff'],
      ['Snow Fox', '#c8d4e0', '#ffffff'],
    ],
  },
  art: {
    note: 'lush long-haired shag fur: extra-long silky strands flowing softly around sculptural curves.',
    fur: { strands: 21500, length: 0.94, thickness: 0.042, flow: 0.56, clump: 0.30, coreKind: 'rope' },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 colA = lin(uColA);
  vec3 colB = lin(uColB);

  float h = clamp(s.run.x, 0.0, 1.0); // 0 = plush undercoat root, 1 = sunlit silky hair tip!
  float strandVar = hash11(s.run.y * 0.73 + s.seed);
  // Subtle velvety tone shift between primary fur coat and sunlit secondary tint
  float mixTone = clamp(0.18 + 0.45 * s.phys.w + 0.16 * strandVar, 0.0, 1.0);
  vec3 baseFur = mix(colA, colB, mixTone * 0.55);
  vec3 tipGlow = mix(colB * 1.28, vec3(1.0, 0.99, 0.94), 0.36);

  // Soft velvet root-to-tip gradient (rich shadowed velvet core -> creamy luminous hair tips!)
  vec3 furCol = mix(baseFur * 0.32, mix(baseFur, tipGlow, 0.68), pow(h, 0.72));

  // Kajiya-Kay hair diffuse + warm wrap lighting so fur never turns muddy dark
  vec3 T = normalize(s.tangent);
  vec3 Ldir = normalize(KEY);
  float tDotL = dot(T, Ldir);
  float sinTL = sqrt(max(0.0, 1.0 - tDotL * tDotL));
  float wrapN = clamp((dot(s.n, Ldir) + 0.65) / 1.65, 0.0, 1.0);
  float diff = mix(wrapN, sinTL, 0.42 * h);

  // Soft silky Kajiya-Kay anisotropic hair highlight band
  vec3 H = normalize(Ldir + s.v);
  float tDotH = dot(T, H);
  float sinTH = sqrt(max(0.0, 1.0 - tDotH * tDotH));
  float kajiyaSpec = pow(sinTH, 22.0) * 0.38 * smoothstep(0.18, 0.92, h);

  // Silky backlit rim translucency (the signature luminous fuzz halo of Cinema4D plush!)
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 1.9);
  float backRim = fres * (0.35 + 0.65 * h);

  vec3 c = furCol * (0.38 + 0.76 * diff);
  c += mix(baseFur, tipGlow, 0.75) * kajiyaSpec;
  c = mix(c, tipGlow, backRim * 0.66);
  // Subtle micro-strand sheen variation
  c *= 0.92 + 0.16 * strandVar;
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.24, 0.06], color2: [0.22, 0.30, 0.08], width: 0.28, opacity: 0.0, softness: 1.0 },
};
