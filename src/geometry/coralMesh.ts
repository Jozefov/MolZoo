/**
 * Living Coral Reef 3D Ecosystem Generator.
 *
 * Grows an actual multi-species Pixar-style 3D marine coral reef directly out of
 * the molecular skeleton — never a smooth blob with wallpaper dots:
 *   1. Physically 3D-sculpted calcareous brain-coral & reef-rock base (`ss = 0`, `run.x = 0`)
 *      with real displaced gyroid maze ridges & stony nodules + recomputed 3D normals.
 *   2. Plump bifurcating Acropora staghorn coral branches with rounded bulbous ivory growth
 *      tips (`ss = 0`, `run.x = 0..1`).
 *   3. Clustered colonies of round hollow tubular Tubastraea polyp chimneys & flared
 *      Montipora ruffled plating-coral shelves (`ss = 1`).
 *   4. Lush curling sea-anemone tentacle bouquets with luminous swollen bulb tips (`ss = 2`).
 *
 * Atomic coordinates are read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { buildSurface } from './surface';

export interface CoralOptions {
  /** Number of branching staghorn antler trees (default 28). */
  antlers?: number;
  /** Number of clustered polyp tube colonies (default 24 clusters × 3-4 tubes). */
  corallites?: number;
  /** Number of ruffled plating-coral shelves (default 14). */
  plates?: number;
  /** Number of waving sea-anemone tentacle bouquets (default 20). */
  anemones?: number;
  /** Number of 3D Nemo clownfish swimming around the reef (default 3). */
  fish?: number;
  /** Scale multiplier for reef outgrowths (default 1.05). */
  growth?: number;
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

