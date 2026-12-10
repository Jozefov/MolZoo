import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMolecule, serializeSdf } from '../src/io/load';
import { coordinateFingerprint } from '../src/model/molecule';
import { buildMoleculeMesh, flatten } from '../src/geometry/moleculeMesh';
import { AbstractKind, buildAbstractMesh } from '../src/geometry/abstractMesh';
import { buildFlowRibbon } from '../src/geometry/flowRibbon';
import { buildFurMesh } from '../src/geometry/furMesh';
import { buildCoralMesh } from '../src/geometry/coralMesh';
import { buildOrigamiMesh } from '../src/geometry/origamiMesh';
import { buildWoodMesh } from '../src/geometry/woodMesh';
import { buildBalloonMesh } from '../src/geometry/balloonMesh';
import { buildTerrariumMesh } from '../src/geometry/terrariumMesh';
import { buildBotanicalMesh } from '../src/geometry/botanicalMesh';
import { buildIceMesh } from '../src/geometry/iceMesh';
import { buildSlovakFolkMesh } from '../src/geometry/slovakFolkMesh';
import { buildCicmanyMesh } from '../src/geometry/cicmanyMesh';
import { buildKompotMesh } from '../src/geometry/kompotMesh';
import { buildBorneoMesh } from '../src/geometry/borneoMesh';
import { buildDimSumMesh } from '../src/geometry/dimsumMesh';
import { buildSpaghettiMesh } from '../src/geometry/spaghettiMesh';
import { buildChildrenMesh } from '../src/geometry/childrenMesh';
import { buildChristmasMesh, buildHalloweenMesh, buildValentineMesh, buildEasterMesh } from '../src/geometry/holidayMesh';
import { appendPainterArt, PainterArtKind } from '../src/geometry/painterArtMesh';
import { appendToonProps, buildFaceAttribute, planFaces } from '../src/geometry/faces';
import { buildSurface } from '../src/geometry/surface';
import { meltMesh } from '../src/geometry/dali';
import { cubistMesh } from '../src/geometry/cubist';
import { splatterMesh } from '../src/geometry/splatter';
import { principalFrame } from '../src/geometry/frame';
import { allStyles } from '../src/art/registry';
import { CURATED_SAMPLES } from '../src/io/naturalProducts';

const samplePath = (file: string) => join(process.cwd(), 'public', 'samples', file);

