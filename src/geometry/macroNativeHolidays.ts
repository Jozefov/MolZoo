/**
 * Modality-Native 1:1 Angstrom Holiday Macromolecular Redrawers (`christmas`, `halloween`,
 * `valentine`, `easter`) for Proteins, DNA, RNA, and Complexes.
 *
 * Pass 2 refinements:
 *  - Silky `addSmoothTube` with hemispherical rounded caps + Catmull-Rom upsampled rails (ZERO diamond spikes!)
 *  - Balanced ornament/pumpkin/heart/egg distribution across helices, outer loop crests & multi-chain subunits
 *  - Hero toppers anchored cleanly to entity 0 so multi-subunit tinting never shifts golden star or bunny-ear colors
 *  - Non-overlapping arched bat flight arcs & luscious DNA/RNA ornament proportions
 *
 * Atomic coordinates (`mol.coords`) are strictly read-only.
 */
import type { MeshData } from './moleculeMesh';
import {
  MacroMotifs,
  V3,
  vAdd,
  vDot,
  vLen,
  vLerp,
  vMul,
  vNorm,
  vSub,
} from './macroMotifs';
import { hash1, MacroMeshBuilder } from './macroNativeFoodFolkCraft';
import {
  addBauble3D,
  addBat3D,
  addBunnyEars3D,
  addCandle3D,
  addCupidArrow3D,
  addDaisy3D,
  addEasterEgg3D,
  addFairyBulb3D,
  addGiftBox3D,
  addGothicCollar3D,
  addHeart3D,
  addHollyCluster3D,
  addMiniGhost3D,
  addPinecone3D,
  addPineTuft3D,
  addPotionVial3D,
  addPumpkin3D,
  addSpiderWeb3D,
  addRibbonBow3D,
  addRose3D,
  addSmoothTube,
  addSpringLeaf3D,
  addStar3D,
  addWitchHat3D,
} from './holidayMesh';

