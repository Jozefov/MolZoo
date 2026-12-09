/**
 * Twisted Jeff Koons Balloon Sculpture Geometry Engine.
 *
 * Transforms the molecular graph into continuous, over-inflated anodized balloon-animal
 * sausage tubes along molecular flow trails:
 *   1. Taut, plump cylindrical-pillow chambers between atoms (`r ~ 0.56 Å`) that pinch
 *      sharply down into twisted balloon creases (`r ~ 0.13 Å`) at atom junctions.
 *   2. Real 3D gathered radial pleats radiating out of every pinched twist crease.
 *   3. Iconic pinched rubber knot + tiny flared balloon nozzle lip at open peripheral ends!
 *
 * Atomic coordinates are read-only and never mutated.
 */
import { Molecule, ROLE_CODE } from '../model/molecule';
import type { MeshData } from './moleculeMesh';
import { extractFlowTrails } from './flowRibbon';

export interface BalloonOptions {
  /** Inflated chamber radius in Å (default 0.56). */
  radius?: number;
  /** Pinched twist-joint radius ratio relative to chamber radius (default 0.24). */
  pinchRatio?: number;
  /** Number of radial cross-section segments (default 24 for mirror-smooth speculars!). */
  radialSegments?: number;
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

function catmullRom(p0: V, p1: V, p2: V, p3: V, f: number): V {
  const f2 = f * f, f3 = f2 * f;
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * f + (2 * a - 5 * b + 4 * d - e) * f2 + (-a + 3 * b - 3 * d + e) * f3);
  return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1]), c(p0[2], p1[2], p2[2], p3[2])];
}

