/**
 * Expressive Cartoon Emoji Character Engine for Small Molecules.
 *
 * Transforms prominent atoms into wildly varied-size 3D cartoon/emoji characters
 * (giant hero heads, medium expressive pals, tiny goofy sidekicks) with 8 distinct
 * hilarious moods AND real 3D appended cartoon props:
 *   - Mood 0 (😁 Big Goofy Grin): bright yellow, huge toothy smile, wide happy eyes
 *   - Mood 1 (🤮 Puking Vomit): sickly green flush, squeezed > < eyes + 3D splashing green vomit stream!
 *   - Mood 2 (😈 Hell Devil): fiery crimson-violet, furious brows, fangs + 3D curved red devil horns!
 *   - Mood 3 (😍 Heart-Eyes): beaming yellow, bright red heart eyes + 3D floating love hearts!
 *   - Mood 4 (😎 Cool Shades): glossy black wrap-around sunglasses with glint + cocky smirk
 *   - Mood 5 (😱 Shocked Scream): icy-blue terrified forehead, saucer eyes, giant O scream & sweat drop
 *   - Mood 6 (😜 Silly Wink): winking eye, goofy wide eye, bright pink tongue sticking out!
 *   - Mood 7 (😵 Dizzy Knocked-Out): X X eyes, wavy mouth + 3D orbiting golden dizzy stars!
 *
 * Atomic coordinates are strictly read-only and never mutated.
 */
import { Molecule } from '../model/molecule';
import type { MeshData } from './moleculeMesh';

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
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

export interface CharacterSpec {
  atomIndex: number;
  scale: number;   // wildly varied head scale: giant (2.7x), medium (1.9x), tiny (1.2x)!
  mood: number;    // 0..7 distinct hilarious emoji mood!
  tilt: number;    // playful head tilt in radians
}

export interface FacePlan {
  headAtoms: Map<number, number>;
  pickedAtoms: Set<number>;
  characters: Map<number, CharacterSpec>;
}

/**
 * Pick 8–16 well-spaced atoms across the molecule with wildly varied sizes (giant hero emojis,
 * medium characters, and tiny silly sidekicks) cycling cleanly through all 8 hilarious moods!
 */
