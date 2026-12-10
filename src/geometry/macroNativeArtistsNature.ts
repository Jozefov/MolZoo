/**
 * Modality-Native 3D Redrawers & Motif-Anchored Art Engines for Nature, Tactile Materials,
 * and Master Painters (`velvet`, `frosted`, `crystal`, `iridescent`, `coral`, `woodcut`,
 * `botanical`, `matisse`, `picasso`, `warhol`, `klimt`, `vangogh`, `hokusai`, `kandinsky`,
 * `monet`, `dali`, `basquiat`).
 *
 * Every builder operates in true 1:1 Angstrom world space directly from `MacroMotifs`
 * (per-turn alpha-helices, individual beta-strands, grouped whole beta-sheets, loops,
 * and DNA/RNA double-helix rails & base pairs) so each style adapts its own structural
 * granularity to the biology. Atomic coordinates (`mol.coords`) are never mutated.
 */
import type { MeshData } from './moleculeMesh';
import { mergeMeshData } from './proteinRibbon';
import { meltMesh } from './dali';
import {
  basisFromDir,
  MacroMotifs,
  V3,
  vAdd,
  vCross,
  vDot,
  vLerp,
  vMul,
  vNorm,
  vSub,
} from './macroMotifs';
import { hash1, MacroMeshBuilder } from './macroNativeFoodFolkCraft';

// =========================================================================
// 1. PLUSH FUR (`velvet`): Real 1:1 ribbon/ladder core carpeted in 16,000+ curved 3D hairs!
// =========================================================================
export function buildMacroFur(baseRibbon: MeshData, motifs: MacroMotifs, seed: number, artBoost = 1.0): MeshData {
  if (baseRibbon.vertexCount < 3 || baseRibbon.indices.length < 3) return baseRibbon;

  // Build undercoat copy with dark velvet root (`run.x = 0.08`)
  const b = new MacroMeshBuilder();
  const baseVCount = baseRibbon.vertexCount;
  const P = baseRibbon.positions;
  const N = baseRibbon.normals;
  const TG = baseRibbon.tangents;
  const IN = baseRibbon.info;
  const IDX = baseRibbon.indices;

  // Compute triangle areas so hair density distributes uniformly across helices, sheets & nucleic rails!
  const triCount = IDX.length / 3;
  const cdf = new Float64Array(triCount);
  let totalArea = 0;
  for (let t = 0; t < triCount; t++) {
    const ia = IDX[3 * t], ib = IDX[3 * t + 1], ic = IDX[3 * t + 2];
    const ax = P[3 * ia], ay = P[3 * ia + 1], az = P[3 * ia + 2];
    const e1x = P[3 * ib] - ax, e1y = P[3 * ib + 1] - ay, e1z = P[3 * ib + 2] - az;
    const e2x = P[3 * ic] - ax, e2y = P[3 * ic + 1] - ay, e2z = P[3 * ic + 2] - az;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    totalArea += 0.5 * Math.hypot(cx, cy, cz);
    cdf[t] = totalArea;
  }
  if (totalArea < 1e-4) return baseRibbon;

  // Scale fiber count & physical length gracefully to macromolecule size
  const strandBudget = Math.round((motifs.lod < 0.55 ? 11500 : 16500) * (artBoost > 1 ? 1.15 : 1.0));
  const fiberLen = Math.max(0.85, Math.min(1.85, motifs.radius * 0.058)) * (artBoost > 1 ? 1.32 : 1.0);
  const fiberHalfW = fiberLen * 0.088;

  // Copy sleek velvet undercoat with run.x = 0.08
  const underRun = new Float32Array(baseVCount * 2);
  const underPhys = new Float32Array(baseVCount * 4);
  for (let i = 0; i < baseVCount; i++) {
    underRun[2 * i] = 0.08;
    underRun[2 * i + 1] = i;
    underPhys[4 * i + 3] = baseRibbon.surf[4 * i + 3] > 0.5 ? 0.55 : 0.25;
  }
  const undercoat: MeshData = { ...baseRibbon, run: underRun, phys: underPhys };

  const findTri = (uArea: number): number => {
    let lo = 0, hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < uArea) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  // Emit ultra-efficient 5-vertex curved tapered velvet hair blades (3 triangles per hair!)
  for (let s = 0; s < strandBudget; s++) {
    const r0 = hash1(s * 73 + seed * 19 + 1);
    const r1 = hash1(s * 137 + seed * 31 + 2);
    const r2 = hash1(s * 211 + seed * 47 + 3);
    const r3 = hash1(s * 307 + seed * 59 + 4);

    const ti = findTri(r0 * totalArea);
    const ia = IDX[3 * ti], ib = IDX[3 * ti + 1], ic = IDX[3 * ti + 2];
    let u = r1, v = r2;
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;

    const root: V3 = [
      P[3 * ia] * w + P[3 * ib] * u + P[3 * ic] * v,
      P[3 * ia + 1] * w + P[3 * ib + 1] * u + P[3 * ic + 1] * v,
      P[3 * ia + 2] * w + P[3 * ib + 2] * u + P[3 * ic + 2] * v,
    ];
    const nrm = vNorm([
      N[3 * ia] * w + N[3 * ib] * u + N[3 * ic] * v,
      N[3 * ia + 1] * w + N[3 * ib + 1] * u + N[3 * ic + 1] * v,
      N[3 * ia + 2] * w + N[3 * ib + 2] * u + N[3 * ic + 2] * v,
    ]);
    const flowT = vNorm([
      TG[3 * ia] * w + TG[3 * ib] * u + TG[3 * ic] * v,
      TG[3 * ia + 1] * w + TG[3 * ib + 1] * u + TG[3 * ic + 1] * v,
      TG[3 * ia + 2] * w + TG[3 * ib + 2] * u + TG[3 * ic + 2] * v,
    ]);
    const entIdx = IN[4 * ia];
    const ssTone = baseRibbon.surf[4 * ia + 3] > 1.5 ? 0.78 : baseRibbon.surf[4 * ia + 3] > 0.5 ? 0.48 : 0.18;

    const [uAx, vAx] = basisFromDir(nrm, flowT);
    const jitterAng = r3 * Math.PI * 2;
    const jitter = vAdd(vMul(uAx, Math.cos(jitterAng)), vMul(vAx, Math.sin(jitterAng)));
    const lenMul = 0.72 + 0.56 * hash1(s * 419 + seed);
    const L = fiberLen * lenMul;

    // Silky curved comb sweep along backbone tangent!
    const dir0 = vNorm(vAdd(nrm, vMul(jitter, 0.24)));
    const dir1 = vNorm(vAdd(vAdd(nrm, vMul(flowT, 0.48)), vMul(jitter, 0.34)));
    const mid = vAdd(root, vMul(dir0, L * 0.52));
    const tip = vAdd(mid, vMul(dir1, L * 0.54));
    const side = vNorm(vCross(dir1, vAdd(uAx, vMul(vAx, 0.3))));
    const hw0 = fiberHalfW;
    const hw1 = fiberHalfW * 0.56;

    const baseV = b.P.length / 3;
    const phys: [number, number, number, number] = [0.2, 0, 0, ssTone];
    b.pushV(vAdd(root, vMul(side, -hw0)), nrm, dir0, 1, 0.0, 0, s, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, 0.0);
    b.pushV(vAdd(root, vMul(side, hw0)), nrm, dir0, 1, 0.0, 1, s, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, 0.0);
    b.pushV(vAdd(mid, vMul(side, -hw1)), nrm, dir1, 1, 0.52, 0, s, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, 0.52);
    b.pushV(vAdd(mid, vMul(side, hw1)), nrm, dir1, 1, 0.52, 1, s, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, 0.52);
    b.pushV(tip, nrm, dir1, 1, 1.0, 0.5, s, entIdx, 1, phys, [0.5, 0.5, 0.5, 0], 0, 1.0);
    b.IDX.push(baseV, baseV + 1, baseV + 2, baseV + 1, baseV + 3, baseV + 2, baseV + 2, baseV + 3, baseV + 4);
  }

  return mergeMeshData([undercoat, b.finish()]);
}

