#!/usr/bin/env node
/**
 * Pre-builds the curated Default Molecular Zoo (`public/zoo/default-zoo.json` + transparent PNG thumbnails)
 * using the exact headless WebGL2 MolArt renderer so opening Zoo is instantaneous with zero client compute.
 *
 * Run: `npm run build && npm run build:zoo`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from '../cli/browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'zoo');
const THUMB_DIR = join(OUT_DIR, 'thumbs');
const THUMB_SIZE = 640;

const DEFAULT_ZOO_SPECS = [
  { id: 'taxol-dimsum',        sampleId: 'paclitaxel',    file: 'paclitaxel.sdf',    name: 'Paclitaxel (Taxol)',  style: 'dimsum',     styleLabel: 'Dim Sum',     seed: 42 },
  { id: 'artemisinin-pasta',   sampleId: 'artemisinin',   file: 'artemisinin.sdf',   name: 'Artemisinin',         style: 'spaghetti',  styleLabel: 'Spaghetti',   seed: 42 },
  { id: 'b12-coral',           sampleId: 'vitamin-b12',   file: 'vitamin-b12.sdf',   name: 'Vitamin B₁₂',         style: 'coral',      styleLabel: 'Coral Reef',  seed: 42 },
  { id: 'rapamycin-borneo',    sampleId: 'rapamycin',     file: 'rapamycin.sdf',     name: 'Rapamycin',           style: 'borneo',     styleLabel: 'Borneo Burn', seed: 42 },
  { id: 'okadaic-moss',        sampleId: 'okadaic-acid',  file: 'okadaic-acid.sdf',  name: 'Okadaic Acid',        style: 'terrarium',  styleLabel: 'Forest Moss', seed: 42 },
  { id: 't2-kompot',           sampleId: 't2-mycotoxin',  file: 't2-mycotoxin.sdf',  name: 'T-2 Mycotoxin',       style: 'kompot',     styleLabel: 'Kompót',      seed: 42 },
  { id: 'chl-botanical',       sampleId: 'chlorophyll-a', file: 'chlorophyll-a.sdf', name: 'Chlorophyll a',       style: 'botanical',  styleLabel: 'Floral Vine', seed: 42 },
  { id: 'morphine-folk',       sampleId: 'morphine',      file: 'morphine.sdf',      name: 'Morphine',            style: 'slovakfolk', styleLabel: 'Slovak Folk', seed: 42 },
  { id: 'strychnine-cicmany',  sampleId: 'strychnine',    file: 'strychnine.sdf',    name: 'Strychnine',          style: 'cicmany',    styleLabel: 'Čičmany',     seed: 42 },
  { id: 'quinine-fur',         sampleId: 'quinine',       file: 'quinine.sdf',       name: 'Quinine',             style: 'velvet',     styleLabel: 'Plush Fur',   seed: 42 },
  { id: 'erythro-gummy',       sampleId: 'erythromycin',  file: 'erythromycin.sdf',  name: 'Erythromycin',        style: 'gummy',      styleLabel: 'Gummy Bear',  seed: 42 },
  { id: 'heme-klimt',          sampleId: 'heme',          file: 'heme.sdf',          name: 'Heme b',              style: 'klimt',      styleLabel: 'Klimt',       seed: 42 },
  { id: 'penicillin-ice',      sampleId: 'penicillin-g',  file: 'penicillin-g.sdf',  name: 'Penicillin G',        style: 'frosted',    styleLabel: 'Frozen Ice',  seed: 42 },
  { id: 'colchicine-wood',     sampleId: 'colchicine',    file: 'colchicine.sdf',    name: 'Colchicine',          style: 'woodcut',    styleLabel: 'Carved Wood', seed: 42 },
  { id: 'egcg-origami',        sampleId: 'egcg',          file: 'egcg.sdf',          name: 'EGCG',                style: 'origami',    styleLabel: 'Origami',     seed: 42 },
  { id: 'curcumin-vangogh',    sampleId: 'curcumin',      file: 'curcumin.sdf',      name: 'Curcumin',            style: 'vangogh',    styleLabel: 'Van Gogh',    seed: 42 },
  { id: 'capsaicin-silicone',  sampleId: 'capsaicin',     file: 'capsaicin.sdf',     name: 'Capsaicin',           style: 'silicone',   styleLabel: 'Silicone',    seed: 42 },
  { id: 'caffeine-toon',       sampleId: 'caffeine',      file: 'caffeine.sdf',      name: 'Caffeine',            style: 'toon',       styleLabel: 'Cartoon',     seed: 42 },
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
      const sdfPath = join(ROOT, 'public', 'samples', spec.file);
      const text = readFileSync(sdfPath, 'utf8');

      const info = await page.evaluate(([t, f, seed, style]) => {
        const res = window.molart.loadText(t, f);
        window.molart.setSeed(seed);
        window.molart.setRepresentation('auto');
        window.molart.setShowHydrogens(false);
        window.molart.setArtMode(false);
        window.molart.setDeform(0);
        window.molart.setStyle(style);
        window.molart.resetCamera();
        return res;
      }, [text, spec.file, spec.seed, spec.style]);

      const b64 = await page.evaluate((sz) => window.molart.exportPNGBase64(sz, sz, { transparent: true }), THUMB_SIZE);
      const thumbRel = `zoo/thumbs/${spec.id}.png`;
      writeFileSync(join(ROOT, 'public', thumbRel), Buffer.from(b64, 'base64'));

      items.push({
        id: spec.id,
        name: spec.name,
        formula: info.formula,
        mw: Math.round(info.molecularWeight || 0),
        sampleId: spec.sampleId,
        style: spec.style,
        styleLabel: spec.styleLabel,
        representation: 'auto',
        artMode: false,
        showHydrogens: false,
        seed: spec.seed,
        thumb: thumbRel,
      });
      console.log(`[${String(i + 1).padStart(2, ' ')}/${DEFAULT_ZOO_SPECS.length}] ${spec.name} × ${spec.styleLabel} -> public/${thumbRel}`);
    }

    if (errors.length) {
      throw new Error('Browser errors while generating Default Zoo:\n' + errors.join('\n'));
    }

    const manifest = {
      version: 1,
      title: 'MolArt Default Zoo',
      generatedAt: new Date().toISOString().slice(0, 10),
      items,
    };
    writeFileSync(join(OUT_DIR, 'default-zoo.json'), JSON.stringify(manifest, null, 2) + '\n');
    console.log(`\nWrote public/zoo/default-zoo.json (${items.length} specimens).`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
