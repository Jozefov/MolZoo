import { Molecule, ROLE_CODE } from '../model/molecule';

export type Representation = 'auto' | 'ribbon' | 'surface' | 'flow' | 'blob' | 'ball-stick' | 'sticks' | 'spacefill';

export interface MoleculeMeshOptions {
  representation?: Representation;
  showHydrogens?: boolean;
  /** Multiplier on atom sphere radius (relative to base radius for representation). */
  atomScale?: number;
  /** Multiplier on bond cylinder radius. */
  bondScale?: number;
  /** UV sphere latitude / longitude subdivisions (lower for faceted cubist styles). */
  sphereLat?: number;
  sphereLon?: number;
  /** Bond cylinder circumferential segments (4 for rectangular/faceted beams). */
  bondSegs?: number;
  /** Draw inner aromatic ring torus for aromatic cycles. */
  aromaticRings?: boolean;
  /** Artistic geometry reshaping (Art mode — display mesh only, coordinates untouched). */
  art?: {
    /** Fill detected rings with sculpted ornamental medallions/plaques. */
    ringMedallions?: boolean;
    /** Thickness of ring medallions in Å. */
    medallionThickness?: number;
    /** Swell heteroatom spheres relative to carbon. */
    heteroSwell?: number;
    /** Taper / pinch bonds toward their midpoint (expressive calligraphy / Kandinsky / Pollock). */
    bondPinch?: number;
    /** Flatten spheres into disc medallions facing the principal plane (Klimt / Dalí / Matisse). */
    discAtoms?: boolean;
    /** Boxy / rectilinear beams for Mondrian / Picasso. */
    boxy?: boolean;
    /** Optional per-atom bulge overrides (used by Cartoon faces). */
    headAtoms?: Map<number, number>;
  };
  /** Principal viewing axes for orienting flat medallions / faceY lighting. */
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]];
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  /** (t, around, across, ss) — ss: 0 chain, 1 ring, 2 hetero, 3+ decoration */
  surf: Float32Array;
  /** (componentIndex, atomOrRingIndex, faceY, endFlag) */
  info: Float32Array;
  tangents: Float32Array;
  /** (arcLength, across, thickness, perimeter) — scaled for consistent painterly mark density */
  phys: Float32Array;
  /** (cpkR, cpkG, cpkB, atomicNumber / 100) */
  elem: Float32Array;
  /** (uAlongPiece, pieceId) */
  run: Float32Array;
  /** Local reference center (atom center or bond axis point) for deformations & drips */
  centers: Float32Array;
  indices: Uint32Array;
  vertexCount: number;
  facet?: Float32Array;
  face?: Float32Array;
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V, s: number): V => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Scale physical texture coordinates so brushstrokes tuned for 3 Å protein ribbons read crisply on 1.5 Å bonds. */
const PHYS_SCALE = 2.4;

/**
 * Build a 3D small-molecule display mesh (Ball & Stick, Sticks, or Spacefill) from an immutable Molecule.
 * Atomic coordinates are only read, never modified.
 */