// =========================================================================
// 2. FROZEN ICE (`frosted`): Translucent glacier-encrusted fold + hanging icicles + frost crowns + 3D snowflakes!
// =========================================================================
export function buildMacroFrosted(baseRibbon: MeshData, motifs: MacroMotifs, seed: number, frameAxes: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const down = vMul(vNorm(viewY), -1);

  // Recode base ribbon cleanly as `ss = 0` (sculpted translucent glacier ice body with internal fracture veins!)
  const iceSU = new Float32Array(baseRibbon.surf);
  const icePH = new Float32Array(baseRibbon.phys);
  for (let i = 0; i < baseRibbon.vertexCount; i++) {
    iceSU[4 * i + 3] = 0;
    icePH[4 * i] = 0.25 + 0.35 * Math.abs(baseRibbon.surf[4 * i + 2] - 0.5) * 2;
  }
  const iceBody: MeshData = { ...baseRibbon, surf: iceSU, phys: icePH };

  // Helper: ribbed hanging glacial icicle (`ss = 1`) dripping straight down (`-viewY`)
  const addIcicle = (top: V3, length: number, rad: number, entIdx: number) => {
    const [u, v] = basisFromDir(down);
    const prof: [number, number, number, number][] = [
      [rad * 1.15, -rad * 0.3, 0.2, 0],
      [rad * 0.92, length * 0.16, 0.25, 0.2],
      [rad * 0.68, length * 0.42, 0.3, 0.5],
      [rad * 0.42, length * 0.72, 0.35, 0.78],
      [rad * 0.14, length * 0.94, 0.4, 0.95],
      [0.015, length, 0.45, 1.0],
    ];
    b.addLathe(top, u, v, down, prof, 8, 1, b.nextPiece(), entIdx, [0, 0, 0, 0], (ang, pf) =>
      1 + 0.12 * Math.sin(ang * 5 + pf * 4) * (1 - pf),
    );
  };

  // Helper: sharp hexagonal hoarfrost crystal cluster (`ss = 3`)
  const addFrostCluster = (pos: V3, dir: V3, scale: number, entIdx: number, salt: number) => {
    const [u, v, w] = basisFromDir(dir);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + salt;
      const tilt = k === 0 ? 0.05 : 0.48;
      const d = vNorm(vAdd(w, vMul(vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a))), tilt)));
      const [su, sv] = basisFromDir(d);
      const len = scale * (k === 0 ? 1.0 : 0.68);
      const r = scale * 0.19;
      b.addLathe(pos, su, sv, d, [[r, 0, 0.2, 0], [r * 0.85, len * 0.78, 0.3, 0.78], [0.015, len, 0.4, 1.0]], 6, 3, b.nextPiece(), entIdx);
    }
  };

  // Helper: 6-pointed dendritic 3D snowflake (`ss = 2`) facing camera cleanly!
  const addSnowflake = (ctr: V3, R: number, entIdx: number, spin: number) => {
    const pid = b.nextPiece();
    const thick = R * 0.075;
    for (let arm = 0; arm < 6; arm++) {
      const a = (arm / 6) * Math.PI * 2 + spin;
      const dir = vAdd(vMul(viewX, Math.cos(a)), vMul(viewY, Math.sin(a)));
      const side = vAdd(vMul(viewX, -Math.sin(a)), vMul(viewY, Math.cos(a)));
      b.addBox(vAdd(ctr, vMul(dir, R * 0.5)), dir, side, viewZ, R * 0.5, thick, thick * 0.85, 2, pid, entIdx, 0.5);
      // Dendritic side branches on each arm!
      for (const bf of [0.48, 0.74]) {
        const bOrig = vAdd(ctr, vMul(dir, R * bf));
        const bLen = R * (bf < 0.6 ? 0.34 : 0.22);
        for (const sgn of [-1, 1]) {
          const bDir = vNorm(vAdd(vMul(dir, 0.55), vMul(side, sgn * 0.84)));
          const bSide = vNorm(vCross(viewZ, bDir));
          b.addBox(vAdd(bOrig, vMul(bDir, bLen * 0.5)), bDir, bSide, viewZ, bLen * 0.5, thick * 0.75, thick * 0.75, 2, pid, entIdx, 0.5);
        }
      }
    }
  };

  // Place bolder ribbed icicles on underside-facing helix turns, loops & nucleic rails + frost crowns on upper ridges!
  const icicleMax = Math.round(34 * motifs.lod);
  let icicles = 0;
  for (const hx of motifs.helices) {
    for (const t of hx.turns) {
      if (icicles < icicleMax && vDot(t.radial, down) > 0.12 && (hx.index + t.turnIndex) % 2 === 0) {
        addIcicle(vAdd(t.caPos, vMul(down, 0.35)), 3.4 + 2.8 * hash1(hx.index * 17 + t.turnIndex + seed), 0.54, hx.entityIdx);
        icicles++;
      } else if (vDot(t.radial, viewY) > 0.18 && (hx.index + t.turnIndex) % 2 === 1) {
        addFrostCluster(vAdd(t.caPos, vMul(t.radial, 0.35)), t.radial, 2.25, hx.entityIdx, hx.index + t.turnIndex);
      }
    }
  }
  for (const st of motifs.strands) {
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    if (st.index % 2 === 0) {
      addFrostCluster(vAdd(sp.pos, vMul(sp.binormal, 0.35)), sp.binormal, 2.15, st.entityIdx, st.index + seed);
    } else if (icicles < icicleMax + 8) {
      addIcicle(sp.pos, 3.2 + 2.2 * hash1(st.index * 13 + seed), 0.48, st.entityIdx);
      icicles++;
    }
  }
  for (const rl of motifs.rails) {
    const step = Math.max(2, Math.floor(rl.spine.length / 8));
    for (let i = 1; i < rl.spine.length - 1; i += step) {
      const sp = rl.spine[i];
      if (i % (step * 2) === 1) addIcicle(sp.pos, 3.2 + 2.0 * hash1(i + seed), 0.48, rl.entityIdx);
      else addFrostCluster(sp.pos, sp.normal, 2.05, rl.entityIdx, i + seed);
    }
  }

  // Float 8 crisp 3D dendritic snowflakes gently around the perimeter
  const sfCount = 8;
  const sfEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  for (let i = 0; i < sfCount; i++) {
    const ang = (i / sfCount) * Math.PI * 2 + 0.35 + hash1(i * 11 + seed) * 0.3;
    const dist = motifs.radius * (0.94 + 0.24 * hash1(i * 23 + seed));
    const zOff = (hash1(i * 31 + seed) - 0.5) * motifs.radius * 0.45;
    const pos = vAdd(
      motifs.center,
      vAdd(vMul(viewX, Math.cos(ang) * dist), vAdd(vMul(viewY, Math.sin(ang) * dist), vMul(viewZ, zOff))),
    );
    addSnowflake(pos, Math.max(1.2, motifs.radius * (0.065 + 0.03 * hash1(i * 41 + seed))), sfEnt, i * 0.4);
  }

  return mergeMeshData([iceBody, b.finish()]);
}

