/**
 * True Folded Origami Geometry Engine for Small Molecules.
 *
 * Replaces disconnected geometric chunks with ONE unified, physically folded Japanese kami
 * paper sculpture:
 *   1. Continuous accordion / V-pleated folded paper ribbons along molecular flow trails,
 *      with deliberate angular zig-zag fold vertices (no round tubes!), sharp raised mountain
 *      spines, and double-sided paper (colored front face `faceY=+1`, crisp white reverse `faceY=-1`).
 *   2. Pleated star-pinwheel origami rosettes filling every molecular ring (alternating
 *      mountain & valley radial triangular pleats).
 *   3. Multi-facet folded origami crane wings & turned-back collar lapels anchored directly
 *      to heteroatoms and terminal branches so glimpses of the crisp white underside fold back
 *      over the dyed paper — unmistakably reading as real folded paper!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface OrigamiOptions {
  /** Base ribbon half-width in Å (default 0.62). */
  width?: number;
  /** Depth of the V-pleat / accordion mountain spine in Å (default 0.24). */
  pleatDepth?: number;
  /** Scale of folded crane wings & corner lapels (default 1.0). */
  wingScale?: number;
  /** Back-sheet offset in proxy units to prevent depth-buffer z-fighting on scaled macromolecules (default 0.008). */
  backOffset?: number;
  /** Include hydrogens (default false for clean folded architecture). */
  showHydrogens?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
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

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Back-sheet offset so front crease vertices stay 100% watertight with zero white hairline cracks! */
const PAPER_BACK_OFFSET = 0.008;

