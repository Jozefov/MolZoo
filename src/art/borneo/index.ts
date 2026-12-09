import { ArtStyle, baseInk } from '../types';

/**
 * Borneo Burn — Conservation Art Statement (Global Rainforest Loss & Malaysian/Bornean Fires).
 *
 * The molecule burns as the last standing rainforest tree: active layered 3D wildfire flames
 * and rising smoke plumes creeping up scorched, ember-cracked lower trunks toward an abandoned
 * stick nest and a solitary sad Bornean orangutan with 7,200+ shaggy rust-auburn fur strands
 * clinging to the highest bare branches.
 */
export const borneoStyle: ArtStyle = {
  id: 'borneo',
  label: 'Borneo Burn',
  category: 'sculptural',
  technique: 'Conservation statement on global rainforest loss: the molecule as an actively burning Bornean rainforest tree with 3D flames, rising smoke plumes, incandescent ember cracks, an abandoned stick nest, and a solitary sad orangutan clinging to the last scorched canopy.',
  statement: {
    title: 'Global Rainforest Loss',
    body: 'Over 10 million hectares of forest vanish every year to fire and clearing — pushing Bornean orangutans and irreplaceable biodiversity onto the last standing trees.',
  },
  mesh: 'borneo',
  borneo: { canopyDensity: 1.0, furStrands: 7200 },
  palette: {
    colors: [[0.38, 0.34, 0.30], [0.46, 0.19, 0.08]],
    presets: [
      ['Borneo Haze', '#61574d', '#753014'],
      ['Peat Fire Night', '#1f1a17', '#8c3512'],
      ['Ashen Mist', '#7a736a', '#632912'],
      ['After the Fire', '#2e2723', '#853d18'],
    ],
  },
  art: {
    note: 'raging rainforest wildfire: towering licking flames, thick smoke plumes and dense scorched canopy.',
    borneo: { canopyDensity: 1.30, furStrands: 7500 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 ashWood  = lin(uColA); // Weathered pale ash-grey / scorched rainforest deadwood
  vec3 furCol   = lin(uColB); // Rich Bornean rust-copper / burnt-auburn orangutan fur
  vec3 emberCol = lin(vec3(1.0, 0.34, 0.03));

  vec3 Ldir   = normalize(KEY);
  vec3 rimDir = normalize(vec3(0.58, 0.45, -0.66));
  float ao    = clamp(s.phys.x, 0.0, 1.0);
  float aux   = clamp(s.phys.y, 0.0, 1.0);
  float uVal  = clamp(s.run.x, 0.0, 1.0);
  float vVal  = clamp(s.across, 0.0, 1.0);

  vec3 wp = vObjPos * 4.5 + s.seed;
  vec3 tw = pow(abs(s.on), vec3(4.0));
  tw /= max(tw.x + tw.y + tw.z, 1e-4);
  float fbm3  = fbm2(wp.yz) * tw.x + fbm2(wp.xz) * tw.y + fbm2(wp.xy) * tw.z;
  float fiber = fbm2(vec2(vVal * 28.0 + s.seed, uVal * 5.0));

  vec3 N = s.n;
  if (s.ss < 0.5) {
    float hBump = fiber * 0.65 + fbm3 * 0.35;
    vec3 dPdx = dFdx(vObjPos), dPdy = dFdy(vObjPos);
    vec3 r1 = cross(dPdy, N), r2 = cross(N, dPdx);
    float det = dot(dPdx, r1);
    if (abs(det) > 1e-5) {
      vec3 g = sign(det) * (dFdx(hBump) * r1 + dFdy(hBump) * r2) / max(abs(det), 1e-3);
      N = normalize(N - clamp(g * 0.24, vec3(-0.36), vec3(0.36)));
    }
  }

  float ndl       = dot(N, Ldir);
  float sun       = clamp((ndl + 0.26) / 1.26, 0.0, 1.0);
  float wrapSun   = clamp((ndl + 0.48) / 1.48, 0.0, 1.0);
  float rimL      = clamp((dot(N, rimDir) + 0.24) / 1.24, 0.0, 1.0);
  float sky       = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float underFire = clamp(-N.y * 0.72 + 0.28, 0.0, 1.0); // dramatic warm wildfire uplighting from flames below!
  float fres      = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 2.3);
  vec3 hazeSun    = vec3(1.04, 0.94, 0.82);
  vec3 hazeSky    = vec3(0.84, 0.80, 0.76);

  if (s.ss > 6.5) {
    // ss = 7: Rising billowing wildfire smoke plumes (dark soot interior -> warm under-lit orange glow -> smoky ash edges!)
    float turb = fbm2(vec2(vVal * 5.0 + s.seed, uVal * 6.5 - s.seed));
    vec3 darkSmoke = lin(vec3(0.18, 0.17, 0.16));
    vec3 ashSmoke  = lin(vec3(0.62, 0.60, 0.58));
    vec3 col = mix(darkSmoke, ashSmoke, clamp(uVal * 0.65 + ao * 0.45 + turb * 0.25, 0.0, 1.0));
    // Warm orange firelight illuminating the underside of the rising smoke column!
    col += emberCol * (1.0 - smoothstep(0.0, 0.58, uVal)) * (0.45 + 0.45 * turb);
    return col * (0.45 + 0.65 * wrapSun);
  } else if (s.ss > 5.5) {
    // ss = 6: ACTIVE 3D LICKING WILDFIRE FLAMES (white-hot core -> blazing solar gold -> roaring orange -> deep crimson tips!)
    float turb = fbm2(vec2(vVal * 7.0 + s.seed, uVal * 8.5 - s.seed * 1.3));
    float temp = clamp(1.0 - uVal * 0.88 - ao * 0.34 + aux * 0.36 + (turb - 0.5) * 0.28, 0.0, 1.0);
    vec3 tipCrimson = lin(vec3(0.68, 0.06, 0.01));
    vec3 midOrange  = lin(vec3(1.00, 0.32, 0.02));
    vec3 hotGold    = lin(vec3(1.00, 0.78, 0.14));
    vec3 whiteCore  = lin(vec3(1.00, 0.98, 0.78));
    vec3 fire = mix(tipCrimson, midOrange, smoothstep(0.06, 0.42, temp));
    fire = mix(fire, hotGold, smoothstep(0.38, 0.74, temp));
    fire = mix(fire, whiteCore, smoothstep(0.72, 0.96, temp));
    // Self-emissive blazing blackbody fire brightness!
    return fire * (1.15 + 0.55 * temp);
  } else if (s.ss > 4.5) {
    // ss = 5: Floating glowing orange peat-fire embers (aux > 0.5) & drifting ash flakes (aux <= 0.5)
    if (aux > 0.5) {
      return mix(emberCol * 1.5, vec3(1.0, 0.86, 0.30), 0.48 + 0.42 * fres);
    }
    vec3 ashFlake = lin(vec3(0.54, 0.52, 0.49));
    return ashFlake * (0.35 + 0.75 * wrapSun);
  } else if (s.ss > 3.5) {
    // ss = 4: 7,200+ Silky shaggy rust-copper Bornean orangutan fur strands with warm firelight bounce from below!
    vec3 deepRoot  = furCol * vec3(0.24, 0.16, 0.12);
    vec3 midRust   = mix(furCol * 0.85, furCol * 1.25, vVal);
    vec3 copperTip = mix(furCol * 1.45, lin(vec3(0.84, 0.46, 0.20)), 0.42 + 0.25 * vVal);
    vec3 col = mix(deepRoot, midRust, smoothstep(0.0, 0.50, uVal));
    col = mix(col, copperTip, smoothstep(0.46, 1.0, uVal));
    float hairSSS = pow(1.0 - clamp(dot(N, s.v), 0.0, 1.0), 1.9) * (0.28 + 0.72 * uVal);
    float shadow = 1.0 - 0.65 * ao;
    vec3 c = col * (0.22 * hazeSky * sky + 1.10 * hazeSun * wrapSun + 0.22 * rimL) * shadow;
    // Warm flickering orange wildfire glow bouncing upward onto the orangutan's lower fur!
    c += emberCol * underFire * (0.16 + 0.22 * uVal) * shadow;
    c += copperTip * hairSSS * 0.42;
    c += vec3(0.92, 0.70, 0.48) * blinn(N, s.v, 28.0) * 0.12 * uVal;
    return c;
  } else if (s.ss > 2.5) {
    // ss = 3: Bornean Orangutan Body, Hands & Expressive Soulful Downcast Face!
    if (s.phys.y > 1.5) {
      float lx = s.elem.x;
      float ly = s.elem.y;
      float wrinkle = fbm2(vec2(lx * 14.0, ly * 22.0) + s.seed);
      vec3 darkSkin = lin(vec3(0.14, 0.10, 0.08));
      vec3 warmSkin = lin(vec3(0.32, 0.22, 0.16));
      vec3 skin = mix(darkSkin, warmSkin, (0.35 + 0.45 * wrinkle) * smoothstep(-0.55, 0.25, ly));
      float faceEdge = smoothstep(0.46, 0.64, length(vec2(lx * 0.95, (ly + 0.04) * 0.85)));
      skin = mix(skin, furCol * 0.38, faceEdge * 0.85);

      float dEye = length(vec2((abs(lx) - 0.23) * 1.25, (ly - 0.06) * 1.50));
      float socket = 1.0 - smoothstep(0.08, 0.20, dEye);
      float iris = 1.0 - smoothstep(0.055, 0.082, dEye);
      float glint = 1.0 - smoothstep(0.010, 0.022, length(vec2(abs(lx) - 0.215, ly - 0.080)));
      float browCrease = (1.0 - smoothstep(0.0, 0.035, abs(ly - (0.21 - 0.18 * abs(lx))))) * (1.0 - smoothstep(0.15, 0.48, abs(lx)));

      float nostril = 1.0 - smoothstep(0.022, 0.048, length(vec2((abs(lx) - 0.082) * 1.4, (ly + 0.15) * 1.8)));
      float mouthY = -0.34 - 0.22 * lx * lx;
      float mouth = (1.0 - smoothstep(0.012, 0.032, abs(ly - mouthY))) * (1.0 - smoothstep(0.16, 0.28, abs(lx)));

      skin = mix(skin, darkSkin * 0.55, clamp(socket * 0.65 + browCrease * 0.72, 0.0, 0.85));
      skin = mix(skin, vec3(0.012, 0.010, 0.008), clamp(iris + nostril * 0.85 + mouth * 0.85, 0.0, 0.96));

      vec3 c = skin * (0.26 * hazeSky + 1.08 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
      // Faint warm fire reflection in the sad eyes & lower chin!
      c += emberCol * underFire * 0.10;
      c += vec3(1.0, 0.86, 0.72) * glint * iris * 0.68;
      c += vec3(0.70, 0.60, 0.52) * blinn(N, s.v, 18.0) * 0.07;
      return c;
    } else if (s.phys.y > 0.5) {
      vec3 handSkin = lin(vec3(0.15, 0.11, 0.09)) * (0.85 + 0.30 * fbm3);
      return handSkin * (0.24 * hazeSky + 1.04 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
    } else {
      vec3 underCoat = furCol * vec3(0.32, 0.22, 0.16) * (0.82 + 0.36 * fiber);
      return underCoat * (0.20 * hazeSky + 0.95 * hazeSun * wrapSun) * (1.0 - 0.52 * ao) + emberCol * underFire * 0.12;
    }
  } else if (s.ss > 1.5) {
    // ss = 2: Shrivelled curled burnt-brown dead rainforest leaves
    vec3 burntLeaf = mix(lin(vec3(0.24, 0.14, 0.07)), lin(vec3(0.42, 0.26, 0.13)), uVal * 0.7 + 0.3 * fbm3);
    return burntLeaf * (0.24 * hazeSky + 1.08 * hazeSun * wrapSun) * (1.0 - 0.45 * ao);
  } else {
    // ss = 0: Scorched Malaysian rainforest deadwood — pale ash upper twigs -> blazing ember-cracked charred lower trunks!
    vec3 paleAsh   = mix(ashWood * 1.15, lin(vec3(0.66, 0.62, 0.56)), 0.42);
    vec3 charred   = lin(vec3(0.045, 0.038, 0.035));
    float charMask = clamp(aux * (0.68 + 0.55 * fbm3), 0.0, 0.96);
    vec3 col = mix(paleAsh, charred, charMask) * (0.80 + 0.36 * fiber);
    col = mix(col, charred * 0.45, smoothstep(0.35, 0.85, ao) * 0.80);

    vec3 c = col * (0.20 * hazeSky * sky + 1.14 * hazeSun * sun + 0.16 * rimL) * (1.0 - 0.55 * ao);

    // Vivid incandescent glowing orange-gold ember fissures burning through lower charred bark + warm fire bounce!
    float emberCrack = smoothstep(0.42, 0.86, aux) * smoothstep(0.48, 0.82, ao) * smoothstep(0.38, 0.72, fbm3);
    vec3 coalGlow = mix(emberCol, lin(vec3(1.0, 0.82, 0.22)), smoothstep(0.68, 0.94, fbm3));
    c += coalGlow * emberCrack * 2.4;
    c += emberCol * underFire * (0.22 + 0.38 * aux);
    c = mix(c, paleAsh * 1.05, fres * 0.14 * (1.0 - charMask));
    return c;
  }
}`,
  ink: { ...baseInk, color: [0.09, 0.08, 0.07], color2: [0.18, 0.14, 0.10], width: 0.15, opacity: 0.0, softness: 1.0 },
};
