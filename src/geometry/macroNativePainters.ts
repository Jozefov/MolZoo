/**
 * 3D Fine-Art Master Painters Macromolecular Engine (`macroNativePainters.ts`).
 *
 * Ports the full museum-grade sculptural craftsmanship of `painterArtMesh.ts` (Small Molecules)
 * directly to Proteins, Enzymes, DNA, RNA, and Multi-Chain Dimers in native 1:1 Angstrom space:
 *   - Spatially balanced farthest-point sampling across ALL chains, strands, helices, and loops
 *     (so multi-chain dimers like 1TIM and duplexes like 1BNA get 100% balanced artistry edge-to-edge)
 *   - High-resolution smooth geometry everywhere (zero 90s low-poly facets)
 *   - Exact visual weight parity with Small Molecules while preserving unmistakable DNA double-helix,
 *     tRNA fold, and protein secondary-structure silhouettes.
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import type { MeshData } from './moleculeMesh';
import { mergeMeshData } from './proteinRibbon';
import { meltMesh } from './dali';
import {
  MacroMotifs,
  V3,
  vAdd,
  vSub,
  vMul,
  vDot,
  vCross,
  vLen,
  vNorm,
  basisFromDir,
} from './macroMotifs';

function hash(n: number): number {
  let x = Math.imul((n | 0) ^ 0x2545f491, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca77);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

interface Anchor {
  pos: V3;
  dir: V3;
  normal: V3;
  ent: number;
  weight: number; // higher for hero hubs (helix mids, sheet centers, basepairs)
}

/** Collect evenly distributed structural anchors across ALL chains/strands/helices/loops. */
function collectAnchors(motifs: MacroMotifs): { all: Anchor[]; hubs: Anchor[]; edges: [V3, V3][] } {
  const all: Anchor[] = [];
  const hubs: Anchor[] = [];
  const edges: [V3, V3][] = [];

  for (const hx of motifs.helices) {
    for (let i = 0; i < hx.turns.length; i++) {
      const t = hx.turns[i];
      const a: Anchor = { pos: t.caPos, dir: hx.axisDir, normal: t.radial, ent: hx.entityIdx, weight: 1.4 };
      all.push(a);
      if (i === Math.floor(hx.turns.length * 0.5) || (hx.turns.length >= 6 && (i === 1 || i === hx.turns.length - 2))) {
        hubs.push(a);
      }
      if (i > 0) edges.push([hx.turns[i - 1].caPos, t.caPos]);
    }
  }
  for (const st of motifs.strands) {
    for (let i = 0; i < st.spine.length; i++) {
      const sp = st.spine[i];
      const a: Anchor = { pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: st.entityIdx, weight: 1.2 };
      all.push(a);
      if (i === Math.floor(st.spine.length * 0.5)) hubs.push(a);
      if (i > 0) edges.push([st.spine[i - 1].pos, sp.pos]);
    }
  }
  for (const sh of motifs.sheets) {
    const outN = vDot(vSub(sh.center, motifs.center), sh.normal) >= 0 ? sh.normal : vMul(sh.normal, -1);
    hubs.push({ pos: sh.center, dir: sh.uAxis, normal: outN, ent: sh.entityIdx, weight: 1.6 });
  }
  for (const lp of motifs.loops) {
    const step = Math.max(1, Math.floor(lp.spine.length / 6));
    for (let i = 0; i < lp.spine.length; i += step) {
      const sp = lp.spine[i];
      all.push({ pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: lp.entityIdx, weight: 0.9 });
      if (i > 0) edges.push([lp.spine[Math.max(0, i - step)].pos, sp.pos]);
    }
  }
  for (const rail of motifs.rails) {
    const step = Math.max(1, Math.floor(rail.spine.length / 26));
    for (let i = 0; i < rail.spine.length; i += step) {
      const sp = rail.spine[i];
      const a: Anchor = { pos: sp.pos, dir: sp.tan, normal: sp.normal, ent: rail.entityIdx, weight: 1.1 };
      all.push(a);
      if (i > 0) edges.push([rail.spine[Math.max(0, i - step)].pos, sp.pos]);
    }
  }
  for (const bp of motifs.basePairs) {
    const a: Anchor = { pos: bp.mid, dir: bp.dir, normal: bp.normal, ent: bp.entityIdx, weight: 1.5 };
    all.push(a);
    hubs.push(a);
    edges.push([bp.pA, bp.pB]);
  }
  if (hubs.length < 6) {
    const step = Math.max(1, Math.floor(all.length / 18));
    for (let i = 0; i < all.length; i += step) hubs.push(all[i]);
  }
  return { all, hubs, edges };
}

/**
 * Greedy farthest-point sampling: guarantees balanced spatial coverage across BOTH chains of a
 * dimer (e.g. 1TIM), BOTH strands of B-DNA (1BNA), and ALL 4 arms of tRNA (1EHZ)!
 */
function farthestPick(pool: Anchor[], count: number, seedAnchor?: Anchor): Anchor[] {
  if (pool.length <= count) return [...pool];
  const picked: Anchor[] = [seedAnchor ?? pool[0]];
  const minD = new Float32Array(pool.length);
  for (let i = 0; i < pool.length; i++) minD[i] = vLen(vSub(pool[i].pos, picked[0].pos));
  while (picked.length < count) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < pool.length; i++) {
      const sc = minD[i] * (0.85 + 0.15 * pool[i].weight);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    if (bestIdx < 0 || minD[bestIdx] < 1e-4) break;
    const chosen = pool[bestIdx];
    picked.push(chosen);
    for (let i = 0; i < pool.length; i++) {
      const d = vLen(vSub(pool[i].pos, chosen.pos));
      if (d < minD[i]) minD[i] = d;
    }
  }
  return picked;
}

/**
 * Condition the base macromolecular ribbon/ladder mesh so painter shaders produce the EXACT
 * authentic material contrast of Small Molecules (e.g. Hokusai Edo paper vs blue waves,
 * Warhol/Basquiat/Kandinsky vibrant multi-block color rhythms, Dalí gravity melt).
 */
function conditionPainterBase(
  baseRibbon: MeshData,
  kind: string,
  motifs: MacroMotifs,
  viewX: V3,
  viewY: V3,
  viewZ: V3,
  seed: number,
  artOn: boolean,
): MeshData {
  if (baseRibbon.vertexCount === 0) return baseRibbon;

  if (kind === 'dali') {
    const melted = meltMesh(baseRibbon, {
      amount: artOn ? 0.56 : 0.34,
      gravity: vMul(viewY, -1),
      seed,
      scale: motifs.radius,
    });
    return melted;
  }

  const SU = new Float32Array(baseRibbon.surf);
  const IN = new Float32Array(baseRibbon.info);
  const PH = new Float32Array(baseRibbon.phys);
  const P = baseRibbon.positions;
  const N = baseRibbon.normals;
  const R = Math.max(6, motifs.radius);
  const ctr = motifs.center;

  if (kind === 'hokusai') {
    // Match Taxol's crisp Edo woodblock aesthetic: warm creamy Japanese paper on front faces
    // (`ss = 1`, `faceY = 1`) with fine carved indigo shading, contrasting boldly against curling Prussian waves!
    for (let i = 0; i < baseRibbon.vertexCount; i++) {
      const nz = N[3 * i] * viewZ[0] + N[3 * i + 1] * viewZ[1] + N[3 * i + 2] * viewZ[2];
      const px = (P[3 * i] - ctr[0]) * viewX[0] + (P[3 * i + 1] - ctr[1]) * viewX[1] + (P[3 * i + 2] - ctr[2]) * viewX[2];
      const py = (P[3 * i] - ctr[0]) * viewY[0] + (P[3 * i + 1] - ctr[1]) * viewY[1] + (P[3 * i + 2] - ctr[2]) * viewY[2];
      const curSS = SU[4 * i + 3];
      // Preserve sheets/base-pairs (`ss = 2`) on undersides/accent rungs, warm Edo paper (`ss = 1`) on front!
      if (curSS > 1.5 && nz > 0.15) {
        SU[4 * i + 3] = 1;
        IN[4 * i + 2] = 1;
      } else {
        IN[4 * i + 2] = nz >= -0.1 ? 1 : -1;
      }
      PH[4 * i] = (px / R) * 18.0 + 22.0;
      PH[4 * i + 1] = (py / R) * 12.0;
    }
    return { ...baseRibbon, surf: SU, info: IN, phys: PH };
  }

  if (kind === 'warhol' || kind === 'basquiat' || kind === 'kandinsky' || kind === 'schiele' || kind === 'picasso' || kind === 'klimt') {
    // Give nucleic acids & proteins rich multi-block spatial progression in `phys.xy` so Warhol Pop blocks,
    // Basquiat cadmium/crimson/bone/cyan smears, and Kandinsky primary red/blue/yellow sections pop just like Taxol!
    for (let i = 0; i < baseRibbon.vertexCount; i++) {
      const rx = P[3 * i] - ctr[0];
      const ry = P[3 * i + 1] - ctr[1];
      const rz = P[3 * i + 2] - ctr[2];
      const cx = rx * viewX[0] + ry * viewX[1] + rz * viewX[2];
      const cy = rx * viewY[0] + ry * viewY[1] + rz * viewY[2];
      // Normalize spatial progression across ~60 units regardless of macromolecule size
      const spX = ((cx + cy * 0.45) / R + 1.4) * 28.0;
      const spY = (cy / R) * 14.0;
      PH[4 * i] = spX;
      PH[4 * i + 1] = spY;

      if (kind === 'kandinsky') {
        // Ensure nucleic acids break into vibrant multi-color Bauhaus primary sections
        const sec = Math.abs(Math.floor(spX / 10.5)) % 3;
        if (motifs.rails.length > 0 && motifs.helices.length === 0) {
          SU[4 * i + 3] = sec;
        }
      }
    }
    return { ...baseRibbon, surf: SU, info: IN, phys: PH };
  }

  return baseRibbon;
}