export function planFaces(
  mol: Molecule,
  viewDir: [number, number, number],
  seed = 7,
): FacePlan {
  const heavy = mol.atoms.filter((a) => a.isHeavy);
  const candidates = (heavy.length ? heavy : [...mol.atoms]).slice();

  // Sort by camera-facing prominence + slight heteroatom/seed bias
  candidates.sort((a, b) => {
    const za =
      mol.coords[3 * a.index] * viewDir[0] +
      mol.coords[3 * a.index + 1] * viewDir[1] +
      mol.coords[3 * a.index + 2] * viewDir[2];
    const zb =
      mol.coords[3 * b.index] * viewDir[0] +
      mol.coords[3 * b.index + 1] * viewDir[1] +
      mol.coords[3 * b.index + 2] * viewDir[2];
    const scoreA = za + (a.role === 'hetero' ? 1.4 : a.inRing ? 0.5 : 0) + (hash(a.index * 7 + seed) - 0.5) * 0.8;
    const scoreB = zb + (b.role === 'hetero' ? 1.4 : b.inRing ? 0.5 : 0) + (hash(b.index * 7 + seed) - 0.5) * 0.8;
    return scoreB - scoreA;
  });

  const picked: number[] = [];
  const headAtoms = new Map<number, number>();
  const characters = new Map<number, CharacterSpec>();
  const maxHeads = Math.max(3, Math.min(15, Math.ceil(candidates.length / 3.2)));

  // Shuffle mood order deterministically by seed so every 8 characters showcase ALL 8 distinct hilarious moods!
  const moodOrder = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let i = moodOrder.length - 1; i > 0; i--) {
    const j = Math.floor(hash(i * 19 + seed * 31) * (i + 1));
    [moodOrder[i], moodOrder[j]] = [moodOrder[j], moodOrder[i]];
  }
  // Always guarantee Vomit (1), Devil (2), and Grin (0) appear in the first 4 giant/medium hero heads!
  const priorityMoods = [2, 1, 0, 3, 4, 5, 6, 7];

  for (const a of candidates) {
    if (picked.length >= maxHeads) break;
    const ax = mol.coords[3 * a.index], ay = mol.coords[3 * a.index + 1], az = mol.coords[3 * a.index + 2];
    const rank = picked.length;
    // Wild comedic size contrast: first 3 are GIANT emoji heads (2.6–3.0x), next 5 medium (1.8–2.2x), rest tiny cute sidekicks (1.2–1.5x)!
    const scale =
      rank < 3
        ? 2.55 + 0.45 * hash(a.index * 13 + seed)
        : rank < 8
          ? 1.75 + 0.45 * hash(a.index * 17 + seed)
          : 1.18 + 0.36 * hash(a.index * 23 + seed);
    const minDist = rank < 3 ? 3.2 : rank < 8 ? 2.3 : 1.75;

    if (
      picked.some((p) => {
        const d = Math.hypot(mol.coords[3 * p] - ax, mol.coords[3 * p + 1] - ay, mol.coords[3 * p + 2] - az);
        return d < minDist;
      })
    ) {
      continue;
    }

    const mood = rank < 8 ? priorityMoods[rank] : moodOrder[rank % 8];
    const tilt = (hash(a.index * 29 + seed) - 0.5) * 0.44;
    picked.push(a.index);
    headAtoms.set(a.index, scale);
    characters.set(a.index, { atomIndex: a.index, scale, mood, tilt });
  }

  return { headAtoms, pickedAtoms: new Set(picked), characters };
}

/**
 * Populate `aFace` (vec4 per vertex) with exact undistorted 2D front-hemisphere coordinates:
 *   x = fx in [-1, 1] (right on the emoji face, tilted by character's head tilt!)
 *   y = fy in [-1, 1] (up on the emoji face)
 *   z = frontDot (dot(sphereNormal, viewZ); > 0 on front hemisphere facing viewer)
 *   w = 0 for non-face geometry; for emoji heads: (mood + 1) + deterministic hash fraction in [0.05, 0.95]
 */
