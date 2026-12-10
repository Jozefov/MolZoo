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
  addCupidArrow3D,
  addDaisy3D,
  addEasterEgg3D,
  addHeart3D,
  addPineTuft3D,
  addPumpkin3D,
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

  // ---- PROTEINS ----
  // Alpha-helices: Lush Evergreen Pine-Garland Spirals (`ss = 0`) bristling with 3D pine-needle clusters!
  const turnStep = motifs.helices.length > 16 ? 2 : 1;
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, () => 1.12 * lodSc * artMul, 10, 0, b.nextPiece(), hx.entityIdx, {
      physFn: () => [0.16, 0.45, 0, 0],
    });
    for (let ti = 0; ti < hx.turns.length; ti += turnStep) {
      const t = hx.turns[ti];
      addPineTuft3D(b, vAdd(t.caPos, vMul(t.radial, 0.55)), t.radial, t.axisDir, 1.85 * lodSc * artMul, hx.entityIdx, seed + hx.index * 31 + ti * 13);
    }
  }

  // Beta-strands: Crisp Barber-Pole Peppermint Candy-Cane Ribbons (`ss = 2`) with rounded caps!
  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const pts = fairPts(st.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, (f) => 1.08 * lodSc * (0.88 + 0.16 * Math.sin(f * Math.PI)), 10, 2, b.nextPiece(), st.entityIdx, {
      elliptical: [1.65, 0.48],
      hints: st.spine.map((s) => s.binormal),
    });
  }

  // Loops: Brushed Golden Tinsel Cord (`ss = 3`) studded with warm glowing fairy lights (`ss = 4`)!
  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = fairPts(lp.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, () => 0.48 * lodSc, 7, 3, b.nextPiece(), lp.entityIdx);
    const step = Math.max(2, Math.round(pts.length / Math.max(2, Math.round(lp.length / 6.0))));
    for (let k = step; k < pts.length - 1; k += step) {
      b.addSphere(pts[k], 0.62 * lodSc * artMul, 7, 10, 4, b.nextPiece(), baseEnt);
    }
  }

  // Evenly distributed Hand-Blown Glass Ornaments across helices & outer loops (ensures 1UBQ & both halves of 1TIM sparkle!)
  if (motifs.hasProtein) {
    const orbR = Math.max(1.38, Math.min(2.15, motifs.radius * 0.062)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, orbR * 2.4, 22);
    for (const an of anchors) {
      if (an.idx % 3 !== 2) {
        addBauble3D(b, an.pos, viewY, orbR, ((an.idx * 0.29 + 0.06) % 1), baseEnt);
      } else {
        b.addSphere(an.pos, orbR * 0.52, 7, 10, 4, b.nextPiece(), baseEnt);
      }
    }
  }

  // ---- DNA & RNA ----
  // Silky Faired Peppermint Candy-Cane Double-Helix Rails (`ss = 2`, crisp barber-pole swirl + rounded dome caps!)
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (const rail of motifs.rails) {
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    addSmoothTube(b, smoothPts, () => 1.24 * lodSc * artMul, 14, 2, b.nextPiece(), rail.entityIdx);
    const step = motifs.lod < 0.55 ? 8 : 5;
    for (let k = 2; k < smoothPts.length - 2; k += step) {
      const p = smoothPts[k];
      const out = vNorm(vSub(p, motifs.center));
      b.addSphere(vAdd(p, vMul(out, 1.15 * lodSc)), 0.56 * lodSc * artMul, 6, 8, 4, b.nextPiece(), baseEnt);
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

  // Base-pair rungs: Lush Evergreen Pine-Bough Wreath Rungs (`ss = 0`, smooth rounded boughs!) cradling glossy Glass Baubles (`ss = 1`)!
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.68, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      addSmoothTube(b, [pA, bp.mid, pB], () => 0.42 * tight, 8, 0, b.nextPiece(), baseEnt, { cap: false });
      if (bi % (motifs.lod < 0.55 ? 2 : 1) === 0) {
        addPineTuft3D(b, vLerp(pA, bp.mid, 0.50), bp.dir, bp.normal, 1.55 * tight, baseEnt, seed + bi * 19);
        addPineTuft3D(b, vLerp(pB, bp.mid, 0.50), vMul(bp.dir, -1), bp.normal, 1.55 * tight, baseEnt, seed + bi * 37);
      }
      const orbR = Math.min(1.56, 1.48 * tight * (artOn ? 1.12 : 1.0));
      addBauble3D(b, bp.mid, viewY, orbR, ((bi * 0.29 + 0.06) % 1), baseEnt);
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.36 * tight, 7, 0, b.nextPiece(), baseEnt);
      addBauble3D(b, bp.pB, viewY, 1.12 * tight * (artOn ? 1.12 : 1.0), ((bi * 0.31 + 0.14) % 1), baseEnt);
    }
  }

  // Crown the highest point with a gleaming 18k Golden Bethlehem Star + Crimson Velvet Bow (`baseEnt` -> pure gold!)
  const apex = highestMotifPoint(motifs, viewY);
  const starR = Math.max(2.5, Math.min(5.4, motifs.radius * 0.15)) * (artOn ? 1.15 : 1.0);
  addStar3D(b, vAdd(apex, vMul(viewY, starR * 1.15)), viewX, viewY, viewZ, starR, 3, baseEnt);
  addRibbonBow3D(b, vAdd(apex, vAdd(vMul(viewY, starR * 0.20), vMul(viewZ, 0.9))), viewX, viewY, viewZ, starR * 0.72, 5, baseEnt);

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

  // ---- PROTEINS ----
  for (const hx of motifs.helices) {
    if (hx.spine.length < 2) continue;
    const pts = upsampleCR(fairPts(hx.spine.map((s) => s.pos), 1), 2);
    addSmoothTube(b, pts, (f) => (1.06 + 0.14 * Math.sin(f * Math.PI * 5 + hx.index)) * lodSc, 10, 0, b.nextPiece(), hx.entityIdx, {
      physFn: () => [0.22, 0.4, 0, 0],
    });
  }

  for (const st of motifs.strands) {
    if (st.spine.length < 2) continue;
    const pts = fairPts(st.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, (f) => 1.10 * lodSc * (0.86 + 0.18 * Math.sin(f * Math.PI)), 10, 4, b.nextPiece(), st.entityIdx, {
      elliptical: [1.68, 0.44],
      hints: st.spine.map((s) => s.binormal),
    });
  }

  for (const sh of motifs.sheets) {
    for (let i = 0; i < sh.strands.length - 1; i++) {
      const sA = sh.strands[i].spine;
      const sB = sh.strands[i + 1].spine;
      for (const frac of [0.25, 0.52, 0.78]) {
        const pA = sA[Math.min(sA.length - 1, Math.floor(sA.length * frac))].pos;
        const pB = sB[Math.min(sB.length - 1, Math.floor(sB.length * frac))].pos;
        if (vLen(vSub(pB, pA)) < 9.0) {
          const sag = vAdd(vLerp(pA, pB, 0.5), vMul(viewY, -0.45));
          addSmoothTube(b, [pA, sag, pB], () => 0.12 * lodSc, 5, 5, b.nextPiece(), baseEnt, { cap: false });
        }
      }
    }
  }

  for (const lp of motifs.loops) {
    if (lp.spine.length < 2) continue;
    const pts = fairPts(lp.spine.map((s) => s.pos), 1);
    addSmoothTube(b, pts, () => 0.54 * lodSc, 7, 0, b.nextPiece(), lp.entityIdx);
    if (lp.length > 7) {
      const mp = pts[Math.floor(pts.length * 0.5)];
      const vs = b.P.length / 3;
      b.addSphere(mp, 0.84 * lodSc * artMul, 7, 10, 6, b.nextPiece(), baseEnt);
      for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = lp.index % 2 === 0 ? 0.15 : 0.85;
    }
  }

  // Evenly distributed Glowing 3D Jack-o'-Lanterns across helices & outer loops on EVERY chain!
  if (motifs.hasProtein) {
    const pR = Math.max(1.85, Math.min(2.65, motifs.radius * 0.082)) * lodSc * artMul;
    const anchors = pickProteinDecorAnchors(motifs, viewZ, pR * 2.5, 16);
    for (const an of anchors) {
      addPumpkin3D(b, an.pos, viewY, viewZ, pR, baseEnt);
    }
  }

  // ---- DNA & RNA ----
  const railSnaps: { raw: V3; smooth: V3 }[] = [];
  for (const rail of motifs.rails) {
    if (rail.spine.length < 2) continue;
    const rawPts = rail.spine.map((s) => s.pos);
    const faired = fairPts(rawPts, 2);
    for (let i = 0; i < rawPts.length; i++) railSnaps.push({ raw: rawPts[i], smooth: faired[i] });
    const smoothPts = upsampleCR(faired, motifs.lod < 0.5 ? 1 : 2);
    addSmoothTube(b, smoothPts, (f) => (1.16 + 0.12 * Math.sin(f * Math.PI * 8 + rail.index)) * lodSc, 12, 0, b.nextPiece(), rail.entityIdx, {
      physFn: () => [0.22, 0.45, 0, 0],
    });
    const step = motifs.lod < 0.55 ? 10 : 6;
    for (let k = 0; k < smoothPts.length - step; k += step) {
      const pA = smoothPts[k], pB = smoothPts[k + step];
      if (vLen(vSub(pB, pA)) < 14) {
        const sag = vAdd(vLerp(pA, pB, 0.5), vMul(viewY, -0.55));
        addSmoothTube(b, [pA, sag, pB], () => 0.11 * lodSc, 5, 5, b.nextPiece(), baseEnt, { cap: false });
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

  // Base-pair rungs: smooth gnarled deadwood stems cradling plump Glowing Jack-o'-Lanterns & Cauldron Orbs!
  const bpStep = motifs.basePairs.length > 180 ? 2 : 1;
  for (let bi = 0; bi < motifs.basePairs.length; bi += bpStep) {
    const bp = motifs.basePairs[bi];
    const pA = snapRail(bp.pA);
    const tight = Math.min(1.0, Math.max(0.66, bp.length / 13.5)) * lodSc;
    if (bp.isPaired) {
      const pB = snapRail(bp.pB);
      addSmoothTube(b, [pA, bp.mid, pB], () => 0.40 * tight, 8, 0, b.nextPiece(), baseEnt, { cap: false });
      if (bi % 2 === 0) {
        const pR = Math.min(1.62, 1.54 * tight * (artOn ? 1.14 : 1.0));
        addPumpkin3D(b, bp.mid, viewY, viewZ, pR, baseEnt);
      } else {
        const vs = b.P.length / 3;
        b.addSphere(bp.mid, Math.min(1.24, 1.16 * tight * artMul), 8, 12, 6, b.nextPiece(), baseEnt);
        for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = (bi % 4 === 1) ? 0.15 : 0.85;
      }
    } else {
      addSmoothTube(b, [pA, bp.pB], () => 0.34 * tight, 6, 0, b.nextPiece(), baseEnt);
      const vs = b.P.length / 3;
      b.addSphere(bp.pB, 0.94 * tight * artMul, 7, 10, 6, b.nextPiece(), baseEnt);
      for (let v = vs; v < b.P.length / 3; v++) b.SU[4 * v + 2] = bi % 2 === 0 ? 0.15 : 0.85;
    }
  }

  // Jaunty Crooked Witch's Hat crowning the top of the biomolecule!
  const apex = highestMotifPoint(motifs, viewY);
  const hatScale = Math.max(2.6, Math.min(5.5, motifs.radius * 0.15)) * (artOn ? 1.15 : 1.0);
  addWitchHat3D(b, vAdd(apex, vMul(viewY, hatScale * 0.38)), viewX, viewZ, viewY, hatScale, baseEnt);

  // 3-5 sculpted 3D Swooping Halloween Bats cleanly spaced inside the upper moonlit arc (ZERO edge clipping!)
  const nBats = artOn ? 5 : 3;
  const batSpan = Math.max(3.4, Math.min(7.2, motifs.radius * 0.22));
  for (let k = 0; k < nBats; k++) {
    const frac = k / Math.max(1, nBats - 1);
    const ang = 0.42 + frac * (Math.PI - 0.84);
    const dist = motifs.radius * (0.94 + 0.08 * (k % 2));
    const bx = Math.cos(ang) * dist * 1.04;
    const by = Math.sin(ang) * dist * 0.90 + motifs.radius * 0.10;
    const bz = (hash1(k * 43 + seed) - 0.5) * motifs.radius * 0.22;
    const batPos = vAdd(motifs.center, vAdd(vMul(viewX, bx), vAdd(vMul(viewY, by), vMul(viewZ, bz))));
    const tilt = (0.5 - frac) * 0.45;
    const bRight = vNorm(vAdd(vMul(viewX, Math.cos(tilt)), vMul(viewY, Math.sin(tilt))));
    const bUp = vNorm(vAdd(vMul(viewX, -Math.sin(tilt)), vMul(viewY, Math.cos(tilt))));
    addBat3D(b, batPos, bRight, bUp, viewZ, batSpan * (0.86 + 0.18 * (k % 2)), baseEnt);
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
