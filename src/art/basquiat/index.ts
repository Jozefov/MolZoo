import { ArtStyle, baseInk } from '../types';

/**
 * Jean-Michel Basquiat: raw 1980s NYC Neo-Expressionist street art (Untitled Skull, SAMO, Crown).
 * In Auto mode, stages the molecule over a raw acrylic & oil-stick street wall with jagged
 * haloed grinning-skull, shark-teeth, ribcage & street-rune medallions on every ring, the
 * iconic 3-point Basquiat graffiti crown perched on top, frantic oil-stick tags, and gravity drips.
 */
export const basquiatStyle: ArtStyle = {
  id: 'basquiat',
  label: 'Basquiat',
  technique: 'Neo-Expressionist street art: jagged haloed grinning-skull and shark-teeth medallions on every ring, iconic 3-point graffiti crown, frantic oil-stick scrawls, cyan/vermilion street smears, and vertical paint drips.',
  mesh: 'smooth',
  painterArt: 'basquiat',
  molecule: { atomScale: 1.08, bondScale: 1.05, aromaticRings: true },
  flow: { width: 0.78, thickness: 0.16, flatness: 12, smooth: 0.14, flare: 0.50, taperEnds: true, faceCamera: true },
  palette: {
    colors: [[1.0, 0.75, 0.05], [0.90, 0.16, 0.08]],
    presets: [
      ['Street Crown', '#ffbf0d', '#e62914'],
      ['SAMO Skull', '#f5ede0', '#d61f1f'],
      ['Downtown 1982', '#12a6c9', '#f03814'],
      ['Riding Death', '#e09624', '#1d1c20'],
      ['Crown & Tar', '#ffd60a', '#1c4fd6'],
    ],
  },
  art: {
    note: 'raw street expressionism: oversized jagged crowns, howling skulls, and ferocious oil-stick tags.',
    faceted: true,
    abstract: { kind: 'totem', intensity: 1.15 },
  },
  surfaceGLSL: /* glsl */ `
float segDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

vec3 shadeSurface(Surface s){
  vec3 crownGold  = uColA; // Blazing Cadmium Yellow-Gold
  vec3 streetRed  = uColB; // Fierce Street Vermilion-Crimson
  vec3 cyanPop    = vec3(0.08, 0.66, 0.80);
  vec3 boneWhite  = vec3(0.95, 0.92, 0.85);
  vec3 tarBlack   = vec3(0.055, 0.050, 0.055);

  float rawTex = fbm2(vObjPos.xy * 12.0 + s.seed);
  float smear  = fbm2(vec2(vObjPos.x * 2.2, vObjPos.y * 0.9) + s.seed * 1.7);

  if (s.ss > 5.5) {
    // ss = 6: Blazing Cadmium-Gold 3-point Basquiat Crown, jagged sunflower-halo rays, cyan & crimson street artifacts!
    float tone = s.across;
    vec3 col = tone > 0.74 ? streetRed
             : (tone > 0.52 ? cyanPop
             : (tone > 0.32 ? mix(crownGold, streetRed, 0.55) : crownGold));
    float dry = smoothstep(0.66, 0.92, rawTex);
    col = mix(col, tarBlack, dry * 0.28);
    return lin(col * (0.90 + 0.16 * rawTex));
  }
  if (s.ss > 4.5) {
    // ss = 5: Gritty Raw 1980s NYC Neo-Expressionist Street-Wall Acrylic Canvas Backdrop!
    vec2 uv = clamp(s.phys.xy, 0.0, 1.0);
    float n1 = fbm2(uv * 4.2 + s.seed);
    float n2 = fbm2(uv * 18.0 + s.seed * 2.3);
    float streakV = fbm2(vec2(uv.x * 24.0, uv.y * 3.5) + s.seed);
    // Raw split canvas inspired directly by reference: rough gesso cream left -> blazing cadmium orange-gold right!
    float split = smoothstep(0.26, 0.48, uv.x + (n1 - 0.5) * 0.28 + (streakV - 0.5) * 0.14);
    vec3 rightWall = mix(crownGold, streetRed, smoothstep(0.55, 0.06, uv.y + (n1 - 0.5) * 0.18) * 0.72);
    vec3 col = mix(boneWhite * (0.90 + 0.14 * n2), rightWall, split);
    // Electric turquoise-cyan rough brushstroke patch near top-center & side
    float cyanSpot = smoothstep(0.60, 0.80, fbm2(uv * 6.0 + vec2(2.4, 1.1))) * smoothstep(0.66, 0.92, uv.y);
    col = mix(col, cyanPop, cyanSpot * 0.86);
    // Gritty raw acrylic dry-brush scrape streaks across the wall
    col = mix(col, boneWhite, smoothstep(0.72, 0.90, streakV) * 0.28);
    // Raw asphalt tar-black base band along the bottom edge with rough dry-brush top
    float baseTar = 1.0 - smoothstep(0.05, 0.12, uv.y + (n2 - 0.5) * 0.055);
    col = mix(col, tarBlack, baseTar * 0.95);
    // Organic wobbly hand-painted street graffiti slashes & rough crossed-out lines (zero sine waves!)
    float tag1 = 1.0 - smoothstep(0.004, 0.012, min(
      segDist(uv, vec2(0.06, 0.82), vec2(0.24, 0.90)),
      min(segDist(uv, vec2(0.09, 0.91), vec2(0.18, 0.76)), segDist(uv, vec2(0.15, 0.93), vec2(0.23, 0.78)))
    ));
    float tag2 = 1.0 - smoothstep(0.004, 0.012, min(
      segDist(uv, vec2(0.76, 0.84), vec2(0.92, 0.92)),
      min(segDist(uv, vec2(0.80, 0.93), vec2(0.88, 0.78)), segDist(uv, vec2(0.75, 0.88), vec2(0.93, 0.85)))
    ));
    // Subtle uneven acrylic paint drips near bottom-left
    float dripMask = smoothstep(0.78, 0.90, fbm2(vec2(uv.x * 34.0, uv.y * 2.2) + s.seed)) * smoothstep(0.55, 0.12, uv.y) * smoothstep(0.60, 0.10, uv.x);
    col = mix(col, mix(tarBlack, crownGold, 0.45), dripMask * 0.52);
    col = mix(col, streetRed, clamp(tag1 + tag2, 0.0, 1.0) * 0.88);
    return lin(col * (0.92 + 0.14 * n2));
  }
  if (s.ss > 3.5) {
    // ss = 4: Hand-drawn Basquiat Ring Medallions (Grinning Skull, Shark-Teeth Maw, Ribcage, Street Rune!)
    vec2 p = (s.phys.xy - 0.5) * 2.0; // -1..1 across medallion face
    float r = length(p);
    float motif = s.across;
    float rimBlack = smoothstep(0.76, 0.88, r);
    float rimRed   = 1.0 - smoothstep(0.03, 0.09, abs(r - 0.74));

    if (motif < 0.25) {
      // MOTIF 0: ICONIC GRINNING BASQUIAT SKULL!
      vec3 col = boneWhite * (0.92 + 0.14 * rawTex);
      // Asymmetric hollow black eye sockets
      float eyeL = 1.0 - smoothstep(0.14, 0.20, length((p - vec2(-0.26, 0.20)) * vec2(1.0, 0.88)));
      float eyeR = 1.0 - smoothstep(0.16, 0.23, length((p - vec2( 0.24, 0.22)) * vec2(0.92, 1.0)));
      // Jagged upturned skull nose triangle
      float nose = 1.0 - smoothstep(0.07, 0.12, length((p - vec2(-0.02, -0.02)) * vec2(1.3, 0.9)));
      // Wide manic grinning mouth curve with vertical stitched teeth & crimson gum flash!
      float mouthArc = -0.32 + 0.42 * p.x * p.x;
      float inMouth = (1.0 - smoothstep(0.13, 0.18, abs(p.y - mouthArc))) * (1.0 - smoothstep(0.46, 0.56, abs(p.x)));
      float mouthBorder = (1.0 - smoothstep(0.03, 0.07, abs(abs(p.y - mouthArc) - 0.14))) * (1.0 - smoothstep(0.48, 0.56, abs(p.x)));
      float teethBars = (1.0 - smoothstep(0.08, 0.18, abs(fract(p.x * 7.5) - 0.5))) * inMouth;
      col = mix(col, streetRed, inMouth * 0.72);
      col = mix(col, boneWhite, teethBars * 0.88);
      col = mix(col, tarBlack, clamp(eyeL + eyeR + nose + mouthBorder + rimBlack, 0.0, 1.0));
      return lin(col);
    } else if (motif < 0.50) {
      // MOTIF 1: FURIOUS SHARK-TEETH MAW IN TAR-BLACK CIRCLE!
      vec3 col = tarBlack * (1.0 + 0.35 * rawTex);
      float box = max(abs(p.x), abs(p.y * 1.25));
      float boxFrame = (1.0 - smoothstep(0.03, 0.08, abs(box - 0.46))) * step(box, 0.54);
      // Jagged white sawtooth fangs top & bottom!
      float saw = abs(fract(p.x * 4.5) - 0.5) * 0.36;
      float upperFang = step(abs(p.x), 0.44) * step(0.04 + saw, p.y) * step(p.y, 0.34);
      float lowerFang = step(abs(p.x), 0.44) * step(-0.34, p.y) * step(p.y, -0.04 - saw);
      col = mix(col, boneWhite, clamp(boxFrame + upperFang + lowerFang, 0.0, 1.0));
      col = mix(col, streetRed, rimRed * 0.85);
      return lin(col);
    } else if (motif < 0.75) {
      // MOTIF 2: ANATOMICAL RIBCAGE / PIANO TEETH BAR GLYPH!
      vec3 col = tarBlack * (1.0 + 0.35 * rawTex);
      float innerRing = 1.0 - smoothstep(0.03, 0.09, abs(r - 0.62));
      float hBar = (1.0 - smoothstep(0.03, 0.08, abs(p.y - 0.12))) * step(abs(p.x), 0.48)
                 + (1.0 - smoothstep(0.03, 0.08, abs(p.y + 0.22))) * step(abs(p.x), 0.48);
      float vBars = (1.0 - smoothstep(0.08, 0.16, abs(fract(p.x * 4.2 + 0.5) - 0.5))) * step(abs(p.x), 0.46) * step(-0.22, p.y) * step(p.y, 0.14);
      col = mix(col, boneWhite, clamp(innerRing + hBar + vBars, 0.0, 1.0));
      return lin(col);
    } else {
      // MOTIF 3: RAW CHALK-WHITE STREET TAG "X" & ARROW RUNE ON TAR-BLACK!
      vec3 col = tarBlack * (1.0 + 0.35 * rawTex);
      float d1 = segDist(p, vec2(-0.42, -0.34), vec2(0.42, 0.36));
      float d2 = segDist(p, vec2(-0.36, 0.38), vec2(0.38, -0.38));
      float d3 = segDist(p, vec2(-0.46, 0.02), vec2(0.46, -0.06));
      float slash = 1.0 - smoothstep(0.035, 0.085, min(d1, min(d2, d3)));
      col = mix(col, boneWhite, slash * 0.95);
      col = mix(col, streetRed, rimRed * 0.92);
      return lin(col);
    }
  }
  if (s.ss > 2.5) {
    // ss = 3: Raw jet-black oil-stick graffiti strokes, scrawls & vertical tar drips!
    return lin(tarBlack * (0.9 + 0.3 * rawTex));
  }

  // Main molecular skeleton: rough street oil-stick acrylic smears (cadmium yellow, street red, bone white, cyan pop!)
  float h = hash11(floor(s.phys.x / 10.0) + s.chain * 17.0 + s.seed);
  vec3 col = h < 0.34 ? crownGold
           : (h < 0.62 ? streetRed
           : (h < 0.82 ? boneWhite : cyanPop));
  // Rough dark oil-stick dry-brush smudges & raw tooth
  float smudge = smoothstep(0.62, 0.88, smear * 0.6 + rawTex * 0.4);
  col = mix(col, tarBlack, smudge * 0.42);
  float L = halfLambert(s.n);
  col *= 0.82 + 0.24 * L;
  return lin(col);
}`,
  ink: { ...baseInk, color: [0.04, 0.04, 0.05], color2: [0.10, 0.07, 0.06], width: 1.75, widthVar: 0.70, breaks: 0.10, double: 0.65, wobble: 2.3, misregister: [1.4, -1.1], pooling: 0.16, softness: 0.25, frequency: 2.2 },
};