// =========================================================================
// 3. CRYSTAL (`crystal`): Hexagonal quartz spire clusters on helices + sharp faceted crystal blades!
// =========================================================================
export function buildMacroCrystal(baseRibbon: MeshData, motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();

  const addQuartzSpire = (base: V3, dir: V3, length: number, rad: number, ss: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(dir);
    const sides = 6;
    const tipZ = length;
    const shZ = length * 0.72;
    const ring = (z: number, r: number): V3[] => {
      const pts: V3[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        pts.push(vAdd(base, vAdd(vMul(w, z), vAdd(vMul(u, Math.cos(a) * r), vMul(v, Math.sin(a) * r)))));
      }
      return pts;
    };
    const r0 = ring(0, rad);
    const r1 = ring(shZ, rad * 0.88);
    const tip = vAdd(base, vMul(w, tipZ));
    const pid = b.nextPiece();
    for (let s = 0; s < sides; s++) {
      const ns = (s + 1) % sides;
      // Faceted hexagonal shaft face
      const nShaft = vNorm(vCross(vSub(r0[ns], r0[s]), vSub(r1[s], r0[s])));
      const fid1 = b.nextFacet();
      const v0 = b.P.length / 3;
      b.pushV(r0[s], nShaft, w, ss, 0, s / sides, pid, entIdx, 1, [0.2, 0.2, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r0[ns], nShaft, w, ss, 0, ns / sides, pid, entIdx, 1, [0.2, 0.2, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r1[ns], nShaft, w, ss, 0.72, ns / sides, pid, entIdx, 1, [0.3, 0.4, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r1[s], nShaft, w, ss, 0.72, s / sides, pid, entIdx, 1, [0.3, 0.4, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.IDX.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);

      // Pyramidal crystal termination face
      const nPyr = vNorm(vCross(vSub(r1[ns], r1[s]), vSub(tip, r1[s])));
      const fid2 = b.nextFacet();
      const v1 = b.P.length / 3;
      b.pushV(r1[s], nPyr, w, ss, 0.72, s / sides, pid, entIdx, 1, [0.4, 0.7, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.pushV(r1[ns], nPyr, w, ss, 0.72, ns / sides, pid, entIdx, 1, [0.4, 0.7, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.pushV(tip, nPyr, w, ss, 1.0, 0.5, pid, entIdx, 1, [0.6, 1.0, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.IDX.push(v1, v1 + 1, v1 + 2);
    }
  };

  // Sprout bold radiating hexagonal amethyst-quartz crystal spires directly off α-helix turns, β-sheets & DNA rungs!
  const stepH = motifs.lod < 0.6 ? 2 : 1;
  for (const hx of motifs.helices) {
    for (let ti = 0; ti < hx.turns.length; ti += stepH) {
      const t = hx.turns[ti];
      const len = 4.2 + 2.6 * hash1(hx.index * 19 + ti + seed);
      addQuartzSpire(t.caPos, t.radial, len, 0.92, 1, hx.entityIdx);
      if (ti % 2 === 0) {
        const d2 = vNorm(vAdd(t.radial, vMul(t.axisDir, 0.55)));
        addQuartzSpire(t.caPos, d2, len * 0.72, 0.68, 2, hx.entityIdx);
      }
    }
  }
  for (const st of motifs.strands) {
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
    addQuartzSpire(sp.pos, outB, 3.8 + 1.8 * hash1(st.index * 11 + seed), 0.85, 2, st.entityIdx);
  }
  const bpStep = motifs.basePairs.length > 36 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    addQuartzSpire(bp.mid, bp.normal, 3.2 + 1.4 * hash1(i * 13 + seed), 0.72, bp.isPurine ? 2 : 1, bp.entityIdx);
  }

  return mergeMeshData([baseRibbon, b.finish()]);
}

// =========================================================================
// 4. SOAP BUBBLE (`iridescent`): Pearlescent coalescing soap-bubble chains along helices + floating bubbles!
// =========================================================================
export function buildMacroSoapBubble(baseRibbon: MeshData, motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();
  const lat = motifs.lod < 0.6 ? 8 : 11;
  const lon = motifs.lod < 0.6 ? 12 : 16;

  // Coalescing iridescent hero soap bubbles clinging along every α-helix turn!
  const stepH = motifs.helices.reduce((s, h) => s + h.turns.length, 0) > 65 ? 2 : 1;
  for (const hx of motifs.helices) {
    for (let ti = 0; ti < hx.turns.length; ti += stepH) {
      const t = hx.turns[ti];
      const R = 2.15 + 1.05 * hash1(hx.index * 13 + ti + seed);
      const pos = vAdd(t.axisPos, vMul(t.radial, t.radius * 0.58));
      b.addSphere(pos, R, lat, lon, 1, b.nextPiece(), hx.entityIdx);
    }
  }
  // Shimmering hero bubbles perched on β-sheet centers & DNA base-pairs
  for (const sh of motifs.sheets) {
    b.addSphere(vAdd(sh.center, vMul(sh.normal, 1.4)), 2.85, lat, lon, 2, b.nextPiece(), sh.entityIdx);
  }
  const bpStep = motifs.basePairs.length > 36 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addSphere(bp.mid, bp.isPaired ? 1.85 : 1.35, lat, lon, 1, b.nextPiece(), bp.entityIdx);
  }
  // Float 12 larger free iridescent soap bubbles drifting around the silhouette
  const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * Math.PI * 2 + seed;
    const phi = (hash1(i * 29 + seed) - 0.5) * 1.8;
    const dist = motifs.radius * (0.90 + 0.28 * hash1(i * 37 + seed));
    const p: V3 = [
      motifs.center[0] + Math.cos(th) * Math.cos(phi) * dist,
      motifs.center[1] + Math.sin(phi) * dist,
      motifs.center[2] + Math.sin(th) * Math.cos(phi) * dist,
    ];
    b.addSphere(p, 1.35 + 1.45 * hash1(i * 43 + seed), 9, 14, 2, b.nextPiece(), ent0);
  }

  return mergeMeshData([baseRibbon, b.finish()]);
}

// =========================================================================
// 5. CORAL REEF (`coral`): Staghorn helices + ruffled plating Montipora β-sheets + anemones + Nemo clownfish!
// =========================================================================
export function buildMacroCoral(motifs: MacroMotifs, seed: number, frameAxes: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;

  // Helper: branching Acropora staghorn coral antler (`ss = 0` rich reef orange -> calcified ivory growing tips!)
  const addStaghorn = (origin: V3, dir: V3, len: number, rad: number, entIdx: number, salt: number) => {
    const fwd = vNorm(dir);
    const [u, v] = basisFromDir(fwd);
    const mid = vAdd(origin, vMul(fwd, len * 0.52));
    const tip = vAdd(mid, vMul(vNorm(vAdd(fwd, vMul(u, 0.35))), len * 0.56));
    b.addTube([origin, mid, tip], (f) => rad * (1 - 0.38 * f), 8, 0, b.nextPiece(), entIdx, {
      capEnds: true,
      runXFn: (f) => 0.08 + 0.86 * f,
      physFn: () => [0.14, 0, 0, 0],
    });
    // Secondary fork branch
    const forkDir = vNorm(vAdd(fwd, vAdd(vMul(u, -0.58), vMul(v, (salt % 2 === 0 ? 0.38 : -0.38)))));
    const forkTip = vAdd(mid, vMul(forkDir, len * 0.62));
    b.addTube([mid, forkTip], (f) => rad * 0.74 * (1 - 0.35 * f), 7, 0, b.nextPiece(), entIdx, {
      capEnds: true,
      runXFn: (f) => 0.14 + 0.82 * f,
      physFn: () => [0.14, 0, 0, 0],
    });
  };

  // Helper: clustered round tubular polyp chimney (`ss = 1` coral sides, pale rim, crimson inner throat!)
  const addPolypChimney = (origin: V3, dir: V3, height: number, rad: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(dir);
    const prof: [number, number, number, number][] = [
      [rad * 0.85, 0, 0.25, 0],
      [rad * 0.92, height * 0.55, 0.18, 0.45],
      [rad * 1.12, height * 0.85, 0.12, 0.68],
      [rad * 0.78, height * 0.95, 0.40, 0.82],
      [rad * 0.32, height * 0.65, 0.85, 0.96],
    ];
    b.addLathe(origin, u, v, w, prof, 10, 1, b.nextPiece(), entIdx);
  };

  // Helper: blooming luminous golden sea-anemone tentacle bouquet (`ss = 2`, `runX = 0..1`!)
  const addAnemone = (ctr: V3, up: V3, R: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(up);
    const count = 10;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const out = vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a)));
      const p0 = vAdd(ctr, vMul(out, R * 0.18));
      const p1 = vAdd(ctr, vAdd(vMul(out, R * 0.62), vMul(w, R * 0.68)));
      const p2 = vAdd(ctr, vAdd(vMul(out, R * 1.05), vMul(w, R * 1.15)));
      b.addTube([p0, p1, p2], (f) => R * (0.16 * (1 - 0.25 * f) + (f > 0.78 ? 0.10 : 0)), 6, 2, b.nextPiece(), entIdx, {
        capEnds: true,
        runXFn: (f) => f,
        physFn: () => [0.1, 0, 0, 0],
      });
    }
  };

  // Helper: playful Pixar 3D "Nemo" Clownfish (`ss = 3`) swimming beside the coral reef!
  const addNemo = (ctr: V3, swimDir: V3, upDir: V3, length: number, entIdx: number) => {
    const fwd = vNorm(swimDir);
    const up = vNorm(vSub(upDir, vMul(fwd, vDot(upDir, fwd))));
    const side = vNorm(vCross(fwd, up));
    const pid = b.nextPiece();
    // Plump clownfish body & flared tail fin (`u = 0` nose -> `1` tail tip; `phys.w = vertical height -1..+1`)
    const rings = 10;
    const segs = 12;
    const stride = segs + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    for (let i = 0; i <= rings; i++) {
      const f = i / rings; // 0 = snout, 1 = tail tip
      const x = (0.5 - f) * length;
      const bodyH = f < 0.76 ? Math.sin(Math.pow(f / 0.76, 0.72) * Math.PI) * length * 0.28 : (0.10 + (f - 0.76) * 1.15) * length * 0.32;
      const bodyW = f < 0.76 ? Math.sin(Math.pow(f / 0.76, 0.75) * Math.PI) * length * 0.16 : length * 0.032;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const pos = vAdd(ctr, vAdd(vMul(fwd, x), vAdd(vMul(side, ca * bodyW), vMul(up, sa * bodyH))));
        const nrm = vNorm(vAdd(vMul(side, ca), vMul(up, sa * 0.6)));
        b.pushV(pos, nrm, fwd, 3, f, j / segs, pid, entIdx, 1, [0.2, 0, f, sa], [0, 0, 0, 0], 0, f);
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const a = vStart + i * stride + j;
        b.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    b.recomputeNormals(vStart, (rings + 1) * stride, triStart, rings + 1, stride);
    // Dorsal fin (`phys.w = 2.0`)
    b.addLeaf(vAdd(ctr, vMul(up, length * 0.22)), vMul(fwd, -1), side, length * 0.38, length * 0.16, 0.05, 3, pid, entIdx);
    const finStart = b.P.length / 3 - 30;
    for (let k = Math.max(0, finStart); k < b.P.length / 3; k++) b.PH[4 * k + 3] = 2.0;
  };

  // ---- PROTEINS: Helices = rich Great-Barrier tangerine brain-coral limbs with staghorn antlers, polyp chimneys & anemones! ----
  for (const hx of motifs.helices) {
    b.addTube(
      hx.spine.map((s) => s.pos),
      (f, ang) => 0.98 * (1 + 0.16 * Math.sin(ang * 6 + f * 12)),
      10,
      0,
      b.nextPiece(),
      hx.entityIdx,
      {
        capEnds: true,
        runXFn: (_f, ang) => 0.08 + 0.24 * (0.5 + 0.5 * Math.sin(ang * 6)),
        physFn: (_f, ang) => [0.08 + 0.42 * (0.5 - 0.5 * Math.sin(ang * 6)), 0, 0, 0],
      },
    );
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const mod = (hx.index + ti) % 3;
      if (mod === 0) {
        addStaghorn(t.caPos, t.radial, 3.2 + 1.5 * hash1(hx.index * 17 + ti + seed), 0.56, hx.entityIdx, ti);
      } else if (mod === 1) {
        addAnemone(vAdd(t.caPos, vMul(t.radial, 0.55)), t.radial, 2.05, hx.entityIdx);
      } else {
        addPolypChimney(vAdd(t.caPos, vMul(t.radial, 0.4)), t.radial, 1.85, 0.72, hx.entityIdx);
      }
    }
  }

  // ---- BETA-STRANDS: Vibrant ruffled Montipora plating coral shelves (`ss = 0` rich coral with pale outer rim!) ----
  for (const st of motifs.strands) {
    b.addTube(
      st.spine.map((s) => s.pos),
      (f, ang) => 1.12 * (1 + 0.24 * Math.sin(f * 14 + st.index) * Math.abs(Math.cos(ang))),
      12,
      0,
      b.nextPiece(),
      st.entityIdx,
      {
        elliptical: [1.62, 0.34],
        capEnds: true,
        hints: st.spine.map((s) => s.normal),
        runXFn: (_f, ang) => 0.10 + 0.48 * Math.pow(Math.abs(Math.cos(ang)), 2.2),
        physFn: (_f, ang) => [0.12 + 0.28 * Math.abs(Math.sin(ang)), 0, 0, 0],
      },
    );
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addAnemone(vAdd(sh.center, vMul(outN, 0.95)), outN, 2.65, sh.entityIdx);
    addStaghorn(vAdd(sh.center, vAdd(vMul(outN, 0.7), vMul(sh.uAxis, 2.2))), vNorm(vAdd(outN, vMul(sh.uAxis, 0.4))), 3.4, 0.58, sh.entityIdx, sh.sheetId);
    addPolypChimney(vAdd(sh.center, vAdd(vMul(outN, 0.7), vMul(sh.uAxis, -2.0))), outN, 2.0, 0.85, sh.entityIdx);
  }

  // ---- LOOPS ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.56, 8, 0, b.nextPiece(), lp.entityIdx, {
      capEnds: true,
      runXFn: () => 0.16,
      physFn: () => [0.18, 0, 0, 0],
    });
  }

  // ---- DNA / RNA: Vibrant tangerine coral reef double helix + anemone & staghorn base-pairs! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), (_f, ang) => 0.78 * (1 + 0.14 * Math.sin(ang * 5)), 10, 0, b.nextPiece(), rl.entityIdx, {
      capEnds: true,
      runXFn: (_f, ang) => 0.10 + 0.22 * (0.5 + 0.5 * Math.sin(ang * 5)),
      physFn: () => [0.15, 0, 0, 0],
    });
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.38, 7, 0, b.nextPiece(), bp.entityIdx, {
      runXFn: (f) => 0.14 + 0.30 * Math.abs(f - 0.5) * 2,
      physFn: () => [0.16, 0, 0, 0],
    });
    if (i % (bpStep * 2) === 0) addAnemone(bp.mid, bp.normal, 1.95, bp.entityIdx);
    else addStaghorn(bp.mid, bp.normal, 2.8, 0.46, bp.entityIdx, i);
  }

  // Swim 2 bright Pixar Nemo clownfish cleanly around the coral fold (1.75x larger so stripes & eyes pop)!
  const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  const fishLen = Math.max(4.4, Math.min(8.2, motifs.radius * 0.34));
  addNemo(vAdd(motifs.center, vAdd(vMul(viewX, motifs.radius * 0.88), vMul(viewY, motifs.radius * 0.42))), vNorm(vAdd(vMul(viewX, -1), vMul(viewY, 0.25))), viewY, fishLen, ent0);
  addNemo(vAdd(motifs.center, vAdd(vMul(viewX, -motifs.radius * 0.84), vMul(viewY, -motifs.radius * 0.35))), vNorm(vAdd(viewX, vMul(viewY, 0.22))), viewY, fishLen * 0.86, ent0);
  void viewZ;

  return b.finish();
}

