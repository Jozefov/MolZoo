/**
 * Continuous Flow-Ribbon Geometry Engine for Small Molecules.
 *
 * Transforms a molecular graph into a minimal set of long, unbroken, smoothly-flowing
 * Catmull-Rom spline ribbons with Bishop parallel-transport frames — eliminating individual
 * atom balls and bond joints so brushstrokes (Van Gogh impasto, Hokusai carved waves,
 * Sumi-e ink pulls, Klimt gold filigree, Dalí molten ribbons, O'Keeffe petals) sweep
 * seamlessly across the entire molecular silhouette.
 *
 * Atomic coordinates are read-only and never mutated.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

export interface FlowRibbonOptions {
  /** Base ribbon half-width in Å (default 0.56). */
  width?: number;
  /** Ribbon thickness (flatness) in Å (default 0.16; smaller = flatter painterly ribbon). */
  thickness?: number;
  /** Superellipse flatness exponent (2 = round rope, 6-14 = flat painterly ribbon). */
  flatness?: number;
  /** Subdivisions per bond step along the Catmull-Rom spline (default 8). */
  subdivisions?: number;
  /** Cross-section profile segments (default 14). */
  profileSegments?: number;
  /** Taper ribbon width to calligraphic points at open ends (default true). */
  taperEnds?: boolean;
  /** Include hydrogens (default false for clean continuous flow). */
  showHydrogens?: boolean;
  /** Smoothness of Catmull-Rom path averaging (0 = exact atoms, 0.35 = flowing brush curve). */
  smooth?: number;
  /** Optional artistic sinusoidal wave undulation perpendicular to the ribbon (Art mode). */
  wave?: { amp: number; freq: number };
  /** Optional width flare / organic swell modulation along the flow (Art mode). */
  flare?: number;
  /** Twist rate along the ribbon (radians per Å, default 0). */
  twist?: number;
  /** Align ribbon broad face toward the principal viewing plane (great for print/painterly styles). */
  faceCamera?: boolean;
  seed?: number;
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

export interface Trail {
  atoms: number[];
  closed: boolean;
  componentIndex: number;
}

/**
 * Decompose the molecular bond graph into a minimal collection of long, smooth-flowing
 * continuous trails (preferring straightest continuation angle at every junction so the
 * ribbon flows naturally without kinks).
 */
export function extractFlowTrails(mol: Molecule, visible: Uint8Array): Trail[] {
  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  const adj: { to: number; bondIdx: number }[][] = Array.from({ length: mol.atoms.length }, () => []);
  const activeBonds: number[] = [];
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    adj[b.a].push({ to: b.b, bondIdx: b.index });
    adj[b.b].push({ to: b.a, bondIdx: b.index });
    activeBonds.push(b.index);
  }

  const usedBond = new Uint8Array(mol.bonds.length);
  const trails: Trail[] = [];

  const unusedEdges = (u: number) => adj[u].filter((e) => !usedBond[e.bondIdx]);

  // Extend a chain from `atoms` in the forward direction picking the smoothest forward turn
  const extendForward = (atoms: number[]) => {
    while (true) {
      const cur = atoms[atoms.length - 1];
      const opts = unusedEdges(cur);
      if (opts.length === 0) break;
      let best = opts[0];
      if (atoms.length >= 2) {
        const prevDir = norm(sub(posOf(cur), posOf(atoms[atoms.length - 2])));
        let bestScore = -Infinity;
        for (const e of opts) {
          const nextDir = norm(sub(posOf(e.to), posOf(cur)));
          // Prefer straightest continuation; slight preference for continuing within rings or heavy chains
          const angleScore = dot(prevDir, nextDir);
          const contBonus = unusedEdges(e.to).length > 1 ? 0.15 : 0;
          const score = angleScore + contBonus;
          if (score > bestScore) { bestScore = score; best = e; }
        }
      }
      usedBond[best.bondIdx] = 1;
      atoms.push(best.to);
      // Close smoothly if we returned to the starting atom
      if (atoms.length >= 4 && best.to === atoms[0]) break;
    }
  };

  // Pass 1: start from degree-1 / odd-degree peripheral nodes to trace long unbroken strokes across the molecule
  const remainingCount = () => activeBonds.filter((bi) => !usedBond[bi]).length;

  while (remainingCount() > 0) {
    // Pick best seed vertex: prefer degree-1 unused tip furthest from center, else odd unused degree, else any unused
    let seedAtom = -1;
    let bestPrio = -Infinity;
    for (const a of mol.atoms) {
      if (!visible[a.index]) continue;
      const deg = unusedEdges(a.index).length;
      if (deg === 0) continue;
      const prio = (deg === 1 ? 1000 : deg % 2 === 1 ? 500 : 100) + a.t * 0.01;
      if (prio > bestPrio) { bestPrio = prio; seedAtom = a.index; }
    }
    if (seedAtom < 0) break;

    const firstEdge = unusedEdges(seedAtom)[0];
    usedBond[firstEdge.bondIdx] = 1;
    const seq = [seedAtom, firstEdge.to];
    extendForward(seq);

    // If not closed, also try extending backward from the start vertex to make the stroke even longer!
    if (seq[seq.length - 1] !== seq[0]) {
      seq.reverse();
      extendForward(seq);
      seq.reverse();
    }

    const closed = seq.length >= 4 && seq[seq.length - 1] === seq[0];
    if (closed) seq.pop(); // closed loops don't duplicate start vertex
    trails.push({
      atoms: seq,
      closed,
      componentIndex: mol.atoms[seq[0]].componentIndex,
    });
  }

  // Handle isolated atoms (e.g. counterions, single metal atoms) as tiny circular rings
  const coveredAtom = new Uint8Array(mol.atoms.length);
  for (const tr of trails) for (const a of tr.atoms) coveredAtom[a] = 1;
  for (const a of mol.atoms) {
    if (visible[a.index] && !coveredAtom[a.index]) {
      trails.push({ atoms: [a.index], closed: false, componentIndex: a.componentIndex });
    }
  }

  // Sort longest trails first so the primary flowing brush strokes dominate piece IDs
  trails.sort((a, b) => b.atoms.length - a.atoms.length);
  return trails;
}

