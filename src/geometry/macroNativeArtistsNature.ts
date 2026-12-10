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
export { buildMacroPainterNative } from './macroNativePainters';
import {
  basisFromDir,
  MacroMotifs,
  V3,
  vAdd,
  vCross,
  vDot,
  vLen,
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
    icePH[4 * i] = 0.42 + 0.40 * Math.abs(baseRibbon.surf[4 * i + 2] - 0.5) * 2;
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
// =========================================================================
// 3. QUARTZ CRYSTAL (`crystal`): Pure faceted hexagonal mineral crystal
//    prism chains + dramatic 3-spire amethyst/rose quartz geode clusters
//    (ZERO smooth plastic ribbon underneath — 100% razor-sharp mineral facets!)
// =========================================================================
export function buildMacroCrystal(_baseRibbon: MeshData, motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.88, Math.min(1.42, motifs.radius / 18.0));

  /** Emit a single razor-sharp flat-faceted 6-sided quartz crystal spire with hexagonal pyramidal tip! */
  const addQuartzSpire = (base: V3, dir: V3, length: number, rad: number, ss: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(dir);
    const sides = 6;
    const tipZ = length;
    const shZ = length * 0.68;
    const ring = (z: number, r: number): V3[] => {
      const pts: V3[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        pts.push(vAdd(base, vAdd(vMul(w, z), vAdd(vMul(u, Math.cos(a) * r), vMul(v, Math.sin(a) * r)))));
      }
      return pts;
    };
    const r0 = ring(0, rad);
    const r1 = ring(shZ, rad * 0.86);
    const tip = vAdd(base, vMul(w, tipZ));
    const pid = b.nextPiece();
    for (let s = 0; s < sides; s++) {
      const ns = (s + 1) % sides;
      const nShaft = vNorm(vCross(vSub(r0[ns], r0[s]), vSub(r1[s], r0[s])));
      const fid1 = b.nextFacet();
      const v0 = b.P.length / 3;
      b.pushV(r0[s], nShaft, w, ss, 0.0, s / sides, pid, entIdx, 1, [0.15, 0.2, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r0[ns], nShaft, w, ss, 0.0, ns / sides, pid, entIdx, 1, [0.15, 0.2, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r1[ns], nShaft, w, ss, 0.68, ns / sides, pid, entIdx, 1, [0.45, 0.5, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.pushV(r1[s], nShaft, w, ss, 0.68, s / sides, pid, entIdx, 1, [0.45, 0.5, 0, 0], [0.5, 0.5, 0.5, 0], fid1);
      b.IDX.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);

      const nPyr = vNorm(vCross(vSub(r1[ns], r1[s]), vSub(tip, r1[s])));
      const fid2 = b.nextFacet();
      const v1 = b.P.length / 3;
      b.pushV(r1[s], nPyr, w, ss, 0.68, s / sides, pid, entIdx, 1, [0.65, 0.7, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.pushV(r1[ns], nPyr, w, ss, 0.68, ns / sides, pid, entIdx, 1, [0.65, 0.7, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.pushV(tip, nPyr, w, ss, 1.0, 0.5, pid, entIdx, 1, [0.95, 1.0, 0, 0], [0.5, 0.5, 0.5, 0], fid2);
      b.IDX.push(v1, v1 + 1, v1 + 2);
    }
  };

  /** Emit a sharp flat-faceted hexagonal crystal prism link connecting two backbone points! */
  const addFacetedPrismLink = (p0: V3, p1: V3, rad: number, ss: number, entIdx: number) => {
    const d = vSub(p1, p0), L = vLen(d);
    if (L < 0.08) return;
    const [u, v, w] = basisFromDir(d);
    const sides = 6;
    const pid = b.nextPiece();
    const ringAt = (p: V3, r: number): V3[] => {
      const out: V3[] = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        out.push(vAdd(p, vAdd(vMul(u, Math.cos(a) * r), vMul(v, Math.sin(a) * r))));
      }
      return out;
    };
    const rA = ringAt(vSub(p0, vMul(w, rad * 0.25)), rad);
    const rB = ringAt(vAdd(p1, vMul(w, rad * 0.25)), rad * 0.94);
    for (let s = 0; s < sides; s++) {
      const ns = (s + 1) % sides;
      const nF = vNorm(vCross(vSub(rA[ns], rA[s]), vSub(rB[s], rA[s])));
      const fid = b.nextFacet();
      const v0 = b.P.length / 3;
      b.pushV(rA[s], nF, w, ss, 0.2, s / sides, pid, entIdx, 1, [0.2, 0.3, 0, 0], [0.5, 0.5, 0.5, 0], fid);
      b.pushV(rA[ns], nF, w, ss, 0.2, ns / sides, pid, entIdx, 1, [0.2, 0.3, 0, 0], [0.5, 0.5, 0.5, 0], fid);
      b.pushV(rB[ns], nF, w, ss, 0.7, ns / sides, pid, entIdx, 1, [0.5, 0.6, 0, 0], [0.5, 0.5, 0.5, 0], fid);
      b.pushV(rB[s], nF, w, ss, 0.7, s / sides, pid, entIdx, 1, [0.5, 0.6, 0, 0], [0.5, 0.5, 0.5, 0], fid);
      b.IDX.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    }
  };

  /** Emit a dramatic 3-spire radiating mineral crystal druzy cluster (1 tall hero + 2 angled twins)! */
  const addCrystalCluster = (origin: V3, outDir: V3, scale: number, ssMain: number, entIdx: number, salt: number) => {
    const [u, v, w] = basisFromDir(outDir);
    addQuartzSpire(origin, w, scale * (3.6 + 1.4 * hash1(salt * 19 + seed)), scale * 0.88, ssMain, entIdx);
    for (let c = 0; c < 2; c++) {
      const a = c * 2.5 + hash1(salt * 31 + c) * 1.4;
      const tilt = vNorm(vAdd(vMul(w, 0.72), vAdd(vMul(u, Math.cos(a) * 0.68), vMul(v, Math.sin(a) * 0.68))));
      addQuartzSpire(origin, tilt, scale * (2.2 + 1.1 * hash1(salt * 43 + c + seed)), scale * 0.60, ssMain === 1 ? 2 : 1, entIdx);
    }
  };

  // ---- PROTEINS: Faceted hexagonal crystal backbone prisms + bold radiating quartz clusters! ----
  for (const hx of motifs.helices) {
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let i = 0; i < hx.spine.length - step; i += step) {
      addFacetedPrismLink(hx.spine[i].pos, hx.spine[Math.min(hx.spine.length - 1, i + step)].pos, 0.96 * mS, 1, hx.entityIdx);
    }
    const tStep = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += tStep) {
      const t = hx.turns[ti];
      addCrystalCluster(t.caPos, t.radial, 1.05 * mS, 1, hx.entityIdx, hx.index * 19 + ti);
    }
  }
  for (const st of motifs.strands) {
    for (let i = 0; i < st.spine.length - 1; i++) {
      addFacetedPrismLink(st.spine[i].pos, st.spine[i + 1].pos, 1.05 * mS, 2, st.entityIdx);
    }
    const sp = st.spine[Math.floor(st.spine.length * 0.5)];
    const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
    addCrystalCluster(sp.pos, outB, 1.0 * mS, 2, st.entityIdx, st.index * 13 + 7);
  }
  for (const lp of motifs.loops) {
    const step = Math.max(1, Math.floor(lp.spine.length / 8));
    for (let i = 0; i < lp.spine.length - step; i += step) {
      addFacetedPrismLink(lp.spine[i].pos, lp.spine[Math.min(lp.spine.length - 1, i + step)].pos, 0.58 * mS, 1, lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Razor-sharp faceted hexagonal crystal double-helix rails + radiating druzy spire clusters! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    for (let i = 0; i < rl.spine.length - 1; i++) {
      addFacetedPrismLink(rl.spine[i].pos, rl.spine[i + 1].pos, 1.02 * mS, ri % 2 === 0 ? 1 : 2, rl.entityIdx);
    }
    const cStep = Math.max(2, Math.floor(rl.spine.length / 8));
    for (let i = 1; i < rl.spine.length - 1; i += cStep) {
      const sp = rl.spine[i];
      const outDir = vNorm(vSub(sp.pos, motifs.center));
      addCrystalCluster(sp.pos, outDir, 0.96 * mS, ri % 2 === 0 ? 1 : 2, rl.entityIdx, ri * 31 + i);
    }
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    addFacetedPrismLink(bp.pA, bp.pB, 0.56 * mS, bp.isPurine ? 2 : 1, bp.entityIdx);
    if (i % (bpStep * 2) === 0) {
      addCrystalCluster(bp.mid, bp.normal, 0.86 * mS, bp.isPurine ? 2 : 1, bp.entityIdx, i * 17 + 3);
    }
  }

  return b.finish();
}

// =========================================================================
// 4. SOAP BUBBLE (`iridescent`): 100% Pure Coalescing Iridescent Rainbow
//    Soap Bubbles forming the entire DNA helix, tRNA fold & protein fold
//    (ZERO rigid scientific ribbon underneath — matches Small Mol 1:1!)
// =========================================================================
export function buildMacroSoapBubble(_baseRibbon: MeshData, motifs: MacroMotifs, seed: number): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.86, Math.min(1.36, motifs.radius / 18.0));
  const lat = motifs.lod < 0.55 ? 12 : 16;
  const lon = motifs.lod < 0.55 ? 18 : 24;

  // Helper: place a seamless overlapping chain of glossy iridescent soap bubbles along a smooth curve!
  const addBubbleChain = (pts: V3[], baseR: number, spacing: number, ss: number, entIdx: number, salt: number) => {
    if (pts.length < 2) return;
    const smooth = subdivideCatmullRom(pts, 2);
    let acc = spacing; // place bubble right at start
    for (let i = 0; i < smooth.length; i++) {
      if (i > 0) acc += vLen(vSub(smooth[i], smooth[i - 1]));
      if (acc >= spacing || i === smooth.length - 1) {
        acc = 0;
        const rVar = 0.84 + 0.34 * hash1(salt * 31 + i * 13 + seed);
        b.addSphere(smooth[i], baseR * rVar, lat, lon, ss, b.nextPiece(), entIdx);
      }
    }
  };

  // ---- PROTEINS: Pure coalescing iridescent soap-bubble coils, pleated sheet bubbles & beaded loops! ----
  for (const hx of motifs.helices) {
    addBubbleChain(hx.spine.map((s) => s.pos), 1.48 * mS, 1.85 * mS, 1, hx.entityIdx, 100 + hx.index);
    const stepH = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += stepH) {
      const t = hx.turns[ti];
      const R = (1.75 + 0.72 * hash1(hx.index * 13 + ti + seed)) * mS;
      const pos = vAdd(t.caPos, vMul(t.radial, 0.75 * mS));
      b.addSphere(pos, R, lat, lon, 2, b.nextPiece(), hx.entityIdx);
    }
  }
  for (const st of motifs.strands) {
    addBubbleChain(st.spine.map((s) => s.pos), 1.42 * mS, 1.90 * mS, 2, st.entityIdx, 300 + st.index);
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    b.addSphere(vAdd(sh.center, vMul(outN, 1.3 * mS)), 2.55 * mS, lat, lon, 2, b.nextPiece(), sh.entityIdx);
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length >= 2) {
      addBubbleChain(lp.spine.map((s) => s.pos), 0.96 * mS, 1.35 * mS, 0, lp.entityIdx, 500 + lp.index);
    }
  }

  // ---- DNA / RNA: Pure double-helix chains of coalescing soap bubbles + triple-bubble base-pair bridges! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    addBubbleChain(fairCurvePts(rl.spine.map((s) => s.pos), 1), 1.45 * mS, 1.85 * mS, ri % 2 === 0 ? 1 : 2, rl.entityIdx, 700 + ri);
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    const nMid = bp.isPaired ? 3 : 2;
    for (let k = 1; k <= nMid; k++) {
      const f = k / (nMid + 1);
      const p = vLerp(bp.pA, bp.pB, f);
      const rB = (k === 2 && bp.isPaired ? 1.55 : 1.18) * mS;
      b.addSphere(p, rB, lat, lon, (i + k) % 2 === 0 ? 1 : 2, b.nextPiece(), bp.entityIdx);
    }
  }

  // Float 14 delicate free iridescent satellite soap bubbles drifting around the silhouette!
  const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  for (let i = 0; i < 14; i++) {
    const th = (i / 14) * Math.PI * 2 + seed;
    const phi = (hash1(i * 29 + seed) - 0.5) * 1.65;
    const dist = motifs.radius * (0.88 + 0.28 * hash1(i * 37 + seed));
    const p: V3 = [
      motifs.center[0] + Math.cos(th) * Math.cos(phi) * dist,
      motifs.center[1] + Math.sin(phi) * dist,
      motifs.center[2] + Math.sin(th) * Math.cos(phi) * dist,
    ];
    b.addSphere(p, (1.15 + 1.35 * hash1(i * 43 + seed)) * mS, lat, lon, i % 2 === 0 ? 1 : 2, b.nextPiece(), ent0);
  }

  return b.finish();
}

// =========================================================================
// 4B. HAND-BLOWN MURANO GLASS (`glass`): Silky 22-sided Catmull-Rom blown
//     Venetian dichroic glass tubes with hemispherical dome caps, glowing
//     blown-glass bead joints & sculpted oval glass base-pair capsules
//     (ZERO flat boxy Lego slabs or paper ribbons — real glass refraction!)
// =========================================================================
export function buildMacroGlass(motifs: MacroMotifs, seed: number, artOn: boolean): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.86, Math.min(1.36, motifs.radius / 18.0));
  const segs = motifs.lod < 0.52 ? 14 : 22;
  const artMul = artOn ? 1.16 : 1.0;

  // ---- DNA / RNA: Thick hand-blown dichroic glass helical tubes (`ss=0`, Color B) + glowing oval glass rungs (`ss=1`, Color A)! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    if (rl.spine.length < 2) continue;
    const smoothPts = subdivideCatmullRom(fairCurvePts(rl.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 1 : 2);
    addElasticCapsuleTube(b, smoothPts, segs, 0, b.nextPiece(), rl.entityIdx, {
      radiusFn: (f) => (1.02 + 0.14 * Math.sin(f * Math.PI * 10)) * mS * artMul,
      aoFn: () => 0.08,
    });
    // Blown-glass jewel bead nodes along outer rail crests (`ss = 1`, Color A dichroic pop!)
    const bStep = Math.max(3, Math.floor(rl.spine.length / 7));
    for (let i = 1; i < rl.spine.length - 1; i += bStep) {
      b.addSphere(rl.spine[i].pos, 1.24 * mS * artMul, 14, 22, 1, b.nextPiece(), rl.entityIdx);
    }
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    // Sculpted hand-blown rounded elliptical glass capsule rung (`ss = 1`, Color A, ZERO flat boxes!)
    const rungPts = [bp.pA, vLerp(bp.pA, bp.mid, 0.5), bp.mid, vLerp(bp.mid, bp.pB, 0.5), bp.pB];
    addElasticCapsuleTube(b, rungPts, segs, 1, b.nextPiece(), bp.entityIdx, {
      radiusFn: (f) => (0.58 + 0.42 * Math.sin(f * Math.PI)) * mS * artMul,
      elliptical: [1.35, 0.72],
      aoFn: () => 0.06,
    });
    // Translucent blown-glass bead jewel at base-pair center!
    b.addSphere(bp.mid, (bp.isPaired ? 1.15 : 0.92) * mS * artMul, 14, 22, 1, b.nextPiece(), bp.entityIdx);
  }

  // ---- PROTEINS: Airy hand-blown Venetian glass helix coils (`ss=1`, Color A rose), curved glass β-lenses (`ss=0`, Color B violet) & delicate glass loops! ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const smoothHx = subdivideCatmullRom(fairCurvePts(hx.spine.map((s) => s.pos), 1), motifs.lod < 0.55 ? 1 : 2);
    addElasticCapsuleTube(b, smoothHx, segs, 1, b.nextPiece(), hx.entityIdx, {
      radiusFn: (f) => (0.94 + 0.14 * Math.sin(f * Math.PI * 6)) * mS * artMul,
      elliptical: [1.22, 0.80],
      aoFn: () => 0.05,
    });
    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    if (midT) b.addSphere(midT.caPos, 1.15 * mS * artMul, 14, 22, 1, b.nextPiece(), hx.entityIdx);
  }
  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const smoothSt = subdivideCatmullRom(fairCurvePts(st.spine.map((s) => s.pos), 1), 2);
    addElasticCapsuleTube(b, smoothSt, segs, 0, b.nextPiece(), st.entityIdx, {
      radiusFn: (f) => (0.86 * (1 - 0.14 * Math.pow(f, 3))) * mS * artMul,
      elliptical: [1.48, 0.52],
      aoFn: () => 0.05,
    });
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const smoothLp = subdivideCatmullRom(fairCurvePts(lp.spine.map((s) => s.pos), 1), 2);
    addElasticCapsuleTube(b, smoothLp, Math.max(12, segs - 4), 1, b.nextPiece(), lp.entityIdx, {
      radiusFn: () => 0.54 * mS * artMul,
      aoFn: () => 0.05,
    });
  }
  void seed;
  return b.finish();
}