// =========================================================================
// 6. CARVED WOOD (`woodcut`): Warm furrowed driftwood helices + golden carved timber planks + Trametes fungi & moss!
// =========================================================================
export function buildMacroWood(motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();

  const addBracketFungus = (origin: V3, dir: V3, up: V3, R: number, entIdx: number) => {
    const [u, , w] = basisFromDir(dir, up);
    // Tiered ruffled Trametes turkey-tail shelf mushroom (`ss = 3`, `aux = 1.0` for striped cream-amber cap!)
    for (let tier = 0; tier < 3; tier++) {
      const o = vAdd(origin, vMul(up, tier * R * 0.24));
      const sc = R * (1.0 - tier * 0.22);
      const before = b.P.length / 3;
      b.addLeaf(o, w, up, sc * 1.15, sc * 1.05, -0.10, 3, b.nextPiece(), entIdx);
      for (let k = before; k < b.P.length / 3; k++) {
        b.PH[4 * k] = 0.10; // low AO so bright cream & amber Trametes stripes pop!
        b.PH[4 * k + 1] = 1.0; // striped upper cap
      }
    }
    void u;
  };

  // Helper: translucent curling golden carpenter wood shaving (`ss = 2`)
  const addShaving = (origin: V3, dir: V3, up: V3, R: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(dir, up);
    const pts: V3[] = [];
    for (let k = 0; k <= 12; k++) {
      const f = k / 12;
      const a = f * Math.PI * 2.4;
      const rad = R * (0.55 - 0.30 * f);
      pts.push(vAdd(origin, vAdd(vMul(w, f * R * 1.1), vAdd(vMul(u, Math.cos(a) * rad), vMul(v, Math.sin(a) * rad)))));
    }
    b.addTube(pts, () => R * 0.22, 6, 2, b.nextPiece(), entIdx, {
      elliptical: [1.9, 0.14],
      capEnds: true,
      physFn: () => [0.06, 0.8, 0, 0],
    });
  };

  // ---- PROTEINS: Helices = warm fissured oak limbs + creamy saw-cut annual rings + twigs, shavings & bracket fungi! ----
  for (const hx of motifs.helices) {
    b.addTube(
      hx.spine.map((s) => s.pos),
      (f, ang) => 1.02 * (1 + 0.15 * Math.sin(ang * 5 + f * 7 + hx.index)),
      10,
      0,
      b.nextPiece(),
      hx.entityIdx,
      {
        capEnds: true,
        runXFn: (f) => f,
        physFn: (_f, ang) => [0.08 + 0.36 * Math.pow(0.5 - 0.5 * Math.sin(ang * 5), 2.0), 0.32, 0, 0],
      },
    );
    // Bright creamy saw-cut annual-ring end caps (`ss = 1`, `runX = 0..1` radial!) on BOTH helix ends!
    const [u0, v0] = basisFromDir(hx.axisDir);
    b.addLathe(hx.startPos, u0, v0, vMul(hx.axisDir, -1), [[0.04, 0, 0.08, 0], [1.65, 0.08, 0.14, 1]], 12, 1, b.nextPiece(), hx.entityIdx);
    b.addLathe(hx.endPos, u0, v0, hx.axisDir, [[0.04, 0, 0.08, 0], [1.65, 0.08, 0.14, 1]], 12, 1, b.nextPiece(), hx.entityIdx);

    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    const twigTip = vAdd(midT.caPos, vMul(midT.radial, 3.6));
    b.addTube([midT.caPos, twigTip], (f) => 0.48 * (1 - 0.55 * f), 7, 0, b.nextPiece(), hx.entityIdx, {
      capEnds: true,
      physFn: () => [0.14, 0.25, 0, 0],
    });
    if (hx.index % 2 === 0) {
      addBracketFungus(vAdd(midT.caPos, vMul(midT.binormal, 0.85)), midT.binormal, midT.axisDir, 2.85, hx.entityIdx);
    } else {
      addShaving(vAdd(midT.caPos, vMul(midT.radial, 0.8)), midT.radial, midT.axisDir, 2.4, hx.entityIdx);
      // Emerald bark-crevice moss tuft (`ss = 4`)
      b.addSphere(vAdd(midT.caPos, vMul(midT.binormal, 0.75)), 0.95, 6, 8, 4, b.nextPiece(), hx.entityIdx);
    }
  }

  // ---- BETA-STRANDS: Warm freshly-carved golden honey-oak timber planks (`aux = 0.85`) + Trametes shelf fungi! ----
  for (const st of motifs.strands) {
    b.addTube(
      st.spine.map((s) => s.pos),
      () => 1.02,
      8,
      0,
      b.nextPiece(),
      st.entityIdx,
      {
        elliptical: [1.52, 0.36],
        capEnds: true,
        hints: st.spine.map((s) => s.normal),
        runXFn: (f) => f,
        physFn: (_f, ang) => [0.06 + 0.16 * Math.abs(Math.sin(ang)), 0.85, 0, 0],
      },
    );
    if (st.index % 2 === 0) {
      const sp = st.spine[Math.floor(st.spine.length * 0.5)];
      const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
      addBracketFungus(vAdd(sp.pos, vMul(outB, 0.5)), sp.normal, outB, 2.75, st.entityIdx);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addShaving(vAdd(sh.center, vMul(outN, 0.8)), sh.uAxis, outN, 2.6, sh.entityIdx);
  }

  // ---- LOOPS: Twisting carved sapwood twigs ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.48, 8, 0, b.nextPiece(), lp.entityIdx, {
      capEnds: true,
      physFn: () => [0.12, 0.55, 0, 0],
    });
  }

  // ---- DNA / RNA: Carved honey-oak driftwood double helix + annual-ring dowels, shavings & bracket fungi! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), (_f, ang) => 0.78 * (1 + 0.12 * Math.sin(ang * 5)), 9, 0, b.nextPiece(), rl.entityIdx, {
      capEnds: true,
      physFn: () => [0.10, 0.65, 0, 0],
    });
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.42, 7, 0, b.nextPiece(), bp.entityIdx, {
      physFn: () => [0.08, 0.88, 0, 0],
    });
    if (i % (bpStep * 2) === 0) addBracketFungus(bp.mid, bp.dir, bp.normal, 2.35, bp.entityIdx);
    else addShaving(bp.mid, bp.normal, bp.dir, 1.85, bp.entityIdx);
  }
  void seed;

  return b.finish();
}

