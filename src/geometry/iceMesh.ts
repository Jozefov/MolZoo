/**
 * Pixar-grade 3D Frozen Ice Sculpture Geometry Engine ("Frozen Ice").
 *
 * Transforms the molecule into a glistening glacial ice installation with real appended
 * 3D frozen structure (zero smooth orange blob!):
 *   - `ss = 0`: Sculpted translucent glacial ice body with crisp crystalline fracture facets
 *   - `ss = 1`: 28–44 ribbed hanging glacial icicles dripping downward from undersides & overhangs
 *   - `ss = 2`: 10–16 intricate 6-pointed dendritic 3D snowflakes perched & floating in winter air
 *   - `ss = 3`: Sharp hexagonal hoarfrost ice crystal clusters bristling upward off frozen ridges
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { buildSurface } from './surface';

export interface IceOptions {
  /** Number of hanging glacial icicles (default 34). */
  icicles?: number;
  /** Number of 6-pointed dendritic 3D snowflakes (default 14). */
  snowflakes?: number;
  /** Number of sharp upward frost crystal clusters (default 26). */
  frostSpikes?: number;
  /** Scale multiplier for frozen outgrowths (default 1.05). */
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
  const l = len(a) || 1;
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

export function buildIceMesh(mol: Molecule, options: IceOptions = {}): MeshData {
  const seed = (options.seed ?? 7) | 0;
  const growth = options.growth ?? 1.05;
  const viewX: V = norm(options.frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(options.frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(options.frameAxes?.[2] ?? [0, 0, 1]);
  const down = mul(viewY, -1);
  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);

  // 1) Sculpted crystalline glacial ice body (gentle angular facet perturbation for real ice sheen!)
  const core = buildSurface(mol, {
    sigma: 0.68,
    iso: 0.27,
    spacing: 0.21,
    maxPoints: 1.3e6,
    bondBridges: true,
    swellHetero: 1.15,
    irregular: 0.28,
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

  // Subtle crystalline glacier ridge sculpting on core body + mark as ss = 0
  const nCore = core.vertexCount;
  const nCoreIdx = core.indices.length;
  let cMinX = Infinity, cMaxX = -Infinity, cMinY = Infinity, cMaxY = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
  for (let i = 0; i < nCore; i++) {
    const px = P[3 * i], py = P[3 * i + 1], pz = P[3 * i + 2];
    const nx = N[3 * i], ny = N[3 * i + 1], nz = N[3 * i + 2];
    // Crisp faceted glacier chisel ripples
    const iceCut = Math.abs(Math.sin(px * 1.9 + py * 1.1 + seed) * Math.cos(py * 1.7 - pz * 1.4));
    const disp = (iceCut - 0.35) * 0.14;
    const x = px + nx * disp, y = py + ny * disp, z = pz + nz * disp;
    P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z;
    if (x < cMinX) cMinX = x; if (x > cMaxX) cMaxX = x;
    if (y < cMinY) cMinY = y; if (y > cMaxY) cMaxY = y;
    if (z < cMinZ) cMinZ = z; if (z > cMaxZ) cMaxZ = z;
    SU[4 * i + 3] = 0; // ss = 0: sculpted glacial ice core
    RN[2 * i] = 0.0;
  }
  const iceCtr: V = [(cMinX + cMaxX) * 0.5, (cMinY + cMaxY) * 0.5, (cMinZ + cMaxZ) * 0.5];
  const iceRad = Math.max(3.5, Math.hypot(cMaxX - cMinX, cMaxY - cMinY, cMaxZ - cMinZ) * 0.48);

  // Recompute crisp normals on the sculpted glacier body
  const accN = new Float32Array(nCore * 3);
  for (let k = 0; k < nCoreIdx; k += 3) {
    const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
    const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
    const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
    accN[3 * i0] += cx; accN[3 * i0 + 1] += cy; accN[3 * i0 + 2] += cz;
    accN[3 * i1] += cx; accN[3 * i1 + 1] += cy; accN[3 * i1 + 2] += cz;
    accN[3 * i2] += cx; accN[3 * i2 + 1] += cy; accN[3 * i2 + 2] += cz;
  }
  for (let i = 0; i < nCore; i++) {
    const l = Math.hypot(accN[3 * i], accN[3 * i + 1], accN[3 * i + 2]) || 1;
    N[3 * i] = accN[3 * i] / l; N[3 * i + 1] = accN[3 * i + 1] / l; N[3 * i + 2] = accN[3 * i + 2] / l;
  }

  const pushV = (
    pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number,
    pieceId: number, ao: number, comp: number, atomId: number,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(comp * 10, uVal, vVal, ss);
    IN.push(comp, atomId, 1, 0);
    PH.push(ao, ao, uVal, vVal);
    EL.push(0.75, 0.92, 1.0, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Add a sharp hexagonal crystalline prism spire / ribbed hanging icicle! */
  const addIceSpire = (
    origin: V, axis: V, rBase: number, length: number, segs: number,
    ss: number, ribbed: boolean, pieceId: number, comp: number, atomId: number,
  ) => {
    const [uAx, vAx, wAx] = basisFrom(axis);
    const ringsN = ribbed ? 9 : 4;
    const base = P.length / 3;
    for (let ri = 0; ri < ringsN; ri++) {
      const f = ri / (ringsN - 1);
      // Taper cleanly to a razor crystalline point at f=1, with realistic frozen water drip rings on icicles!
      let r = rBase * Math.pow(1 - f, ribbed ? 0.85 : 0.55);
      if (ribbed && f > 0.1 && f < 0.92) {
        r *= 1 + 0.16 * Math.sin(f * Math.PI * 7 + pieceId);
      }
      if (ri === ringsN - 1) r = 0.008;
      const ctr = add(origin, mul(wAx, -0.18 * rBase + f * length));
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        const pos = add(ctr, mul(rad, r));
        const nrm = ri === ringsN - 1 ? wAx : norm(add(rad, mul(wAx, 0.25)));
        pushV(pos, nrm, wAx, ss, f, j / segs, pieceId, (1 - f) * 0.35, comp, atomId);
      }
    }
    const stride = segs + 1;
    for (let ri = 0; ri < ringsN - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + ri * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /** Add a real 3D faceted crystalline hexagonal bar (building block for dendritic 6-pointed snowflakes!). */
  const addCrystalBar = (a: V, b: V, r: number, ss: number, pieceId: number) => {
    const d = sub(b, a);
    const l = len(d);
    if (l < 1e-4) return;
    const [uAx, vAx, wAx] = basisFrom(d);
    const segs = 6;
    const base = P.length / 3;
    for (let ri = 0; ri < 2; ri++) {
      const pt = ri === 0 ? a : b;
      const rr = ri === 0 ? r : r * 0.72;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        pushV(add(pt, mul(rad, rr)), rad, wAx, ss, ri, j / segs, pieceId, 0.05, 0, 0);
      }
    }
    const stride = segs + 1;
    for (let j = 0; j < segs; j++) {
      const a0 = base + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  /** Build an intricate 6-pointed 3D dendritic snowflake (`ss = 2`) with hexagonal crystal core & branched V-needles! */
  const addSnowflake = (center: V, normalDir: V, radius: number, pieceId: number) => {
    const [uAx, vAx, wAx] = basisFrom(normalDir);
    const rArm = radius * 0.062;
    const phase = hash(pieceId * 17 + seed) * Math.PI;

    // 1) Central crystalline hexagonal plate ring
    const hexPts: V[] = [];
    for (let k = 0; k < 6; k++) {
      const a = phase + (k / 6) * Math.PI * 2;
      hexPts.push(add(center, add(mul(uAx, Math.cos(a) * radius * 0.24), mul(vAx, Math.sin(a) * radius * 0.24))));
    }
    for (let k = 0; k < 6; k++) {
      addCrystalBar(hexPts[k], hexPts[(k + 1) % 6], rArm * 0.9, 2, pieceId);
    }

    // 2) Six symmetrical crystalline main arms + 2 pairs of 60° dendritic ice branches on every arm!
    for (let k = 0; k < 6; k++) {
      const a = phase + (k / 6) * Math.PI * 2;
      const dir = add(mul(uAx, Math.cos(a)), mul(vAx, Math.sin(a)));
      const tip = add(center, mul(dir, radius));
      addCrystalBar(center, tip, rArm, 2, pieceId);

      // Pair 1 (inner V-branches at 42% arm length) & Pair 2 (outer V-branches at 70% arm length)
      for (const [frac, bLen] of [[0.42, 0.44], [0.70, 0.28]] as const) {
        const node = add(center, mul(dir, radius * frac));
        for (const sgn of [-1, 1]) {
          const ba = a + sgn * (Math.PI / 3); // exact 60° hexagonal ice crystal lattice angle!
          const bDir = add(mul(uAx, Math.cos(ba)), mul(vAx, Math.sin(ba)));
          addCrystalBar(node, add(node, mul(bDir, radius * bLen)), rArm * 0.78, 2, pieceId);
        }
      }
      // Tiny diamond tip crystal facet
      const tipTop = add(tip, mul(wAx, rArm));
      const tipBot = sub(tip, mul(wAx, rArm));
      addCrystalBar(tipTop, tipBot, rArm * 0.6, 2, pieceId);
    }
  };

  // Sample vertices from the sculpted glacier body
  const nTri = nCoreIdx / 3;
  const sampleCore = (k: number) => {
    const t = Math.floor(hash(k * 23 + seed * 97) * nTri);
    const ia = IDX[3 * t];
    const pos: V = [P[3 * ia], P[3 * ia + 1], P[3 * ia + 2]];
    const nrm: V = norm([N[3 * ia], N[3 * ia + 1], N[3 * ia + 2]]);
    return { pos, nrm, comp: IN[4 * ia], atomId: IN[4 * ia + 1], upness: dot(nrm, viewY) };
  };

  let pieceCursor = 20;

  // =========================================================================
  // 2. HANGING GLACIAL ICICLES DRIPPING STRAIGHT DOWNWARD (`ss = 1`)!
  // =========================================================================
  const nIcicles = options.icicles ?? Math.min(44, Math.max(16, Math.round(mol.heavyAtomCount * 0.72)));
  const iciclePts: V[] = [];
  for (let attempt = 0; attempt < nIcicles * 12 && iciclePts.length < nIcicles; attempt++) {
    const sp = sampleCore(attempt + 100);
    // Hang icicles strictly from lower/underside ledges (`upness < -0.18`)!
    if (sp.upness > -0.18) continue;
    if (iciclePts.some((q) => len(sub(q, sp.pos)) < 0.72)) continue;
    iciclePts.push(sp.pos);

    const pid = pieceCursor++;
    const iLen = (1.15 + 2.35 * Math.pow(hash(attempt * 31 + seed), 1.2)) * growth;
    const iRad = (0.14 + 0.14 * hash(attempt * 43 + seed)) * growth;
    addIceSpire(sp.pos, down, iRad, iLen, 8, 1, true, pid, sp.comp, sp.atomId);

    // Add 1-2 smaller companion baby icicles tucked right beside tall icicles (real frozen eaves!)
    if (iLen > 1.9 && hash(attempt * 59 + seed) > 0.35) {
      const sideOff = mul(viewX, (hash(attempt * 67) > 0.5 ? 1 : -1) * iRad * 1.45);
      addIceSpire(add(sp.pos, sideOff), down, iRad * 0.58, iLen * 0.52, 6, 1, true, pid, sp.comp, sp.atomId);
    }
  }

  // =========================================================================
  // 3. SHARP HEXAGONAL HOARFROST CRYSTAL CLUSTERS ON UPPER RIDGES (`ss = 3`)!
  // =========================================================================
  const nFrost = options.frostSpikes ?? Math.min(30, Math.max(12, Math.round(mol.heavyAtomCount * 0.45)));
  const frostPts: V[] = [];
  for (let attempt = 0; attempt < nFrost * 8 && frostPts.length < nFrost; attempt++) {
    const sp = sampleCore(attempt + 4000);
    if (sp.upness < 0.05) continue;
    if (frostPts.some((q) => len(sub(q, sp.pos)) < 1.05)) continue;
    frostPts.push(sp.pos);
    const pid = pieceCursor++;
    const [uAx, vAx] = basisFrom(sp.nrm);
    const clusterN = 3 + Math.floor(hash(attempt * 19 + seed) * 3);
    for (let k = 0; k < clusterN; k++) {
      const ang = (k / clusterN) * Math.PI * 2 + hash(attempt * 29 + k) * 0.7;
      const radial = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
      const dir = norm(add(mul(sp.nrm, k === 0 ? 0.92 : 0.65), mul(radial, k === 0 ? 0.15 : 0.62)));
      const sLen = (k === 0 ? 0.92 : 0.48 + 0.42 * hash(attempt * 37 + k)) * growth;
      const sRad = (k === 0 ? 0.16 : 0.09 + 0.05 * hash(attempt * 41 + k)) * growth;
      addIceSpire(sp.pos, dir, sRad, sLen, 6, 3, false, pid, sp.comp, sp.atomId);
    }
  }

  // =========================================================================
  // 4. INTRICATE 6-POINTED 3D DENDRITIC SNOWFLAKES FLOATING & PERCHED (`ss = 2`)!
  // =========================================================================
  const nFlakes = options.snowflakes ?? 14;
  for (let i = 0; i < nFlakes; i++) {
    const ang = (i / nFlakes) * Math.PI * 2 + hash(i * 47 + seed) * 0.45;
    // Frame snowflakes closely around the frozen silhouette so every star reads crisply in the viewport!
    const dist = iceRad * (0.68 + 0.30 * hash(i * 61 + seed));
    const zSpread = (hash(i * 73 + seed) - 0.32) * iceRad * 0.55;
    const ctr = add(
      iceCtr,
      add(add(mul(viewX, Math.cos(ang) * dist), mul(viewY, Math.sin(ang) * dist * 0.85)), mul(viewZ, zSpread)),
    );
    // Tilt gently toward camera so every 6-pointed snowflake star reads crisply!
    const tiltN = norm(
      add(
        mul(viewZ, 0.82),
        add(mul(viewX, (hash(i * 83 + seed) - 0.5) * 0.55), mul(viewY, (hash(i * 97 + seed) - 0.5) * 0.55)),
      ),
    );
    const rad = (0.48 + 0.58 * hash(i * 107 + seed)) * growth;
    addSnowflake(ctr, tiltN, rad, pieceCursor++);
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
