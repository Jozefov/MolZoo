#!/usr/bin/env node
/**
 * Pre-builds the curated Multi-Modality Default Molecular Zoo (`public/zoo/default-zoo.json` +
 * transparent PNG thumbnails) across ALL 4 modalities (Small Molecules, Proteins, DNA & RNA,
 * and Mixed-Style Biomolecular Complexes) using the exact headless WebGL2 MolArt renderer.
 *
 * Run: `npm run build && npm run build:zoo`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from '../cli/browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'zoo');
const THUMB_DIR = join(OUT_DIR, 'thumbs');
const THUMB_SIZE = 640;

const DEFAULT_ZOO_SPECS = [
  // ---- SMALL MOLECULES & NATURAL PRODUCTS (12) ----
  { id: 'taxol-dimsum',       modality: 'small-molecule', sampleId: 'paclitaxel',    file: 'paclitaxel.sdf',    name: 'Paclitaxel (Taxol)', style: 'dimsum',     styleLabel: 'Dim Sum',     seed: 42 },
  { id: 'artemisinin-pasta',  modality: 'small-molecule', sampleId: 'artemisinin',   file: 'artemisinin.sdf',   name: 'Artemisinin',        style: 'spaghetti',  styleLabel: 'Spaghetti',   seed: 42 },
  { id: 'b12-coral',          modality: 'small-molecule', sampleId: 'vitamin-b12',   file: 'vitamin-b12.sdf',   name: 'Vitamin B₁₂',        style: 'coral',      styleLabel: 'Coral Reef',  seed: 42 },
  { id: 'rapamycin-borneo',   modality: 'small-molecule', sampleId: 'rapamycin',     file: 'rapamycin.sdf',     name: 'Rapamycin',          style: 'borneo',     styleLabel: 'Borneo Burn', seed: 42 },
  { id: 'okadaic-moss',       modality: 'small-molecule', sampleId: 'okadaic-acid',  file: 'okadaic-acid.sdf',  name: 'Okadaic Acid',       style: 'terrarium',  styleLabel: 'Forest Moss', seed: 42 },
  { id: 't2-kompot',          modality: 'small-molecule', sampleId: 't2-mycotoxin',  file: 't2-mycotoxin.sdf',  name: 'T-2 Mycotoxin',      style: 'kompot',     styleLabel: 'Kompót',      seed: 42 },
  { id: 'morphine-folk',      modality: 'small-molecule', sampleId: 'morphine',      file: 'morphine.sdf',      name: 'Morphine',           style: 'slovakfolk', styleLabel: 'Slovak Folk', seed: 42 },
  { id: 'strychnine-cicmany', modality: 'small-molecule', sampleId: 'strychnine',    file: 'strychnine.sdf',    name: 'Strychnine',         style: 'cicmany',    styleLabel: 'Čičmany',     seed: 42 },
  { id: 'quinine-fur',        modality: 'small-molecule', sampleId: 'quinine',       file: 'quinine.sdf',       name: 'Quinine',            style: 'velvet',     styleLabel: 'Plush Fur',   seed: 42 },
  { id: 'erythro-gummy',      modality: 'small-molecule', sampleId: 'erythromycin',  file: 'erythromycin.sdf',  name: 'Erythromycin',       style: 'gummy',      styleLabel: 'Gummy Bear',  seed: 42 },
  { id: 'heme-klimt',         modality: 'small-molecule', sampleId: 'heme',          file: 'heme.sdf',          name: 'Heme b',             style: 'klimt',      styleLabel: 'Klimt',       seed: 42 },
  { id: 'taxol-children',     modality: 'small-molecule', sampleId: 'paclitaxel',    file: 'paclitaxel.sdf',    name: 'Taxol Storybook',    style: 'children',   styleLabel: 'Children Drawing', seed: 7 },

  // ---- PROTEINS & ENZYMES (4) ----
  { id: 'tim-dimsum',         modality: 'protein', bioSampleId: '1tim',   file: 'bio/1TIM.cif.gz',       name: 'TIM Barrel (1TIM)',    style: 'dimsum',  styleLabel: 'Dim Sum',      seed: 7 },
  { id: 'ubq-borneo',         modality: 'protein', bioSampleId: '1ubq',   file: 'bio/1UBQ.cif.gz',       name: 'Ubiquitin (1UBQ)',     style: 'borneo',  styleLabel: 'Borneo Burn',  seed: 7 },
  { id: 'gfp-glass',          modality: 'protein', bioSampleId: '1ema',   file: 'bio/1EMA.cif.gz',       name: 'GFP Barrel (1EMA)',    style: 'glass',   styleLabel: 'Glass',        seed: 7 },
  { id: 'af-p53-plddt',       modality: 'protein', bioSampleId: 'af-p53', file: 'bio/AF-P04637.cif.gz',  name: 'AlphaFold p53',        style: 'normal',  styleLabel: 'pLDDT Ribbon', colorScheme: 'plddt', seed: 7 },

  // ---- DNA & RNA (4) ----
  { id: 'bdna-hokusai',       modality: 'nucleic', bioSampleId: '1bna',   file: 'bio/1BNA.cif.gz',       name: 'B-DNA (1BNA)',         style: 'hokusai',    styleLabel: 'Hokusai',     seed: 7 },
  { id: 'bdna-slovakfolk',    modality: 'nucleic', bioSampleId: '1bna',   file: 'bio/1BNA.cif.gz',       name: 'B-DNA Folk (1BNA)',    style: 'slovakfolk', styleLabel: 'Slovak Folk', seed: 7 },
  { id: 'trna-toon',          modality: 'nucleic', bioSampleId: '1ehz',   file: 'bio/1EHZ.cif.gz',       name: 'Yeast tRNA (1EHZ)',    style: 'toon',       styleLabel: 'Cartoon',     seed: 7 },
  { id: 'gquad-base',         modality: 'nucleic', bioSampleId: '1kf1',   file: 'bio/1KF1.cif.gz',       name: 'G-Quadruplex (1KF1)',  style: 'normal',     styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },

  // ---- MIXED-STYLE BIOMOLECULAR COMPLEXES (4) ----
  {
    id: 'zif268-fur-glass',
    modality: 'complex',
    bioSampleId: '1zaa',
    file: 'bio/1ZAA.cif.gz',
    name: 'Zinc Finger + DNA (1ZAA)',
    style: 'normal',
    styleLabel: 'Plush + Glass',
    seed: 7,
    entityStyles: {
      C: { style: 'velvet', visible: true },
      A: { style: 'glass', visible: true },
      B: { style: 'glass', visible: true },
      ZN: { style: 'chrome', visible: true },
    },
  },
  {
    id: 'hiv-ice-gummy',
    modality: 'complex',
    bioSampleId: '1hsg',
    file: 'bio/1HSG.cif.gz',
    name: 'HIV-1 Protease + Drug',
    style: 'normal',
    styleLabel: 'Ice + Porcelain + Gummy',
    seed: 7,
    entityStyles: {
      A: { style: 'frosted', visible: true },
      B: { style: 'ceramic', visible: true },
      POCKET: { style: 'coral', visible: true },
      MK1: { style: 'gummy', visible: true },
    },
  },
  {
    id: 'hiv-hokusai-origami',
    modality: 'complex',
    bioSampleId: '1hsg',
    file: 'bio/1HSG.cif.gz',
    name: 'HIV-1 Protease Gallery',
    style: 'normal',
    styleLabel: 'Hokusai + Origami + Dim Sum',
    seed: 7,
    entityStyles: {
      A: { style: 'hokusai', visible: true },
      B: { style: 'origami', visible: true },
      POCKET: { style: 'normal', visible: true },
      MK1: { style: 'dimsum', visible: true },
    },
  },
  {
    id: 'crispr-cas9-mix',
    modality: 'complex',
    bioSampleId: '4oo8',
    file: 'bio/4OO8.cif.gz',
    name: 'CRISPR-Cas9 + sgRNA + DNA',
    style: 'normal',
    styleLabel: 'Porcelain + Glass + Gummy',
    seed: 7,
    entityStyles: {
      A: { style: 'ceramic', visible: true },
      B: { style: 'glass', visible: true },
      C: { style: 'gummy', visible: true },
      D: { visible: false },
      E: { visible: false },
      F: { visible: false },
    },
    frame: ['A', 'B', 'C'],
  },
];

async function main() {
  const dist = join(ROOT, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  }
  mkdirSync(THUMB_DIR, { recursive: true });

  const server = await serveStatic(dist);
  const { browser, page, errors } = await launch({ width: 960, height: 960 });
  const items = [];

  try {
    await openApp(page, server.url, 'empty=1');
    for (let i = 0; i < DEFAULT_ZOO_SPECS.length; i++) {
      const spec = DEFAULT_ZOO_SPECS[i];
      const filePath = join(ROOT, 'public', 'samples', spec.file);
      let buf = readFileSync(filePath);
      let loadName = spec.file.split('/').pop();
      if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
        buf = gunzipSync(buf);
        loadName = loadName.replace(/\.gz$/i, '');
      }
      const text = buf.toString('utf8');

      const { info, resolvedEntities } = await page.evaluate(
        async ([t, f, seed, style, scheme, entityStyles, frameIds]) => {
          const res = await window.molart.loadText(t, f);
          window.molart.setSeed(seed);
          window.molart.setRepresentation('auto');
          window.molart.setShowHydrogens(false);
          window.molart.setArtMode(false);
          window.molart.setDeform(0);
          window.molart.setColorScheme(scheme || 'style');
          window.molart.setStyle(style);
          const resolved = {};
          if (entityStyles) {
            const ents = res?.entities ?? [];
            for (const [k, cfg] of Object.entries(entityStyles)) {
              const matches = ents.filter((e) => e.id === k || e.id.startsWith(k));
              const targets = matches.length ? matches : [{ id: k }];
              for (const mt of targets) {
                window.molart.setEntityStyle(mt.id, cfg.style ?? null, cfg);
                resolved[mt.id] = cfg;
              }
            }
          }
          if (frameIds?.length) window.molart.frameComponents(frameIds);
          else window.molart.resetCamera();
          return { info: res, resolvedEntities: Object.keys(resolved).length ? resolved : undefined };
        },
        [text, loadName, spec.seed, spec.style, spec.colorScheme ?? 'style', spec.entityStyles ?? null, spec.frame ?? null],
      );

      const b64 = await page.evaluate((sz) => window.molart.exportPNGBase64(sz, sz, { transparent: true }), THUMB_SIZE);
      const thumbRel = `zoo/thumbs/${spec.id}.png`;
      writeFileSync(join(ROOT, 'public', thumbRel), Buffer.from(b64, 'base64'));

      items.push({
        id: spec.id,
        name: spec.name,
        formula: info.formula,
        mw: Math.round(info.molecularWeight || 0),
        modality: spec.modality,
        ...(spec.sampleId ? { sampleId: spec.sampleId } : {}),
        ...(spec.bioSampleId ? { bioSampleId: spec.bioSampleId } : {}),
        style: spec.style,
        styleLabel: spec.styleLabel,
        representation: 'auto',
        ...(spec.colorScheme ? { colorScheme: spec.colorScheme } : {}),
        ...(resolvedEntities ? { entityStyles: resolvedEntities } : {}),
        artMode: false,
        showHydrogens: false,
        seed: spec.seed,
        thumb: thumbRel,
      });
      console.log(`[${String(i + 1).padStart(2, ' ')}/${DEFAULT_ZOO_SPECS.length}] (${spec.modality}) ${spec.name} × ${spec.styleLabel} -> public/${thumbRel}`);
    }

    if (errors.length) {
      throw new Error('Browser errors while generating Default Zoo:\n' + errors.join('\n'));
    }

    const manifest = {
      version: 2,
      title: 'MolArt Multi-Modality Zoo',
      generatedAt: new Date().toISOString().slice(0, 10),
      items,
    };
    writeFileSync(join(OUT_DIR, 'default-zoo.json'), JSON.stringify(manifest, null, 2) + '\n');
    console.log(`\nWrote public/zoo/default-zoo.json (${items.length} specimens across all 4 modalities).`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
