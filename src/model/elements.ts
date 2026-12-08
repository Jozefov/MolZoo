/**
 * Periodic-table properties for small molecules and natural products:
 * atomic number, atomic mass (Da), covalent radius (Å), van der Waals radius (Å),
 * and publication-tuned CPK colour (sRGB 0..1) legible on white paper.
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
  B:  { symbol: 'B',  z: 5,  mass: 10.81,  covalent: 0.84, vdw: 1.92, cpk: [0.95, 0.68, 0.62] },
  C:  { symbol: 'C',  z: 6,  mass: 12.011, covalent: 0.76, vdw: 1.70, cpk: [0.32, 0.34, 0.38] },
  N:  { symbol: 'N',  z: 7,  mass: 14.007, covalent: 0.71, vdw: 1.55, cpk: [0.22, 0.42, 0.84] },
  O:  { symbol: 'O',  z: 8,  mass: 15.999, covalent: 0.66, vdw: 1.52, cpk: [0.85, 0.22, 0.20] },
  F:  { symbol: 'F',  z: 9,  mass: 18.998, covalent: 0.57, vdw: 1.47, cpk: [0.24, 0.74, 0.44] },
  Na: { symbol: 'Na', z: 11, mass: 22.990, covalent: 1.66, vdw: 2.27, cpk: [0.58, 0.38, 0.88] },
  Mg: { symbol: 'Mg', z: 12, mass: 24.305, covalent: 1.41, vdw: 1.73, cpk: [0.24, 0.72, 0.28] },
  Al: { symbol: 'Al', z: 13, mass: 26.982, covalent: 1.21, vdw: 1.84, cpk: [0.66, 0.62, 0.66] },
  Si: { symbol: 'Si', z: 14, mass: 28.085, covalent: 1.11, vdw: 2.10, cpk: [0.84, 0.66, 0.48] },
  P:  { symbol: 'P',  z: 15, mass: 30.974, covalent: 1.07, vdw: 1.80, cpk: [0.92, 0.50, 0.14] },
  S:  { symbol: 'S',  z: 16, mass: 32.06,  covalent: 1.05, vdw: 1.80, cpk: [0.88, 0.74, 0.18] },
  Cl: { symbol: 'Cl', z: 17, mass: 35.45,  covalent: 1.02, vdw: 1.75, cpk: [0.16, 0.68, 0.34] },
  K:  { symbol: 'K',  z: 19, mass: 39.098, covalent: 2.03, vdw: 2.75, cpk: [0.52, 0.28, 0.80] },
  Ca: { symbol: 'Ca', z: 20, mass: 40.078, covalent: 1.76, vdw: 2.31, cpk: [0.30, 0.76, 0.30] },
  Mn: { symbol: 'Mn', z: 25, mass: 54.938, covalent: 1.39, vdw: 2.00, cpk: [0.60, 0.45, 0.74] },
  Fe: { symbol: 'Fe', z: 26, mass: 55.845, covalent: 1.32, vdw: 2.00, cpk: [0.80, 0.40, 0.22] },
  Co: { symbol: 'Co', z: 27, mass: 58.933, covalent: 1.26, vdw: 2.00, cpk: [0.82, 0.44, 0.56] },
  Ni: { symbol: 'Ni', z: 28, mass: 58.693, covalent: 1.24, vdw: 1.63, cpk: [0.32, 0.74, 0.42] },
  Cu: { symbol: 'Cu', z: 29, mass: 63.546, covalent: 1.32, vdw: 1.40, cpk: [0.78, 0.48, 0.26] },
  Zn: { symbol: 'Zn', z: 30, mass: 65.38,  covalent: 1.22, vdw: 1.39, cpk: [0.48, 0.52, 0.68] },
  Se: { symbol: 'Se', z: 34, mass: 78.971, covalent: 1.20, vdw: 1.90, cpk: [0.90, 0.56, 0.14] },
  Br: { symbol: 'Br', z: 35, mass: 79.904, covalent: 1.20, vdw: 1.85, cpk: [0.64, 0.20, 0.18] },
  I:  { symbol: 'I',  z: 53, mass: 126.90, covalent: 1.39, vdw: 1.98, cpk: [0.54, 0.18, 0.62] },
  Pt: { symbol: 'Pt', z: 78, mass: 195.08, covalent: 1.36, vdw: 1.75, cpk: [0.68, 0.68, 0.76] },
  Au: { symbol: 'Au', z: 79, mass: 196.97, covalent: 1.36, vdw: 1.66, cpk: [0.92, 0.74, 0.24] },
};

const FALLBACK: ElementInfo = {
  symbol: 'X',
  z: 0,
  mass: 12.0,
  covalent: 1.1,
  vdw: 1.75,
  cpk: [0.74, 0.36, 0.68],
};

/** Canonicalize an element symbol (e.g. "CL" -> "Cl", "c" -> "C", "FE" -> "Fe"). */
export function normalizeElement(raw: string): string {
  const s = raw.trim().replace(/[^A-Za-z]/g, '');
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
