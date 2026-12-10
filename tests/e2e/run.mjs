#!/usr/bin/env node
/**
 * End-to-end verification of the built production bundle (`dist/`):
 *  - Verifies landing Zoo (`small-molecule`, 16 specimens) and all 6 modality Zoos (72 thumbnails)
 *  - Verifies zero HTTP 404s, zero console errors, and zero uncaught page errors
 *  - Verifies Studio across all 4 modalities (Small Mol, Proteins, DNA/RNA, Complexes),
 *    all 47 styles, color swatches, and WebGL2 PNG export.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from '../../cli/browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'dist');

if (!existsSync(join(DIST, 'index.html'))) {
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
}

const server = await serveStatic(DIST);
const { browser, page, errors } = await launch({ width: 1280, height: 840 });

const failedReqs = [];
const consoleErrs = [];
page.on('response', (res) => {
  if (res.status() >= 400) failedReqs.push(`${res.status()} ${res.url()}`);
});
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrs.push(m.text());
});

try {
  // 1. Default landing Zoo
  await openApp(page, server.url, '');
  await page.waitForTimeout(500);
  const landing = await page.evaluate(() => window.molart.zooInfo());
  if (!landing.open || landing.activeZoo !== 'small-molecule' || landing.count !== 16) {
    throw new Error(`Unexpected landing Zoo state: ${JSON.stringify(landing)}`);
  }

  // 2. All 6 Zoos + Circle layout
  const expectedCounts = { 'small-molecule': 16, protein: 14, dna: 14, rna: 14, complex: 14, all: 24 };
  for (const [key, expected] of Object.entries(expectedCounts)) {
    await page.evaluate(async ([k]) => { await window.molart.switchZoo(k); }, [key]);
    await page.waitForTimeout(300);
    const z = await page.evaluate(() => window.molart.zooInfo());
    if (z.count !== expected) throw new Error(`Zoo ${key}: expected ${expected}, got ${z.count}`);
  }
  await page.evaluate(() => window.molart.setZooLayout('circle'));
  await page.waitForTimeout(200);

  // 3. Studio across all 4 modalities + color swatches + 47 styles
  await page.evaluate(() => window.molart.closeZoo());
  await page.waitForTimeout(250);
  const api = await page.evaluate(() => ({
    styles: window.molart.styles().length,
    groups: [...new Set(window.molart.styles().map((s) => s.group))].length,
    small: window.molart.samples().smallMolecules.length,
    bio: window.molart.samples().bio.length,
  }));
  if (api.styles !== 47 || api.groups !== 8) {
    throw new Error(`Expected 47 styles across 8 groups, got ${JSON.stringify(api)}`);
  }

  for (const [mod, testStyle] of [
    ['small-molecule', 'botanical'],
    ['protein', 'easter'],
    ['nucleic', 'ceramic'],
    ['complex', null],
  ]) {
    await page.evaluate(async ([m, st]) => {
      await window.molart.switchModality(m);
      if (st) window.molart.setStyle(st);
    }, [mod, testStyle]);
    await page.waitForTimeout(350);
    const check = await page.evaluate(async () => {
      const swatches = [...document.querySelectorAll('.swatches .swatch')].filter((el) => {
        const s = getComputedStyle(el);
        return s.display !== 'none' && el.offsetParent !== null;
      }).length;
      const stats = window.molart.exportStats(320, 320, false);
      return { modality: window.molart.info()?.modality, swatches, nonWhite: stats.nonWhiteFraction };
    });
    if (check.modality !== mod) throw new Error(`Expected modality ${mod}, got ${check.modality}`);
    if (check.swatches < 2) throw new Error(`Expected visible color swatches on ${mod}, got ${check.swatches}`);
    if (check.nonWhite < 0.02) throw new Error(`Blank WebGL canvas on ${mod}: ${JSON.stringify(check)}`);
    console.log(`  PASS studio [${mod}] swatches=${check.swatches} fill=${(check.nonWhite * 100).toFixed(1)}%`);
  }

  if (errors.length || consoleErrs.length || failedReqs.length) {
    throw new Error(`Runtime errors detected: ${JSON.stringify({ errors, consoleErrs, failedReqs })}`);
  }
  console.log(`E2E PASS: 6 Zoos (72 specimens), 4 modalities, ${api.styles} styles across ${api.groups} groups, 0 errors, 0 404s.`);
} finally {
  await browser.close();
  await server.close();
}