// =========================================================================
// 4C. KILN-FIRED CELADON PORCELAIN (`ceramic`): Plump wheel-thrown ceramic
//     tubes with delicate pottery throwing-wheel rings, sculpted porcelain
//     base-pair beads & true crevice-to-ridge jade glaze pooling + Ming
//     cobalt underglaze brush bands (zero flat plastic ribbons!)
// =========================================================================
export function buildMacroCeramic(motifs: MacroMotifs, seed: number, artOn: boolean): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.86, Math.min(1.36, motifs.radius / 18.0));
  const segs = motifs.lod < 0.52 ? 14 : 22;
  const artMul = artOn ? 1.16 : 1.0;

  // Helper: authentic porcelain ceramic glaze pooling (creamy ivory high ridges -> deep celadon crevices + Ming cobalt bands!)
  const ceramicAo = (f: number, ang: number) => 0.16 + 0.54 * Math.pow(0.5 - 0.5 * Math.cos(ang * 2 + f * 8), 1.4);

  // ---- DNA / RNA: Wheel-thrown celadon porcelain helical tubes + plump kiln-glazed cobalt-brushed oval beads! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    if (rl.spine.length < 2) continue;
    const smoothPts = subdivideCatmullRom(fairCurvePts(rl.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 1 : 2);
    addElasticCapsuleTube(b, smoothPts, segs, 0, b.nextPiece(), rl.entityIdx, {
      radiusFn: (f) => (1.04 + 0.12 * Math.sin(f * Math.PI * 16)) * mS * artMul,
      aoFn: ceramicAo,
      hetW: (f) => (Math.sin(f * Math.PI * 6 + ri) > 0.35 ? 0.85 : 0.12),
    });
    const bStep = Math.max(3, Math.floor(rl.spine.length / 7));
    for (let i = 1; i < rl.spine.length - 1; i += bStep) {
      b.addSphere(rl.spine[i].pos, 1.30 * mS * artMul, 14, 22, 1, b.nextPiece(), rl.entityIdx, [0.18, 0.35, 0.25, 0.88]);
    }
  }
  const bpStep = motifs.basePairs.length > 44 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    const rungPts = [bp.pA, vLerp(bp.pA, bp.mid, 0.5), bp.mid, vLerp(bp.mid, bp.pB, 0.5), bp.pB];
    addElasticCapsuleTube(b, rungPts, segs, 1, b.nextPiece(), bp.entityIdx, {
      radiusFn: (f) => (0.62 + 0.44 * Math.sin(f * Math.PI)) * mS * artMul,
      elliptical: [1.38, 0.74],
      aoFn: (f) => 0.12 + 0.56 * Math.abs(f - 0.5) * 2.0,
      hetW: () => (i % 2 === 0 ? 0.90 : 0.22),
    });
    b.addSphere(bp.mid, (bp.isPaired ? 1.18 : 0.94) * mS * artMul, 14, 22, 2, b.nextPiece(), bp.entityIdx, [0.14, 0.28, 0.20, 0.92]);
  }

  // ---- PROTEINS: Wheel-thrown sculpted celadon α-helix coils, curved porcelain β-vessels & glossy beaded loops! ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const smoothHx = subdivideCatmullRom(fairCurvePts(hx.spine.map((s) => s.pos), 1), motifs.lod < 0.55 ? 1 : 2);
    addElasticCapsuleTube(b, smoothHx, segs, 1, b.nextPiece(), hx.entityIdx, {
      radiusFn: (f) => (1.08 + 0.14 * Math.sin(f * Math.PI * 10)) * mS * artMul,
      elliptical: [1.28, 0.82],
      aoFn: ceramicAo,
      hetW: (f) => (Math.sin(f * Math.PI * 4 + hx.index) > 0.2 ? 0.84 : 0.18),
    });
  }
  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const smoothSt = subdivideCatmullRom(fairCurvePts(st.spine.map((s) => s.pos), 1), 2);
    addElasticCapsuleTube(b, smoothSt, segs, 2, b.nextPiece(), st.entityIdx, {
      radiusFn: (f) => (1.02 * (1 - 0.14 * Math.pow(f, 3))) * mS * artMul,
      elliptical: [1.56, 0.56],
      aoFn: ceramicAo,
      hetW: () => 0.86,
    });
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const smoothLp = subdivideCatmullRom(fairCurvePts(lp.spine.map((s) => s.pos), 1), 2);
    addElasticCapsuleTube(b, smoothLp, Math.max(12, segs - 4), 0, b.nextPiece(), lp.entityIdx, {
      radiusFn: () => 0.62 * mS * artMul,
      aoFn: () => 0.34,
      hetW: () => 0.18,
    });
  }
  void seed;
  return b.finish();
}