export function buildMoleculeMesh(mol: Molecule, options: MoleculeMeshOptions = {}): MeshData {
  const rep: Representation = options.representation ?? 'ball-stick';
  const autoShowH = mol.heavyAtomCount <= 2;
  const showH = options.showHydrogens ?? autoShowH;
  const art = options.art;
  const boxy = !!art?.boxy;

  const sphereLat = options.sphereLat ?? (boxy ? 5 : rep === 'spacefill' ? 20 : 14);
  const sphereLon = options.sphereLon ?? (boxy ? 6 : rep === 'spacefill' ? 28 : 20);
  const bondSegs = options.bondSegs ?? (boxy ? 4 : 14);
  const atomScale = options.atomScale ?? 1;
  const bondScale = options.bondScale ?? 1;
  const viewZ: V = options.frameAxes?.[2] ?? [0, 0, 1];
  const viewX: V = options.frameAxes?.[0] ?? [1, 0, 0];
  const viewY: V = options.frameAxes?.[1] ?? [0, 1, 0];

  // Determine which atoms are visible (keep polar H attached to N/O/S? Wait: showH controls all H cleanly)
  const visible = new Uint8Array(mol.atoms.length);
  for (const a of mol.atoms) {
    visible[a.index] = a.isHeavy || showH ? 1 : 0;
  }

  // Adjacency for bond plane orientation (so double bonds lie cleanly in the molecular / ring plane)
  const adj: number[][] = Array.from({ length: mol.atoms.length }, () => []);
  for (const b of mol.bonds) {
    if (visible[b.a] && visible[b.b]) {
      adj[b.a].push(b.b);
      adj[b.b].push(b.a);
    }
  }

  // Map atom -> primary ring index (for consistent piece IDs in art mode)
  const atomRing = new Int32Array(mol.atoms.length).fill(-1);
  for (const ring of mol.rings) {
    for (const a of ring.atoms) {
      if (atomRing[a] === -1) atomRing[a] = ring.index;
    }
  }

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

  const pushVert = (
    pos: V,
    nrm: V,
    t: number,
    around: number,
    across: number,
    ss: number,
    comp: number,
    atomId: number,
    faceY: number,
    endFlag: number,
    tan: V,
    physX: number,
    physY: number,
    physZ: number,
    physW: number,
    cpk: readonly [number, number, number],
    zNorm: number,
    runU: number,
    runId: number,
    center: V,
  ) => {
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    SU.push(t, around, across, ss);
    IN.push(comp, atomId, faceY, endFlag);
    TG.push(tan[0], tan[1], tan[2]);
    PH.push(physX * PHYS_SCALE, physY * PHYS_SCALE, physZ * PHYS_SCALE, physW * PHYS_SCALE);
    EL.push(cpk[0], cpk[1], cpk[2], zNorm);
    RN.push(runU, runId);
    CT.push(center[0], center[1], center[2]);
  };

  const atomPos = (idx: number): V => [mol.coords[3 * idx], mol.coords[3 * idx + 1], mol.coords[3 * idx + 2]];

  const baseBondRadius = (rep === 'sticks' ? 0.21 : 0.135) * bondScale;
  const atomRadius = (idx: number): number => {
    const a = mol.atoms[idx];
    const headBoost = art?.headAtoms?.get(idx) ?? 1;
    const heteroBoost = a.role === 'hetero' && art?.heteroSwell ? art.heteroSwell : 1;
    if (rep === 'spacefill') return a.vdwRadius * 0.94 * atomScale * headBoost;
    if (rep === 'sticks') {
      const r = baseBondRadius * (a.isHeavy ? 1.02 : 0.86);
      return r * atomScale * headBoost * heteroBoost;
    }
    // ball-stick: subtle element-proportional radii that look balanced and crisp
    const base = a.isHeavy ? 0.27 + (a.vdwRadius - 1.45) * 0.34 : 0.22;
    return Math.max(0.20, base) * atomScale * headBoost * heteroBoost;
  };

  // ---------- 1. Atoms (spheres or sculpted art medallions) ----------
  for (const a of mol.atoms) {
    if (!visible[a.index]) continue;
    const ctr = atomPos(a.index);
    const r = atomRadius(a.index);
    const ss = ROLE_CODE[a.role];
    const zNorm = a.atomicNumber / 100;
    const pieceId = atomRing[a.index] >= 0 ? atomRing[a.index] + 1 : a.componentIndex + 100 + Math.floor(a.t / 4);
    const flattenZ = art?.discAtoms ? 0.42 : 1.0;

    const base = P.length / 3;
    const LA = sphereLat;
    const LO = sphereLon;
    for (let i = 0; i <= LA; i++) {
      const v = i / LA; // 0..1
      const phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      const across = (v - 0.5) * 2; // -1..1
      for (let j = 0; j <= LO; j++) {
        const u = j / LO; // 0..1
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta), st = Math.sin(theta);

        // Sphere expressed in principal frame so poles/faceY align cleanly with the default view
        const lx = sp * ct;
        const ly = cp;
        const lz = sp * st;
        const px = ctr[0] + (viewX[0] * lx + viewY[0] * ly + viewZ[0] * lz * flattenZ) * r;
        const py = ctr[1] + (viewX[1] * lx + viewY[1] * ly + viewZ[1] * lz * flattenZ) * r;
        const pz = ctr[2] + (viewX[2] * lx + viewY[2] * ly + viewZ[2] * lz * flattenZ) * r;
        const nrm = norm([
          viewX[0] * lx + viewY[0] * ly + viewZ[0] * (lz / flattenZ),
          viewX[1] * lx + viewY[1] * ly + viewZ[1] * (lz / flattenZ),
          viewX[2] * lx + viewY[2] * ly + viewZ[2] * (lz / flattenZ),
        ]);
        const tan = norm([
          viewX[0] * (-st) + viewZ[0] * ct,
          viewX[1] * (-st) + viewZ[1] * ct,
          viewX[2] * (-st) + viewZ[2] * ct,
        ]);
        // faceY: +0.92 on broad front/outer hemisphere, -0.92 on back hemisphere (keeps Klimt/Picasso/Glass surfaces rich)
        const dView = dot(nrm, viewZ);
        const faceY = dView >= 0 ? 0.65 + 0.35 * dView : -0.65 + 0.35 * dView;
        const arc = a.t * 1.45 + (u - 0.5) * Math.PI * r;
        const wid = (v - 0.5) * Math.PI * r;

        pushVert(
          [px, py, pz],
          nrm,
          a.t,
          u,
          across,
          ss,
          a.componentIndex,
          a.index,
          faceY,
          0,
          tan,
          arc,
          wid,
          r * 2,
          u * Math.PI * 2 * r,
          a.cpk,
          zNorm,
          u,
          pieceId,
          ctr,
        );
      }
    }
    const stride = LO + 1;
    for (let i = 0; i < LA; i++) {
      for (let j = 0; j < LO; j++) {
        const a0 = base + i * stride + j;
        const a1 = a0 + 1;
        const b0 = a0 + stride;
        const b1 = b0 + 1;
        IDX.push(a0, a1, b0, a1, b1, b0);
      }
    }
  }

  // ---------- 2. Bonds (single, double, triple, aromatic) ----------
  if (rep !== 'spacefill') {
    const addCylinder = (
      pA: V,
      pB: V,
      rad: number,
      atomAIdx: number,
      atomBIdx: number,
      comp: number,
      pinch: number,
      isDashed = false,
    ) => {
      const atomA = mol.atoms[atomAIdx];
      const atomB = mol.atoms[atomBIdx];
      const dir = sub(pB, pA);
      const len = Math.hypot(dir[0], dir[1], dir[2]);
      if (len < 1e-4) return;
      const T = mul(dir, 1 / len);
      // Local orthogonal frame
      let ref: V = Math.abs(dot(T, viewZ)) < 0.92 ? viewZ : viewY;
      const e1 = norm(cross(T, ref));
      const e2 = norm(cross(T, e1));

      const segs = isDashed ? 3 : 1;
      const stepsPerSeg = pinch > 0 ? 4 : 2;
      for (let sg = 0; sg < segs; sg++) {
        const fStart = isDashed ? (sg * 2 + 0.3) / (segs * 2) : 0;
        const fEnd = isDashed ? (sg * 2 + 1.55) / (segs * 2) : 1;
        // Split each bond cleanly at midpoint so each half carries its bonded atom's exact element & role!
        const halves: [number, number, typeof atomA][] =
          fEnd <= 0.5
            ? [[fStart, fEnd, atomA]]
            : fStart >= 0.5
              ? [[fStart, fEnd, atomB]]
              : [
                  [fStart, 0.5, atomA],
                  [0.5, fEnd, atomB],
                ];

        for (const [h0, h1, owner] of halves) {
          const base = P.length / 3;
          const ss = ROLE_CODE[owner.role];
          const zNorm = owner.atomicNumber / 100;
          const pieceId = atomRing[owner.index] >= 0 ? atomRing[owner.index] + 1 : owner.componentIndex + 200 + Math.floor(owner.t / 3);
          const ringsN = stepsPerSeg;
          for (let ri = 0; ri <= ringsN; ri++) {
            const frac = h0 + (h1 - h0) * (ri / ringsN);
            const ctr = add(pA, mul(dir, frac));
            const taper = 1 - pinch * Math.sin(Math.PI * frac);
            const r = Math.max(0.03, rad * taper);
            const tVal = atomA.t + (atomB.t - atomA.t) * frac;
            const arc = (atomA.t + frac) * 1.45;
            for (let j = 0; j <= bondSegs; j++) {
              const u = j / bondSegs;
              const ang = u * Math.PI * 2 + (boxy ? Math.PI / 4 : 0);
              const ca = Math.cos(ang), sa = Math.sin(ang);
              const nrm = norm(add(mul(e1, ca), mul(e2, sa)));
              const pos = add(ctr, mul(nrm, r));
              const dView = dot(nrm, viewZ);
              const faceY = dView >= 0 ? 0.65 + 0.35 * dView : -0.65 + 0.35 * dView;
              pushVert(
                pos,
                nrm,
                tVal,
                u,
                ca,
                ss,
                comp,
                owner.index,
                faceY,
                0,
                T,
                arc,
                sa * r * 2.2,
                r * 2,
                u * Math.PI * 2 * r,
                owner.cpk,
                zNorm,
                frac,
                pieceId,
                ctr,
              );
            }
          }
          const stride = bondSegs + 1;
          for (let ri = 0; ri < ringsN; ri++) {
            for (let j = 0; j < bondSegs; j++) {
              const a0 = base + ri * stride + j;
              const a1 = a0 + 1;
              const b0 = a0 + stride;
              const b1 = b0 + 1;
              IDX.push(a0, b0, a1, a1, b0, b1);
            }
          }
        }
      }
    };

    const bondPinch = art?.bondPinch ?? 0;

    for (const b of mol.bonds) {
      if (!visible[b.a] || !visible[b.b]) continue;
      const pA = atomPos(b.a);
      const pB = atomPos(b.b);
      const dir = sub(pB, pA);
      const len = Math.hypot(dir[0], dir[1], dir[2]);
      if (len < 1e-4) continue;
      const T = mul(dir, 1 / len);

      // Pick a molecular-plane perpendicular vector `perp` for double/triple bond offsets
      let perp: V | null = null;
      const nbrsA = adj[b.a].filter((x) => x !== b.b);
      const nbrsB = adj[b.b].filter((x) => x !== b.a);
      for (const nb of [...nbrsA, ...nbrsB]) {
        const refAtom = nbrsA.includes(nb) ? pA : pB;
        const v = sub(atomPos(nb), refAtom);
        const proj = sub(v, mul(T, dot(v, T)));
        if (Math.hypot(proj[0], proj[1], proj[2]) > 0.15) {
          perp = norm(proj);
          break;
        }
      }
      if (!perp) {
        const fallback: V = Math.abs(dot(T, viewZ)) < 0.9 ? viewZ : viewY;
        perp = norm(cross(T, fallback));
      }

      const showMulti = rep === 'ball-stick' || rep === 'sticks';
      const useAromTorus = options.aromaticRings !== false && !art?.ringMedallions;
      if (b.order === 2 && showMulti && !(b.isAromatic && useAromTorus)) {
        const r = baseBondRadius * 0.66;
        const off = mul(perp, baseBondRadius * 0.85);
        addCylinder(add(pA, off), add(pB, off), r, b.a, b.b, b.componentIndex, bondPinch);
        addCylinder(sub(pA, off), sub(pB, off), r, b.a, b.b, b.componentIndex, bondPinch);
      } else if (b.order === 3 && showMulti) {
        const r = baseBondRadius * 0.54;
        const off = mul(perp, baseBondRadius * 1.12);
        addCylinder(pA, pB, r, b.a, b.b, b.componentIndex, bondPinch);
        addCylinder(add(pA, off), add(pB, off), r, b.a, b.b, b.componentIndex, bondPinch);
        addCylinder(sub(pA, off), sub(pB, off), r, b.a, b.b, b.componentIndex, bondPinch);
      } else if (b.order === 4 && showMulti && !useAromTorus) {
        // Explicit aromatic bond (when inner ring torus is not drawn): main bond + dashed offset bond
        const r = baseBondRadius * 0.72;
        const off = mul(perp, baseBondRadius * 0.88);
        addCylinder(pA, pB, r, b.a, b.b, b.componentIndex, bondPinch);
        addCylinder(add(pA, off), add(pB, off), r * 0.62, b.a, b.b, b.componentIndex, 0, true);
      } else {
        addCylinder(pA, pB, baseBondRadius, b.a, b.b, b.componentIndex, bondPinch);
      }
    }
  }

  // ---------- 3. Aromatic inner torus & Art-mode Ring Medallions ----------
  if (rep !== 'spacefill') {
    for (const ring of mol.rings) {
      if (!ring.atoms.every((a) => visible[a])) continue;
      const ctr: V = [ring.center[0], ring.center[1], ring.center[2]];
      const nrm0: V = [ring.normal[0], ring.normal[1], ring.normal[2]];
      // Orient ring normal toward the default view so front faces get positive faceY
      const nrm: V = dot(nrm0, viewZ) >= 0 ? nrm0 : mul(nrm0, -1);
      const ref: V = Math.abs(dot(nrm, viewX)) < 0.9 ? viewX : viewY;
      const uAx = norm(cross(nrm, ref));
      const vAx = norm(cross(nrm, uAx));
      const firstAtom = mol.atoms[ring.atoms[0]];

      if (art?.ringMedallions) {
        // Sculpted ornamental medallion filling the ring (Art mode: Klimt, Dalí, Picasso, Mondrian, Matisse)
        const thick = (art.medallionThickness ?? 0.34) * 0.5;
        const mSegs = ring.size * 3;
        const ringRad = ring.radius * 0.88;
        const pieceId = ring.index + 1;
        // Top and bottom faces
        for (const side of [1, -1]) {
          const faceN = mul(nrm, side);
          const centerVert = P.length / 3;
          const cPos = add(ctr, mul(faceN, thick));
          pushVert(
            cPos,
            faceN,
            firstAtom.t,
            0.5,
            0,
            1, // ring role
            ring.componentIndex,
            firstAtom.index,
            side,
            0,
            uAx,
            ring.index * 5,
            0,
            thick * 2,
            0,
            firstAtom.cpk,
            firstAtom.atomicNumber / 100,
            0.5,
            pieceId,
            ctr,
          );
          for (let j = 0; j < mSegs; j++) {
            const u = j / mSegs;
            const ang = u * Math.PI * 2;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const radial = add(mul(uAx, ca), mul(vAx, sa));
            const pos = add(cPos, mul(radial, ringRad));
            pushVert(
              pos,
              faceN,
              firstAtom.t + u * ring.size * 0.5,
              u,
              ca,
              1,
              ring.componentIndex,
              firstAtom.index,
              side,
              0,
              uAx,
              ring.index * 5 + ca * ringRad,
              sa * ringRad,
              thick * 2,
              u * Math.PI * 2 * ringRad,
              firstAtom.cpk,
              firstAtom.atomicNumber / 100,
              u,
              pieceId,
              ctr,
            );
          }
          for (let j = 0; j < mSegs; j++) {
            const j1 = (j + 1) % mSegs;
            if (side > 0) IDX.push(centerVert, centerVert + 1 + j, centerVert + 1 + j1);
            else IDX.push(centerVert, centerVert + 1 + j1, centerVert + 1 + j);
          }
        }
        // Rim band connecting top and bottom faces (gives Klimt gilded edges & Picasso dark rim!)
        const rimBase = P.length / 3;
        for (let j = 0; j <= mSegs; j++) {
          const u = j / mSegs;
          const ang = u * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const radial = add(mul(uAx, ca), mul(vAx, sa));
          const tan = norm(add(mul(uAx, -sa), mul(vAx, ca)));
          for (const side of [1, -1]) {
            const pos = add(add(ctr, mul(radial, ringRad)), mul(nrm, side * thick));
            pushVert(
              pos,
              radial,
              firstAtom.t + u * ring.size * 0.5,
              u,
              side,
              1,
              ring.componentIndex,
              firstAtom.index,
              0, // narrow edge!
              1,
              tan,
              ring.index * 5 + u * Math.PI * 2 * ringRad,
              side * thick,
              thick * 2,
              u * Math.PI * 2 * ringRad,
              firstAtom.cpk,
              firstAtom.atomicNumber / 100,
              u,
              pieceId,
              ctr,
            );
          }
        }
        for (let j = 0; j < mSegs; j++) {
          const i0 = rimBase + j * 2;
          IDX.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
        }
      } else if (ring.isAromatic && options.aromaticRings !== false) {
        // Sleek aromatic ring inner torus (delocalized π-electron ring)
        const R = ring.radius * 0.62;
        const rTube = baseBondRadius * 0.52;
        const U = 24, VSEG = 10;
        const base = P.length / 3;
        const pieceId = ring.index + 1;
        for (let i = 0; i <= U; i++) {
          const u = i / U;
          const th = u * Math.PI * 2;
          const ct = Math.cos(th), st = Math.sin(th);
          const radial = add(mul(uAx, ct), mul(vAx, st));
          const tan = norm(add(mul(uAx, -st), mul(vAx, ct)));
          const ringPt = add(ctr, mul(radial, R));
          for (let j = 0; j <= VSEG; j++) {
            const v = j / VSEG;
            const ph = v * Math.PI * 2;
            const cp = Math.cos(ph), sp = Math.sin(ph);
            const n = norm(add(mul(radial, cp), mul(nrm, sp)));
            const pos = add(ringPt, mul(n, rTube));
            const dView = dot(n, viewZ);
            const faceY = dView >= 0 ? 0.65 + 0.35 * dView : -0.65 + 0.35 * dView;
            pushVert(
              pos,
              n,
              firstAtom.t + u * ring.size * 0.5,
              v,
              cp,
              1,
              ring.componentIndex,
              firstAtom.index,
              faceY,
              0,
              tan,
              u * Math.PI * 2 * R,
              sp * rTube * 2,
              rTube * 2,
              v * Math.PI * 2 * rTube,
              firstAtom.cpk,
              firstAtom.atomicNumber / 100,
              u,
              pieceId,
              ringPt,
            );
          }
        }
        const stride = VSEG + 1;
        for (let i = 0; i < U; i++) {
          for (let j = 0; j < VSEG; j++) {
            const a0 = base + i * stride + j;
            const a1 = a0 + 1;
            const b0 = a0 + stride;
            const b1 = b0 + 1;
            IDX.push(a0, a1, b0, a1, b1, b0);
          }
        }
      }
    }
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

/** Duplicate vertices per triangle with flat geometric face normals + per-triangle facet ID (Picasso/Cubist). */
export function flatten(m: MeshData): MeshData {
  const nTri = m.indices.length / 3;
  const count = nTri * 3;
  const P = new Float32Array(count * 3);
  const N = new Float32Array(count * 3);
  const SU = new Float32Array(count * 4);
  const IN = new Float32Array(count * 4);
  const TG = new Float32Array(count * 3);
  const PH = new Float32Array(count * 4);
  const EL = new Float32Array(count * 4);
  const RN = new Float32Array(count * 2);
  const CT = new Float32Array(count * 3);
  const FC = new Float32Array(count);
  const IDX = new Uint32Array(count);

  for (let t = 0; t < nTri; t++) {
    const ia = m.indices[3 * t], ib = m.indices[3 * t + 1], ic = m.indices[3 * t + 2];
    const ax = m.positions[3 * ia], ay = m.positions[3 * ia + 1], az = m.positions[3 * ia + 2];
    const bx = m.positions[3 * ib], by = m.positions[3 * ib + 1], bz = m.positions[3 * ib + 2];
    const cx = m.positions[3 * ic], cy = m.positions[3 * ic + 1], cz = m.positions[3 * ic + 2];
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const verts = [ia, ib, ic];
    for (let k = 0; k < 3; k++) {
      const src = verts[k];
      const dst = 3 * t + k;
      IDX[dst] = dst;
      FC[dst] = t;
      for (let d = 0; d < 3; d++) {
        P[3 * dst + d] = m.positions[3 * src + d];
        TG[3 * dst + d] = m.tangents[3 * src + d];
        CT[3 * dst + d] = m.centers[3 * src + d];
      }
      N[3 * dst] = nx; N[3 * dst + 1] = ny; N[3 * dst + 2] = nz;
      for (let d = 0; d < 4; d++) {
        SU[4 * dst + d] = m.surf[4 * src + d];
        IN[4 * dst + d] = m.info[4 * src + d];
        PH[4 * dst + d] = m.phys[4 * src + d];
        EL[4 * dst + d] = m.elem[4 * src + d];
      }
      RN[2 * dst] = m.run[2 * src];
      RN[2 * dst + 1] = m.run[2 * src + 1];
    }
  }
  return {
    positions: P,
    normals: N,
    surf: SU,
    info: IN,
    tangents: TG,
    phys: PH,
    elem: EL,
    run: RN,
    centers: CT,
    indices: IDX,
    vertexCount: count,
    facet: FC,
  };
}