export function buildMacroPainterNative(
  baseRibbon: MeshData,
  motifs: MacroMotifs,
  kind: string,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData | null {
  const SUPPORTED = new Set([
    'dali', 'vangogh', 'hokusai', 'klimt', 'monet', 'picasso', 'sumie',
    'kandinsky', 'okeeffe', 'schiele', 'davinci', 'warhol', 'matisse', 'basquiat',
  ]);
  if (!SUPPORTED.has(kind)) return null;

  const [viewX, viewY, viewZ] = frameAxes;
  const artBoost = artOn ? 1.24 : 1.0;
  const R = Math.max(8, motifs.radius);
  // True proportional artist scale: matches Taxol (R~8.2) screen weight cleanly across 1BNA/1UBQ/1EHZ/1TIM!
  const S = Math.max(1.0, Math.min(3.35, (R / 8.2) * 0.78)) * artBoost;
  const ctr = motifs.center;
  const ent0 = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  const { all: anchors, hubs, edges } = collectAnchors(motifs);
  if (anchors.length === 0) return baseRibbon;

  // Projected bounding box in camera frame (for backdrops, seals, front-facing medallions)
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const a of anchors) {
    const rel = vSub(a.pos, ctr);
    const x = vDot(rel, viewX), y = vDot(rel, viewY), z = vDot(rel, viewZ);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const spanX = Math.max(R * 1.35, maxX - minX);
  const spanY = Math.max(R * 1.15, maxY - minY);
  const boxCtr = vAdd(ctr, vAdd(vMul(viewX, (minX + maxX) * 0.5), vMul(viewY, (minY + maxY) * 0.5)));

  // High-res mesh arrays matching painterArtMesh.ts vertex attributes exactly
  const P: number[] = [];
  const N: number[] = [];
  const SU: number[] = [];
  const IN: number[] = [];
  const TG: number[] = [];
  const PH: number[] = [];
  const EL: number[] = [];
  const RN: number[] = [];
  const CT: number[] = [];
  const IDX: number[] = [];
  let pieceCursor = 900;

  const pushV = (
    pos: V3, nrm: V3, tan: V3, ss: number, uVal: number, vVal: number,
    pieceId: number, px = 0, py = 0, faceY = 1, facetId = 0, entIdx = ent0,
  ) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(pieceId * 10, uVal, vVal, ss);
    IN.push(entIdx, pieceId, faceY, facetId);
    PH.push(px, py, uVal, vVal);
    EL.push(0.5, 0.5, 0.5, 0.06);
    RN.push(uVal, pieceId);
    CT.push(pos[0], pos[1], pos[2]);
    return id;
  };

  /** Smooth high-res curved 3D tube (with optional teardrop drip swell at tip). */
  const addTube = (
    pts: V3[], r0: number, r1: number, segs: number, ss: number, pieceId: number,
    capTips = true, swellEnd = false, entIdx = ent0,
  ) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    let [uAx, vAx] = basisFromDir(vSub(pts[1], pts[0]));
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const tan = vNorm(
        i === 0 ? vSub(pts[1], pts[0]) : i === M - 1 ? vSub(pts[M - 1], pts[M - 2]) : vSub(pts[i + 1], pts[i - 1]),
      );
      const proj = vSub(uAx, vMul(tan, vDot(uAx, tan)));
      if (vLen(proj) > 1e-4) {
        uAx = vNorm(proj);
        vAx = vNorm(vCross(tan, uAx));
      } else {
        [uAx, vAx] = basisFromDir(tan);
      }
      let r = r0 * (1 - f) + r1 * f;
      if (swellEnd && f > 0.76) {
        r *= 1 + 1.85 * Math.sin(((f - 0.76) / 0.24) * Math.PI);
      }
      if (capTips && i === M - 1) r = Math.max(0.015, r * 0.06);
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const rad = vAdd(vMul(uAx, Math.cos(ang)), vMul(vAx, Math.sin(ang)));
        const pos = vAdd(pts[i], vMul(rad, r));
        pushV(pos, i === M - 1 && capTips ? tan : rad, tan, ss, f, j / segs, pieceId, f * 6, (j / segs - 0.5) * 2, 1, 0, entIdx);
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < M - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a0 = base + i * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
    }
  };

  /** Silky 5-station lens-shaped 3D impasto brushstroke slab with raised central ridge! */
  const addPaintDab = (
    cP: V3, dir: V3, nrmHint: V3, length: number, width: number, thick: number,
    ss: number, tone: number, pieceId: number, arch = 0.14, entIdx = ent0,
  ) => {
    const fwd = vNorm(dir);
    let side = vCross(fwd, nrmHint);
    if (vLen(side) < 0.08) side = vCross(fwd, [0, 1, 0]);
    if (vLen(side) < 0.08) side = vCross(fwd, [1, 0, 0]);
    side = vNorm(side);
    const up = vNorm(vCross(side, fwd));

    const st: [number, number][] = [[-0.5, 0.08], [-0.26, 0.86], [0.0, 1.0], [0.26, 0.86], [0.5, 0.08]];
    for (const faceS of [1, -1]) {
      const base = P.length / 3;
      for (let i = 0; i < st.length; i++) {
        const [sf, wf] = st[i];
        const curve = (1 - 4 * sf * sf) * arch * length;
        const sp = vAdd(vAdd(cP, vMul(fwd, sf * length)), vMul(up, curve));
        const hw = wf * width * 0.5;
        const pL = vAdd(sp, vMul(side, -hw));
        const pM = vAdd(sp, vMul(up, faceS * thick * wf));
        const pR = vAdd(sp, vMul(side, hw));
        const nL = vMul(vNorm(vAdd(up, vMul(side, -0.45))), faceS);
        const nM = vMul(up, faceS);
        const nR = vMul(vNorm(vAdd(up, vMul(side, 0.45))), faceS);
        const u = sf + 0.5;
        pushV(pL, nL, fwd, ss, u, tone, pieceId, u * 4, -1, faceS, 0, entIdx);
        pushV(pM, nM, fwd, ss, u, tone, pieceId, u * 4, 0, faceS, 0, entIdx);
        pushV(pR, nR, fwd, ss, u, tone, pieceId, u * 4, 1, faceS, 0, entIdx);
      }
      for (let i = 0; i < st.length - 1; i++) {
        const r0 = base + i * 3, r1 = base + (i + 1) * 3;
        if (faceS > 0) {
          IDX.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1, r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
        } else {
          IDX.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1, r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
        }
      }
    }
  };

  /** Crisp beveled 3D rectangular tile / cubist collage card / silkscreen panel / folio with 0..1 UVs! */
  const addPlate = (
    cP: V3, uDir: V3, vDir: V3, w: number, h: number, thick: number,
    ss: number, tone: number, pieceId: number, entIdx = ent0,
  ) => {
    const u = vNorm(uDir);
    const n = vNorm(vCross(u, vDir));
    const v = vNorm(vCross(n, u));
    const hw = w * 0.5, hh = h * 0.5, ht = thick * 0.5;
    const c = (sx: number, sy: number, sz: number): V3 =>
      vAdd(vAdd(vAdd(cP, vMul(u, sx * hw)), vMul(v, sy * hh)), vMul(n, sz * ht));
    const quad = (p0: V3, p1: V3, p2: V3, p3: V3, fn: V3, fY: number) => {
      const i0 = pushV(p0, fn, u, ss, 0, tone, pieceId, 0, 0, fY, pieceId, entIdx);
      const i1 = pushV(p1, fn, u, ss, 1, tone, pieceId, 1, 0, fY, pieceId, entIdx);
      const i2 = pushV(p2, fn, u, ss, 1, tone, pieceId, 1, 1, fY, pieceId, entIdx);
      const i3 = pushV(p3, fn, u, ss, 0, tone, pieceId, 0, 1, fY, pieceId, entIdx);
      IDX.push(i0, i1, i2, i0, i2, i3);
    };
    const f0 = c(-1, -1, 1), f1 = c(1, -1, 1), f2 = c(1, 1, 1), f3 = c(-1, 1, 1);
    const b0 = c(-1, -1, -1), b1 = c(1, -1, -1), b2 = c(1, 1, -1), b3 = c(-1, 1, -1);
    quad(f0, f1, f2, f3, n, 1);
    quad(b1, b0, b3, b2, vMul(n, -1), -1);
    quad(b0, b1, f1, f0, vMul(v, -1), 0);
    quad(f3, f2, b2, b3, v, 0);
    quad(b0, f0, f3, b3, vMul(u, -1), 0);
    quad(f1, b1, b2, f2, u, 0);
  };

  /** High-resolution 3D sphere (12x18 default, zero 90s low-poly facets!). */
  const addSphere = (cP: V3, r: number, ss: number, tone: number, pieceId: number, LA = 10, LO = 16, entIdx = ent0) => {
    const base = P.length / 3;
    for (let i = 0; i <= LA; i++) {
      const v = i / LA, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const u = j / LO, th = u * Math.PI * 2;
        const nrm: V3 = [sp * Math.cos(th), cp, sp * Math.sin(th)];
        pushV(vAdd(cP, vMul(nrm, r)), nrm, [-Math.sin(th), 0, Math.cos(th)], ss, u, tone, pieceId, u * 4, v * 4, 1, 0, entIdx);
      }
    }
    const stride = LO + 1;
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  // =========================================================================
  // 1. SALVADOR DALÍ — PERSISTENCE OF MEMORY & THE ELEPHANTS!
  //    Dramatically saddle-folded melting pocket watches, weathered Catalan
  //    olive branch, iconic burnished copper pocket watch swarming with 3D
  //    black Dalí ants, iridescent turquoise-gold butterfly, tall articulated
  //    stilt-crutches with insectoid knee joints & molten liquid-gold drips!
  // =========================================================================
  if (kind === 'dali') {
    const down = vMul(viewY, -1);
    const highestHub = [...hubs].sort((a, b) => vDot(b.pos, viewY) - vDot(a.pos, viewY))[0];
    const watchAnchors = farthestPick(hubs, 3, highestHub);

    const addDaliAnt = (pos: V3, fwdDir: V3, surfN: V3, antS: number, pid: number, entIdx: number) => {
      const f = vNorm(fwdDir), n = vNorm(surfN), s = vNorm(vCross(n, f));
      const p = vAdd(pos, vMul(n, antS * 0.35));
      addSphere(vAdd(p, vMul(f, -antS * 0.95)), antS * 0.44, 6, 0.2, pid, 6, 8, entIdx);
      addSphere(p, antS * 0.30, 6, 0.2, pid, 6, 8, entIdx);
      addSphere(vAdd(p, vMul(f, antS * 0.72)), antS * 0.28, 6, 0.2, pid, 6, 8, entIdx);
      for (const sgn of [-1, 1]) {
        const legEnd = vAdd(vAdd(p, vMul(s, sgn * antS * 0.85)), vMul(n, -antS * 0.22));
        addTube([p, legEnd], antS * 0.09, antS * 0.05, 5, 6, pid, true, false, entIdx);
      }
    };

    // 1a) Weathered Catalan gnarled olive-tree dead branch curving gracefully from upper fold (`ss = 7`)!
    const topAnchor = watchAnchors[0]?.pos ?? ctr;
    const bPts: V3[] = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      bPts.push(vAdd(topAnchor, vAdd(vAdd(vMul(viewX, (-1.8 + f * 4.5) * S), vMul(viewY, (0.5 + Math.sin(f * Math.PI * 0.85) * 0.90 - f * 0.22) * S)), vMul(viewZ, (0.40 + f * 0.25) * S))));
    }
    addTube(bPts, 0.26 * S, 0.09 * S, 10, 7, pieceCursor++, true, false);
    const twigMid = bPts[6];
    addTube([twigMid, vAdd(twigMid, vAdd(vMul(viewX, 0.95 * S), vMul(viewY, 1.05 * S)))], 0.12 * S, 0.04 * S, 7, 7, pieceCursor++, true, false);

    // 1b) 2 Dramatically saddle-folded liquid pocket watches (`ss = 4` bezel, `ss = 5` dial, `ss = 6` hands)!
    watchAnchors.slice(0, 2).forEach((wa, wi) => {
      const pid = pieceCursor++;
      const wR = (1.68 + 0.28 * hash(wi * 19 + seed)) * S;
      const tilt = (wi % 2 === 0 ? 1 : -1) * 0.26;
      const wX = vNorm(vAdd(viewX, vMul(viewZ, tilt)));
      const wZ = vNorm(vSub(viewZ, vMul(wX, vDot(viewZ, wX))));
      const wY = vNorm(vCross(wZ, wX));
      const origin = wi === 0 ? vAdd(bPts[7], vMul(viewZ, 0.35 * wR)) : vAdd(wa.pos, vMul(viewZ, 0.55 * wR));

      const drapePt = (lx: number, ly: number, lz: number): V3 => {
        const below = Math.max(0, -ly);
        const droop = -Math.pow(below, 1.48) * 0.96 * wR;
        const meltSag = -0.44 * wR * Math.exp(-lx * lx * 1.35) * below;
        const foldZ = ly < 0 ? 0.56 * wR * Math.pow(below, 1.18) : -0.26 * wR * ly * ly;
        const px = lx * wR * (1 + 0.22 * below * Math.sin(lx * 3.0 + wi * 1.4));
        const py = ly * wR + droop * 0.55 + meltSag;
        const pz = foldZ + lz + 0.42 * wR;
        return vAdd(origin, vAdd(vAdd(vMul(wX, px), vMul(wY, py)), vMul(wZ, pz)));
      };

      const NR = 10, NA = 40;
      for (const sideS of [1, -1]) {
        const base = P.length / 3;
        for (let ir = 0; ir <= NR; ir++) {
          const rf = ir / NR;
          for (let ia = 0; ia <= NA; ia++) {
            const ang = (ia / NA) * Math.PI * 2;
            const lx = Math.cos(ang) * rf, ly = Math.sin(ang) * rf;
            const p = drapePt(lx, ly, sideS * 0.08 * S);
            const px = drapePt(lx + 0.02, ly, sideS * 0.08 * S);
            const py = drapePt(lx, ly + 0.02, sideS * 0.08 * S);
            const nrm = vMul(vNorm(vCross(vSub(px, p), vSub(py, p))), sideS);
            const ssCode = sideS < 0 || rf > 0.84 ? 4 : 5;
            pushV(p, nrm, wX, ssCode, rf, ang / (Math.PI * 2), pid, lx, ly, sideS, 0, wa.ent);
          }
        }
        const stride = NA + 1;
        for (let ir = 0; ir < NR; ir++) {
          for (let ia = 0; ia < NA; ia++) {
            const a0 = base + ir * stride + ia;
            if (sideS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
            else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
      }
      const rimPts: V3[] = [];
      for (let ia = 0; ia <= NA; ia++) {
        const ang = (ia / NA) * Math.PI * 2;
        rimPts.push(drapePt(Math.cos(ang) * 0.98, Math.sin(ang) * 0.98, 0));
      }
      addTube(rimPts, 0.14 * S, 0.14 * S, 10, 4, pid, false, false, wa.ent);
      const crownBase = drapePt(0, 1.0, 0);
      const crownTop = vAdd(crownBase, vMul(wY, 0.36 * wR));
      addTube([crownBase, crownTop], 0.11 * S, 0.14 * S, 10, 4, pid, false, false, wa.ent);
      const bailPts: V3[] = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        bailPts.push(vAdd(vAdd(crownTop, vMul(wY, 0.16 * wR)), vAdd(vMul(wX, Math.cos(a) * 0.24 * wR), vMul(wY, Math.sin(a) * 0.24 * wR))));
      }
      addTube(bailPts, 0.058 * S, 0.058 * S, 8, 4, pid, false, false, wa.ent);
      const buildHand = (angleRad: number, lengthF: number, thick: number) => {
        const pts: V3[] = [];
        for (let k = 0; k <= 8; k++) {
          const f = (k / 8) * lengthF;
          pts.push(drapePt(Math.cos(angleRad) * f, Math.sin(angleRad) * f, 0.22 * S));
        }
        addTube(pts, thick * S, thick * 0.40 * S, 8, 6, pid, true, false, wa.ent);
      };
      buildHand(-Math.PI * 0.34 + wi * 0.65, 0.74, 0.098);
      buildHand(Math.PI * 0.22 - wi * 0.55, 0.52, 0.118);
      addSphere(drapePt(0, 0, 0.24 * S), 0.14 * S, 4, 0.5, pid, 8, 12, wa.ent);
    });

    // 1c) ICONIC BURNISHED ORANGE-COPPER CLOSED POCKET WATCH SWARMING WITH 12 GLOSSY BLACK DALÍ ANTS (`ss = 8` + `ss = 6`)!
    const antHub = watchAnchors[2] ?? hubs[0];
    const antCtr = vAdd(antHub.pos, vMul(viewZ, 0.75 * S));
    const antR = 1.38 * S;
    const antPid = pieceCursor++;
    const baseAnt = P.length / 3;
    const LA = 12, LO = 24;
    for (let i = 0; i <= LA; i++) {
      const f = i / LA, phi = f * Math.PI;
      for (let j = 0; j <= LO; j++) {
        const u = j / LO, th = u * Math.PI * 2;
        const nrm: V3 = [Math.sin(phi) * Math.cos(th), Math.sin(phi) * Math.sin(th), Math.cos(phi)];
        const pos = vAdd(antCtr, vAdd(vAdd(vMul(viewX, nrm[0] * antR), vMul(viewY, nrm[1] * antR)), vMul(viewZ, nrm[2] * antR * 0.38)));
        const wn = vNorm(vAdd(vAdd(vMul(viewX, nrm[0]), vMul(viewY, nrm[1])), vMul(viewZ, nrm[2] * 2.1)));
        pushV(pos, wn, viewX, 8, u, f, antPid, u, f, 1, 0, antHub.ent);
      }
    }
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = baseAnt + i * (LO + 1) + j;
      IDX.push(a0, a0 + 1, a0 + LO + 1, a0 + 1, a0 + LO + 2, a0 + LO + 1);
    }
    for (let k = 0; k < 12; k++) {
      const a = hash(k * 37 + seed) * Math.PI * 2;
      const rr = (0.14 + 0.66 * Math.sqrt(hash(k * 53 + seed))) * antR;
      const zH = Math.sqrt(Math.max(0.05, 1 - (rr / antR) * (rr / antR))) * antR * 0.38;
      const aPos = vAdd(antCtr, vAdd(vAdd(vMul(viewX, Math.cos(a) * rr), vMul(viewY, Math.sin(a) * rr)), vMul(viewZ, zH)));
      const aDir = vAdd(vMul(viewX, Math.cos(a + 1.1)), vMul(viewY, Math.sin(a + 1.1)));
      addDaliAnt(aPos, aDir, viewZ, 0.145 * S, antPid, antHub.ent);
    }

    // 1d) Iridescent Turquoise-and-Gold Dalí Surrealist Butterfly perched near the olive branch (`ss = 9`)!
    const bfyCtr = vAdd(bPts[9], vAdd(vMul(viewY, 0.55 * S), vMul(viewZ, 0.45 * S)));
    const bfyPid = pieceCursor++;
    for (const sgn of [-1, 1]) {
      for (const upper of [true, false]) {
        const wLen = (upper ? 1.24 : 0.88) * S;
        const wWid = (upper ? 0.76 : 0.58) * S;
        const dir = vNorm(vAdd(vAdd(vMul(viewX, sgn * 0.76), vMul(viewY, upper ? 0.54 : -0.46)), vMul(viewZ, 0.36)));
        addPaintDab(vAdd(bfyCtr, vMul(dir, wLen * 0.48)), dir, viewZ, wLen, wWid, 0.03 * S, 9, upper ? 0.55 : 0.42, bfyPid, 0.12);
      }
    }
    addTube([vAdd(bfyCtr, vMul(viewY, -0.44 * S)), vAdd(bfyCtr, vMul(viewY, 0.44 * S))], 0.075 * S, 0.055 * S, 7, 6, bfyPid, true, false);

    // 1e) Long gravity-dripping molten gold stalactites + detached floating liquid-gold pearls (`ss = 3` & `4`)!
    const lowAnchors = [...anchors].sort((a, b) => vDot(a.pos, viewY) - vDot(b.pos, viewY)).slice(0, Math.min(anchors.length, 48));
    const dripList = farthestPick(lowAnchors, 18);
    dripList.forEach((da, di) => {
      const dLen = (1.8 + 2.8 * hash(di * 31 + seed)) * S;
      const pts: V3[] = [];
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const sway = Math.sin(f * Math.PI * 1.5 + di) * 0.12 * S;
        pts.push(vAdd(vAdd(da.pos, vMul(down, f * dLen)), vMul(viewX, sway)));
      }
      addTube(pts, 0.24 * S, 0.052 * S, 10, 3, pieceCursor++, true, true, da.ent);
      if (di % 3 === 0) {
        addSphere(vAdd(pts[8], vMul(down, 0.55 * S)), 0.17 * S, 4, 0.5, pieceCursor++, 8, 12, da.ent);
      }
    });

    // 1f) Tall articulated surrealist Dalí stilt-crutches with insectoid knee joints ("The Elephants", `ss = 7`)!
    const outerSide = [...anchors].sort((a, b) => Math.abs(vDot(vSub(b.pos, ctr), viewX)) - Math.abs(vDot(vSub(a.pos, ctr), viewX)));
    const crutches = farthestPick(outerSide.slice(0, Math.min(outerSide.length, 36)), 4);
    crutches.forEach((ca, ci) => {
      const pid = pieceCursor++;
      const top = vSub(ca.pos, vMul(viewY, 0.34 * S));
      const cLen = (4.2 + 1.5 * hash(ci * 41 + seed)) * S;
      const lean = vNorm(vAdd(down, vMul(viewX, (ci % 2 === 0 ? 1 : -1) * 0.15)));
      const knee = vAdd(top, vAdd(vMul(lean, cLen * 0.46), vMul(viewX, (ci % 2 === 0 ? -0.18 : 0.18) * S)));
      const foot = vAdd(top, vMul(lean, cLen));
      const forkBase = vAdd(top, vMul(lean, 0.58 * S));
      addTube([forkBase, knee, foot], 0.095 * S, 0.052 * S, 10, 7, pid, true, false, ca.ent);
      addSphere(knee, 0.14 * S, 7, 0.5, pid, 8, 12, ca.ent);
      const prongL = vAdd(vAdd(top, vMul(viewX, -0.48 * S)), vMul(viewY, 0.24 * S));
      const prongR = vAdd(vAdd(top, vMul(viewX, 0.48 * S)), vMul(viewY, 0.24 * S));
      addTube([prongL, forkBase, prongR], 0.088 * S, 0.088 * S, 9, 7, pid, false, false, ca.ent);
    });
  }

  // =========================================================================
  // 2. VINCENT VAN GOGH — 3D SCULPTED IMPASTO SWIRLS & STARRY NIGHT HALOS!
  // =========================================================================
  else if (kind === 'vangogh') {
    // 2a) 4-5 bold glowing 3D concentric swirling Starry Night stars & golden halos orbiting evenly!
    const starSeeds = farthestPick(hubs, 5);
    const starCtrs: V3[] = [];
    starSeeds.forEach((sa, k) => {
      const outDir = vNorm(vAdd(vSub(sa.pos, ctr), vMul(viewY, 0.65 + 0.55 * hash(k * 23 + seed))));
      const sc = vAdd(sa.pos, vMul(outDir, (1.55 + 1.15 * hash(k * 43 + seed)) * S));
      starCtrs.push(sc);
      const pid = pieceCursor++;
      const sRad = (1.15 + 0.45 * hash(k * 53 + seed)) * S;
      addSphere(sc, sRad * 0.28, 5, 0.05, pid, 10, 16, sa.ent);
      for (let ring = 1; ring <= 3; ring++) {
        const nDabs = 9 + ring * 5;
        for (let d = 0; d < nDabs; d++) {
          const ang = (d / nDabs) * Math.PI * 2 + ring * 0.7 + k + (hash(k * 31 + d * 7 + ring) - 0.5) * 0.30;
          const rr = sRad * (0.38 + ring * 0.35 + (hash(k * 19 + d * 11 + ring) - 0.5) * 0.22);
          const pos = vAdd(
            vAdd(sc, vMul(viewX, Math.cos(ang) * rr)),
            vAdd(vMul(viewY, Math.sin(ang) * rr), vMul(viewZ, (hash(k * 13 + d + ring) - 0.5) * 0.40 * S)),
          );
          const spiralTilt = ang + Math.PI * 0.5 + (hash(d * 17 + ring) - 0.5) * 0.26;
          const tang = vNorm(vAdd(vMul(viewX, Math.cos(spiralTilt)), vMul(viewY, Math.sin(spiralTilt))));
          const ssCode = ring === 3 && hash(k * 23 + d) > 0.45 ? 4 : 5;
          const dLen = (0.48 + 0.34 * hash(k * 41 + d * 3 + ring)) * S;
          const dWid = (0.18 + 0.10 * hash(k * 53 + d + ring)) * S;
          addPaintDab(pos, tang, viewZ, dLen, dWid, 0.095 * S, ssCode, ring / 3.2 + hash(d * 7) * 0.25, pid, 0.16, sa.ent);
        }
      }
    });

    // 2b) 480 thick curved oil-paint impasto brushstroke slabs swirling across EVERY chain/strand!
    const nDabs = Math.round(480 * artBoost);
    for (let i = 0; i < nDabs; i++) {
      const a = anchors[Math.floor(hash(i * 37 + seed * 97) * anchors.length)];
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.35 + Math.pow(hash(i * 67 + seed), 0.72) * 2.15) * S;
      const p = vAdd(
        vAdd(a.pos, vMul(viewX, Math.cos(ang) * dist)),
        vAdd(vMul(viewY, Math.sin(ang) * dist), vMul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.2 * S)),
      );
      const rel = vSub(p, ctr);
      const rx = vDot(rel, viewX) / S, ry = vDot(rel, viewY) / S;
      let flowAng = Math.sin(rx * 0.38 + seed) * 0.85 + Math.cos(ry * 0.38) * 0.65;
      for (const sc of starCtrs) {
        const dS = vSub(p, sc);
        const distS = vLen(dS);
        if (distS < 3.4 * S && distS > 0.2 * S) {
          const tangAng = Math.atan2(vDot(dS, viewY), vDot(dS, viewX)) + Math.PI * 0.5;
          const w = 1 - distS / (3.4 * S);
          flowAng = flowAng * (1 - w) + tangAng * w;
        }
      }
      const dir = vNorm(vAdd(vMul(viewX, Math.cos(flowAng)), vMul(viewY, Math.sin(flowAng))));
      const roll = hash(i * 89 + seed);
      const ssCode = roll < 0.52 ? 3 : roll < 0.82 ? 4 : 5;
      const dLen = (0.64 + 0.68 * hash(i * 101 + seed)) * S;
      const dWid = (0.16 + 0.12 * hash(i * 109 + seed)) * S;
      addPaintDab(p, dir, viewZ, dLen, dWid, 0.095 * S, ssCode, hash(i * 113 + seed), pieceCursor++, 0.18, a.ent);
    }
  }

  // =========================================================================
  // 3. KATSUSHIKA HOKUSAI — 3D GREAT WAVE CRESTS, FOAM CLAWS & EDO SEAL!
  // =========================================================================
  else if (kind === 'hokusai') {
    // Pick 6 bold well-spaced crest anchors along upper & outer sweeping edges across ALL chains!
    const upperPool = [...anchors]
      .sort((a, b) => (vDot(vSub(b.pos, ctr), viewY) + vLen(vSub(b.pos, ctr)) * 0.38) - (vDot(vSub(a.pos, ctr), viewY) + vLen(vSub(a.pos, ctr)) * 0.38))
      .slice(0, Math.min(anchors.length, 48));
    const waveAnchors = farthestPick(upperPool, 6);

    waveAnchors.forEach((wa, wi) => {
      const pid = pieceCursor++;
      const curlSign = wi % 2 === 0 ? 1 : -1;
      const scale = (1.65 + 0.72 * hash(wi * 29 + seed)) * S;
      const wX = vMul(viewX, curlSign);
      const wY = viewY;

      // 3a) Broad swooping high-res 3D Hokusai Great Wave body (`NU=18, NV=8`, `ss = 3` Prussian bokashi)!
      const NU = 18, NV = 8;
      for (const faceS of [1, -1]) {
        const base = P.length / 3;
        for (let iu = 0; iu <= NU; iu++) {
          const fu = iu / NU;
          const hookAng = fu * Math.PI * 1.16;
          const outerR = scale * (1.28 - 0.34 * fu);
          const innerR = scale * (0.58 + 0.22 * fu);
          for (let iv = 0; iv <= NV; iv++) {
            const fv = iv / NV;
            const rCur = innerR * (1 - fv) + outerR * fv;
            const px = Math.sin(hookAng) * rCur * 1.05;
            const py = (1 - Math.cos(hookAng)) * rCur * 0.78 - 0.14 * scale;
            const pz = Math.sin(fv * Math.PI) * 0.36 * scale * (0.4 + 0.6 * fu) + faceS * 0.06 * S;
            const pos = vAdd(wa.pos, vAdd(vAdd(vMul(wX, px), vMul(wY, py)), vMul(viewZ, pz)));
            const nrm = vMul(vNorm(vAdd(vMul(viewZ, 0.85), vMul(wY, 0.25 * (fv - 0.5)))), faceS);
            pushV(pos, nrm, wX, 3, fu, fv, pid, fu * 8, fv * 4, faceS, 0, wa.ent);
          }
        }
        const stride = NV + 1;
        for (let iu = 0; iu < NU; iu++) {
          for (let iv = 0; iv < NV; iv++) {
            const a0 = base + iu * stride + iv;
            if (faceS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
            else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
          }
        }
      }

      // 3b) Iconic Hokusai jagged white sea-foam CLAW FINGERS bursting off the breaking wave lip (`ss = 4`)!
      const nClaws = 7 + Math.floor(hash(wi * 41 + seed) * 3);
      for (let cl = 0; cl < nClaws; cl++) {
        const fu = 0.72 + (cl / Math.max(1, nClaws - 1)) * 0.28;
        const hookAng = fu * Math.PI * 1.16;
        const rLip = scale * (0.95 - 0.12 * fu);
        const crestOrigin = vAdd(
          wa.pos,
          vAdd(vAdd(vMul(wX, Math.sin(hookAng) * rLip * 1.05), vMul(wY, (1 - Math.cos(hookAng)) * rLip * 0.78 - 0.14 * scale)), vMul(viewZ, 0.22 * scale)),
        );
        const clawDir = vNorm(vAdd(vAdd(vMul(wX, -0.75 + 0.35 * (cl / nClaws)), vMul(wY, 0.35 + 0.45 * hash(cl * 13 + wi))), vMul(viewZ, (hash(cl * 19 + wi) - 0.5) * 0.3)));
        const clawLen = (0.72 + 0.65 * hash(wi * 59 + cl * 7 + seed)) * S;
        const clawPts: V3[] = [];
        for (let k = 0; k <= 6; k++) {
          const f = k / 6;
          clawPts.push(vAdd(vAdd(crestOrigin, vMul(clawDir, f * clawLen)), vMul(wY, -0.48 * f * f * clawLen)));
        }
        addTube(clawPts, 0.15 * S, 0.018 * S, 8, 4, pid, true, false, wa.ent);
        for (let dr = 0; dr < 3; dr++) {
          const dPos = vAdd(
            clawPts[6],
            vAdd(vMul(clawDir, (0.30 + dr * 0.35) * S), vMul(wY, (hash(wi * 71 + cl * 11 + dr) - 0.3) * 0.80 * S)),
          );
          addSphere(dPos, (0.065 + 0.07 * hash(wi * 83 + cl + dr)) * S, 4, 0.5, pid, 8, 12, wa.ent);
        }
      }
    });

    // 3c) Crisp Vermilion Edo Woodblock Cartouche Seal floating cleanly in upper-left corner (`ss = 5`)!
    const sealPos = vAdd(boxCtr, vAdd(vMul(viewX, -spanX * 0.56), vMul(viewY, spanY * 0.48)));
    addPlate(sealPos, viewX, viewY, 0.66 * S, 1.44 * S, 0.10 * S, 5, 0.5, pieceCursor++);
  }

  // =========================================================================
  // 4. GUSTAV KLIMT — 3D FLOATING GOLD-LEAF MOSAIC TILES & SPIRAL FILIGREE!
  // =========================================================================
  else if (kind === 'klimt') {
    // 4a) 180 Floating 3D beveled hammered gold-leaf & Byzantine jewel mosaic tiles evenly spanning ALL chains!
    const nTiles = Math.round(180 * artBoost);
    for (let i = 0; i < nTiles; i++) {
      const a = anchors[Math.floor(hash(i * 31 + seed * 71) * anchors.length)];
      const ang = hash(i * 47 + seed) * Math.PI * 2;
      const dist = (0.65 + Math.pow(hash(i * 61 + seed), 0.75) * 2.45) * S;
      const cP = vAdd(
        vAdd(a.pos, vMul(viewX, Math.cos(ang) * dist)),
        vAdd(vMul(viewY, Math.sin(ang) * dist), vMul(viewZ, (hash(i * 73 + seed) - 0.5) * 1.0 * S)),
      );
      const isTall = hash(i * 83 + seed) > 0.45;
      const w = (isTall ? 0.25 : 0.48) * (0.7 + 0.68 * hash(i * 97 + seed)) * S;
      const h = (isTall ? 0.58 : 0.29) * (0.7 + 0.68 * hash(i * 103 + seed)) * S;
      const ssCode = hash(i * 113 + seed) < 0.62 ? 3 : 4;
      addPlate(cP, viewX, viewY, w, h, 0.08 * S, ssCode, hash(i * 127 + seed), pieceCursor++, a.ent);
    }

    // 4b) 16 Extruded 3D Golden Art Nouveau Spiral Filigree Scrolls evenly distributed across ALL chains (`ss = 5`)!
    const spiralAnchors = farthestPick(anchors, 16);
    spiralAnchors.forEach((sa, s) => {
      const ang0 = hash(s * 71 + seed) * Math.PI * 2;
      const spPts: V3[] = [];
      const maxR = (0.78 + 0.44 * hash(s * 89 + seed)) * S;
      for (let k = 0; k <= 40; k++) {
        const f = k / 40;
        const th = ang0 + f * Math.PI * 4.2;
        const rr = maxR * (0.12 + 0.88 * (1 - f));
        spPts.push(
          vAdd(
            vAdd(sa.pos, vMul(viewX, Math.cos(ang0) * maxR * 0.85 + Math.cos(th) * rr)),
            vAdd(vMul(viewY, Math.sin(ang0) * maxR * 0.85 + Math.sin(th) * rr), vMul(viewZ, 0.35 * S * (s % 2 === 0 ? 1 : -1))),
          ),
        );
      }
      addTube(spPts, 0.095 * S, 0.032 * S, 8, 5, pieceCursor++, true, false, sa.ent);
    });

    // 4c) 7 Byzantine Peacock-Eye Medallions distributed across BOTH chains/strands (`ss = 6`, crisp 0..1 UVs)!
    const eyeHubs = farthestPick(hubs, 7);
    eyeHubs.forEach((eh) => {
      addPlate(vAdd(eh.pos, vMul(viewZ, 0.55 * S)), viewX, viewY, 1.15 * S, 0.68 * S, 0.12 * S, 6, 0.5, pieceCursor++, eh.ent);
    });
  }

  // =========================================================================
  // 5. CLAUDE MONET — FLOATING IMPRESSIONIST DAB CLOUD & GIVERNY WATER-LILIES!
  // =========================================================================
  else if (kind === 'monet') {
    // 5a) 520 floating horizontal tilted 3D Impressionist water-light paint flecks bathing the fold!
    const nFlecks = Math.round(520 * artBoost);
    for (let i = 0; i < nFlecks; i++) {
      const a = anchors[Math.floor(hash(i * 41 + seed * 83) * anchors.length)];
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.45 + Math.pow(hash(i * 67 + seed), 0.70) * 2.55) * S;
      const p = vAdd(
        vAdd(a.pos, vMul(viewX, Math.cos(ang) * dist)),
        vAdd(vMul(viewY, Math.sin(ang) * dist), vMul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.4 * S)),
      );
      const tilt = (hash(i * 97 + seed) - 0.5) * 0.45;
      const dir = vNorm(vAdd(vMul(viewX, Math.cos(tilt)), vMul(viewY, Math.sin(tilt))));
      const ssCode = 3 + (i % 3);
      addPaintDab(p, dir, viewZ, (0.68 + 0.54 * hash(i * 103)) * S, (0.22 + 0.15 * hash(i * 109)) * S, 0.035 * S, ssCode, hash(i * 113 + seed), pieceCursor++, 0.06, a.ent);
    }

    // 5b) 6 Lush Blooming 2-Tier 16-Petal 3D Giverny Water-Lilies (`ss = 7`) on 24-seg Notched Lily Pads (`ss = 6`)!
    const lilyHubs = farthestPick(hubs, 6);
    lilyHubs.forEach((lh) => {
      const pid = pieceCursor++;
      const padCtr = vAdd(lh.pos, vMul(viewZ, 0.52 * S));
      const nSeg = 24;
      const padR = 1.05 * S;
      const notchA = hash(pid * 13 + seed) * Math.PI * 2;
      const cIdx = pushV(padCtr, viewZ, viewX, 6, 0, 0.5, pid, 0, 0, 1, 0, lh.ent);
      const rimStart = P.length / 3;
      for (let k = 0; k <= nSeg; k++) {
        const ang = notchA + 0.22 + (k / nSeg) * (Math.PI * 2 - 0.44);
        const rp = vAdd(padCtr, vAdd(vMul(viewX, Math.cos(ang) * padR), vMul(viewY, Math.sin(ang) * padR)));
        pushV(rp, viewZ, viewX, 6, 1, k / nSeg, pid, Math.cos(ang), Math.sin(ang), 1, 0, lh.ent);
      }
      for (let k = 0; k < nSeg; k++) IDX.push(cIdx, rimStart + k, rimStart + k + 1);

      for (let tier = 0; tier < 2; tier++) {
        const nPet = tier === 0 ? 7 : 9;
        for (let k = 0; k < nPet; k++) {
          const ang = (k / nPet) * Math.PI * 2 + tier * 0.35;
          const rad = vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang)));
          const pDir = vNorm(vAdd(vMul(rad, tier === 0 ? 0.55 : 0.88), vMul(viewZ, tier === 0 ? 0.82 : 0.42)));
          const pCtr = vAdd(vAdd(padCtr, vMul(viewZ, 0.18 * S)), vMul(pDir, (tier === 0 ? 0.28 : 0.44) * S));
          addPaintDab(pCtr, pDir, viewZ, (tier === 0 ? 0.54 : 0.70) * S, 0.25 * S, 0.04 * S, 7, tier === 0 ? 0.2 : 0.85, pid, 0.14, lh.ent);
        }
      }
      addSphere(vAdd(padCtr, vMul(viewZ, 0.24 * S)), 0.17 * S, 4, 0.9, pid, 8, 12, lh.ent);
    });
  }

  // =========================================================================
  // 6. PABLO PICASSO — EXPLODED 3D CUBIST COLLAGE PLANES & GUITAR STRINGS!
  // =========================================================================
  else if (kind === 'picasso') {
    const nPlanes = Math.round(34 * artBoost);
    const planeAnchors = farthestPick(anchors, Math.min(nPlanes, anchors.length));
    for (let i = 0; i < nPlanes; i++) {
      const a = planeAnchors[i % planeAnchors.length];
      const ang = hash(i * 53 + seed) * Math.PI * 2;
      const dist = (0.45 + hash(i * 67 + seed) * 1.95) * S;
      const cP = vAdd(
        vAdd(a.pos, vMul(viewX, Math.cos(ang) * dist)),
        vAdd(vMul(viewY, Math.sin(ang) * dist), vMul(viewZ, (hash(i * 79 + seed) - 0.5) * 1.3 * S)),
      );
      const rot = (hash(i * 97 + seed) - 0.5) * Math.PI;
      const uD = vNorm(vAdd(vMul(viewX, Math.cos(rot)), vMul(viewY, Math.sin(rot))));
      const vD = vNorm(vAdd(vAdd(vMul(viewX, -Math.sin(rot)), vMul(viewY, Math.cos(rot))), vMul(viewZ, (hash(i * 101) - 0.5) * 0.45)));
      const w = (0.85 + 1.10 * hash(i * 107 + seed)) * S;
      const h = (0.65 + 1.18 * hash(i * 113 + seed)) * S;
      const ssCode = 3 + (i % 3); // 3 = terracotta/ochre, 4 = cubist cobalt, 5 = vintage French newsprint!
      addPlate(cP, uD, vD, w, h, 0.08 * S, ssCode, hash(i * 127 + seed), pieceCursor++, a.ent);
    }

    // 4 parallel cubist guitar strings slicing diagonally (`ss = 6`)
    const gDir = vNorm(vAdd(vMul(viewX, 0.78), vMul(viewY, 0.62)));
    const gSide = vNorm(vCross(viewZ, gDir));
    for (let st = 0; st < 4; st++) {
      const off = (st - 1.5) * 0.26 * S;
      const pA = vAdd(vAdd(boxCtr, vMul(gSide, off)), vAdd(vMul(gDir, -R * 1.15), vMul(viewZ, maxZ * 0.35 + 0.45 * S)));
      const pB = vAdd(vAdd(boxCtr, vMul(gSide, off)), vAdd(vMul(gDir, R * 1.15), vMul(viewZ, maxZ * 0.35 + 0.45 * S)));
      addTube([pA, pB], 0.044 * S, 0.044 * S, 8, 6, pieceCursor++, false, false);
    }
    // 5 dramatic intersecting black charcoal cubist frame vectors
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI + hash(k * 23 + seed) * 0.4;
      const dir = vNorm(vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang))));
      const baseP = vAdd(boxCtr, vMul(viewX, (hash(k * 31 + seed) - 0.5) * spanX * 0.75));
      addTube([vSub(baseP, vMul(dir, R * 0.92)), vAdd(baseP, vMul(dir, R * 0.92))], 0.06 * S, 0.06 * S, 8, 6, pieceCursor++, false, false);
    }
  }

  // =========================================================================
  // 7. SUMI-E — ZEN CALLIGRAPHY BRUSH SWEEPS, BAMBOO SPRAYS & HANKO SEAL!
  //    Bold loaded-brush calligraphic sweeps accentuating the DNA/RNA/protein
  //    curves, 8 multi-blade Japanese bamboo leaf clusters, frayed flying-white
  //    dry-brush ink whips with flung ink droplets & vermilion hanko chop seal!
  // =========================================================================
  else if (kind === 'sumie') {
    // 7a) Bold Zen calligraphy loaded-ink brush strokes hugging & accentuating actual fold arcs (`ss = 4`)!
    const sweepHubs = farthestPick(anchors, 28);
    sweepHubs.forEach((sh, i) => {
      const dir = vNorm(vAdd(sh.dir, vMul(viewY, (hash(i * 23 + seed) - 0.5) * 0.35)));
      const bLen = (1.65 + 1.35 * hash(i * 41 + seed)) * S;
      const bWid = (0.36 + 0.24 * hash(i * 53 + seed)) * S;
      addPaintDab(sh.pos, dir, viewZ, bLen, bWid, 0.04 * S, 4, 0.75 + 0.25 * hash(i * 67), pieceCursor++, 0.14, sh.ent);
    });

    // 7b) 9 Iconic Multi-Blade Japanese Sumi-e Bamboo Leaf Clusters fanning off outer branches (`ss = 4` + `ss = 3`)!
    const outerPoolS = [...anchors].sort((a, b) => vLen(vSub(b.pos, ctr)) - vLen(vSub(a.pos, ctr))).slice(0, Math.min(anchors.length, 46));
    const sprayHubs = farthestPick(outerPoolS, 9);
    sprayHubs.forEach((sh, si) => {
      const out = vNorm(vSub(sh.pos, ctr));
      const stemEnd = vAdd(sh.pos, vAdd(vMul(out, 1.45 * S), vMul(viewY, 0.35 * S)));
      // Slender segmented bamboo twig (`ss = 3`)
      addTube([sh.pos, vMul(vAdd(sh.pos, stemEnd), 0.5), stemEnd], 0.095 * S, 0.032 * S, 7, 3, pieceCursor++, true, false, sh.ent);
      // 4 graceful tapered pointed bamboo leaves flicking downward in classic Kyoto Sumi-e composition!
      const nBlades = 4;
      for (let b = 0; b < nBlades; b++) {
        const spread = (b / (nBlades - 1) - 0.5) * 1.45;
        const leafDir = vNorm(vAdd(vAdd(vMul(out, 0.68), vMul(viewY, -0.58 + spread * 0.42)), vMul(vCross(viewZ, out), spread * 0.72)));
        const lLen = (1.45 + 0.85 * hash(si * 31 + b * 17 + seed)) * S;
        const orig = vAdd(stemEnd, vMul(leafDir, lLen * 0.42));
        addPaintDab(orig, leafDir, viewZ, lLen, 0.24 * S, 0.025 * S, 4, 0.65 + 0.35 * hash(si * 19 + b), pieceCursor++, 0.16, sh.ent);
      }
    });

    // 7c) Sweeping curved Ensō / dry-brush flying-white (`feibai`) ink whips & energetic fling droplets (`ss = 3`)!
    const wispAnchors = farthestPick(anchors, 26);
    wispAnchors.forEach((wa, k) => {
      const ang = hash(k * 37 + seed) * Math.PI * 2;
      const dir = vNorm(vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang))));
      const pts: V3[] = [];
      const wLen = (1.85 + 1.85 * hash(k * 47 + seed)) * S;
      for (let s = 0; s <= 7; s++) {
        const f = s / 7;
        pts.push(vAdd(vAdd(wa.pos, vMul(dir, f * wLen)), vMul(viewY, Math.sin(f * Math.PI + k) * 0.42 * S)));
      }
      addTube(pts, 0.11 * S, 0.016 * S, 8, 3, pieceCursor++, true, false, wa.ent);
      // 2 flung sumi-ink splatter pearls beyond brush tip
      for (let dr = 0; dr < 2; dr++) {
        const dPos = vAdd(pts[7], vAdd(vMul(dir, (0.32 + dr * 0.48 + 0.35 * hash(k * 61 + dr)) * S), vMul(viewY, (hash(k * 71 + dr) - 0.5) * 0.45 * S)));
        addSphere(dPos, (0.08 + 0.09 * hash(k * 73 + dr)) * S, 3, 0.2, pieceCursor++, 8, 12, wa.ent);
      }
    });

    // 7d) Iconic Vermilion Japanese Hanko Artist Chop Seal (`ss = 5`) cleanly framed in lower-right!
    const sealPos = vAdd(ctr, vAdd(vMul(viewX, spanX * 0.54), vMul(viewY, -spanY * 0.44)));
    addPlate(sealPos, viewX, viewY, 1.02 * S, 1.02 * S, 0.10 * S, 5, 0.5, pieceCursor++);
  }

  // =========================================================================
  // 8. WASSILY KANDINSKY — COMPOSITION VIII & YELLOW-RED-BLUE SYMPHONY!
  //    Hero upper-left concentric solar-halo planet (`ss = 7`), satellite
  //    concentric discs, sharp acute Bauhaus triangles (`ss = 3,4,5,9`),
  //    black-and-cream checkerboard ribbon (`ss = 8`), musical serpentine &
  //    sawtooth acoustic zig-zag, 4-line staff & tapered calligraphic beams!
  // =========================================================================
  else if (kind === 'kandinsky') {
    const addSolarDisc = (cP: V3, rad: number, variant: number, pid: number) => {
      const segs = 36;
      for (const faceS of [1, -1]) {
        const zO = vMul(viewZ, faceS * 0.045 * S);
        const cIdx = pushV(vAdd(cP, zO), vMul(viewZ, faceS), viewX, 7, 0.5, variant, pid, 0.5, 0.5, faceS);
        const rIds: number[] = [];
        for (let k = 0; k < segs; k++) {
          const a = (k / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const pt = vAdd(cP, vAdd(vAdd(vMul(viewX, ca * rad), vMul(viewY, sa * rad)), zO));
          rIds.push(pushV(pt, vMul(viewZ, faceS), viewX, 7, k / segs, variant, pid, 0.5 + 0.5 * ca, 0.5 + 0.5 * sa, faceS));
        }
        for (let k = 0; k < segs; k++) {
          if (faceS > 0) IDX.push(cIdx, rIds[k], rIds[(k + 1) % segs]);
          else IDX.push(cIdx, rIds[(k + 1) % segs], rIds[k]);
        }
      }
    };
    const addTriangle = (p0: V3, p1: V3, p2: V3, ss: number, tone: number, pid: number) => {
      for (const faceS of [1, -1]) {
        const zO = vMul(viewZ, faceS * 0.038 * S);
        const n = vMul(viewZ, faceS);
        const i0 = pushV(vAdd(p0, zO), n, viewX, ss, 0, tone, pid, 0, 0, faceS);
        const i1 = pushV(vAdd(p1, zO), n, viewX, ss, 1, tone, pid, 1, 0, faceS);
        const i2 = pushV(vAdd(p2, zO), n, viewX, ss, 0.5, tone, pid, 0.5, 1, faceS);
        if (faceS > 0) IDX.push(i0, i1, i2); else IDX.push(i0, i2, i1);
      }
    };

    const heroSun = vAdd(ctr, vAdd(vAdd(vMul(viewX, -spanX * 0.44), vMul(viewY, spanY * 0.42)), vMul(viewZ, -0.35 * S)));
    addSolarDisc(heroSun, R * 0.25 * artBoost, 0.2, pieceCursor++);
    const satOffsets: [number, number, number, number][] = [
      [ 0.44,  0.38, 0.15, 0.8],
      [-0.42, -0.38, 0.13, 0.2],
      [ 0.38, -0.34, 0.16, 0.8],
      [ 0.06,  0.50, 0.10, 0.2],
    ];
    satOffsets.forEach(([ox, oy, rf, vari], si) => {
      const sc = vAdd(ctr, vAdd(vAdd(vMul(viewX, ox * spanX), vMul(viewY, oy * spanY)), vMul(viewZ, (si % 2 === 0 ? 0.35 : -0.32) * S)));
      const sr = R * rf * artBoost;
      addSolarDisc(sc, sr, vari, pieceCursor++);
      if (si % 2 === 0) {
        const rPts: V3[] = [];
        for (let k = 0; k <= 36; k++) {
          const th = (k / 36) * Math.PI * 2;
          rPts.push(vAdd(sc, vAdd(vMul(viewX, Math.cos(th) * sr * 1.40), vMul(viewY, Math.sin(th) * sr * 1.40))));
        }
        addTube(rPts, 0.052 * S, 0.052 * S, 8, 6, pieceCursor++, false, false);
      }
    });

    const triSpecs: [number, number, number, number, number, number][] = [
      [-0.24, -0.46, 0.22, 0.62, 3, 0.2],
      [ 0.28,  0.46, -0.42, 0.52, 5, 0.5],
      [ 0.52, -0.10, 1.10, 0.46, 4, 0.4],
      [-0.52,  0.10, -1.25, 0.44, 9, 0.15],
      [ 0.08, -0.48, 0.55, 0.40, 9, 0.55],
      [-0.14,  0.42, 2.15, 0.38, 9, 0.85],
    ];
    triSpecs.forEach(([ox, oy, rot, sc, ssC, tn], ti) => {
      const c = vAdd(ctr, vAdd(vAdd(vMul(viewX, ox * spanX), vMul(viewY, oy * spanY)), vMul(viewZ, (ti % 2 === 0 ? -0.45 : 0.26) * S)));
      const fwd = vAdd(vMul(viewX, Math.cos(rot)), vMul(viewY, Math.sin(rot)));
      const side = vCross(viewZ, fwd);
      const L = R * sc * artBoost;
      const p0 = vAdd(c, vMul(fwd, L * 0.72));
      const p1 = vAdd(vSub(c, vMul(fwd, L * 0.42)), vMul(side, L * 0.30));
      const p2 = vAdd(vSub(c, vMul(fwd, L * 0.42)), vMul(side, -L * 0.24));
      addTriangle(p0, p1, p2, ssC, tn, pieceCursor++);
    });

    const chkCtr = vAdd(ctr, vAdd(vAdd(vMul(viewX, spanX * 0.22), vMul(viewY, -spanY * 0.44)), vMul(viewZ, 0.24 * S)));
    const chkU = vNorm(vAdd(vMul(viewX, 0.92), vMul(viewY, 0.38)));
    const chkV = vNorm(vCross(viewZ, chkU));
    addPlate(chkCtr, chkU, chkV, R * 0.64 * artBoost, R * 0.17 * artBoost, 0.06 * S, 8, 0.5, pieceCursor++);

    const serpPts: V3[] = [];
    for (let k = 0; k <= 30; k++) {
      const f = k / 30;
      const sx = (-0.62 + f * 1.24) * spanX;
      const sy = (Math.sin(f * Math.PI * 2.4 + 0.5) * 0.24 - 0.10 + f * 0.22) * spanY;
      serpPts.push(vAdd(ctr, vAdd(vAdd(vMul(viewX, sx), vMul(viewY, sy)), vMul(viewZ, maxZ * 0.35 + 0.35 * S))));
    }
    addTube(serpPts, 0.078 * S, 0.026 * S, 8, 6, pieceCursor++, true, false);
    const zigPts: V3[] = [];
    for (let k = 0; k <= 10; k++) {
      const f = k / 10;
      const zx = (0.04 + f * 0.56) * spanX;
      const zy = (0.28 + (k % 2 === 0 ? 0.10 : -0.09) - f * 0.20) * spanY;
      zigPts.push(vAdd(ctr, vAdd(vAdd(vMul(viewX, zx), vMul(viewY, zy)), vMul(viewZ, maxZ * 0.35 + 0.40 * S))));
    }
    addTube(zigPts, 0.050 * S, 0.050 * S, 8, 6, pieceCursor++, false, false);

    const stDir = vNorm(vAdd(vMul(viewX, 0.88), vMul(viewY, -0.47)));
    const stPerp = vNorm(vCross(viewZ, stDir));
    for (let ln = 0; ln < 4; ln++) {
      const off = (ln - 1.5) * 0.20 * S;
      const pA = vAdd(vAdd(ctr, vMul(stPerp, off)), vAdd(vMul(stDir, -R * 1.02), vMul(viewZ, -0.30 * S)));
      const pB = vAdd(vAdd(ctr, vMul(stPerp, off)), vAdd(vMul(stDir, R * 1.02), vMul(viewZ, -0.30 * S)));
      addTube([pA, pB], 0.028 * S, 0.028 * S, 7, 6, pieceCursor++, false, false);
    }
    const beam1A = vAdd(ctr, vAdd(vMul(viewX, -spanX * 0.64), vMul(viewY, -spanY * 0.32)));
    const beam1B = vAdd(ctr, vAdd(vMul(viewX,  spanX * 0.62), vMul(viewY,  spanY * 0.48)));
    addTube([vAdd(beam1A, vMul(viewZ, 0.35 * S)), vAdd(beam1B, vMul(viewZ, 0.35 * S))], 0.13 * S, 0.020 * S, 8, 6, pieceCursor++, true, false);
    const beam2A = vAdd(ctr, vAdd(vMul(viewX, -spanX * 0.20), vMul(viewY,  spanY * 0.64)));
    const beam2B = vAdd(ctr, vAdd(vMul(viewX,  spanX * 0.24), vMul(viewY, -spanY * 0.62)));
    addTube([vAdd(beam2A, vMul(viewZ, -0.25 * S)), vAdd(beam2B, vMul(viewZ, -0.25 * S))], 0.11 * S, 0.022 * S, 8, 6, pieceCursor++, true, false);
  }

  // =========================================================================
  // 9. GEORGIA O'KEEFFE — MAGNIFIED SILKY 3D CALLA LILY & POPPY BLOSSOMS!
  // =========================================================================
  else if (kind === 'okeeffe') {
    const addOKeeffePetal = (
      baseP: V3, outDir: V3, camHint: V3, pLen: number, pWid: number, cupDepth: number, tone: number, pid: number, entIdx: number,
    ) => {
      const wL = vNorm(outDir);
      let uL = vCross(camHint, wL);
      if (vLen(uL) < 0.08) uL = vCross(viewY, wL);
      uL = vNorm(uL);
      const vL = vNorm(vCross(wL, uL));
      const NU = 14, NV = 10, stride = NV + 1;
      for (const faceS of [1, -1]) {
        const bStart = P.length / 3;
        for (let i = 0; i <= NU; i++) {
          const uf = i / NU;
          const wEnv = Math.pow(Math.sin(Math.pow(uf, 0.72) * Math.PI), 0.78) * (0.28 + 0.88 * Math.sin(uf * Math.PI * 0.82));
          const sweep = Math.sin(uf * Math.PI * 0.85) * pLen * 0.24 - uf * uf * pLen * 0.14;
          for (let j = 0; j <= NV; j++) {
            const vf = j / NV;
            const s = vf * 2 - 1;
            const lx = s * pWid * 0.5 * wEnv;
            const cup = (1 - s * s) * (-cupDepth * wEnv) + s * s * cupDepth * 0.45 * wEnv;
            const ruffle = Math.pow(uf, 1.8) * Math.sin(s * Math.PI * 2.2 + tone * 6.0) * pWid * 0.095;
            const offset = faceS * 0.02 * S;
            const pos = vAdd(baseP, vAdd(vAdd(vMul(wL, uf * pLen), vMul(uL, lx)), vMul(vL, sweep + cup + ruffle + offset)));
            const nApprox = vMul(vNorm(vAdd(vL, vAdd(vMul(uL, -s * 0.45), vMul(wL, -0.25 * uf)))), faceS);
            pushV(pos, nApprox, wL, 3, uf, tone, pid, uf, s, faceS, 0, entIdx);
          }
        }
        for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
          const a0 = bStart + i * stride + j;
          if (faceS > 0) IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
          else IDX.push(a0, a0 + stride, a0 + 1, a0 + 1, a0 + stride, a0 + stride + 1);
        }
      }
    };

    const bloomHubs = farthestPick(hubs, 5);
    bloomHubs.forEach((bh, bi) => {
      const nPetals = 6;
      const rot0 = hash(bi * 41 + seed) * Math.PI * 2;
      const bScale = (1.65 + 0.42 * hash(bi * 59 + seed)) * S;
      const toneBase = hash(bi * 73 + seed);
      const bCtr = vAdd(bh.pos, vMul(viewZ, 0.28 * S));
      for (let p = 0; p < nPetals; p++) {
        const ang = rot0 + (p / nPetals) * Math.PI * 2 + (hash(bi * 17 + p * 31) - 0.5) * 0.22;
        const dir = vNorm(vAdd(vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang))), vMul(viewZ, 0.24 - (p % 2) * 0.26)));
        const pLen = bScale * (1.22 + 0.30 * (p % 2));
        const pWid = bScale * (1.10 + 0.24 * hash(bi * 29 + p));
        addOKeeffePetal(vAdd(bCtr, vMul(viewZ, (-0.12 - (p % 2) * 0.12) * S)), dir, viewZ, pLen, pWid, bScale * 0.28, (toneBase + p * 0.13) % 1, pieceCursor++, bh.ent);
      }
      // Sculpted golden Calla Lily spadix & delicate stamen filaments (`ss = 4`)
      const spadixPts: V3[] = [];
      const spDir = vNorm(vAdd(vAdd(vMul(viewZ, 0.72), vMul(viewY, 0.55)), vMul(viewX, (hash(bi * 83) - 0.5) * 0.45)));
      for (let s = 0; s <= 6; s++) {
        const f = s / 6;
        spadixPts.push(vAdd(bCtr, vAdd(vMul(spDir, f * bScale * 0.85), vMul(viewY, Math.sin(f * Math.PI) * 0.14 * S))));
      }
      addTube(spadixPts, 0.14 * S, 0.07 * S, 10, 4, pieceCursor++, true, false, bh.ent);
      for (let st = 0; st < 4; st++) {
        const sa = rot0 + (st / 4) * Math.PI * 2 + 0.4;
        const sDir = vNorm(vAdd(vAdd(vMul(viewX, Math.cos(sa) * 0.65), vMul(viewY, Math.sin(sa) * 0.65)), vMul(viewZ, 0.65)));
        const tip = vAdd(bCtr, vMul(sDir, bScale * 0.72));
        addTube([bCtr, vAdd(bCtr, vMul(sDir, bScale * 0.38)), tip], 0.032 * S, 0.018 * S, 6, 4, pieceCursor++, false, false, bh.ent);
        addSphere(tip, 0.072 * S, 4, 0.9, pieceCursor++, 8, 12, bh.ent);
      }
    });
  }

  // =========================================================================
  // 10. EGON SCHIELE — CHARCOAL SEARCHING CONTOURS, GOUACHE WASHES & PHYSALIS!
  // =========================================================================
  else if (kind === 'schiele') {
    // 10a) 34 Nervous double-tracked overshot charcoal searching contours tracing actual structural edges (`ss = 3`)!
    const stepE = Math.max(1, Math.floor(edges.length / 34));
    for (let ei = 0; ei < edges.length; ei += stepE) {
      const [pa, pb] = edges[ei];
      if (vLen(vSub(pb, pa)) < 0.2) continue;
      const dir = vNorm(vSub(pb, pa));
      const perp = vNorm(vCross(dir, viewZ));
      const over = (0.55 + 0.85 * hash(ei * 73 + seed)) * S;
      const kink = (hash(ei * 89 + seed) - 0.5) * 0.34 * S;
      const mid = vAdd(vMul(vAdd(pa, pb), 0.5), vMul(perp, kink));
      const pStart = vSub(pa, vAdd(vMul(dir, over * 0.65), vMul(perp, kink * 0.25)));
      const pEnd = vAdd(pb, vAdd(vMul(dir, over), vMul(perp, -kink * 0.20)));
      addTube([pStart, pa, mid, pb, pEnd], 0.036 * S, 0.014 * S, 6, 3, pieceCursor++, true, false);
      if (ei % 2 === 0) {
        const shift = vAdd(vMul(perp, 0.12 * S), vMul(viewZ, 0.05 * S));
        addTube([vAdd(pStart, shift), vAdd(mid, shift), vAdd(pEnd, shift)], 0.022 * S, 0.010 * S, 5, 3, pieceCursor++, true, false);
      }
    }
    // 10b) 28 Airy off-register Viennese watercolour & gouache brush washes (`ss = 4`)!
    const washAnchors = farthestPick(anchors, 28);
    washAnchors.forEach((wa, i) => {
      const ang = hash(i * 67 + seed) * Math.PI * 2;
      const dir = vNorm(vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang))));
      const misreg = vAdd(
        vAdd(vMul(viewX, (hash(i * 19 + seed) - 0.5) * 0.95 * S), vMul(viewY, (hash(i * 23 + seed) - 0.5) * 0.95 * S)),
        vMul(viewZ, (-0.30 - 0.20 * hash(i * 31)) * S),
      );
      addPaintDab(vAdd(wa.pos, misreg), dir, viewZ, (1.35 + 1.15 * hash(i * 79 + seed)) * S, (0.58 + 0.48 * hash(i * 97 + seed)) * S, 0.025 * S, 4, hash(i * 113 + seed), pieceCursor++, 0.06, wa.ent);
    });
    // 10c) 7 Gnarled charcoal twigs bearing angular flame-orange Physalis (Chinese Lantern) pods (`ss = 5`)!
    const outerPool = [...anchors].sort((a, b) => vLen(vSub(b.pos, ctr)) - vLen(vSub(a.pos, ctr))).slice(0, Math.min(anchors.length, 40));
    const podHubs = farthestPick(outerPool, 7);
    podHubs.forEach((ph) => {
      const out = vNorm(vSub(ph.pos, ctr));
      const stemTip = vAdd(ph.pos, vAdd(vMul(out, 1.15 * S), vMul(viewY, 0.45 * S)));
      const podCtr = vAdd(stemTip, vMul(viewY, -0.58 * S));
      addTube([ph.pos, vAdd(ph.pos, vMul(out, 0.65 * S)), stemTip, podCtr], 0.048 * S, 0.024 * S, 6, 3, pieceCursor++, false, false, ph.ent);
      const pid = pieceCursor++;
      const rPod = 0.46 * S;
      const top = vAdd(podCtr, vMul(viewY, rPod * 0.95));
      const bot = vAdd(podCtr, vMul(viewY, -rPod * 1.25));
      const midPts: V3[] = [];
      for (let k = 0; k < 4; k++) {
        const ka = (k / 4) * Math.PI * 2 + 0.4;
        midPts.push(vAdd(podCtr, vAdd(vMul(viewX, Math.cos(ka) * rPod * 0.92), vMul(viewZ, Math.sin(ka) * rPod * 0.92))));
      }
      for (let k = 0; k < 4; k++) {
        const m0 = midPts[k], m1 = midPts[(k + 1) % 4];
        const nUp = vNorm(vCross(vSub(m0, top), vSub(m1, top)));
        const nDn = vNorm(vCross(vSub(m1, bot), vSub(m0, bot)));
        const iT = pushV(top, nUp, viewX, 5, 0.0, k / 4, pid, 0, 0, 1, 0, ph.ent);
        const i0 = pushV(m0, nUp, viewX, 5, 0.5, k / 4, pid, 0.5, 0, 1, 0, ph.ent);
        const i1 = pushV(m1, nUp, viewX, 5, 0.5, (k + 1) / 4, pid, 0.5, 1, 1, 0, ph.ent);
        IDX.push(iT, i0, i1);
        const j0 = pushV(m0, nDn, viewX, 5, 0.5, k / 4, pid, 0.5, 0, 1, 0, ph.ent);
        const j1 = pushV(m1, nDn, viewX, 5, 0.5, (k + 1) / 4, pid, 0.5, 1, 1, 0, ph.ent);
        const jB = pushV(bot, nDn, viewX, 5, 1.0, k / 4, pid, 1.0, 0.5, 1, 0, ph.ent);
        IDX.push(j0, jB, j1);
      }
    });
  }

  // =========================================================================
  // 11. LEONARDO DA VINCI: CODEX ATLANTICUS FLORENTINE LAID-PAPER FOLIO,
  //     SOLID CARVED WOODEN CLOCKWORK GEARS, VELLUM ORNITHOPTER WINGS & COMPASS ARCS!
  // =========================================================================
  else if (kind === 'davinci') {
    // 11a) Aged Florentine Fabriano laid-paper Codex folio backdrop cleanly behind the biomolecule (`ss = 5`)!
    const folioW = Math.max(spanX * 1.44, R * 2.18);
    const folioH = Math.max(spanY * 1.44, R * 1.92);
    const folioCtr = vAdd(ctr, vMul(viewZ, minZ - 0.95 * S));
    addPlate(folioCtr, viewX, viewY, folioW, folioH, 0.05 * S, 5, 0.5, pieceCursor++);

    // Helper: Solid 3D carved Florentine oak clockwork gear wheel (`ss = 4`)
    const addMacroGear = (gCtr: V3, gearR: number, nTeeth: number, entIdx: number) => {
      const pid = pieceCursor++;
      const halfT = Math.max(0.06 * S, gearR * 0.09);
      const innerR = gearR * 0.62;
      const rootR = gearR * 0.88;
      const tipR = gearR * 1.14;
      const steps = nTeeth * 4;
      const fOut: number[] = [], fIn: number[] = [], bOut: number[] = [], bIn: number[] = [];
      const oRingF: V3[] = [], oRingB: V3[] = [];
      for (let k = 0; k < steps; k++) {
        const th = (k / steps) * Math.PI * 2;
        const c = Math.cos(th), sn = Math.sin(th);
        const rOut = (k % 4 === 1 || k % 4 === 2) ? tipR : rootR;
        const dir = vAdd(vMul(viewX, c), vMul(viewY, sn));
        const pOutF = vAdd(vAdd(gCtr, vMul(dir, rOut)), vMul(viewZ, halfT));
        const pOutB = vAdd(vAdd(gCtr, vMul(dir, rOut)), vMul(viewZ, -halfT));
        const pInF  = vAdd(vAdd(gCtr, vMul(dir, innerR)), vMul(viewZ, halfT));
        const pInB  = vAdd(vAdd(gCtr, vMul(dir, innerR)), vMul(viewZ, -halfT));
        oRingF.push(pOutF); oRingB.push(pOutB);
        fOut.push(pushV(pOutF, viewZ, dir, 4, k / steps, 1.0, pid, 0, 0, 1, 0, entIdx));
        fIn.push(pushV(pInF, viewZ, dir, 4, k / steps, 0.0, pid, 0, 0, 1, 0, entIdx));
        bOut.push(pushV(pOutB, vMul(viewZ, -1), dir, 4, k / steps, 1.0, pid, 0, 0, -1, 0, entIdx));
        bIn.push(pushV(pInB, vMul(viewZ, -1), dir, 4, k / steps, 0.0, pid, 0, 0, -1, 0, entIdx));
      }
      for (let k = 0; k < steps; k++) {
        const kn = (k + 1) % steps;
        IDX.push(fIn[k], fOut[k], fOut[kn], fIn[k], fOut[kn], fIn[kn]);
        IDX.push(bIn[k], bOut[kn], bOut[k], bIn[k], bIn[kn], bOut[kn]);
        const e1 = vSub(oRingF[kn], oRingF[k]);
        const sideN = vNorm(vCross(e1, vMul(viewZ, -1)));
        const s0 = pushV(oRingF[k], sideN, e1, 4, k / steps, 0.5, pid, 0, 0, 1, 0, entIdx);
        const s1 = pushV(oRingB[k], sideN, e1, 4, k / steps, 0.5, pid, 0, 0, 1, 0, entIdx);
        const s2 = pushV(oRingB[kn], sideN, e1, 4, kn / steps, 0.5, pid, 0, 0, 1, 0, entIdx);
        const s3 = pushV(oRingF[kn], sideN, e1, 4, kn / steps, 0.5, pid, 0, 0, 1, 0, entIdx);
        IDX.push(s0, s1, s2, s0, s2, s3);
      }
      for (let sp = 0; sp < 4; sp++) {
        const sa = (sp / 4) * Math.PI * 2 + 0.32;
        const spEnd = vAdd(gCtr, vAdd(vMul(viewX, Math.cos(sa) * innerR * 1.04), vMul(viewY, Math.sin(sa) * innerR * 1.04)));
        addTube([gCtr, spEnd], gearR * 0.095, gearR * 0.072, 6, 4, pieceCursor++, false, false, entIdx);
      }
      addSphere(gCtr, gearR * 0.24, 4, 0.5, pieceCursor++, 8, 12, entIdx);
    };

    // 11b) Delicate Renaissance compass arcs (with degree ticks, ZERO sniper crosshairs!) + 4 solid oak gears!
    const gearHubs = farthestPick(hubs, 4);
    gearHubs.forEach((gh, ri) => {
      const gCtr = vAdd(gh.pos, vMul(viewZ, -0.22 * S));
      const cRad = (1.58 + 0.30 * hash(ri * 29 + seed)) * S;
      const startA = ri * 1.2 + 0.3;
      const sweepA = Math.PI * 1.48;
      const arcPts: V3[] = [];
      for (let k = 0; k <= 36; k++) {
        const th = startA + (k / 36) * sweepA;
        arcPts.push(vAdd(gCtr, vAdd(vMul(viewX, Math.cos(th) * cRad), vMul(viewY, Math.sin(th) * cRad))));
      }
      addTube(arcPts, 0.020 * S, 0.020 * S, 6, 3, pieceCursor++, false, false, gh.ent);
      for (let tk = 0; tk <= 6; tk++) {
        const th = startA + (tk / 6) * sweepA;
        const dir = vAdd(vMul(viewX, Math.cos(th)), vMul(viewY, Math.sin(th)));
        const tLen = (tk % 3 === 0 ? 0.18 : 0.10) * S;
        addTube([vAdd(gCtr, vMul(dir, cRad - tLen * 0.4)), vAdd(gCtr, vMul(dir, cRad + tLen))], 0.015 * S, 0.015 * S, 4, 3, pieceCursor++, false, false, gh.ent);
      }
      const gearR = (0.98 + 0.20 * hash(ri * 37 + seed)) * S;
      addMacroGear(gCtr, gearR, 12, gh.ent);
    });

    // 11c) Sweeping Articulated Da Vinci Ornithopter Glider Wings (full shoulder-to-tip vellum sail!)
    const sortedX = [...anchors].sort((a, b) => vDot(b.pos, viewX) - vDot(a.pos, viewX));
    const wingPair = [sortedX[0], sortedX[sortedX.length - 1]].filter(Boolean);
    wingPair.forEach((wa, wi) => {
      const sgn = wi === 0 ? 1 : -1;
      const wSc = 1.65 * S;
      const shoulder = vAdd(wa.pos, vMul(viewZ, -0.08 * S));
      const elbow = vAdd(shoulder, vAdd(vMul(viewX, sgn * 0.68 * wSc), vAdd(vMul(viewY, 0.44 * wSc), vMul(viewZ, -0.06 * S))));
      const rootTrail = vAdd(shoulder, vAdd(vMul(viewX, sgn * 0.16 * wSc), vMul(viewY, -0.52 * wSc)));
      addTube([shoulder, elbow], 0.072 * S, 0.056 * S, 7, 4, pieceCursor++, false, false, wa.ent);
      addTube([shoulder, rootTrail], 0.044 * S, 0.022 * S, 5, 4, pieceCursor++, true, false, wa.ent);
      addSphere(elbow, 0.105 * S, 4, 0.5, pieceCursor++, 8, 10, wa.ent);

      const ribs: { mid: V3; tip: V3 }[] = [];
      const ribAngles = [0.26, -0.04, -0.38, -0.76];
      const ribLens   = [1.72, 1.54, 1.24, 0.88];
      for (let r = 0; r < 4; r++) {
        const a = ribAngles[r];
        const L = ribLens[r] * wSc;
        const dir = vNorm(vAdd(vMul(viewX, sgn * Math.cos(a)), vAdd(vMul(viewY, Math.sin(a)), vMul(viewZ, -0.08))));
        const mid = vAdd(elbow, vAdd(vMul(dir, L * 0.54), vMul(viewY, 0.16 * wSc)));
        const tip = vAdd(elbow, vAdd(vMul(dir, L), vMul(viewY, -0.04 * wSc)));
        addTube([elbow, mid, tip], 0.050 * S, 0.020 * S, 6, 4, pieceCursor++, true, false, wa.ent);
        ribs.push({ mid, tip });
      }
      const memPid = pieceCursor++;
      const pushSail = (a: V3, b: V3, c: V3) => {
        const cr = vCross(vSub(b, a), vSub(c, a));
        const mN = vDot(cr, viewZ) < 0 ? vMul(vNorm(cr), -1) : vNorm(cr);
        const i0 = pushV(a, mN, viewX, 6, 0.0, 0.0, memPid, 0.1, 0.1, 1, 0, wa.ent);
        const i1 = pushV(b, mN, viewX, 6, 0.6, 0.5, memPid, 0.6, 0.5, 1, 0, wa.ent);
        const i2 = pushV(c, mN, viewX, 6, 1.0, 1.0, memPid, 1.0, 1.0, 1, 0, wa.ent);
        IDX.push(i0, i1, i2);
      };
      const innerScallop = vAdd(vMul(vAdd(rootTrail, ribs[3].tip), 0.5), vMul(vSub(elbow, vMul(vAdd(rootTrail, ribs[3].tip), 0.5)), 0.24));
      pushSail(shoulder, elbow, ribs[3].mid);
      pushSail(shoulder, ribs[3].mid, rootTrail);
      pushSail(rootTrail, ribs[3].mid, innerScallop);
      pushSail(ribs[3].mid, ribs[3].tip, innerScallop);
      for (let r = 0; r < 3; r++) {
        const rA = ribs[r], rB = ribs[r + 1];
        const scMid = vAdd(vMul(vAdd(rA.tip, rB.tip), 0.5), vMul(vSub(elbow, vMul(vAdd(rA.tip, rB.tip), 0.5)), 0.22));
        pushSail(elbow, rA.mid, rB.mid);
        pushSail(rA.mid, rA.tip, scMid);
        pushSail(rA.mid, scMid, rB.mid);
        pushSail(rB.mid, scMid, rB.tip);
        addTube([rA.mid, rB.mid], 0.015 * S, 0.015 * S, 4, 3, pieceCursor++, false, false, wa.ent);
      }
      addTube([shoulder, ribs[2].mid], 0.015 * S, 0.015 * S, 4, 3, pieceCursor++, false, false, wa.ent);
    });
  }

  // =========================================================================
  // 12. ANDY WARHOL — 2×2 FACTORY SILKSCREEN GRID & CLEAN SINGLE-PIECE 1964 FLOWERS!
  //     (ZERO Z-FIGHTING PETALS, ZERO FLOATING BLACK STICKS!)
  // =========================================================================
  else if (kind === 'warhol') {
    // 12a) Iconic 2×2 Warhol Factory Neon Silkscreen Backdrop Grid cleanly behind the biomolecule (`ss = 5`)!
    const panelSize = Math.max(spanX, spanY) * 0.74;
    const gutter = panelSize * 0.06;
    const stepOff = panelSize * 0.5 + gutter * 0.5;
    const backZ = vMul(viewZ, minZ - 0.95 * S);
    const quads: [number, number, number][] = [
      [-stepOff,  stepOff, 0.12], // Top-Left: Electric Hot Magenta
      [ stepOff,  stepOff, 0.38], // Top-Right: Acid Canary Yellow
      [-stepOff, -stepOff, 0.64], // Bottom-Left: Electric Pop Cyan
      [ stepOff, -stepOff, 0.90], // Bottom-Right: Fluorescent Lime
    ];
    for (const [qx, qy, qTone] of quads) {
      const qCtr = vAdd(vAdd(ctr, backZ), vAdd(vMul(viewX, qx), vMul(viewY, qy)));
      addPlate(qCtr, viewX, viewY, panelSize, panelSize, 0.14 * S, 5, qTone, pieceCursor++);
    }

    // 12b) Clean single-piece 4-petal 1964 Warhol Pop-Art Hibiscus Flowers (`ss = 4`, zero Z-fighting!)
    const addPopFlower = (fCtr: V3, fScale: number, fRot: number, fTone: number) => {
      const pid = pieceCursor++;
      const segs = 40;
      const halfT = Math.max(0.08 * S, fScale * 0.055);
      const frontRing: number[] = [];
      const backRing: number[] = [];
      const fC = pushV(vAdd(fCtr, vMul(viewZ, halfT)), viewZ, viewX, 4, 0.5, fTone, pid, 0.5, 0.5, 1);
      const bC = pushV(vAdd(fCtr, vMul(viewZ, -halfT)), vMul(viewZ, -1), viewX, 4, 0.5, fTone, pid, 0.5, 0.5, -1);

      for (let k = 0; k < segs; k++) {
        const th = (k / segs) * Math.PI * 2;
        const a = fRot + th;
        const lobe = Math.pow(Math.abs(Math.cos(2 * th)), 0.72);
        const rr = fScale * (0.50 + 0.64 * lobe);
        const cx = Math.cos(a) * rr;
        const cy = Math.sin(a) * rr;
        const px = 0.5 + cx / (fScale * 2.3);
        const py = 0.5 + cy / (fScale * 2.3);
        const off = vAdd(vMul(viewX, cx), vMul(viewY, cy));
        frontRing.push(pushV(vAdd(vAdd(fCtr, off), vMul(viewZ, halfT)), viewZ, viewX, 4, k / segs, fTone, pid, px, py, 1));
        backRing.push(pushV(vAdd(vAdd(fCtr, off), vMul(viewZ, -halfT)), vMul(viewZ, -1), viewX, 4, k / segs, fTone, pid, px, py, -1));
      }
      for (let k = 0; k < segs; k++) {
        const kn = (k + 1) % segs;
        IDX.push(fC, frontRing[k], frontRing[kn]);
        IDX.push(bC, backRing[kn], backRing[k]);
        IDX.push(frontRing[k], backRing[k], backRing[kn]);
        IDX.push(frontRing[k], backRing[kn], frontRing[kn]);
      }

      // Clean raised black stamen disc on both sides (zero Z-fighting!)
      const cPid = pieceCursor++;
      const stR = fScale * 0.24;
      const stSegs = 20;
      for (const side of [1, -1]) {
        const zOff = vMul(viewZ, side * (halfT + 0.06 * S));
        const nS = vMul(viewZ, side);
        const sc = pushV(vAdd(fCtr, zOff), nS, viewX, 3, 0.5, 0, cPid, 0.5, 0.5, side);
        const ring: number[] = [];
        for (let k = 0; k < stSegs; k++) {
          const ang = (k / stSegs) * Math.PI * 2;
          const pt = vAdd(vAdd(fCtr, zOff), vAdd(vMul(viewX, Math.cos(ang) * stR), vMul(viewY, Math.sin(ang) * stR)));
          ring.push(pushV(pt, nS, viewX, 3, k / stSegs, 0, cPid, 0.5, 0.5, side));
        }
        for (let k = 0; k < stSegs; k++) {
          const kn = (k + 1) % stSegs;
          if (side > 0) IDX.push(sc, ring[k], ring[kn]);
          else IDX.push(sc, ring[kn], ring[k]);
        }
      }
    };

    const cornerFlowers: [number, number, number, number][] = [
      [-stepOff * 1.22,  stepOff * 1.18, 0.38, 0.35],
      [ stepOff * 1.22,  stepOff * 1.18, 0.12, 0.85],
      [-stepOff * 1.22, -stepOff * 1.18, 0.64, 1.25],
      [ stepOff * 1.22, -stepOff * 1.18, 0.88, 0.20],
    ];
    for (const [fx, fy, ft, fr] of cornerFlowers) {
      const fPos = vAdd(vAdd(ctr, vMul(viewZ, minZ - 0.58 * S)), vAdd(vMul(viewX, fx), vMul(viewY, fy)));
      addPopFlower(fPos, panelSize * 0.23, fr, ft);
    }
    const ringFlowers = farthestPick(hubs, 3);
    ringFlowers.forEach((rf, fi) => {
      const fCtr = vAdd(rf.pos, vMul(viewZ, 0.42 * S));
      addPopFlower(fCtr, (0.95 + 0.20 * hash(fi * 67 + seed)) * S, hash(fi * 43 + seed) * Math.PI, (fi % 4) / 4 + 0.12);
    });
  }

  // =========================================================================
  // 13. HENRI MATISSE — PAPIER DÉCOUPÉ GOUACHE CUT-OUTS, FRONDS & JAZZ STARS!
  // =========================================================================
  else if (kind === 'matisse') {
    const addCutoutFrond = (baseP: V3, dir: V3, fLen: number, fWid: number, tone: number, entIdx: number) => {
      const fwd = vNorm(dir);
      let side = vCross(viewZ, fwd);
      if (vLen(side) < 0.08) side = vCross(viewY, fwd);
      side = vNorm(side);
      const nLobes = 5;
      for (let k = 0; k < nLobes; k++) {
        const f = (k + 0.5) / nLobes;
        const spineP = vAdd(baseP, vAdd(vMul(fwd, f * fLen), vMul(side, Math.sin(f * Math.PI * 1.6) * fWid * 0.18)));
        const lSide = k % 2 === 0 ? 1 : -1;
        const lobeDir = vNorm(vAdd(vMul(fwd, 0.55), vMul(side, lSide * 0.85)));
        const lSize = fWid * (0.55 + 0.45 * Math.sin(f * Math.PI));
        addPaintDab(vAdd(spineP, vMul(lobeDir, lSize * 0.42)), lobeDir, viewZ, lSize * 1.05, lSize * 0.46, 0.03 * S, 3, tone, pieceCursor++, 0.02, entIdx);
      }
      addPaintDab(vAdd(baseP, vMul(fwd, fLen * 0.52)), fwd, viewZ, fLen * 1.02, fWid * 0.24, 0.028 * S, 3, tone, pieceCursor++, 0.02, entIdx);
    };

    const addMatisseStar = (cP: V3, rOuter: number, rot: number, tone: number) => {
      const pid = pieceCursor++;
      const rInner = rOuter * 0.38;
      for (const faceS of [1, -1]) {
        const cIdx = pushV(vAdd(cP, vMul(viewZ, faceS * 0.05 * S)), vMul(viewZ, faceS), viewX, 4, 0.5, tone, pid, 0.5, 0.5, faceS);
        const ringIds: number[] = [];
        for (let k = 0; k < 10; k++) {
          const ang = rot + (k / 10) * Math.PI * 2;
          const jitter = 0.86 + 0.28 * hash(pid * 13 + k * 29);
          const rr = (k % 2 === 0 ? rOuter : rInner) * jitter;
          const pt = vAdd(cP, vAdd(vAdd(vMul(viewX, Math.cos(ang) * rr), vMul(viewY, Math.sin(ang) * rr)), vMul(viewZ, faceS * 0.05 * S)));
          ringIds.push(pushV(pt, vMul(viewZ, faceS), viewX, 4, k / 10, tone, pid, 0.5 + Math.cos(ang) * 0.5, 0.5 + Math.sin(ang) * 0.5, faceS));
        }
        for (let k = 0; k < 10; k++) {
          const a = ringIds[k], b = ringIds[(k + 1) % 10];
          if (faceS > 0) IDX.push(cIdx, a, b);
          else IDX.push(cIdx, b, a);
        }
      }
    };

    // 13a) 7 Sunlit Matisse "The Snail / Jazz" tilted gouache paper collage panels cleanly behind (`ss = 5`)!
    const nPanels = 7;
    for (let i = 0; i < nPanels; i++) {
      const ang = (i / nPanels) * Math.PI * 2 + 0.35 + seed * 0.2;
      const distX = spanX * (0.28 + 0.20 * hash(i * 41 + seed));
      const distY = spanY * (0.28 + 0.20 * hash(i * 43 + seed));
      const pCtr = vAdd(vAdd(boxCtr, vMul(viewZ, minZ - (0.55 + i * 0.06) * S)), vAdd(vMul(viewX, Math.cos(ang) * distX), vMul(viewY, Math.sin(ang) * distY)));
      const tilt = (hash(i * 67 + seed) - 0.5) * 0.42;
      const uD = vNorm(vAdd(vMul(viewX, Math.cos(tilt)), vMul(viewY, Math.sin(tilt))));
      const vD = vNorm(vCross(viewZ, uD));
      const pw = R * (0.46 + 0.28 * hash(i * 53 + seed));
      const ph = R * (0.38 + 0.24 * hash(i * 79 + seed));
      addPlate(pCtr, uD, vD, pw, ph, 0.03 * S, 5, (i % 5) / 5 + 0.08, pieceCursor++);
    }
    // 13b) 8 Bold multi-lobed scissor-cut organic coral/botanical fronds bursting from outer hubs (`ss = 3`)!
    const outerPool = [...anchors].sort((a, b) => vLen(vSub(b.pos, ctr)) - vLen(vSub(a.pos, ctr))).slice(0, Math.min(anchors.length, 44));
    const frondHubs = farthestPick(outerPool, 8);
    frondHubs.forEach((fh, fi) => {
      const out = vNorm(vSub(fh.pos, ctr));
      const fLen = (2.15 + 1.05 * hash(fi * 47 + seed)) * S;
      addCutoutFrond(vAdd(fh.pos, vMul(viewZ, -0.18 * S)), out, fLen, fLen * 0.62, (fi % 5) / 5 + 0.08, fh.ent);
    });
    // 13c) 9 Joyful floating Matisse "Icarus / Jazz" 5-point asymmetric stars (`ss = 4`)!
    const starTones = [0.15, 0.45, 0.72, 0.92];
    for (let s = 0; s < 9; s++) {
      const ang = (s / 9) * Math.PI * 2 + 0.22;
      const distX = spanX * (0.42 + 0.24 * hash(s * 83 + seed));
      const distY = spanY * (0.42 + 0.24 * hash(s * 89 + seed));
      const sCtr = vAdd(vAdd(boxCtr, vMul(viewZ, s % 2 === 0 ? maxZ * 0.35 + 0.35 * S : -0.18 * S)), vAdd(vMul(viewX, Math.cos(ang) * distX), vMul(viewY, Math.sin(ang) * distY)));
      addMatisseStar(sCtr, (0.62 + 0.40 * hash(s * 59 + seed)) * S, hash(s * 31 + seed) * Math.PI, starTones[s % 4]);
    }
  }

  // =========================================================================
  // 14. JEAN-MICHEL BASQUIAT — RAW NEO-EXPRESSIONIST HAND-DRAWN HELICES!
  //     Replaces smooth clinical ribbons with furious jagged angular oil-stick
  //     strokes, double-tracked frantic tar-black charcoal outlines, anatomical
  //     Gray's-Anatomy ribcage/teeth rungs across DNA basepairs & beta-sheets,
  //     grinning-skull & shark-teeth halo medallions, iconic 3-point graffiti
  //     CROWN + 3 crimson dots, street X-slashes & vertical gravity drips!
  // =========================================================================
  else if (kind === 'basquiat') {
    // Helper: draw a raw furious jagged hand-sketched Basquiat oil-stick stroke + double-tracked charcoal outline!
    const addRawBasquiatStroke = (
      pts: V3[], thick: number, toneIdx: number, salt: number, entIdx: number, jitterAmp = 0.42,
    ) => {
      if (pts.length < 2) return;
      // Deliberately kink & roughen smooth splines into raw hand-drawn angular oil-stick segments!
      const rawPts: V3[] = [];
      const ghostPts: V3[] = [];
      const stride = Math.max(1, Math.floor(pts.length / 26));
      for (let i = 0; i < pts.length; i += stride) {
        const p = pts[i];
        const jx = (hash(salt * 31 + i * 17 + seed) - 0.5) * jitterAmp * S;
        const jy = (hash(salt * 47 + i * 23 + seed) - 0.5) * jitterAmp * S;
        const jz = (hash(salt * 59 + i * 29 + seed) - 0.5) * jitterAmp * 0.35 * S;
        const rp = vAdd(p, vAdd(vAdd(vMul(viewX, jx), vMul(viewY, jy)), vMul(viewZ, jz)));
        rawPts.push(rp);
        // Frantic double-tracked offset tar-black charcoal contour (`ss = 3`)!
        const gx = (0.28 + (hash(salt * 71 + i * 13) - 0.5) * 0.26) * S;
        const gy = (-0.22 + (hash(salt * 83 + i * 19) - 0.5) * 0.26) * S;
        ghostPts.push(vAdd(rp, vAdd(vAdd(vMul(viewX, gx), vMul(viewY, gy)), vMul(viewZ, 0.16 * S))));
      }
      if (rawPts.length < 2) return;
      // Rough blocky oil-stick body (`ss = 6`, shared pieceId per stroke so ink outlines the whole stroke cleanly!)
      const strokePid = pieceCursor++;
      const tones = [0.14, 0.86, 0.62, 0.42];
      const baseTone = tones[Math.abs(toneIdx) % tones.length];
      for (let i = 0; i < rawPts.length - 1; i++) {
        const pa = rawPts[i], pb = rawPts[i + 1];
        const segLen = vLen(vSub(pb, pa));
        if (segLen < 0.08) continue;
        const dir = vNorm(vSub(pb, pa));
        const mid = vMul(vAdd(pa, pb), 0.5);
        const segTone = i % 5 === 0 ? 0.86 : i % 7 === 0 ? 0.62 : baseTone;
        const w = thick * (0.82 + 0.36 * hash(salt * 19 + i * 41));
        addPaintDab(mid, dir, viewZ, segLen * 1.28, w, thick * 0.22, 6, segTone, strokePid, 0.06, entIdx);
      }
      // Crisp, slender hand-drawn jet-black charcoal contour (`ss = 3`, airy and never muddy!)
      addTube(ghostPts, thick * 0.075, thick * 0.055, 5, 3, pieceCursor++, true, false, entIdx);
    };

    // 14a) REDRAW DNA/RNA HELICES & PROTEIN HELICES/STRANDS AS RAW BASQUIAT OIL-STICK TOTEM STROKES!
    for (let ri = 0; ri < motifs.rails.length; ri++) {
      const rl = motifs.rails[ri];
      addRawBasquiatStroke(rl.spine.map((s) => s.pos), 0.92 * S, ri, 100 + ri * 17, rl.entityIdx, 0.44);
    }
    // DNA / RNA Base-Pair Rungs -> Anatomical Basquiat Ribcage / Stitched-Teeth Ladder Bars!
    const bpStepB = motifs.basePairs.length > 48 ? 2 : 1;
    for (let i = 0; i < motifs.basePairs.length; i += bpStepB) {
      const bp = motifs.basePairs[i];
      const segL = vLen(vSub(bp.pB, bp.pA));
      if (segL < 0.2) continue;
      const dir = vNorm(vSub(bp.pB, bp.pA));
      const perp = vNorm(vCross(dir, viewZ));
      addTube([bp.pA, vAdd(bp.mid, vMul(perp, (hash(i * 23 + seed) - 0.5) * 0.35 * S)), bp.pB], 0.13 * S, 0.11 * S, 6, 3, pieceCursor++, false, false, bp.entityIdx);
      for (let t = -1; t <= 1; t++) {
        const tp = vAdd(bp.mid, vMul(dir, t * segL * 0.24));
        const toothL = (0.32 + 0.14 * hash(i * 41 + t * 13)) * S;
        addTube(
          [vSub(tp, vMul(perp, toothL)), vAdd(tp, vMul(perp, toothL))],
          0.095 * S, 0.07 * S, 5, i % 3 === 0 ? 6 : 3, pieceCursor++, false, false, bp.entityIdx,
        );
      }
    }
    // Protein alpha-helices -> furious jagged coiled Basquiat oil-stick spirals + anatomical cross-ribs!
    for (const hx of motifs.helices) {
      addRawBasquiatStroke(hx.spine.map((s) => s.pos), 0.84 * S, hx.index, 300 + hx.index * 19, hx.entityIdx, 0.34);
      for (let ti = 0; ti < hx.turns.length; ti += 3) {
        const t = hx.turns[ti];
        const slashDir = vNorm(vAdd(t.radial, vMul(t.binormal, (ti % 2 === 0 ? 0.6 : -0.6))));
        addTube(
          [vSub(t.caPos, vMul(slashDir, 0.45 * S)), vAdd(t.caPos, vMul(slashDir, 0.72 * S))],
          0.075 * S, 0.04 * S, 5, 3, pieceCursor++, true, false, hx.entityIdx,
        );
      }
    }
    // Protein beta-strands -> raw jagged slashed street-art plank beams!
    for (const st of motifs.strands) {
      addRawBasquiatStroke(st.spine.map((s) => s.pos), 0.90 * S, st.index + 1, 500 + st.index * 23, st.entityIdx, 0.30);
    }
    for (const lp of motifs.loops) {
      if (lp.spine.length < 2) continue;
      addRawBasquiatStroke(lp.spine.map((s) => s.pos), 0.44 * S, lp.index + 2, 700 + lp.index * 13, lp.entityIdx, 0.22);
    }

    // 14b) 5 Bold Unobstructed Grinning-Skull / Shark-Teeth / Ribcage / Street-Rune Halo Medallions!
    const medHubs = farthestPick(hubs, 5);
    const medBuilt: { c: V3; r: number; ent: number }[] = [];

    medHubs.forEach((mh, mi) => {
      const mRad = (1.36 + 0.22 * hash(mi * 31 + seed)) * S;
      const rDisk = mRad * 0.90;
      const targetZ = maxZ + (0.34 + mi * 0.08) * S;
      const dz = targetZ - vDot(vSub(mh.pos, ctr), viewZ);
      const cP = vAdd(mh.pos, vMul(viewZ, dz));
      medBuilt.push({ c: cP, r: mRad, ent: mh.ent });

      const nSpikes = 18;
      const spikeTone = mi === 0 ? 0.15 : (mi % 3 === 1 ? 0.45 : 0.15);
      for (let sp = 0; sp < nSpikes; sp++) {
        const ang = (sp / nSpikes) * Math.PI * 2 + (hash(mi * 37 + sp * 19 + seed) - 0.5) * 0.18;
        const dir = vNorm(vAdd(vMul(viewX, Math.cos(ang)), vMul(viewY, Math.sin(ang))));
        const sLen = rDisk * (0.74 + 0.40 * hash(mi * 53 + sp * 29 + seed));
        const sCtr = vAdd(vAdd(cP, vMul(viewZ, -0.14 * S)), vMul(dir, rDisk * 0.74 + sLen * 0.36));
        addPaintDab(sCtr, dir, viewZ, sLen, rDisk * 0.34, 0.03 * S, 6, spikeTone, pieceCursor++, 0.03, mh.ent);
      }

      const motifTone = [0.12, 0.38, 0.64, 0.88][mi % 4];
      const pid = pieceCursor++;
      const segs = 26;
      for (const faceS of [1, -1]) {
        const zOff = vMul(viewZ, faceS * 0.05 * S);
        const cIdx = pushV(vAdd(cP, zOff), vMul(viewZ, faceS), viewX, 4, 0.5, motifTone, pid, 0.5, 0.5, faceS, 0, mh.ent);
        const ringIds: number[] = [];
        for (let k = 0; k < segs; k++) {
          const ang = (k / segs) * Math.PI * 2;
          const wob = 0.92 + 0.14 * Math.sin(ang * 3 + mi * 2.1) + 0.06 * Math.cos(ang * 5 - mi);
          const ux = Math.cos(ang) * wob, uy = Math.sin(ang) * wob;
          const pt = vAdd(cP, vAdd(vAdd(vMul(viewX, ux * rDisk), vMul(viewY, uy * rDisk)), zOff));
          ringIds.push(pushV(pt, vMul(viewZ, faceS), viewX, 4, k / segs, motifTone, pid, 0.5 + ux * 0.5, 0.5 + uy * 0.5, faceS, 0, mh.ent));
        }
        for (let k = 0; k < segs; k++) {
          const a = ringIds[k], b = ringIds[(k + 1) % segs];
          if (faceS > 0) IDX.push(cIdx, a, b);
          else IDX.push(cIdx, b, a);
        }
      }
    });

    // 14c) Iconic Tilted 3-Point Golden Basquiat Graffiti CROWN + 3 Fiery Crimson Crown Dots!
    const topMed = [...medBuilt].sort((a, b) => vDot(b.c, viewY) - vDot(a.c, viewY))[0];
    if (topMed) {
      const cw = topMed.r * 1.78, ch = topMed.r * 1.02;
      const crownBase = vAdd(topMed.c, vAdd(vMul(viewY, topMed.r * 1.48), vMul(viewZ, 0.22 * S)));
      const cX = vNorm(vAdd(viewX, vMul(viewY, 0.14)));
      const cY = vNorm(vCross(viewZ, cX));
      const pt = (x: number, y: number): V3 => vAdd(crownBase, vAdd(vMul(cX, x * cw), vMul(cY, y * ch)));
      const baseL = pt(-0.52, 0), baseR = pt(0.52, 0);
      const peakL = pt(-0.62, 0.95), valL = pt(-0.22, 0.34);
      const peakM = pt(0.0, 1.14),   valR = pt(0.22, 0.34);
      const peakR = pt(0.62, 0.95);
      addTube([baseL, baseR], 0.15 * S, 0.15 * S, 8, 6, pieceCursor++, false, false, topMed.ent);
      addTube([baseL, peakL, valL, peakM, valR, peakR, baseR], 0.14 * S, 0.14 * S, 8, 6, pieceCursor++, false, false, topMed.ent);
      const bSh = vAdd(vMul(viewX, 0.08 * S), vMul(viewZ, -0.10 * S));
      addTube([vAdd(baseL, bSh), vAdd(baseR, bSh)], 0.11 * S, 0.11 * S, 6, 3, pieceCursor++, false, false, topMed.ent);
      addTube([vAdd(baseL, bSh), vAdd(peakL, bSh), vAdd(valL, bSh), vAdd(peakM, bSh), vAdd(valR, bSh), vAdd(peakR, bSh), vAdd(baseR, bSh)], 0.10 * S, 0.10 * S, 6, 3, pieceCursor++, false, false, topMed.ent);
      for (const pk of [peakL, peakM, peakR]) {
        addSphere(vAdd(pk, vMul(cY, 0.24 * S)), 0.15 * S, 6, 0.85, pieceCursor++, 8, 12, topMed.ent);
      }
    }

    // 14d) Frantic Street-Graffiti X-Slashes, Jagged Oil-Stick Smears & Vertical Gravity Paint Drips!
    const outerPool = [...anchors].sort((a, b) => vLen(vSub(b.pos, ctr)) - vLen(vSub(a.pos, ctr))).slice(0, Math.min(anchors.length, 48));
    const tagHubs = farthestPick(outerPool, 14);
    tagHubs.forEach((th, i) => {
      const out = vNorm(vSub(th.pos, ctr));
      const perp = vNorm(vCross(viewZ, out));
      const gPos = vAdd(th.pos, vAdd(vMul(out, (0.85 + 1.0 * hash(i * 41 + seed)) * S), vMul(viewZ, -0.14 * S)));
      const sSc = (0.58 + 0.42 * hash(i * 61 + seed)) * S;
      const strokeSS = i % 3 === 0 ? 6 : 3;
      if (i % 3 === 0) {
        addTube([vSub(gPos, vAdd(vMul(viewX, sSc), vMul(viewY, sSc))), vAdd(gPos, vAdd(vMul(viewX, sSc), vMul(viewY, sSc)))], 0.080 * S, 0.034 * S, 7, strokeSS, pieceCursor++, true, false, th.ent);
        addTube([vAdd(gPos, vSub(vMul(viewY, sSc), vMul(viewX, sSc))), vAdd(gPos, vSub(vMul(viewX, sSc), vMul(viewY, sSc)))], 0.080 * S, 0.034 * S, 7, strokeSS, pieceCursor++, true, false, th.ent);
      } else if (i % 3 === 1) {
        const p0 = gPos;
        const p1 = vAdd(p0, vAdd(vMul(out, sSc * 0.70), vMul(perp, sSc * 0.55)));
        const p2 = vAdd(p1, vAdd(vMul(out, sSc * 0.50), vMul(perp, -sSc * 0.85)));
        const p3 = vAdd(p2, vAdd(vMul(out, sSc * 0.80), vMul(perp, sSc * 0.45)));
        addTube([p0, p1, p2, p3], 0.072 * S, 0.030 * S, 7, strokeSS, pieceCursor++, true, false, th.ent);
        addPaintDab(vAdd(gPos, vMul(viewZ, -0.24 * S)), perp, viewZ, sSc * 1.9, sSc * 0.58, 0.025 * S, 6, i % 2 === 0 ? 0.60 : 0.85, pieceCursor++, 0.04, th.ent);
      } else {
        const dripLen = (1.35 + 1.65 * hash(i * 73 + seed)) * S;
        addTube([th.pos, vAdd(th.pos, vMul(viewY, -dripLen * 0.45)), vAdd(th.pos, vMul(viewY, -dripLen))], 0.072 * S, 0.030 * S, 7, 3, pieceCursor++, false, true, th.ent);
      }
    });
    for (const mh of medBuilt) {
      const bot = vAdd(mh.c, vMul(viewY, -mh.r * 0.82));
      for (let d = -1; d <= 1; d += 2) {
        const dOrig = vAdd(bot, vMul(viewX, d * mh.r * 0.35));
        const dLen = (1.0 + 1.2 * hash(Math.round(mh.c[0] * 17) + d * 31 + seed)) * S;
        addTube([dOrig, vAdd(dOrig, vMul(viewY, -dLen * 0.5)), vAdd(dOrig, vMul(viewY, -dLen))], 0.062 * S, 0.025 * S, 7, d < 0 ? 3 : 6, pieceCursor++, false, true, mh.ent);
      }
    }
    // Return pure raw Basquiat street-art sculpture (no smooth clinical ribbon underneath!)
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

  const conditionedBase = conditionPainterBase(baseRibbon, kind, motifs, viewX, viewY, viewZ, seed, artOn);
  const artMesh: MeshData = {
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
  return mergeMeshData([conditionedBase, artMesh]);
}
