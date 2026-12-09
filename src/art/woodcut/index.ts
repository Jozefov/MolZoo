import { ArtStyle, baseInk } from '../types';

/**
 * Hand-Carved Wood — physical 3D chisel-gouged timber sculpture with true 3D volumetric log grain:
 * Hundreds of elongated concave chisel scoops physically carved into the mesh with crisp
 * hand-hewn ridges between cuts, slicing through true 3D volumetric annual growth rings
 * (automatically producing sweeping cathedral arches on carved sides & concentric end-grain!).
 */
export const woodcutStyle: ArtStyle = {
  id: 'woodcut',
  label: 'Carved Wood',
  category: 'sculptural',
  technique: 'Hand-carved 3D timber sculpture: real concave chisel-gouge scoops & crisp carved ridges slicing through true 3D volumetric annual growth rings and beeswax-rubbed satin sheen.',
  mesh: 'wood',
  wood: { gougeSpacing: 0.84, gougeDepth: 0.23, elongation: 2.2 },
  palette: {
    colors: [[0.64, 0.43, 0.25], [0.34, 0.20, 0.10]],
    presets: [
      ['American Walnut', '#a36e40', '#57331a'],
      ['Japanese Hinoki', '#e0be8d', '#b38852'],
      ['Rosewood & Ebony', '#85382c', '#331512'],
      ['Shou-Sugi-Ban', '#473d36', '#1a1614'],
      ['Driftwood Ash', '#bfb3a1', '#73685c'],
      ['Cherry & Mahogany', '#b55636', '#5e2416'],
    ],
  },
  art: {
    note: 'bold brutalist adze-carved sculpture: deep wide gouges and dramatic sharp hand-hewn ridges.',
    wood: { gougeSpacing: 0.96, gougeDepth: 0.23, elongation: 2.4 },
  },
  surfaceGLSL: /* glsl */ `
vec3 shadeSurface(Surface s){
  vec3 earlyWood = lin(uColA);
  vec3 lateWood  = lin(uColB);

  // True 3D volumetric timber coordinates projected into the molecule's principal log axis!
  vec3 rel = vObjPos - uFrameC;
  vec3 logX = normalize(uFrameX);
  vec3 logY = normalize(uFrameY);
  vec3 logZ = normalize(cross(logX, logY));
  float ax = dot(rel, logX);
  float ay = dot(rel, logY);
  float az = dot(rel, logZ);

  // Subtle organic timber growth warp + occasional natural wood knot swirl
  vec2 warp = vec2(
    fbm2(vec2(ax * 0.24, az * 0.32) + s.seed),
    fbm2(vec2(ax * 0.24, ay * 0.32) + s.seed + 5.3)
  ) - 0.5;
  float rLog = length(vec2(ay, az) + warp * 1.35 + vec2(0.8, -0.5));
  float ringPhase = fract(rLog * 1.75);
  // Silky natural walnut earlywood/latewood transition (subtle luxury timber, not harsh zebra stripes!)
  float ring = smoothstep(0.10, 0.42, ringPhase) * (1.0 - smoothstep(0.68, 0.96, ringPhase));

  // Fine silky longitudinal wood fibers & pores along logX
  float fiber = fbm2(vec2(ax * 0.9, (ay * 0.7 + az * 0.7) * 9.5) + s.seed * 1.7);
  float pore = vnoise2(vec2(ax * 1.6, (ay + az) * 20.0) + s.seed * 2.1);
  // Subtle end-grain darkening where chisel cuts face straight along the log axis
  float endGrain = pow(abs(dot(normalize(s.on), logX)), 2.5);

  vec3 wood = mix(lateWood, earlyWood, 0.32 + 0.46 * ring + 0.14 * fiber + 0.08 * pore);
  // Slight rich darkening on exposed end-grain cuts & inside deep carved hollows
  wood *= 1.0 - 0.26 * endGrain;
  float ao = clamp(s.phys.x, 0.0, 1.0);
  wood = mix(wood, lateWood * 0.55, smoothstep(0.15, 0.80, ao) * 0.55);

  // Subtle warm beeswax polish catching the raised carved ridge between neighboring chisel scoops!
  float ridge = clamp(s.phys.z, 0.0, 1.0);
  wood = mix(wood, earlyWood * 1.24, ridge * 0.22);

  float L = clamp((dot(s.n, normalize(KEY)) + 0.35) / 1.35, 0.0, 1.0);
  float rimL = clamp((dot(s.n, normalize(vec3(0.62, 0.40, -0.68))) + 0.3) / 1.3, 0.0, 1.0);
  vec3 c = wood * (0.36 + 0.78 * L + 0.16 * rimL);
  // Hand-rubbed beeswax satin highlight gleaming across every concave chisel scoop & sharp ridge!
  c += mix(earlyWood, vec3(1.0, 0.94, 0.84), 0.35) * blinn(s.n, s.v, 44.0) * (0.18 + 0.24 * ridge);
  gCreaseId = mod(s.facet, 1024.0);
  return c;
}`,
  ink: {
    ...baseInk,
    color: [0.16, 0.09, 0.05],
    color2: [0.24, 0.14, 0.08],
    width: 0.65,
    crease: 0.35,
    opacity: 0.28,
    softness: 0.6,
  },
};
