import { ArtStyle, baseInk } from '../types';

/**
 * Hilarious Cartoon Emoji Party — wildly varied-size glossy 3D emoji characters across the molecule:
 * Giant hero emojis, medium expressive buddies, and tiny goofy sidekicks across 8 distinct moods:
 *   0: 😁 Big Goofy Grin
 *   1: 🤮 Puking Green/Rainbow Vomit (with real 3D splashing vomit waterfall!)
 *   2: 😈 Hell Devil (crimson-purple face, furious brows, fangs + real 3D curved red devil horns!)
 *   3: 😍 Heart-Eyes Love-Struck (bright red heart eyes + real 3D floating hearts!)
 *   4: 😎 Cool Shades Boss (glossy wrap-around sunglasses with white reflection glint + smirk)
 *   5: 😱 Shocked Scream (icy-blue terrified forehead, saucer eyes, giant O scream & sweat drop)
 *   6: 😜 Winking Silly Tongue-Out (wink eye, wide goofy eye, bright pink tongue sticking out!)
 *   7: 😵 Dizzy Knocked-Out (X X eyes, squiggly mouth + real 3D orbiting golden dizzy stars!)
 */
export const toonStyle: ArtStyle = {
  id: 'toon',
  label: 'Cartoon',
  technique: 'Expressive 3D emoji cartoon party: giant, medium & tiny character atoms with 8 hilarious moods (grin, puking vomit, devil horns, heart-eyes, cool shades, scream, silly wink & dizzy stars).',
  mesh: 'smooth',
  faces: { enabled: true },
  molecule: { atomScale: 1.15, bondScale: 1.12, aromaticRings: true },
  art: {
    note: 'emoji mayhem: extra-giant goofy cartoon heads and bold comic outlines.',
    mesh: { atomScale: 1.32, bondScale: 1.16, aromaticRings: true },
  },
  surfaceGLSL: /* glsl */ `
float sdCircle(vec2 p, vec2 c, float r){ return length(p - c) - r; }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}
// Crisp mathematical heart SDF centered at origin (pointing down!)
float sdHeart(vec2 p, float sc){
  p /= sc;
  p.y += 0.35;
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return (sqrt(dot(p - vec2(0.25, 0.75), p - vec2(0.25, 0.75))) - 0.35355) * sc;
  vec2 q1 = p - vec2(0.0, 1.0);
  vec2 q2 = p - 0.5 * max(p.x + p.y, 0.0);
  return sqrt(min(dot(q1, q1), dot(q2, q2))) * sign(p.x - p.y) * sc;
}

vec3 shadeSurface(Surface s){
  float L = halfLambert(s.n);
  float spec = blinn(s.n, s.v, 52.0);
  float fres = pow(1.0 - clamp(dot(s.n, s.v), 0.0, 1.0), 2.5);
  vec3 ink = lin(vec3(0.11, 0.07, 0.06));
  vec3 white = lin(vec3(0.99, 0.99, 0.97));
  vec3 pink = lin(vec3(0.96, 0.32, 0.46));
  vec3 red = lin(vec3(0.92, 0.14, 0.16));

  // ---- Real 3D Appended Cartoon Props! ----
  if (s.ss > 6.5) {
    // ss = 7: Puffy 3D floating red love hearts!
    vec3 c = red * (0.65 + 0.45 * L) + vec3(0.95) * spec * 0.45;
    return c;
  }
  if (s.ss > 5.5) {
    // ss = 6: Orbiting 3D golden cartoon dizzy stars!
    vec3 gold = lin(vec3(1.0, 0.86, 0.16));
    return gold * (0.72 + 0.38 * L) + vec3(1.0) * spec * 0.55;
  }
  if (s.ss > 4.5) {
    // ss = 5: Hilarious splashing 3D lime-green & chunky cartoon vomit waterfall!
    float chunk = smoothstep(0.60, 0.74, vnoise2(vObjPos.xy * 6.5 + s.seed));
    float spek = smoothstep(0.76, 0.86, vnoise2(vObjPos.yz * 11.0 + s.seed * 2.0));
    vec3 lime = lin(vec3(0.46, 0.86, 0.16));
    vec3 toxic = lin(vec3(0.24, 0.62, 0.10));
    vec3 carrot = lin(vec3(0.98, 0.62, 0.12));
    vec3 col = mix(toxic, lime, 0.35 + 0.65 * clamp(s.run.x, 0.0, 1.0));
    col = mix(col, carrot, chunk * 0.65);
    col = mix(col, lin(vec3(0.92, 0.98, 0.48)), spek * 0.55);
    return col * (0.58 + 0.52 * L) + vec3(0.95, 1.0, 0.85) * spec * 0.68;
  }
  if (s.ss > 3.5) {
    // ss = 4: Curved 3D glossy dark-crimson Devil Horns!
    vec3 hornBase = lin(vec3(0.52, 0.06, 0.16));
    vec3 hornTip  = lin(vec3(0.92, 0.12, 0.14));
    vec3 col = mix(hornBase, hornTip, clamp(s.run.x, 0.0, 1.0));
    return col * (0.50 + 0.60 * L) + vec3(1.0, 0.75, 0.75) * spec * 0.55;
  }

  // ---- Non-character bonds & regular atoms: lively cel-shaded comic candy colors! ----
  float faceRaw = s.face.w;
  if (faceRaw < 0.5) {
    vec3 bodyCol = s.ss > 1.5 ? lin(vec3(0.99, 0.72, 0.24))
                 : (s.ss > 0.5 ? lin(vec3(0.42, 0.82, 0.92)) : lin(vec3(0.76, 0.64, 0.94)));
    float cel = mix(0.68, 1.06, sstep(0.32, 0.48, L));
    return bodyCol * cel + vec3(0.95) * spec * 0.24;
  }

  // ---- Expressive 3D Emoji Character Heads! (mood = 0..7) ----
  float mood = floor(faceRaw - 1.0);
  float frac = fract(faceRaw);
  vec2 p = s.face.xy;        // exact undistorted [-1, 1] 2D emoji coordinates!
  float front = s.face.z;    // > 0 on front hemisphere facing camera!

  // Distinct signature emoji skin colors per mood!
  vec3 emojiYellow = lin(vec3(1.0, 0.82, 0.18));
  vec3 headCol = emojiYellow;
  if (mood > 0.5 && mood < 1.5) {
    // 🤮 Puking: sickly green forehead fading to queasy yellow-green cheeks!
    headCol = mix(lin(vec3(0.78, 0.90, 0.24)), lin(vec3(0.42, 0.84, 0.30)), smoothstep(-0.2, 0.65, p.y));
  } else if (mood > 1.5 && mood < 2.5) {
    // 😈 Hell Devil: fiery devil-magenta / crimson-purple!
    headCol = mix(lin(vec3(0.78, 0.14, 0.44)), lin(vec3(0.92, 0.18, 0.22)), smoothstep(-0.5, 0.7, p.y));
  } else if (mood > 4.5 && mood < 5.5) {
    // 😱 Shocked Scream: classic terrified icy-blue upper forehead fading to pale yellow chin!
    headCol = mix(emojiYellow, lin(vec3(0.28, 0.60, 0.95)), smoothstep(0.05, 0.72, p.y));
  } else {
    // Subtle cheerful tone variety across smiling/wink/cool/dizzy emojis
    headCol = mix(emojiYellow, lin(vec3(1.0, 0.70, 0.22)), frac * 0.35);
  }

  // Juicy Pixar-emoji 3D glossy shading on the character sphere
  float cel = 0.64 + 0.42 * sstep(0.18, 0.68, L);
  vec3 c = headCol * cel;
  // Warm rosy glow around the lower rim + crisp top cartoon specular bubble!
  c = mix(c, headCol * 1.28, fres * 0.32);
  c += vec3(1.0, 0.98, 0.92) * smoothstep(0.48, 0.65, spec) * 0.34;

  // Only draw facial features cleanly on the front hemisphere!
  if (front <= 0.05) return c;

  float aa = clamp(length(vec2(fwidth(p.x), fwidth(p.y))) * 0.85, 0.012, 0.045);
  float fill = 0.0;
  float sx = p.x < 0.0 ? -1.0 : 1.0;
  vec2 pa = vec2(abs(p.x), p.y); // horizontally mirrored coordinates for symmetric eyes!

  // Soft rosy blush cheeks on cheerful/love/wink/puking moods
  float cheekD = length(pa - vec2(0.52, -0.08));
  float blush = (1.0 - sstep(0.06, 0.24, cheekD)) * 0.42;

  if (mood < 0.5) {
    // === MOOD 0: 😁 BIG GOOFY TOOTHY GRIN ===
    c = mix(c, lin(vec3(0.98, 0.44, 0.44)), blush);
    // Wide happy white eyes with shiny pupils
    float dE = sdCircle(pa, vec2(0.29, 0.24), 0.17);
    float dP = sdCircle(pa, vec2(0.28, 0.23), 0.095);
    float dGlint = sdCircle(pa, vec2(0.24, 0.28), 0.036);
    c = mix(c, white, 1.0 - sstep(-aa, aa, dE));
    c = mix(c, ink, 1.0 - sstep(-aa, aa, abs(dE) - 0.025));
    c = mix(c, ink, 1.0 - sstep(-aa, aa, dP));
    c = mix(c, white, 1.0 - sstep(-aa, aa, dGlint));
    // Huge D-shaped toothy smile with grinning white teeth & red tongue!
    float dMouth = max(sdCircle(p, vec2(0.0, -0.10), 0.48), p.y + 0.12);
    float inM = 1.0 - sstep(-aa, aa, dMouth);
    float teeth = inM * (1.0 - sstep(-aa, aa, -p.y - 0.27));
    float tongue = inM * (1.0 - sstep(-aa, aa, sdCircle(p, vec2(0.0, -0.52), 0.24)));
    c = mix(c, ink, inM);
    c = mix(c, pink, tongue);
    c = mix(c, white, teeth);
    c = mix(c, ink, 1.0 - sstep(-aa, aa, abs(dMouth) - 0.028));
  } else if (mood < 1.5) {
    // === MOOD 1: 🤮 PUKING GREEN VOMIT! ===
    // Squeezed tight > < eyes!
    float dTop = sdSeg(pa, vec2(0.16, 0.20), vec2(0.46, 0.34));
    float dBot = sdSeg(pa, vec2(0.16, 0.20), vec2(0.46, 0.08));
    float eyes = 1.0 - sstep(0.04 - aa, 0.04 + aa, min(dTop, dBot));
    // Queasy furrowed brows
    float dBrow = sdSeg(pa, vec2(0.18, 0.46), vec2(0.48, 0.54));
    float brows = 1.0 - sstep(0.03 - aa, 0.03 + aa, dBrow);
    // Wide open gaping puking mouth (where the 3D green vomit stream erupts!)
    float dOpen = length((p - vec2(0.0, -0.32)) / vec2(0.36, 0.26)) - 1.0;
    float inOpen = 1.0 - sstep(-aa, aa, dOpen * 0.26);
    float greenRim = 1.0 - sstep(-aa, aa, (length((p - vec2(0.0, -0.36)) / vec2(0.42, 0.30)) - 1.0) * 0.26);
    c = mix(c, lin(vec3(0.32, 0.78, 0.14)), greenRim * 0.85);
    c = mix(c, lin(vec3(0.10, 0.22, 0.06)), inOpen);
    c = mix(c, ink, max(eyes, brows));
  } else if (mood < 2.5) {
    // === MOOD 2: 😈 HELL DEVIL! ===
    // Sharp wicked V-shaped angry eyebrows + glowing golden-white menacing eyes!
    float dEye = sdCircle(pa, vec2(0.28, 0.18), 0.13);
    float cutBrow = p.y - (0.14 + pa.x * 0.48); // angry diagonal brow chop across top of eyes!
    float inEye = (1.0 - sstep(-aa, aa, max(dEye, cutBrow)));
    float dPup = sdCircle(pa, vec2(0.26, 0.16), 0.06);
    float dBrow = sdSeg(pa, vec2(0.08, 0.22), vec2(0.50, 0.42));
    float brows = 1.0 - sstep(0.042 - aa, 0.042 + aa, dBrow);
    // Wicked toothy devil smirk with two pointy white fangs!
    float smY = -0.32 + 0.55 * p.x * p.x;
    float dSmirk = abs(p.y - smY);
    float inSmirk = (1.0 - sstep(0.042 - aa, 0.042 + aa, dSmirk)) * step(abs(p.x), 0.46);
    float fang = 1.0 - sstep(-aa, aa, length((pa - vec2(0.24, -0.33)) / vec2(0.065, 0.11)) - 1.0);
    c = mix(c, lin(vec3(1.0, 0.94, 0.50)), inEye);
    c = mix(c, ink, 1.0 - sstep(-aa, aa, max(dPup, cutBrow)));
    c = mix(c, ink, max(brows, inSmirk));
    c = mix(c, white, fang);
  } else if (mood < 3.5) {
    // === MOOD 3: 😍 HEART-EYES LOVE-STRUCK! ===
    c = mix(c, lin(vec3(0.99, 0.45, 0.55)), blush * 1.3);
    float dH = sdHeart(pa - vec2(0.32, 0.24), 0.26);
    float inH = 1.0 - sstep(-aa, aa, dH);
    float hLine = 1.0 - sstep(-aa, aa, abs(dH) - 0.02);
    // Ecstatic open happy grin
    float dMouth = max(sdCircle(p, vec2(0.0, -0.14), 0.36), p.y + 0.16);
    float inM = 1.0 - sstep(-aa, aa, dMouth);
    float tongue = inM * (1.0 - sstep(-aa, aa, sdCircle(p, vec2(0.0, -0.44), 0.18)));
    c = mix(c, red, inH);
    c = mix(c, ink, max(hLine * 0.7, inM));
    c = mix(c, pink, tongue);
  } else if (mood < 4.5) {
    // === MOOD 4: 😎 COOL SHADES BOSS! ===
    // Sleek wrap-around glossy black sunglasses (two rounded lenses + bridge + temples!)
    float dLens = sdBox(pa - vec2(0.32, 0.20), vec2(0.21, 0.13)) - 0.06;
    float dBridge = sdBox(p - vec2(0.0, 0.28), vec2(0.14, 0.035));
    float dBar = sdBox(p - vec2(0.0, 0.30), vec2(0.76, 0.035));
    float shades = 1.0 - sstep(-aa, aa, min(min(dLens, dBridge), dBar));
    // Crisp diagonal white reflection glint across both dark lenses!
    float glint = (1.0 - sstep(-aa, aa, abs((pa.x - 0.30) - (pa.y - 0.20) * 0.9) - 0.035)) * (1.0 - sstep(-aa, aa, dLens + 0.02));
    // Cocky asymmetrical side smirk!
    float smY = -0.30 + 0.28 * (p.x + 0.18) * (p.x + 0.18) + 0.16 * p.x;
    float smirk = (1.0 - sstep(0.038 - aa, 0.038 + aa, abs(p.y - smY))) * step(-0.28, p.x) * step(p.x, 0.42);
    c = mix(c, lin(vec3(0.04, 0.05, 0.08)), shades);
    c = mix(c, lin(vec3(0.88, 0.95, 1.0)), glint * 0.78);
    c = mix(c, ink, smirk);
  } else if (mood < 5.5) {
    // === MOOD 5: 😱 SHOCKED SCREAMING! ===
    // Huge wide terrified white saucer eyes with tiny pinprick pupils!
    float dE = sdCircle(pa, vec2(0.30, 0.24), 0.19);
    float dP = sdCircle(pa, vec2(0.30, 0.24), 0.055);
    c = mix(c, white, 1.0 - sstep(-aa, aa, dE));
    c = mix(c, ink, max(1.0 - sstep(-aa, aa, abs(dE) - 0.026), 1.0 - sstep(-aa, aa, dP)));
    // Giant tall screaming O mouth!
    float dO = length((p - vec2(0.0, -0.32)) / vec2(0.22, 0.32)) - 1.0;
    c = mix(c, lin(vec3(0.20, 0.04, 0.08)), 1.0 - sstep(-aa, aa, dO * 0.22));
    c = mix(c, ink, 1.0 - sstep(-aa, aa, abs(dO * 0.22) - 0.028));
    // Classic anime blue sweat drop on right temple!
    float dSw = length((p - vec2(0.60, 0.44)) / vec2(0.07, 0.13)) - 1.0;
    c = mix(c, lin(vec3(0.28, 0.78, 1.0)), 1.0 - sstep(-aa, aa, dSw * 0.09));
  } else if (mood < 6.5) {
    // === MOOD 6: 😜 WINKING SILLY TONGUE-OUT! ===
    c = mix(c, lin(vec3(0.99, 0.46, 0.56)), blush);
    // Left eye: huge goofy wide eye! Right eye: squeezed happy wink!
    float dL = sdCircle(p, vec2(-0.30, 0.24), 0.19);
    float dLP = sdCircle(p, vec2(-0.27, 0.22), 0.09);
    float dW1 = sdSeg(p, vec2(0.16, 0.24), vec2(0.46, 0.34));
    float dW2 = sdSeg(p, vec2(0.16, 0.24), vec2(0.46, 0.14));
    float wink = 1.0 - sstep(0.04 - aa, 0.04 + aa, min(dW1, dW2));
    c = mix(c, white, 1.0 - sstep(-aa, aa, dL));
    c = mix(c, ink, max(1.0 - sstep(-aa, aa, abs(dL) - 0.026), max(1.0 - sstep(-aa, aa, dLP), wink)));
    // Big goofy smile + bright pink tongue hanging playfully way out to the side!
    float smY = -0.22 + 0.50 * p.x * p.x;
    float smile = (1.0 - sstep(0.04 - aa, 0.04 + aa, abs(p.y - smY))) * step(abs(p.x), 0.48);
    float dTongue = length((p - vec2(0.14, -0.44)) / vec2(0.19, 0.27)) - 1.0;
    float inT = (1.0 - sstep(-aa, aa, dTongue * 0.20)) * step(p.y, smY + 0.02);
    float tCrease = (1.0 - sstep(0.018 - aa, 0.018 + aa, abs(p.x - 0.14))) * inT * step(-0.56, p.y);
    c = mix(c, pink, inT);
    c = mix(c, ink, max(max(smile, tCrease * 0.65), (1.0 - sstep(-aa, aa, abs(dTongue * 0.20) - 0.024)) * step(p.y, smY)));
  } else {
    // === MOOD 7: 😵 DIZZY / KNOCKED-OUT X-X EYES! ===
    // Bold X X cartoon knocked-out eyes!
    float dX1 = sdSeg(pa, vec2(0.16, 0.12), vec2(0.44, 0.38));
    float dX2 = sdSeg(pa, vec2(0.16, 0.38), vec2(0.44, 0.12));
    float xEyes = 1.0 - sstep(0.042 - aa, 0.042 + aa, min(dX1, dX2));
    // Wavy dizzy squiggly mouth!
    float waveY = -0.32 + 0.08 * sin(p.x * 16.0);
    float dWave = abs(p.y - waveY);
    float squig = (1.0 - sstep(0.038 - aa, 0.038 + aa, dWave)) * step(abs(p.x), 0.46);
    c = mix(c, ink, max(xEyes, squig));
  }

  return c;
}`,
  ink: { ...baseInk, color: [0.14, 0.08, 0.06], color2: [0.18, 0.10, 0.08], width: 2.6, widthVar: 0.4, wobble: 0.25, pooling: 0.28, softness: 0.45, frequency: 0.6 },
};
