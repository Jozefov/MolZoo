import { NOISE_GLSL, SURFACE_GLSL } from '../art/glsl';

export const GBUFFER_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 aSurf;
in vec4 aInfo;
in vec3 aTangent;
in vec4 aPhys;
in vec4 aElem;
in vec2 aRun;
in float aFacet;
in vec4 aFace;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform mat3 normalMatrix;
uniform sampler2D tChainGroup;   // component index -> layer index (x 255)
uniform float uGroup;            // layer being drawn; negative = draw every component
uniform vec3 uFrameX;
uniform vec3 uFrameY;
uniform float uTime;
uniform float uWind;
uniform float uWindScale;
out vec4 vSurf;
out vec4 vInfo;
out vec4 vPhys;
out vec4 vElem;
out vec2 vRun;
out vec3 vN;
out vec3 vObjN;
out vec3 vObjPos;
out vec3 vT;
out vec3 vViewPos;
out vec4 vFace;
flat out float vFacet;
void main(){
  vSurf = aSurf; vInfo = aInfo; vPhys = aPhys; vElem = aElem; vRun = aRun; vFacet = aFacet; vFace = aFace;
  vec3 wPos = position;
  if (uWind > 0.5 && aPhys.z > 0.001) {
    float ssId = floor(aSurf.w + 0.5);
    float flex = aPhys.z;
    float sc = max(uWindScale, 0.5);
    if (ssId > 4.5 && ssId < 5.5) {
      // Calm, slow butterfly wing-breathing motion
      float flap = sin(uTime * 2.1 + aRun.y * 1.7) * 0.16 * flex;
      wPos += normal * (flap * sc);
    } else {
      // Calm, hypnotic rolling forest breeze sweeping smoothly across leaves, ferns, vines & blossoms
      float wavePhase = dot(wPos, uFrameX) * (0.42 / sc)
                      + dot(wPos, uFrameY) * (0.22 / sc)
                      + aRun.y * 0.09;
      float gust = 0.76 * sin(uTime * 0.95 + wavePhase)
                 + 0.24 * sin(uTime * 1.62 + wavePhase * 1.55 + 1.1);
      float drift = 0.34 * cos(uTime * 0.72 + wavePhase * 0.80);
      float amp = 0.26 * sc * flex;
      vec3 frameZ = normalize(cross(uFrameX, uFrameY));
      wPos += uFrameX * (gust * amp)
            + uFrameY * (-abs(gust) * 0.18 * amp)
            + frameZ * (drift * amp * 0.52);
    }
  }
  vN = normalMatrix * normal;
  vObjN = normal;
  vObjPos = wPos;
  vT = normalMatrix * aTangent;
  vec4 mv = modelViewMatrix * vec4(wPos, 1.0);
  vViewPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
  float grp = texelFetch(tChainGroup, ivec2(int(clamp(aInfo.x, 0.0, 1023.0) + 0.5), 0), 0).r * 255.0;
  float hide = step(0.0, uGroup) * step(0.5, abs(grp - uGroup));
  gl_Position = mix(gl_Position, vec4(2.0, 2.0, 2.0, 1.0), hide);
}`;

/** Occluder fragment stage for layers that hide what lies behind them while another layer is drawn. */
export const DEPTH_FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gSurf;
layout(location = 2) out vec4 gNormal;
void main(){ gColor = vec4(0.0); gSurf = vec4(0.0, 0.0, 0.0, -1e-6); gNormal = vec4(0.0); }`;

