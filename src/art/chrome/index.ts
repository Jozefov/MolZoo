import { ArtStyle, baseInk } from '../types';

/**
 * Liquid Chrome — coalescing mercury / mirror-metal sculpture in a bright Apple-keynote softbox studio.
 */
export const chromeStyle: ArtStyle = {
  id: 'chrome',
  label: 'Liquid Chrome',
  category: 'sculptural',
  technique: 'Liquid mercury sculpture: flowing coalesced metal blobs reflecting curved studio softboxes, dark horizon bands and subtle prismatic rim dispersion.',
  mesh: 'surface',
  palette: {
    colors: [[0.92, 0.95, 1.0], [0.96, 0.92, 0.98]],
    presets: [
      ['Pure Silver', '#ebf2ff', '#f5ebfa'],
      ['Rose Gold', '#ffd6cc', '#f0a69e'],
      ['24k Gold', '#ffe599', '#f5b841'],
      ['Titanium Blue', '#b3d4ff', '#6b9ce8'],
      ['Emerald Chrome', '#b8f2d8', '#4ab88c'],
    ],
  },
  surface: { sigma: 0.78, iso: 0.29, spacing: 0.19, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.22, irregular: 0.36, softProbe: true },
  art: {
    note: 'liquid T-1000 splash: elongated coalescing droplets and organic mercury ripples.',
    stretch: 1.18,
    surface: { sigma: 0.70, iso: 0.24, spacing: 0.19, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.45, irregular: 0.65, budding: 0.42, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 studioEnv(vec3 r){
  // Bright minimalist architectural photo studio: crisp ceiling softboxes, dark mid-horizon band, warm white sweep floor
  float y = r.y;
  vec3 floorC = lin(vec3(0.84, 0.83, 0.86));
  vec3 horizDark = lin(vec3(0.08, 0.09, 0.12));
  vec3 midWall = lin(vec3(0.56, 0.60, 0.68));
  vec3 skyTop = lin(vec3(0.95, 0.96, 0.99));

  vec3 env = mix(floorC, horizDark, sstep(-0.28, -0.02, y));
  env = mix(env, midWall, sstep(0.02, 0.24, y));
  env = mix(env, skyTop, sstep(0.26, 0.68, y));

  // Signature overhead strip lights & side softbox windows
  float keyBox = sstep(-0.85, -0.58, r.x) * (1.0 - sstep(-0.18, 0.08, r.x)) * sstep(0.18, 0.38, y) * (1.0 - sstep(0.74, 0.92, y));
  float rightStrip = sstep(0.38, 0.46, r.x) * (1.0 - sstep(0.62, 0.70, r.x)) * sstep(-0.45, -0.25, y) * (1.0 - sstep(0.65, 0.85, y));
  float backRim = sstep(-0.22, -0.14, y) * (1.0 - sstep(-0.08, 0.0, y)) * (0.4 + 0.6 * abs(r.x));
  env += vec3(1.15, 1.16, 1.20) * keyBox * 0.95;
  env += vec3(0.95, 0.98, 1.05) * rightStrip * 0.85;
  env += vec3(0.42, 0.46, 0.56) * backRim;
  return env;
}
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y;
  // Subtle organic liquid ripple perturbation on the normal
  vec2 rp = s.canvas * 0.8 + s.seed;
  float rx = fbm2(rp) - 0.5, ry = fbm2(rp + 13.7) - 0.5;
  vec3 n = normalize(s.n + (s.tangent * rx + s.bin * ry) * 0.08);
  vec3 r = reflect(-s.v, n);

  // Subtle chromatic dispersion across R/G/B reflection angles for hyper-real liquid silver/titanium
  vec3 envR = studioEnv(normalize(r + vec3(0.022, 0.01, 0.0)));
  vec3 envG = studioEnv(r);
  vec3 envB = studioEnv(normalize(r - vec3(0.022, 0.01, 0.0)));
  vec3 env = vec3(envR.r, envG.g, envB.b);

  // Deep reflective self-occlusion in tight crevices (darkens reflections inside pockets)
  float ao = clamp(0.45 * sstep(0.10, 0.72, near) + 0.55 * sstep(0.08, 0.60, far), 0.0, 1.0);
  env *= 1.0 - 0.58 * ao;

  // Grazing Fresnel: bright silver-white rim with faint iridescent sky tint
  float fres = pow(1.0 - clamp(dot(n, s.v), 0.0, 1.0), 3.0);
  vec3 tint = s.ss > 1.5 ? lin(uColB) : lin(uColA);
  vec3 c = env * tint;
  c = mix(c, lin(mix(uColA, vec3(1.0), 0.35)), fres * 0.45);
  c += vec3(1.1) * blinn(n, s.v, 220.0) * 0.55;
  return c;
}`,
  ink: { ...baseInk, color: [0.12, 0.14, 0.18], color2: [0.22, 0.24, 0.30], width: 0.75, opacity: 0.45, softness: 0.7 },
};