// =========================================================================
// 5. CORAL REEF (`coral`): Staghorn helices + ruffled plating Montipora β-sheets + anemones + Nemo clownfish!
// =========================================================================
export function buildMacroCoral(motifs: MacroMotifs, seed: number, frameAxes: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const mS = Math.max(0.86, Math.min(1.34, motifs.radius / 18.2));
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // Helper: high-res plump organic lumpy Pixar brain-coral lobe dome (`ss = 0` rich orange reef!)
  const addCoralLobe = (ctr: V3, R: number, entIdx: number, salt: number) => {
    const pid = b.nextPiece();
    const lat = 12, lon = 18;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    const stride = lon + 1;
    for (let i = 0; i <= lat; i++) {
      const th = (i / lat) * Math.PI;
      const st = Math.sin(th), ct = Math.cos(th);
      for (let j = 0; j <= lon; j++) {
        const ph = (j / lon) * Math.PI * 2;
        const dx = st * Math.cos(ph), dy = ct, dz = st * Math.sin(ph);
        // Sculpted lumpy organic coral brain-dome lobes matching small-molecule Coral Reef!
        const bump = 1 + 0.19 * Math.sin(dx * 5 + salt) * Math.cos(dy * 5 - salt) + 0.11 * Math.sin(dz * 7 + ph * 3);
        const r = R * bump;
        const pos: V3 = [ctr[0] + dx * r, ctr[1] + dy * r, ctr[2] + dz * r];
        const ao = 0.08 + 0.28 * Math.max(0, 1 - bump);
        b.pushV(pos, [dx, dy, dz], [-Math.sin(ph), 0, Math.cos(ph)], 0, i / lat, j / lon, pid, entIdx, 1, [ao, 0, 0, 0], [0.9, 0.4, 0.3, 0], 0, 0.08 + 0.22 * (bump - 0.8));
      }
    }
    for (let i = 0; i < lat; i++) {
      for (let j = 0; j < lon; j++) {
        const a = vStart + i * stride + j;
        b.IDX.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
    b.recomputeNormals(vStart, (lat + 1) * stride, triStart, lat + 1, stride);
  };

  // Helper: smooth curved organic branching Acropora staghorn coral fingers with ROUNDED ivory bud tips!
  const addStaghorn = (origin: V3, dir: V3, len: number, rad: number, entIdx: number, salt: number) => {
    const fwd = vNorm(dir);
    const [u, v] = basisFromDir(fwd);
    const p1 = vAdd(origin, vAdd(vMul(fwd, len * 0.42), vMul(u, len * 0.14)));
    const p2 = vAdd(p1, vAdd(vMul(fwd, len * 0.48), vMul(u, len * 0.24)));
    b.addTube([origin, p1, p2], (f) => rad * (1 - 0.22 * f), 8, 0, b.nextPiece(), entIdx, {
      capEnds: false,
      runXFn: (f) => 0.12 + 0.86 * f,
      physFn: () => [0.12, 0, 0, 0],
    });
    b.addSphere(p2, rad * 0.86, 6, 8, 0, b.nextPiece(), entIdx, [0.9, 0.8, 0.7, 0]);
    // Smooth organic curved side finger + rounded calcified tip
    const fDir = vNorm(vAdd(fwd, vAdd(vMul(u, -0.58), vMul(v, salt % 2 === 0 ? 0.35 : -0.35))));
    const fTip = vAdd(p1, vMul(fDir, len * 0.56));
    b.addTube([p1, vLerp(p1, fTip, 0.5), fTip], (f) => rad * 0.76 * (1 - 0.18 * f), 7, 0, b.nextPiece(), entIdx, {
      capEnds: false,
      runXFn: (f) => 0.18 + 0.80 * f,
      physFn: () => [0.12, 0, 0, 0],
    });
    b.addSphere(fTip, rad * 0.66, 6, 8, 0, b.nextPiece(), entIdx, [0.9, 0.8, 0.7, 0]);
  };

  // Helper: clustered bouquet of 3 round tubular polyp chimneys (`ss = 1` coral sides, pale rim, crimson throat!)
  const addPolypChimney = (origin: V3, dir: V3, height: number, rad: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(dir);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1;
      const off = k === 0 ? ([0, 0, 0] as V3) : vAdd(vMul(u, Math.cos(a) * rad * 1.15), vMul(v, Math.sin(a) * rad * 1.15));
      const tilt = k === 0 ? w : vNorm(vAdd(w, vMul(vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a))), 0.36)));
      const [cu, cv, cw] = basisFromDir(tilt);
      const h = height * (k === 0 ? 1.05 : 0.72 + 0.12 * k);
      const r = rad * (k === 0 ? 0.95 : 0.72);
      const prof: [number, number, number, number][] = [
        [r * 0.85, 0, 0.25, 0],
        [r * 0.94, h * 0.55, 0.18, 0.45],
        [r * 1.16, h * 0.85, 0.12, 0.68],
        [r * 0.78, h * 0.96, 0.40, 0.82],
        [r * 0.32, h * 0.65, 0.85, 0.96],
      ];
      b.addLathe(vAdd(origin, off), cu, cv, cw, prof, 10, 1, b.nextPiece(), entIdx);
    }
  };

  // Helper: soft blooming 12-tentacle golden sea-anemone bouquet (`ss = 2`, bulbous rounded tips!)
  const addAnemone = (ctr: V3, up: V3, R: number, entIdx: number) => {
    const [u, v, w] = basisFromDir(up);
    const count = 12;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const tier = k % 2 === 0 ? 1.0 : 0.74;
      const out = vAdd(vMul(u, Math.cos(a)), vMul(v, Math.sin(a)));
      const p0 = vAdd(ctr, vMul(out, R * 0.18));
      const p1 = vAdd(ctr, vAdd(vMul(out, R * 0.58 * tier), vMul(w, R * 0.66 * tier)));
      const p2 = vAdd(ctr, vAdd(vMul(out, R * 0.98 * tier), vMul(w, R * 1.04 * tier)));
      b.addTube([p0, p1, p2], (f) => R * (0.14 * (1 - 0.20 * f) + (f > 0.75 ? 0.08 : 0)), 6, 2, b.nextPiece(), entIdx, {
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

  // ---- PROTEINS: Helices = MASSIVE porous Great-Barrier brain-coral limbs bristling with antlers, chimneys & anemones! ----
  for (const hx of motifs.helices) {
    b.addTube(
      hx.spine.map((s) => s.pos),
      (f, ang) => 1.18 * mS * (1 + 0.22 * Math.sin(ang * 6 + f * 12)),
      10,
      0,
      b.nextPiece(),
      hx.entityIdx,
      {
        capEnds: true,
        runXFn: (_f, ang) => 0.08 + 0.28 * (0.5 + 0.5 * Math.sin(ang * 6)),
        physFn: (_f, ang) => [0.08 + 0.42 * (0.5 - 0.5 * Math.sin(ang * 6)), 0, 0, 0],
      },
    );
    const step = motifs.lod < 0.6 ? 2 : 1;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const mod = (hx.index + ti) % 3;
      if (mod === 0) {
        addStaghorn(t.caPos, t.radial, (4.4 + 2.2 * hash1(hx.index * 17 + ti + seed)) * mS, 0.72 * mS, hx.entityIdx, ti);
      } else if (mod === 1) {
        addAnemone(vAdd(t.caPos, vMul(t.radial, 0.7 * mS)), t.radial, 2.55 * mS, hx.entityIdx);
      } else {
        addPolypChimney(vAdd(t.caPos, vMul(t.radial, 0.5 * mS)), t.radial, 2.35 * mS, 0.88 * mS, hx.entityIdx);
      }
    }
  }

  // ---- BETA-STRANDS: Sweeping ruffled Montipora plating coral terraces + dense reef crowns! ----
  for (const st of motifs.strands) {
    b.addTube(
      st.spine.map((s) => s.pos),
      (f, ang) => 1.25 * mS * (1 + 0.28 * Math.sin(f * 14 + st.index) * Math.abs(Math.cos(ang))),
      12,
      0,
      b.nextPiece(),
      st.entityIdx,
      {
        elliptical: [1.68, 0.36],
        capEnds: true,
        hints: st.spine.map((s) => s.normal),
        runXFn: (_f, ang) => 0.10 + 0.48 * Math.pow(Math.abs(Math.cos(ang)), 2.2),
        physFn: (_f, ang) => [0.12 + 0.28 * Math.abs(Math.sin(ang)), 0, 0, 0],
      },
    );
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addAnemone(vAdd(sh.center, vMul(outN, 1.1 * mS)), outN, 3.15 * mS, sh.entityIdx);
    addStaghorn(vAdd(sh.center, vAdd(vMul(outN, 0.8 * mS), vMul(sh.uAxis, 2.4 * mS))), vNorm(vAdd(outN, vMul(sh.uAxis, 0.45))), 4.8 * mS, 0.72 * mS, sh.entityIdx, sh.sheetId);
    addPolypChimney(vAdd(sh.center, vAdd(vMul(outN, 0.8 * mS), vMul(sh.uAxis, -2.2 * mS))), outN, 2.5 * mS, 0.96 * mS, sh.entityIdx);
  }

  // ---- LOOPS ----
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.74 * mS, 8, 0, b.nextPiece(), lp.entityIdx, {
      capEnds: true,
      runXFn: () => 0.16,
      physFn: () => [0.18, 0, 0, 0],
    });
    if (lp.spine.length >= 3) {
      const midSp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      const outDir = vNorm(vSub(midSp.pos, motifs.center));
      if (lp.index % 2 === 0) addStaghorn(midSp.pos, outDir, 4.6 * mS, 0.65 * mS, lp.entityIdx, lp.index);
      else addPolypChimney(midSp.pos, outDir, 2.4 * mS, 0.88 * mS, lp.entityIdx);
    }
  }

  // ---- DNA / RNA: Smooth faired organic lumpy brain-coral reef double helix + white-tipped staghorn buds, polyp chimneys & anemones! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    const smoothRail = subdivideCatmullRom(fairCurvePts(rl.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 1 : 2);
    b.addTube(smoothRail, (f, ang) => 1.18 * mS * (1 + 0.22 * Math.sin(ang * 5 + f * 12)), 10, 0, b.nextPiece(), baseEnt, {
      capEnds: true,
      runXFn: (_f, ang) => 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(ang * 5)),
      physFn: () => [0.14, 0, 0, 0],
    });
    const lobeStep = Math.max(2, Math.floor(rl.spine.length / (motifs.lod < 0.6 ? 6 : 11)));
    for (let si = 1; si < rl.spine.length - 1; si += lobeStep) {
      const sp = rl.spine[si];
      addCoralLobe(sp.pos, (1.65 + 0.55 * hash1(si * 17 + ri + seed)) * mS, baseEnt, si * 5 + ri);
      const outDir = vNorm(vAdd(vSub(sp.pos, motifs.center), vMul(sp.normal, 1.2)));
      const kind = (ri + si) % 3;
      if (kind === 0) addStaghorn(sp.pos, outDir, (3.4 + 1.4 * hash1(si * 13 + ri + seed)) * mS, 0.56 * mS, baseEnt, si);
      else if (kind === 1) addPolypChimney(vAdd(sp.pos, vMul(outDir, 0.9 * mS)), outDir, 1.95 * mS, 0.72 * mS, baseEnt);
      else addAnemone(vAdd(sp.pos, vMul(outDir, 1.0 * mS)), outDir, 2.05 * mS, baseEnt);
    }
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.62 * mS, 8, 0, b.nextPiece(), baseEnt, {
      runXFn: (f) => 0.10 + 0.24 * Math.abs(f - 0.5) * 2,
      physFn: () => [0.15, 0, 0, 0],
    });
    addCoralLobe(bp.mid, (bp.isPaired ? 1.55 : 1.15) * mS, baseEnt, i * 11 + seed);
    const face = vNorm(vAdd(bp.normal, vMul(viewZ, 0.65)));
    if (i % (bpStep * 2) === 0) addAnemone(vAdd(bp.mid, vMul(face, 0.9 * mS)), face, 1.95 * mS, baseEnt);
    else addStaghorn(vAdd(bp.mid, vMul(face, 0.7 * mS)), face, 3.0 * mS, 0.48 * mS, baseEnt, i);
  }
  // Add organic brain-coral lobes along protein helices too so 1UBQ/1TIM match Taxol's voluptuous Pixar coral look!
  for (const hx of motifs.helices) {
    for (const t of hx.turns) addCoralLobe(t.caPos, 1.75 * mS, baseEnt, hx.index * 13 + t.turnIndex);
  }

  // Swim 3 vivid Pixar Nemo clownfish cleanly around the thriving coral reef!
  const fishLen = Math.max(4.6, Math.min(8.4, motifs.radius * 0.34));
  addNemo(vAdd(motifs.center, vAdd(vMul(viewX, motifs.radius * 0.88), vMul(viewY, motifs.radius * 0.44))), vNorm(vAdd(vMul(viewX, -1), vMul(viewY, 0.25))), viewY, fishLen, baseEnt);
  addNemo(vAdd(motifs.center, vAdd(vMul(viewX, -motifs.radius * 0.86), vMul(viewY, -motifs.radius * 0.36))), vNorm(vAdd(viewX, vMul(viewY, 0.22))), viewY, fishLen * 0.82, baseEnt);
  addNemo(vAdd(motifs.center, vAdd(vMul(viewX, motifs.radius * 0.16), vAdd(vMul(viewY, motifs.radius * 0.62), vMul(viewZ, motifs.radius * 0.32)))), vNorm(vAdd(viewX, vMul(viewY, -0.18))), viewY, fishLen * 0.60, baseEnt);

  const coralRes = b.finish();
  for (let i = 0; i < coralRes.vertexCount; i++) coralRes.info[4 * i] = baseEnt;
  return coralRes;
}