export const gbufferFrag = (styleGLSL: string, peel = false) => /* glsl */ `
${peel ? '#define PEEL 1' : ''}
precision highp float;
in vec4 vSurf;
in vec4 vInfo;
in vec4 vPhys;
in vec4 vElem;
in vec2 vRun;
in vec3 vN;
in vec3 vObjN;
in vec3 vObjPos;
in vec3 vT;
in vec3 vViewPos;
in vec4 vFace;
flat in float vFacet;
uniform float uSeed;
uniform vec3 uObjKey;
uniform vec3 uFrameX;
uniform vec3 uFrameY;
uniform vec3 uFrameC;
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uColorMode;
uniform sampler2D tChainTint;
uniform float uComplexTint;
uniform sampler2D tShadow;
uniform mat4 uShadowMat[4];
uniform vec3 uShadowTile[4];
uniform vec3 uLightDir[4];
uniform vec3 uLightCol[4];
uniform float uLightN;
uniform float uShadowOn;
uniform float uShadowTexel;
uniform float uShadowBias;
uniform float uSunAmt;
#ifdef PEEL
uniform sampler2D tPrev;
uniform vec2 uRes;
#endif
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gSurf;
layout(location = 2) out vec4 gNormal;
${NOISE_GLSL}
${SURFACE_GLSL}
float gCreaseId = -1.0;
${styleGLSL}
void main(){
#ifdef PEEL
  float d0 = texture(tPrev, gl_FragCoord.xy / uRes).w;
  if (d0 > 0.0 && -vViewPos.z <= d0 + 0.025) discard;
#endif
  Surface s;
  s.t = vSurf.x; s.around = vSurf.y; s.across = vSurf.z; s.ss = floor(vSurf.w + 0.5);
  s.chain = vInfo.x; s.res = vInfo.y; s.faceY = vInfo.z; s.arrow = vInfo.w;
  s.facet = floor(vFacet + 0.5); s.phys = vPhys; s.elem = vElem; s.face = vFace; s.run = vec2(vRun.x, floor(vRun.y + 0.5));
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  s.n = n;
  s.v = normalize(-vViewPos);
  vec3 t = vT - n * dot(vT, n);
  s.tangent = length(t) > 1e-5 ? normalize(t) : vec3(1.0, 0.0, 0.0);
  s.bin = normalize(cross(n, s.tangent));
  s.seed = uSeed;
  s.on = normalize(vObjN) * (gl_FrontFacing ? 1.0 : -1.0);
  s.objKey = normalize(uObjKey);
  s.canvas = vec2(dot(vObjPos - uFrameC, uFrameX), dot(vObjPos - uFrameC, uFrameY));
  vec3 c = shadeSurface(s);
  if (uColorMode < 0.5 && uComplexTint > 0.5) {
    // Harmonious per-entity palette tint for multi-subunit complexes sharing one style:
    // keeps every subunit unmistakably distinct while staying 100% faithful to the style's palette!
    vec4 tt = texelFetch(tChainTint, ivec2(int(clamp(s.chain, 0.0, 255.0) + 0.5), 0), 0);
    if (tt.a > 0.01) {
      float ang = (tt.r - 0.5) * 3.14159265;
      float valMul = 0.78 + tt.g * 0.44;
      float satMul = 0.75 + tt.b * 0.50;
      float ca = cos(ang), sa = sin(ang);
      vec3 k = vec3(0.57735027);
      // Rodrigues rotation around the achromatic (1,1,1) axis: preserves whites, greys, and ink cleanly!
      vec3 rot = c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
      float lum0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 satC = mix(vec3(lum0), max(rot, vec3(0.0)), satMul);
      // For low-chroma/neutral styles (Porcelain, Chrome, Ice, Wood, Cicmany), add a subtle warm/cool harmonic wash
      float mx = max(c.r, max(c.g, c.b));
      float mn = min(c.r, min(c.g, c.b));
      float chroma = (mx - mn) / max(mx, 0.08);
      vec3 baseTint = vec3(
        0.52 + 0.42 * cos(ang * 1.45 + 0.2),
        0.52 + 0.42 * cos(ang * 1.45 - 1.85),
        0.52 + 0.42 * cos(ang * 1.45 + 2.35)
      );
      float neutralW = (1.0 - smoothstep(0.08, 0.48, chroma)) * tt.a * 0.34;
      vec3 washed = mix(satC, satC * mix(vec3(1.0), baseTint * 1.55, neutralW), smoothstep(0.02, 0.14, lum0));
      c = max(washed * valMul, vec3(0.0));
    }
  }
  if (uColorMode > 0.5) {
    // Optional scientific annotation color override (preserving the style's luminance & shading relief!)
    float lum = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.04, 1.8);
    vec3 sci = vec3(0.55, 0.62, 0.72);
    if (uColorMode < 1.5) {
      // 1: Secondary Structure (Helix coral-rose, Sheet royal-teal, Coil slate-cream)
      sci = s.ss > 1.5 ? vec3(0.14, 0.56, 0.76) : s.ss > 0.5 ? vec3(0.86, 0.28, 0.34) : vec3(0.76, 0.78, 0.82);
    } else if (uColorMode < 2.5) {
      // 2: Chain / Entity qualitative palette (Okabe-Ito inspired publication palette)
      float ci = mod(s.chain, 8.0);
      sci = ci < 0.5 ? vec3(0.22, 0.52, 0.86)
          : ci < 1.5 ? vec3(0.90, 0.44, 0.16)
          : ci < 2.5 ? vec3(0.16, 0.68, 0.52)
          : ci < 3.5 ? vec3(0.78, 0.30, 0.62)
          : ci < 4.5 ? vec3(0.90, 0.74, 0.16)
          : ci < 5.5 ? vec3(0.36, 0.72, 0.90)
          : ci < 6.5 ? vec3(0.82, 0.24, 0.24)
          : vec3(0.52, 0.44, 0.84);
    } else if (uColorMode < 3.5) {
      // 3: AlphaFold / Boltz / AF3 pLDDT confidence (s.elem.z in 0..1 on proteins: >0.9 dark blue, 0.7-0.9 cyan, 0.5-0.7 yellow, <0.5 orange)
      float p = s.elem.y > 0.5 ? s.elem.z : s.phys.y;
      sci = p >= 0.90 ? vec3(0.02, 0.28, 0.78)
          : p >= 0.70 ? mix(vec3(0.38, 0.78, 0.95), vec3(0.02, 0.28, 0.78), (p - 0.70) / 0.20)
          : p >= 0.50 ? mix(vec3(0.98, 0.84, 0.16), vec3(0.38, 0.78, 0.95), (p - 0.50) / 0.20)
          : mix(vec3(0.96, 0.46, 0.14), vec3(0.98, 0.84, 0.16), clamp(p / 0.50, 0.0, 1.0));
    } else if (uColorMode < 4.5) {
      // 4: Kyte-Doolittle Hydrophobicity (s.elem.w in -1 hydrophilic teal .. +1 hydrophobic amber)
      float h = clamp(s.elem.y > 0.5 ? s.elem.w : s.phys.z, -1.0, 1.0);
      sci = h < 0.0 ? mix(vec3(0.14, 0.56, 0.72), vec3(0.92, 0.92, 0.90), h + 1.0)
                    : mix(vec3(0.92, 0.92, 0.90), vec3(0.86, 0.44, 0.14), h);
    } else if (uColorMode < 5.5) {
      // 5: Sequence N->C Rainbow (s.t in 0..1)
      float t = clamp(s.t, 0.0, 1.0);
      sci = clamp(0.52 + 0.44 * cos(6.28318 * (t * 0.82 + vec3(0.62, 0.28, 0.02))), 0.05, 1.0);
    } else {
      // 6: Nucleobase identity (slate backbone ribbon + vivid A=coral, T/U=gold, G=teal, C=cobalt slabs)
      if (s.ss < 1.5) {
        sci = s.elem.y > 2.5 ? vec3(0.50, 0.46, 0.68) : vec3(0.44, 0.54, 0.66);
      } else {
        float b = s.elem.z * 3.0;
        sci = b < 0.5 ? vec3(0.88, 0.26, 0.30)
            : b < 1.5 ? vec3(0.94, 0.72, 0.16)
            : b < 2.5 ? vec3(0.14, 0.68, 0.54)
            : vec3(0.22, 0.46, 0.88);
      }
    }
    vec3 sciLin = lin(sci);
    float specHi = max(0.0, max(c.r, max(c.g, c.b)) - 0.90);
    float shadeScale = clamp(lum / max(0.18, dot(sciLin, vec3(0.2126, 0.7152, 0.0722))), 0.38, 1.65);
    c = sciLin * mix(shadeScale, 0.78 + 0.35 * max(dot(n, normalize(KEY)), 0.0), 0.42) + vec3(specHi * 0.62);
  }
  {
    vec3 on = normalize(vObjN) * (gl_FrontFacing ? 1.0 : -1.0);
    float ang = hash12(gl_FragCoord.xy) * 6.2831853, ca = cos(ang), sa = sin(ang);
    float dark = 1.0, wsum = 0.0;
    vec3 sum = vec3(0.0);
    for (int j = 0; j < 4; j++) {
      vec4 sc = uShadowMat[j] * vec4(vObjPos + on * uShadowBias, 1.0);
      vec3 sp = sc.xyz / sc.w * 0.5 + 0.5;
      float lit = 0.0;
      for (int i = 0; i < 8; i++) {
        float fi = float(i) + 0.5;
        float rr = sqrt(fi / 8.0) * 2.0, th = fi * 2.3999632;
        vec2 o = vec2(cos(th), sin(th)) * rr;
        o = vec2(o.x * ca - o.y * sa, o.x * sa + o.y * ca) * uShadowTexel;
        lit += step(sp.z - 0.0015, texture(tShadow, clamp(sp.xy + o, 0.0, 1.0) * uShadowTile[j].z + uShadowTile[j].xy).r);
      }
      float direct = lit / 8.0 * sstep(-0.1, 0.55, dot(n, uLightDir[j])) * step(float(j) + 0.5, uLightN);
      dark *= 1.0 - direct; sum += uLightCol[j] * direct; wsum += direct;
    }
    vec3 shade = vec3(0.34, 0.38, 0.56);
    c *= mix(vec3(1.0), mix(shade, sum / max(wsum, 1e-4) * 1.12, 1.0 - dark), uShadowOn * uSunAmt);
  }
  gColor = vec4(max(c, vec3(0.0)), 1.0 + s.ss);
  gSurf = vec4(s.t, s.across, s.faceY, -vViewPos.z);
  gNormal = vec4(n, mod(mix(s.facet, gCreaseId, step(0.0, gCreaseId)), 2048.0));
}`;

