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
import { extractMacroMotifs } from '../src/geometry/macroMotifs';
import { principalFrame } from '../src/geometry/frame';
import { getStyle } from '../src/art/registry';

const bioPath = (file: string) => join(process.cwd(), 'public', 'samples', 'bio', file);

describe('Biomolecular parsers, DSSP, and binding pockets', () => {
  it('parses all 22 bundled Proteins, DNA, RNA, and Complexes (.cif.gz) cleanly', async () => {
    const cases: { file: string; modality: string; minRes: number }[] = [
      { file: '1TIM.cif.gz', modality: 'protein', minRes: 400 },
      { file: '1EMA.cif.gz', modality: 'protein', minRes: 200 },
      { file: '1UBQ.cif.gz', modality: 'protein', minRes: 70 },
      { file: '4HHB.cif.gz', modality: 'complex', minRes: 500 },
      { file: 'AF-P04637.cif.gz', modality: 'protein', minRes: 350 },
      { file: '1BNA.cif.gz', modality: 'nucleic', minRes: 20 },
      { file: '1DCG.cif.gz', modality: 'nucleic', minRes: 10 },
      { file: '7YWH.cif.gz', modality: 'nucleic', minRes: 280 },
      { file: '7U44.cif.gz', modality: 'nucleic', minRes: 210 },
      { file: '1DCW.cif.gz', modality: 'nucleic', minRes: 36 },
      { file: '1BWG.cif.gz', modality: 'nucleic', minRes: 30 },
      { file: '1EHZ.cif.gz', modality: 'nucleic', minRes: 70 },
      { file: '2GIS.cif.gz', modality: 'complex', minRes: 80 },
      { file: '2OEU.cif.gz', modality: 'nucleic', minRes: 60 },
      { file: '3DIL.cif.gz', modality: 'complex', minRes: 165 },
      { file: '1KF1.cif.gz', modality: 'nucleic', minRes: 18 },
      { file: '1HSG.cif.gz', modality: 'complex', minRes: 190 },
      { file: '1ZAA.cif.gz', modality: 'complex', minRes: 90 },
      { file: '7E23.cif.gz', modality: 'complex', minRes: 250 },
      { file: '5T35.cif.gz', modality: 'complex', minRes: 400 },
      { file: '4OO8.cif.gz', modality: 'complex', minRes: 1200 },
      { file: '1AOI.cif.gz', modality: 'complex', minRes: 1000 },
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

    // 2GIS: SAM-I Riboswitch must classify SAM as a real ligand with a 4.5 A binding pocket, NOT a 1-residue protein!
    const mol2gis = await loadMoleculeFromBytes(readFileSync(bioPath('2GIS.cif.gz')), '2GIS.cif.gz');
    expect(mol2gis.bio!.entities.some((e) => e.id === 'A' && e.kind === 'rna')).toBe(true);
    expect(mol2gis.bio!.entities.some((e) => e.id === 'SAM' && e.kind === 'ligand' && !e.isBufferArtifact)).toBe(true);
    expect(mol2gis.bio!.entities.some((e) => e.id === 'POCKET_SAM' && e.kind === 'pocket')).toBe(true);
    expect(mol2gis.bio!.entities.some((e) => e.kind === 'protein')).toBe(false);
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

  it('maintains accurate world-space 3D scale alignment between atomic coords, ribbons, ligands, and sculptural styles', async () => {
    const hsg = await loadMoleculeFromBytes(readFileSync(bioPath('1HSG.cif.gz')), '1HSG.cif.gz');
    const frameHsg = principalFrame(hsg);
    const chA = hsg.bio!.entities.find((e) => e.id === 'A')!;
    const chB = hsg.bio!.entities.find((e) => e.id === 'B')!;
    const mk1 = hsg.bio!.entities.find((e) => e.id.startsWith('MK1'))!;

    const statsOf = (pos: Float32Array) => {
      let cx = 0, cy = 0, cz = 0;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) { cx += pos[3 * i]; cy += pos[3 * i + 1]; cz += pos[3 * i + 2]; }
      cx /= n; cy /= n; cz /= n;
      let rms = 0;
      for (let i = 0; i < n; i++) {
        const dx = pos[3 * i] - cx, dy = pos[3 * i + 1] - cy, dz = pos[3 * i + 2] - cz;
        rms += dx * dx + dy * dy + dz * dz;
      }
      return { ctr: [cx, cy, cz] as const, rg: Math.sqrt(rms / n) };
    };

    const atomStats = (indices: readonly number[]) => {
      const arr = new Float32Array(indices.length * 3);
      for (let i = 0; i < indices.length; i++) {
        arr[3 * i] = hsg.coords[3 * indices[i]];
        arr[3 * i + 1] = hsg.coords[3 * indices[i] + 1];
        arr[3 * i + 2] = hsg.coords[3 * indices[i] + 2];
      }
      return statsOf(arr);
    };

    const aAtoms = atomStats(chA.atomIndices);
    const bAtoms = atomStats(chB.atomIndices);
    const lAtoms = atomStats(mk1.atomIndices);

    const ctx = {
      rep: 'auto' as const, artOn: false, showH: false, seed: 7, deform: 0, withFaces: true,
      frameAxes: frameHsg.axes, frameCentre: frameHsg.centre, frameRadius: frameHsg.radius,
    };
    const ribB = statsOf(buildMacroLayerMesh(hsg, [chB.index], getStyle('ceramic'), ctx).positions);
    const iceA = statsOf(buildMacroLayerMesh(hsg, [chA.index], getStyle('frosted'), ctx).positions);
    const ligG = statsOf(buildMacroLayerMesh(hsg, [mk1.index], getStyle('gummy'), ctx).positions);

    // Every layer centroid must stay tightly aligned to its real atomic coordinates (sub-2.5 A for sculptural shells, <1.2 A for ribbons & ligands)
    expect(Math.hypot(ribB.ctr[0] - bAtoms.ctr[0], ribB.ctr[1] - bAtoms.ctr[1], ribB.ctr[2] - bAtoms.ctr[2])).toBeLessThan(1.2);
    expect(Math.hypot(ligG.ctr[0] - lAtoms.ctr[0], ligG.ctr[1] - lAtoms.ctr[1], ligG.ctr[2] - lAtoms.ctr[2])).toBeLessThan(1.2);
    expect(Math.hypot(iceA.ctr[0] - aAtoms.ctr[0], iceA.ctr[1] - aAtoms.ctr[1], iceA.ctr[2] - aAtoms.ctr[2])).toBeLessThan(2.5);

    // Radius of gyration ratios must match true physical molecular proportions (within 0.7x..1.38x)
    expect(ribB.rg / bAtoms.rg).toBeGreaterThan(0.8);
    expect(ribB.rg / bAtoms.rg).toBeLessThan(1.2);
    expect(iceA.rg / aAtoms.rg).toBeGreaterThan(0.8);
    expect(iceA.rg / aAtoms.rg).toBeLessThan(1.38);
    expect(ligG.rg / lAtoms.rg).toBeGreaterThan(0.8);
    expect(ligG.rg / lAtoms.rg).toBeLessThan(1.35);
  });

  it('extracts 1:1 structural motifs and builds all modality-native styles cleanly across edge cases', async () => {
    const [tim, ema, bna, ehz, p53] = await Promise.all([
      loadMoleculeFromBytes(readFileSync(bioPath('1TIM.cif.gz')), '1TIM.cif.gz'),
      loadMoleculeFromBytes(readFileSync(bioPath('1EMA.cif.gz')), '1EMA.cif.gz'),
      loadMoleculeFromBytes(readFileSync(bioPath('1BNA.cif.gz')), '1BNA.cif.gz'),
      loadMoleculeFromBytes(readFileSync(bioPath('1EHZ.cif.gz')), '1EHZ.cif.gz'),
      loadMoleculeFromBytes(readFileSync(bioPath('AF-P04637.cif.gz')), 'AF-P04637.cif.gz'),
    ]);

    const polyEnts = (m: typeof tim) => m.bio!.entities.filter((e) => e.kind === 'protein' || e.kind === 'dna' || e.kind === 'rna');

    const mTim = extractMacroMotifs(tim, polyEnts(tim));
    expect(mTim.helices.length).toBeGreaterThanOrEqual(12);
    expect(mTim.helices.every((h) => h.turns.length >= 1)).toBe(true);
    expect(mTim.sheets.length).toBeGreaterThanOrEqual(2);

    const mEma = extractMacroMotifs(ema, polyEnts(ema));
    expect(mEma.strands.length).toBeGreaterThanOrEqual(10);
    expect(mEma.sheets.length).toBeGreaterThanOrEqual(1);

    const mBna = extractMacroMotifs(bna, polyEnts(bna));
    expect(mBna.rails.length).toBe(2);
    expect(mBna.basePairs.filter((bp) => bp.isPaired).length).toBeGreaterThanOrEqual(10);

    const mEhz = extractMacroMotifs(ehz, polyEnts(ehz));
    expect(mEhz.rails.length).toBe(1);
    expect(mEhz.basePairs.filter((bp) => bp.isPaired).length).toBeGreaterThanOrEqual(12);

    const mP53 = extractMacroMotifs(p53, polyEnts(p53));
    expect(mP53.loops.some((l) => l.length > 25)).toBe(true);

    const nativeStyles = [
      'dimsum', 'spaghetti', 'kompot', 'slovakfolk', 'cicmany', 'mondrian', 'origami', 'balloon',
      'velvet', 'frosted', 'crystal', 'iridescent', 'coral', 'woodcut', 'botanical',
      'matisse', 'picasso', 'warhol', 'klimt', 'vangogh', 'hokusai', 'kandinsky',
      'dali', 'monet', 'basquiat', 'okeeffe', 'davinci', 'schiele', 'sumie',
      'silicone', 'gummy',
      'christmas', 'halloween', 'valentine', 'easter',
      'children', 'terrarium',
    ];

    for (const mol of [ema, bna, p53]) {
      const fp = coordinateFingerprint(mol);
      const fr = principalFrame(mol);
      const ids = polyEnts(mol).map((e) => e.index);
      const ctx = {
        rep: 'auto' as const, artOn: false, showH: false, seed: 7, deform: 0, withFaces: true,
        frameAxes: fr.axes, frameCentre: fr.centre, frameRadius: fr.radius,
      };
      for (const sid of nativeStyles) {
        const mesh = buildMacroLayerMesh(mol, ids, getStyle(sid), ctx);
        expect(mesh.vertexCount, `${mol.title}:${sid} vertexCount`).toBeGreaterThan(200);
        expect(mesh.indices.length, `${mol.title}:${sid} indices`).toBeGreaterThan(200);
        // Spot-check finite positions (no NaN/Infinity from degenerate motifs)
        for (let k = 0; k < Math.min(mesh.positions.length, 300); k += 9) {
          expect(Number.isFinite(mesh.positions[k]), `${mol.title}:${sid} finite pos`).toBe(true);
        }
      }
      expect(coordinateFingerprint(mol)).toBe(fp);
    }
  });
});
