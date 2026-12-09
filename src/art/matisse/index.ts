import { ArtStyle, baseInk } from '../types';

/**
 * Henri Matisse: Papier Découpé gouache cut-outs (Jazz, Icarus, The Snail, The Parakeet and the Mermaid).
 * In Auto mode, surrounds the molecule with scissors-cut organic multi-lobed coral/botanical fronds,
 * joyful asymmetric 5-point Icarus paper stars, and sunlit hand-pasted gouache collage blocks.
 */
export const matisseStyle: ArtStyle = {
  id: 'matisse',
  label: 'Matisse',
  technique: 'Papier découpé gouache cut-outs: scissors-cut multi-lobed botanical coral fronds, asymmetric Icarus paper stars, sunlit Mediterranean gouache collage blocks, and crisp white paper separation.',
  mesh: 'smooth',
  painterArt: 'matisse',
  molecule: { atomScale: 1.15, bondScale: 1.12, aromaticRings: true },
  flow: { width: 0.86, thickness: 0.12, flatness: 14, smooth: 0.34, flare: 0.52, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[0.09, 0.34, 0.78], [0.95, 0.36, 0.10]],
    presets: [
      ['Jazz Cut-Outs', '#1757c7', '#f25c1a'],
      ['The Parakeet', '#148c54', '#1954c4'],
      ['Icarus Night', '#143ba3', '#ffd11a'],
      ['The Snail', '#e63b1e', '#249c48'],
      ['Blue Nude', '#1768d1', '#f7b924'],
    ],
  },
  art: {
    note: 'papier découpé: bold irregular scissors-cut gouache slabs and organic totems.',
    abstract: { kind: 'totem', intensity: 1.18 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 cobalt  = uColA; // Iconic Matisse Ultramarine / Cerulean / Emerald gouache
  vec3 coral   = uColB; // Sunlit Mediterranean Coral / Vermilion / Canary gouache
  vec3 emerald = vec3(0.09, 0.58, 0.36);
  vec3 canary  = vec3(0.98, 0.80, 0.12);
  vec3 magenta = vec3(0.86, 0.14, 0.44);
  vec3 charcoal = vec3(0.08, 0.08, 0.10);

  // Subtle hand-brushed opaque gouache paper texture (flat Mediterranean colour, zero glossy 3D shading!)
  float brush = fbm2(vec2(vObjPos.x * 2.2 + s.seed, vObjPos.y * 8.5));
  float tooth = fbm2(vObjPos.xy * 14.0 + s.seed * 1.7);
  float gouacheTex = 0.94 + 0.08 * brush + 0.04 * (tooth - 0.5);

  if (s.ss > 4.5) {
    // ss = 5: Sunlit Matisse "The Snail / Jazz" hand-pasted irregular gouache collage paper blocks behind!
    float tone = s.across;
    vec3 panel = tone < 0.20 ? mix(cobalt, vec3(0.94, 0.92, 0.86), 0.25)
               : (tone < 0.40 ? mix(coral, vec3(0.98, 0.92, 0.82), 0.22)
               : (tone < 0.60 ? mix(emerald, vec3(0.92, 0.96, 0.88), 0.25)
               : (tone < 0.80 ? mix(canary, vec3(0.99, 0.96, 0.85), 0.18)
                              : mix(magenta, vec3(0.96, 0.86, 0.90), 0.28))));
    return lin(panel * gouacheTex);
  }
  if (s.ss > 3.5) {
    // ss = 4: Joyful floating Matisse "Icarus / Jazz" 5-point scissors-cut paper stars!
    float tone = s.across;
    vec3 starCol = tone < 0.30 ? canary
                 : (tone < 0.60 ? coral
                 : (tone < 0.82 ? vec3(0.99, 0.98, 0.95) : magenta));
    return lin(starCol * gouacheTex);
  }
  if (s.ss > 2.5) {
    // ss = 3: Iconic Matisse scissors-cut multi-lobed coral/botanical gouache fronds!
    float tone = s.across;
    vec3 frondCol = tone < 0.22 ? cobalt
                  : (tone < 0.44 ? emerald
                  : (tone < 0.66 ? coral
                  : (tone < 0.84 ? magenta : canary)));
    return lin(frondCol * gouacheTex);
  }

  // Main molecular cut-out shapes: bold flat Cobalt & vibrant contrasting Mediterranean gouache sheets!
  float X = s.phys.x;
  vec3 front = cobalt;
  vec3 back  = cobalt * 0.58;
  vec3 c = s.faceY >= -0.5 ? front : back;
  float piece = mix(floor(X / 14.0 + hash11(s.chain * 2.7 + s.seed) * 5.0), s.run.y, step(0.5, s.run.y));
  float ph = hash11(piece * 3.7 + s.chain * 1.9 + s.seed);
  vec3 sheet = ph < 0.30 ? coral
             : (ph < 0.52 ? emerald
             : (ph < 0.72 ? canary
             : (ph < 0.90 ? magenta : charcoal)));
  if (s.ss < 0.5) c = s.faceY >= -0.5 ? sheet : sheet * 0.74;
  return lin(c * gouacheTex);
}`,
  ink: { ...baseInk, color: [1, 1, 1], color2: [1, 1, 1], width: 1.85, opacity: 1, widthVar: 0.25, wobble: 0.55, breaks: 0, dissolve: 0.06, dissolveWidth: 1.2, softness: 0.35, frequency: 2.0 },
};