function fairPts(pts: V3[], passes: number): V3[] {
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

function upsampleCR(pts: V3[], subPerSeg: number): V3[] {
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
      const f2 = f * f, f3 = f2 * f;
      const c = (a: number, b: number, d: number, e: number) =>
        0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

function highestMotifPoint(motifs: MacroMotifs, viewY: V3): V3 {
  let bestPos: V3 = vAdd(motifs.center, vMul(viewY, motifs.radius * 0.72));
  let bestY = -Infinity;
  const check = (p: V3) => {
    const y = vDot(vSub(p, motifs.center), viewY);
    if (y > bestY) { bestY = y; bestPos = p; }
  };
  for (const h of motifs.helices) for (const s of h.spine) check(s.pos);
  for (const st of motifs.strands) for (const s of st.spine) check(s.pos);
  for (const lp of motifs.loops) for (const s of lp.spine) check(s.pos);
  for (const rl of motifs.rails) for (const s of rl.spine) check(s.pos);
  return bestPos;
}

/** Pick well-distributed hero decoration anchors across helices + outer loop crests across all chains! */
function pickProteinDecorAnchors(
  motifs: MacroMotifs,
  viewZ: V3,
  minDist: number,
  maxCount: number,
): { pos: V3; ent: number; idx: number }[] {
  const candidates: { pos: V3; ent: number; score: number }[] = [];
  for (const hx of motifs.helices) {
    const step = Math.max(1, Math.floor(hx.turns.length / 2));
    for (let ti = 0; ti < hx.turns.length; ti += step) {
      const t = hx.turns[ti];
      const pos = vAdd(t.caPos, vMul(t.radial, 1.35));
      const front = vDot(vNorm(vSub(pos, motifs.center)), viewZ);
      candidates.push({ pos, ent: hx.entityIdx, score: front + 0.35 });
    }
  }
  for (const lp of motifs.loops) {
    if (lp.length < 5 || lp.spine.length < 2) continue;
    const sp = lp.spine[Math.floor(lp.spine.length * 0.5)];
    const out = vNorm(vSub(sp.pos, motifs.center));
    const pos = vAdd(sp.pos, vMul(out, 0.95));
    const front = vDot(out, viewZ);
    candidates.push({ pos, ent: lp.entityIdx, score: front + 0.15 });
  }
  // Interleave candidates by entityIdx so multi-chain proteins (like 1TIM) decorate EVERY subunit evenly!
  const byEnt = new Map<number, typeof candidates>();
  for (const c of candidates) {
    if (!byEnt.has(c.ent)) byEnt.set(c.ent, []);
    byEnt.get(c.ent)!.push(c);
  }
  for (const arr of byEnt.values()) arr.sort((a, b) => b.score - a.score);
  const queues = [...byEnt.values()];
  const interleaved: typeof candidates = [];
  let qi = 0;
  let added = true;
  while (added) {
    added = false;
    for (const q of queues) {
      if (qi < q.length) { interleaved.push(q[qi]); added = true; }
    }
    qi++;
  }

  const chosen: { pos: V3; ent: number; idx: number }[] = [];
  for (const cand of interleaved) {
    if (chosen.length >= maxCount) break;
    if (chosen.some((p) => vLen(vSub(p.pos, cand.pos)) < minDist)) continue;
    chosen.push({ pos: cand.pos, ent: cand.ent, idx: chosen.length });
  }
  return chosen;
}

// =========================================================================
// 1. MACROMOLECULAR CHRISTMAS (`buildMacroChristmas`)
// =========================================================================
export function buildMacroChristmas(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const lodSc = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.18 : 1.0;
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // ---- PROTEINS: Lush Norway Spruce Garland Helices, Gold-Trimmed Crimson Velvet Beta Ribbons & Champagne-Gold Loops ----
  const turnStep = motifs.helices.length > 16 ? 2 : 1;
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, () => 1.08 * lodSc * artMul, 12, 0, b.nextPiece(), hx.entityIdx, {
      physFn: () => [0.16, 0.38, 0, 0],
    });
    for (let ti = 0; ti < hx.turns.length; ti += turnStep) {
      const t = hx.turns[ti];
      const sprayDir = vNorm(vAdd(vMul(t.radial, 0.65), vMul(t.axisDir, 0.75)));
      addPineTuft3D(b, vAdd(t.caPos, vMul(t.radial, 0.36)), sprayDir, t.radial, 2.35 * lodSc * artMul, hx.entityIdx, seed + hx.index * 31 + ti * 13);
    }
  }

  // Beta-strands: Silky 2-pass faired & subdivided Plush Crimson Velvet Ribbons with Woven Champagne-Gold Selvedge Trim (`ss = 5`)!
  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(st.spine.map((s) => s.pos), 2), 2);
    addSmoothTube(b, pts, (f) => 1.18 * lodSc * (0.86 + 0.18 * Math.sin(f * Math.PI)), 12, 5, b.nextPiece(), st.entityIdx, {
      elliptical: [1.72, 0.44],
    });
  }

  // Loops: Sleek Glossy Peppermint Candy-Cane Cords (`ss = 2`) & Brushed Champagne Gold (`ss = 3`) with Warm Edison Amber Fairy Bulbs!
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(lp.spine.map((s) => s.pos), 2), 1);
    const isCandy = lp.index % 2 === 0;
    addSmoothTube(b, pts, () => (isCandy ? 0.62 : 0.48) * lodSc, 10, isCandy ? 2 : 3, b.nextPiece(), lp.entityIdx);
    if (lp.length > 6) {
      const mp = pts[Math.floor(pts.length * 0.5)];
      const out = vNorm(vSub(mp, motifs.center));
      addFairyBulb3D(b, mp, vNorm(vAdd(out, vMul(viewY, 0.5))), 0.72 * lodSc * artMul, baseEnt);
    }
  }

  // Evenly distributed Heirloom Jewel Baubles, Layered Cedar Pinecones, 3D Tilted Gift Boxes & Holly Sprigs!
  if (motifs.hasProtein) {
    const orbR = Math.max(1.52, Math.min(2.35, motifs.radius * 0.070)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, orbR * 2.5, 20);
    for (const an of anchors) {
      const kind = an.idx % 5;
      if (kind === 0 || kind === 2) {
        addBauble3D(b, an.pos, viewY, orbR, ((an.idx * 0.27 + 0.08) % 1), baseEnt);
      } else if (kind === 1) {
        addPinecone3D(b, an.pos, viewY, orbR * 0.90, baseEnt, seed + an.idx * 19);
      } else if (kind === 3) {
        addGiftBox3D(b, an.pos, viewX, viewZ, viewY, orbR * 1.48, baseEnt, seed + an.idx * 29);
      } else {
        addHollyCluster3D(b, an.pos, viewX, viewY, viewZ, orbR * 0.86, baseEnt);
      }
    }
  }

  // ---- DNA & RNA: Lush Frosted Spruce Garland & Glossy Peppermint Candy-Cane Rails! ----
  // Double-strand DNA gets 1 candy-cane rail + 1 lush frosted spruce rail; single-strand RNA (tRNA) gets
  // a lush frosted spruce garland rail so it reads as an evergreen Christmas sculpture (never a pile of striped straws!).
  const singleStrandNA = motifs.rails.length === 1;
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    const isPineRail = singleStrandNA || ri % 2 === 1;
    addSmoothTube(b, smoothPts, () => (isPineRail ? 1.18 : 1.24) * lodSc * artMul, 14, isPineRail ? 0 : 2, b.nextPiece(), rail.entityIdx);
    const step = motifs.lod < 0.55 ? 7 : 4;
    for (let k = 2; k < smoothPts.length - 2; k += step) {
      const p = smoothPts[k];
      const tan = vNorm(vSub(smoothPts[Math.min(smoothPts.length - 1, k + 1)], smoothPts[Math.max(0, k - 1)]));
      const out = vNorm(vSub(p, motifs.center));
      if (isPineRail) {
        addPineTuft3D(b, p, tan, out, 2.35 * lodSc * artMul, rail.entityIdx, seed + ri * 41 + k * 7);
        if (singleStrandNA && k % (step * 3) === 2) {
          addFairyBulb3D(b, vAdd(p, vMul(out, 0.92 * lodSc)), vNorm(vAdd(out, vMul(viewY, 0.55))), 0.68 * lodSc * artMul, baseEnt);
        }
      } else if (k % (step * 2) === 2) {
        addFairyBulb3D(b, vAdd(p, vMul(out, 0.92 * lodSc)), vNorm(vAdd(out, vMul(viewY, 0.55))), 0.66 * lodSc * artMul, baseEnt);
      }
    }
  }
  const snapRail = (p: V3): V3 => {
    let bestD2 = 16.0, best = p;
    for (const rs of railSnaps) {
      const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
    }
    return best;
  };

  // Base-pair rungs: Spruce & Candy-Cane Rungs cradling Heirloom Jewel Baubles, Layered Cedar Pinecones & 3D Tilted Gifts!
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  const nucScale = Math.max(1.0, Math.min(1.5, motifs.radius / 22.0));
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.68, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      // On single-strand RNA (where the rail is spruce), weave festive candy-cane rungs into every 2nd stem pair!
      const rungSs = singleStrandNA && bi % 2 === 0 ? 2 : 0;
      addSmoothTube(b, [pA, bp.mid, pB], () => (rungSs === 2 ? 0.54 : 0.44) * tight, 10, rungSs, b.nextPiece(), baseEnt, { cap: false });
      if (rungSs === 0 && bi % (motifs.lod < 0.55 ? 2 : 1) === 0) {
        addPineTuft3D(b, vLerp(pA, bp.mid, 0.45), bp.dir, bp.normal, 1.95 * tight, baseEnt, seed + bi * 19);
        addPineTuft3D(b, vLerp(pB, bp.mid, 0.45), vMul(bp.dir, -1), bp.normal, 1.95 * tight, baseEnt, seed + bi * 37);
      }
      const orbR = Math.min(2.15, 1.54 * tight * nucScale * (artOn ? 1.12 : 1.0));
      const kind = bi % 4;
      if (kind === 0 || kind === 2) {
        addBauble3D(b, bp.mid, viewY, orbR, ((bi * 0.29 + 0.08) % 1), baseEnt);
      } else if (kind === 1) {
        addPinecone3D(b, bp.mid, viewY, orbR * 0.88, baseEnt, seed + bi * 23);
      } else {
        addGiftBox3D(b, bp.mid, viewX, viewZ, viewY, orbR * 1.42, baseEnt, seed + bi * 31);
      }
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.36 * tight, 7, 0, b.nextPiece(), baseEnt);
      const rSc = 1.18 * tight * nucScale * (artOn ? 1.12 : 1.0);
      if (bi % 3 === 0) {
        addBauble3D(b, bp.pB, viewY, rSc, ((bi * 0.31 + 0.14) % 1), baseEnt);
      } else if (bi % 3 === 1) {
        addHollyCluster3D(b, bp.pB, viewX, viewY, viewZ, rSc * 0.92, baseEnt);
      } else {
        addFairyBulb3D(b, bp.pB, viewY, rSc * 0.64, baseEnt);
      }
    }
  }

  // Crown the apex snugly with our 8-Pointed Beveled Moravian Champagne-Gold Star + Pleated Crimson Velvet Bow!
  const apex = highestMotifPoint(motifs, viewY);
  const starR = Math.max(2.8, Math.min(5.8, motifs.radius * 0.16)) * (artOn ? 1.14 : 1.0);
  addStar3D(b, vAdd(apex, vMul(viewY, starR * 1.02)), viewX, viewY, viewZ, starR, 3, baseEnt);
  addRibbonBow3D(b, vAdd(apex, vAdd(vMul(viewY, starR * 0.14), vMul(viewZ, 0.85))), viewX, viewY, viewZ, starR * 0.68, 5, baseEnt);

  return b.finish();
}

