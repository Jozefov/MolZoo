/**
 * Periodic-table properties for small molecules, natural products, and organometallics:
 * atomic number, IUPAC standard atomic mass (Da), Cordero covalent radius (Å),
 * van der Waals radius (Å), and publication-tuned CPK colour (sRGB 0..1) legible on white paper.
 */
export interface ElementInfo {
  symbol: string;
  z: number;
  mass: number;
  covalent: number;
  vdw: number;
  /** sRGB 0..1 */
  cpk: [number, number, number];
}

const TABLE: Record<string, ElementInfo> = {
  H:  { symbol: 'H',  z: 1,  mass: 1.008,  covalent: 0.31, vdw: 1.20, cpk: [0.86, 0.87, 0.89] },
  D:  { symbol: 'D',  z: 1,  mass: 2.014,  covalent: 0.31, vdw: 1.20, cpk: [0.80, 0.84, 0.90] },
  He: { symbol: 'He', z: 2,  mass: 4.003,  covalent: 0.28, vdw: 1.40, cpk: [0.76, 0.92, 0.96] },
  Li: { symbol: 'Li', z: 3,  mass: 6.94,   covalent: 1.28, vdw: 1.82, cpk: [0.72, 0.46, 0.92] },
  Be: { symbol: 'Be', z: 4,  mass: 9.012,  covalent: 0.96, vdw: 1.53, cpk: [0.58, 0.86, 0.28] },
  B:  { symbol: 'B',  z: 5,  mass: 10.81,  covalent: 0.84, vdw: 1.92, cpk: [0.95, 0.68, 0.62] },
  C:  { symbol: 'C',  z: 6,  mass: 12.011, covalent: 0.76, vdw: 1.70, cpk: [0.32, 0.34, 0.38] },
  N:  { symbol: 'N',  z: 7,  mass: 14.007, covalent: 0.71, vdw: 1.55, cpk: [0.22, 0.42, 0.84] },
  O:  { symbol: 'O',  z: 8,  mass: 15.999, covalent: 0.66, vdw: 1.52, cpk: [0.85, 0.22, 0.20] },
  F:  { symbol: 'F',  z: 9,  mass: 18.998, covalent: 0.57, vdw: 1.47, cpk: [0.24, 0.74, 0.44] },
  Ne: { symbol: 'Ne', z: 10, mass: 20.180, covalent: 0.58, vdw: 1.54, cpk: [0.68, 0.86, 0.95] },
  Na: { symbol: 'Na', z: 11, mass: 22.990, covalent: 1.66, vdw: 2.27, cpk: [0.58, 0.38, 0.88] },
  Mg: { symbol: 'Mg', z: 12, mass: 24.305, covalent: 1.41, vdw: 1.73, cpk: [0.24, 0.72, 0.28] },
  Al: { symbol: 'Al', z: 13, mass: 26.982, covalent: 1.21, vdw: 1.84, cpk: [0.66, 0.62, 0.66] },
  Si: { symbol: 'Si', z: 14, mass: 28.085, covalent: 1.11, vdw: 2.10, cpk: [0.84, 0.66, 0.48] },
  P:  { symbol: 'P',  z: 15, mass: 30.974, covalent: 1.07, vdw: 1.80, cpk: [0.92, 0.50, 0.14] },
  S:  { symbol: 'S',  z: 16, mass: 32.06,  covalent: 1.05, vdw: 1.80, cpk: [0.88, 0.74, 0.18] },
  Cl: { symbol: 'Cl', z: 17, mass: 35.45,  covalent: 1.02, vdw: 1.75, cpk: [0.16, 0.68, 0.34] },
  Ar: { symbol: 'Ar', z: 18, mass: 39.948, covalent: 1.06, vdw: 1.88, cpk: [0.52, 0.80, 0.88] },
  K:  { symbol: 'K',  z: 19, mass: 39.098, covalent: 2.03, vdw: 2.75, cpk: [0.52, 0.28, 0.80] },
  Ca: { symbol: 'Ca', z: 20, mass: 40.078, covalent: 1.76, vdw: 2.31, cpk: [0.30, 0.76, 0.30] },
  Sc: { symbol: 'Sc', z: 21, mass: 44.956, covalent: 1.70, vdw: 2.11, cpk: [0.76, 0.76, 0.80] },
  Ti: { symbol: 'Ti', z: 22, mass: 47.867, covalent: 1.60, vdw: 2.00, cpk: [0.68, 0.70, 0.74] },
  V:  { symbol: 'V',  z: 23, mass: 50.942, covalent: 1.53, vdw: 2.00, cpk: [0.60, 0.60, 0.66] },
  Cr: { symbol: 'Cr', z: 24, mass: 51.996, covalent: 1.39, vdw: 2.00, cpk: [0.52, 0.58, 0.74] },
  Mn: { symbol: 'Mn', z: 25, mass: 54.938, covalent: 1.39, vdw: 2.00, cpk: [0.60, 0.45, 0.74] },
  Fe: { symbol: 'Fe', z: 26, mass: 55.845, covalent: 1.32, vdw: 2.00, cpk: [0.80, 0.40, 0.22] },
  Co: { symbol: 'Co', z: 27, mass: 58.933, covalent: 1.26, vdw: 2.00, cpk: [0.82, 0.44, 0.56] },
  Ni: { symbol: 'Ni', z: 28, mass: 58.693, covalent: 1.24, vdw: 1.63, cpk: [0.32, 0.74, 0.42] },
  Cu: { symbol: 'Cu', z: 29, mass: 63.546, covalent: 1.32, vdw: 1.40, cpk: [0.78, 0.48, 0.26] },
  Zn: { symbol: 'Zn', z: 30, mass: 65.38,  covalent: 1.22, vdw: 1.39, cpk: [0.48, 0.52, 0.68] },
  Ga: { symbol: 'Ga', z: 31, mass: 69.723, covalent: 1.22, vdw: 1.87, cpk: [0.72, 0.52, 0.54] },
  Ge: { symbol: 'Ge', z: 32, mass: 72.630, covalent: 1.20, vdw: 2.11, cpk: [0.42, 0.56, 0.56] },
  As: { symbol: 'As', z: 33, mass: 74.922, covalent: 1.19, vdw: 1.85, cpk: [0.68, 0.46, 0.80] },
  Se: { symbol: 'Se', z: 34, mass: 78.971, covalent: 1.20, vdw: 1.90, cpk: [0.90, 0.56, 0.14] },
  Br: { symbol: 'Br', z: 35, mass: 79.904, covalent: 1.20, vdw: 1.85, cpk: [0.64, 0.20, 0.18] },
  Kr: { symbol: 'Kr', z: 36, mass: 83.798, covalent: 1.16, vdw: 2.02, cpk: [0.38, 0.68, 0.80] },
  Rb: { symbol: 'Rb', z: 37, mass: 85.468, covalent: 2.20, vdw: 3.03, cpk: [0.44, 0.22, 0.68] },
  Sr: { symbol: 'Sr', z: 38, mass: 87.62,  covalent: 1.95, vdw: 2.49, cpk: [0.16, 0.74, 0.26] },
  Y:  { symbol: 'Y',  z: 39, mass: 88.906, covalent: 1.90, vdw: 2.19, cpk: [0.56, 0.84, 0.86] },
  Zr: { symbol: 'Zr', z: 40, mass: 91.224, covalent: 1.75, vdw: 2.06, cpk: [0.56, 0.76, 0.78] },
  Nb: { symbol: 'Nb', z: 41, mass: 92.906, covalent: 1.64, vdw: 2.07, cpk: [0.44, 0.72, 0.76] },
  Mo: { symbol: 'Mo', z: 42, mass: 95.95,  covalent: 1.54, vdw: 2.09, cpk: [0.34, 0.66, 0.68] },
  Tc: { symbol: 'Tc', z: 43, mass: 98.0,   covalent: 1.47, vdw: 2.09, cpk: [0.24, 0.58, 0.62] },
  Ru: { symbol: 'Ru', z: 44, mass: 101.07, covalent: 1.46, vdw: 2.07, cpk: [0.18, 0.54, 0.60] },
  Rh: { symbol: 'Rh', z: 45, mass: 102.91, covalent: 1.42, vdw: 1.95, cpk: [0.10, 0.48, 0.54] },
  Pd: { symbol: 'Pd', z: 46, mass: 106.42, covalent: 1.39, vdw: 1.63, cpk: [0.10, 0.42, 0.52] },
  Ag: { symbol: 'Ag', z: 47, mass: 107.87, covalent: 1.45, vdw: 1.72, cpk: [0.74, 0.76, 0.80] },
  Cd: { symbol: 'Cd', z: 48, mass: 112.41, covalent: 1.44, vdw: 1.58, cpk: [0.88, 0.78, 0.52] },
  In: { symbol: 'In', z: 49, mass: 114.82, covalent: 1.42, vdw: 1.93, cpk: [0.64, 0.46, 0.46] },
  Sn: { symbol: 'Sn', z: 50, mass: 118.71, covalent: 1.39, vdw: 2.17, cpk: [0.44, 0.50, 0.54] },
  Sb: { symbol: 'Sb', z: 51, mass: 121.76, covalent: 1.39, vdw: 2.06, cpk: [0.60, 0.40, 0.70] },
  Te: { symbol: 'Te', z: 52, mass: 127.60, covalent: 1.38, vdw: 2.06, cpk: [0.80, 0.48, 0.14] },
  I:  { symbol: 'I',  z: 53, mass: 126.90, covalent: 1.39, vdw: 1.98, cpk: [0.54, 0.18, 0.62] },
  Xe: { symbol: 'Xe', z: 54, mass: 131.29, covalent: 1.40, vdw: 2.16, cpk: [0.28, 0.58, 0.72] },
  Cs: { symbol: 'Cs', z: 55, mass: 132.91, covalent: 2.44, vdw: 3.43, cpk: [0.36, 0.14, 0.56] },
  Ba: { symbol: 'Ba', z: 56, mass: 137.33, covalent: 2.15, vdw: 2.68, cpk: [0.12, 0.68, 0.20] },
  La: { symbol: 'La', z: 57, mass: 138.91, covalent: 2.07, vdw: 2.40, cpk: [0.44, 0.76, 0.88] },
  Ce: { symbol: 'Ce', z: 58, mass: 140.12, covalent: 2.04, vdw: 2.35, cpk: [0.88, 0.86, 0.68] },
  Gd: { symbol: 'Gd', z: 64, mass: 157.25, covalent: 1.96, vdw: 2.37, cpk: [0.32, 0.84, 0.66] },
  Hf: { symbol: 'Hf', z: 72, mass: 178.49, covalent: 1.75, vdw: 2.12, cpk: [0.32, 0.70, 0.88] },
  Ta: { symbol: 'Ta', z: 73, mass: 180.95, covalent: 1.70, vdw: 2.17, cpk: [0.32, 0.62, 0.86] },
  W:  { symbol: 'W',  z: 74, mass: 183.84, covalent: 1.62, vdw: 2.10, cpk: [0.20, 0.54, 0.78] },
  Re: { symbol: 'Re', z: 75, mass: 186.21, covalent: 1.51, vdw: 2.05, cpk: [0.20, 0.48, 0.68] },
  Os: { symbol: 'Os', z: 76, mass: 190.23, covalent: 1.44, vdw: 2.00, cpk: [0.18, 0.42, 0.60] },
  Ir: { symbol: 'Ir', z: 77, mass: 192.22, covalent: 1.41, vdw: 2.00, cpk: [0.16, 0.36, 0.54] },
  Pt: { symbol: 'Pt', z: 78, mass: 195.08, covalent: 1.36, vdw: 1.75, cpk: [0.68, 0.68, 0.76] },
  Au: { symbol: 'Au', z: 79, mass: 196.97, covalent: 1.36, vdw: 1.66, cpk: [0.92, 0.74, 0.24] },
  Hg: { symbol: 'Hg', z: 80, mass: 200.59, covalent: 1.32, vdw: 1.55, cpk: [0.66, 0.66, 0.74] },
  Tl: { symbol: 'Tl', z: 81, mass: 204.38, covalent: 1.45, vdw: 1.96, cpk: [0.62, 0.36, 0.32] },
  Pb: { symbol: 'Pb', z: 82, mass: 207.2,  covalent: 1.46, vdw: 2.02, cpk: [0.36, 0.36, 0.40] },
  Bi: { symbol: 'Bi', z: 83, mass: 208.98, covalent: 1.48, vdw: 2.07, cpk: [0.60, 0.34, 0.68] },
  U:  { symbol: 'U',  z: 92, mass: 238.03, covalent: 1.96, vdw: 1.86, cpk: [0.14, 0.56, 0.84] },
};