describe('Small-molecule parsers & model', () => {
  it('parses all 20 bundled natural-product 3D SDF samples cleanly', () => {
    expect(CURATED_SAMPLES.length).toBe(20);
    for (const s of CURATED_SAMPLES) {
      const text = readFileSync(samplePath(s.file!), 'utf8');
      const mol = loadMolecule(text, s.file!);
      expect(mol.atoms.length).toBeGreaterThan(10);
      expect(mol.heavyAtomCount).toBeGreaterThan(5);
      expect(mol.bonds.length).toBeGreaterThan(10);
      expect(mol.is2D).toBe(false);
    }
  });

  it('handles fixed-width V2000 counts > 99 atoms (Paclitaxel & Erythromycin)', () => {
    const taxol = loadMolecule(readFileSync(samplePath('paclitaxel.sdf'), 'utf8'), 'paclitaxel.sdf');
    expect(taxol.atoms.length).toBe(113);
    expect(taxol.bonds.length).toBe(119);
    expect(taxol.formula).toBe('C47H51NO14');
    expect(taxol.rings.length).toBeGreaterThanOrEqual(6);
    expect(taxol.rings.filter((r) => r.isAromatic).length).toBe(3);

    const ery = loadMolecule(readFileSync(samplePath('erythromycin.sdf'), 'utf8'), 'erythromycin.sdf');
    expect(ery.atoms.length).toBe(118);
    expect(ery.bonds.length).toBe(120);
  });

  it('parses XYZ files and automatically infers covalent bonds', () => {
    const waterXyz = `3\nWater molecule\nO 0.0000 0.0000 0.0000\nH 0.7570 0.5860 0.0000\nH -0.7570 0.5860 0.0000\n`;
    const mol = loadMolecule(waterXyz, 'water.xyz');
    expect(mol.formula).toBe('H2O');
    expect(mol.bonds.length).toBe(2);
    expect(mol.components.length).toBe(1);
  });

  it('parses Tripos MOL2 files including aromatic bonds', () => {
    const mol2 = `@<TRIPOS>MOLECULE\nbenzene\n6 6 0 0 0\nSMALL\nNO_CHARGES\n\n@<TRIPOS>ATOM\n1 C1 1.40 0.00 0.00 C.ar\n2 C2 0.70 1.21 0.00 C.ar\n3 C3 -0.70 1.21 0.00 C.ar\n4 C4 -1.40 0.00 0.00 C.ar\n5 C5 -0.70 -1.21 0.00 C.ar\n6 C6 0.70 -1.21 0.00 C.ar\n@<TRIPOS>BOND\n1 1 2 ar\n2 2 3 ar\n3 3 4 ar\n4 4 5 ar\n5 5 6 ar\n6 6 1 ar\n`;
    const mol = loadMolecule(mol2, 'benzene.mol2');
    expect(mol.formula).toBe('C6');
    expect(mol.rings.length).toBe(1);
    expect(mol.rings[0].isAromatic).toBe(true);
  });

  it('parses MDL V3000 SDF (with continuation & charges) and round-trips serializeSdf cleanly', () => {
    const v3000 = [
      'acetate-v3000',
      '  RDKit          3D',
      '',
      '  0  0  0  0  0  0  0  0  0  0999 V3000',
      'M  V30 BEGIN CTAB',
      'M  V30 COUNTS 4 3 0 0 0',
      'M  V30 BEGIN ATOM',
      'M  V30 1 C 0.0000 0.0000 0.0000 0',
      'M  V30 2 C 1.5000 0.0000 0.0000 0',
      'M  V30 3 O 2.1000 1.1000 0.0000 0',
      'M  V30 4 O 2.1000 -1.1000 -',
      'M  V30 0.0000 0 CHG=-1',
      'M  V30 END ATOM',
      'M  V30 BEGIN BOND',
      'M  V30 1 1 1 2',
      'M  V30 2 2 2 3',
      'M  V30 3 1 2 4',
      'M  V30 END BOND',
      'M  V30 END CTAB',
      'M  END',
      '$$$$',
    ].join('\n');
    const mol = loadMolecule(v3000, 'acetate.sdf');
    expect(mol.formula).toBe('C2O2');
    expect(mol.atoms[3].charge).toBe(-1);
    expect(mol.bonds[1].order).toBe(2);

    const exported = serializeSdf(mol);
    const reloaded = loadMolecule(exported, 'reloaded.sdf');
    expect(reloaded.formula).toBe('C2O2');
    expect(reloaded.atoms[3].charge).toBe(-1);
    expect(coordinateFingerprint(reloaded)).toBe(coordinateFingerprint(mol));
  });

  it('parses QM atomic-number XYZ & multi-frame XYZ trajectories cleanly', () => {
    const qmXyz = [
      '3',
      'Frame 1 CO2',
      '6 0.0000 0.0000 0.0000',
      '8 1.1600 0.0000 0.0000',
      '8 -1.1600 0.0000 0.0000',
      '3',
      'Frame 2 CO2',
      '6 0.0000 0.0000 0.0000',
      '8 1.1800 0.0000 0.0000',
      '8 -1.1800 0.0000 0.0000',
    ].join('\n');
    const mol = loadMolecule(qmXyz, 'co2.xyz');
    expect(mol.formula).toBe('CO2');
    expect(mol.bonds.length).toBe(2);
    expect(mol.notes.some((n) => n.includes('2 frames'))).toBe(true);
  });

  it('parses both fractional crystallographic CIF and RCSB CCD mmCIF cleanly', () => {
    const fracCif = [
      'data_ethanol',
      '_cell_length_a 10.0',
      '_cell_length_b 10.0',
      '_cell_length_c 10.0',
      '_cell_angle_alpha 90',
      '_cell_angle_beta 90',
      '_cell_angle_gamma 90',
      'loop_',
      '_atom_site_label',
      '_atom_site_type_symbol',
      '_atom_site_fract_x',
      '_atom_site_fract_y',
      '_atom_site_fract_z',
      'C1 C 0.0000(1) 0.0000 0.0000',
      'C2 C 0.1520(2) 0.0000 0.0000',
      'O1 O 0.2100(3) 0.1250 0.0000',
    ].join('\n');
    const mol = loadMolecule(fracCif, 'ethanol.cif');
    expect(mol.formula).toBe('C2O');
    expect(mol.bonds.length).toBe(2);

    const ccdCif = [
      'data_CO',
      'loop_',
      '_chem_comp_atom.atom_id',
      '_chem_comp_atom.type_symbol',
      '_chem_comp_atom.pdbx_model_Cartn_x_ideal',
      '_chem_comp_atom.pdbx_model_Cartn_y_ideal',
      '_chem_comp_atom.pdbx_model_Cartn_z_ideal',
      'C1 C 0.0 0.0 0.0',
      'O1 O 1.13 0.0 0.0',
      'loop_',
      '_chem_comp_bond.atom_id_1',
      '_chem_comp_bond.atom_id_2',
      '_chem_comp_bond.value_order',
      'C1 O1 TRIP',
    ].join('\n');
    const co = loadMolecule(ccdCif, 'co.mmcif');
    expect(co.formula).toBe('CO');
    expect(co.bonds[0].order).toBe(3);
  });

  it('disambiguates PDB column 13-14 elements (CA carbon vs Calcium, HG hydrogen vs Mercury) and double CONECT', () => {
    const pdb = [
      'HETATM    1  CA  LIG A   1       0.000   0.000   0.000  1.00  0.00',
      'HETATM    2  O1  LIG A   1       1.220   0.000   0.000  1.00  0.00',
      'HETATM    3  HG1 LIG A   1      -0.600   0.900   0.000  1.00  0.00',
      'HETATM    4 CA   ION A   2       5.000   0.000   0.000  1.00  0.00',
      'CONECT    1    2    2    3',
      'CONECT    2    1    1',
      'END',
    ].join('\n');
    const mol = loadMolecule(pdb, 'test.pdb');
    expect(mol.atoms.map((a) => a.element)).toEqual(['C', 'O', 'H', 'Ca']);
    const coBond = mol.bonds.find((b) => (b.a === 0 && b.b === 1) || (b.a === 1 && b.b === 0));
    expect(coBond?.order).toBe(2);
  });

  it('computes accurate molecular weights for large organometallic natural products (Vitamin B12 & Chlorophyll a)', () => {
    const b12 = loadMolecule(readFileSync(samplePath('vitamin-b12.sdf'), 'utf8'), 'vitamin-b12.sdf');
    expect(b12.atoms.some((a) => a.element === 'Co')).toBe(true);
    expect(b12.molecularWeight).toBeGreaterThan(1300);

    const cla = loadMolecule(readFileSync(samplePath('chlorophyll-a.sdf'), 'utf8'), 'chlorophyll-a.sdf');
    expect(cla.atoms.some((a) => a.element === 'Mg')).toBe(true);
    expect(cla.molecularWeight).toBeGreaterThan(880);
  });
});