// =========================================================================
// 6. CARVED WOOD (`woodcut`): Dark gnarled ancient walnut driftwood + refined Trametes fungi, shavings & crevice moss!
// =========================================================================
// =========================================================================
// 6. CARVED WOOD (`woodcut`): 1:1 Cinema4D / Megascans rebuild matching
//    small-molecule `woodMesh.ts`! Craggy 18-sided `barkPlate()` fissured
//    ancient oak bark limbs with exposed golden chisel-carved heartwood
//    flats (`aux = 1`), matched annual-ring saw-cut ends (`ss = 1`) &
//    splintered snags, 6-station crooked gnarled bonsai branches, 20-step
//    ultra-thin curling translucent carpenter wood shavings (`ss = 2`),
//    16x6 horizontal scalloped Trametes turkey-tail bracket fungi (`ss = 3`),
//    and 14-blade velvety bark-crevice moss & lichen micro-tufts (`ss = 4`)!
// =========================================================================
function macroBarkPlate(ang: number, along: number, pid: number): number {
  const plateBreak = Math.sin(along * 4.8 + Math.cos(ang * 3 + pid) * 2.4);
  const a1 = Math.sin(ang * 7 + along * 1.4 + plateBreak * 0.7 + pid * 1.7);
  const a2 = Math.cos(ang * 13 - along * 5.2 + pid * 3.1);
  const a3 = Math.sin(ang * 19 + along * 9.5 - pid * 0.9);
  const raw = 0.44 * a1 + 0.34 * a2 + 0.22 * a3;
  const plate = raw > -0.10 ? 0.28 + 0.72 * Math.tanh((raw + 0.10) * 2.1) : -1.0 + 0.55 * (raw + 1.0);
  const crossCrack = plateBreak < -0.72 ? -0.35 : 0;
  return Math.max(-1, plate + crossCrack);
}

export function buildMacroWood(motifs: MacroMotifs, seed: number, frameAxes?: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.86, Math.min(1.34, motifs.radius / 18.4));
  const wScale = Math.max(0.95, Math.min(1.95, motifs.radius / 16.0));
  const viewY: V3 = frameAxes ? vNorm(frameAxes[1]) : [0, 1, 0];
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;
  const limbSegs = motifs.lod < 0.55 ? 14 : 18;

  /** High-res craggy fissured oak-bark & chisel-carved timber limb (`ss = 0` + matched saw-cut `ss = 1`). */
  const addBarkLimb = (
    pts: V3[],
    rStart: number,
    rEnd: number,
    segs: number,
    endStyle: 'sawcut' | 'splinter' | 'blunt',
    furrowDepth = 0.24,
    allowCarvedFlats = true,
    elliptical: [number, number] = [1, 1],
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const pid = b.nextPiece();
    const stride = segs + 1;
    const vStart = b.P.length / 3;
    const triStart = b.IDX.length;
    let [uAx, vAx] = basisFromDir(vSub(pts[1], pts[0]));
    const twistRate = (hash1(pid * 17 + seed) - 0.5) * 3.8;
    const carvePhase = hash1(pid * 43 + seed) * Math.PI * 2;
    const ringCenters: V3[] = [];
    const ringTans: V3[] = [];
    const ringUs: V3[] = [];
    const ringVs: V3[] = [];
    const ringRads: number[] = [];
    const [ex, ey] = elliptical;

    let totalLen = 0;
    for (let i = 1; i < M; i++) totalLen += vLen(vSub(pts[i], pts[i - 1]));
    const alongScale = Math.max(3.0, totalLen * 0.45);
    const uScale = Math.max(1.0, totalLen * 0.16);

    for (let ri = 0; ri < M; ri++) {
      const f = ri / Math.max(1, M - 1);
      const prev = pts[Math.max(0, ri - 1)];
      const nxt = pts[Math.min(M - 1, ri + 1)];
      const tan = vNorm(vSub(nxt, prev));
      const proj = vSub(uAx, vMul(tan, vDot(uAx, tan)));
      if (vLen(proj) > 1e-4) {
        uAx = vNorm(proj);
        vAx = vNorm(vCross(tan, uAx));
      } else {
        [uAx, vAx] = basisFromDir(tan);
      }

      const baseFlare = Math.pow(1 - f, 3.0) * 0.24;
      const knot = 1 + 0.12 * Math.sin(f * Math.PI * 5 + pid * 1.7) + 0.08 * Math.cos(f * Math.PI * 11 - pid) + baseFlare;
      let r = (rStart * (1 - f) + rEnd * f) * knot;
      if (endStyle === 'blunt' && ri === M - 1) r = Math.max(0.05 * mS, rEnd * 0.62);

      ringCenters.push(pts[ri]);
      ringTans.push(tan);
      ringUs.push(uAx);
      ringVs.push(vAx);
      ringRads.push(r);

      for (let j = 0; j <= segs; j++) {
        const jj = j % segs;
        const ang = (jj / segs) * Math.PI * 2;
        const spiralAng = ang + f * twistRate;
        const bp = macroBarkPlate(spiralAng, f * alongScale, pid);

        // Exposed golden chisel-carved heartwood flat (`aux = 1`) along selected limb faces!
        const carvedMask = allowCarvedFlats
          ? (Math.max(0, Math.sin(ang - carvePhase) - 0.62) / 0.38) * Math.sin(f * Math.PI)
          : 0;
        const carved = Math.min(1, carvedMask * 1.65);
        const effFurrow = furrowDepth * (1 - carved * 0.90);
        const barkRad = r * (1 + effFurrow * bp - carved * 0.10);

        let splinterPush = 0;
        if (endStyle === 'splinter' && ri >= M - 2) {
          const tipFac = ri === M - 1 ? 1.0 : 0.35;
          const shard = ((jj % 4 === 0 ? 1.0 : jj % 2 === 0 ? 0.25 : -0.35) + (hash1(pid * 31 + jj) - 0.5) * 0.4) * rEnd * 1.35 * tipFac;
          splinterPush = shard;
        }
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const radial = vAdd(vMul(uAx, ca * ex), vMul(vAx, sa * ey));
        const pos = vAdd(vAdd(pts[ri], vMul(radial, barkRad)), vMul(tan, splinterPush));
        const barkAO = Math.min(0.95, Math.max(0.04, (0.50 - 0.50 * bp) * (1 - carved * 0.80)));
        b.pushV(pos, vNorm(radial), tan, 0, f * uScale, jj / segs, pid, baseEnt, 1, [barkAO, carved, f, jj / segs], [0.45, 0.30, 0.18, 0.06], 0, f * uScale);
      }
    }

    for (let ri = 0; ri < M - 1; ri++) {
      for (let j = 0; j < segs; j++) {
        const a0 = vStart + ri * stride + j;
        b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
    b.recomputeNormals(vStart, M * stride, triStart, M, stride);

    // Exact matched annual-ring saw-cut cross-section caps (`ss = 1`, zero oversized floating discs!)
    if (endStyle === 'sawcut' || endStyle === 'blunt') {
      const addCutCap = (ri: number, flip: boolean) => {
        const ctr = ringCenters[ri];
        const capN = flip ? vMul(ringTans[ri], -1) : ringTans[ri];
        const fU = ringUs[ri], fV = ringVs[ri];
        const rCap = ringRads[ri];
        const cVert = b.P.length / 3;
        b.pushV(ctr, capN, fU, 1, 0.0, 0.0, pid, baseEnt, 1, [0.12, 0, 0, 0], [0.45, 0.30, 0.18, 0.06], 0, 0);
        const rimBase = b.P.length / 3;
        const f = ri === 0 ? 0 : 1;
        for (let j = 0; j <= segs; j++) {
          const jj = j % segs;
          const ang = (jj / segs) * Math.PI * 2;
          const bp = macroBarkPlate(ang + f * twistRate, f * alongScale, pid);
          const radial = vAdd(vMul(fU, Math.cos(ang) * ex), vMul(fV, Math.sin(ang) * ey));
          const pos = vAdd(ctr, vMul(radial, rCap * (1 + furrowDepth * bp)));
          b.pushV(pos, capN, fU, 1, 1.0, jj / segs, pid, baseEnt, 1, [0.14, 0, 1.0, jj / segs], [0.45, 0.30, 0.18, 0.06], 0, 1.0);
        }
        for (let j = 0; j < segs; j++) {
          if (flip) b.IDX.push(cVert, rimBase + j + 1, rimBase + j);
          else b.IDX.push(cVert, rimBase + j, rimBase + j + 1);
        }
      };
      if (endStyle === 'sawcut') addCutCap(0, true);
      addCutCap(M - 1, false);
    }
  };

  /** 6-station crooked gnarled bonsai driftwood branch + optional forked sub-snag (`ss = 0` + `ss = 1` or splinter)! */
  const addGnarledBranch = (origin: V3, outDir: V3, rBase: number, lenTotal: number, salt: number) => {
    const dir0 = vNorm(outDir);
    const [bU, bV] = basisFromDir(dir0, viewY);
    const pts: V3[] = [origin];
    let cur = origin;
    let d = dir0;
    for (let s = 1; s <= 5; s++) {
      const f = s / 5;
      const kinkU = (hash1(salt * 19 + s * 11) - 0.5) * 0.72;
      const kinkV = (hash1(salt * 29 + s * 17) - 0.5) * 0.56 + 0.18;
      d = vNorm(vAdd(d, vAdd(vMul(bU, kinkU), vMul(bV, kinkV))));
      cur = vAdd(cur, vMul(d, (lenTotal / 5) * (1.12 - 0.22 * f)));
      pts.push(cur);
    }
    const endStyle = hash1(salt * 41 + seed) > 0.45 ? 'splinter' : 'sawcut';
    addBarkLimb(pts, rBase, rBase * 0.34, 12, endStyle, 0.24, false);

    // Organic forked sub-snag branching off station 2
    const forkRoot = pts[2];
    const fDir0 = vNorm(vAdd(d, vAdd(vMul(bU, hash1(salt * 53) > 0.5 ? 0.85 : -0.85), vMul(bV, 0.35))));
    const fPts: V3[] = [
      forkRoot,
      vAdd(forkRoot, vMul(fDir0, lenTotal * 0.24)),
      vAdd(forkRoot, vAdd(vMul(fDir0, lenTotal * 0.46), vMul(viewY, lenTotal * 0.10))),
      vAdd(forkRoot, vAdd(vMul(fDir0, lenTotal * 0.62), vMul(viewY, lenTotal * 0.16))),
    ];
    addBarkLimb(fPts, rBase * 0.54, rBase * 0.20, 10, 'splinter', 0.22, false);
  };

  /** Ultra-thin 20-step curling freshly-planed golden carpenter wood shaving (`ss = 2`, translucent SSS ribbon!). */
  const addWoodShaving = (origin: V3, dir: V3, upHint: V3, scale: number) => {
    const pid = b.nextPiece();
    const fwd = vNorm(dir);
    let side = vCross(fwd, upHint);
    if (vLen(side) < 0.1) side = vCross(fwd, [1, 0, 0]);
    side = vNorm(side);
    const up = vNorm(vCross(side, fwd));
    const steps = 20;
    const width = 0.24 * scale;

    for (const faceS of [1, -1]) {
      const vStart = b.P.length / 3;
      const triStart = b.IDX.length;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const ang = f * Math.PI * 3.4;
        const spiralR = (0.56 - 0.36 * f) * scale;
        const spine = vAdd(
          vAdd(
            vAdd(origin, vMul(fwd, 0.12 * scale + Math.sin(ang) * spiralR)),
            vMul(up, (1 - Math.cos(ang)) * spiralR * 0.90),
          ),
          vMul(side, f * 0.38 * scale),
        );
        const radOut = vNorm(vAdd(vMul(fwd, Math.sin(ang)), vMul(up, -Math.cos(ang))));
        const wCur = width * (0.28 + 0.72 * Math.sin(Math.pow(f, 0.55) * Math.PI * 0.92));
        const pL = vAdd(spine, vMul(side, -wCur * 0.5));
        const pR = vAdd(spine, vMul(side, wCur * 0.5));
        const ao = (1 - f) * 0.26;
        b.pushV(pL, vMul(radOut, faceS), fwd, 2, f, 0, pid, baseEnt, faceS, [ao, 0, f, 0], [0.85, 0.70, 0.45, 0], 0, f);
        b.pushV(pR, vMul(radOut, faceS), fwd, 2, f, 1, pid, baseEnt, faceS, [ao, 0, f, 1], [0.85, 0.70, 0.45, 0], 0, f);
      }
      for (let i = 0; i < steps; i++) {
        const r0 = vStart + i * 2;
        if (faceS > 0) b.IDX.push(r0, r0 + 1, r0 + 2, r0 + 1, r0 + 3, r0 + 2);
        else b.IDX.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
      }
      b.recomputeNormals(vStart, (steps + 1) * 2, triStart);
    }
  };

  /** High-res 16x6 horizontal ruffled Trametes turkey-tail woody bracket fungus cluster (`ss = 3`, striped cap + spore underside!). */
  const addBracketFungus = (origin: V3, outDir: V3, rad: number, salt: number) => {
    const up = viewY;
    let out = vSub(outDir, vMul(up, vDot(outDir, up)));
    if (vLen(out) < 0.15) out = [1, 0, 0];
    out = vNorm(out);
    const side = vNorm(vCross(up, out));

    // Clustered 3-shelf overlapping Trametes bracket colony!
    const tiers: [number, number, number, number][] = [
      [0.0, 0.0, 1.0, 0],
      [0.26 * rad, 0.24 * rad, 0.78, 1.4],
      [-0.22 * rad, -0.22 * rad, 0.66, 2.7],
    ];
    for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
      const [dy, dSide, sc, ph] = tiers[tIdx];
      const pid = b.nextPiece();
      const tOrigin = vAdd(origin, vAdd(vMul(up, dy), vMul(side, dSide)));
      const rCur = rad * sc;
      const nAng = 16;
      const nRad = 6;
      const thick = 0.055 * rCur;

      for (const sideS of [1, -1]) {
        const vStart = b.P.length / 3;
        const triStart = b.IDX.length;
        for (let ir = 0; ir <= nRad; ir++) {
          const rf = ir / nRad;
          for (let ia = 0; ia <= nAng; ia++) {
            const af = ia / nAng;
            const ang = (af - 0.5) * Math.PI * 1.18;
            const dir = vAdd(vMul(out, Math.cos(ang)), vMul(side, Math.sin(ang)));
            const scallop = 0.86 + 0.14 * Math.sin(af * Math.PI * 6 + salt + ph) + 0.06 * Math.cos(af * Math.PI * 11 + ph);
            const dist = rCur * rf * scallop;
            const wave = rf * rf * 0.16 * rCur * Math.sin(af * Math.PI * 5 + salt + ph) - rf * rf * 0.06 * rCur;
            const p = vAdd(vAdd(tOrigin, vMul(dir, dist)), vMul(up, wave + sideS * thick * (1 - 0.72 * rf)));
            const ao = sideS < 0 ? 0.70 : (1 - rf) * 0.42;
            b.pushV(p, vMul(up, sideS), dir, 3, rf, af, pid, baseEnt, sideS, [ao, sideS > 0 ? 1 : 0, rf, af], [0.6, 0.4, 0.25, 0], 0, rf);
          }
        }
        const stride = nAng + 1;
        for (let ir = 0; ir < nRad; ir++) {
          for (let ia = 0; ia < nAng; ia++) {
            const a0 = vStart + ir * stride + ia;
            if (sideS > 0) b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
            else b.IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
        b.recomputeNormals(vStart, (nRad + 1) * stride, triStart);
      }
    }
  };

  /** Delicate 14-blade velvety bark-crevice moss & pale-sage lichen micro-tuft (`ss = 4`, ZERO 90s green spheres!). */
  const addBarkMossCrevice = (origin: V3, outDir: V3, scale: number, salt: number) => {
    const pid = b.nextPiece();
    const [uAx, vAx, wAx] = basisFromDir(outDir);
    const tone = hash1(salt * 37 + seed);
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2 + hash1(salt * 19 + k);
      const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      const root = vAdd(origin, vMul(rad, 0.42 * scale * Math.sqrt(hash1(salt * 29 + k))));
      const grow = vNorm(vAdd(vMul(wAx, 0.65), vMul(rad, 0.75)));
      const side = vNorm(vCross(grow, wAx));
      const bLen = (0.34 + 0.34 * hash1(salt * 41 + k)) * scale;
      const bWid = 0.085 * scale;
      const tip = vAdd(root, vMul(grow, bLen));
      const base = b.P.length / 3;
      b.pushV(vAdd(root, vMul(side, -bWid)), wAx, grow, 4, 0, tone, pid, baseEnt, 1, [0.72, tone, 0, tone], [0.2, 0.4, 0.1, 0], 0, 0);
      b.pushV(vAdd(root, vMul(side, bWid)), wAx, grow, 4, 0, tone, pid, baseEnt, 1, [0.72, tone, 0, tone], [0.2, 0.4, 0.1, 0], 0, 0);
      b.pushV(tip, wAx, grow, 4, 1, tone, pid, baseEnt, 1, [0.05, tone, 1, tone], [0.4, 0.6, 0.2, 0], 0, 1);
      b.IDX.push(base, base + 1, base + 2, base, base + 2, base + 1);
    }
  };

  // ---- PROTEINS: Craggy ancient oak limbs + chisel-carved heartwood + gnarled bonsai forks + fungi + shavings! ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const smoothHx = subdivideCatmullRom(fairCurvePts(hx.spine.map((s) => s.pos), 1), motifs.lod < 0.6 ? 1 : 2);
    const endStyle = hash1(hx.index * 23 + seed) > 0.35 ? 'sawcut' : 'splinter';
    addBarkLimb(smoothHx, 1.10 * mS, 0.94 * mS, limbSegs, endStyle, 0.24, true);

    const midT = hx.turns[Math.floor(hx.turns.length * 0.5)];
    if (midT) {
      addGnarledBranch(midT.caPos, vNorm(vAdd(midT.radial, vMul(viewY, 0.25))), 0.52 * mS, 3.8 * wScale, hx.index * 31 + seed);
      if (hx.index % 2 === 0) {
        addBracketFungus(vAdd(midT.caPos, vMul(midT.binormal, 0.85 * mS)), midT.binormal, 2.05 * wScale, hx.index * 17 + seed);
      } else {
        addWoodShaving(vAdd(midT.caPos, vMul(midT.radial, 0.85 * mS)), midT.radial, viewY, 2.55 * wScale);
        addBarkMossCrevice(vAdd(midT.caPos, vMul(midT.binormal, 0.92 * mS)), midT.binormal, 1.35 * mS, hx.index * 47 + seed);
      }
    }
  }

  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const smoothSt = subdivideCatmullRom(fairCurvePts(st.spine.map((s) => s.pos), 1), 1);
    // Hand-adzed chisel-carved hardwood plank ribbons with oak bark edges (`elliptical: [1.55, 0.42]`, `allowCarvedFlats: true`)!
    addBarkLimb(smoothSt, 1.02 * mS, 0.88 * mS, 14, 'sawcut', 0.20, true, [1.55, 0.42]);
    if (st.index % 2 === 0) {
      const sp = st.spine[Math.floor(st.spine.length * 0.5)];
      const outB = vDot(vSub(sp.pos, motifs.center), sp.binormal) >= 0 ? sp.binormal : vMul(sp.binormal, -1);
      addBracketFungus(vAdd(sp.pos, vMul(outB, 0.58 * mS)), sp.normal, 1.95 * wScale, st.index * 29 + seed);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    addWoodShaving(vAdd(sh.center, vMul(outN, 0.85 * mS)), sh.uAxis, viewY, 2.65 * wScale);
    addBarkMossCrevice(vAdd(sh.center, vMul(outN, 0.72 * mS)), outN, 1.25 * mS, sh.sheetId * 53 + seed);
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const smoothLp = subdivideCatmullRom(fairCurvePts(lp.spine.map((s) => s.pos), 1), 1);
    addBarkLimb(smoothLp, 0.56 * mS, 0.48 * mS, 12, 'blunt', 0.22, false);
  }

  // ---- DNA / RNA: Craggy ancient oak driftwood double helix + gnarled bonsai branches + Trametes fungi + curled shavings! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    if (rl.spine.length < 2) continue;
    const smoothRail = subdivideCatmullRom(fairCurvePts(rl.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 1 : 2);
    addBarkLimb(smoothRail, 1.12 * mS, 1.02 * mS, limbSegs, 'sawcut', 0.24, true);

    const rStep = Math.max(2, Math.floor(rl.spine.length / (motifs.lod < 0.6 ? 6 : 8)));
    for (let si = 1; si < rl.spine.length - 1; si += rStep) {
      const sp = rl.spine[si];
      const outDir = vNorm(vSub(sp.pos, motifs.center));
      if ((ri + si) % 3 === 0) {
        addGnarledBranch(sp.pos, vNorm(vAdd(outDir, vMul(sp.tan, 0.3))), 0.52 * mS, 3.8 * wScale, (ri * 100 + si) * 19 + seed);
      } else if ((ri + si) % 3 === 1) {
        addBracketFungus(vAdd(sp.pos, vMul(outDir, 0.65 * mS)), outDir, 1.95 * wScale, (ri * 100 + si) * 23 + seed);
      } else {
        addWoodShaving(vAdd(sp.pos, vMul(outDir, 0.65 * mS)), outDir, viewY, 2.45 * wScale);
        addBarkMossCrevice(vAdd(sp.pos, vMul(outDir, 0.85 * mS)), outDir, 1.30 * mS, (ri * 100 + si) * 37 + seed);
      }
    }
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    const rungPts = [bp.pA, vLerp(bp.pA, bp.pB, 0.35), vLerp(bp.pA, bp.pB, 0.65), bp.pB];
    addBarkLimb(rungPts, 0.48 * mS, 0.48 * mS, 12, 'blunt', 0.22, true);
    if (i % (bpStep * 2) === 0) {
      addBracketFungus(bp.mid, bp.dir, 1.80 * wScale, i * 31 + seed);
    }
  }

  const woodRes = b.finish();
  for (let i = 0; i < woodRes.vertexCount; i++) woodRes.info[4 * i] = baseEnt;
  return woodRes;
}