/** Scale physical ribbon coordinates so brushstrokes match classic painterly shader proportions. */
const PHYS_SCALE = 2.1;

export function buildFlowRibbon(mol: Molecule, options: FlowRibbonOptions = {}): MeshData {
  const width0 = options.width ?? 0.56;
  const thick0 = options.thickness ?? 0.16;
  const flatness = options.flatness ?? 8;
  const SUB = Math.max(4, options.subdivisions ?? 8);
  const PROF = Math.max(6, options.profileSegments ?? 14);
  const taperEnds = options.taperEnds !== false;
  const smoothAmt = options.smooth ?? 0.28;
  const flare = options.flare ?? 0;
  const twist = options.twist ?? 0;
  const wave = options.wave;
  const faceCamera = options.faceCamera ?? true;
  const seed = options.seed ?? 7;

  const viewX: V = options.frameAxes?.[0] ?? [1, 0, 0];
  const viewY: V = options.frameAxes?.[1] ?? [0, 1, 0];
  const viewZ: V = options.frameAxes?.[2] ?? [0, 0, 1];

  const showH = options.showHydrogens ?? (mol.heavyAtomCount <= 2);
  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) visible[a.index] = a.isHeavy || showH ? 1 : 0;

  const trails = extractFlowTrails(mol, visible);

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

  const posOf = (i: number): V => [mol.coords[3 * i], mol.coords[3 * i + 1], mol.coords[3 * i + 2]];

  let tTrailOffset = 0;

  trails.forEach((trail, trailIdx) => {
    const pieceId = trailIdx + 1;
    const comp = trail.componentIndex;

    // Isolated single atom -> small smooth painterly medallion/drop
    if (trail.atoms.length === 1) {
      const atom = mol.atoms[trail.atoms[0]];
      const ctr = posOf(atom.index);
      const r = width0 * 0.9;
      const base = P.length / 3;
      const LA = 8, LO = 12;
      for (let i = 0; i <= LA; i++) {
        const v = i / LA, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
        for (let j = 0; j <= LO; j++) {
          const u = j / LO, th = u * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
          const lx = sp * ct, ly = cp, lz = sp * st;
          const pos: V = [
            ctr[0] + (viewX[0] * lx + viewY[0] * ly + viewZ[0] * lz * 0.45) * r,
            ctr[1] + (viewX[1] * lx + viewY[1] * ly + viewZ[1] * lz * 0.45) * r,
            ctr[2] + (viewX[2] * lx + viewY[2] * ly + viewZ[2] * lz * 0.45) * r,
          ];
          const nrm = norm([
            viewX[0] * lx + viewY[0] * ly + viewZ[0] * lz * 2.0,
            viewX[1] * lx + viewY[1] * ly + viewZ[1] * lz * 2.0,
            viewX[2] * lx + viewY[2] * ly + viewZ[2] * lz * 2.0,
          ]);
          const tan = norm([viewX[0] * -st + viewZ[0] * ct, viewX[1] * -st + viewZ[1] * ct, viewX[2] * -st + viewZ[2] * ct]);
          P.push(...pos); N.push(...nrm);
          SU.push(tTrailOffset, u, (v - 0.5) * 2, ROLE_CODE[atom.role]);
          IN.push(comp, atom.index, dot(nrm, viewZ) >= 0 ? 0.9 : -0.9, 0);
          TG.push(...tan);
          PH.push(u * 2 * PHYS_SCALE, (v - 0.5) * r * PHYS_SCALE, r * PHYS_SCALE, u * 6.28 * r * PHYS_SCALE);
          EL.push(atom.cpk[0], atom.cpk[1], atom.cpk[2], atom.atomicNumber / 100);
          RN.push(u, pieceId);
          CT.push(...ctr);
        }
      }
      const stride = LO + 1;
      for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
        const a0 = base + i * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
      tTrailOffset += 12;
      return;
    }

    // 1) Control points along trail + optional gentle Laplacian smoothing for silky brush flow
    let ctrl: V[] = trail.atoms.map(posOf);
    // Graceful paintbrush flick extension on short 1-bond side branches so they read as calligraphic strokes, not blunt stubs
    if (!trail.closed && ctrl.length === 2) {
      const d = sub(ctrl[1], ctrl[0]);
      ctrl = [ctrl[0], add(ctrl[0], mul(d, 0.55)), add(ctrl[1], mul(norm(d), 0.28))];
    }
    if (smoothAmt > 0 && ctrl.length >= 3) {
      for (let pass = 0; pass < 2; pass++) {
        const next: V[] = ctrl.map((p) => [...p] as V);
        for (let i = 0; i < ctrl.length; i++) {
          if (!trail.closed && (i === 0 || i === ctrl.length - 1)) continue;
          const prev = ctrl[(i - 1 + ctrl.length) % ctrl.length];
          const nxt = ctrl[(i + 1) % ctrl.length];
          const avg = mul(add(prev, nxt), 0.5);
          next[i] = add(mul(ctrl[i], 1 - smoothAmt), mul(avg, smoothAmt));
        }
        ctrl = next;
      }
    }

    const nCtrl = ctrl.length;
    const nSegs = trail.closed ? nCtrl : nCtrl - 1;
    const nSamples = nSegs * SUB;

    // 2) Sample Catmull-Rom spine + continuously interpolated chemical attributes
    interface SpineSample {
      p: V;
      tan: V;
      arc: number;
      t: number;
      ss: number;
      cpk: [number, number, number];
      zNorm: number;
      atomIdx: number;
      uTrail: number;
    }
    const samples: SpineSample[] = [];
    let arcAcc = 0;

    const getCtrl = (i: number): V => {
      if (trail.closed) return ctrl[((i % nCtrl) + nCtrl) % nCtrl];
      if (i < 0) return add(ctrl[0], sub(ctrl[0], ctrl[1]));
      if (i >= nCtrl) return add(ctrl[nCtrl - 1], sub(ctrl[nCtrl - 1], ctrl[nCtrl - 2]));
      return ctrl[i];
    };
    const getAtom = (i: number) =>
      mol.atoms[
        trail.atoms[
          trail.closed
            ? ((i % trail.atoms.length) + trail.atoms.length) % trail.atoms.length
            : Math.max(0, Math.min(trail.atoms.length - 1, i))
        ]
      ];

    const totalLoop = trail.closed ? nSamples : nSamples + 1;
    for (let s = 0; s < totalLoop; s++) {
      const seg = Math.min(nSegs - 1, Math.floor(s / SUB));
      const f = s === nSamples && !trail.closed ? 1 : (s - seg * SUB) / SUB;
      const p0 = getCtrl(seg - 1), p1 = getCtrl(seg), p2 = getCtrl(seg + 1), p3 = getCtrl(seg + 2);
      const p = catmullRom(p0, p1, p2, p3, f);
      if (samples.length > 0) arcAcc += len(sub(p, samples[samples.length - 1].p));

      const a1 = getAtom(seg), a2 = getAtom(seg + 1);
      // Smoothstep transition between atom roles/colors along the ribbon (zero hard bond split!)
      const sm = f * f * (3 - 2 * f);
      const ss = ROLE_CODE[a1.role] * (1 - sm) + ROLE_CODE[a2.role] * sm;
      const cpk: [number, number, number] = [
        a1.cpk[0] * (1 - sm) + a2.cpk[0] * sm,
        a1.cpk[1] * (1 - sm) + a2.cpk[1] * sm,
        a1.cpk[2] * (1 - sm) + a2.cpk[2] * sm,
      ];
      const zNorm = (a1.atomicNumber * (1 - sm) + a2.atomicNumber * sm) / 100;
      const uTrail = s / Math.max(1, nSamples);

      // Continuous `t`: on closed loops use periodic cosine fold so u=0 and u=1 match with ZERO contour seam!
      const tVal = trail.closed
        ? tTrailOffset + 0.5 * nCtrl * (1 - Math.cos(uTrail * Math.PI * 2))
        : tTrailOffset + uTrail * nSegs;

      samples.push({
        p,
        tan: [1, 0, 0],
        arc: arcAcc,
        t: tVal,
        ss,
        cpk,
        zNorm,
        atomIdx: f < 0.5 ? a1.index : a2.index,
        uTrail,
      });
    }

    // Compute smooth tangents via central differences
    const M = samples.length;
    for (let i = 0; i < M; i++) {
      const prev = trail.closed ? samples[(i - 1 + M) % M].p : samples[Math.max(0, i - 1)].p;
      const nxt = trail.closed ? samples[(i + 1) % M].p : samples[Math.min(M - 1, i + 1)].p;
      samples[i].tan = norm(sub(nxt, prev));
    }

    // Optional sinusoidal artistic wave undulation in the principal plane (Art Mode!)
    if (wave && wave.amp > 0) {
      for (let i = 0; i < M; i++) {
        const sp = samples[i];
        const edgeFade = trail.closed ? 1 : Math.sin(Math.PI * sp.uTrail);
        const side = norm(cross(sp.tan, viewZ));
        const shift = wave.amp * edgeFade * Math.sin(sp.arc * wave.freq + seed * 1.7 + trailIdx * 2.1);
        sp.p = add(sp.p, mul(side, shift));
      }
      // Recompute tangents after wave displacement
      for (let i = 0; i < M; i++) {
        const prev = trail.closed ? samples[(i - 1 + M) % M].p : samples[Math.max(0, i - 1)].p;
        const nxt = trail.closed ? samples[(i + 1) % M].p : samples[Math.min(M - 1, i + 1)].p;
        samples[i].tan = norm(sub(nxt, prev));
      }
    }

    // 3) Bishop parallel-transport frame along the continuous spline (gently attracted to viewZ if faceCamera)
    const framesN: V[] = [];
    const framesB: V[] = [];
    let curN = norm(sub(viewZ, mul(samples[0].tan, dot(viewZ, samples[0].tan))));
    if (len(curN) < 1e-3) curN = norm(cross(samples[0].tan, viewY));

    for (let i = 0; i < M; i++) {
      const T = samples[i].tan;
      if (i > 0) {
        // Project previous normal orthogonal to new tangent (minimum twist!)
        const proj = sub(curN, mul(T, dot(curN, T)));
        if (len(proj) > 1e-4) curN = norm(proj);
      }
      if (faceCamera) {
        const camN = sub(viewZ, mul(T, dot(viewZ, T)));
        if (len(camN) > 0.12) {
          const target = norm(camN);
          const aligned = dot(target, curN) >= 0 ? target : mul(target, -1);
          curN = norm(add(mul(curN, 0.72), mul(aligned, 0.28)));
        }
      }
      let nVec = curN;
      let bVec = norm(cross(T, nVec));
      if (twist !== 0) {
        const ang = samples[i].arc * twist;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const rn = add(mul(nVec, ca), mul(bVec, sa));
        const rb = add(mul(nVec, -sa), mul(bVec, ca));
        nVec = rn; bVec = rb;
      }
      framesN.push(nVec);
      framesB.push(bVec);
    }

    // 4) Sweep superellipse ribbon cross-section along the continuous spline
    const base = P.length / 3;
    const pExp = 2 / Math.max(2, flatness); // superellipse power (flatness=10 -> boxy flat ribbon)
    const ringCount = trail.closed ? M + 1 : M;

    for (let ri = 0; ri < ringCount; ri++) {
      const si = ri % M;
      const sp = samples[si];
      const nVec = framesN[si];
      const bVec = framesB[si];

      // Graceful calligraphic taper sealed cleanly to a fine point at open trail tips
      const stubScale = !trail.closed && trail.atoms.length === 2 ? 0.52 : !trail.closed && trail.atoms.length === 3 ? 0.78 : trail.closed ? 0.84 : 1.0;
      let wScale = 1.0;
      if (!trail.closed && taperEnds) {
        if (ri === 0 || ri === ringCount - 1) {
          wScale = 0.02;
        } else if (trail.atoms.length === 2) {
          // Tear-drop calligraphic flick for 1-bond branches: starts seamlessly inside parent ribbon, tapers to a point
          wScale = Math.sin(Math.PI * Math.pow(sp.uTrail, 0.75));
        } else {
          const dEnd = Math.min(sp.uTrail, 1 - sp.uTrail);
          const tipZone = Math.min(0.20, 0.95 / Math.max(2, nSegs));
          const tf = Math.min(1, dEnd / Math.max(1e-4, tipZone));
          wScale = 0.14 + 0.86 * Math.sqrt(tf);
        }
      }
      // Subtle painterly brush pressure swell along the stroke (stronger in Art Mode!)
      const press = 1 + (0.14 + flare * 0.42) * Math.sin(sp.arc * 1.15 + seed * 2.3 + trailIdx);
      // Slightly wider through aromatic rings & heteroatoms so chemical motifs blossom organically
      const roleBoost = 1 + 0.20 * Math.min(1, sp.ss);
      const wCur = width0 * stubScale * wScale * press * roleBoost;
      const hCur = thick0 * (0.45 + 0.55 * wScale);
      const perim = 4 * (wCur + hCur);
      const arcScaled = (ri === M ? sp.arc + len(sub(samples[0].p, samples[M - 1].p)) : sp.arc) * PHYS_SCALE;

      for (let j = 0; j <= PROF; j++) {
        const u = j / PROF;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const sx = Math.sign(ca) * Math.pow(Math.abs(ca), pExp);
        const sy = Math.sign(sa) * Math.pow(Math.abs(sa), pExp);
        const pos = add(add(sp.p, mul(bVec, sx * wCur)), mul(nVec, sy * hCur));
        // Analytical superellipse outward normal
        const nx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 - pExp) / Math.max(0.04, wCur);
        const ny = Math.sign(sa) * Math.pow(Math.abs(sa), 2 - pExp) / Math.max(0.04, hCur);
        const nrm = norm(add(mul(bVec, nx), mul(nVec, ny)));
        const faceY = sy; // +1 broad front face, -1 back face, ~0 narrow rim edge!
        const endFlag = !trail.closed && (ri === 0 || ri === ringCount - 1) ? 1 : 0;

        P.push(pos[0], pos[1], pos[2]);
        N.push(nrm[0], nrm[1], nrm[2]);
        SU.push(sp.t, u, sx, sp.ss);
        IN.push(comp, sp.atomIdx, faceY, endFlag);
        TG.push(sp.tan[0], sp.tan[1], sp.tan[2]);
        PH.push(arcScaled, sx * wCur * PHYS_SCALE, hCur * 2 * PHYS_SCALE, u * perim * PHYS_SCALE);
        EL.push(sp.cpk[0], sp.cpk[1], sp.cpk[2], sp.zNorm);
        RN.push(sp.uTrail, pieceId);
        CT.push(sp.p[0], sp.p[1], sp.p[2]);
      }
    }

    const stride = PROF + 1;
    for (let ri = 0; ri < ringCount - 1; ri++) {
      for (let j = 0; j < PROF; j++) {
        const a0 = base + ri * stride + j;
        const a1 = a0 + 1;
        const b0 = a0 + stride;
        const b1 = b0 + 1;
        IDX.push(a0, b0, a1, a1, b0, b1);
      }
    }

    tTrailOffset += nSegs + 14;
  });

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