describe('Geometry builders & coordinate immutability', () => {
  it('never mutates atomic coordinates across all representations, surface, and art deformations', () => {
    const mol = loadMolecule(readFileSync(samplePath('caffeine.sdf'), 'utf8'), 'caffeine.sdf');
    const before = coordinateFingerprint(mol);
    const frame = principalFrame(mol);

    const bs = buildMoleculeMesh(mol, { representation: 'ball-stick', frameAxes: frame.axes });
    const st = buildMoleculeMesh(mol, { representation: 'sticks', frameAxes: frame.axes });
    const sf = buildMoleculeMesh(mol, { representation: 'spacefill', frameAxes: frame.axes });
    const art = buildMoleculeMesh(mol, {
      representation: 'ball-stick',
      frameAxes: frame.axes,
      art: { ringMedallions: true, heteroSwell: 1.3, bondPinch: 0.3 },
    });
    const surf = buildSurface(mol, { sigma: 0.78, iso: 0.25, spacing: 0.26, bondBridges: true, budding: 0.5, irregular: 0.4 });
    const flat = flatten(cubistMesh(bs, { amount: 0.8, seed: 7 }));
    const melted = meltMesh(bs, { amount: 0.7, gravity: [0, -1, 0], seed: 7, scale: frame.radius });
    const splat = splatterMesh(bs, mol, { seed: 7, layers: 5, drops: 4 }, frame.radius);
    const flow = buildFlowRibbon(mol, { width: 0.7, thickness: 0.16, frameAxes: frame.axes });
    const flowArt = buildFlowRibbon(mol, { width: 0.9, thickness: 0.2, flare: 0.8, wave: { amp: 0.5, freq: 0.8 }, frameAxes: frame.axes });
    const abstractMeshes = (['crystal', 'origami', 'balloon', 'totem', 'bubbles', 'ribbon'] as AbstractKind[]).map((kind) =>
      buildAbstractMesh(mol, { kind, seed: 7, frameAxes: frame.axes }),
    );
    const fur = buildFurMesh(mol, { strands: 800, seed: 7, frameAxes: frame.axes });
    const coral = buildCoralMesh(mol, { antlers: 8, corallites: 6, plates: 4, anemones: 4, seed: 7 });
    const origami = buildOrigamiMesh(mol, { seed: 7, frameAxes: frame.axes });
    const wood = buildWoodMesh(mol, { seed: 7, frameAxes: frame.axes });
    const balloon = buildBalloonMesh(mol, { seed: 7, frameAxes: frame.axes });
    const terrarium = buildTerrariumMesh(mol, { grassCount: 1000, stumps: 2, mushrooms: 3, flowers: 5, seed: 7, frameAxes: frame.axes });
    const botanical = buildBotanicalMesh(mol, { roses: 4, seed: 7, frameAxes: frame.axes });
    const ice = buildIceMesh(mol, { icicles: 8, snowflakes: 4, frostSpikes: 6, seed: 7, frameAxes: frame.axes });
    const slovakFolk = buildSlovakFolkMesh(mol, { seed: 7, frameAxes: frame.axes });
    const cicmany = buildCicmanyMesh(mol, { seed: 7, frameAxes: frame.axes });
    const kompot = buildKompotMesh(mol, { seed: 7, frameAxes: frame.axes });
    const borneo = buildBorneoMesh(mol, { furStrands: 600, seed: 7, frameAxes: frame.axes });
    const dimsum = buildDimSumMesh(mol, { seed: 7, frameAxes: frame.axes });
    const spaghetti = buildSpaghettiMesh(mol, { strands: 3, seed: 7, frameAxes: frame.axes });
    const children = buildChildrenMesh(mol, { seed: 7, frameAxes: frame.axes });
    const christmas = buildChristmasMesh(mol, { seed: 7, frameAxes: frame.axes });
    const halloween = buildHalloweenMesh(mol, { seed: 7, frameAxes: frame.axes });
    const valentine = buildValentineMesh(mol, { seed: 7, frameAxes: frame.axes });
    const easter = buildEasterMesh(mol, { seed: 7, frameAxes: frame.axes });
    const painterMeshes = (['dali', 'vangogh', 'hokusai', 'klimt', 'monet', 'picasso', 'sumie', 'kandinsky', 'okeeffe', 'schiele', 'davinci', 'warhol', 'mondrian', 'matisse', 'basquiat'] as PainterArtKind[]).map(
      (kind) => appendPainterArt(flow, mol, kind, { seed: 7, radius: frame.radius, frameAxes: frame.axes }),
    );
    const facePlan = planFaces(mol, frame.axes[2], 7);
    const toonBase = buildMoleculeMesh(mol, { representation: 'ball-stick', frameAxes: frame.axes, art: { headAtoms: facePlan.headAtoms } });
    toonBase.face = buildFaceAttribute(toonBase, mol, facePlan, frame.axes);
    const toonWithProps = appendToonProps(toonBase, mol, facePlan, frame.axes);

    for (const mesh of [bs, st, sf, art, surf, flat, melted, splat, flow, flowArt, ...abstractMeshes, fur, coral, origami, wood, balloon, terrarium, botanical, ice, slovakFolk, cicmany, kompot, borneo, dimsum, spaghetti, children, christmas, halloween, valentine, easter, ...painterMeshes, toonWithProps]) {
      expect(mesh.vertexCount).toBeGreaterThan(100);
      expect(mesh.indices.length).toBeGreaterThan(100);
      expect(mesh.elem.length).toBe(mesh.vertexCount * 4);
    }
    expect(coordinateFingerprint(mol)).toBe(before);
  });

  it('registers all 47 styles with unique ids', () => {
    const styles = allStyles();
    expect(styles.length).toBe(47);
    const ids = new Set(styles.map((s) => s.id));
    expect(ids.size).toBe(47);
  });
});