// =========================================================================
// 7. FLORAL VINE (`botanical`): Twisting emerald rose vines + lush veined leaves + big blooming garden roses!
// =========================================================================
export function buildMacroBotanical(motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();

  // Helper: lush 3-whorl cupped garden rose (`ss = 2`) with golden stamen crown (`ss = 3`) & veined leaves (`ss = 1`)!
  const addGardenRose = (ctr: V3, up: V3, R: number, entIdx: number, salt: number) => {
    const [u, v, w] = basisFromDir(up);
    // Bright golden pollen heart (`ss = 3`)
    b.addSphere(vAdd(ctr, vMul(w, R * 0.25)), R * 0.34, 6, 9, 3, b.nextPiece(), entIdx);
    // 3 concentric whorls of cupped velvet rose petals (`ss = 2`)
    for (let whorl = 0; whorl < 3; whorl++) {
      const petals = whorl === 0 ? 5 : whorl === 1 ? 6 : 7;
      const pLen = R * (whorl === 0 ? 0.72 : whorl === 1 ? 1.08 : 1.38);
      const pWid = R * (whorl === 0 ? 0.56 : whorl === 1 ? 0.76 : 0.92);
      const lift = whorl === 0 ? 0.78 : whorl === 1 ? 0.44 : 0.16;
      for (let k = 0; k < petals; k++) {
        const a = (k / petals) * Math.PI * 2 + whorl * 0.52 + salt;
        const radial = vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a)));
        const dir = vNorm(vAdd(radial, vMul(w, lift)));
        b.addLeaf(ctr, dir, w, pLen, pWid, 0.34, 2, b.nextPiece(), entIdx);
      }
    }
    // 4 lush veined glossy compound green leaves cradling the rose (`ss = 1`)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + salt + 0.3;
      const radial = vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a)));
      b.addLeaf(vAdd(ctr, vMul(w, -R * 0.14)), radial, w, R * 1.65, R * 0.72, 0.16, 1, b.nextPiece(), entIdx);
    }
  };

  // ---- PROTEINS: Helices = emerald rose canes bursting with lush garden roses & baby's breath! ----
  for (const hx of motifs.helices) {
    b.addTube(hx.spine.map((s) => s.pos), () => 0.48, 8, 0, b.nextPiece(), hx.entityIdx, { capEnds: true });
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const pos = vAdd(t.caPos, vMul(t.radial, 0.55));
      if ((hx.index + ti) % 2 === 0) {
        addGardenRose(pos, t.radial, 2.75, hx.entityIdx, hx.index + ti + seed);
      } else {
        b.addLeaf(pos, t.binormal, t.radial, 3.8, 1.55, 0.18, 1, b.nextPiece(), hx.entityIdx);
        // Delicate cluster of white baby's-breath florets (`ss = 4`)
        for (let k = 0; k < 3; k++) {
          const off = vAdd(vMul(t.radial, 1.2 + k * 0.35), vMul(t.axisDir, (k - 1) * 0.6));
          b.addSphere(vAdd(pos, off), 0.55, 5, 7, 4, b.nextPiece(), hx.entityIdx);
        }
      }
    }
  }

  // ---- BETA-STRANDS: Woven leafy rose-vine trellises with grand whole-sheet centerpiece roses! ----
  for (const st of motifs.strands) {
    b.addTube(st.spine.map((s) => s.pos), () => 0.46, 8, 0, b.nextPiece(), st.entityIdx, { capEnds: true });
    for (let k = 1; k < st.spine.length - 1; k += 2) {
      const sp = st.spine[k];
      const sgn = k % 4 === 1 ? 1 : -1;
      b.addLeaf(sp.pos, vNorm(vAdd(sp.tan, vMul(sp.normal, sgn * 0.9))), sp.binormal, 3.5, 1.45, 0.18, 1, b.nextPiece(), st.entityIdx);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addGardenRose(vAdd(sh.center, vMul(outN, 1.0)), outN, 3.65, sh.entityIdx, sh.sheetId * 3 + seed);
  }

  // ---- LOOPS: Twining rose vines with leaves ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.36, 7, 0, b.nextPiece(), lp.entityIdx, { capEnds: true });
  }

  // ---- DNA / RNA: Blooming double-helix rose vines! ----
  for (const rl of motifs.rails) {
    b.addTube(rl.spine.map((s) => s.pos), () => 0.50, 8, 0, b.nextPiece(), rl.entityIdx, { capEnds: true });
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.28, 6, 0, b.nextPiece(), bp.entityIdx);
    if (i % (bpStep * 2) === 0) addGardenRose(bp.mid, bp.normal, 2.45, bp.entityIdx, i + seed);
    else b.addLeaf(bp.mid, bp.dir, bp.normal, 3.4, 1.45, 0.18, 1, b.nextPiece(), bp.entityIdx);
  }

  return b.finish();
}