// =========================================================================
// 7. FLORAL VINE (`botanical`): True Cinema4D 5-whorl silky English Garden Roses (matching Taxol!) + delicate emerald vines!
// =========================================================================
export function buildMacroBotanical(motifs: MacroMotifs, seed: number, frameAxes?: [V3, V3, V3]): MeshData {
  const b = new MacroMeshBuilder();
  const mS = Math.max(0.84, Math.min(1.32, motifs.radius / 18.6));
  const viewZ: V3 = frameAxes ? vNorm(frameAxes[2]) : [0, 0, 1];
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // Helper: Silky high-res curved botanical rose leaflet (`ss = 1`, proper V-fold + midrib UV `across` = 0..1!)
  const addRoseLeaf = (origin: V3, dir: V3, upHint: V3, length: number, width: number, salt: number) => {
    const fwd = vNorm(dir);
    let side = vCross(fwd, upHint);
    if (vLen(side) < 0.1) side = vCross(fwd, [0, 1, 0]);
    if (vLen(side) < 0.1) side = vCross(fwd, [1, 0, 0]);
    side = vNorm(side);
    const up = vNorm(vCross(side, fwd));
    const NS = 8, NW = 6, stride = NW + 1;
    const pid = b.nextPiece();
    const tone = hash1(salt * 19 + seed);
    for (const faceS of [1, -1]) {
      const vStart = b.P.length / 3;
      const triStart = b.IDX.length;
      for (let i = 0; i <= NS; i++) {
        const s = i / NS;
        const baseEnv = Math.pow(Math.sin(Math.pow(s, 0.68) * Math.PI), 0.78);
        const halfW = width * 0.5 * Math.max(0.015, baseEnv);
        const arch = (Math.sin(s * Math.PI * 0.85) * 0.13 - s * s * 0.24) * length;
        const spine = vAdd(vAdd(origin, vMul(fwd, s * length)), vMul(up, arch));
        for (let j = 0; j <= NW; j++) {
          const v = j / NW;
          const x = (v - 0.5) * 2;
          const vFold = (Math.abs(x) * 0.18 + Math.sin(Math.abs(x) * Math.PI) * 0.04) * width * Math.sin(s * Math.PI * 0.92);
          const pos = vAdd(vAdd(spine, vMul(side, x * halfW)), vMul(up, vFold + faceS * 0.012));
          const ao = (1 - s) * 0.42 + (1 - Math.abs(x)) * 0.10;
          b.pushV(pos, vMul(up, faceS), fwd, 1, s, v, pid, baseEnt, 1, [ao, tone, s, v], [0.2, 0.6, 0.2, 0], 0, s);
        }
      }
      for (let i = 0; i < NS; i++) {
        for (let j = 0; j < NW; j++) {
          const a0 = vStart + i * stride + j;
          if (faceS > 0) b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else b.IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
      b.recomputeNormals(vStart, (NS + 1) * stride, triStart);
    }
  };

  // Helper: Silky 4-whorl Cinema4D English Garden Rose (`ss = 2`, broad rounded cupped recurved petals matching Taxol!)
  const addEnglishRose = (ctr: V3, up: V3, scale: number, isBud: boolean, salt: number) => {
    let uDir = vNorm(up);
    if (vDot(uDir, viewZ) < 0) uDir = vMul(uDir, -1);
    const faceUp = vNorm(vAdd(vMul(uDir, 0.34), vMul(viewZ, 0.94)));
    const [uAx, vAx, wAx] = basisFromDir(faceUp);
    const pid = b.nextPiece();

    // 5 crisp dark-green calyx sepals cradling base
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + salt;
      const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
      const sDir = vNorm(vAdd(vMul(rad, isBud ? 0.55 : 0.92), vMul(wAx, isBud ? 0.78 : -0.18)));
      addRoseLeaf(vSub(ctr, vMul(wAx, 0.12 * scale)), sDir, wAx, 1.05 * scale, 0.42 * scale, salt + k);
    }

    // Delicate golden stamen crown tucked deep in rose heart (`ss = 3` — tiny filaments, NEVER a huge yellow ball!)
    if (!isBud) {
      for (let st = 0; st < 7; st++) {
        const ang = (st / 7) * Math.PI * 2 + salt;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const tip = vAdd(vAdd(ctr, vMul(rad, 0.12 * scale)), vMul(wAx, 0.24 * scale));
        b.addSphere(tip, 0.08 * scale, 4, 5, 3, pid, baseEnt);
      }
    }

    // Broad semicircular deeply cupped English Garden Rose petals (exact Taxol botanicalMesh curve!)
    const whorls = isBud
      ? [
          { n: 4, r0: 0.02, tilt: 0.12, len: 0.52, wid: 0.58, curl: -0.28, widId: 0.04, ruf: 0.02 },
          { n: 5, r0: 0.08, tilt: 0.34, len: 0.68, wid: 0.78, curl: 0.10, widId: 0.48, ruf: 0.03 },
        ]
      : [
          { n: 4, r0: 0.02, tilt: 0.12, len: 0.46, wid: 0.56, curl: -0.28, widId: 0.02, ruf: 0.018 },
          { n: 5, r0: 0.08, tilt: 0.32, len: 0.64, wid: 0.80, curl: 0.02, widId: 0.26, ruf: 0.026 },
          { n: 7, r0: 0.14, tilt: 0.58, len: 0.82, wid: 1.04, curl: 0.36, widId: 0.58, ruf: 0.038 },
          { n: 8, r0: 0.21, tilt: 0.88, len: 0.98, wid: 1.24, curl: 0.68, widId: 0.92, ruf: 0.048 },
        ];
    const NU = 8, NV = 6, stride = NU + 1;
    whorls.forEach((wh, wi) => {
      for (let k = 0; k < wh.n; k++) {
        const ang = (k / wh.n) * Math.PI * 2 + wi * 1.18 + hash1(salt * 17 + wi * 13 + k) * 0.22;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const tang = vAdd(vMul(uAx, -Math.sin(ang)), vMul(vAx, Math.cos(ang)));
        const pOrigin = vAdd(vAdd(ctr, vMul(rad, wh.r0 * scale)), vMul(wAx, (wi === 0 ? 0.06 : wi * 0.02) * scale));
        const pLen = wh.len * scale * (0.94 + 0.12 * hash1(salt * 31 + wi * 7 + k));
        const pWid = wh.wid * scale;
        const ph = hash1(salt * 53 + wi * 11 + k) * Math.PI * 2;
        const gridP: V3[][] = [];
        for (let iv = 0; iv <= NV; iv++) {
          const fv = iv / NV;
          const rowP: V3[] = [];
          const widthEnv = Math.pow(Math.sin(Math.pow(fv, 0.46) * Math.PI * 0.90), 0.52);
          const angOut = wh.tilt * (0.40 + 0.60 * fv) + wh.curl * fv * fv * 0.68;
          const spine = vAdd(vAdd(pOrigin, vMul(wAx, fv * pLen * Math.cos(angOut))), vMul(rad, fv * pLen * Math.sin(angOut)));
          for (let iu = 0; iu <= NU; iu++) {
            const fu = (iu / NU) * 2 - 1;
            const capCurve = 1 - 0.16 * fu * fu * fv;
            const cupIn = (1 - fu * fu) * 0.34 * pWid * Math.sin(fv * Math.PI * 0.88);
            const rimRoll = fv > 0.62 ? Math.pow((fv - 0.62) / 0.38, 2) * wh.curl * 0.24 * scale * (0.75 + 0.35 * fu * fu) : 0;
            const ruffle = Math.sin(fu * Math.PI * 1.6 + ph) * wh.ruf * scale * fv * fv;
            rowP.push(
              vAdd(
                vAdd(vAdd(pOrigin, vMul(vSub(spine, pOrigin), capCurve)), vMul(tang, fu * pWid * 0.5 * widthEnv)),
                vAdd(vMul(rad, -cupIn * 0.50 + rimRoll + ruffle), vMul(wAx, -Math.abs(fu) * 0.03 * pLen * fv)),
              ),
            );
          }
          gridP.push(rowP);
        }
        for (const sideS of [1, -1]) {
          const vStart = b.P.length / 3;
          const triStart = b.IDX.length;
          for (let iv = 0; iv <= NV; iv++) {
            const fv = iv / NV;
            for (let iu = 0; iu <= NU; iu++) {
              const fu = iu / NU;
              const ao = Math.min(0.95, (1 - wh.widId) * (1 - fv * 0.72) * 0.88 + (1 - fv) * 0.38);
              const colorU = Math.min(1, wh.widId * 0.48 + fv * 0.62);
              b.pushV(gridP[iv][iu], vMul(wAx, sideS), tang, 2, colorU, fu, pid, baseEnt, 1, [ao, wh.widId, colorU, fu], [0.95, 0.65, 0.72, 0], 0, colorU);
            }
          }
          for (let iv = 0; iv < NV; iv++) {
            for (let iu = 0; iu < NU; iu++) {
              const a0 = vStart + iv * stride + iu;
              if (sideS > 0) b.IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
              else b.IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
            }
          }
          b.recomputeNormals(vStart, (NV + 1) * stride, triStart);
        }
      }
    });
  };

  const addTendril = (origin: V3, dir: V3, len: number, salt: number) => {
    const [u, v, w] = basisFromDir(dir);
    const pts: V3[] = [];
    for (let k = 0; k <= 12; k++) {
      const f = k / 12;
      const a = f * Math.PI * 4.2 + salt;
      const r = len * 0.16 * (0.4 + 0.6 * f);
      pts.push(vAdd(origin, vAdd(vMul(w, f * len), vAdd(vMul(u, Math.cos(a) * r), vMul(v, Math.sin(a) * r)))));
    }
    b.addTube(pts, (f) => 0.14 * mS * (1 - 0.55 * f), 5, 0, b.nextPiece(), baseEnt, { capEnds: true });
  };

  // Proportional bloom scale so tRNA (R~28) & large dimers (R~36) bloom as richly as B-DNA (R~17) & Taxol!
  const roseS = Math.max(2.35, Math.min(4.15, motifs.radius * 0.142));
  const leafL = Math.max(3.1, Math.min(5.2, motifs.radius * 0.185));

  // ---- PROTEINS: Graceful twisting emerald vines + airy Cinema4D silky English Garden Roses! ----
  const placedRoses: V3[] = [];
  const tryRose = (pos: V3, up: V3, scale: number, isBud: boolean, salt: number, minGap = roseS * 1.45) => {
    if (!isBud && placedRoses.some((q) => vLen(vSub(q, pos)) < minGap)) return false;
    if (!isBud) placedRoses.push(pos);
    addEnglishRose(pos, up, scale, isBud, salt);
    return true;
  };

  for (const hx of motifs.helices) {
    const smoothHx = subdivideCatmullRom(fairCurvePts(hx.spine.map((s) => s.pos), 1), motifs.lod < 0.6 ? 1 : 2);
    b.addTube(smoothHx, () => 0.46 * mS, 10, 0, b.nextPiece(), baseEnt, { capEnds: true });
    const step = motifs.lod < 0.6 ? 3 : 2;
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const pos = vAdd(t.caPos, vMul(t.radial, 0.55 * mS));
      if (!tryRose(pos, t.radial, roseS * 0.96, false, hx.index * 11 + ti + seed)) {
        addRoseLeaf(pos, t.binormal, viewZ, leafL, leafL * 0.48, hx.index * 7 + ti);
        addTendril(pos, t.radial, leafL, hx.index * 7 + ti);
      }
    }
  }
  for (const st of motifs.strands) {
    b.addTube(st.spine.map((s) => s.pos), () => 0.42 * mS, 8, 0, b.nextPiece(), baseEnt, { capEnds: true });
    for (let k = 1; k < st.spine.length - 1; k += 2) {
      const sp = st.spine[k];
      const sgn = k % 4 === 1 ? 1 : -1;
      addRoseLeaf(sp.pos, vNorm(vAdd(sp.tan, vMul(sp.normal, sgn * 0.9))), viewZ, leafL * 0.95, leafL * 0.46, st.index * 13 + k);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    tryRose(vAdd(sh.center, vMul(outN, 0.9 * mS)), outN, roseS * 1.08, false, sh.sheetId * 5 + seed);
  }
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    b.addTube(lp.spine.map((s) => s.pos), () => 0.36 * mS, 8, 0, b.nextPiece(), baseEnt, { capEnds: true });
    if (lp.spine.length >= 4) {
      const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
      const outDir = vNorm(vSub(sp.pos, motifs.center));
      if (!tryRose(sp.pos, outDir, roseS * 0.88, false, lp.index + seed, roseS * 1.9)) {
        if (lp.index % 2 === 0) addEnglishRose(sp.pos, outDir, roseS * 0.65, true, lp.index + seed);
      }
    }
  }

  // ---- DNA / RNA: Smooth graceful emerald double-helix vines garlanded with silky English Garden Roses! ----
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rl = motifs.rails[ri];
    const smoothRail = subdivideCatmullRom(fairCurvePts(rl.spine.map((s) => s.pos), 2), motifs.lod < 0.55 ? 1 : 2);
    b.addTube(smoothRail, () => 0.52 * mS, 10, 0, b.nextPiece(), baseEnt, { capEnds: true });
    const lStep = Math.max(2, Math.floor(rl.spine.length / (motifs.lod < 0.6 ? 7 : 12)));
    for (let si = 1; si < rl.spine.length - 1; si += lStep) {
      const sp = rl.spine[si];
      const outDir = vNorm(vSub(sp.pos, motifs.center));
      if (!tryRose(vAdd(sp.pos, vMul(outDir, 0.65 * mS)), outDir, roseS * 1.05, false, ri * 17 + si + seed, roseS * 1.25)) {
        addRoseLeaf(sp.pos, vNorm(vAdd(outDir, vMul(sp.tan, 0.55))), viewZ, leafL, leafL * 0.48, ri * 23 + si);
        addRoseLeaf(sp.pos, vNorm(vAdd(outDir, vMul(sp.tan, -0.55))), viewZ, leafL * 0.86, leafL * 0.44, ri * 29 + si);
        addTendril(sp.pos, outDir, leafL, ri * 13 + si);
      }
    }
  }
  const bpStep = motifs.basePairs.length > 40 ? 2 : 1;
  for (let i = 0; i < motifs.basePairs.length; i += bpStep) {
    const bp = motifs.basePairs[i];
    b.addTube([bp.pA, bp.pB], () => 0.28 * mS, 8, 0, b.nextPiece(), baseEnt);
    if (i % (bpStep * 3) === 1) {
      tryRose(bp.mid, bp.normal, roseS * 0.96, false, i * 7 + seed, roseS * 1.4);
    } else if (i % (bpStep * 3) === 2) {
      addEnglishRose(bp.mid, bp.normal, roseS * 0.64, true, i * 11 + seed);
    } else {
      addRoseLeaf(bp.mid, bp.dir, viewZ, leafL * 0.90, leafL * 0.44, i * 13 + seed);
      for (let k = 0; k < 3; k++) {
        b.addSphere(vAdd(bp.mid, vAdd(vMul(bp.normal, (0.7 + k * 0.28) * mS), vMul(bp.dir, (k - 1) * 0.45 * mS))), 0.36 * mS, 6, 8, 4, b.nextPiece(), baseEnt);
      }
    }
  }

  const botRes = b.finish();
  for (let i = 0; i < botRes.vertexCount; i++) botRes.info[4 * i] = baseEnt;
  return botRes;
}

