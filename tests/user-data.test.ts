import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadMolecule, serializePdb } from '../src/io/load';
import { mergeDockedLigand } from '../src/io/sceneRecipe';
import {
  cacheStructureText,
  clearAllZooCache,
  getZooCacheStats,
  hashStructureText,
  loadCachedStructure,
  loadPersistedZooState,
  savePersistedZooState,
} from '../src/io/zooStorage';

const SAMPLES = join(process.cwd(), 'public', 'samples');

describe('User uploads, docked complexes, and local Zoo cache', () => {
  it('merges a docked ligand onto a real protein and round-trips through PDB serialization cleanly', () => {
    const cifGz = readFileSync(join(SAMPLES, 'bio', '1ubq.cif.gz'));
    const cifText = gunzipSync(cifGz).toString('utf8');
    const host = loadMolecule(cifText, 'my_ubiquitin.cif');
    const ligText = readFileSync(join(SAMPLES, 'caffeine.sdf'), 'utf8');
    const lig = loadMolecule(ligText, 'caffeine.sdf');

    const merged = mergeDockedLigand(host, lig, 'caffeine.sdf');
    expect(merged.bio).toBeTruthy();
    expect(merged.bio!.modality).toBe('complex');
    expect(merged.bio!.atomResidue.length).toBe(merged.atoms.length);
    expect(merged.bio!.atomBFactor.length).toBe(merged.atoms.length);
    expect(merged.bio!.entities.some((e) => e.kind === 'ligand')).toBe(true);

    const pdb = serializePdb(merged);
    expect(pdb).not.toContain('NaN');
    expect(pdb).not.toContain('undefined');
    expect(pdb).toContain('HETATM');
    expect(pdb).toContain('TER');

    const reparsed = loadMolecule(pdb, 'merged_complex.pdb');
    expect(reparsed.bio).toBeTruthy();
    expect(reparsed.bio!.summary.proteins).toBeGreaterThanOrEqual(1);
    expect(reparsed.bio!.summary.ligands).toBeGreaterThanOrEqual(1);
  });

  it('caches and reloads uploaded structures and Zoo state cleanly via storage fallback', async () => {
    await clearAllZooCache();
    const text = 'ATOM      1  CA  ALA A   1       1.000   2.000   3.000  1.00 20.00           C  \nEND\n';
    const k1 = await cacheStructureText(text, 'custom_protein.pdb');
    const k2 = await cacheStructureText(text, 'custom_protein.pdb');
    expect(k1).toBe(k2);
    expect(k1).toBe(hashStructureText(text, 'custom_protein.pdb'));

    const loaded = await loadCachedStructure(k1);
    expect(loaded).not.toBeNull();
    expect(loaded!.text).toBe(text);
    expect(loaded!.fileName).toBe('custom_protein.pdb');

    const stats = await getZooCacheStats();
    expect(stats.structures).toBe(1);

    await savePersistedZooState({
      version: 4,
      customItems: [{ id: 'test-1', name: 'custom_protein', structureKey: k1 }],
      deckOverrides: {},
      savedZoos: [{ id: 'z1', name: 'Paper Fig 1', savedAt: '2026-12-14', items: [] }],
    });
    const state = await loadPersistedZooState();
    expect(state?.version).toBe(4);
    expect(state?.customItems.length).toBe(1);
    expect(state?.savedZoos.length).toBe(1);

    await clearAllZooCache();
    const afterClear = await loadCachedStructure(k1);
    expect(afterClear).toBeNull();
  });
});