const Z_TO_SYMBOL = new Map<number, string>();
for (const info of Object.values(TABLE)) {
  if (info.symbol !== 'D' && !Z_TO_SYMBOL.has(info.z)) Z_TO_SYMBOL.set(info.z, info.symbol);
}

const FALLBACK: ElementInfo = {
  symbol: 'X',
  z: 0,
  mass: 12.0,
  covalent: 1.1,
  vdw: 1.75,
  cpk: [0.74, 0.36, 0.68],
};

/** Resolve an atomic number (e.g. 6 -> "C", 27 -> "Co") for QM XYZ files. */
export function elementByZ(z: number): string | null {
  return Z_TO_SYMBOL.get(Math.round(z)) ?? null;
}

/** Canonicalize an element symbol or atomic number (e.g. "CL" -> "Cl", "6" -> "C", "FE" -> "Fe"). */
export function normalizeElement(raw: string): string {
  const t = raw.trim();
  if (/^\d+$/.test(t)) {
    const byZ = elementByZ(parseInt(t, 10));
    if (byZ) return byZ;
  }
  const s = t.replace(/[^A-Za-z]/g, '');
  if (!s) return 'C';
  if (s.length === 1) return s.toUpperCase();
  const two = s[0].toUpperCase() + s[1].toLowerCase();
  if (TABLE[two]) return two;
  const one = s[0].toUpperCase();
  if (TABLE[one]) return one;
  return two;
}

export function elementInfo(el: string): ElementInfo {
  const norm = normalizeElement(el);
  return TABLE[norm] ?? { ...FALLBACK, symbol: norm };
}

export function isHeavyAtom(el: string): boolean {
  const n = normalizeElement(el);
  return n !== 'H' && n !== 'D';
}

export function isHeteroElement(el: string): boolean {
  const n = normalizeElement(el);
  return n !== 'C' && n !== 'H' && n !== 'D';
}
