import { ArtStyle, baseInk } from '../types';

/**
 * Wassily Kandinsky — colour composition on the protein bands.
 * Ribbons are cut into sections with diagonal boundaries, each a translucent watercolour-like
 * field of red, orange, yellow, blue, cream or black; concentric circles and fine black lines
 * are laid on the bands (never floating beside them); helices lean warm, strands cool.
 */
export const kandinskyStyle: ArtStyle = {
  id: 'kandinsky',
  label: 'Kandinsky',
  technique: 'Composition VIII 3D Bauhaus: orbiting concentric rings, floating primary-color spheres & geometric plates pierced by intersecting black architectural vectors.',
  mesh: 'smooth',
  painterArt: 'kandinsky',
  palette: {
    colors: [[0.86, 0.18, 0.14], [0.12, 0.34, 0.72]],
    presets: [
      ['Bauhaus Primary', '#db2e24', '#1f57b8'],
      ['Composition VIII', '#e66e1c', '#2466a8'],
      ['Yellow-Red-Blue', '#f2c41a', '#1c409e'],
      ['Murnau', '#c42668', '#1a8078'],
      ['Cosmic Circles', '#7a30a8', '#e8a820'],
    ],
  },
  molecule: { atomScale: 1.08, bondScale: 0.95, aromaticRings: true },
  flow: { width: 0.72, thickness: 0.14, flatness: 12, smooth: 0.25, taperEnds: true, faceCamera: true },
  art: {
    note: 'point, line and plane: giant floating Bauhaus orbs, translucent discs and orbital spheres.',
    abstract: { kind: 'bubbles', intensity: 1.05 },
  },
  surfaceGLSL: /* glsl */ `
vec3 kcol(float h, bool warm){
  if (warm) return h < 0.34 ? vec3(0.86, 0.22, 0.12) : (h < 0.6 ? vec3(0.96, 0.58, 0.12) : (h < 0.82 ? vec3(0.98, 0.82, 0.25) : vec3(0.96, 0.92, 0.80)));
  return h < 0.5 ? vec3(0.12, 0.36, 0.70) : (h < 0.65 ? vec3(0.96, 0.92, 0.80) : (h < 0.8 ? vec3(0.22, 0.48, 0.62) : vec3(0.98, 0.80, 0.22)));
}
vec3 shadeSurface(Surface s){
  float X = s.phys.x, Y = s.phys.y;
  float grain = 0.93 + 0.12 * fbm2(vObjPos.xy * 6.5 + s.seed);
  // Appended 3D Bauhaus Composition VIII sculptures:
  //   ss=3: vermilion-crimson gouache   ss=4: ultramarine-cobalt   ss=5: cadmium-sunburst yellow
  //   ss=6: jet-black ink vectors/staves/waveforms
  //   ss=7: iconic Composition VIII concentric multi-ring solar halo disc (phys.xy in 0..1)
  //   ss=8: iconic Bauhaus black-and-cream checkerboard grid ribbon (phys.xy in 0..1)
  //   ss=9: Bauhaus pastel-violet / coral-mint counterpoint geometric wedge
  if (s.ss > 8.5) {
    float t = s.across;
    vec3 pastel = t < 0.35 ? vec3(0.56, 0.44, 0.78) : (t < 0.70 ? vec3(0.95, 0.56, 0.32) : vec3(0.36, 0.74, 0.68));
    return lin(pastel * grain) * (0.80 + 0.24 * halfLambert(s.n));
  }
  if (s.ss > 7.5) {
    // Crisp Bauhaus black-and-cream checkerboard ribbon with occasional vermilion accent square!
    vec2 uv = clamp(s.phys.xy, 0.0, 1.0);
    float gx = floor(uv.x * 8.0);
    float gy = floor(uv.y * 2.0);
    float chk = mod(gx + gy, 2.0);
    vec3 col = chk > 0.5 ? vec3(0.06, 0.06, 0.08) : vec3(0.96, 0.93, 0.84);
    if (gx > 5.5 && gx < 6.5 && gy < 0.5) col = uColA;
    if (gx > 1.5 && gx < 2.5 && gy > 0.5) col = vec3(0.97, 0.78, 0.16);
    float frame = step(0.04, uv.x) * step(uv.x, 0.96) * step(0.08, uv.y) * step(uv.y, 0.92);
    col = mix(vec3(0.06, 0.06, 0.08), col, frame);
    return lin(col * grain);
  }
  if (s.ss > 6.5) {
    // Iconic Composition VIII Concentric Solar Halo Disc: jet core -> vermilion -> sunlit amber -> violet aura!
    vec2 p = (s.phys.xy - 0.5) * 2.0;
    float r = length(p);
    float variant = s.across;
    vec3 coreC = variant < 0.5 ? vec3(0.06, 0.06, 0.08) : uColB;
    vec3 midC  = variant < 0.5 ? uColA : vec3(0.97, 0.78, 0.18);
    vec3 haloC = variant < 0.5 ? vec3(0.96, 0.76, 0.24) : vec3(0.92, 0.42, 0.36);
    vec3 auraC = variant < 0.5 ? vec3(0.54, 0.34, 0.64) : vec3(0.32, 0.66, 0.74);
    vec3 col = r < 0.34 ? coreC
             : (r < 0.56 ? midC
             : (r < 0.78 ? mix(midC, haloC, smoothstep(0.56, 0.74, r))
             : mix(haloC, auraC, smoothstep(0.76, 0.96, r))));
    // Razor-thin concentric black compass rings separating bands
    float r1 = 1.0 - smoothstep(0.018, 0.042, abs(r - 0.35));
    float r2 = 1.0 - smoothstep(0.016, 0.036, abs(r - 0.60));
    float r3 = 1.0 - smoothstep(0.022, 0.052, abs(r - 0.94));
    col = mix(col, vec3(0.05, 0.05, 0.07), clamp(r1 + r2 * 0.75 + r3, 0.0, 1.0));
    return lin(col * grain);
  }
  if (s.ss > 5.5) return lin(vec3(0.045, 0.045, 0.055));
  if (s.ss > 2.5) {
    vec3 col = s.ss > 4.5 ? vec3(0.97, 0.78, 0.16) : (s.ss > 3.5 ? uColB : uColA);
    return lin(col * grain) * (0.78 + 0.28 * halfLambert(s.n));
  }
  // diagonal section boundaries
  float slant = (hash11(floor(X / 4.0) + s.seed) - 0.5) * 0.8;
  float secLen = 4.0 + 8.0 * hash11(floor(X / 7.0) * 1.3 + s.seed);
  float sec = floor((X + Y * slant) / secLen);
  bool warm = s.ss < 1.5;
  // each element keeps its own flat hue: red helices, blue sheets, yellow loops
  float elk = hash11(floor(X / 30.0) + s.chain * 17.0 + s.seed);
  vec3 c = s.ss > 1.5 ? uColB : (s.ss > 0.5 ? (elk < 0.5 ? uColA : (elk < 0.8 ? uColB : vec3(0.95, 0.76, 0.19))) : vec3(0.95, 0.76, 0.19));
  float acc = hash11(sec * 2.31 + s.seed + s.chain * 3.0);
  if (acc > 0.94 && fract((X + Y * slant) / secLen) < 0.12) c = vec3(0.96, 0.52, 0.12);                // rare orange accent
  else if (acc > 0.86 && fract((X + Y * slant) / secLen) < 0.08) c = vec3(0.07);   // thin black band across the ribbon
  // concentric circles on some sections (Kandinsky's "several circles")
  // concentric rings (Kandinsky's "Several Circles") centred on the band
  float ringId = floor(X / 17.0);
  float rc = (ringId + 0.5) * 17.0 + (hash11(ringId + s.seed) - 0.5) * 7.0;
  if (s.ss > 0.5 && hash11(ringId * 2.7 + s.chain + s.seed) > 0.35) {
    vec2 q = vec2(X - rc, Y);
    float r = length(q) * 0.62;   // large targets, wider than the band: seen as arcs crossing it
    if (r < 3.0) {
      c = r < 0.75 ? vec3(0.98, 0.80, 0.18) : (r < 1.5 ? vec3(0.86, 0.20, 0.12) : (r < 2.25 ? vec3(0.12, 0.34, 0.68) : vec3(0.96, 0.92, 0.80)));
      for (int k = 1; k <= 4; k++) if (abs(r - float(k) * 0.75) < 0.07) c = vec3(0.06, 0.06, 0.08);
    }
  }
  // a few long straight black lines along the band
  if (abs(Y - (hash11(floor(X / 18.0) * 3.3) - 0.5) * 1.6) < 0.07 && hash11(floor(X / 18.0) * 5.9) > 0.45) c = vec3(0.05);
  // triangles and checker strips: small black-and-cream geometric passages on the loops and strands
  float gid = floor(X / 11.0);
  float gh = hash11(gid * 4.1 + s.chain * 2.0 + s.seed);
  float gu = fract(X / 11.0) * 11.0;
  if (s.ss < 0.5 || s.ss > 1.5) {
    if (gh > 0.72 && gu < 3.2) { float chk = mod(floor(gu / 0.8) + floor((Y + 4.0) / 0.8), 2.0); c = chk > 0.5 ? vec3(0.06) : vec3(0.96, 0.92, 0.80); }
    else if (gh < 0.22 && gu < 3.0 && abs(Y) < (3.0 - gu) * 0.45) c = vec3(0.86, 0.20, 0.12);   // a red wedge pointing along the chain
  }
  return lin(c);
}`,
  ink: { ...baseInk, color: [0.07, 0.07, 0.07], color2: [0.07, 0.07, 0.07], width: 1.5, widthVar: 0.0, breaks: 0.0, softness: 0.35, frequency: 1.0 },
};