// =========================================================================
// 2. MACROMOLECULAR HALLOWEEN (`buildMacroHalloween`)
// =========================================================================
export function buildMacroHalloween(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const lodSc = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.18 : 1.0;
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // ---- PROTEINS: Forged Gothic Wrought-Iron Helices, Midnight-Velvet Beta Scrolls + Brass Collars ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, (f) => (1.08 + 0.10 * Math.sin(f * Math.PI * 5 + hx.index)) * lodSc, 12, 0, b.nextPiece(), hx.entityIdx, {
      physFn: () => [0.16, 0.4, 0, 0],
    });
    if (pts.length >= 2) {
      addGothicCollar3D(b, pts[0], vNorm(vSub(pts[1], pts[0])), 1.12 * lodSc, 0.24 * lodSc, hx.entityIdx);
    }
  }

  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(st.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, (f) => 1.16 * lodSc * (0.88 + 0.16 * Math.sin(f * Math.PI)), 12, 4, b.nextPiece(), st.entityIdx, {
      elliptical: [1.65, 0.48],
    });
    if (pts.length >= 2) {
      addGothicCollar3D(b, pts[pts.length - 1], vNorm(vSub(pts[pts.length - 1], pts[pts.length - 2])), 0.92 * lodSc, 0.20 * lodSc, st.entityIdx);
    }
  }

  // Authentic Radial Silver Spiderwebs tucked delicately across beta-sheet hollows!
  for (let si = 0; si < Math.min(3, motifs.sheets.length); si++) {
    const sh = motifs.sheets[si];
    addSpiderWeb3D(b, vAdd(sh.center, vMul(viewZ, 0.6 * lodSc)), viewX, viewY, Math.min(5.2, Math.max(2.6, motifs.radius * 0.15)), baseEnt, seed + si * 29);
  }

  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = fairPts(lp.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, () => 0.56 * lodSc, 8, 0, b.nextPiece(), lp.entityIdx);
    if (lp.length > 8 && lp.index % 2 === 0) {
      const mp = pts[Math.floor(pts.length * 0.5)];
      if (lp.index % 4 === 0) {
        addCandle3D(b, mp, viewY, 0.54 * lodSc * artMul, 1.55 * lodSc * artMul, baseEnt, seed + lp.index * 17);
      } else {
        addPotionVial3D(b, mp, viewY, 0.72 * lodSc * artMul, baseEnt, lp.index % 3 === 0);
      }
    }
  }

  // Hero 12-ribbed Heirloom Jack-o'-Lanterns + Cute Laika Mini-Ghosts & Melting Candles on Proteins!
  if (motifs.hasProtein) {
    const pR = Math.max(1.95, Math.min(2.75, motifs.radius * 0.088)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, pR * 2.6, 14);
    for (let ai = 0; ai < anchors.length; ai++) {
      const an = anchors[ai];
      if (ai % 4 === 3) {
        addMiniGhost3D(b, vAdd(an.pos, vMul(viewY, pR * 0.35)), viewX, viewY, viewZ, pR * 0.85, baseEnt, seed + ai * 23);
      } else if (ai % 4 === 2) {
        addCandle3D(b, an.pos, viewY, pR * 0.34, pR * 1.05, baseEnt, seed + ai * 19);
      } else {
        addPumpkin3D(b, an.pos, viewY, viewZ, pR, baseEnt, seed + ai * 31);
      }
    }
  }

  // ---- DNA & RNA: Forged Gothic Wrought-Iron Double-Helix Rails + Antique Brass Collars + Radial Spiderwebs ----
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    addSmoothTube(b, smoothPts, (f) => (1.16 + 0.08 * Math.sin(f * Math.PI * 8 + rail.index)) * lodSc, 12, 0, b.nextPiece(), rail.entityIdx, {
      physFn: () => [0.16, 0.45, 0, 0],
    });
    // Antique brass wrought-iron collars accenting the gothic double helix!
    const cStep = Math.max(8, Math.floor(smoothPts.length / 5));
    for (let k = cStep; k < smoothPts.length - 2; k += cStep) {
      addGothicCollar3D(b, smoothPts[k], vNorm(vSub(smoothPts[k + 1], smoothPts[k - 1])), 1.24 * lodSc, 0.24 * lodSc, rail.entityIdx);
    }
  }
  const snapRail = (p: V3): V3 => {
    let bestD2 = 16.0, best = p;
    for (const rs of railSnaps) {
      const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
    }
    return best;
  };

  // Base-pair rungs: forged gothic iron bars cradling Heirloom Jack-o'-Lanterns, Melting Beeswax Candles,
  // Corked Apothecary Potion Vials & Cute Mini-Ghosts (proportionately scaled for both B-DNA and large tRNA!)
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  const nucHeroScale = Math.max(1.0, Math.min(1.55, motifs.radius / 22.0));
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.68, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      addSmoothTube(b, [pA, bp.mid, pB], () => 0.42 * tight, 8, 0, b.nextPiece(), baseEnt, { cap: false });
      const kind = bi % 4;
      if (kind === 0 || kind === 2) {
        const pR = Math.min(2.35, 1.66 * tight * nucHeroScale * (artOn ? 1.14 : 1.0));
        addPumpkin3D(b, bp.mid, viewY, viewZ, pR, baseEnt, seed + bi * 29);
      } else if (kind === 1) {
        addCandle3D(b, vAdd(bp.mid, vMul(viewY, -0.62 * tight * nucHeroScale)), viewY, 0.58 * tight * nucHeroScale * artMul, 1.65 * tight * nucHeroScale * artMul, baseEnt, seed + bi * 13);
      } else {
        addPotionVial3D(b, bp.mid, viewY, 0.96 * tight * nucHeroScale * artMul, baseEnt, (bi % 8) < 4);
      }
      if (bi === Math.floor(motifs.basePairs.length * 0.28) || bi === Math.floor(motifs.basePairs.length * 0.72)) {
        addSpiderWeb3D(b, vAdd(bp.mid, vMul(viewZ, -0.8)), viewX, viewY, 3.6 * tight * nucHeroScale, baseEnt, seed + bi * 41);
      }
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.34 * tight, 6, 0, b.nextPiece(), baseEnt);
      if (bi % 3 === 0) {
        addCandle3D(b, bp.pB, viewY, 0.48 * tight * nucHeroScale * artMul, 1.32 * tight * nucHeroScale * artMul, baseEnt, seed + bi * 17);
      } else if (bi % 3 === 1) {
        addPotionVial3D(b, bp.pB, viewY, 0.80 * tight * nucHeroScale * artMul, baseEnt, bi % 2 === 0);
      } else {
        addMiniGhost3D(b, vAdd(bp.pB, vMul(viewY, 0.45 * tight * nucHeroScale)), viewX, viewY, viewZ, 1.08 * tight * nucHeroScale * artMul, baseEnt, seed + bi * 23);
      }
    }
  }

  // Buckled Midnight-Velvet Witch's Hat SEATED SNUGLY on the apex of the biomolecule (ZERO floating gap!)
  const apex = highestMotifPoint(motifs, viewY);
  const hatScale = Math.max(2.8, Math.min(5.8, motifs.radius * 0.16)) * (artOn ? 1.14 : 1.0);
  const hatPos = vAdd(apex, vMul(viewY, 0.12 * lodSc));
  addWitchHat3D(b, hatPos, viewX, viewZ, viewY, hatScale, baseEnt);

  // 2-4 Sculpted Anatomical 3D Bats flying organically at varied heights, scales & banking tilts (zero hat collision!)
  const nBats = artOn ? 4 : 3;
  const batSpan = Math.max(4.0, Math.min(8.2, motifs.radius * 0.24));
  const batSpots: [number, number, number, number][] = [
    [-0.86, 0.70, 0.24, 1.08],
    [ 0.88, 0.54, -0.32, 0.88],
    [-0.22, 0.94, 0.14, 0.96],
    [ 0.38, 0.86, -0.22, 0.82],
  ];
  for (let k = 0; k < Math.min(nBats, batSpots.length); k++) {
    const [fx, fy, tilt, sc] = batSpots[k];
    let batPos = vAdd(
      motifs.center,
      vAdd(vMul(viewX, fx * motifs.radius), vAdd(vMul(viewY, fy * motifs.radius), vMul(viewZ, (k % 2 === 0 ? 0.22 : -0.14) * motifs.radius))),
    );
    if (vLen(vSub(batPos, hatPos)) < hatScale * 2.3) {
      batPos = vAdd(batPos, vAdd(vMul(viewX, fx > 0 ? -hatScale * 2.4 : hatScale * 2.4), vMul(viewY, hatScale * 1.2)));
    }
    const bRight = vNorm(vAdd(vMul(viewX, Math.cos(tilt)), vMul(viewY, Math.sin(tilt))));
    const bUp = vNorm(vAdd(vMul(viewX, -Math.sin(tilt)), vMul(viewY, Math.cos(tilt))));
    addBat3D(b, batPos, bRight, bUp, viewZ, batSpan * sc, baseEnt);
  }

  return b.finish();
}

