import { ArtStyle, baseInk } from '../types';

/**
 * Children Drawing: true 3D hand-drawn colored-pencil and felt-tip marker molecular sculpture.
 *
 * Every element is sculpted in full 3D directly on the molecule's real 3D coordinates
 * (zero flat wallpaper plane): slim wobbly colored-pencil & graphite molecular trails
 * connect a 3D peach-and-orange house with chimney smoke and windows on every wall,
 * a plump 3D cherry-red marker bow with waving ribbon tails, 3D spiky-haired smiling figures,
 * 3D multi-puff scalloped apple trees studded with 3D red apples, a 3D blue-jersey soccer
 * player kicking a full 3D pencil-sketched soccer ball, 3D 5-petal violet & pink marker
 * flowers, 3D puffy sky-blue clouds, and a 3D yellow sun with radiating rays.
 */
export const childrenStyle: ArtStyle = {
  id: 'children',
  label: 'Children Drawing',
  category: 'sculptural',
  technique: '3D colored-pencil and felt-tip marker sculpture: real 3D peach-and-orange house, plump red bow, spiky-haired smiling figures, scalloped apple trees with 3D red apples, blue-jersey soccer player with 3D soccer ball, 5-petal marker flowers, puffy sky-blue clouds, and yellow sun.',
  mesh: 'children',
  children: { scale: 1.0 },
  palette: {
    colors: [[0.84, 0.21, 0.22], [0.35, 0.62, 0.83]],
    presets: [
      ['Pencil Box', '#d63638', '#5a9fd4'],
      ['Sunny Meadow', '#e34832', '#4ca66b'],
      ['Pastel Crayon', '#e06674', '#72b4de'],
      ['Primary Marker', '#d92323', '#2667c9'],
      ['Berry & Sky', '#c7346c', '#579ed9'],
    ],
  },
  art: {
    note: 'full sketchbook exuberance: larger 3D sculpted houses, bows, smiling figures, apple trees, and extra marker flowers.',
    children: { scale: 1.15 },
  },
  surfaceGLSL: /* glsl */ `
float cSegDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

// Authentic wax colored-pencil grain: fine directional strokes letting crisp white paper tooth peek through!
vec3 pencilFill(vec3 baseCol, vec2 p, float angle, float seedVal, float fillCoverage){
  vec3 paper = vec3(0.988, 0.985, 0.976);
  float ca = cos(angle), sa = sin(angle);
  vec2 rp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  float stroke = fbm2(vec2(rp.x * 5.2, rp.y * 32.0) + seedVal);
  float tooth  = fbm2(p * 40.0 + seedVal * 1.9);
  float streak = smoothstep(0.16, 0.86, stroke * 0.68 + tooth * 0.32);
  float cov    = clamp(fillCoverage + (streak - 0.5) * 0.42, 0.34, 1.0);
  vec3 rich    = baseCol * (0.90 + 0.16 * stroke);
  return mix(paper, rich, cov);
}

// Authentic felt-tip marker ink: saturated translucent overlap strokes with subtle paper tooth!
vec3 markerFill(vec3 baseCol, vec2 p, float angle, float seedVal){
  vec3 paper = vec3(0.988, 0.985, 0.976);
  float ca = cos(angle), sa = sin(angle);
  vec2 rp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  float band = fbm2(vec2(rp.x * 3.5, rp.y * 16.0) + seedVal);
  float fine = fbm2(p * 26.0 + seedVal * 2.1);
  vec3 col = baseCol * (0.86 + 0.22 * band);
  col = mix(col, paper, smoothstep(0.84, 0.98, fine) * 0.14);
  return col;
}

vec3 shadeSurface(Surface s){
  vec3 paper      = vec3(0.988, 0.985, 0.976);
  vec3 graphite   = vec3(0.28, 0.28, 0.31);
  vec3 softGraph  = vec3(0.40, 0.39, 0.42);
  vec3 bowRed     = uColA;                        // Cherry-red felt-tip marker (#d63638)
  vec3 skyBlue    = uColB;                        // Sky-blue colored pencil (#5a9fd4)
  vec3 housePeach = vec3(0.93, 0.68, 0.49);       // Warm peach house wall
  vec3 skinPeach  = vec3(0.95, 0.77, 0.61);       // Soft peach kid face
  vec3 roofOrange = vec3(0.93, 0.48, 0.11);       // Bright tangerine pitched roof
  vec3 grassGreen = vec3(0.51, 0.75, 0.22);       // Bright yellow-green grass & leaves
  vec3 treeGreen  = vec3(0.36, 0.68, 0.24);       // Scalloped apple-tree marker green
  vec3 trunkBrown = vec3(0.56, 0.36, 0.21);       // Warm brown colored-pencil trunk
  vec3 jerseyBlue = vec3(0.18, 0.46, 0.78);       // Royal-blue soccer jersey
  vec3 violetFlw  = vec3(0.56, 0.25, 0.68);       // 5-petal violet marker flower
  vec3 pinkFlw    = vec3(0.86, 0.22, 0.44);       // 5-petal magenta-pink marker flower
  vec3 sunYellow  = vec3(0.97, 0.85, 0.24);       // Lemon-yellow colored-pencil sun
  vec3 puffGreen  = vec3(0.84, 0.89, 0.52);       // Pale yellow-green cone-tree puff

  vec2 uv     = vec2(clamp(s.run.x, 0.0, 1.0), clamp(s.across, 0.0, 1.0));
  vec3 locDir = normalize(vec3(s.t, s.around, s.phys.x) + vec3(0.0, 0.0, 1e-4));
  float aux   = s.phys.y;
  float varId = s.phys.w;
  float sd    = s.seed + varId * 7.3;

  vec3 N   = normalize(s.n);
  vec3 V   = normalize(s.v);
  float ndl = max(dot(N, normalize(KEY)), 0.0);
  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float rim = 1.0 - ndv;
  // Bright sunlit storybook lighting: crisp 3D volume without dark muddy shadows!
  float lit = 0.84 + 0.18 * ndl;
  vec2 objP = vObjPos.xy * 1.4 + vObjPos.z * 0.45;

  // ss = 0: Hand-drawn slim colored-pencil molecular bond trails
  if (s.ss < 0.5) {
    vec3 col = aux < 0.5 ? mix(bowRed, vec3(0.92, 0.34, 0.32), 0.22)
             : aux < 1.5 ? treeGreen
             : aux < 2.5 ? skyBlue
             : aux < 3.5 ? roofOrange
             : violetFlw;
    vec3 drawn = pencilFill(col, objP * 1.4, 0.42 + varId, sd, 0.78);
    drawn = mix(drawn, col * 0.84, smoothstep(0.55, 0.90, rim) * 0.32);
    return lin(drawn * lit);
  }

  // ss = 1: Hand-drawn delicate graphite pencil lines (spiky hair, stick arms/legs, house edges, smoke!)
  if (s.ss < 1.5) {
    float gNoise = fbm2(objP * 14.0 + sd);
    vec3 pCol = aux > 0.5 ? vec3(0.20, 0.20, 0.22) : softGraph;
    pCol = mix(pCol, paper, smoothstep(0.58, 0.95, gNoise) * 0.28);
    return lin(pCol * (0.94 + 0.08 * ndl));
  }

  // ss = 2: 3D Cozy Peach & Tangerine Little House (walls, roof, crossbar windows, door, grass hill, chimney!)
  if (s.ss < 2.5) {
    vec3 col;
    if (aux < 0.5) {
      vec3 wallBase = mix(vec3(0.96, 0.77, 0.59), housePeach, smoothstep(0.20, 0.70, varId));
      col = pencilFill(wallBase, uv * 2.2, 0.12, sd, 0.82);
    } else if (aux < 1.5) {
      col = pencilFill(roofOrange, uv * 2.4, 1.38, sd, 0.88);
    } else if (aux < 2.5) {
      col = pencilFill(skyBlue, uv * 2.6, 0.28, sd, 0.82);
      float barH = 1.0 - smoothstep(0.036, 0.072, abs(uv.y - 0.50));
      float barV = 1.0 - smoothstep(0.036, 0.072, abs(uv.x - 0.50));
      col = mix(col, graphite, max(barH, barV) * 0.82);
    } else if (aux < 3.5) {
      col = pencilFill(trunkBrown * 0.92, uv * 2.4, 1.52, sd, 0.88);
      float knob = 1.0 - smoothstep(0.06, 0.11, length(uv - vec2(0.76, 0.48)));
      col = mix(col, graphite, knob * 0.92);
    } else if (aux < 4.5) {
      col = pencilFill(grassGreen, objP * 1.9, 0.08, sd, 0.84);
      col = mix(col, treeGreen, smoothstep(0.56, 0.92, fbm2(vec2(objP.x * 3.5, objP.y * 16.0) + sd)) * 0.35);
      col = mix(col, treeGreen * 0.85, smoothstep(0.60, 0.88, rim) * 0.35);
    } else {
      col = pencilFill(mix(roofOrange, trunkBrown, 0.42), uv * 2.5, 1.50, sd, 0.86);
    }
    return lin(col * lit);
  }

  // ss = 3: Plump 3D Cherry-Red Marker Bow & Waving 3D Ribbon Tails
  if (s.ss < 3.5) {
    vec3 col = markerFill(bowRed, objP * 1.6, 0.22 + varId * 0.5, sd);
    // Rich felt-tip marker edge darkening along the 3D silhouette from every angle
    col = mix(col, bowRed * 0.70, smoothstep(0.48, 0.86, rim) * 0.45);
    if (aux > 0.5 && aux < 1.5) col *= 0.88;
    return lin(col * lit);
  }

  // ss = 4: 3D Spiky-Haired Peach-Faced Smiling Kid!
  if (s.ss < 4.5) {
    vec3 col = pencilFill(skinPeach, objP * 1.8, 0.08, sd, 0.74);
    // Draw the joyful face cleanly on the front (and mirrored on back so orbiting 180 deg stays adorable!)
    float faceVis = smoothstep(0.18, 0.45, abs(locDir.z));
    if (faceVis > 0.01) {
      float fx = locDir.z >= 0.0 ? locDir.x : -locDir.x;
      vec2 p = vec2(0.5 + fx * 0.56, 0.5 + locDir.y * 0.56);
      float cheekL = 1.0 - smoothstep(0.05, 0.14, length((p - vec2(0.28, 0.44)) * vec2(1.0, 1.2)));
      float cheekR = 1.0 - smoothstep(0.05, 0.14, length((p - vec2(0.72, 0.44)) * vec2(1.0, 1.2)));
      col = mix(col, vec3(0.95, 0.62, 0.58), max(cheekL, cheekR) * 0.28 * faceVis);

      float eyeL = 1.0 - smoothstep(0.026, 0.046, length((p - vec2(0.37, 0.60)) * vec2(1.0, 1.15)));
      float eyeR = 1.0 - smoothstep(0.026, 0.046, length((p - vec2(0.63, 0.60)) * vec2(1.0, 1.15)));
      col = mix(col, graphite, max(eyeL, eyeR) * 0.94 * faceVis);

      float nose = 1.0 - smoothstep(0.011, 0.023, cSegDist(p, vec2(0.50, 0.54), vec2(0.49, 0.47)));
      col = mix(col, graphite, nose * 0.55 * faceVis);

      if (aux < 0.5) {
        vec2 mp = (p - vec2(0.50, 0.34)) / vec2(0.17, 0.13);
        float mouthIn = (1.0 - smoothstep(0.76, 1.0, length(mp))) * smoothstep(-0.15, 0.12, -mp.y + 0.28);
        float topLip  = (1.0 - smoothstep(0.03, 0.08, abs(mp.y - 0.24))) * step(abs(mp.x), 0.96);
        float tooth   = (1.0 - smoothstep(0.18, 0.36, length(mp - vec2(0.0, 0.06)))) * mouthIn;
        col = mix(col, bowRed, mouthIn * 0.92 * faceVis);
        col = mix(col, paper, tooth * 0.85 * faceVis);
        float smileRim = (1.0 - smoothstep(0.04, 0.11, abs(length(mp) - 0.94))) * step(mp.y, 0.26);
        col = mix(col, graphite, max(smileRim, topLip) * 0.72 * faceVis);
      } else {
        vec2 mp = (p - vec2(0.50, 0.36)) / vec2(0.15, 0.11);
        float mouthIn = 1.0 - smoothstep(0.76, 1.0, length(mp));
        float tooth   = (1.0 - smoothstep(0.22, 0.40, length(mp - vec2(0.0, 0.25)))) * mouthIn;
        col = mix(col, bowRed, mouthIn * 0.92 * faceVis);
        col = mix(col, paper, tooth * 0.85 * faceVis);
        float chin = 1.0 - smoothstep(0.014, 0.028, abs(length((p - vec2(0.50, 0.20)) * vec2(1.0, 1.35)) - 0.10));
        col = mix(col, graphite, chin * 0.58 * faceVis);
      }
    }
    // Delicate view-angle graphite pencil outline around the 3D head from every angle!
    float wob = (fbm2(objP * 9.0 + sd) - 0.5) * 0.08;
    col = mix(col, softGraph, smoothstep(0.64 + wob, 0.82 + wob, rim) * 0.82);
    return lin(col * lit);
  }

  // ss = 5: 3D Scalloped Green-Outlined Apple Tree (trunk + view-rimmed white puff canopy + 3D red apples!)
  if (s.ss < 5.5) {
    if (aux < 0.5) {
      vec3 col = pencilFill(trunkBrown, vec2(uv.x * 3.0, uv.y * 2.2), 1.54, sd, 0.88);
      col = mix(col, trunkBrown * 0.65, smoothstep(0.58, 0.88, fbm2(vec2(uv.x * 28.0, uv.y * 4.5) + sd)) * 0.42);
      col = mix(col, softGraph, smoothstep(0.68, 0.88, rim) * 0.45);
      return lin(col * lit);
    } else if (aux < 1.5) {
      // Multi-puff 3D canopy: crisp white drawing-paper interior framed by bold hand-drawn green marker rim!
      vec3 col = paper * (0.985 + 0.015 * fbm2(objP * 14.0 + sd));
      float wob = (fbm2(objP * 10.0 + sd) - 0.5) * 0.09;
      float greenRim = smoothstep(0.32 + wob, 0.54 + wob, rim);
      vec3 rimCol = markerFill(treeGreen, objP * 2.2, 0.4, sd);
      col = mix(col, rimCol, greenRim * 0.98);
      return lin(col * (0.90 + 0.12 * ndl));
    } else if (aux < 2.5) {
      // Real 3D crimson-red apples studded across the canopy!
      vec3 col = markerFill(bowRed, objP * 3.0, 0.3, sd);
      return lin(col * lit);
    } else {
      // Tiny 3D bright-green marker dots
      vec3 col = markerFill(treeGreen, objP * 3.0, 0.6, sd);
      return lin(col * lit);
    }
  }

  // ss = 6: 3D Blue-Jersey Soccer Player!
  if (s.ss < 6.5) {
    if (aux < 0.5) {
      vec3 col = pencilFill(jerseyBlue, uv * 2.4, 0.62, sd, 0.82);
      if (abs(varId - 0.4) < 0.08) {
        vec2 cp = (uv - vec2(0.68, 0.68)) / vec2(0.14, 0.15);
        float shield = 1.0 - smoothstep(0.72, 1.0, length(cp));
        col = mix(col, paper, shield * 0.92);
        float redHeart = 1.0 - smoothstep(0.32, 0.62, length(cp));
        col = mix(col, bowRed, redHeart * 0.95);
        float collar = 1.0 - smoothstep(0.10, 0.16, length((uv - vec2(0.50, 0.95)) * vec2(1.0, 1.4)));
        col = mix(col, paper, collar * 0.85);
      }
      return lin(col * lit);
    } else if (aux < 1.5) {
      vec3 col = pencilFill(skinPeach, objP * 1.8, 0.4, sd, 0.78);
      col = mix(col, softGraph, smoothstep(0.62, 0.84, rim) * 0.62);
      return lin(col * lit);
    } else if (aux < 2.5) {
      vec3 col = pencilFill(skinPeach, objP * 2.0, 0.15, sd, 0.72);
      float faceVis = smoothstep(0.18, 0.45, abs(locDir.z));
      if (faceVis > 0.01) {
        float fx = locDir.z >= 0.0 ? locDir.x : -locDir.x;
        vec2 p = vec2(0.5 + fx * 0.56, 0.5 + locDir.y * 0.56);
        float eyeL = 1.0 - smoothstep(0.034, 0.058, length((p - vec2(0.37, 0.58)) * vec2(1.0, 1.1)));
        float eyeR = 1.0 - smoothstep(0.034, 0.058, length((p - vec2(0.63, 0.58)) * vec2(1.0, 1.1)));
        float browL = 1.0 - smoothstep(0.014, 0.030, cSegDist(p, vec2(0.30, 0.69), vec2(0.43, 0.71)));
        float browR = 1.0 - smoothstep(0.014, 0.030, cSegDist(p, vec2(0.57, 0.71), vec2(0.70, 0.69)));
        float nose  = 1.0 - smoothstep(0.014, 0.028, cSegDist(p, vec2(0.50, 0.54), vec2(0.49, 0.44)));
        vec2 mp = (p - vec2(0.50, 0.31)) / vec2(0.16, 0.11);
        float mouthFill = (1.0 - smoothstep(0.72, 1.0, length(mp))) * smoothstep(-0.15, 0.15, -mp.y + 0.30);
        col = mix(col, graphite, max(max(eyeL, eyeR), max(browL, browR) * 0.75) * 0.90 * faceVis);
        col = mix(col, graphite, nose * 0.65 * faceVis);
        col = mix(col, bowRed, mouthFill * 0.90 * faceVis);
        float w1 = 1.0 - smoothstep(0.014, 0.028, cSegDist(p, vec2(0.38, 0.88), vec2(0.46, 0.81)));
        float w2 = 1.0 - smoothstep(0.014, 0.028, cSegDist(p, vec2(0.50, 0.90), vec2(0.53, 0.82)));
        float w3 = 1.0 - smoothstep(0.014, 0.028, cSegDist(p, vec2(0.62, 0.88), vec2(0.59, 0.80)));
        col = mix(col, softGraph, max(w1, max(w2, w3)) * 0.75 * faceVis);
      }
      col = mix(col, softGraph, smoothstep(0.66, 0.84, rim) * 0.80);
      return lin(col * lit);
    } else {
      vec3 col = pencilFill(softGraph, objP * 2.2, 0.1, sd, 0.84);
      return lin(col * lit);
    }
  }

  // ss = 7: Full 3D Spherical Hand-Drawn Graphite Pencil Soccer Ball (3D dodecahedral pentagon seams!)
  if (s.ss < 7.5) {
    vec3 col = paper * (0.985 + 0.015 * fbm2(objP * 18.0 + sd));
    // Project 3D sphere direction onto the 12 dodecahedron face centers (golden ratio phi = 1.618034)
    vec3 d = normalize(locDir);
    vec3 a = abs(d);
    const float g = 0.8506508; // phi / sqrt(1 + phi^2)
    const float h = 0.5257311; // 1 / sqrt(1 + phi^2)
    float d0 = dot(a, vec3(0.0, h, g));
    float d1 = dot(a, vec3(h, g, 0.0));
    float d2 = dot(a, vec3(g, 0.0, h));
    // Also check opposite-sign neighboring faces for exact Voronoi pentagon borders!
    float m1 = max(d0, max(d1, d2));
    float n0 = dot(vec3(a.x, -a.y, a.z), vec3(0.0, h, g));
    float n1 = dot(vec3(-a.x, a.y, a.z), vec3(h, g, 0.0));
    float n2 = dot(vec3(a.x, a.y, -a.z), vec3(g, 0.0, h));
    float s0 = min(d0, max(d1, d2));
    float s1 = min(d1, d2);
    float m2 = max(max(s0, s1), max(n0, max(n1, n2)));
    float seam = 1.0 - smoothstep(0.018, 0.052, m1 - m2);
    // Crisp view-angle graphite circle outline around the 3D ball!
    float ballRim = smoothstep(0.64, 0.82, rim);
    col = mix(col, graphite, max(seam * 0.80, ballRim * 0.88));
    return lin(col * (0.90 + 0.12 * ndl));
  }

  // ss = 8: 3D 5-Petal Violet-Purple & Magenta-Pink Marker Flowers + 3D Leaves!
  if (s.ss < 8.5) {
    if (aux > 2.5) {
      // Plump 3D sunny-yellow / white flower center dot ringed by marker ink
      vec3 flwCol = varId < 0.5 ? violetFlw : pinkFlw;
      vec3 col = varId < 0.5 ? mix(paper, sunYellow, 0.78) : paper;
      col = mix(col, markerFill(flwCol, objP * 2.6, 0.5, sd), smoothstep(0.50, 0.74, rim) * 0.92);
      return lin(col * lit);
    }
    if (aux > 1.5) {
      vec3 col = pencilFill(grassGreen, objP * 2.0, 0.35, sd, 0.84);
      col = mix(col, treeGreen, smoothstep(0.58, 0.84, rim) * 0.50);
      return lin(col * lit);
    }
    // Each of the 5 real 3D petals has an airy white interior & BOLD violet or magenta-pink marker outline!
    vec3 flwCol = aux < 0.5 ? violetFlw : pinkFlw;
    vec3 col = mix(paper, flwCol, 0.16);
    float petalRim = smoothstep(0.22, 0.48, rim);
    col = mix(col, markerFill(flwCol, objP * 2.8, 0.5, sd), petalRim * 0.98);
    return lin(col * (0.90 + 0.12 * ndl));
  }

  // ss = 9: 3D Puffy Scalloped Sky-Blue Clouds (bold view-angle sky-blue rim & crisp white paper interior!)
  if (s.ss < 9.5) {
    vec3 col = paper * (0.985 + 0.015 * fbm2(objP * 14.0 + sd));
    float wob = (fbm2(objP * 11.0 + sd) - 0.5) * 0.09;
    float softSky = smoothstep(0.24 + wob, 0.44 + wob, rim);
    float boldRim = smoothstep(0.35 + wob, 0.58 + wob, rim);
    vec3 blueInk = pencilFill(skyBlue, objP * 2.4, 0.25, sd, 0.90);
    col = mix(col, mix(paper, skyBlue, 0.34), softSky * 0.62);
    col = mix(col, blueInk, boldRim * 0.97);
    return lin(col * (0.92 + 0.10 * ndl));
  }

  // ss = 10: 3D Lemon-Yellow Sun (aux = 0, 1) & 3D Brown-Cone / Pale-Green Puff Tree (aux = 2, 3)
  if (aux < 0.5) {
    vec3 col = pencilFill(sunYellow, objP * 1.9, 0.18, sd, 0.84);
    col = mix(col, vec3(0.95, 0.72, 0.12), smoothstep(0.56, 0.84, rim) * 0.55);
    return lin(col * lit);
  } else if (aux < 1.5) {
    vec3 col = pencilFill(sunYellow * 0.96, objP * 2.0, 0.6, sd, 0.86);
    return lin(col * lit);
  } else if (aux < 2.5) {
    vec3 col = pencilFill(trunkBrown, vec2(uv.x * 3.0, uv.y * 2.4), 1.50, sd, 0.80);
    vec3 hatch2 = pencilFill(trunkBrown * 0.82, vec2(uv.x * 3.0, uv.y * 2.4), 0.30, sd + 2.1, 0.74);
    col = mix(col, hatch2, 0.45);
    col = mix(col, softGraph, smoothstep(0.68, 0.88, rim) * 0.45);
    return lin(col * lit);
  } else {
    vec3 col = pencilFill(puffGreen, objP * 2.0, 0.10, sd, 0.78);
    col = mix(col, grassGreen * 0.82, smoothstep(0.48, 0.74, rim) * 0.58);
    return lin(col * lit);
  }
}
`,
  // Whisper-light warm graphite contour so pure 3D colored-pencil & marker colors stay luminous and sunny!
  ink: {
    ...baseInk,
    color: [0.42, 0.40, 0.39],
    color2: [0.48, 0.44, 0.42],
    width: 0.68,
    widthVar: 0.38,
    wobble: 0.48,
    breaks: 0.18,
    crease: 0.12,
    opacity: 0.22,
    softness: 0.60,
  },
};