function basisFrom(dir: V): [V, V, V] {
  const w = norm(dir);
  const ref: V = Math.abs(w[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const u = norm(cross(w, ref));
  const v = norm(cross(w, u));
  return [u, v, w];
}

export function buildBalloonMesh(mol: Molecule, options: BalloonOptions = {}): MeshData {
  const rad0 = options.radius ?? 0.56;
  const pinchRatio = options.pinchRatio ?? 0.24;
  const RAD = Math.max(16, options.radialSegments ?? 24);
  const SUB = 14; // high longitudinal resolution so tight pinched twists curve smoothly!
  const seed = options.seed ?? 7;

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

  const trails = extractFlowTrails(mol, visible);

  // Track which endpoints are truly free terminal degree-1 tips (for cute tied balloon nozzles!)
  const deg = new Int32Array(mol.atoms.length);
  for (const b of mol.bonds) {
    if (!visible[b.a] || !visible[b.b]) continue;
    deg[b.a]++; deg[b.b]++;
  }

  trails.forEach((trail, trailIdx) => {
    const pieceId = trailIdx + 1;
    const comp = trail.componentIndex;
    const tBase = comp * 10;

    // Isolated single atom -> plump shiny balloon sphere
    if (trail.atoms.length === 1) {
      const atom = mol.atoms[trail.atoms[0]];
      const ctr = posOf(atom.index);
      const r = rad0 * 1.15;
      const base = P.length / 3;
      const LA = 14, LO = RAD;
      for (let i = 0; i <= LA; i++) {
        const v = i / LA, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
        for (let j = 0; j <= LO; j++) {
          const u = j / LO, th = u * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
          const nrm: V = [sp * ct, cp, sp * st];
          const pos = add(ctr, mul(nrm, r));
          P.push(pos[0], pos[1], pos[2]);
          N.push(nrm[0], nrm[1], nrm[2]);
          SU.push(tBase, u, (v - 0.5) * 2, ROLE_CODE[atom.role]);
          IN.push(comp, atom.index, 1, 0);
          TG.push(-st, 0, ct);
          PH.push(0.1, 0.1, 0, ROLE_CODE[atom.role]);
          EL.push(atom.cpk[0], atom.cpk[1], atom.cpk[2], atom.atomicNumber / 100);
          RN.push(u, pieceId);
          CT.push(ctr[0], ctr[1], ctr[2]);
        }
      }
      const stride = LO + 1;
      for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
        const a0 = base + i * stride + j;
        IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
      }
      return;
    }

    // Gentle path control points (slight smoothing keeps balloon tubes sweeping gracefully!)
    const ctrl: V[] = trail.atoms.map(posOf);
    const nCtrl = ctrl.length;
    const nSegs = trail.closed ? nCtrl : nCtrl - 1;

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
            ? ((i % nCtrl) + nCtrl) % nCtrl
            : Math.max(0, Math.min(nCtrl - 1, i))
        ]
      ];

    interface RingSpec {
      p: V;
      tan: V;
      r: number;
      pinch: number; // 0 = plump middle, 1 = tight twist crease!
      ss: number;
      cpk: readonly [number, number, number];
      zNorm: number;
      atomIdx: number;
      uTrail: number;
      twistPhase: number;
    }

    const rings: RingSpec[] = [];
    const totalSamples = nSegs * SUB;
    const loopMax = trail.closed ? totalSamples : totalSamples + 1;

    for (let s = 0; s < loopMax; s++) {
      const seg = Math.min(nSegs - 1, Math.floor(s / SUB));
      const f = s === totalSamples && !trail.closed ? 1 : (s - seg * SUB) / SUB;
      const p0 = getCtrl(seg - 1), p1 = getCtrl(seg), p2 = getCtrl(seg + 1), p3 = getCtrl(seg + 2);
      const p = catmullRom(p0, p1, p2, p3, f);
      const a1 = getAtom(seg), a2 = getAtom(seg + 1);
      const sm = f * f * (3 - 2 * f);
      const ss = ROLE_CODE[a1.role] * (1 - sm) + ROLE_CODE[a2.role] * sm;
      const cpk: [number, number, number] = [
        a1.cpk[0] * (1 - sm) + a2.cpk[0] * sm,
        a1.cpk[1] * (1 - sm) + a2.cpk[1] * sm,
        a1.cpk[2] * (1 - sm) + a2.cpk[2] * sm,
      ];
      const zNorm = (a1.atomicNumber * (1 - sm) + a2.atomicNumber * sm) / 100;

      // Plump sausage chamber between atom junctions (f = 0 -> pinched twist, f = 0.5 -> over-inflated belly!)
      // Use steep super-ellipsoid swell so chambers look taut & round like real twisted balloons!
      const sinF = Math.sin(Math.PI * Math.max(0.001, Math.min(0.999, f)));
      const chamberSwell = Math.pow(sinF, 0.34);
      const pinch = Math.pow(1 - sinF, 2.2);
      const roleBoost = 1 + 0.14 * Math.min(1, ss);
      const r = rad0 * roleBoost * (pinchRatio + (1 - pinchRatio) * chamberSwell);

      rings.push({
        p,
        tan: [1, 0, 0],
        r,
        pinch,
        ss,
        cpk,
        zNorm,
        atomIdx: f < 0.5 ? a1.index : a2.index,
        uTrail: s / Math.max(1, totalSamples),
        twistPhase: seg * 1.9 + trailIdx * 1.1 + seed,
      });
    }

    // Compute smooth tangents along main spine
    const M = rings.length;
    for (let i = 0; i < M; i++) {
      const prev = trail.closed ? rings[(i - 1 + M) % M].p : rings[Math.max(0, i - 1)].p;
      const nxt = trail.closed ? rings[(i + 1) % M].p : rings[Math.min(M - 1, i + 1)].p;
      rings[i].tan = norm(sub(nxt, prev));
    }

    // For open trails: add plump hemispherical balloon end-caps (and cute tied balloon nozzle knot on free tips!)
    if (!trail.closed) {
      const prependCap = (atStart: boolean) => {
        const endAtomIdx = atStart ? trail.atoms[0] : trail.atoms[nCtrl - 1];
        const isFreeTip = deg[endAtomIdx] === 1;
        const ref = atStart ? rings[0] : rings[rings.length - 1];
        const outDir = atStart ? mul(ref.tan, -1) : ref.tan;
        const rBase = rad0 * 0.92;
        const capSpecs: { dist: number; r: number; pinch: number }[] = isFreeTip
          ? [
              // Plump balloon bulb end -> pinched tie neck -> knot ring -> cute flared nozzle mouth!
              { dist: 0.12, r: rBase * 0.98, pinch: 0.05 },
              { dist: 0.34, r: rBase * 0.88, pinch: 0.10 },
              { dist: 0.50, r: rBase * 0.58, pinch: 0.38 },
              { dist: 0.60, r: rBase * 0.16, pinch: 0.98 }, // tied knot pinch!
              { dist: 0.68, r: rBase * 0.24, pinch: 0.85 }, // rubber knot bead
              { dist: 0.74, r: rBase * 0.15, pinch: 0.92 },
              { dist: 0.88, r: rBase * 0.34, pinch: 0.55 }, // flared balloon mouth lip!
              { dist: 0.92, r: 0.02, pinch: 0.60 },
            ]
          : [
              // Smooth rounded hemispherical balloon nose tucked cleanly at branch junctions
              { dist: 0.10, r: rBase * 0.86, pinch: 0.18 },
              { dist: 0.28, r: rBase * 0.54, pinch: 0.35 },
              { dist: 0.40, r: 0.02, pinch: 0.50 },
            ];

        const extra: RingSpec[] = capSpecs.map((cs) => ({
          p: add(ref.p, mul(outDir, cs.dist)),
          tan: ref.tan,
          r: cs.r,
          pinch: cs.pinch,
          ss: ref.ss,
          cpk: ref.cpk,
          zNorm: ref.zNorm,
          atomIdx: ref.atomIdx,
          uTrail: ref.uTrail,
          twistPhase: ref.twistPhase,
        }));
        if (atStart) {
          extra.reverse();
          rings.unshift(...extra);
        } else {
          rings.push(...extra);
        }
      };

      // Smoothly lift end ring radius so the balloon end-cap inflates into a full plump nose instead of a sharp pinch
      if (rings.length >= 3) {
        rings[0].r = rad0 * 0.96;
        rings[0].pinch = 0.08;
        rings[1].r = Math.max(rings[1].r, rad0 * 0.94);
        rings[rings.length - 1].r = rad0 * 0.96;
        rings[rings.length - 1].pinch = 0.08;
        rings[rings.length - 2].r = Math.max(rings[rings.length - 2].r, rad0 * 0.94);
      }
      prependCap(true);
      prependCap(false);
    }

    // Parallel-transport Bishop frames along the balloon tube
    const RCount = trail.closed ? rings.length + 1 : rings.length;
    let [uAx, vAx] = basisFrom(rings[0].tan);
    const frameU: V[] = [];
    const frameV: V[] = [];
    for (let i = 0; i < rings.length; i++) {
      const T = rings[i].tan;
      const proj = sub(uAx, mul(T, dot(uAx, T)));
      if (len(proj) > 1e-4) {
        uAx = norm(proj);
        vAx = norm(cross(T, uAx));
      } else {
        [uAx, vAx] = basisFrom(T);
      }
      frameU.push(uAx);
      frameV.push(vAx);
    }

    // Emit vertices first, then compute smooth analytical/mesh normals so tight pinch creases gleam like chrome latex!
    const base = P.length / 3;
    const stride = RAD + 1;

    for (let ri = 0; ri < RCount; ri++) {
      const si = ri % rings.length;
      const rg = rings[si];
      const fU = frameU[si];
      const fV = frameV[si];

      for (let j = 0; j <= RAD; j++) {
        const u = j / RAD;
        const ang = u * Math.PI * 2;
        const radial = add(mul(fU, Math.cos(ang)), mul(fV, Math.sin(ang)));
        // Real 3D gathered radial pleats radiating out from every twisted pinch knot!
        const pleat = 1 + 0.11 * rg.pinch * Math.sin(ang * 8 + rg.twistPhase);
        const pos = add(rg.p, mul(radial, rg.r * pleat));

        P.push(pos[0], pos[1], pos[2]);
        N.push(radial[0], radial[1], radial[2]); // refined below from real 3D mesh surface!
        // SU.z (`across`) carries pinchMask (0 in plump middle, 1 right at twisted knot) for extra fine foil crinkles!
        SU.push(tBase, u, rg.pinch, rg.ss);
        IN.push(comp, rg.atomIdx, 1, 0);
        TG.push(rg.tan[0], rg.tan[1], rg.tan[2]);
        PH.push(rg.pinch * 0.85, rg.pinch * 0.5, rg.r, rg.ss);
        EL.push(rg.cpk[0], rg.cpk[1], rg.cpk[2], rg.zNorm);
        RN.push(rg.uTrail, pieceId);
        CT.push(rg.p[0], rg.p[1], rg.p[2]);
      }
    }

    const triStart = IDX.length;
    for (let ri = 0; ri < RCount - 1; ri++) {
      for (let j = 0; j < RAD; j++) {
        const a0 = base + ri * stride + j;
        const a1 = a0 + 1;
        const b0 = a0 + stride;
        const b1 = b0 + 1;
        IDX.push(a0, b0, a1, a1, b0, b1);
      }
    }

    // Recompute exact smooth 3D vertex normals on this balloon tube so plump swells, pinched necks & knot beads reflect studio light accurately!
    const vCount = RCount * stride;
    const accN = new Float32Array(vCount * 3);
    for (let k = triStart; k < IDX.length; k += 3) {
      const i0 = IDX[k], i1 = IDX[k + 1], i2 = IDX[k + 2];
      const ax = P[3 * i1] - P[3 * i0], ay = P[3 * i1 + 1] - P[3 * i0 + 1], az = P[3 * i1 + 2] - P[3 * i0 + 2];
      const bx = P[3 * i2] - P[3 * i0], by = P[3 * i2 + 1] - P[3 * i0 + 1], bz = P[3 * i2 + 2] - P[3 * i0 + 2];
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
      for (const vi of [i0, i1, i2]) {
        const li = vi - base;
        accN[3 * li] += cx;
        accN[3 * li + 1] += cy;
        accN[3 * li + 2] += cz;
      }
    }
    // Weld seam normals across j=0 and j=RAD so mirror reflection has ZERO longitudinal seam!
    for (let ri = 0; ri < RCount; ri++) {
      const iStart = ri * stride;
      const iEnd = ri * stride + RAD;
      const sx = accN[3 * iStart] + accN[3 * iEnd];
      const sy = accN[3 * iStart + 1] + accN[3 * iEnd + 1];
      const sz = accN[3 * iStart + 2] + accN[3 * iEnd + 2];
      accN[3 * iStart] = accN[3 * iEnd] = sx;
      accN[3 * iStart + 1] = accN[3 * iEnd + 1] = sy;
      accN[3 * iStart + 2] = accN[3 * iEnd + 2] = sz;
    }
    for (let li = 0; li < vCount; li++) {
      const l = Math.hypot(accN[3 * li], accN[3 * li + 1], accN[3 * li + 2]);
      if (l > 1e-6) {
        N[3 * (base + li)] = accN[3 * li] / l;
        N[3 * (base + li) + 1] = accN[3 * li + 1] / l;
        N[3 * (base + li) + 2] = accN[3 * li + 2] / l;
      }
    }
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