export function buildOrigamiMesh(mol: Molecule, options: OrigamiOptions = {}): MeshData {
  const width0 = options.width ?? 0.62;
  const pleat0 = options.pleatDepth ?? 0.24;
  const wingScale = options.wingScale ?? 1.0;
  const backOffsetDist = options.backOffset ?? PAPER_BACK_OFFSET;
  const seed = options.seed ?? 11;
  const viewX: V = options.frameAxes?.[0] ?? [1, 0, 0];
  const viewY: V = options.frameAxes?.[1] ?? [0, 1, 0];
  const viewZ: V = options.frameAxes?.[2] ?? [0, 0, 1];

  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;

  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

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

  let nextFacet = 1;

  /**
   * Emit one razor-crisp flat paper triangle (and automatically its crisp white reverse side)
   * with unique facet IDs for hairline fold-crease rendering.
   */
  const emitPaperTri = (
    a: V,
    b: V,
    c: V,
    opts: {
      t: number;
      u: number;
      across: number;
      ss: number;
      comp: number;
      atomIdx: number;
      cpk: readonly [number, number, number];
      zNorm: number;
      pieceId: number;
      uRun: number;
      ctr: V;
      tan: V;
      flipColorSide?: boolean;
      doubleSided?: boolean;
    },
  ) => {
    const e1 = sub(b, a);
    const e2 = sub(c, a);
    const cr = cross(e1, e2);
    const area2 = len(cr);
    if (area2 < 1e-6) return;
    const fn = mul(cr, 1 / area2);
    const frontSign = opts.flipColorSide ? -1 : 1;

    const pushSide = (v0: V, v1: V, v2: V, normal: V, faceY: number, facetId: number) => {
      const base = P.length / 3;
      const verts: V[] = [v0, v1, v2];
      for (let k = 0; k < 3; k++) {
        const p = verts[k];
        P.push(p[0], p[1], p[2]);
        N.push(normal[0], normal[1], normal[2]);
        SU.push(opts.t, opts.u, opts.across, opts.ss);
        IN.push(opts.comp, opts.atomIdx, faceY, facetId);
        TG.push(opts.tan[0], opts.tan[1], opts.tan[2]);
        PH.push(p[0] * 1.6, p[1] * 1.6, p[2] * 1.6, opts.across);
        EL.push(opts.cpk[0], opts.cpk[1], opts.cpk[2], opts.zNorm);
        RN.push(opts.uRun, opts.pieceId);
        CT.push(opts.ctr[0], opts.ctr[1], opts.ctr[2]);
      }
      IDX.push(base, base + 1, base + 2);
    };

    const backOff = mul(fn, backOffsetDist);
    const fId = nextFacet++;
    // Front paper face uses exact shared crease vertices (zero gap/crack at mountain & valley folds!)
    pushSide(a, b, c, fn, frontSign, fId);

    if (opts.doubleSided !== false) {
      const bId = nextFacet++;
      const negN = mul(fn, -1);
      pushSide(sub(a, backOff), sub(c, backOff), sub(b, backOff), negN, -frontSign, bId);
    }
  };

  /** Emit a crisp paper quad split cleanly along its shorter/diagonal crease. */
  const emitPaperQuad = (
    p00: V,
    p10: V,
    p11: V,
    p01: V,
    opts: Parameters<typeof emitPaperTri>[3],
    diagFlip = false,
  ) => {
    if (!diagFlip) {
      emitPaperTri(p00, p10, p11, opts);
      emitPaperTri(p00, p11, p01, opts);
    } else {
      emitPaperTri(p00, p10, p01, opts);
      emitPaperTri(p10, p11, p01, opts);
    }
  };

  const trails = extractFlowTrails(mol, visible);
  let pieceCounter = 1;

  // =========================================================================
  // 1. CONTINUOUS V-PLEATED / ACCORDION FOLDED ORIGAMI RIBBONS ALONG TRAILS
  // =========================================================================
  trails.forEach((trail, trailIdx) => {
    const pieceId = pieceCounter++;
    const comp = trail.componentIndex;
    const tBase = comp * 10 + trailIdx * 12;

    if (trail.atoms.length === 1) {
      // Isolated atom -> folded origami diamond star
      const atom = mol.atoms[trail.atoms[0]];
      const c = posOf(atom.index);
      const r = width0 * 1.15;
      const apexF = add(c, mul(viewZ, pleat0 * 1.4));
      const apexB = sub(c, mul(viewZ, pleat0 * 1.4));
      const pts: V[] = [];
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.4;
        const rr = k % 2 === 0 ? r : r * 0.68;
        pts.push(add(c, add(mul(viewX, Math.cos(ang) * rr), mul(viewY, Math.sin(ang) * rr))));
      }
      for (let k = 0; k < 4; k++) {
        const a = pts[k], b = pts[(k + 1) % 4];
        const o = {
          t: tBase, u: k / 4, across: 0.5, ss: ROLE_CODE[atom.role],
          comp, atomIdx: atom.index, cpk: atom.cpk, zNorm: atom.atomicNumber / 100,
          pieceId, uRun: k / 4, ctr: c, tan: viewX,
        };
        emitPaperTri(apexF, a, b, o);
        emitPaperTri(apexB, b, a, { ...o, flipColorSide: true });
      }
      return;
    }

    // Build angular origami spine nodes: every atom vertex + a slight zig-zag folded midpoint
    // so long stretches crease cleanly like accordion-folded Japanese paper!
    interface FoldNode {
      p: V;
      tan: V;
      nVec: V;
      bVec: V;
      atomIdx: number;
      ss: number;
      cpk: readonly [number, number, number];
      zNorm: number;
      width: number;
      pleat: number;
      uTrail: number;
      isMid: boolean;
    }

    const rawPts: { p: V; atomIdx: number; isMid: boolean; uTrail: number }[] = [];
    const nAtoms = trail.atoms.length;
    const nSegs = trail.closed ? nAtoms : nAtoms - 1;

    for (let s = 0; s < nSegs; s++) {
      const aIdx = trail.atoms[s];
      const bIdx = trail.atoms[(s + 1) % nAtoms];
      const pa = posOf(aIdx);
      const pb = posOf(bIdx);
      rawPts.push({ p: pa, atomIdx: aIdx, isMid: false, uTrail: s / Math.max(1, nSegs) });
      // Crisp origami midpoint fold vertex
      const mid = mul(add(pa, pb), 0.5);
      rawPts.push({ p: mid, atomIdx: s % 2 === 0 ? aIdx : bIdx, isMid: true, uTrail: (s + 0.5) / Math.max(1, nSegs) });
    }
    if (!trail.closed) {
      const lastIdx = trail.atoms[nAtoms - 1];
      rawPts.push({ p: posOf(lastIdx), atomIdx: lastIdx, isMid: false, uTrail: 1.0 });
    }

    const M = rawPts.length;
    const nodes: FoldNode[] = [];
    let curN = viewZ;

    for (let i = 0; i < M; i++) {
      const prev = trail.closed ? rawPts[(i - 1 + M) % M].p : rawPts[Math.max(0, i - 1)].p;
      const nxt = trail.closed ? rawPts[(i + 1) % M].p : rawPts[Math.min(M - 1, i + 1)].p;
      const tan = norm(sub(nxt, prev));

      // Align paper broad face smoothly toward principal viewing plane while minimizing twist
      const projPrev = sub(curN, mul(tan, dot(curN, tan)));
      if (len(projPrev) > 1e-3) curN = norm(projPrev);
      const camProj = sub(viewZ, mul(tan, dot(viewZ, tan)));
      if (len(camProj) > 0.14) {
        const target = norm(camProj);
        const aligned = dot(target, curN) >= 0 ? target : mul(target, -1);
        curN = norm(add(mul(curN, 0.55), mul(aligned, 0.45)));
      }
      const bVec = norm(cross(tan, curN));
      const nVec = norm(cross(bVec, tan));

      const atom = mol.atoms[rawPts[i].atomIdx];
      // Taper open trail ends into sharp folded paper spear-points!
      const isShort = !trail.closed && nAtoms === 2;
      let wScale = isShort ? 0.68 : trail.closed ? 0.85 : 1.0;
      if (!trail.closed) {
        if (i === 0 || i === M - 1) {
          wScale = 0.04;
        } else if (i === 1 || i === M - 2) {
          wScale *= 0.88;
        }
      }
      // Subtle accordion breathing: slightly wider at mountain vertices, crisper at mid-creases
      const accordion = rawPts[i].isMid ? 0.86 : 1.08;
      // Add subtle angular zig-zag fold out of plane at midpoints (mountain/valley accordion!)
      const zigSign = rawPts[i].isMid ? -1 : 1;
      const zigOffset = mul(nVec, zigSign * pleat0 * 0.22 * (i === 0 || (!trail.closed && i === M - 1) ? 0 : 1));
      const pFolded = add(rawPts[i].p, zigOffset);

      nodes.push({
        p: pFolded,
        tan,
        nVec,
        bVec,
        atomIdx: atom.index,
        ss: ROLE_CODE[atom.role],
        cpk: atom.cpk,
        zNorm: atom.atomicNumber / 100,
        width: width0 * wScale * accordion,
        pleat: pleat0 * (rawPts[i].isMid ? 0.72 : 1.15) * (0.25 + 0.75 * wScale),
        uTrail: rawPts[i].uTrail,
        isMid: rawPts[i].isMid,
      });
    }

    // Cross-section profile: 5-point crisp W-pleated origami ribbon!
    //   [0] Left outer wing edge (raised slightly like folded wings)
    //   [1] Left valley crease (recessed)
    //   [2] Center mountain spine (sharp high ridge!)
    //   [3] Right valley crease (recessed)
    //   [4] Right outer wing edge (raised slightly)
    const profilePts = (nd: FoldNode): V[] => {
      const w = nd.width;
      const h = nd.pleat;
      return [
        add(add(nd.p, mul(nd.bVec, -w)), mul(nd.nVec, h * 0.42)),
        add(add(nd.p, mul(nd.bVec, -w * 0.46)), mul(nd.nVec, -h * 0.58)),
        add(nd.p, mul(nd.nVec, h * 0.95)),
        add(add(nd.p, mul(nd.bVec, w * 0.46)), mul(nd.nVec, -h * 0.58)),
        add(add(nd.p, mul(nd.bVec, w)), mul(nd.nVec, h * 0.42)),
      ];
    };

    const segCount = trail.closed ? M : M - 1;
    for (let i = 0; i < segCount; i++) {
      const n0 = nodes[i];
      const n1 = nodes[(i + 1) % M];
      const p0 = profilePts(n0);
      const p1 = profilePts(n1);

      for (let strip = 0; strip < 4; strip++) {
        // Flip diagonal cleanly across left vs right wings for symmetrical origami herringbone creases!
        const diagFlip = (strip >= 2) !== (i % 2 === 1);
        const across = (strip - 1.5) / 2.0;
        const flipColor = false;
        emitPaperQuad(
          p0[strip],
          p0[strip + 1],
          p1[strip + 1],
          p1[strip],
          {
            t: tBase,
            u: strip / 4,
            across,
            ss: n0.ss,
            comp,
            atomIdx: n0.atomIdx,
            cpk: n0.cpk,
            zNorm: n0.zNorm,
            pieceId,
            uRun: n0.uTrail,
            ctr: mul(add(n0.p, n1.p), 0.5),
            tan: n0.tan,
            flipColorSide: flipColor,
          },
          diagFlip,
        );
      }
    }
  });

  // =========================================================================
  // 2. PLEATED ORIGAMI PINWHEEL ROSETTES ON EVERY MOLECULAR RING
  // =========================================================================
  mol.rings.forEach((ring, rIdx) => {
    const rAtoms = ring.atoms.filter((idx) => visible[idx]);
    if (rAtoms.length < 3 || rAtoms.length > 9) return;

    const pieceId = pieceCounter++;
    const comp = mol.atoms[rAtoms[0]].componentIndex;
    const tBase = comp * 10 + 400 + rIdx * 8;

    // Ring center & best-fit ring plane normal
    let ctr: V = [0, 0, 0];
    for (const ai of rAtoms) ctr = add(ctr, posOf(ai));
    ctr = mul(ctr, 1 / rAtoms.length);

    let rn: V = [0, 0, 0];
    for (let i = 0; i < rAtoms.length; i++) {
      const a = sub(posOf(rAtoms[i]), ctr);
      const b = sub(posOf(rAtoms[(i + 1) % rAtoms.length]), ctr);
      rn = add(rn, cross(a, b));
    }
    if (len(rn) < 1e-4) rn = viewZ;
    rn = norm(rn);
    if (dot(rn, viewZ) < 0) rn = mul(rn, -1);

    const isArom = ring.isAromatic;
    // Alternating mountain peaks (at ring atoms) and crisp tucked valley pleats!
    // Lift the entire rosette cleanly out of the ribbon plane so zero z-fighting occurs!
    const liftBase = 0.24;
    const apexLift = (isArom ? 0.68 : 0.52) * (0.9 + 0.2 * hash1(rIdx * 3.1 + seed));
    const apexTop = add(ctr, mul(rn, apexLift));
    const apexBot = sub(ctr, mul(rn, apexLift * 0.72));

    const nV = rAtoms.length;
    for (let i = 0; i < nV; i++) {
      const aIdx = rAtoms[i];
      const bIdx = rAtoms[(i + 1) % nV];
      const atom = mol.atoms[aIdx];
      const pa = posOf(aIdx);
      const pb = posOf(bIdx);
      const dirA = norm(sub(pa, ctr));
      const dirB = norm(sub(pb, ctr));
      const radA = len(sub(pa, ctr));
      const radB = len(sub(pb, ctr));

      // Crisp folded lotus / origami star tips framing the ring cleanly above the bond plane
      const tipA = add(add(ctr, mul(dirA, radA * 1.16)), mul(rn, liftBase + 0.16));
      const tipB = add(add(ctr, mul(dirB, radB * 1.16)), mul(rn, liftBase + 0.16));
      const midDir = norm(add(dirA, dirB));
      const midRad = (radA + radB) * 0.46;
      const valley = add(add(ctr, mul(midDir, midRad)), mul(rn, liftBase - 0.08));

      const baseOpts = {
        t: tBase,
        u: i / nV,
        across: 0.4,
        ss: isArom ? 1.0 : ROLE_CODE[atom.role],
        comp,
        atomIdx: aIdx,
        cpk: atom.cpk,
        zNorm: atom.atomicNumber / 100,
        pieceId,
        uRun: i / nV,
        ctr,
        tan: dirA,
      };

      // Clean two-tone origami pinwheel: vibrant dyed kami front (~75%) with crisp white accent pleats (~25%)!
      const showWhitePleat = i % 3 === 1;
      emitPaperTri(apexTop, tipA, valley, { ...baseOpts, flipColorSide: false });
      emitPaperTri(apexTop, valley, tipB, { ...baseOpts, across: -0.4, flipColorSide: showWhitePleat });

      // Clean closed underside mirror rosette so rotating 360° looks just as crisp from behind!
      const tipABot = add(add(ctr, mul(dirA, radA * 1.08)), mul(rn, -liftBase - 0.10));
      const tipBBot = add(add(ctr, mul(dirB, radB * 1.08)), mul(rn, -liftBase - 0.10));
      const valBot = add(add(ctr, mul(midDir, midRad)), mul(rn, -liftBase + 0.06));
      emitPaperTri(apexBot, valBot, tipABot, { ...baseOpts, flipColorSide: true });
      emitPaperTri(apexBot, tipBBot, valBot, { ...baseOpts, flipColorSide: false });
    }
  });

  // =========================================================================
  // 3. SCULPTED ORIGAMI CRANE WINGS & COLLAR LAPELS ON TERMINAL / HETERO BRANCHES
  // =========================================================================
  const deg = new Int32Array(mol.atoms.length);
  const firstNb = new Int32Array(mol.atoms.length).fill(-1);
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    deg[b.a]++; deg[b.b]++;
    if (firstNb[b.a] < 0) firstNb[b.a] = b.b;
    if (firstNb[b.b] < 0) firstNb[b.b] = b.a;
  }

  let wingBudget = Math.min(24, Math.max(6, Math.round(mol.heavyAtomCount * 0.42)));
  for (const atom of mol.atoms) {
    if (!visible[atom.index] || wingBudget <= 0) continue;
    const isTerminal = deg[atom.index] === 1;
    const isHetero = atom.role === 'hetero' && deg[atom.index] <= 2;
    if (!isTerminal && !isHetero) continue;
    const nb = firstNb[atom.index];
    if (nb < 0) continue;

    // Deterministic selection so dense molecules stay sculptural & uncluttered
    if (!isHetero && hash1(atom.index * 5.7 + seed) > 0.65) continue;
    wingBudget--;

    const pieceId = pieceCounter++;
    const pAtom = posOf(atom.index);
    const pParent = posOf(nb);
    const fwd = norm(sub(pAtom, pParent));
    let up = sub(viewZ, mul(fwd, dot(viewZ, fwd)));
    if (len(up) < 0.12) up = sub(viewY, mul(fwd, dot(viewY, fwd)));
    up = norm(up);
    const side = norm(cross(fwd, up));

    const sc = wingScale * (isHetero ? 1.12 : 0.88) * (0.88 + 0.24 * hash1(atom.index * 2.3 + seed));
    const asym = hash1(atom.index * 7.3 + seed) > 0.5 ? 1 : -1;
    // Sleek, continuously-anchored origami paper-crane dart / swept folded wing!
    // Starts wide at the parent bond junction (no floating kite-on-a-stick neck!) and tapers
    // into an elongated folded crane wingtip with a crisp white folded lapel fold!
    const rootBase = add(pParent, mul(fwd, len(sub(pAtom, pParent)) * 0.18));
    const shL = add(add(rootBase, mul(side, -0.52 * sc)), mul(up, 0.08 * sc));
    const shR = add(add(rootBase, mul(side, 0.52 * sc)), mul(up, 0.08 * sc));
    const ridgePeak = add(add(pAtom, mul(fwd, 0.12 * sc)), mul(up, 0.44 * sc));
    const sweepTip = add(add(add(pAtom, mul(fwd, 1.32 * sc)), mul(side, asym * 0.48 * sc)), mul(up, 0.24 * sc));
    const tailTip = add(add(add(pAtom, mul(fwd, 0.72 * sc)), mul(side, -asym * 0.74 * sc)), mul(up, 0.52 * sc));
    const keel = add(pAtom, mul(up, -0.18 * sc));

    const opts = {
      t: atom.componentIndex * 10 + 700 + atom.index * 4,
      u: 0.5,
      across: 0.5,
      ss: isHetero ? 2.0 : ROLE_CODE[atom.role],
      comp: atom.componentIndex,
      atomIdx: atom.index,
      cpk: atom.cpk,
      zNorm: atom.atomicNumber / 100,
      pieceId,
      uRun: 0.75,
      ctr: pAtom,
      tan: fwd,
    };

    // Swept folded crane wing + sleek elongated crane beak/dart (anchored directly across shL..shR!)
    emitPaperTri(shL, ridgePeak, sweepTip, opts);
    emitPaperTri(shR, sweepTip, ridgePeak, { ...opts, across: -0.5 });
    // Secondary swept origami wing flap angled sharply upward revealing crisp white paper underside on one facet!
    emitPaperTri(asym > 0 ? shL : shR, ridgePeak, tailTip, { ...opts, flipColorSide: true });
    emitPaperTri(ridgePeak, sweepTip, tailTip, { ...opts, across: 0.85 });
    // Crisp folded underside gussets
    emitPaperTri(shL, keel, sweepTip, { ...opts, flipColorSide: true });
    emitPaperTri(shR, sweepTip, keel, { ...opts, flipColorSide: true });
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
