import { ArtStyle, baseInk } from '../types';

/**
 * Plasticine / Stop-Motion Clay — chunky hand-squished modeling clay lumps with
 * procedural sculpted thumbprint / fingerprint ridges and playful matte pigments.
 */
export const clayStyle: ArtStyle = {
  id: 'clay',
  label: 'Clay',
  category: 'sculptural',
  technique: 'Stop-motion modeling clay: hand-squished irregular plasticine blobs in bold primary colours with sculpted fingerprint ridges and soft matte studio light.',
  mesh: 'surface',
  palette: {
    colors: [[0.92, 0.32, 0.28], [0.24, 0.54, 0.88]],
    presets: [
      ['Primary Play-Doh', '#eb5247', '#3d8ae0'],
      ['Terracotta & Sage', '#cf6543', '#5c9169'],
      ['Pastel Clay', '#f28ca0', '#7ab5e8'],
      ['Sunset Ochre', '#e88b35', '#7c4da8'],
      ['Berry & Mint', '#d9487b', '#4eb88e'],
    ],
  },
  surface: { sigma: 0.78, iso: 0.26, spacing: 0.20, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.28, irregular: 0.52, budding: 0.32, softProbe: true },
  art: {
    note: 'squished Play-Doh creature: chunky asymmetric hand-molded lumps and playful bulging blobs.',
    surface: { sigma: 0.92, iso: 0.24, spacing: 0.22, maxPoints: 2.2e6, bondBridges: true, swellHetero: 1.48, irregular: 0.78, budding: 0.55, softProbe: true },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  float near = s.phys.x, far = s.phys.y;
  // Vibrant stop-motion plasticine clay sticks (coral-red, butter-yellow, cobalt, pistachio)
  vec3 red = uColA;
  vec3 yellow = mix(vec3(0.98, 0.80, 0.24), uColA, 0.18);
  vec3 blue = uColB;
  vec3 green = mix(vec3(0.42, 0.78, 0.50), uColB, 0.22);

  // Smoothly marbled plasticine clay blending where coloured lumps are pressed together
  float ringW = clamp(s.across, 0.0, 1.0);
  float hetW = clamp(s.phys.w, 0.0, 1.0);
  float chainW = max(0.0, 1.0 - ringW - hetW);
  float wSum = max(1e-4, hetW + ringW + chainW);
  // Crisp-yet-organic pressed-clay seam (slightly sharpened Gaussian weights + organic marble noise)
  float mNoise = (fbm2(s.canvas * 0.55 + s.seed) - 0.5) * 0.28;
  vec3 base = mix(blue, yellow, sstep(0.28, 0.62, ringW / wSum + mNoise));
  base = mix(base, red, sstep(0.26, 0.62, hetW / wSum - mNoise * 0.6));
  float swirl = fbm2(s.canvas * 0.45 + s.seed + 7.1);
  if (swirl > 0.70) base = mix(base, green, sstep(0.70, 0.85, swirl) * 0.78);

  // Procedural fingerprint / thumbprint ridges pressed into the clay!
  vec2 fp = s.canvas * 2.2 + s.on.xy * 1.4 + s.seed;
  vec2 fpCenter = floor(fp * 0.55) * 1.8 + 0.9 + (hash22(floor(fp * 0.55)) - 0.5) * 0.7;
  float dist = length(fp - fpCenter);
  float ridge = sin(dist * 24.0 + fbm2(fp * 1.8) * 3.5);
  float dRidge = cos(dist * 24.0 + fbm2(fp * 1.8) * 3.5) * 0.085;
  vec3 n = normalize(s.n + s.tangent * dRidge + s.bin * (vnoise2(fp * 5.0) - 0.5) * 0.06);

  float L = clamp((dot(n, normalize(KEY)) + 0.45) / 1.45, 0.0, 1.0);
  float sky = n.y * 0.5 + 0.5;
  float ao = clamp(0.4 * sstep(0.10, 0.72, near) + 0.6 * sstep(0.08, 0.60, far), 0.0, 1.0);

  vec3 col = lin(base) * (0.48 + 0.58 * (0.68 * L + 0.32 * sky)) * (1.0 - 0.48 * ao);
  col *= 0.96 + 0.05 * ridge;
  // Soft waxy oil-clay sheen (broad, never mirror-glossy)
  col += lin(mix(base, vec3(1.0), 0.5)) * blinn(n, s.v, 14.0) * 0.16;
  return col;
}`,
  ink: { ...baseInk, color: [0.32, 0.22, 0.18], color2: [0.22, 0.26, 0.34], width: 0.75, opacity: 0.24, softness: 0.85 },
};
