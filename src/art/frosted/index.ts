import { ArtStyle, baseInk } from '../types';

/**
 * Frozen Ice — Pixar-grade 3D glacial ice sculpture (replacing the old orange blob!):
 * Sculpted translucent glacier-cyan ice body, 34+ ribbed hanging glacial icicles dripping
 * downward from undersides, sharp hexagonal hoarfrost crystal crowns on upper ridges, and
 * 14 intricate 6-pointed 3D dendritic snowflakes floating in the winter air!
 */
export const frostedStyle: ArtStyle = {
  id: 'frosted',
  label: 'Frozen Ice',
  category: 'sculptural',
  technique: 'Pixar-grade 3D glacial ice sculpture: translucent glacier-cyan ice body with internal fracture depth, ribbed hanging icicles, hexagonal hoarfrost crystal crowns and floating 6-pointed 3D snowflakes.',
  mesh: 'ice',
  ice: { icicles: 34, snowflakes: 14, frostSpikes: 26, growth: 1.08 },
  wax: { density: 0.85, clear: 0.78, layers: 0.35, frost: 0.25, behind: 0.42, soft: 1.4, gloss: 0.75 },
  palette: {
    colors: [[0.20, 0.68, 0.94], [0.84, 0.96, 1.00]],
    presets: [
      ['Glacier Blue', '#33adf0', '#d6f5ff'],
      ['Arctic Aurora', '#2bd4bd', '#a89cff'],
      ['Diamond Frost', '#7dbbe6', '#f2fbff'],
      ['Rose Quartz Ice', '#d978b8', '#ffe8f5'],
      ['Midnight Glacier', '#1b47a8', '#8ce0ff'],
      ['Mint Cryo', '#38c7a3', '#dcfaf2'],
    ],
  },
  art: {
    note: 'deep winter blizzard: towering glacial icicles, bristling frost crowns and swirling giant snowflakes.',
    ice: { icicles: 48, snowflakes: 20, frostSpikes: 38, growth: 1.32 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 glacierDeep = lin(uColA);
  vec3 frostBright = lin(uColB);
  vec3 pureSnow    = lin(vec3(0.97, 0.99, 1.00));

  vec3 Ldir = normalize(KEY);
  float L = clamp((dot(s.n, Ldir) + 0.45) / 1.45, 0.0, 1.0);
  float rimL = clamp((dot(s.n, normalize(vec3(0.65, 0.40, -0.65))) + 0.3) / 1.3, 0.0, 1.0);
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.1);
  float spec = blinn(s.n, s.v, 96.0);
  float ao = clamp(s.phys.x, 0.0, 1.0);
  float uVal = clamp(s.run.x, 0.0, 1.0);

  // Subtle 3D triplanar internal glacial cracks & sparkling frost micro-glitter!
  vec3 wp = vObjPos * 2.8 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float f1 = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float crack = 1.0 - smoothstep(0.02, 0.09, abs(f1 - 0.50));
  float sparkle = pow(vnoise2(vObjPos.xy * 18.0 + vObjPos.z * 14.0 + s.seed), 6.0) * smoothstep(0.3, 0.9, L);

  vec3 c;
  if (s.ss > 2.5) {
    // ss = 3: Sharp hexagonal hoarfrost crystal crowns bristling on top crests!
    vec3 col = mix(glacierDeep * 0.88, frostBright, 0.35 + 0.65 * uVal);
    c = col * (0.54 + 0.58 * L + 0.18 * rimL);
    c = mix(c, pureSnow, fres * 0.65);
    c += pureSnow * spec * 0.95;
  } else if (s.ss > 1.5) {
    // ss = 2: Intricate 6-pointed 3D dendritic snowflakes (crisp glacier-blue & sparkling frost contrast on white paper!)
    vec3 col = mix(glacierDeep * 0.92, frostBright, 0.38 + 0.42 * fres);
    c = col * (0.58 + 0.48 * L) + pureSnow * (spec * 0.85 + sparkle * 0.9);
  } else if (s.ss > 0.5) {
    // ss = 1: Ribbed hanging glacial icicles (rich cyan base -> crystal-clear glowing tip!)
    vec3 col = mix(glacierDeep * 0.82, frostBright, 0.28 + 0.72 * pow(uVal, 0.8));
    c = col * (0.50 + 0.62 * L + 0.22 * rimL);
    c = mix(c, pureSnow, fres * 0.68);
    c += pureSnow * spec * 1.1;
  } else {
    // ss = 0: Sculpted translucent glacier ice body with deep sapphire core, white internal cracks & frosted rime top!
    vec3 deepCore = glacierDeep * glacierDeep * vec3(0.45, 0.72, 1.15);
    vec3 col = mix(glacierDeep, deepCore, smoothstep(0.15, 0.78, ao) * 0.75);
    // Internal frozen fracture veins catching bright glacial cyan-white light
    col = mix(col, frostBright * 1.12, crack * 0.55);
    // Soft powdery snow/frost dusting on upward-facing surfaces
    float snowCap = smoothstep(0.42, 0.86, s.on.y) * smoothstep(0.32, 0.72, f1);
    col = mix(col, pureSnow, snowCap * 0.52);
    c = col * (0.48 + 0.64 * L + 0.18 * rimL);
    c = mix(c, mix(frostBright, pureSnow, 0.65), fres * 0.68);
    c += pureSnow * (spec * 0.82 + sparkle * 0.85);
  }
  return c;
}`,
  ink: { ...baseInk, color: [0.16, 0.42, 0.66], color2: [0.24, 0.54, 0.78], width: 0.55, opacity: 0.28, softness: 0.7 },
};
