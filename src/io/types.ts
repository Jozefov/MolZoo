export type MoleculeFormat = 'sdf' | 'mol' | 'mol2' | 'xyz' | 'pdb' | 'cif' | 'bcif';

export interface RawAtom {
  element: string;
  x: number;
  y: number;
  z: number;
  charge?: number;
  name?: string;
}

export interface RawBond {
  a: number;
  b: number;
  order: 1 | 2 | 3 | 4;
}

export interface RawMolecule {
  id: string;
  title: string;
  format: MoleculeFormat;
  atoms: RawAtom[];
  bonds: RawBond[];
  source?: string;
  pubchemCid?: number;
  smiles?: string;
  inchiKey?: string;
  naturalProductId?: string;
  organism?: string;
  npClass?: string;
  is2D?: boolean;
  notes: string[];
}

export class MoleculeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoleculeParseError';
  }
}