export const FULLSCREEN_VERT = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tSurf;
uniform sampler2D tNormal;
uniform vec2 uTexel;
uniform float uPx;
uniform float uSeed;
uniform vec3 uInk;
uniform vec3 uInk2;
uniform float uWidth;
uniform float uWidthVar;
uniform float uBreaks;
uniform float uDouble;
uniform float uWobble;
uniform float uCrease;
uniform float uCreaseAll;
uniform vec2 uMisreg;
uniform float uPooling;
uniform float uOpacity;
uniform float uSoft;
uniform float uFreq;
uniform float uFast;
uniform float uDissolve;
uniform float uDissolveW;
uniform sampler2D tPeelColor;
uniform sampler2D tPeelSurf;
uniform float uTrans;
uniform sampler2D tPeelNormal;
uniform sampler2D tPeel2Color;
uniform sampler2D tPeel2Surf;
uniform sampler2D tPeel2Normal;
uniform float uWaxSoft;
uniform float uWaxBehind;
uniform float uWaxFrost;
uniform float uWaxCore;
uniform float uWaxLayers;
uniform float uWaxGloss;
uniform vec2 uWax;
uniform float uGlass;
uniform float uGlassDensity;
uniform vec3 uGlassDeep;
uniform float uGlassRefr;
uniform float uGlassThick;
uniform vec2 uRig;
uniform vec3 uRigCol;
out vec4 outColor;
${NOISE_GLSL}