// =========================================================================
// 7. SMOOTH ELASTIC APPLE SILICONE & GUMMY BEAR (`silicone`, `gummy`):
//    Hyper-smooth C2 Catmull-Rom capsule rails with hemispherical dome caps,
//    rhythmic bouncy nucleotide swells, and taut elastic twin-pillow / jelly-bean
//    base-pair bridges (ZERO boxy Lego slabs, ZERO flat-cut hollow pipe ends!).
// =========================================================================
function subdivideCatmullRom(pts: V3[], subPerSeg: number): V3[] {
  const n = pts.length;
  if (n < 2 || subPerSeg <= 1) return pts;
  const out: V3[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s < subPerSeg; s++) {
      const f = s / subPerSeg;
      const f2 = f * f;
      const f3 = f2 * f;
      const evalC = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f2 + (-a + 3 * b - 3 * c + d) * f3);
      out.push([
        evalC(p0[0], p1[0], p2[0], p3[0]),
        evalC(p0[1], p1[1], p2[1], p3[1]),
        evalC(p0[2], p1[2], p2[2], p3[2]),
      ]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

function baseLetterCode(ch: string): number {
  const c = (ch || 'A').toUpperCase();
  if (c === 'A') return 0;
  if (c === 'T' || c === 'U') return 1;
  if (c === 'G') return 2;
  return 3;
}

function complementBaseCode(ch: string): number {
  const c = (ch || 'A').toUpperCase();
  if (c === 'A') return 1; // T / U
  if (c === 'T' || c === 'U') return 0; // A
  if (c === 'G') return 3; // C
  return 2; // G
}

function addElasticCapsuleTube(
  b: MacroMeshBuilder,
  pts: V3[],
  segs: number,
  ss: number,
  pid: number,
  entityIdx: number,
  opts: {
    radiusFn: (f: number, ang: number) => number;
    elliptical?: [number, number];
    hints?: V3[];
    elem?: [number, number, number, number];
    hetW?: (f: number, ang: number) => number;
    acrossFn?: (f: number, ang: number) => number;
    aoFn?: (f: number, ang: number) => number;
  },
): void {
  const M = pts.length;
  if (M < 2) return;
  const [ex, ey] = opts.elliptical ?? [1, 1];
  const elem = opts.elem ?? [0.5, 0.5, 0.5, 0];
  const capRings = 5;
  const stride = segs + 1;

  // Build parallel-transport frames cleanly along the upsampled spine
  const tans: V3[] = new Array(M);
  const uAxes: V3[] = new Array(M);
  const vAxes: V3[] = new Array(M);
  let [uAx, vAx] = basisFromDir(vSub(pts[1], pts[0]), opts.hints?.[0]);
  for (let i = 0; i < M; i++) {
    const tan = vNorm(
      i === 0 ? vSub(pts[1], pts[0]) : i === M - 1 ? vSub(pts[M - 1], pts[M - 2]) : vSub(pts[i + 1], pts[i - 1]),
    );
    if (opts.hints?.[i]) {
      const h = opts.hints[i];
      const proj = vSub(h, vMul(tan, vDot(h, tan)));
      if (vLen(proj) > 1e-4) {
        const cand = vNorm(proj);
        uAx = vDot(cand, uAx) < 0 ? vMul(cand, -1) : cand;
        vAx = vNorm(vCross(tan, uAx));
      }
    } else {
      const proj = vSub(uAx, vMul(tan, vDot(uAx, tan)));
      if (vLen(proj) > 1e-4) {
        uAx = vNorm(proj);
        vAx = vNorm(vCross(tan, uAx));
      } else {
        [uAx, vAx] = basisFromDir(tan);
      }
    }
    tans[i] = tan;
    uAxes[i] = uAx;
    vAxes[i] = vAx;
  }

  const vStart = b.P.length / 3;
  const triStart = b.IDX.length;
  let totalRings = 0;

  const emitRing = (
    ctr: V3,
    uA: V3,
    vA: V3,
    tan: V3,
    f: number,
    rMul: number,
    zShift: number,
    aoExtra = 0,
  ) => {
    const cPos = zShift !== 0 ? vAdd(ctr, vMul(tan, zShift)) : ctr;
    for (let j = 0; j <= segs; j++) {
      const ang = ((j % segs) / segs) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const r = Math.max(0.005, opts.radiusFn(f, ang) * rMul);
      const off = vAdd(vMul(uA, ca * r * ex), vMul(vA, sa * r * ey));
      const nrm = vNorm(vAdd(vMul(uA, ca / Math.max(0.18, ex)), vMul(vA, sa / Math.max(0.18, ey))));
      const pos = vAdd(cPos, off);
      const hw = opts.hetW ? opts.hetW(f, ang) : 0.2;
      const across = opts.acrossFn ? opts.acrossFn(f, ang) : hw * 0.85;
      const ao = Math.min(0.65, (opts.aoFn ? opts.aoFn(f, ang) : 0.14) + aoExtra);
      b.pushV(pos, nrm, tan, ss, f, across, pid, entityIdx, 1, [ao, ao, ao * 0.72, hw], elem, 0, f);
    }
    totalRings++;
  };

  // Start silky hemispherical dome cap (pole -> equator at i = 0)
  const rStartAvg = opts.radiusFn(0, 0) * Math.min(ex, ey);
  for (let k = capRings; k >= 1; k--) {
    const theta = (k / capRings) * (Math.PI * 0.5);
    const rMul = k === capRings ? 0.004 : Math.cos(theta);
    const zShift = -Math.sin(theta) * rStartAvg * 0.92;
    emitRing(pts[0], uAxes[0], vAxes[0], tans[0], 0, rMul, zShift, 0);
  }

  // Smooth elastic body rings
  for (let i = 0; i < M; i++) {
    emitRing(pts[i], uAxes[i], vAxes[i], tans[i], i / (M - 1), 1.0, 0, 0);
  }

  // End silky hemispherical dome cap (equator at i = M - 1 -> pole)
  const rEndAvg = opts.radiusFn(1, 0) * Math.min(ex, ey);
  for (let k = 1; k <= capRings; k++) {
    const theta = (k / capRings) * (Math.PI * 0.5);
    const rMul = k === capRings ? 0.004 : Math.cos(theta);
    const zShift = Math.sin(theta) * rEndAvg * 0.92;
    emitRing(pts[M - 1], uAxes[M - 1], vAxes[M - 1], tans[M - 1], 1, rMul, zShift, 0);
  }

  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = vStart + i * stride + j;
      b.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
    }
  }
  b.recomputeNormals(vStart, totalRings * stride, triStart, totalRings, stride);
}