// =========================================================================
// 3. MACROMOLECULAR VALENTINE (`buildMacroValentine`)
// =========================================================================
export function buildMacroValentine(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const lodSc = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.18 : 1.0;
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // ---- PROTEINS ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, () => 1.16 * lodSc, 12, 0, b.nextPiece(), hx.entityIdx, {
      elliptical: [1.35, 0.64],
    });
  }

  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const pts = fairPts(st.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, (f) => 1.10 * lodSc * (0.88 + 0.16 * Math.sin(f * Math.PI)), 10, 0, b.nextPiece(), st.entityIdx, {
      elliptical: [1.65, 0.46],
      hints: st.spine.map((s) => s.binormal),
    });
    addSmoothTube(b, pts, () => 0.36 * lodSc, 7, 3, b.nextPiece(), baseEnt, { cap: false });
  }

  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = fairPts(lp.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, () => 0.46 * lodSc, 7, 3, b.nextPiece(), baseEnt);
    const step = Math.max(2, Math.round(pts.length / Math.max(2, Math.round(lp.length / 5.5))));
    for (let k = step; k < pts.length - 1; k += step) {
      const vs = b.P.length / 3;
      b.addSphere(pts[k], 0.68 * lodSc * artMul, 7, 10, 5, b.nextPiece(), baseEnt);
      for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.85;
    }
  }

  // Evenly distributed Plush 3D Ruby Hearts & Velvet Crimson Roses across EVERY chain & outer loops!
  if (motifs.hasProtein) {
    const sc = Math.max(1.65, Math.min(2.45, motifs.radius * 0.074)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, sc * 2.2, 22);
    for (const an of anchors) {
      if (an.idx % 3 !== 2) {
        addHeart3D(b, an.pos, viewX, viewY, viewZ, sc, baseEnt);
      } else {
        addRose3D(b, an.pos, viewX, viewY, viewZ, sc * 0.96, baseEnt, seed + an.idx * 17);
      }
    }
  }

  // ---- DNA & RNA ----
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    const railSS = ri % 2 === 0 ? 0 : 3;
    addSmoothTube(b, smoothPts, () => 1.18 * lodSc * artMul, 14, railSS, b.nextPiece(), rail.entityIdx);
    for (const endP of [smoothPts[0], smoothPts[smoothPts.length - 1]]) {
      const vs = b.P.length / 3;
      b.addSphere(endP, 1.38 * lodSc, 8, 12, 5, b.nextPiece(), baseEnt);
      for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = 0.85;
    }
  }
  const snapRail = (p: V3): V3 => {
    let bestD2 = 16.0, best = p;
    for (const rs of railSnaps) {
      const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
    }
    return best;
  };

  // Base-pair rungs: smooth rose-gold stems cradling Plump Plush Ruby Hearts & Velvet Crimson Roses!
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.66, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      addSmoothTube(b, [pA, bp.mid, pB], () => 0.36 * tight, 8, 3, b.nextPiece(), baseEnt, { cap: false });
      const sc = Math.min(1.75, 1.66 * tight * (artOn ? 1.14 : 1.0));
      if (bi % 3 !== 2) {
        addHeart3D(b, bp.mid, viewX, viewY, viewZ, sc, baseEnt);
      } else {
        addRose3D(b, bp.mid, viewX, viewY, viewZ, sc * 0.94, baseEnt, seed + bi * 23);
      }
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.32 * tight, 6, 3, b.nextPiece(), baseEnt);
      if (bi % 2 === 0) {
        addHeart3D(b, bp.pB, viewX, viewY, viewZ, 1.18 * tight * artMul, baseEnt);
      } else {
        b.addSphere(bp.pB, 0.92 * tight * artMul, 8, 12, 4, b.nextPiece(), baseEnt);
      }
    }
  }

  // Signature Rose-Gold Cupid's Arrow with sculpted mini-heart arrowhead!
  const arrowDir = vNorm(vAdd(vMul(viewX, 0.82), vMul(viewY, 0.56)));
  const span = motifs.radius * 1.10;
  const aStart = vAdd(motifs.center, vAdd(vMul(arrowDir, -span), vMul(viewZ, -1.2)));
  const aEnd = vAdd(motifs.center, vAdd(vMul(arrowDir, span), vMul(viewZ, 1.8)));
  addCupidArrow3D(b, aStart, aEnd, viewZ, Math.max(0.32, Math.min(0.68, motifs.radius * 0.016)), baseEnt);

  return b.finish();
}