vec3 rig(vec3 v){ return vec3(v.x * uRig.x + v.y * uRig.y, -v.x * uRig.y + v.y * uRig.x, v.z); }
float glassSpec(vec3 n){
  n = rig(n);
  vec3 h1 = normalize(normalize(vec3(-0.45, 0.65, 0.62)) + vec3(0.0, 0.0, 1.0));
  vec3 h2 = normalize(normalize(vec3(0.62, 0.12, 0.6)) + vec3(0.0, 0.0, 1.0));
  float a = max(dot(n, h1), 0.0), b = max(dot(n, h2), 0.0);
  return pow(a, 240.0) * 1.1 + pow(a, 26.0) * 0.05 + pow(b, 110.0) * 0.3;
}
vec3 glassBody(vec3 tint, vec3 n, float thick){
  float nz = clamp(abs(n.z), 0.0, 1.0);
  float rim = pow(1.0 - nz, 3.0);
  float path = min(thick * sqrt(max(thick, 0.0)) * uGlassDensity + rim * 1.0, 2.4);
  vec3 t = mix(tint, uGlassDeep, sstep(0.8, 2.4, path) * 0.75);
  return pow(max(t, vec3(1e-3)), vec3(path));
}

float widthAt(float t){ return uWidth * (1.0 + uWidthVar * (vnoise1(t * uFreq * 1.7 + uSeed) * 2.0 - 1.0)); }
float brokenAt(float t){ return uBreaks > 0.0 ? step(vnoise1(t * uFreq * 2.3 + 41.0 + uSeed * 1.3), uBreaks) : 0.0; }
float wobbleAt(float t){ return uWobble * vnoise1(t * uFreq * 3.1 + 7.0 + uSeed); }