function fairCurvePts(pts: V3[], passes: number): V3[] {
  if (pts.length < 3 || passes <= 0) return pts;
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const next: V3[] = [cur[0]];
    for (let i = 1; i < cur.length - 1; i++) {
      const a = cur[i - 1], m = cur[i], c = cur[i + 1];
      next.push([
        0.25 * a[0] + 0.5 * m[0] + 0.25 * c[0],
        0.25 * a[1] + 0.5 * m[1] + 0.25 * c[1],
        0.25 * a[2] + 0.5 * m[2] + 0.25 * c[2],
      ]);
    }
    next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

export function buildMacroElastic(
  motifs: MacroMotifs,
  isGummy: boolean,
  seed: number,
  artOn: boolean,
): MeshData {
  const b = new MacroMeshBuilder();
  const lodScale = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const tubeSegs = motifs.lod < 0.48 ? 12 : motifs.lod < 0.72 ? 16 : 22;
  const rungSegs = motifs.lod < 0.48 ? 12 : motifs.lod < 0.72 ? 16 : 20;
  const artMul = artOn ? 1.16 : 1.0;

  // ---- 1) DNA & RNA: Apple-Smooth Faired Elastic Helical Rails + Plump Bouncy Twin-Pillow Rungs ----
  // Keep a lookup from raw sugar anchor positions -> smoothed rail spine positions so every
  // elastic base-pair bridge docks dead-center inside the silky faired backbone rail with zero gaps!
  const railBaseR = (isGummy ? 1.44 : 1.32) * lodScale * artMul;
  const railSnaps: { raw: V3; smooth: V3 }[] = [];

  for (const rail of motifs.rails) {
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    // 2 passes of Laplacian curve-fairing eliminate jagged sugar-pucker zig-zags while preserving
    // true helical pitch and 3D fold -> molten Apple liquid-silicone / smooth gummy curves!
    const fairedPts = fairCurvePts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) {
      railSnaps.push({ raw: rawPts[i], smooth: fairedPts[i] });
    }
    const subStep = motifs.lod < 0.5 ? 2 : 3;
    const smoothPts = subdivideCatmullRom(fairedPts, subStep);
    const ntCount = Math.max(2, Math.round(rail.spine.length / 2));
    // Subtle, silky elastic breathing pulse (no bumpy jitter!)
    const swellAmp = isGummy ? (artOn ? 0.13 : 0.085) : (artOn ? 0.10 : 0.055);
    const railElem: [number, number, number, number] = [0.5, rail.isRna ? 3.0 : 2.0, 0.5, 0];

    addElasticCapsuleTube(b, smoothPts, tubeSegs, 0, b.nextPiece(), rail.entityIdx, {
      radiusFn: (f) => {
        const pulse = 1.0 + swellAmp * Math.cos(f * ntCount * Math.PI * 1.0);
        const endSoft = 0.92 + 0.08 * Math.sin(Math.min(1, Math.max(0, f)) * Math.PI);
        return railBaseR * pulse * endSoft;
      },
      elem: railElem,
      hetW: (f) => 0.11 + 0.06 * Math.sin(f * Math.PI),
      acrossFn: () => 0.14,
      aoFn: () => 0.09,
    });
  }

  const snapToFairedRail = (p: V3): V3 => {
    let bestD2 = 16.0;
    let bestP = p;
    for (let i = 0; i < railSnaps.length; i++) {
      const r = railSnaps[i].raw;
      const dx = r[0] - p[0], dy = r[1] - p[1], dz = r[2] - p[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestP = railSnaps[i].smooth;
      }
    }
    return bestP;
  };

  // Paired & unpaired plump elastic twin-pillow / jelly-bean rungs
  const bpStep = motifs.basePairs.length > 260 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const codeA = baseLetterCode(bp.oneLetter);
    const codeB = complementBaseCode(bp.oneLetter);
    const isRnaVal = bp.isRna ? 3.0 : 2.0;
    // Playful "jumpy" elastic bounce rhythm along the ladder (amplified in Art mode!)
    const jumpWave = Math.sin(bi * 1.45 + seed * 0.7);
    const bounceVar = 1.0 + (artOn ? 0.15 : 0.065) * jumpWave;
    const tightScale = Math.min(1.0, Math.max(0.65, bp.length / 13.4)) * lodScale;
    const pid = b.nextPiece();

    if (bp.isPaired) {
      const anchorA = snapToFairedRail(bp.pA);
      const anchorB = snapToFairedRail(bp.pB);
      const chord = vSub(anchorB, anchorA);
      const chordLen = Math.max(3.5, vLen(chord));
      const dir = vNorm(chord);
      // Dock cleanly into the inner half of each faired rail so there is ZERO gap and a lush molded meniscus!
      const inset = Math.min(chordLen * 0.12, railBaseR * 0.30);
      const startP = vAdd(anchorA, vMul(dir, inset));
      const endP = vSub(anchorB, vMul(dir, inset));
      const chordMid = vLerp(startP, endP, 0.5);
      // Add subtle elastic spring arch along `bp.normal` when Art mode is active for joyful "jumpy" bounce!
      const springArch = vMul(bp.normal, (artOn ? 0.55 : 0.18) * jumpWave * lodScale);
      const ctrlP = vAdd(vLerp(chordMid, bp.mid, 1.15), springArch);

      const evalBez = (u: number): V3 => {
        const om = 1 - u;
        return [
          om * om * startP[0] + 2 * om * u * ctrlP[0] + u * u * endP[0],
          om * om * startP[1] + 2 * om * u * ctrlP[1] + u * u * endP[1],
          om * om * startP[2] + 2 * om * u * ctrlP[2] + u * u * endP[2],
        ];
      };
      const evalTan = (u: number): V3 => {
        const om = 1 - u;
        return vNorm([
          2 * om * (ctrlP[0] - startP[0]) + 2 * u * (endP[0] - ctrlP[0]),
          2 * om * (ctrlP[1] - startP[1]) + 2 * u * (endP[1] - ctrlP[1]),
          2 * om * (ctrlP[2] - startP[2]) + 2 * u * (endP[2] - ctrlP[2]),
        ]);
      };

      // Lush, plump, Apple-smooth twin-pillow elastomer bridge profile:
      // Smooth rounded meniscus at both rails -> full bouncy pillow domes -> supple elastic waist!
      const waistW = isGummy ? (artOn ? 0.72 : 0.68) : (artOn ? 0.62 : 0.58);
      const waistT = isGummy ? (artOn ? 0.70 : 0.66) : (artOn ? 0.60 : 0.56);
      const stations: [number, number, number, number, number][] = [
        // [u, widthMul (binormal), thickMul (normal), ao, hetW]
        [0.00, 0.02,   0.02,   0.22, 0.16],
        [0.03, 0.68,   0.74,   0.18, 0.24],
        [0.07, 0.86,   0.88,   0.14, 0.42],
        [0.13, 0.96,   0.94,   0.10, 0.72],
        [0.21, 1.06,   1.02,   0.07, 0.90],
        [0.28, 1.10,   1.05,   0.06, 0.96], // Lush bouncy cushion A crest
        [0.36, 1.03,   0.98,   0.08, 0.94],
        [0.43, 0.84,   0.82,   0.15, 0.88],
        [0.47, waistW + 0.08, waistT + 0.08, 0.21, 0.82],
        [0.50, waistW, waistT, 0.24, 0.78], // Supple elastic waist pinch!
        [0.53, waistW + 0.08, waistT + 0.08, 0.21, 0.82],
        [0.57, 0.84,   0.82,   0.15, 0.88],
        [0.64, 1.03,   0.98,   0.08, 0.94],
        [0.72, 1.10,   1.05,   0.06, 0.96], // Lush bouncy cushion B crest
        [0.79, 1.06,   1.02,   0.07, 0.90],
        [0.87, 0.96,   0.94,   0.10, 0.72],
        [0.93, 0.86,   0.88,   0.14, 0.42],
        [0.97, 0.68,   0.74,   0.18, 0.24],
        [1.00, 0.02,   0.02,   0.22, 0.16],
      ];

      // Plump pillow dimensions: generous width + juicy thickness while keeping crisp airy light gaps on 3.4 A B-DNA pitch!
      const maxWidthR = (isGummy ? 1.88 : 1.72) * tightScale * bounceVar * (artOn ? 1.08 : 1.0);
      const maxThickR = Math.min(1.26, (isGummy ? 1.18 : 1.08) * tightScale * bounceVar * (artOn ? 1.06 : 1.0));
      const purineBiasA = bp.isPurine ? 1.05 : 0.96;
      const purineBiasB = bp.isPurine ? 0.96 : 1.05;

      const stride = rungSegs + 1;
      const vStart = b.P.length / 3;
      const triStart = b.IDX.length;

      for (let si = 0; si < stations.length; si++) {
        const [u, wMul, tMul, ao, hetW] = stations[si];
        const cPos = evalBez(u);
        const tan = evalTan(u);
        const nProj = vSub(bp.normal, vMul(tan, vDot(bp.normal, tan)));
        const nAx = vLen(nProj) > 1e-4 ? vNorm(nProj) : basisFromDir(tan)[0];
        const bAx = vNorm(vCross(tan, nAx));
        const asym = u < 0.5 ? purineBiasA : purineBiasB;
        const rw = Math.max(0.005, maxWidthR * wMul * asym);
        const rh = Math.max(0.005, maxThickR * tMul);
        const elemCode = u < 0.5 ? codeA : codeB;
        const elem: [number, number, number, number] = [0.5, isRnaVal, elemCode / 3.0, 0];

        for (let j = 0; j <= rungSegs; j++) {
          const ang = ((j % rungSegs) / rungSegs) * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          // Apple Industrial Design superellipse squircle cushion!
          const sq = 1.0 + 0.045 * Math.cos(ang * 4);
          const off = vAdd(vMul(bAx, ca * rw * sq), vMul(nAx, sa * rh * sq));
          const nrm = vNorm(vAdd(vMul(bAx, ca / Math.max(0.15, rw)), vMul(nAx, sa / Math.max(0.15, rh))));
          const pos = vAdd(cPos, off);
          b.pushV(pos, nrm, tan, 2, u, hetW * 0.9, pid, bp.entityIdx, 1, [ao, ao, ao * 0.68, hetW], elem, 0, u);
        }
      }

      for (let si = 0; si < stations.length - 1; si++) {
        for (let j = 0; j < rungSegs; j++) {
          const a = vStart + si * stride + j;
          b.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
        }
      }
      b.recomputeNormals(vStart, stations.length * stride, triStart, stations.length, stride);
    } else {
      // Unpaired base (tRNA loops, riboswitch bulges, G-quadruplexes): plump glossy jelly-bean droplet!
      const anchorA = snapToFairedRail(bp.pA);
      const dir = vLen(vSub(bp.pB, anchorA)) > 0.25 ? vNorm(vSub(bp.pB, anchorA)) : bp.dir;
      const inset = Math.min(bp.length * 0.14, railBaseR * 0.30);
      const startP = vAdd(anchorA, vMul(dir, inset));
      const tipP = vAdd(bp.pB, vMul(dir, 1.05 * lodScale));
      const maxW = (isGummy ? 1.62 : 1.48) * lodScale * bounceVar;
      const maxH = Math.min(1.12, (isGummy ? 1.06 : 0.96) * lodScale * bounceVar);
      const elem: [number, number, number, number] = [0.5, isRnaVal, codeA / 3.0, 0];

      const dropStations: [number, number, number, number, number][] = [
        [0.00, 0.02,  0.02,  0.22, 0.16],
        [0.05, 0.64,  0.68,  0.18, 0.28],
        [0.14, 0.78,  0.78,  0.14, 0.56],
        [0.32, 0.98,  0.94,  0.09, 0.84],
        [0.54, 1.10,  1.04,  0.06, 0.96],
        [0.72, 1.05,  0.98,  0.07, 0.96],
        [0.84, 0.88,  0.84,  0.08, 0.94],
        [0.92, 0.64,  0.60,  0.10, 0.92],
        [0.97, 0.36,  0.34,  0.11, 0.90],
        [1.00, 0.015, 0.015, 0.11, 0.88],
      ];

      const stride = rungSegs + 1;
      const vStart = b.P.length / 3;
      const triStart = b.IDX.length;
      const nProj = vSub(bp.normal, vMul(dir, vDot(bp.normal, dir)));
      const nAx = vLen(nProj) > 1e-4 ? vNorm(nProj) : basisFromDir(dir)[0];
      const bAx = vNorm(vCross(dir, nAx));

      for (let si = 0; si < dropStations.length; si++) {
        const [u, wMul, tMul, ao, hetW] = dropStations[si];
        const cPos = vLerp(startP, tipP, u);
        const rw = Math.max(0.005, maxW * wMul);
        const rh = Math.max(0.005, maxH * tMul);
        for (let j = 0; j <= rungSegs; j++) {
          const ang = ((j % rungSegs) / rungSegs) * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const off = vAdd(vMul(bAx, ca * rw), vMul(nAx, sa * rh));
          const nrm = vNorm(vAdd(vMul(bAx, ca / Math.max(0.15, rw)), vMul(nAx, sa / Math.max(0.15, rh))));
          b.pushV(vAdd(cPos, off), nrm, dir, 2, u, hetW * 0.9, pid, bp.entityIdx, 1, [ao, ao, ao * 0.68, hetW], elem, 0, u);
        }
      }
      for (let si = 0; si < dropStations.length - 1; si++) {
        for (let j = 0; j < rungSegs; j++) {
          const a = vStart + si * stride + j;
          b.IDX.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
        }
      }
      b.recomputeNormals(vStart, dropStations.length * stride, triStart, dropStations.length, stride);
    }
  }

  // ---- 2) PROTEINS: Silky Faired Bouncy Coiled α-Helices, Inflated Cushion β-Strands & Supple Loops ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const faired = fairCurvePts(hx.spine.map((s) => s.pos), 1);
    const smoothPts = subdivideCatmullRom(faired, motifs.lod < 0.55 ? 2 : 3);
    const turns = Math.max(1, hx.turns.length);
    const baseR = (isGummy ? 1.54 : 1.42) * lodScale * artMul;
    addElasticCapsuleTube(b, smoothPts, tubeSegs, 1, b.nextPiece(), hx.entityIdx, {
      radiusFn: (f) => {
        const bounce = 1.0 + (isGummy ? 0.12 : 0.085) * Math.sin(f * turns * Math.PI * 2);
        const taper = 0.88 + 0.12 * Math.sin(f * Math.PI);
        return baseR * bounce * taper;
      },
      hetW: (f) => 0.78 + 0.16 * Math.sin(f * Math.PI),
      acrossFn: () => 0.84,
      aoFn: () => 0.10,
    });
  }

  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const faired = fairCurvePts(st.spine.map((s) => s.pos), 1);
    const smoothPts = subdivideCatmullRom(faired, 2);
    const hints = smoothPts.map((_, idx) => {
      const src = Math.min(st.spine.length - 1, Math.floor((idx / Math.max(1, smoothPts.length - 1)) * (st.spine.length - 1)));
      return st.spine[src].binormal;
    });
    const baseR = (isGummy ? 1.16 : 1.05) * lodScale * artMul;
    addElasticCapsuleTube(b, smoothPts, tubeSegs, 2, b.nextPiece(), st.entityIdx, {
      radiusFn: (f) => {
        const swell = 0.84 + 0.22 * Math.sin(f * Math.PI);
        return baseR * swell;
      },
      elliptical: [1.58, 0.74],
      hints,
      hetW: (f) => 0.52 + 0.16 * Math.sin(f * Math.PI),
      acrossFn: () => 0.64,
      aoFn: () => 0.11,
    });
  }

  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const faired = fairCurvePts(lp.spine.map((s) => s.pos), 1);
    const smoothPts = subdivideCatmullRom(faired, motifs.lod < 0.55 ? 1 : 2);
    const baseR = (isGummy ? 0.96 : 0.86) * lodScale * artMul;
    addElasticCapsuleTube(b, smoothPts, Math.max(10, tubeSegs - 4), 0, b.nextPiece(), lp.entityIdx, {
      radiusFn: (f) => baseR * (0.95 + 0.07 * Math.sin(f * Math.PI * 3)),
      hetW: () => 0.16,
      acrossFn: () => 0.20,
      aoFn: () => 0.12,
    });
  }

  return b.finish();
}
