import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMolecule } from '../src/io/load';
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
  it('parses all 15 bundled natural-product 3D SDF samples cleanly', () => {
    expect(CURATED_SAMPLES.length).toBe(15);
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
    const painterMeshes = (['dali', 'vangogh', 'hokusai', 'klimt', 'monet', 'picasso', 'sumie', 'kandinsky'] as PainterArtKind[]).map(
      (kind) => appendPainterArt(flow, mol, kind, { seed: 7, radius: frame.radius, frameAxes: frame.axes }),
    );
    const facePlan = planFaces(mol, frame.axes[2], 7);
    const toonBase = buildMoleculeMesh(mol, { representation: 'ball-stick', frameAxes: frame.axes, art: { headAtoms: facePlan.headAtoms } });
    toonBase.face = buildFaceAttribute(toonBase, mol, facePlan, frame.axes);
    const toonWithProps = appendToonProps(toonBase, mol, facePlan, frame.axes);

    for (const mesh of [bs, st, sf, art, surf, flat, melted, splat, flow, flowArt, ...abstractMeshes, fur, coral, origami, wood, balloon, terrarium, botanical, ...painterMeshes, toonWithProps]) {
      expect(mesh.vertexCount).toBeGreaterThan(100);
      expect(mesh.indices.length).toBeGreaterThan(100);
      expect(mesh.elem.length).toBe(mesh.vertexCount * 4);
    }
    expect(coordinateFingerprint(mol)).toBe(before);
  });

  it('registers all 35 styles with unique ids', () => {
    const styles = allStyles();
    expect(styles.length).toBe(35);
    const ids = new Set(styles.map((s) => s.id));
    expect(ids.size).toBe(35);
  });
});