void main(){
  vec4 s0 = texture(tSurf, vUv);
  vec4 n0 = texture(tNormal, vUv);
  bool bg0 = s0.w <= 0.0;
  vec3 paper = vec3(1.0);

  vec2 mo = uMisreg * uPx * uTexel;
  vec4 cMis = texture(tColor, vUv + mo);
  vec4 c0 = texture(tColor, vUv);
  vec3 col;
  if (bg0) {
    col = paper;
  } else {
    col = cMis.a > 0.5 ? cMis.rgb : mix(c0.rgb, paper, 0.97);
  }

  if (!bg0 && uTrans > 0.0) {
    vec4 ps = texture(tPeelSurf, vUv);
    if (ps.w > 0.0) col = mix(col, col * texture(tPeelColor, vUv).rgb * 1.15, uTrans);
  }

  if (!bg0 && uWax.x > 0.0) {
    vec4 wp = texture(tPeelSurf, vUv);
    float has1 = step(1e-4, wp.w);
    float t1 = mix(2.2, clamp(wp.w - s0.w, 0.0, 6.0), has1);
    float a1 = 1.0 - exp(-t1 * uWax.x);
    vec4 w2 = texture(tPeel2Surf, vUv);
    float has2 = step(1e-4, w2.w) * has1;
    vec3 fsum = col;
    float fn = 1.0;
    vec2 fr = uWaxFrost * uPx * uTexel;
    for (int k = 0; k < 8; k++) {
      float ang = 0.7854 * float(k);
      vec2 q = vUv + vec2(cos(ang), sin(ang)) * fr * (1.0 + 0.6 * mod(float(k), 2.0));
      float on = step(1e-4, texture(tSurf, q).w);
      fsum += texture(tColor, q).rgb * on;
      fn += on;
    }
    col = mix(col, fsum / fn, step(1e-4, uWaxFrost) * 0.85);
    vec3 own = col;
    vec3 bsum = texture(tPeel2Color, vUv).rgb;
    float bn = 1.0;
    vec2 br = uWaxSoft * uPx * uTexel;
    for (int k = 0; k < 6; k++) {
      float ang = 1.0472 * float(k) + 0.4;
      vec2 q = vUv + vec2(cos(ang), sin(ang)) * br;
      float on = step(1e-4, texture(tPeel2Surf, q).w);
      bsum += texture(tPeel2Color, q).rgb * on;
      bn += on;
    }
    vec3 c2 = mix(mix(bsum / bn, own, 0.5 * step(1e-4, uWaxSoft)), own * vec3(0.86, 0.66, 0.5), uWaxCore);
    vec3 lightThrough = mix(paper, own, 1.0 - uWax.y);
    float a2 = mix(uWaxBehind - 0.25 * sstep(1.0, 5.0, w2.w - wp.w), 1.0, uWaxCore);
    vec3 scatter = mix(lightThrough, mix(own, sqrt(own), 0.85), 0.75);
    vec3 behind = mix(lightThrough, mix(scatter, c2, a2), has2);
    float keep = 0.82 * step(1e-4, uWaxSoft) * has2;
    col = mix(behind, own, mix(a1, 1.0, keep));
    vec2 we = 1.4 * uPx * uTexel;
    float wd = max(max(abs(texture(tPeelSurf, vUv + vec2(we.x, 0.0)).w - wp.w), abs(texture(tPeelSurf, vUv - vec2(we.x, 0.0)).w - wp.w)),
                   max(abs(texture(tPeelSurf, vUv + vec2(0.0, we.y)).w - wp.w), abs(texture(tPeelSurf, vUv - vec2(0.0, we.y)).w - wp.w)));
    col = mix(col, own * 0.9, has1 * sstep(0.25, 0.9, wd) * (1.0 - 0.5 * a1) * uWaxLayers);
    // Optional wet studio candy/jelly glaze highlight (for Gummy Bear & glossy translucent elastomer)
    if (uWaxGloss > 0.01) {
      vec3 gn = normalize(n0.xyz + vec3(0.0, 0.0, 1e-4));
      float gz = clamp(gn.z, 0.0, 1.0);
      float fres = pow(1.0 - gz, 3.2);
      vec3 rr = rig(2.0 * gn.z * gn - vec3(0.0, 0.0, 1.0));
      float win = sstep(-0.85, -0.45, rr.x) * (1.0 - sstep(-0.15, 0.18, rr.x)) * sstep(0.05, 0.40, rr.y) * (1.0 - sstep(0.75, 0.96, rr.y));
      float strip = sstep(0.42, 0.48, rr.x) * (1.0 - sstep(0.60, 0.66, rr.x)) * sstep(-0.5, -0.3, rr.y) * (1.0 - sstep(0.6, 0.8, rr.y));
      float sp = glassSpec(gn) * 0.95 + (win * 0.45 + strip * 0.25) * (0.35 + 0.65 * fres);
      col += uRigCol * sp * uWaxGloss;
    }
  }

  if (!bg0 && uGlass > 0.5) {
    vec3 n = normalize(n0.xyz + vec3(0.0, 0.0, 1e-4));
    float nz = clamp(n.z, 0.0, 1.0);
    vec4 p1 = texture(tPeelSurf, vUv);
    float has1 = step(1e-4, p1.w);
    float thick = mix(uGlassThick / max(nz, 0.3), clamp(p1.w - s0.w, 0.0, 3.0), has1);
    float dExit = s0.w + thick;
    vec2 ruv = vUv - n.xy * uGlassRefr * uPx * uTexel * (0.4 + 0.3 * thick);
    vec4 b2s = texture(tPeel2Surf, ruv);
    vec4 b0s = texture(tSurf, ruv);
    vec4 d2s = texture(tPeel2Surf, vUv);
    float useB2 = step(dExit + 0.03, b2s.w);
    float useB0 = (1.0 - useB2) * step(dExit + 0.4, b0s.w);
    float useD2 = (1.0 - useB2) * (1.0 - useB0) * step(dExit + 0.03, d2s.w);
    vec3 bt = texture(tPeel2Color, ruv).rgb * useB2 + texture(tColor, ruv).rgb * useB0 + texture(tPeel2Color, vUv).rgb * useD2;
    vec3 bn = texture(tPeel2Normal, ruv).xyz * useB2 + texture(tNormal, ruv).xyz * useB0 + texture(tPeel2Normal, vUv).xyz * useD2;
    float found = clamp(useB2 + useB0 + useD2, 0.0, 1.0);
    bn = normalize(bn + vec3(0.0, 0.0, 1e-4));
    float tb = b2s.x * useB2 + b0s.x * useB0 + d2s.x * useD2;
    float selfT = found * (1.0 - sstep(2.0, 4.5, abs(tb - s0.x)));
    bt = mix(bt, uGlassDeep, 0.55 * found * (1.0 - selfT));
    vec3 back = mix(paper, glassBody(max(bt, vec3(1e-3)), bn, mix(1.15, 0.45, selfT) * uGlassThick / max(abs(bn.z), 0.4)) + vec3(glassSpec(bn) * 0.2), found);
    back = mix(back, paper, 0.35 * selfT);
    col = back * glassBody(c0.rgb, n, thick);
    float wrap = dot(rig(n), normalize(vec3(-0.45, 0.65, 0.62))) * 0.5 + 0.5;
    vec3 solid = pow(max(c0.rgb, vec3(1e-3)), vec3(1.25)) * (0.66 + 0.4 * wrap);
    col = mix(col, solid, 0.05);
    vec3 n1 = normalize(texture(tPeelNormal, vUv).xyz + vec3(0.0, 0.0, 1e-4));
    col += uRigCol * (glassSpec(n1) * 0.25 * has1);
    vec2 e = 1.3 * uPx * uTexel;
    vec2 iuv = vUv - n.xy * uGlassRefr * 0.5 * uPx * uTexel;
    float pc = texture(tPeelSurf, iuv).w;
    float dd = max(max(abs(texture(tPeelSurf, iuv + vec2(e.x, 0.0)).w - pc), abs(texture(tPeelSurf, iuv - vec2(e.x, 0.0)).w - pc)),
                   max(abs(texture(tPeelSurf, iuv + vec2(0.0, e.y)).w - pc), abs(texture(tPeelSurf, iuv - vec2(0.0, e.y)).w - pc)));
    col *= mix(vec3(1.0), mix(vec3(1.0), c0.rgb, 0.8), has1 * step(1e-4, pc) * sstep(0.22, 0.7, dd));
    float isBar = step(1.5, c0.a) * sstep(0.6, 0.85, abs(s0.z));
    float wav = (vnoise1(s0.x * 0.55 + uSeed) - 0.5) * 1.1 + 0.25 * sin(s0.x * 1.3);
    float streak = 1.0 - sstep(0.03, 0.09, abs(s0.y - wav));
    col *= mix(vec3(1.0), mix(vec3(1.0), c0.rgb, 0.12), isBar * streak);
    float cut = 1.0 - step(0.16, max(c0.r, max(c0.g, c0.b)));
    col = mix(col, min(c0.rgb / 0.12, vec3(1.0)) * (0.62 + 0.38 * wrap), cut);
    vec2 ag = vec2(dFdx(s0.y), dFdy(s0.y));
    float agl = length(ag);
    ag = ag / max(agl, 1e-6) * step(1e-6, agl) * (1.0 - step(0.5, agl));
    vec3 ng = normalize(n + vec3(ag * s0.y * 0.14 * isBar, 0.0));
    float gz = clamp(ng.z, 0.0, 1.0);
    float fres = 0.05 + 0.95 * pow(1.0 - gz, 5.0);
    vec3 rr = rig(2.0 * ng.z * ng - vec3(0.0, 0.0, 1.0));
    float key = sstep(-0.95, -0.55, rr.x) * (1.0 - sstep(-0.3, 0.1, rr.x)) * sstep(0.0, 0.35, rr.y) * (1.0 - sstep(0.7, 0.95, rr.y));
    float strip = sstep(0.40, 0.43, rr.x) * (1.0 - sstep(0.52, 0.55, rr.x)) * sstep(-0.7, -0.6, rr.y) * (1.0 - sstep(0.75, 0.85, rr.y));
    float fill = sstep(-0.62, -0.58, rr.y) * (1.0 - sstep(-0.44, -0.40, rr.y)) * (1.0 - sstep(0.5, 0.7, abs(rr.x)));
    float sky = sstep(0.1, 0.9, rr.y);
    col *= 1.0 - 0.08 * (1.0 - sky) * (1.0 - cut);
    float refl = key * 0.30 + strip * 0.25 + fill * 0.08 + sky * 0.08;
    col = mix(col, vec3(0.985, 0.975, 1.0) * uRigCol, clamp(refl * (0.3 + 0.7 * fres) + fres * 0.22, 0.0, 1.0) * (1.0 - 0.6 * cut));
    col += uRigCol * glassSpec(ng);
  }

  // --- contour search ---
  float maxW = (max(uWidth * (1.0 + uWidthVar) + uWobble + (uDouble > 0.0 ? uWidth * 2.5 : 0.0), uDissolveW) + 1.0) * uPx;
  float steps = clamp(ceil(maxW), 1.0, mix(24.0, 10.0, uFast));
  float ndir = mix(16.0, 8.0, uFast);
  float ink = 0.0;
  float inkT = 0.0;
  float poolD = 1e9;
  float soft = max(uSoft * uPx, 0.5);
  for (int d = 0; d < 16; d++) {
    if (float(d) >= ndir) break;
    float a = float(d) * 6.2831853 / ndir;
    vec2 dir = vec2(cos(a), sin(a));
    for (int k = 1; k <= 24; k++) {
      float r = float(k);
      if (r > steps) break;
      vec4 s1 = texture(tSurf, vUv + dir * r * uTexel);
      if (s1.w <= 0.0) { if (!bg0) poolD = min(poolD, r); continue; }
      bool edge = false;
      if (bg0) edge = true;
      else if (s1.w < s0.w - max(0.24, 0.015 * s0.w)) edge = true;
      else if (abs(s1.x - s0.x) > 1.8 && s1.w < s0.w - 0.04) edge = true;
      if (!edge) continue;
      float tq = s1.x;
      if (brokenAt(tq) > 0.5) continue;
      float w = widthAt(tq) * uPx;
      float off = wobbleAt(tq) * uPx;
      float cov = 1.0 - sstep(w - soft, w + soft, r - off);
      cov *= sstep(off - soft - 0.5, off + 0.5, r);
      if (uDouble > 0.0) {
        float on2 = step(1.0 - uDouble, vnoise1(tq * uFreq * 0.9 + 91.0 + uSeed));
        float o2 = off + w + (0.5 + 1.0 * vnoise1(tq * 2.9 + uSeed)) * uPx;
        float w2 = max(w * 0.6, 0.9 * uPx);
        float c2 = (1.0 - sstep(w2 * 0.5 - soft, w2 * 0.5 + soft, abs(r - (o2 + w2 * 0.5)))) * on2;
        cov = max(cov, c2);
      }
      if (cov > ink) { ink = cov; inkT = tq; }
    }
  }
  if (!bg0) {
    float fold = 0.0;
    float cw = max(uCrease, 0.0) * uPx;
    float fr = max(1.0, ceil(max(cw, uWidth * 0.6 * uPx)));
    for (int d = 0; d < 8; d++) {
      float a = float(d) * 0.78539816;
      vec2 dir = vec2(cos(a), sin(a));
      for (int k = 1; k <= 8; k++) {
        float r = float(k);
        if (r > fr) break;
        vec4 s1 = texture(tSurf, vUv + dir * r * uTexel);
        if (s1.w <= 0.0) continue;
        vec4 n1 = texture(tNormal, vUv + dir * r * uTexel);
        bool faceFlip = s0.z * s1.z < -0.25 && abs(s0.z) > 0.6 && abs(s1.z) > 0.6 && s1.w < s0.w + 0.15 && abs(s1.x - s0.x) < 1.2;
        bool crease = uCrease > 0.0 && abs(n1.w - n0.w) > 0.5 && (uCreaseAll > 0.5 || dot(n0.xyz, n1.xyz) < 0.985) && n1.w > n0.w && abs(s1.w - s0.w) < 0.7;
        if (faceFlip && s1.z > s0.z) {
          float w = widthAt(s1.x) * 0.75 * uPx;
          fold = max(fold, 1.0 - sstep(w - soft, w + soft, r));
          if (fold > ink) inkT = s1.x;
        }
        if (crease) fold = max(fold, (1.0 - sstep(cw - soft, cw + soft, r)) * 0.85);
      }
    }
    ink = max(ink, fold);
  }
  if (!bg0 && uPooling > 0.0 && poolD < 1e8) {
    col *= 1.0 - uPooling * (1.0 - sstep(0.0, steps, poolD));
  }
  if (!bg0 && uDissolve > 0.0 && poolD < 1e8) {
    float edge = poolD / max(uDissolveW * uPx, 1.0);
    float nz = fbm2(vec2(s0.x * 2.3, s0.y * 3.1) + uSeed);
    if (edge < uDissolve * (0.25 + 1.5 * nz)) col = mix(col, paper, 0.85);
  }
  vec3 inkCol = mix(lin(uInk), lin(uInk2), vnoise1(inkT * 0.37 + uSeed * 2.0));
  col = mix(col, inkCol, clamp(ink * uOpacity, 0.0, 1.0));
  if (bg0 && ink <= 0.0 && cMis.a <= 0.5) col = paper;
  outColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

export const DOWNSAMPLE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uSrcTexel;
uniform float uAlpha;
out vec4 outColor;
void main(){
  vec3 c = texture(tSrc, vUv).rgb * 0.5;
  c += texture(tSrc, vUv + vec2( 1.0,  1.0) * uSrcTexel).rgb * 0.125;
  c += texture(tSrc, vUv + vec2(-1.0,  1.0) * uSrcTexel).rgb * 0.125;
  c += texture(tSrc, vUv + vec2( 1.0, -1.0) * uSrcTexel).rgb * 0.125;
  c += texture(tSrc, vUv + vec2(-1.0, -1.0) * uSrcTexel).rgb * 0.125;
  outColor = vec4(c, uAlpha);
}`;

export const ASCII_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uSrcTexel;
uniform sampler2D tSurf;
uniform sampler2D tGlyph;
uniform float uGlyphN;
uniform float uGlyphRange;
uniform vec2 uCell;
uniform float uPxCell;
uniform vec2 uBlend;
out vec4 outColor;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void tap(vec2 q, inout vec3 acc, inout float cov){
  float on = step(1e-4, texture(tSurf, q).w);
  acc += texture(tSrc, q).rgb * on;
  cov += on;
}
void main(){
  vec3 pic = texture(tSrc, vUv).rgb * 0.5;
  pic += texture(tSrc, vUv + vec2( 1.0,  1.0) * uSrcTexel).rgb * 0.125;
  pic += texture(tSrc, vUv + vec2(-1.0,  1.0) * uSrcTexel).rgb * 0.125;
  pic += texture(tSrc, vUv + vec2( 1.0, -1.0) * uSrcTexel).rgb * 0.125;
  pic += texture(tSrc, vUv + vec2(-1.0, -1.0) * uSrcTexel).rgb * 0.125;
  vec2 g = vUv / uCell;
  vec2 cell = floor(g);
  vec2 loc = g - cell;
  vec2 cuv = (cell + 0.5) * uCell;
  float t = clamp((cuv.x - uBlend.x) / max(uBlend.y - uBlend.x, 1e-4), 0.0, 1.0);
  float f = 1.0 - t * t * (3.0 - 2.0 * t);
  float isText = step(hash12(cell + 17.0), f * 1.04) * step(0.001, f);
  vec3 acc = vec3(0.0);
  float cov = 0.0;
  tap(cuv, acc, cov);
  tap(cuv + vec2( 0.3,  0.3) * uCell, acc, cov);
  tap(cuv + vec2(-0.3,  0.3) * uCell, acc, cov);
  tap(cuv + vec2( 0.3, -0.3) * uCell, acc, cov);
  tap(cuv + vec2(-0.3, -0.3) * uCell, acc, cov);
  vec3 cc = acc / max(cov, 1.0);
  float lum = dot(cc, vec3(0.299, 0.587, 0.114));
  float v = clamp(0.30 + 1.25 * (0.75 - lum), 0.0, 1.0) * (0.45 + 0.55 * f);
  float idx = clamp(floor(v * uGlyphN + 0.5), 1.0, uGlyphN) - 1.0;
  float val = texture(tGlyph, vec2((idx + clamp(loc.x, 0.02, 0.98)) / uGlyphN, loc.y)).r;
  float sd = (0.5 - val) * 2.0 * uGlyphRange;
  float inkA = clamp(0.5 - sd / max(uPxCell, 1e-5), 0.0, 1.0) * step(0.5, cov);
  inkA *= step(-1e-7, texture(tSurf, vUv).w);
  float onC = step(1e-4, texture(tSurf, cuv).w);
  vec3 hc = mix(cc, texture(tSrc, cuv).rgb, onC);
  vec3 hue = hc / max(max(hc.r, max(hc.g, hc.b)), 1e-3);
  vec3 tc = hue * hue * 0.84;
  vec3 text = mix(vec3(1.0), tc, inkA);
  outColor = vec4(mix(pic, text, isText), 1.0);
}`;