// =========================================================================
// 8. MODALITY-NATIVE MASTER PAINTER REDRAWS & OVERLAYS
//    (`matisse`, `picasso`, `warhol`, `klimt`, `vangogh`, `hokusai`, `kandinsky`, `monet`, `dali`, `basquiat`)
// =========================================================================
export function buildMacroPainterNative(
  baseRibbon: MeshData,
  motifs: MacroMotifs,
  kind: string,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData | null {
  const [viewX, viewY, viewZ] = frameAxes;
  const b = new MacroMeshBuilder();

  // ---- MATISSE: Full Papier Découpé Scissors-Cut Gouache Fronds & Icarus Stars! ----
  if (kind === 'matisse') {
    const addFrond = (ctr: V3, dir: V3, faceN: V3, len: number, wid: number, tone: number, entIdx: number) => {
      const fwd = vNorm(dir);
      const side = vNorm(vCross(fwd, faceN));
      const nrm = vNorm(vCross(side, fwd));
      const pid = b.nextPiece();
      // Multi-lobed organic scissors-cut gouache frond (`ss = 3`)!
      const lobes = 4;
      for (let i = 0; i < lobes; i++) {
        const f0 = (i / lobes) - 0.5;
        const f1 = ((i + 1) / lobes) - 0.5;
        const w0 = wid * (0.45 + 0.55 * Math.sin(((i + 0.5) / lobes) * Math.PI));
        const p0 = vAdd(ctr, vAdd(vMul(fwd, f0 * len), vMul(side, -w0 * 0.45)));
        const p1 = vAdd(ctr, vAdd(vMul(fwd, f0 * len), vMul(side, w0 * 0.45)));
        const p2 = vAdd(ctr, vAdd(vMul(fwd, f1 * len), vMul(side, w0 * 0.92)));
        const p3 = vAdd(ctr, vAdd(vMul(fwd, f1 * len), vMul(side, -w0 * 0.92)));
        b.addPaperQuad(p0, p1, p2, p3, 3, pid, entIdx, tone, 0.08);
      }
      void nrm;
    };

    const addIcarusStar = (ctr: V3, R: number, tone: number, entIdx: number) => {
      const pid = b.nextPiece();
      for (let k = 0; k < 5; k++) {
        const a0 = (k / 5) * Math.PI * 2;
        const a1 = ((k + 0.5) / 5) * Math.PI * 2;
        const a2 = ((k + 1) / 5) * Math.PI * 2;
        const pt = (a: number, r: number) => vAdd(ctr, vAdd(vMul(viewX, Math.cos(a) * r), vMul(viewY, Math.sin(a) * r)));
        b.addPaperQuad(ctr, pt(a0, R), pt(a1, R * 0.42), pt(a2, R * 0.42), 4, pid, entIdx, tone, 0.06);
      }
    };

    for (const st of motifs.strands) {
      addFrond(st.center, st.dir, st.normal, st.length * 1.15, 3.25, ((st.index + seed) % 5) / 5 + 0.08, st.entityIdx);
    }
    for (const hx of motifs.helices) {
      // Sweeping broad gouache backbone silhouette + rhythmic overlapping scissors-cut fronds!
      addFrond(hx.center, hx.axisDir, viewZ, hx.length * 1.08, 3.35, ((hx.index + seed) % 5) / 5 + 0.08, hx.entityIdx);
      const step = motifs.lod < 0.6 ? 2 : 1;
      for (let ti = 0; ti < hx.turns.length; ti += step) {
        const t = hx.turns[ti];
        addFrond(t.caPos, t.binormal, viewZ, 4.8, 2.45, ((hx.index + ti + 2 + seed) % 5) / 5 + 0.08, hx.entityIdx);
      }
    }
    for (const lp of motifs.loops) {
      if (lp.spine.length < 2) continue;
      b.addTube(lp.spine.map((s) => s.pos), () => 0.68, 8, 0, b.nextPiece(), lp.entityIdx, { capEnds: true });
    }
    for (const rl of motifs.rails) {
      b.addTube(rl.spine.map((s) => s.pos), () => 0.82, 8, 0, b.nextPiece(), rl.entityIdx, { capEnds: true });
    }
    for (let i = 0; i < motifs.basePairs.length; i++) {
      const bp = motifs.basePairs[i];
      addFrond(bp.mid, bp.dir, viewZ, bp.length * 1.05, 2.45, ((i + seed) % 5) / 5 + 0.08, bp.entityIdx);
    }
    // Joyful Icarus paper stars orbiting outer bends!
    const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + 0.4;
      const dist = motifs.radius * (0.94 + 0.18 * hash1(k * 17 + seed));
      const p = vAdd(motifs.center, vAdd(vMul(viewX, Math.cos(a) * dist), vMul(viewY, Math.sin(a) * dist)));
      addIcarusStar(p, Math.max(2.1, motifs.radius * 0.105), (k % 4) * 0.26 + 0.08, ent0);
    }
    return b.finish();
  }

  // ---- PICASSO: Whole β-Sheet Exploded Cubist Collage Planes + Taut Black Guitar Strings! ----
  if (kind === 'picasso') {
    for (const sh of motifs.sheets) {
      const pid = b.nextPiece();
      // Overlapping angled Cubist canvas & vintage newspaper collage planes (`ss = 3, 4, 5`) spanning the whole sheet!
      for (let k = 0; k < 2; k++) {
        const off = vMul(sh.normal, (k - 0.5) * 1.4);
        const tiltU = vNorm(vAdd(sh.uAxis, vMul(sh.vAxis, k === 0 ? 0.25 : -0.32)));
        const tiltV = vNorm(vCross(sh.normal, tiltU));
        const hw = Math.max(2.4, sh.length * 0.52);
        const hh = Math.max(2.2, sh.width * 0.48);
        b.addBox(vAdd(sh.center, off), tiltU, tiltV, sh.normal, hw, hh, 0.14, k === 0 ? 4 : 5, pid, sh.entityIdx, 0.35 + k * 0.3);
      }
      // 4 taut black Cubist guitar strings slicing across the beta-sheet!
      for (let s = -1.5; s <= 1.5; s += 1.0) {
        const sOff = vAdd(vMul(sh.vAxis, s * 0.65), vMul(sh.normal, 0.95));
        const p0 = vAdd(sh.center, vAdd(sOff, vMul(sh.uAxis, -sh.length * 0.68)));
        const p1 = vAdd(sh.center, vAdd(sOff, vMul(sh.uAxis, sh.length * 0.68)));
        b.addTube([p0, p1], () => 0.11, 5, 6, b.nextPiece(), sh.entityIdx);
      }
    }
    // Faceted Cubist prism planes intersecting outer helices & DNA grooves
    for (const hx of motifs.helices) {
      if (hx.index % 2 !== 0) continue;
      const t = hx.turns[Math.floor(hx.turns.length * 0.5)];
      b.addBox(vAdd(t.caPos, vMul(t.radial, 0.8)), t.axisDir, t.binormal, t.radial, Math.min(3.5, hx.length * 0.35), 1.8, 0.14, 3, b.nextPiece(), hx.entityIdx, 0.5);
    }
    for (let i = 0; i < motifs.basePairs.length; i += 4) {
      const bp = motifs.basePairs[i];
      b.addBox(bp.mid, bp.dir, bp.binormal, bp.normal, bp.length * 0.52, 1.5, 0.12, i % 8 === 0 ? 5 : 4, b.nextPiece(), bp.entityIdx, 0.4);
    }
    return mergeMeshData([baseRibbon, b.finish()]);
  }

  // ---- WARHOL: Bright Multi-Plate Pop Silkscreen Ribbon + Off-Register Black Shadow + Bold 1964 Hibiscus Flowers! ----
  if (kind === 'warhol') {
    // Stamp distinct Pop-Art silkscreen colour blocks across structural regions of the main ribbon
    // (shader hashes `floor(s.phys.x / 16.0) + s.chain * 19.0` -> Hot Magenta, Acid Yellow, Electric Cyan!)
    const popPH = new Float32Array(baseRibbon.phys);
    const popSU = new Float32Array(baseRibbon.surf);
    const cellSz = Math.max(8.0, motifs.radius * 0.52);
    for (let i = 0; i < baseRibbon.vertexCount; i++) {
      const px = baseRibbon.positions[3 * i] - motifs.center[0];
      const py = baseRibbon.positions[3 * i + 1] - motifs.center[1];
      const qx = px >= 0 ? 1 : 0;
      const qy = py >= 0 ? 2 : 0;
      const band = Math.floor((px + py) / cellSz) & 3;
      popPH[4 * i] = ((qx + qy + band) % 5) * 18.0 + 4.0;
      // Keep `ss` in `0..1` so all 3 fluorescent ink plates (popA, popC, popB) shine brightly!
      if (popSU[4 * i + 3] > 1.5 && ((qx + qy) % 2 === 0)) popSU[4 * i + 3] = 1.0;
    }
    const popRibbon: MeshData = { ...baseRibbon, phys: popPH, surf: popSU };

    // Physical 3D off-register black silkscreen shadow plate (`ss = 3`) shifted cleanly behind the ribbon!
    const shift = vAdd(vMul(viewX, motifs.radius * 0.085), vAdd(vMul(viewY, -motifs.radius * 0.075), vMul(viewZ, -motifs.radius * 0.16)));
    const shP = new Float32Array(baseRibbon.positions);
    const shSU = new Float32Array(baseRibbon.surf);
    for (let i = 0; i < baseRibbon.vertexCount; i++) {
      shP[3 * i] += shift[0];
      shP[3 * i + 1] += shift[1];
      shP[3 * i + 2] += shift[2];
      shSU[4 * i + 3] = 3; // Jet-black silkscreen shadow ink!
    }
    const shadowPlate: MeshData = { ...baseRibbon, positions: shP, surf: shSU };

    // Bold 1964 Pop-Art 4-petal neon Hibiscus flowers (`ss = 4`) blooming on front-facing domains!
    const addPopFlower = (ctr: V3, R: number, tone: number, entIdx: number) => {
      const pid = b.nextPiece();
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const dir = vAdd(vMul(viewX, Math.cos(a)), vMul(viewY, Math.sin(a)));
        const before = b.P.length / 3;
        b.addLeaf(ctr, dir, viewZ, R, R * 0.54, -0.05, 4, pid, entIdx);
        for (let vi = before; vi < b.P.length / 3; vi++) b.SU[4 * vi + 2] = tone;
      }
      b.addSphere(vAdd(ctr, vMul(viewZ, 0.35)), R * 0.26, 6, 8, 3, pid, entIdx);
    };
    const flowerSpots: { pos: V3; ent: number }[] = [
      ...motifs.sheets.slice(0, 4).map((sh) => ({ pos: vAdd(sh.center, vMul(viewZ, motifs.radius * 0.18)), ent: sh.entityIdx })),
      ...motifs.helices.filter((_, i) => i % Math.max(1, Math.floor(motifs.helices.length / 4)) === 0).slice(0, 4).map((hx) => ({ pos: vAdd(hx.center, vMul(viewZ, motifs.radius * 0.22)), ent: hx.entityIdx })),
      ...motifs.basePairs.filter((_, i) => i % Math.max(2, Math.floor(motifs.basePairs.length / 4)) === 1).slice(0, 4).map((bp) => ({ pos: vAdd(bp.mid, vMul(viewZ, motifs.radius * 0.18)), ent: bp.entityIdx })),
    ];
    flowerSpots.forEach((fs, idx) => addPopFlower(fs.pos, Math.max(2.8, motifs.radius * 0.175), (idx % 4) * 0.26 + 0.08, fs.ent));
    return mergeMeshData([shadowPlate, popRibbon, b.finish()]);
  }

  // ---- KLIMT: Grand Byzantine Peacock-Eye Medallions on Whole β-Sheets + Extruded Gold Spirals on Helices! ----
  if (kind === 'klimt') {
    const addGoldSpiral = (origin: V3, uAx: V3, vAx: V3, R: number, entIdx: number) => {
      const pts: V3[] = [];
      for (let k = 0; k <= 24; k++) {
        const f = k / 24;
        const ang = f * Math.PI * 4.5;
        const r = R * (0.12 + 0.88 * f);
        pts.push(vAdd(origin, vAdd(vMul(uAx, Math.cos(ang) * r), vMul(vAx, Math.sin(ang) * r))));
      }
      b.addTube(pts, (f) => 0.38 * (1 - 0.30 * f), 7, 5, b.nextPiece(), entIdx, { capEnds: true });
    };

    for (const sh of motifs.sheets) {
      const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
      // Grand Byzantine Peacock-Eye Medallion (`ss = 6`) centered on every β-sheet!
      b.addBox(vAdd(sh.center, vMul(outN, 1.35)), sh.uAxis, sh.vAxis, outN, 3.4, 2.5, 0.28, 6, b.nextPiece(), sh.entityIdx, 0.5);
      // Sparkling flanking Byzantine jewel tiles (`ss = 4`)
      for (let k = -1; k <= 1; k += 2) {
        const p = vAdd(sh.center, vAdd(vMul(sh.uAxis, k * 4.2), vMul(outN, 1.15)));
        b.addBox(p, sh.uAxis, sh.vAxis, outN, 1.15, 1.15, 0.26, 4, b.nextPiece(), sh.entityIdx, (k > 0 ? 0.12 : 0.32));
      }
    }
    for (const hx of motifs.helices) {
      if (hx.index % 2 === 0) {
        addGoldSpiral(vAdd(hx.endPos, vMul(viewZ, 1.4)), viewX, viewY, 3.6, hx.entityIdx);
      }
      // Jewel mosaic tiles & medallions studding outer helices!
      const t = hx.turns[Math.floor(hx.turns.length * 0.5)];
      const ss = hx.index % 3 === 0 ? 6 : 4;
      b.addBox(vAdd(t.caPos, vMul(t.radial, 1.05)), t.axisDir, t.binormal, t.radial, ss === 6 ? 2.4 : 1.35, ss === 6 ? 1.8 : 1.05, 0.26, ss, b.nextPiece(), hx.entityIdx, (hx.index % 5) * 0.18);
    }
    for (let i = 0; i < motifs.basePairs.length; i += 3) {
      const bp = motifs.basePairs[i];
      if (i % 6 === 0) b.addBox(bp.mid, bp.dir, bp.binormal, bp.normal, 2.1, 1.55, 0.26, 6, b.nextPiece(), bp.entityIdx, 0.5);
      else addGoldSpiral(vAdd(bp.mid, vMul(bp.binormal, 1.8)), viewX, viewY, 2.2, bp.entityIdx);
    }
    return mergeMeshData([baseRibbon, b.finish()]);
  }

  // ---- VAN GOGH: Bold Swirling 3D Impasto Oil Brushstrokes + Luminous Starry Night Vortices! ----
  if (kind === 'vangogh') {
    const strokeStep = motifs.lod < 0.6 ? 2 : 1;
    for (const hx of motifs.helices) {
      for (let k = 0; k < hx.spine.length - 1; k += strokeStep) {
        const sp = hx.spine[k];
        const off = vAdd(sp.pos, vMul(sp.normal, 0.92));
        const ss = (hx.index + k) % 3 === 0 ? 4 : 3;
        b.addBox(off, sp.tan, sp.binormal, sp.normal, 2.15, 0.62, 0.24, ss, b.nextPiece(), hx.entityIdx, ((k * 0.23) % 1));
      }
    }
    for (const st of motifs.strands) {
      for (let k = 0; k < st.spine.length; k += strokeStep) {
        const sp = st.spine[k];
        b.addBox(vAdd(sp.pos, vMul(sp.binormal, 0.72)), sp.tan, sp.normal, sp.binormal, 2.25, 0.68, 0.24, k % 2 === 0 ? 3 : 4, b.nextPiece(), st.entityIdx, 0.5);
      }
    }
    for (let i = 0; i < motifs.basePairs.length; i += strokeStep) {
      const bp = motifs.basePairs[i];
      b.addBox(bp.mid, bp.dir, bp.binormal, bp.normal, bp.length * 0.52, 0.64, 0.24, i % 2 === 0 ? 4 : 3, b.nextPiece(), bp.entityIdx, 0.5);
    }
    // 5 bold swirling golden Starry Night star vortices (`ss = 5`) framing the canopy!
    const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
    const starSc = Math.max(1.35, motifs.radius * 0.082);
    for (let s = 0; s < 5; s++) {
      const a = 0.25 + (s / 5) * Math.PI * 1.45;
      const dist = motifs.radius * (0.94 + 0.16 * hash1(s * 17 + seed));
      const starCtr = vAdd(motifs.center, vAdd(vMul(viewX, Math.cos(a) * dist), vMul(viewY, Math.sin(a) * dist)));
      b.addSphere(starCtr, starSc * 0.72, 7, 10, 5, b.nextPiece(), ent0);
      for (let ring = 0; ring < 2; ring++) {
        const nD = ring === 0 ? 8 : 12;
        const r = starSc * (ring === 0 ? 1.45 : 2.25);
        for (let d = 0; d < nD; d++) {
          const da = (d / nD) * Math.PI * 2 + ring * 0.25;
          const dp = vAdd(starCtr, vAdd(vMul(viewX, Math.cos(da) * r), vMul(viewY, Math.sin(da) * r)));
          const dt = vAdd(vMul(viewX, -Math.sin(da)), vMul(viewY, Math.cos(da)));
          const dn = vAdd(vMul(viewX, Math.cos(da)), vMul(viewY, Math.sin(da)));
          b.addBox(dp, dt, dn, viewZ, starSc * 0.52, starSc * 0.20, 0.16, 5, b.nextPiece(), ent0, 0.5);
        }
      }
    }
    return mergeMeshData([baseRibbon, b.finish()]);
  }

  // ---- HOKUSAI: Dramatic Curling Great Wave Crests Breaking Off Outer Helices & DNA Grooves + Classic Edo Seal! ----
  if (kind === 'hokusai') {
    const addWaveCrest = (origin: V3, outDir: V3, scale: number, entIdx: number) => {
      const [u, , w] = basisFromDir(outDir, viewY);
      const pts: V3[] = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12;
        const ang = f * Math.PI * 1.22;
        pts.push(vAdd(origin, vAdd(vMul(w, Math.sin(ang) * scale), vMul(u, (1 - Math.cos(ang)) * scale * 0.78))));
      }
      b.addTube(pts, (f) => scale * (0.36 * (1 - 0.42 * f)), 9, 3, b.nextPiece(), entIdx, { elliptical: [1.85, 0.36], capEnds: true });
      // Sharp jagged white sea-foam claws & spray droplets (`ss = 4`) bursting off the curling crest!
      const tip = pts[pts.length - 1];
      for (let d = 0; d < 10; d++) {
        const ang = (d / 10) * Math.PI * 1.6 - 0.6;
        const off = vAdd(vMul(w, Math.cos(ang) * scale * (0.28 + 0.35 * hash1(d * 19 + seed))), vMul(u, Math.sin(ang) * scale * (0.28 + 0.35 * hash1(d * 31 + seed))));
        b.addSphere(vAdd(tip, off), scale * (0.11 + 0.08 * hash1(d * 41 + seed)), 5, 7, 4, b.nextPiece(), entIdx);
      }
    };
    const waveTargets: { pos: V3; dir: V3; ent: number }[] = [
      ...motifs.helices.filter((_, i) => i % Math.max(1, Math.floor(motifs.helices.length / 5)) === 0).slice(0, 5).map((hx) => {
        const t = hx.turns[Math.floor(hx.turns.length * 0.5)];
        return { pos: t.caPos, dir: vNorm(vAdd(t.radial, vMul(viewY, 0.5))), ent: hx.entityIdx };
      }),
      ...motifs.basePairs.filter((_, i) => i % Math.max(2, Math.floor(motifs.basePairs.length / 5)) === 1).slice(0, 5).map((bp) => ({
        pos: bp.pA,
        dir: vNorm(vAdd(bp.binormal, vMul(viewY, 0.6))),
        ent: bp.entityIdx,
      })),
    ];
    const waveSc = Math.max(3.6, Math.min(6.4, motifs.radius * 0.29));
    for (const wt of waveTargets) addWaveCrest(wt.pos, wt.dir, waveSc, wt.ent);
    // Single authentic crimson Edo hanko cartouche seal (`ss = 5`, crisp 1 : 1.35 proportion) at upper-left
    const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
    const sealPos = vAdd(motifs.center, vAdd(vMul(viewX, -motifs.radius * 0.85), vMul(viewY, motifs.radius * 0.72)));
    b.addBox(sealPos, viewX, viewY, viewZ, motifs.radius * 0.068, motifs.radius * 0.092, 0.16, 5, b.nextPiece(), ent0, 0.5);
    return mergeMeshData([baseRibbon, b.finish()]);
  }

  // ---- KANDINSKY: Bauhaus Geometric Rings, Stacked Primary Orbs on Helices, Triangles on Sheets & Black Vectors! ----
  if (kind === 'kandinsky') {
    for (const hx of motifs.helices) {
      if (hx.index % 2 === 0) {
        const t = hx.turns[Math.floor(hx.turns.length * 0.5)];
        b.addSphere(vAdd(t.caPos, vMul(t.radial, 0.85)), 1.35, 8, 12, 3 + (hx.index % 3), b.nextPiece(), hx.entityIdx);
      }
    }
    for (const sh of motifs.sheets) {
      // Crisp Bauhaus primary triangle mounted cleanly on the beta-sheet!
      const R = Math.max(2.2, Math.min(4.2, sh.length * 0.4));
      const p0 = vAdd(sh.center, vAdd(vMul(sh.normal, 0.9), vMul(sh.uAxis, R)));
      const p1 = vAdd(sh.center, vAdd(vMul(sh.normal, 0.9), vAdd(vMul(sh.uAxis, -R * 0.5), vMul(sh.vAxis, R * 0.86))));
      const p2 = vAdd(sh.center, vAdd(vMul(sh.normal, 0.9), vAdd(vMul(sh.uAxis, -R * 0.5), vMul(sh.vAxis, -R * 0.86))));
      b.addPaperQuad(p0, p1, p2, p2, 3 + (sh.sheetId % 3), b.nextPiece(), sh.entityIdx, 0.5, 0.08);
    }
    // 2 bold intersecting jet-black Bauhaus vectors (`ss = 6`) + orbiting golden ring (`ss = 5`)!
    const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
    const R = motifs.radius * 1.15;
    b.addTube([vAdd(motifs.center, vMul(vNorm(vAdd(viewX, vMul(viewY, 0.45))), -R)), vAdd(motifs.center, vMul(vNorm(vAdd(viewX, vMul(viewY, 0.45))), R))], () => 0.24, 6, 6, b.nextPiece(), ent0);
    b.addTube([vAdd(motifs.center, vMul(vNorm(vAdd(viewX, vMul(viewY, -0.75))), -R * 0.88)), vAdd(motifs.center, vMul(vNorm(vAdd(viewX, vMul(viewY, -0.75))), R * 0.88))], () => 0.20, 6, 6, b.nextPiece(), ent0);
    const ringPts: V3[] = [];
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      ringPts.push(vAdd(motifs.center, vAdd(vMul(viewX, Math.cos(a) * motifs.radius * 0.88), vMul(viewY, Math.sin(a) * motifs.radius * 0.88))));
    }
    b.addTube(ringPts, () => 0.28, 8, 5, b.nextPiece(), ent0);
    return mergeMeshData([baseRibbon, b.finish()]);
  }

  // ---- DALI: Softly Melted Ribbon + Draped Melting Pocket Watches + Vertical Molten Drips + Wooden Y-Crutches! ----
  if (kind === 'dali') {
    const down = vMul(vNorm(viewY), -1);
    const melted = meltMesh(baseRibbon, { amount: artOn ? 0.55 : 0.30, gravity: down, seed, scale: motifs.radius });
    // Hang liquid-gold stalactite drips (`ss = 6`) from lowest helix/loop points!
    const dripTargets = [
      ...motifs.helices.map((h) => ({ pos: h.center, ent: h.entityIdx })),
      ...motifs.loops.filter((l) => l.length > 8).map((l) => ({ pos: l.spine[Math.floor(l.spine.length * 0.5)].pos, ent: l.entityIdx })),
      ...motifs.basePairs.filter((_, i) => i % 4 === 0).map((bp) => ({ pos: bp.mid, ent: bp.entityIdx })),
    ].sort((a, c) => vDot(a.pos, viewY) - vDot(c.pos, viewY)).slice(0, 8);
    for (let i = 0; i < dripTargets.length; i++) {
      const dt = dripTargets[i];
      const dLen = 2.6 + 2.8 * hash1(i * 19 + seed);
      const end = vAdd(dt.pos, vMul(down, dLen));
      b.addTube([dt.pos, vLerp(dt.pos, end, 0.72), end], (f) => (f > 0.76 ? 0.58 : 0.34 * (1 - 0.55 * f)), 8, 6, b.nextPiece(), dt.ent, { capEnds: true });
    }
    // Prop up 2 overhanging domains with slender surrealist wooden Y-crutches (`ss = 7`)!
    for (let i = 0; i < Math.min(2, dripTargets.length); i++) {
      const dt = dripTargets[i];
      const foot = vAdd(dt.pos, vMul(down, motifs.radius * 0.48));
      const fork = vAdd(dt.pos, vMul(down, 1.4));
      b.addTube([foot, fork], () => 0.24, 7, 7, b.nextPiece(), dt.ent, { capEnds: true });
      b.addTube([fork, vAdd(dt.pos, vMul(viewX, -0.9))], () => 0.18, 6, 7, b.nextPiece(), dt.ent, { capEnds: true });
      b.addTube([fork, vAdd(dt.pos, vMul(viewX, 0.9))], () => 0.18, 6, 7, b.nextPiece(), dt.ent, { capEnds: true });
    }
    return mergeMeshData([melted, b.finish()]);
  }

  return null;
}