// =========================================================================
// 4. MACROMOLECULAR EASTER (`buildMacroEaster`)
// =========================================================================
export function buildMacroEaster(
  motifs: MacroMotifs,
  seed: number,
  frameAxes: [V3, V3, V3],
  artOn: boolean,
): MeshData {
  const b = new MacroMeshBuilder();
  const [viewX, viewY, viewZ] = frameAxes;
  const lodSc = Math.max(0.76, Math.min(1.0, 0.72 + 0.28 * motifs.lod));
  const artMul = artOn ? 1.18 : 1.0;
  const baseEnt = motifs.helices[0]?.entityIdx ?? motifs.strands[0]?.entityIdx ?? motifs.rails[0]?.entityIdx ?? 0;

  // ---- PROTEINS ----
  // Alpha-helices: silky 16-sided pastel satin ribbons (`ss = 5`, cycling mint/lilac/blossom/buttercup!)
  // accented with a delicate champagne-ivory silk-lace edge cord (`ss = 0`) & curved 3D spring sprout leaves!
  for (let hi = 0; hi < motifs.helices.length; hi++) {
    const hx = motifs.helices[hi];
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    const tone = ((hi % 4) * 0.25 + 0.12);
    addSmoothTube(b, pts, (f) => 1.04 * lodSc * (0.90 + 0.14 * Math.sin(f * Math.PI)), 16, 5, b.nextPiece(), hx.entityIdx, {
      elliptical: [1.38, 0.62],
      acrossFn: () => tone,
    });
    // Delicate champagne-ivory pearl silk-lace piping running cleanly along the outer crest
    const cordPts = pts.map((p, k) => {
      const out = vNorm(vSub(p, motifs.center));
      return vAdd(p, vMul(out, 0.62 * lodSc * (0.85 + 0.25 * Math.sin(k * 0.7))));
    });
    addSmoothTube(b, cordPts, () => 0.24 * lodSc, 10, 0, b.nextPiece(), baseEnt, { cap: false });
    // Sculpted 3D spring sprout leaf pairs on outer helices
    if (pts.length >= 4 && hi % 2 === 0) {
      const midIdx = Math.floor(pts.length * 0.5);
      const mp = pts[midIdx];
      const out = vNorm(vSub(mp, motifs.center));
      const tang = vNorm(vSub(pts[Math.min(pts.length - 1, midIdx + 1)], pts[Math.max(0, midIdx - 1)]));
      addSpringLeaf3D(b, vAdd(mp, vMul(out, 0.55 * lodSc)), vNorm(vAdd(out, vMul(tang, 0.55))), viewZ, 1.95 * lodSc * artMul, 0.85 * lodSc, baseEnt);
    }
  }

  // Beta-strands: sculpted wide 16-sided glossy pastel satin bands (`ss = 5`) + ivory silk-lace spine cord (`ss = 0`)
  for (let si = 0; si < motifs.strands.length; si++) {
    const st = motifs.strands[si];
    if (st.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(st.spine.map((s) => s.pos), 1), 1);
    const tone = (((si + 1) % 4) * 0.25 + 0.12);
    addSmoothTube(b, pts, (f) => 1.06 * lodSc * (0.88 + 0.16 * Math.sin(f * Math.PI)), 14, 5, b.nextPiece(), st.entityIdx, {
      elliptical: [1.62, 0.44],
      hints: st.spine.map((s) => s.binormal),
      acrossFn: () => tone,
    });
    addSmoothTube(b, pts, () => 0.26 * lodSc, 10, 0, b.nextPiece(), baseEnt, { cap: false });
  }

  // Loops: smooth 12-sided sunlit spring-meadow vine stems (`ss = 2`) with curved 3D spring leaves & cupped 10-petal daisies!
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = fairPts(lp.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, () => 0.54 * lodSc, 12, 2, b.nextPiece(), lp.entityIdx);
    if (lp.length > 5 && pts.length >= 3) {
      const mp = pts[Math.floor(pts.length * 0.5)];
      const out = vNorm(vSub(mp, motifs.center));
      addDaisy3D(b, vAdd(mp, vMul(viewZ, 0.50)), viewX, viewY, viewZ, 1.65 * lodSc * artMul, (lp.index % 3) * 0.28 + 0.1, baseEnt);
      addSpringLeaf3D(b, mp, vNorm(vAdd(out, vMul(viewY, 0.45))), viewZ, 1.55 * lodSc, 0.68 * lodSc, baseEnt);
    }
  }

  // Evenly distributed Faberge-Smooth Hand-Painted Pastel Kraslice Easter Eggs across EVERY chain!
  if (motifs.hasProtein) {
    const eggR = Math.max(2.05, Math.min(3.05, motifs.radius * 0.092)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, eggR * 2.05, 22);
    for (const an of anchors) {
      const tilt = (hash1(an.idx * 31 + seed) - 0.5) * 0.42;
      const up = vNorm(vAdd(vMul(viewY, Math.cos(tilt)), vMul(viewX, Math.sin(tilt))));
      addEasterEgg3D(b, an.pos, up, eggR, ((an.idx * 0.20 + 0.06) % 1), baseEnt);
    }
  }

  // ---- DNA & RNA ----
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (let ri = 0; ri < motifs.rails.length; ri++) {
    const rail = motifs.rails[ri];
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    // Silky 18-sided pastel spring satin ribbon rail (`ss = 5`, alternating mint/lilac per strand — ZERO muddy brown!)
    const railTone = ri % 2 === 0 ? 0.12 : 0.38;
    addSmoothTube(b, smoothPts, () => 1.12 * lodSc * artMul, 18, 5, b.nextPiece(), rail.entityIdx, {
      acrossFn: () => railTone,
    });
    // Delicate sunlit spring-meadow vine tendril (`ss = 2`) gently entwining the pastel ribbon
    const vinePts = smoothPts.map((p, k) => {
      const out = vNorm(vSub(p, motifs.center));
      const ang = k * 0.65 + ri * Math.PI;
      return vAdd(p, vAdd(vMul(out, 0.78 * lodSc * Math.cos(ang)), vMul(viewY, 0.48 * lodSc * Math.sin(ang))));
    });
    addSmoothTube(b, vinePts, () => 0.26 * lodSc, 10, 2, b.nextPiece(), baseEnt, { cap: false });
    const step = motifs.lod < 0.55 ? 9 : 6;
    for (let k = 2; k < smoothPts.length - 2; k += step) {
      const p = smoothPts[k];
      const out = vNorm(vSub(p, motifs.center));
      addDaisy3D(b, vAdd(p, vMul(out, 1.18 * lodSc)), viewX, viewY, viewZ, 1.28 * lodSc * artMul, (k % 3) * 0.28 + 0.1, baseEnt);
      addSpringLeaf3D(b, vAdd(p, vMul(out, 0.65 * lodSc)), vNorm(vAdd(out, vMul(viewY, 0.5))), viewZ, 1.45 * lodSc, 0.62 * lodSc, baseEnt);
    }
  }
  const snapRail = (p: V3): V3 => {
    let bestD2 = 16.0, best = p;
    for (const rs of railSnaps) {
      const d2 = (rs.raw[0] - p[0]) ** 2 + (rs.raw[1] - p[1]) ** 2 + (rs.raw[2] - p[2]) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = rs.smooth; }
    }
    return best;
  };

  // Base-pair rungs: slender champagne-ivory silk-lace ties (`ss = 0`) cradling plump 18x24 Hand-Painted Pastel Easter Eggs (`ss = 1`)!
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.66, bp.length / 13.5)) * lodSc;
    const tilt = (hash1(bi * 29 + seed) - 0.5) * 0.34;
    const up = vNorm(vAdd(vMul(viewY, Math.cos(tilt)), vMul(viewX, Math.sin(tilt))));
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      addSmoothTube(b, [pA, bp.mid, pB], () => 0.34 * tight, 12, 0, b.nextPiece(), baseEnt, { cap: false });
      const eggR = Math.min(1.68, 1.60 * tight * (artOn ? 1.14 : 1.0));
      addEasterEgg3D(b, bp.mid, up, eggR, ((bi * 0.20 + 0.08) % 1), baseEnt);
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.30 * tight, 10, 0, b.nextPiece(), baseEnt);
      addEasterEgg3D(b, bp.pB, up, 1.16 * tight * artMul, ((bi * 0.20 + 0.14) % 1), baseEnt);
    }
  }

  // Playful pair of velvety 16-sided 3D Plush Bunny Ears + Pastel Satin Bow crowning the biomolecule (`baseEnt` -> pure snow-white & pink!)
  const apex = highestMotifPoint(motifs, viewY);
  const earH = Math.max(4.0, Math.min(8.6, motifs.radius * 0.25)) * (artOn ? 1.15 : 1.0);
  addBunnyEars3D(b, vAdd(apex, vMul(viewY, 0.45)), viewX, viewY, viewZ, earH, baseEnt);
  addRibbonBow3D(b, vAdd(apex, vAdd(vMul(viewY, 0.65), vMul(viewZ, 0.95))), viewX, viewY, viewZ, earH * 0.36, 5, baseEnt);

  return b.finish();
}
