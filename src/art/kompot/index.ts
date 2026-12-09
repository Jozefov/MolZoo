import { ArtStyle, baseInk } from '../types';

/**
 * Babka's Kompót ("Kompót" — Ukrainian / Slovak homemade fruit preserve jars):
 * Upright 3-liter glass kompót jars packed with real-time ray-marched refracted floating
 * sour cherries (or apricots/plums/pears) inside glowing ruby syrup, crowned with iconic
 * crimped red-and-gold striped Slavic tin canning lids (zaváracie viečka), thick green-tinted
 * threaded glass necks, and linked by glistening syrup conduits, plump 3D cherries with stems
 * & fresh green leaves, and sparkling syrup bubbles!
 */
export const kompotStyle: ArtStyle = {
  id: 'kompot',
  label: 'Kompót',
  category: 'sculptural',
  technique: 'Slovak / Ukrainian homemade kompót: 3-liter glass jars with ray-traced floating fruit in ruby syrup, crimped red-and-gold striped tin canning lids (zaváracie viečka), green threaded glass necks, glossy 3D cherries, stems and sparkling bubbles.',
  mesh: 'kompot',
  kompot: { scale: 1.0 },
  palette: {
    colors: [[0.64, 0.05, 0.11], [0.95, 0.78, 0.34]],
    presets: [
      ['Višňový (Cherry)', '#a30d1c', '#f2c757'],
      ['Marhuľový (Apricot)', '#d97614', '#f7cf60'],
      ['Slivkový (Plum)', '#541046', '#e8be54'],
      ['Hruškový (Pear)', '#9fa624', '#f2d974'],
      ['Ríbezľový (Currant)', '#bf0a2e', '#f5cb5c'],
    ],
  },
  art: {
    note: 'full pantry harvest: oversized gleaming 3-liter kompót jars overflowing with cherries and syrup.',
    kompot: { scale: 1.18 },
  },
  surfaceGLSL: /* glsl */ `
vec3 hash33(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

vec3 shadeSurface(Surface s){
  vec3 syrupBase = lin(uColA); // Deep ruby sour-cherry / golden apricot / damson plum syrup!
  vec3 lidGold   = lin(uColB); // Warm metallic vintage tin-lid gold!
  vec3 lidRed    = lin(vec3(0.84, 0.12, 0.14));
  vec3 glassTint = lin(vec3(0.76, 0.92, 0.85)); // Authentic pale soda-lime green glass!

  vec3 Ldir   = normalize(KEY);
  vec3 rimDir = normalize(vec3(0.62, 0.44, -0.65));
  vec3 N      = s.n;
  float ndl   = dot(N, Ldir);
  float diff  = clamp((ndl + 0.36) / 1.36, 0.0, 1.0);
  float rimL  = clamp((dot(N, rimDir) + 0.25) / 1.25, 0.0, 1.0);
  float ndv   = clamp(dot(N, s.v), 0.0, 1.0);
  float fres  = pow(1.0 - ndv, 2.8);
  float ao    = clamp(s.phys.x, 0.0, 1.0);
  float aux   = clamp(s.phys.y, 0.0, 1.0);
  float uVal  = clamp(s.run.x, 0.0, 1.0);
  float vVal  = clamp(s.across, 0.0, 1.0);

  // Crisp sunny living-room window reflection on curved glass & wet fruit!
  vec3 R = reflect(-s.v, N);
  float winMain = smoothstep(-0.82, -0.45, R.x) * (1.0 - smoothstep(-0.18, 0.12, R.x))
                * smoothstep(0.05, 0.32, R.y) * (1.0 - smoothstep(0.68, 0.92, R.y));
  float winPane = 1.0 - 0.55 * (1.0 - smoothstep(0.02, 0.06, abs(R.x + 0.48)));
  float winStrip = smoothstep(0.42, 0.50, R.x) * (1.0 - smoothstep(0.62, 0.70, R.x))
                 * smoothstep(-0.55, -0.25, R.y) * (1.0 - smoothstep(0.55, 0.80, R.y));
  float windowRefl = winMain * winPane * 0.72 + winStrip * 0.42;

  if (s.ss > 5.5) {
    // ss = 6: Crystal-clear glistening ruby-tinted syrup droplets & bubbles (refractive rim + tiny pinpoint highlight!)
    vec3 core = mix(syrupBase * 0.55, syrupBase * 1.45, ndv * ndv);
    vec3 rim  = mix(glassTint * 0.9, vec3(1.0, 0.95, 0.94), 0.5);
    vec3 col  = mix(core, rim, fres * 0.72);
    col += vec3(1.0) * blinn(N, s.v, 180.0) * 1.15;
    return col;
  } else if (s.ss > 4.5) {
    // ss = 5: Woody cherry stems (aux < 0.5) & fresh glossy green orchard cherry leaves (aux >= 0.5)!
    vec3 stemCol = lin(vec3(0.36, 0.28, 0.14));
    vec3 leafCol = lin(vec3(0.16, 0.52, 0.16));
    float vein = 1.0 - smoothstep(0.0, 0.10, abs(vVal - 0.5));
    vec3 col = mix(stemCol, mix(leafCol, lin(vec3(0.48, 0.76, 0.24)), vein * 0.45), smoothstep(0.3, 0.7, aux));
    vec3 c = col * (0.28 + 0.88 * diff + 0.16 * rimL) * (1.0 - 0.45 * ao);
    c += vec3(0.95, 0.98, 0.90) * blinn(N, s.v, 52.0) * 0.22 * aux;
    return c;
  } else if (s.ss > 3.5) {
    // ss = 4: Thick pale-green threaded soda-lime glass jar neck!
    float threadRidge = 0.5 + 0.5 * sin(uVal * 26.0);
    vec3 col = mix(glassTint * 0.48, glassTint * 0.95, 0.35 + 0.45 * threadRidge + 0.35 * fres);
    // Warm ruby syrup bounce bleeding upward through the thick clear glass neck!
    col = mix(col, syrupBase * 0.85, (1.0 - uVal) * 0.38);
    vec3 c = col * (0.45 + 0.62 * diff) + vec3(1.0, 0.99, 0.97) * (blinn(N, s.v, 110.0) * 0.95 + windowRefl * 0.75);
    return c;
  } else if (s.ss > 2.5) {
    // ss = 3: ICONIC CRIMPED RED-AND-GOLD STRIPED SLAVIC TIN CANNING LID (Zaváracie viečko)!
    vec3 col;
    if (aux < 0.5) {
      // 28 crisp alternating crimson-red & shiny metallic gold-cream stripes on the corrugated crimped skirt!
      float stripe = smoothstep(-0.12, 0.12, sin(vVal * 6.2831853 * 28.0));
      col = mix(lidRed, mix(lidGold, lin(vec3(0.99, 0.95, 0.82)), 0.35), stripe);
    } else {
      // Vintage stamped flat tin top: warm lacquered gold with crisp crimson sunburst rays & double stamped ring!
      float rTop = clamp((1.0 - uVal) / 0.30, 0.0, 1.0);
      float rays = smoothstep(0.25, 0.55, sin(vVal * 6.2831853 * 16.0)) * smoothstep(0.18, 0.32, rTop) * (1.0 - smoothstep(0.72, 0.84, rTop));
      float ring1 = 1.0 - smoothstep(0.02, 0.06, abs(rTop - 0.84));
      float ring2 = 1.0 - smoothstep(0.02, 0.06, abs(rTop - 0.24));
      float rimCheck = smoothstep(-0.15, 0.15, sin(vVal * 6.2831853 * 28.0)) * smoothstep(0.88, 0.96, rTop);
      col = mix(lidGold, lin(vec3(0.99, 0.94, 0.78)), 0.32);
      col = mix(col, lidRed, clamp(rays * 0.68 + ring1 * 0.85 + ring2 * 0.75 + rimCheck * 0.85, 0.0, 0.92));
    }
    // Anisotropic lacquered tin-plate metallic luster!
    vec3 c = col * (0.34 + 0.78 * diff + 0.18 * rimL) * (1.0 - 0.35 * ao);
    c += mix(lidGold, vec3(1.0), 0.65) * (blinn(N, s.v, 68.0) * 0.65 + windowRefl * 0.32);
    return c;
  } else if (s.ss > 1.5) {
    // ss = 2: Deep jewel-like translucent ruby-syrup glass conduits connecting the jars!
    vec3 deepSyrup  = syrupBase * syrupBase * 0.22;
    vec3 jewelCore  = mix(syrupBase * 1.15, syrupBase * 1.85, ndv * ndv);
    float innerFruit = smoothstep(0.55, 0.76, vnoise2(vec2(uVal * 4.0 + s.seed, vVal * 5.0)));
    vec3 col = mix(deepSyrup, jewelCore, clamp(ndv * 0.85 + diff * 0.25, 0.0, 1.0));
    col = mix(col, syrupBase * 0.45, innerFruit * 0.42 * (1.0 - fres));
    col = mix(col, glassTint * 0.85, fres * 0.52);
    vec3 c = col * (0.38 + 0.72 * diff + 0.16 * rimL);
    c += vec3(1.0, 0.98, 0.96) * (blinn(N, s.v, 160.0) * 1.15 + windowRefl * 0.62);
    return c;
  } else if (s.ss > 0.5) {
    // ss = 1: Plump glossy 3D sour cherries / fruit globes with juicy backlit rim & wet specular!
    vec3 darkFruit   = syrupBase * 0.42;
    vec3 ripeFruit   = mix(syrupBase * 1.65, mix(syrupBase, vec3(1.0, 0.32, 0.22), 0.32), 0.45 + 0.35 * aux);
    vec3 col = mix(darkFruit, ripeFruit, clamp(0.28 + 0.72 * diff, 0.0, 1.0));
    float sss = pow(1.0 - ndv, 2.0) * 0.55;
    vec3 c = col * (0.30 + 0.85 * diff + 0.18 * rimL) * (1.0 - 0.65 * ao);
    c += ripeFruit * sss * 0.45;
    // Crisp wet mirror-like cherry skin highlights!
    c += vec3(1.0, 0.97, 0.96) * (blinn(N, s.v, 128.0) * 0.95 + windowRefl * 0.48);
    return c;
  } else {
    // ss = 0: PHOTOREALISTIC 3-LITER GLASS KOMPÓT JAR BELLY WITH RAY-TRACED FLOATING CHERRIES INSIDE!
    vec3 pLoc  = s.elem.xyz;
    float jId  = s.elem.w;

    // Build exact jar-local tangent basis from pLoc & refract the view ray into the syrup (IOR 1.36)!
    vec3 nJar = normalize(vec3(pLoc.x, pLoc.y * 0.22, pLoc.z) + vec3(1e-4, 0.0, 0.0));
    vec3 tJar = normalize(vec3(-pLoc.z, 0.0, pLoc.x) + vec3(1e-4, 0.0, 0.0));
    vec3 bJar = normalize(cross(nJar, tJar));
    float vT = dot(s.v, s.tangent);
    float vB = dot(s.v, s.bin);
    float vN = dot(s.v, N);
    vec3 rLoc = refract(vec3(-vT, -vB, -vN), vec3(0.0, 0.0, 1.0), 1.0 / 1.36);
    vec3 rayD = normalize(rLoc.x * tJar + rLoc.y * bJar + rLoc.z * nJar);

    // Clear air headspace at very top of jar shoulder (pLoc.y > 0.58) vs rich ruby syrup below!
    float meniscus = smoothstep(0.54, 0.60, pLoc.y);

    // Ray-march packed 3D floating sour cherries / fruit globes inside deep glowing garnet syrup!
    vec3 deepSyrup   = syrupBase * syrupBase * 0.16;
    vec3 litSyrup    = mix(syrupBase * 1.28, vec3(1.0, 0.28, 0.16), 0.16);
    vec3 fruitBright = mix(syrupBase * 2.25, vec3(1.0, 0.38, 0.24), 0.26);
    vec3 interiorCol = mix(deepSyrup, litSyrup, 0.22 + 0.52 * ndv * ndv);

    // Rich backlit sunlit ruby caustic glow through the syrup core!
    float caustic = pow(ndv, 1.8) * smoothstep(-0.85, 0.15, pLoc.y) * (1.0 - meniscus);
    interiorCol += litSyrup * caustic * 0.55;

    float cellSz = 0.42;
    float fruitR = 0.185;
    float hitT   = 10.0;
    vec3  hitCol = interiorCol;

    for (int stepI = 0; stepI < 12; stepI++) {
      float t = 0.04 + float(stepI) * 0.115;
      vec3 q = pLoc + rayD * t;
      // Keep inside the glass jar cavity and below the syrup liquid line
      if (length(q.xz) > 0.96 || q.y > 0.55 || q.y < -0.94) continue;

      vec3 cid = floor(q / cellSz);
      vec3 rnd = hash33(cid + vec3(jId * 13.7, s.seed * 7.1, jId * 3.3));
      // Dense floating crown near the top half + cozy settled cherries near bottom (just like the photo!)
      float occupyProb = (q.y > -0.10 || q.y < -0.42) ? 0.88 : 0.62;
      if (rnd.x > occupyProb) continue;

      vec3 sphC = (cid + 0.22 + 0.56 * rnd) * cellSz;
      float rCur = fruitR * (0.82 + 0.28 * rnd.y);
      vec3 rel = q - sphC;
      float d = length(rel);
      if (d < rCur && t < hitT) {
        hitT = t;
        vec3 fn = normalize(rel + vec3(1e-4));
        float fLit = clamp(dot(fn, normalize(vec3(-0.35, 0.72, 0.58))) * 0.55 + 0.45, 0.0, 1.0);
        // Subtle cherry tone variation so each individual floating cherry reads crisply!
        vec3 cherryTone = mix(syrupBase * 1.25, fruitBright, 0.35 + 0.65 * rnd.z);
        vec3 shadedCherry = cherryTone * (0.36 + 0.84 * fLit) + vec3(1.0, 0.75, 0.68) * pow(fLit, 6.0) * 0.22;
        // Beer-Lambert ruby syrup depth attenuation: cherries pressed near glass glow vividly; deeper ones dissolve into dark garnet syrup!
        float atten = exp(-t * 1.85);
        hitCol = mix(deepSyrup * 0.85, shadedCherry, atten);
        break;
      }
    }

    // Blend clear air headspace at top shoulder with crisp glowing meniscus ring!
    float meniscusLine = 1.0 - smoothstep(0.0, 0.035, abs(pLoc.y - 0.57));
    vec3 headSpaceCol = mix(glassTint * 0.62, vec3(0.95, 0.97, 0.95), 0.35 + 0.45 * fres);
    vec3 bodyCol = mix(hitCol, headSpaceCol, meniscus);
    bodyCol = mix(bodyCol, vec3(1.0, 0.86, 0.82), meniscusLine * 0.55);

    // Thick clear soda-lime green glass rim thickness at grazing edges & heavy rounded jar bottom!
    float botGlass = smoothstep(-0.82, -0.98, pLoc.y);
    bodyCol = mix(bodyCol, glassTint * 0.85, clamp(fres * 0.58 + botGlass * 0.45, 0.0, 0.78));

    // Tiny glistening condensation droplets in the upper air headspace + sharp sunlit living-room window reflections!
    float droplets = smoothstep(0.76, 0.90, vnoise2(vec2(vVal * 38.0, uVal * 24.0) + jId)) * meniscus;
    vec3 c = bodyCol + vec3(1.0, 0.98, 0.96) * (windowRefl * (0.52 + 0.48 * fres) + blinn(N, s.v, 140.0) * 0.85 + droplets * 0.45);
    return c;
  }
}`,
  ink: { ...baseInk, color: [0.22, 0.04, 0.06], color2: [0.28, 0.18, 0.08], width: 0.35, opacity: 0.16, softness: 0.85 },
};