function basisFrom(dir: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

/** 3D gyroid field for real physical brain-coral labyrinth ridges on the reef base! */
function gyroid(x: number, y: number, z: number): number {
  return Math.sin(x) * Math.cos(y) + Math.sin(y) * Math.cos(z) + Math.sin(z) * Math.cos(x);
}

export function buildCoralMesh(mol: Molecule, options: CoralOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const growth = options.growth ?? 1.05;
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  // 1) Calcareous reef limestone base — higher resolution so 3D brain-coral ridges sculpt crisply!
  const core = buildSurface(mol, {
    sigma: 0.64,
    iso: 0.28,
    spacing: 0.19,
    maxPoints: 1.4e6,
    bondBridges: true,
    swellHetero: 1.15,
    irregular: 0.45,
    softProbe: true,
    showHydrogens: showH,
    seed,
  });

  const P = Array.from(core.positions);
  const N = Array.from(core.normals);
  const SU = Array.from(core.surf);
  const IN = Array.from(core.info);
  const TG = Array.from(core.tangents);
  const PH = Array.from(core.phys);
  const EL = Array.from(core.elem);
  const RN = Array.from(core.run);
  const CT = Array.from(core.centers);
  const IDX = Array.from(core.indices);

  // Physically sculpt 3D brain-coral labyrinth ridges & calcareous nodules into the reef base!
  const nCoreVerts = core.vertexCount;
  const sOff = seed * 1.37;
  for (let i = 0; i < nCoreVerts; i++) {
    const px = P[3 * i], py = P[3 * i + 1], pz = P[3 * i + 2];
    const nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2];
    // Warped 3D gyroid labyrinth ridges (like real Diploria brain coral!)
    const wx = px * 2.35 + sOff + 0.55 * Math.sin(py * 1.4 + pz * 1.1);
    const wy = py * 2.35 + sOff * 0.7 + 0.55 * Math.cos(pz * 1.3 - px * 1.2);
    const wz = pz * 2.35 - sOff * 0.5 + 0.55 * Math.sin(px * 1.2 + py * 1.5);
    const g1 = gyroid(wx, wy, wz); // [-1.5, 1.5]
    const ridge = Math.abs(g1); // sharp brain-coral valleys at g1=0, plump rounded ridges elsewhere!
    const nodule = 0.5 + 0.5 * gyroid(px * 4.8 + sOff, py * 4.8, pz * 4.8);
    // Physical vertex displacement along surface normal
    const disp = (Math.min(1.0, ridge * 0.85) - 0.48) * 0.22 + (nodule - 0.5) * 0.06;
    P[3 * i] = px + nx * disp;
    P[3 * i + 1] = py + ny * disp;
    P[3 * i + 2] = pz + nz * disp;

    SU[4 * i + 3] = 0; // ss = 0: reef base
    // Store valley depth in PH.x (AO) so valleys darken organically & catch turquoise/crimson shade!
    const groove = Math.max(0, 1 - ridge * 1.35);
    PH[4 * i] = Math.min(1, PH[4 * i] * 0.65 + groove * 0.72);
    RN[2 * i] = 0.0;
  }

  // Recompute true 3D vertex normals on the sculpted core so light genuinely rakes across the ridges!
  const nCoreIdx = core.indices.length;
  const accN = new Float32Array(nCoreVerts * 3);
  for (let k = 0; k < nCoreIdx; k += 3) {
    const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
    const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
    const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    accN[3 * i0] += cx; accN[3 * i0 + 1] += cy; accN[3 * i0 + 2] += cz;
    accN[3 * i1] += cx; accN[3 * i1 + 1] += cy; accN[3 * i1 + 2] += cz;
    accN[3 * i2] += cx; accN[3 * i2 + 1] += cy; accN[3 * i2 + 2] += cz;
  }
  for (let i = 0; i < nCoreVerts; i++) {
    const l = Math.hypot(accN[3 * i], accN[3 * i + 1], accN[3 * i + 2]) || 1;
    N[3 * i] = accN[3 * i] / l;
    N[3 * i + 1] = accN[3 * i + 1] / l;
    N[3 * i + 2] = accN[3 * i + 2] / l;
  }

  const pushVert = (
    pos: V, nrm: V, tan: V, comp: number, atomId: number,
    ss: number, uVal: number, pieceId: number, ao: number, hetW: number, ctr: V,
  ) => {
    const idx = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, 0, ss);
    IN.push(comp, atomId, 1, 0);
    PH.push(ao, ao, uVal, hetW);
    EL.push(0.92, 0.42, 0.34, 0.08);
    RN.push(uVal, pieceId);
    CT.push(ctr[0], ctr[1], ctr[2]);
    return idx;
  };

  /**
   * Build a plump organic tube with a genuine rounded hemispherical bud cap
   * (for staghorn coral fingers & waving sea-anemone tentacles — never pointy spikes!).
   */
  const addOrganicTube = (
    pts: V[],
    rStart: number,
    rEnd: number,
    segs: number,
    ss: number,
    comp: number,
    atomId: number,
    pieceId: number,
    hetW: number,
    bulbTip = false,
  ) => {
    const nPts = pts.length;
    if (nPts < 2) return;
    const base = P.length / 3;
    let [uAx, vAx] = basisFrom(sub(pts[1], pts[0]));

    // Append 3 extra hemispherical cap rings beyond the tip so coral buds look round & alive!
    const lastTan = norm(sub(pts[nPts - 1], pts[nPts - 2]));
    const tipR = bulbTip ? rEnd * 1.45 : rEnd;
    const rings: { p: V; tan: V; rad: number; u: number; tipLerp: number }[] = [];

    for (let i = 0; i < nPts; i++) {
      const f = i / (nPts - 1);
      const tan = norm(
        i === 0
          ? sub(pts[1], pts[0])
          : i === nPts - 1
            ? lastTan
            : sub(pts[i + 1], pts[i - 1]),
      );
      let rad = rStart * (1 - f) + rEnd * f;
      // Subtle organic knobby bumps along coral branches
      if (!bulbTip) rad *= 1 + 0.10 * Math.sin(f * Math.PI * 5 + pieceId);
      if (bulbTip && f > 0.72) {
        rad *= 1 + 0.62 * Math.sin(((f - 0.72) / 0.28) * Math.PI * 0.78);
      }
      rings.push({ p: pts[i], tan, rad, u: f * 0.92, tipLerp: 0 });
    }
    // Hemispherical rounded coral tip dome!
    const tipBase = pts[nPts - 1];
    rings.push({ p: add(tipBase, mul(lastTan, tipR * 0.50)), tan: lastTan, rad: tipR * 0.86, u: 0.96, tipLerp: 0.38 });
    rings.push({ p: add(tipBase, mul(lastTan, tipR * 0.88)), tan: lastTan, rad: tipR * 0.48, u: 0.99, tipLerp: 0.74 });
    rings.push({ p: add(tipBase, mul(lastTan, tipR * 1.05)), tan: lastTan, rad: 0.012, u: 1.0, tipLerp: 1.0 });

    for (let ri = 0; ri < rings.length; ri++) {
      const rg = rings[ri];
      const projU = sub(uAx, mul(rg.tan, dot(uAx, rg.tan)));
      if (Math.hypot(projU[0], projU[1], projU[2]) > 1e-4) {
        uAx = norm(projU);
        vAx = norm(cross(rg.tan, uAx));
      } else {
        [uAx, vAx] = basisFrom(rg.tan);
      }
      const ao = (1 - rg.u) * 0.42;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const nrm = norm(add(mul(radial, 1 - rg.tipLerp), mul(rg.tan, rg.tipLerp)));
        const pos = add(rg.p, mul(radial, rg.rad));
        pushVert(pos, nrm, rg.tan, comp, atomId, ss, rg.u, pieceId, ao, hetW, rg.p);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /**
   * Add a smooth organic hollow tubular polyp chimney / sea-sponge barrel
   * (14-sided round scalloped lip — zero pentagonal hex-nut corners!).
   */
  const addPolypChimney = (
    origin: V,
    axis: V,
    radius: number,
    height: number,
    comp: number,
    atomId: number,
    pieceId: number,
    hetW: number,
    phase: number,
  ) => {
    const [uAx, vAx, wAx] = basisFrom(axis);
    const segs = 14;
    // Smooth swollen tubular coral vase: embedded base -> waist -> rounded flared lip -> deep inner throat
    const profile: { z: number; r: number; u: number; ao: number; wave: number }[] = [
      { z: -height * 0.28, r: radius * 1.18, u: 0.0, ao: 0.52, wave: 0.0 },
      { z: height * 0.32, r: radius * 0.94, u: 0.28, ao: 0.24, wave: 0.03 },
      { z: height * 0.78, r: radius * 1.06, u: 0.56, ao: 0.08, wave: 0.05 },
      { z: height * 1.0, r: radius * 0.98, u: 0.72, ao: 0.04, wave: 0.06 },
      { z: height * 0.92, r: radius * 0.66, u: 0.84, ao: 0.38, wave: 0.04 },
      { z: height * 0.20, r: radius * 0.24, u: 1.0, ao: 0.98, wave: 0.0 },
    ];
    const base = P.length / 3;
    for (let ri = 0; ri < profile.length; ri++) {
      const pr = profile[ri];
      const ctr = add(origin, mul(wAx, pr.z));
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const gentleWave = 1 + pr.wave * Math.sin(ang * 3 + phase) + pr.wave * 0.5 * Math.cos(ang * 5 - phase);
        const rimRipple = ri === 3 ? Math.sin(ang * 3 + phase) * height * 0.06 : 0;
        const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(add(ctr, mul(wAx, rimRipple)), mul(radial, pr.r * gentleWave));
        const nrm =
          ri <= 2
            ? radial
            : ri === 3
              ? norm(add(mul(radial, 0.55), mul(wAx, 0.85)))
              : ri === 4
                ? norm(add(mul(radial, -0.78), mul(wAx, 0.62)))
                : wAx;
        pushVert(pos, nrm, wAx, comp, atomId, 1, pr.u, pieceId, pr.ao, hetW, origin);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < profile.length - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /**
   * Add a ruffled Montipora / Turbinaria plating-coral shelf (layered scalloped marine fan
   * protruding gracefully out of the reef with ruffled wavy margins!).
   */
  const addPlatingShelf = (
    origin: V,
    outDir: V,
    radius: number,
    comp: number,
    atomId: number,
    pieceId: number,
    hetW: number,
    phase: number,
  ) => {
    const up = norm(add(outDir, [0, 0.55, 0]));
    const [uAx, vAx] = basisFrom(up);
    const nRad = 5;
    const nAng = 14;
    const span = Math.PI * 1.28; // semicircular shelf fan
    const thick = 0.13 * growth;

    const emitSheet = (sideSign: number) => {
      const base = P.length / 3;
      for (let r = 0; r <= nRad; r++) {
        const rf = r / nRad;
        for (let a = 0; a <= nAng; a++) {
          const af = a / nAng;
          const ang = (af - 0.5) * span + phase;
          const edgeFade = Math.sin(af * Math.PI);
          const dist = radius * (0.12 + 0.88 * rf) * (0.62 + 0.38 * edgeFade);
          const ruffle = rf * rf * 0.22 * growth * (Math.sin(af * Math.PI * 5 + phase) + 0.45 * Math.cos(af * Math.PI * 9));
          const cupLift = rf * rf * 0.24 * growth;
          const dir = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
          const p = add(
            add(origin, mul(dir, dist)),
            mul(up, cupLift + ruffle + sideSign * thick * (1 - 0.45 * rf)),
          );
          const nrm = norm(add(mul(up, sideSign), mul(dir, rf * 0.35)));
          const ao = (1 - rf) * 0.48 + (sideSign < 0 ? 0.36 : 0);
          // Rich saturated coral shelf with only a delicate pale living edge at the very rim
          pushVert(p, nrm, dir, comp, atomId, 0, Math.pow(rf, 3.6) * 0.58, pieceId, ao, hetW, origin);
        }
      }
      const stride = nAng + 1;
      for (let r = 0; r < nRad; r++) {
        for (let a = 0; a < nAng; a++) {
          const a0 = base + r * stride + a;
          if (sideSign > 0) {
            IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          } else {
            IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
      }
    };
    emitSheet(1);
    emitSheet(-1);
  };

  // Sample well-spaced outward-facing anchor vertices directly from the sculpted reef base
  const nTri = nCoreIdx / 3;
  const sampleCore = (k: number) => {
    const t = Math.floor(hash(k * 23 + seed * 97) * nTri);
    const ia = IDX[3 * t];
    const pos: V = [P[3 * ia], P[3 * ia + 1], P[3 * ia + 2]];
    const nrm: V = norm([N[3 * ia], N[3 * ia + 1], N[3 * ia + 2]]);
    return {
      pos,
      nrm,
      comp: IN[4 * ia],
      atomId: IN[4 * ia + 1],
      ao: PH[4 * ia],
      hetW: PH[4 * ia + 3],
    };
  };

  let pieceCursor = 10;

  // 2) Lush Branching Acropora Staghorn Coral Antlers with plump rounded ivory growth buds!
  const nAntlers = options.antlers ?? Math.min(36, Math.max(14, Math.round(mol.heavyAtomCount * 0.58)));
  const antlerPts: V[] = [];
  for (let attempt = 0; attempt < nAntlers * 6 && antlerPts.length < nAntlers; attempt++) {
    const sp = sampleCore(attempt + 101);
    if (sp.ao > 0.65) continue;
    if (antlerPts.some((q) => Math.hypot(q[0] - sp.pos[0], q[1] - sp.pos[1], q[2] - sp.pos[2]) < 1.15)) continue;
    antlerPts.push(sp.pos);

    const pid = pieceCursor++;
    const baseDir = norm(add(sp.nrm, [(hash(attempt * 7 + seed) - 0.5) * 0.45, 0.28, (hash(attempt * 11 + seed) - 0.5) * 0.45]));
    const [uAx, vAx] = basisFrom(baseDir);
    const L1 = (1.05 + 0.95 * hash(attempt * 13 + seed)) * growth;
    const r0 = (0.28 + 0.11 * hash(attempt * 17 + seed)) * growth;

    const trunk: V[] = [];
    const bendA = (hash(attempt * 19 + seed) - 0.5) * 0.55;
    const bendB = (hash(attempt * 29 + seed) - 0.5) * 0.55;
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      trunk.push(
        add(
          add(add(sp.pos, mul(baseDir, -0.22 + f * L1)), mul(uAx, bendA * f * f * L1)),
          mul(vAx, bendB * f * f * L1),
        ),
      );
    }
    addOrganicTube(trunk, r0, r0 * 0.62, 10, 0, sp.comp, sp.atomId, pid, sp.hetW, false);

    // 2-3 plump forked fingers branching organically off each staghorn trunk!
    const nForks = 2 + (hash(attempt * 31 + seed) > 0.40 ? 1 : 0);
    for (let fk = 0; fk < nForks; fk++) {
      const forkStart = trunk[2 + (fk % 3)];
      const ang = (fk * Math.PI * 2) / nForks + hash(attempt * 41 + fk * 7 + seed) * 1.4;
      const splay = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const fDir = norm(add(mul(baseDir, 0.62), mul(splay, 0.78)));
      const fLen = L1 * (0.50 + 0.34 * hash(attempt * 47 + fk * 11 + seed));
      const branch: V[] = [];
      for (let i = 0; i <= 4; i++) {
        const f = i / 4;
        branch.push(add(add(forkStart, mul(fDir, f * fLen)), mul(baseDir, 0.24 * f * f * fLen)));
      }
      addOrganicTube(branch, r0 * 0.66, r0 * 0.44, 8, 0, sp.comp, sp.atomId, pid, sp.hetW, false);
    }
  }

  // 3) Ruffled Montipora Plating-Coral Shelves tiered along exposed lobes!
  const nPlates = options.plates ?? Math.min(18, Math.max(8, Math.round(mol.heavyAtomCount * 0.28)));
  const platePts: V[] = [];
  for (let attempt = 0; attempt < nPlates * 6 && platePts.length < nPlates; attempt++) {
    const sp = sampleCore(attempt + 3001);
    if (sp.ao > 0.58) continue;
    if (platePts.some((q) => Math.hypot(q[0] - sp.pos[0], q[1] - sp.pos[1], q[2] - sp.pos[2]) < 1.55)) continue;
    platePts.push(sp.pos);
    const pid = pieceCursor++;
    const rad = (0.72 + 0.45 * hash(attempt * 29 + seed)) * growth;
    const phase = hash(attempt * 17 + seed) * Math.PI * 2;
    // Double-tiered stacked reef shelves!
    addPlatingShelf(sp.pos, sp.nrm, rad, sp.comp, sp.atomId, pid, sp.hetW, phase);
    if (hash(attempt * 43 + seed) > 0.42) {
      const upper = add(sp.pos, mul(norm(add(sp.nrm, [0, 0.5, 0])), 0.28 * growth));
      addPlatingShelf(upper, sp.nrm, rad * 0.68, sp.comp, sp.atomId, pid, sp.hetW, phase + 0.55);
    }
  }

  // 4) Organic Clustered Colonies of Round Tubular Polyp Chimneys (3-4 grouped barrels per colony!)
  const nColonies = options.corallites ?? Math.min(28, Math.max(12, Math.round(mol.heavyAtomCount * 0.48)));
  const colPts: V[] = [];
  for (let attempt = 0; attempt < nColonies * 5 && colPts.length < nColonies; attempt++) {
    const sp = sampleCore(attempt + 5001);
    if (colPts.some((q) => Math.hypot(q[0] - sp.pos[0], q[1] - sp.pos[1], q[2] - sp.pos[2]) < 1.15)) continue;
    colPts.push(sp.pos);
    const [uAx, vAx] = basisFrom(sp.nrm);
    const pid = pieceCursor++;
    const groupSize = 2 + Math.floor(hash(attempt * 13 + seed) * 3); // 2 to 4 chimneys huddled together
    for (let g = 0; g < groupSize; g++) {
      const ang = (g / groupSize) * Math.PI * 2 + hash(attempt * 19 + g * 7 + seed);
      const offsetR = g === 0 ? 0 : (0.24 + 0.14 * hash(attempt * 23 + g * 11 + seed)) * growth;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const origin = add(sp.pos, mul(radial, offsetR));
      const tiltAxis = norm(add(sp.nrm, mul(radial, g === 0 ? 0.05 : 0.34)));
      const rad = (g === 0 ? 0.22 : 0.14 + 0.06 * hash(attempt * 31 + g + seed)) * growth;
      const h = (g === 0 ? 0.38 : 0.22 + 0.18 * hash(attempt * 37 + g + seed)) * growth;
      addPolypChimney(origin, tiltAxis, rad, h, sp.comp, sp.atomId, pid, sp.hetW, ang);
    }
  }

  // 5) Lush Blooming Sea-Anemone Tentacle Bouquets!
  const nAnem = options.anemones ?? Math.min(24, Math.max(9, Math.round(mol.heavyAtomCount * 0.38)));
  const anemPts: V[] = [];
  for (let attempt = 0; attempt < nAnem * 8 && anemPts.length < nAnem; attempt++) {
    const sp = sampleCore(attempt + 12001);
    if (sp.ao > 0.62) continue;
    if (sp.hetW < 0.18 && attempt < nAnem * 3) continue;
    if (anemPts.some((q) => Math.hypot(q[0] - sp.pos[0], q[1] - sp.pos[1], q[2] - sp.pos[2]) < 1.35)) continue;
    anemPts.push(sp.pos);

    const [uAx, vAx] = basisFrom(sp.nrm);
    const pid = pieceCursor++;
    // Soft rounded polyp base holding the anemone rosette
    addPolypChimney(sp.pos, sp.nrm, 0.28 * growth, 0.24 * growth, sp.comp, sp.atomId, pid, 1.0, attempt);
    const nTent = 10 + Math.floor(hash(attempt * 37 + seed) * 5);
    for (let ti = 0; ti < nTent; ti++) {
      const innerRing = ti % 3 === 0;
      const ang = (ti / nTent) * Math.PI * 2 + hash(attempt * 17 + ti * 5 + seed) * 0.35;
      const outward = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const swirl = add(mul(uAx, -Math.sin(ang)), mul(vAx, Math.cos(ang)));
      const tLen = (innerRing ? 0.56 : 0.72 + 0.38 * hash(attempt * 53 + ti * 11 + seed)) * growth;
      const tPts: V[] = [];
      for (let k = 0; k <= 5; k++) {
        const f = k / 5;
        const spread = innerRing ? 0.34 : 0.64;
        const lift = innerRing ? 0.88 : 0.68;
        tPts.push(
          add(
            add(
              add(sp.pos, mul(sp.nrm, 0.14 + f * tLen * lift)),
              mul(outward, (0.08 + spread * f * f) * tLen),
            ),
            mul(swirl, 0.22 * Math.sin(f * Math.PI) * tLen),
          ),
        );
      }
      addOrganicTube(tPts, 0.082 * growth, 0.044 * growth, 7, 2, sp.comp, sp.atomId, pid, 1.0, true);
    }
  }

  // 6) Playful 3D Pixar "Nemo" Clownfish swimming gracefully in side-profile across the living coral reef (`ss = 3`)!
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);

  const addClownfish = (center: V, swimDir: V, scale: number, pid: number) => {
    const fwd = norm(swimDir);
    let up = sub(viewY, mul(fwd, dot(viewY, fwd)));
    if (len(up) < 0.12) up = sub(viewZ, mul(fwd, dot(viewZ, fwd)));
    up = norm(up);
    const side = norm(cross(fwd, up));
    up = norm(cross(side, fwd));

    const bodyLen = 1.65 * scale;
    const bodyH = 0.46 * scale;
    const bodyW = 0.25 * scale;

    // 6a) Plump, gently swimming S-curved clownfish body + flared caudal tail fin!
    // u = 0 (snout nose) -> 0.78 (tail peduncle) -> 1.0 (flared rounded tail fin edge!)
    const NU = 16;
    const NV = 16;
    const base = P.length / 3;
    for (let iu = 0; iu <= NU; iu++) {
      const u = iu / NU;
      // Cute tail wag S-curve!
      const wag = Math.sin(u * Math.PI * 1.65 + pid) * 0.14 * scale * u * u;
      let hProf: number;
      let wProf: number;
      if (u <= 0.78) {
        // Plump teardrop clownfish torso (nose u=0 -> fat belly u=0.35 -> narrow tail wrist u=0.78)
        const t = u / 0.78;
        hProf = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.92 + (t > 0.85 ? 0.16 : 0);
        wProf = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.95;
      } else {
        // Broad rounded clownfish fan tail fin (u = 0.78..1.0)!
        const tf = (u - 0.78) / 0.22;
        hProf = 0.24 + 0.68 * Math.sin(tf * Math.PI * 0.72);
        wProf = 0.16 * (1 - 0.72 * tf);
      }
      if (iu === 0) { hProf = 0.02; wProf = 0.02; }
      if (iu === NU) { wProf = 0.012; }

      const spine = add(add(center, mul(fwd, (0.45 - u) * bodyLen)), mul(side, wag));
      for (let iv = 0; iv <= NV; iv++) {
        const v = iv / NV; // 0 = top dorsal spine, 0.25 = right flank, 0.5 = belly, 0.75 = left flank
        const ang = v * Math.PI * 2;
        const cy = Math.cos(ang); // +1 top, -1 belly
        const cx = Math.sin(ang); // +1 right flank, -1 left flank
        const pos = add(add(spine, mul(up, cy * bodyH * hProf)), mul(side, cx * bodyW * wProf));
        const nrm = norm(add(add(mul(up, cy / Math.max(0.15, hProf)), mul(side, cx / Math.max(0.12, wProf))), mul(fwd, iu === 0 ? 1.5 : 0)));
        // Pack `cy` in `hetW` (`s.phys.w`) and `u` (nose=0..tail=1) in `run.x` so shader paints Nemo's exact stripes & shiny eyes!
        pushVert(pos, nrm, fwd, 0, 0, 3, u, pid, 0.08, cy, spine);
      }
    }
    const stride = NV + 1;
    for (let iu = 0; iu < NU; iu++) {
      for (let iv = 0; iv < NV; iv++) {
        const a0 = base + iu * stride + iv;
        IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
      }
    }

    // 6b) Sculpted double-sided Dorsal Crest Fin + Ventral Fin + Cute Flapping Pectoral Fins!
    const addFin = (pts: [V, number][], nHint: V, finTag: number) => {
      for (const sgn of [1, -1]) {
        const fn = mul(norm(nHint), sgn);
        const fBase = P.length / 3;
        for (const [pt, edgeDist] of pts) {
          // Encode `finTag` (> 1.5) in hetW (`s.phys.w`) & `edgeDist` (0=root..1=black fin tip) in `run.x`!
          pushVert(add(pt, mul(fn, 0.012 * scale)), fn, fwd, 0, 0, 3, edgeDist, pid, 0.05, finTag, center);
        }
        for (let k = 1; k < pts.length - 1; k++) {
          if (sgn > 0) IDX.push(fBase, fBase + k, fBase + k + 1);
          else IDX.push(fBase, fBase + k + 1, fBase + k);
        }
      }
    };

    // Rounded clownfish twin-lobed dorsal crest fin on top back!
    addFin(
      [
        [add(add(center, mul(fwd, 0.14 * bodyLen)), mul(up, bodyH * 0.62)), 0.0],
        [add(add(center, mul(fwd, 0.06 * bodyLen)), mul(up, bodyH * 1.24)), 1.0],
        [add(add(center, mul(fwd, -0.10 * bodyLen)), mul(up, bodyH * 1.15)), 0.95],
        [add(add(center, mul(fwd, -0.24 * bodyLen)), mul(up, bodyH * 1.08)), 1.0],
        [add(add(center, mul(fwd, -0.32 * bodyLen)), mul(up, bodyH * 0.42)), 0.0],
      ],
      side,
      2.5,
    );
    // Cute rounded pectoral side fins (slightly asymmetric like Nemo's lucky fin!)
    for (const fSide of [-1, 1]) {
      const lucky = fSide < 0 ? 0.78 : 1.08;
      const root = add(add(center, mul(fwd, 0.08 * bodyLen)), add(mul(side, fSide * bodyW * 0.72), mul(up, -bodyH * 0.16)));
      const out = norm(add(add(mul(side, fSide * 0.78), mul(fwd, -0.45)), mul(up, -0.25)));
      const finUp = norm(cross(out, mul(fwd, fSide)));
      addFin(
        [
          [root, 0.0],
          [add(add(root, mul(out, 0.36 * scale * lucky)), mul(up, 0.16 * scale * lucky)), 0.92],
          [add(root, mul(out, 0.46 * scale * lucky)), 1.0],
          [add(add(root, mul(out, 0.34 * scale * lucky)), mul(up, -0.18 * scale * lucky)), 0.94],
        ],
        finUp,
        2.5,
      );
    }
  };

  // Place 3 playful Nemo clownfish swimming right outside the reef around exposed lobes & anemones!
  const nFish = options.fish ?? 3;
  // Compute reef bounding center & radius so clownfish swim clearly in open water right beside the coral!
  let cMinX = Infinity, cMaxX = -Infinity, cMinY = Infinity, cMaxY = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
  for (let i = 0; i < nCoreVerts; i++) {
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    if (x < cMinX) cMinX = x; if (x > cMaxX) cMaxX = x;
    if (y < cMinY) cMinY = y; if (y > cMaxY) cMaxY = y;
    if (z < cMinZ) cMinZ = z; if (z > cMaxZ) cMaxZ = z;
  }
  const reefCtr: V = [(cMinX + cMaxX) * 0.5, (cMinY + cMaxY) * 0.5, (cMinZ + cMaxZ) * 0.5];
  const reefRad = Math.max(3.5, Math.hypot(cMaxX - cMinX, cMaxY - cMinY, cMaxZ - cMinZ) * 0.48);

  const fishSlots: { ang: number; elev: number; zOff: number; sc: number; dirSign: number }[] = [
    { ang: 0.72, elev: 0.62, zOff: 0.35, sc: 1.12, dirSign: -1 }, // Hero Nemo swimming playfully across upper-right!
    { ang: 2.55, elev: 0.42, zOff: 0.28, sc: 0.86, dirSign: 1 },  // Companion clownfish near upper-left!
    { ang: -0.95, elev: -0.35, zOff: 0.38, sc: 0.78, dirSign: -1 }, // Little Marlin/Nemo gliding near lower-right!
  ];
  for (let fi = 0; fi < Math.min(nFish, fishSlots.length); fi++) {
    const sl = fishSlots[fi];
    const dist = reefRad * (0.96 + 0.14 * hash(fi * 29 + seed));
    const fPos = add(
      reefCtr,
      add(
        add(mul(viewX, Math.cos(sl.ang) * dist), mul(viewY, sl.elev * reefRad * 0.85)),
        mul(viewZ, sl.zOff * reefRad * 0.65),
      ),
    );
    const swimDir = norm(add(add(mul(viewX, sl.dirSign * 0.94), mul(viewY, 0.24 * (fi % 2 === 0 ? 1 : -1))), mul(viewZ, 0.18)));
    addClownfish(fPos, swimDir, sl.sc * growth, pieceCursor++);
  }

  return {
    positions: new Float32Array(P),
    normals: new Float32Array(N),
    surf: new Float32Array(SU),
    info: new Float32Array(IN),
    tangents: new Float32Array(TG),
    phys: new Float32Array(PH),
    elem: new Float32Array(EL),
    run: new Float32Array(RN),
    centers: new Float32Array(CT),
    indices: new Uint32Array(IDX),
    vertexCount: P.length / 3,
  };
}