export function buildFaceAttribute(
  m: MeshData,
  mol: Molecule,
  planOrPicked: FacePlan | Set<number>,
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]],
): Float32Array {
  const n = m.vertexCount;
  const attr = new Float32Array(n * 4);
  const viewX: V = norm(frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(frameAxes?.[2] ?? [0, 0, 1]);

  const chars = planOrPicked instanceof Set ? null : planOrPicked.characters;
  const pickedSet = planOrPicked instanceof Set ? planOrPicked : planOrPicked.pickedAtoms;

  for (let i = 0; i < n; i++) {
    const atomId = Math.round(m.info[4 * i + 1]);
    const atom = mol.atoms[atomId];
    if (!atom || !pickedSet.has(atomId) || Math.abs(m.surf[4 * i] - atom.t) > 1e-3) {
      attr[4 * i + 3] = 0;
      continue;
    }
    const spec = chars?.get(atomId);
    const mood = spec ? spec.mood : atomId % 8;
    const tilt = spec ? spec.tilt : (hash(atomId * 11) - 0.5) * 0.4;

    // Direction from atom center to this sphere vertex (perfectly normalized radial vector!)
    const dx = m.positions[3 * i] - mol.coords[3 * atomId];
    const dy = m.positions[3 * i + 1] - mol.coords[3 * atomId + 1];
    const dz = m.positions[3 * i + 2] - mol.coords[3 * atomId + 2];
    const r = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / r, ny = dy / r, nz = dz / r;

    const rawX = nx * viewX[0] + ny * viewX[1] + nz * viewX[2];
    const rawY = nx * viewY[0] + ny * viewY[1] + nz * viewY[2];
    const front = nx * viewZ[0] + ny * viewZ[1] + nz * viewZ[2];

    // Rotate 2D face coordinates by playful character tilt
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const fx = rawX * ct + rawY * st;
    const fy = -rawX * st + rawY * ct;
    const frac = 0.08 + 0.84 * hash(atomId * 17.3 + mood * 3.1);

    attr[4 * i] = fx;
    attr[4 * i + 1] = fy;
    attr[4 * i + 2] = front;
    attr[4 * i + 3] = mood + 1 + frac;
  }
  return attr;
}

/**
 * Append hilarious real 3D cartoon props directly onto the character heads!
 *   - Devil (mood 2): curved glossy red 3D devil horns sprouting on top of its head! (`ss = 4`)
 *   - Puking (mood 1): 3D splashing bright green/rainbow vomit stream + flying droplets out of its mouth! (`ss = 5`)
 *   - Dizzy (mood 7): 3D orbiting golden cartoon dizzy stars hovering above its head! (`ss = 6`)
 *   - Heart-Eyes (mood 3): 3D puffy red hearts popping out above its cheeks! (`ss = 7`)
 */
export function appendToonProps(
  m: MeshData,
  mol: Molecule,
  plan: FacePlan,
  frameAxes?: [[number, number, number], [number, number, number], [number, number, number]],
): MeshData {
  if (plan.characters.size === 0) return m;
  const viewX: V = norm(frameAxes?.[0] ?? [1, 0, 0]);
  const viewY: V = norm(frameAxes?.[1] ?? [0, 1, 0]);
  const viewZ: V = norm(frameAxes?.[2] ?? [0, 0, 1]);

  const P = Array.from(m.positions);
  const N = Array.from(m.normals);
  const SU = Array.from(m.surf);
  const IN = Array.from(m.info);
  const TG = Array.from(m.tangents);
  const PH = Array.from(m.phys);
  const EL = Array.from(m.elem);
  const RN = Array.from(m.run);
  const CT = Array.from(m.centers);
  const FC = Array.from(m.face ?? new Float32Array(m.vertexCount * 4));
  const IDX = Array.from(m.indices);

  // Measure actual rendered sphere radius per picked atom directly from the mesh
  const headRadius = new Map<number, number>();
  for (let i = 0; i < m.vertexCount; i++) {
    const aid = Math.round(m.info[4 * i + 1]);
    if (!plan.characters.has(aid)) continue;
    const atom = mol.atoms[aid];
    if (!atom || Math.abs(m.surf[4 * i] - atom.t) > 1e-3) continue;
    const r = Math.hypot(
      m.positions[3 * i] - mol.coords[3 * aid],
      m.positions[3 * i + 1] - mol.coords[3 * aid + 1],
      m.positions[3 * i + 2] - mol.coords[3 * aid + 2],
    );
    if (r > (headRadius.get(aid) ?? 0)) headRadius.set(aid, r);
  }

  let pieceId = 1400;

  const pushV = (pos: V, nrm: V, tan: V, ss: number, uVal: number, vVal: number, pid: number) => {
    const id = P.length / 3;
    P.push(pos[0], pos[1], pos[2]);
    N.push(nrm[0], nrm[1], nrm[2]);
    TG.push(tan[0], tan[1], tan[2]);
    SU.push(pid * 10, uVal, vVal, ss);
    IN.push(0, pid, 1, 0);
    PH.push(uVal, vVal, 0, 0);
    EL.push(0.9, 0.2, 0.2, 0.06);
    RN.push(uVal, pid);
    CT.push(pos[0], pos[1], pos[2]);
    FC.push(0, 0, 0, 0);
    return id;
  };

  const addTube = (pts: V[], r0: number, r1: number, segs: number, ss: number, pid: number, lumpy = false) => {
    const M = pts.length;
    if (M < 2) return;
    const base = P.length / 3;
    let w0 = norm(sub(pts[1], pts[0]));
    const ref: V = Math.abs(w0[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
    let uAx = norm(cross(w0, ref));
    let vAx = norm(cross(w0, uAx));
    for (let i = 0; i < M; i++) {
      const f = i / (M - 1);
      const tan = norm(i === 0 ? sub(pts[1], pts[0]) : i === M - 1 ? sub(pts[M - 1], pts[M - 2]) : sub(pts[i + 1], pts[i - 1]));
      const proj = sub(uAx, mul(tan, dot(uAx, tan)));
      if (len(proj) > 1e-4) { uAx = norm(proj); vAx = norm(cross(tan, uAx)); }
      let r = r0 * (1 - f) + r1 * f;
      if (lumpy) r *= 1 + 0.28 * Math.sin(f * Math.PI * 5 + pid);
      if (i === M - 1) r = 0.015;
      for (let j = 0; j <= segs; j++) {
        const ang = (j / segs) * Math.PI * 2;
        const rad = add(mul(uAx, Math.cos(ang)), mul(vAx, Math.sin(ang)));
        pushV(add(pts[i], mul(rad, r)), i === M - 1 ? tan : rad, tan, ss, f, j / segs, pid);
      }
    }
    const stride = segs + 1;
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < segs; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  const addSphere = (ctr: V, r: number, ss: number, pid: number, uVal = 0.5) => {
    const LA = 6, LO = 10;
    const base = P.length / 3;
    for (let i = 0; i <= LA; i++) {
      const v = i / LA, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let j = 0; j <= LO; j++) {
        const u = j / LO, th = u * Math.PI * 2;
        const nrm: V = [sp * Math.cos(th), cp, sp * Math.sin(th)];
        pushV(add(ctr, mul(nrm, r)), nrm, [-Math.sin(th), 0, Math.cos(th)], ss, uVal, v, pid);
      }
    }
    const stride = LO + 1;
    for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) {
      const a0 = base + i * stride + j;
      IDX.push(a0, a0 + 1, a0 + stride, a0 + 1, a0 + stride + 1, a0 + stride);
    }
  };

  /** Add a chunky 3D 5-point golden cartoon star! */
  const addStar = (ctr: V, rOuter: number, ss: number, pid: number) => {
    const rInner = rOuter * 0.44;
    const thick = rOuter * 0.34;
    const fApex = pushV(add(ctr, mul(viewZ, thick)), viewZ, viewX, ss, 0.9, 0.5, pid);
    const bApex = pushV(sub(ctr, mul(viewZ, thick)), mul(viewZ, -1), viewX, ss, 0.9, 0.5, pid);
    const ring: number[] = [];
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + Math.PI / 2;
      const r = k % 2 === 0 ? rOuter : rInner;
      const dir = add(mul(viewX, Math.cos(ang)), mul(viewY, Math.sin(ang)));
      ring.push(pushV(add(ctr, mul(dir, r)), norm(add(dir, mul(viewZ, 0.3))), viewX, ss, 0.5, k / 10, pid));
    }
    for (let k = 0; k < 10; k++) {
      const k1 = (k + 1) % 10;
      IDX.push(fApex, ring[k], ring[k1], bApex, ring[k1], ring[k]);
    }
  };

  for (const spec of plan.characters.values()) {
    const R = headRadius.get(spec.atomIndex) ?? 0.9;
    const ctr: V = [
      mol.coords[3 * spec.atomIndex],
      mol.coords[3 * spec.atomIndex + 1],
      mol.coords[3 * spec.atomIndex + 2],
    ];
    const ct = Math.cos(spec.tilt), st = Math.sin(spec.tilt);
    const hX = add(mul(viewX, ct), mul(viewY, st));
    const hY = add(mul(viewX, -st), mul(viewY, ct));
    const hZ = viewZ;

    if (spec.mood === 2) {
      // 😈 HELL DEVIL: two bold curved 3D glossy red devil horns sprouting on top of the head (`ss = 4`)!
      for (const side of [-1, 1]) {
        const pid = pieceId++;
        const root = add(add(ctr, mul(hX, side * R * 0.52)), mul(hY, R * 0.74));
        const pts: V[] = [];
        for (let k = 0; k <= 6; k++) {
          const f = k / 6;
          // Sweep outward then curve wickedly upward & slightly inward like classic cartoon devil horns!
          const ox = side * R * (0.48 * f - 0.16 * f * f);
          const oy = R * (0.85 * f + 0.25 * f * f);
          const oz = R * (0.18 * Math.sin(f * Math.PI));
          pts.push(add(root, add(add(mul(hX, ox), mul(hY, oy)), mul(hZ, oz))));
        }
        addTube(pts, R * 0.26, R * 0.04, 10, 4, pid, false);
      }
    } else if (spec.mood === 1) {
      // 🤮 PUKING EMOJI: hilarious splashing 3D lime-green & rainbow vomit waterfall gushing out of its mouth (`ss = 5`)!
      const pid = pieceId++;
      const mouth = add(add(ctr, mul(hY, -R * 0.34)), mul(hZ, R * 0.92));
      // Main chunky cascading green vomit waterfall!
      const stream: V[] = [];
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const p = add(
          add(mouth, mul(hZ, R * (0.58 * f))),
          add(mul(hY, -R * (0.18 * f + 1.55 * f * f)), mul(hX, Math.sin(f * 6.0) * R * 0.08)),
        );
        stream.push(p);
      }
      addTube(stream, R * 0.28, R * 0.44, 10, 5, pid, true);
      // Secondary side splash + flying green chunks & rainbow droplets!
      for (let s = 0; s < 5; s++) {
        const f = 0.35 + s * 0.14;
        const sideSpread = ((s % 2 === 0 ? 1 : -1) * (0.28 + 0.18 * hash(spec.atomIndex + s * 7))) * R;
        const dropPos = add(
          add(mouth, mul(hZ, R * (0.45 + f * 0.45))),
          add(mul(hY, -R * (0.4 + f * 1.45)), mul(hX, sideSpread)),
        );
        addSphere(dropPos, R * (0.11 + 0.08 * hash(s * 13 + spec.atomIndex)), 5, pieceId++, s / 5);
      }
    } else if (spec.mood === 7) {
      // 😵 DIZZY EMOJI: 3 orbiting golden 3D cartoon dizzy stars spinning right above its head (`ss = 6`)!
      const haloCtr = add(ctr, mul(hY, R * 1.38));
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + 0.4;
        const sp = add(haloCtr, add(mul(hX, Math.cos(ang) * R * 0.85), mul(hZ, Math.sin(ang) * R * 0.45)));
        addStar(sp, R * 0.28, 6, pieceId++);
      }
    } else if (spec.mood === 3) {
      // 😍 HEART-EYES EMOJI: two cute puffy floating 3D red love bubbles popping above its cheeks (`ss = 7`)!
      for (const side of [-1, 1]) {
        const hPos = add(add(ctr, mul(hX, side * R * 0.92)), add(mul(hY, R * 0.92), mul(hZ, R * 0.25)));
        const rH = R * 0.19;
        const pid = pieceId++;
        addSphere(add(hPos, mul(hX, -rH * 0.55)), rH, 7, pid);
        addSphere(add(hPos, mul(hX, rH * 0.55)), rH, 7, pid);
        addSphere(add(hPos, mul(hY, -rH * 0.65)), rH * 0.95, 7, pid);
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
    face: new Float32Array(FC),
    indices: new Uint32Array(IDX),
    vertexCount: P.length / 3,
  };
}
