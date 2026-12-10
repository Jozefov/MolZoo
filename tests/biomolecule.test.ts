import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadMoleculeFromBytes, serializePdb, loadMolecule } from '../src/io/load';
import { coordinateFingerprint } from '../src/model/molecule';
import { assignSecondaryStructure } from '../src/geometry/dssp';
import { buildProteinRibbon } from '../src/geometry/proteinRibbon';
import { buildNucleicMesh } from '../src/geometry/nucleicMesh';
import { buildMacroSurface } from '../src/geometry/macroSurface';
import { buildPocketMesh } from '../src/geometry/pocketMesh';
import { buildMacroLayerMesh } from '../src/geometry/macroArtMesh';
import { principalFrame } from '../src/geometry/frame';
import { getStyle } from '../src/art/registry';

const bioPath = (file: string) => join(process.cwd(), 'public', 'samples', 'bio', file);

describe('Biomolecular parsers, DSSP, and binding pockets', () => {
  it('parses all 14 bundled Proteins, DNA, RNA, and Complexes (.cif.gz) cleanly', async () => {
    const cases: { file: string; modality: string; minRes: number }[] = [
      { file: '1TIM.cif.gz', modality: 'protein', minRes: 400 },
      { file: '1EMA.cif.gz', modality: 'protein', minRes: 200 },
      { file: '1UBQ.cif.gz', modality: 'protein', minRes: 70 },
      { file: '4HHB.cif.gz', modality: 'complex', minRes: 500 }, // 4 chains + 4 Heme ligands!
      { file: 'AF-P04637.cif.gz', modality: 'protein', minRes: 350 },
      { file: '1BNA.cif.gz', modality: 'nucleic', minRes: 20 },
      { file: '1EHZ.cif.gz', modality: 'nucleic', minRes: 70 },
      { file: '2GIS.cif.gz', modality: 'complex', minRes: 80 }, // RNA riboswitch + SAM ligand!
      { file: '1KF1.cif.gz', modality: 'nucleic', minRes: 18 },
      { file: '1HSG.cif.gz', modality: 'complex', minRes: 190 }, // HIV Protease + Indinavir!
      { file: '1ZAA.cif.gz', modality: 'complex', minRes: 90 },  // Zinc Finger + DNA + Zn!
      { file: '7E23.cif.gz', modality: 'complex', minRes: 250 }, // Antibody/Nanobody + Spike RBD!
      { file: '5T35.cif.gz', modality: 'complex', minRes: 400 }, // PROTAC ternary complex!
      { file: '4OO8.cif.gz', modality: 'complex', minRes: 1200 }, // CRISPR-Cas9 + sgRNA + DNA!
    ];

    for (const c of cases) {
      const bytes = readFileSync(bioPath(c.file));
      const mol = await loadMoleculeFromBytes(bytes, c.file);
      expect(mol.bio).toBeDefined();
      expect(mol.bio!.modality).toBe(c.modality);
      expect(mol.bio!.residues.length).toBeGreaterThanOrEqual(c.minRes);
      expect(mol.bio!.entities.length).toBeGreaterThanOrEqual(1);
      expect(mol.components.length).toBe(mol.bio!.entities.length);
      expect(mol.heavyAtomCount).toBeGreaterThan(200);
    }
  });

  it('detects AlphaFold pLDDT confidence and runs client-side Kabsch-Sander DSSP accurately on AF-P04637 & 1UBQ', async () => {
    const af = await loadMoleculeFromBytes(readFileSync(bioPath('AF-P04637.cif.gz')), 'AF-P04637.cif.gz');
    expect(af.bio!.isPredictedConfidence).toBe(true);
    expect(af.bio!.uniprotId).toBe('P04637');
    const helices = af.bio!.residues.filter((r) => r.ss === 'helix').length;
    const sheets = af.bio!.residues.filter((r) => r.ss === 'sheet').length;
    expect(helices).toBeGreaterThan(20);
    expect(sheets).toBeGreaterThan(40);

    // Compare Kabsch-Sander DSSP directly against crystallographic 1UBQ header SS (> 75% Q3 agreement!)
    const ubq = await loadMoleculeFromBytes(readFileSync(bioPath('1UBQ.cif.gz')), '1UBQ.cif.gz');
    const headerSS = ubq.bio!.residues.filter((r) => r.entityKind === 'protein').map((r) => r.ss);
    const dsspAll = assignSecondaryStructure(ubq.coords, ubq.bio!.residues);
    const dsspProt = ubq.bio!.residues.filter((r) => r.entityKind === 'protein').map((r) => dsspAll[r.index]);
    let agree = 0;
    for (let i = 0; i < headerSS.length; i++) {
      if (headerSS[i] === dsspProt[i]) agree++;
    }
    expect(agree / headerSS.length).toBeGreaterThan(0.75);
  });

  it('detects the Indinavir drug ligand and catalytic 4.5 A binding pocket in HIV-1 Protease (1HSG)', async () => {
    const hsg = await loadMoleculeFromBytes(readFileSync(bioPath('1HSG.cif.gz')), '1HSG.cif.gz');
    expect(hsg.bio!.summary.proteins).toBe(2);
    expect(hsg.bio!.summary.ligands).toBeGreaterThanOrEqual(1);
    const mk1 = hsg.bio!.entities.find((e) => e.kind === 'ligand' && e.id.startsWith('MK1'));
    expect(mk1).toBeDefined();
    expect(hsg.bio!.pockets.length).toBeGreaterThanOrEqual(1);
    const pocket = hsg.bio!.pockets.find((p) => p.ligandEntityId === mk1!.id)!;
    expect(pocket).toBeDefined();
    expect(pocket.residueIndices.length).toBeGreaterThanOrEqual(15);
    // Catalytic Asp25 from chains A & B must be inside the detected pocket!
    const hasAsp25 = pocket.residueIndices.some((ri) => {
      const r = hsg.bio!.residues[ri];
      return r.compId === 'ASP' && r.seqId === 25;
    });
    expect(hasAsp25).toBe(true);
    expect(pocket.contacts.length).toBeGreaterThanOrEqual(2);
  });

  it('parses CRISPR-Cas9 + sgRNA + DNA (4OO8) with all three polymer types and PDB round-trip', async () => {
    const cas9 = await loadMoleculeFromBytes(readFileSync(bioPath('4OO8.cif.gz')), '4OO8.cif.gz');
    expect(cas9.bio!.summary.proteins).toBeGreaterThanOrEqual(1);
    expect(cas9.bio!.summary.rna).toBeGreaterThanOrEqual(1);
    expect(cas9.bio!.summary.dna).toBeGreaterThanOrEqual(1);

    // Round-trip 1UBQ through serializePdb -> loadMolecule (macromolecular PDB parser)
    const ubq = await loadMoleculeFromBytes(readFileSync(bioPath('1UBQ.cif.gz')), '1UBQ.cif.gz');
    const fp = coordinateFingerprint(ubq);
    const pdbText = serializePdb(ubq);
    const reloaded = loadMolecule(pdbText, '1UBQ.pdb');
    expect(reloaded.bio).toBeDefined();
    expect(reloaded.bio!.modality).toBe('protein');
    expect(reloaded.bio!.residues.filter((r) => r.entityKind === 'protein').length).toBe(76);
    expect(coordinateFingerprint(ubq)).toBe(fp);
  });

  it('builds protein ribbon, DNA/RNA ladder, adaptive surface, pocket, and sculptural macro styles without mutating coordinates', async () => {
    const tim = await loadMoleculeFromBytes(readFileSync(bioPath('1TIM.cif.gz')), '1TIM.cif.gz');
    const fpTim = coordinateFingerprint(tim);
    const frameTim = principalFrame(tim);
    const rib = buildProteinRibbon(tim);
    expect(rib.vertexCount).toBeGreaterThan(2000);
    expect(rib.indices.length).toBeGreaterThan(2000);

    const surf = buildMacroSurface(tim, { frameAxes: frameTim.axes, frameCentre: frameTim.centre });
    expect(surf.vertexCount).toBeGreaterThan(1000);

    // Regression: adaptive molecular surface must work cleanly on structures with waters & ligands (1UBQ, 1BNA, 1HSG)
    const ubq = await loadMoleculeFromBytes(readFileSync(bioPath('1UBQ.cif.gz')), '1UBQ.cif.gz');
    expect(buildMacroSurface(ubq, { entityIndices: [0] }).vertexCount).toBeGreaterThan(500);
    const dnaSurfMol = await loadMoleculeFromBytes(readFileSync(bioPath('1BNA.cif.gz')), '1BNA.cif.gz');
    expect(buildMacroSurface(dnaSurfMol, { entityIndices: [0, 1] }).vertexCount).toBeGreaterThan(400);

    for (const styleId of ['gummy', 'terrarium', 'dimsum', 'children', 'dali', 'mondrian', 'basquiat']) {
      const m = buildMacroLayerMesh(tim, [0], getStyle(styleId), {
        rep: 'auto', artOn: false, showH: false, seed: 7, deform: 0, withFaces: true,
        frameAxes: frameTim.axes, frameCentre: frameTim.centre, frameRadius: frameTim.radius,
      });
      expect(m.vertexCount).toBeGreaterThan(200);
      expect(m.elem.length).toBe(m.vertexCount * 4);
    }
    expect(coordinateFingerprint(tim)).toBe(fpTim);

    const dna = await loadMoleculeFromBytes(readFileSync(bioPath('1BNA.cif.gz')), '1BNA.cif.gz');
    const fpDna = coordinateFingerprint(dna);
    const naMesh = buildNucleicMesh(dna);
    expect(naMesh.vertexCount).toBeGreaterThan(500);
    expect(coordinateFingerprint(dna)).toBe(fpDna);

    const hsg = await loadMoleculeFromBytes(readFileSync(bioPath('1HSG.cif.gz')), '1HSG.cif.gz');
    const fpHsg = coordinateFingerprint(hsg);
    const pk = hsg.bio!.pockets[0];
    const pkEnt = hsg.bio!.entities.find((e) => e.id === pk.id)!;
    const pkMesh = buildPocketMesh(hsg, pk, pkEnt.index);
    expect(pkMesh.vertexCount).toBeGreaterThan(300);
    expect(coordinateFingerprint(hsg)).toBe(fpHsg);
  });
});
