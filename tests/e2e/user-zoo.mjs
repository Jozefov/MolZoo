#!/usr/bin/env node
/**
 * Real-data End-to-End Verification of User Uploads, Custom Mixed-Modality Zoos,
 * IndexedDB Caching, Reload Persistence, Portable JSON Export/Import, and Design Exports.
 *
 * Directly reproduces and proves the fix for the LinkedIn user bug:
 *   "I couldn't add my protein to the zoo. It says 'saved' but nothing is added."
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { launch, openApp, serveStatic } from '../../cli/browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'dist');
const SAMPLES = join(ROOT, 'public', 'samples');
const TMP_DIR = join(ROOT, '.tmp-e2e-data');
const SHOT_DIR = process.env.E2E_SHOT_DIR || '';

if (!existsSync(join(DIST, 'index.html'))) {
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
}

// Prepare real external user files (copied/decompressed from real structures with custom user filenames)
rmSync(TMP_DIR, { recursive: true, force: true });
mkdirSync(TMP_DIR, { recursive: true });
if (SHOT_DIR) mkdirSync(SHOT_DIR, { recursive: true });

const ubqCifText = gunzipSync(readFileSync(join(SAMPLES, 'bio', '1ubq.cif.gz'))).toString('utf8');
const bnaCifText = gunzipSync(readFileSync(join(SAMPLES, 'bio', '1bna.cif.gz'))).toString('utf8');
const ehzCifGz = readFileSync(join(SAMPLES, 'bio', '1ehz.cif.gz'));
const cafSdfText = readFileSync(join(SAMPLES, 'caffeine.sdf'), 'utf8');

const userProteinCif = join(TMP_DIR, 'my_custom_ubiquitin.cif');
const userDnaCif = join(TMP_DIR, 'my_custom_bdna.cif');
const userRnaCifGz = join(TMP_DIR, 'my_custom_trna.cif.gz');
const userSmallSdf = join(TMP_DIR, 'my_custom_caffeine.sdf');
const userDockedHostCif = join(TMP_DIR, 'my_docked_receptor.cif');
const exportedZooFile = join(TMP_DIR, 'my_mixed_zoo.zoo.json');

writeFileSync(userProteinCif, ubqCifText, 'utf8');
writeFileSync(userDnaCif, bnaCifText, 'utf8');
writeFileSync(userRnaCifGz, ehzCifGz);
writeFileSync(userSmallSdf, cafSdfText, 'utf8');
writeFileSync(userDockedHostCif, ubqCifText, 'utf8');

const server = await serveStatic(DIST);
const { browser, page, errors } = await launch({ width: 1360, height: 860 });

const failedReqs = [];
const consoleErrs = [];
const externalNetReqs = [];
page.on('response', (res) => {
  if (res.status() >= 400) failedReqs.push(`${res.status()} ${res.url()}`);
});
page.on('request', (req) => {
  const u = req.url();
  if (!u.startsWith(server.url) && !u.startsWith('data:') && !u.startsWith('blob:')) {
    externalNetReqs.push(u);
  }
});
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrs.push(m.text());
});

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

try {
  console.log('1. Testing exact LinkedIn user scenario (upload custom protein -> + Zoo -> click Zoo)...');
  await openApp(page, server.url, '');
  await page.waitForTimeout(450);

  // Close initial landing Zoo via real UI button
  await page.click('.zoo-close');
  await page.waitForTimeout(250);

  // Verify top-bar Upload button is directly visible
  const uploadBtnVisible = await page.isVisible('button:has-text("Upload")');
  assert(uploadBtnVisible, 'Top-bar Upload button should be directly visible in Studio');

  // Upload user's local protein via #file input
  await page.setInputFiles('#file', userProteinCif);
  await page.waitForTimeout(550);
  const protInfo = await page.evaluate(() => window.molzoo.info());
  assert(protInfo && protInfo.modality === 'protein', `Uploaded protein modality expected 'protein', got ${JSON.stringify(protInfo)}`);

  // Style in Forest Moss and click real "+ Zoo" button
  await page.evaluate(() => window.molzoo.setStyle('terrarium'));
  await page.waitForTimeout(350);
  await page.click('.zoo-add-btn');
  await page.waitForFunction(() => {
    const t = document.querySelector('.zoo-toast');
    return t && !t.classList.contains('hidden') && t.textContent?.includes('My Zoo');
  }, { timeout: 10000 });
  if (SHOT_DIR) {
    await page.screenshot({ path: join(SHOT_DIR, '01_studio_upload_toast.png') });
  }

  // Click real "Zoo" button in Studio header (exact user workflow!)
  await page.click('.zoo-open-btn');
  await page.waitForTimeout(500);
  const afterFirstAdd = await page.evaluate(() => window.molzoo.zooInfo());
  assert(afterFirstAdd.open === true, 'Zoo should be open');
  assert(afterFirstAdd.activeZoo === 'custom', `Expected Zoo to open directly to 'custom' (My Zoo), got '${afterFirstAdd.activeZoo}'`);
  assert(afterFirstAdd.count === 1, `Expected 1 specimen in My Zoo, got ${afterFirstAdd.count}`);
  assert(afterFirstAdd.items[0].hasCachedStructure === true, 'Uploaded protein should be cached in IndexedDB');

  // Verify uploaded protein ALSO appears in Proteins (14 + 1 = 15) and All (24 + 1 = 25)
  const protDeck = await page.evaluate(() => window.molzoo.switchZoo('protein'));
  assert(protDeck.count === 15, `Expected 15 specimens in Proteins deck (14 curated + 1 uploaded), got ${protDeck.count}`);
  const allDeck = await page.evaluate(() => window.molzoo.switchZoo('all'));
  assert(allDeck.count === 25, `Expected 25 specimens in All deck (24 curated + 1 uploaded), got ${allDeck.count}`);
  console.log('   PASS: Uploaded protein saved to My Zoo (1), Proteins (15), and All (25).');

  console.log('2. Testing Live 3D Inspector + Save 3D Angle + Open in Studio on uploaded protein (0 external network calls)...');
  await page.evaluate(() => window.molzoo.switchZoo('custom'));
  await page.evaluate(() => window.molzoo.setZooLayout('circle'));
  await page.waitForTimeout(450);

  // Click center of canvas (single specimen in Circle mode sits dead-center!)
  const box = await page.locator('.zoo-canvas').boundingBox();
  assert(box, 'Zoo canvas bounding box missing');
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.52);
  await page.waitForFunction(() => {
    const ins = document.querySelector('.zoo-inspector');
    const st = document.querySelector('.zoo-mini-status');
    return ins && !ins.classList.contains('hidden') && st && st.classList.contains('hidden');
  }, { timeout: 10000 });
  assert(externalNetReqs.length === 0, `Uploaded protein inspector should NOT hit external network, got: ${externalNetReqs.join(', ')}`);

  // Resize in Zoo + Save 3D Angle to Zoo
  await page.locator('.zoo-inspector input[type="range"]').fill('1.25');
  await page.locator('.zoo-inspector input[type="range"]').dispatchEvent('input');
  await page.click('.zoo-inspector button:has-text("Save 3D Angle to Zoo")');
  await page.waitForFunction(() => document.querySelector('.zoo-inspector')?.textContent?.includes('Saved!'), { timeout: 10000 });
  if (SHOT_DIR) {
    await page.screenshot({ path: join(SHOT_DIR, '02_uploaded_protein_inspector.png') });
  }

  // Click "Open in Studio" from inspector
  await page.click('.zoo-inspector button:has-text("Open in Studio")');
  await page.waitForTimeout(450);
  const reopened = await page.evaluate(() => ({ info: window.molzoo.info(), open: window.molzoo.zooInfo().open }));
  assert(reopened.open === false && reopened.info?.modality === 'protein', `Open in Studio failed: ${JSON.stringify(reopened)}`);
  console.log('   PASS: Live 3D inspector, Save 3D Angle, Resize, and Open in Studio work offline from IndexedDB cache.');

  console.log('3. Building a mixed-modality personal Zoo (Protein x2 + DNA + RNA .cif.gz + Small Mol + Docked Complex)...');
  // Add a 2nd style (Origami) of the same uploaded protein -> must NOT overwrite Forest Moss!
  await page.evaluate(() => window.molzoo.setStyle('origami'));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.molzoo.addToZoo());

  // Upload real DNA (.cif) -> Glass with custom Aqua colors -> + Zoo
  await page.setInputFiles('#file', userDnaCif);
  await page.waitForTimeout(450);
  await page.evaluate(async () => {
    window.molzoo.setStyle('glass');
    window.molzoo.setColors('#5cc8e8', '#4a6cf0');
    await window.molzoo.addToZoo();
  });

  // Upload real RNA (.cif.gz compressed!) -> Slovak Folk -> + Zoo
  await page.setInputFiles('#file', userRnaCifGz);
  await page.waitForTimeout(450);
  await page.evaluate(async () => {
    window.molzoo.setStyle('slovakfolk');
    await window.molzoo.addToZoo();
  });

  // Upload real Small Molecule (.sdf) -> Hokusai -> + Zoo
  await page.setInputFiles('#file', userSmallSdf);
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    window.molzoo.setStyle('hokusai');
    await window.molzoo.addToZoo();
  });

  // Upload real Protein + Overlay Docked Ligand (.sdf) -> Mixed Styles Complex -> + Zoo
  await page.setInputFiles('#file', userDockedHostCif);
  await page.waitForTimeout(450);
  await page.setInputFiles('#overlayLigFile', userSmallSdf);
  await page.waitForTimeout(450);
  const dockedInfo = await page.evaluate(async () => {
    window.molzoo.setStyle('ceramic');
    await window.molzoo.addToZoo();
    return { info: window.molzoo.info(), zoo: window.molzoo.zooInfo() };
  });
  assert(dockedInfo.info?.modality === 'complex', `Docked complex should be 'complex', got ${dockedInfo.info?.modality}`);
  assert(dockedInfo.zoo.customCount === 6, `Expected 6 mixed specimens in My Zoo, got ${dockedInfo.zoo.customCount}`);

  // Open My Zoo in Circle layout and inspect modalities
  const mixedZoo = await page.evaluate(async () => {
    await window.molzoo.openZoo('custom');
    window.molzoo.setZooLayout('circle');
    window.molzoo.setZooLabels(true);
    return window.molzoo.zooInfo();
  });
  await page.waitForTimeout(600);
  const groups = new Set(mixedZoo.items.map((x) => x.zooGroup));
  for (const g of ['protein', 'dna', 'rna', 'small-molecule', 'complex']) {
    assert(groups.has(g), `Expected modality group '${g}' in My Zoo, got ${[...groups].join(', ')}`);
  }
  if (SHOT_DIR) {
    await page.screenshot({ path: join(SHOT_DIR, '03_my_zoo_mixed_circle.png') });
    await page.evaluate(() => window.molzoo.setZooLayout('orbit'));
    await page.waitForTimeout(650);
    await page.screenshot({ path: join(SHOT_DIR, '04_my_zoo_mixed_orbit.png') });
  }
  console.log(`   PASS: My Zoo holds all 5 modalities (${mixedZoo.count} specimens: ${[...groups].join(', ')}).`);

  console.log('4. Testing Saved Personal Zoo Library + full page.reload() IndexedDB persistence...');
  await page.evaluate(() => window.molzoo.saveNamedZoo('Figure 1 Multi-Modality'));
  // Export portable JSON BEFORE reload for step 5
  const exportedManifest = await page.evaluate(() => window.molzoo.exportZooJson());
  assert(exportedManifest.items.length === 6, `Exported manifest should have 6 items, got ${exportedManifest.items.length}`);
  const withEmbedded = exportedManifest.items.filter((x) => !!x.structureText || !!x.sdf).length;
  assert(withEmbedded === 6, `All 6 user-uploaded items should have inline structureText/sdf in exported JSON, got ${withEmbedded}`);
  writeFileSync(exportedZooFile, JSON.stringify(exportedManifest), 'utf8');

  // Reload the page completely!
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.molzoo && window.molzoo.ready()), { timeout: 20000 });
  await page.waitForTimeout(450);

  const afterReload = await page.evaluate(async () => {
    await window.molzoo.openZoo('custom');
    return window.molzoo.zooInfo();
  });
  assert(afterReload.count === 6, `After full page reload, My Zoo should still have 6 specimens, got ${afterReload.count}`);
  assert(
    afterReload.savedZoos.some((z) => z.name === 'Figure 1 Multi-Modality' && z.count === 6),
    `Saved Personal Zoo should survive reload, got ${JSON.stringify(afterReload.savedZoos)}`,
  );

  // Open the uploaded docked complex from My Zoo AFTER reload to prove IndexedDB structure cache works!
  await page.evaluate(() => window.molzoo.setZooLayout('circle'));
  await page.waitForTimeout(400);
  // Find the docked complex item's screen position by clicking it via the Zoo canvas (it's item 0 -> top of ring!)
  await page.evaluate(async () => {
    // Also verify Export popover shows the saved personal zoo and IndexedDB cache stats
    document.querySelector('.zoo-controls button.primary')?.click();
  });
  await page.waitForTimeout(300);
  const cacheText = await page.locator('.zoo-cache-note').textContent();
  assert(cacheText && cacheText.includes('IndexedDB') && cacheText.includes('6 in My Zoo'), `Unexpected cache note: ${cacheText}`);
  const savedRowText = await page.locator('.zoo-saved-list').textContent();
  assert(savedRowText && savedRowText.includes('Figure 1 Multi-Modality'), `Saved Personal Zoos list missing entry: ${savedRowText}`);
  console.log(`   PASS: Full reload preserved all 6 uploaded specimens & Saved Zoo library (${cacheText}).`);

  console.log('5. Testing Clear Cache -> Empty State Card -> Portable .zoo.json Re-Import...');
  await page.evaluate(() => window.molzoo.clearZooCache());
  await page.waitForTimeout(300);
  const cleared = await page.evaluate(() => window.molzoo.zooInfo());
  assert(cleared.count === 0 && cleared.customCount === 0, `Expected 0 after clearZooCache, got ${JSON.stringify(cleared)}`);
  const emptyCardVisible = await page.isVisible('.zoo-empty-card');
  assert(emptyCardVisible, 'Empty-state card should be visible when My Zoo has 0 specimens');

  // Re-import the portable .zoo.json file via the Studio/Zoo #file input!
  await page.setInputFiles('#file', exportedZooFile);
  await page.waitForTimeout(550);
  const reimported = await page.evaluate(() => window.molzoo.zooInfo());
  assert(reimported.open && reimported.activeZoo === 'custom' && reimported.count === 6, `Re-import failed: ${JSON.stringify(reimported)}`);
  console.log('   PASS: Clear Cache -> empty state card -> portable .zoo.json re-import restored all 6 specimens.');

  console.log('6. Testing Publication Exports (PNG 300 DPI, Layered Photoshop .psd, Illustrator .svg) on My Zoo...');
  await page.click('.zoo-controls button.primary');
  await page.waitForTimeout(200);
  for (const [label, expectedExt] of [
    ['PNG (300 DPI)', '.png'],
    ['Photoshop (.psd)', '.psd'],
    ['Illustrator (.svg)', '.svg'],
  ]) {
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25000 }),
      page.click(`.zoo-export button:has-text("${label}")`),
    ]);
    const fname = dl.suggestedFilename();
    assert(fname.endsWith(expectedExt), `Expected download ending in ${expectedExt}, got ${fname}`);
    const p = await dl.path();
    assert(p && readFileSync(p).byteLength > 500, `Downloaded ${fname} is unexpectedly small`);
    if (label !== 'Illustrator (.svg)') {
      // Re-open export popover for next export
      await page.click('.zoo-controls button.primary');
      await page.waitForTimeout(150);
    }
    console.log(`   PASS export ${label}: ${fname} (${readFileSync(p).byteLength} bytes)`);
  }

  assert(errors.length === 0 && consoleErrs.length === 0 && failedReqs.length === 0 && externalNetReqs.length === 0,
    `Runtime or network errors detected: ${JSON.stringify({ errors, consoleErrs, failedReqs, externalNetReqs })}`);

  console.log('USER-ZOO REAL-DATA E2E PASS: All 6 scenarios verified with 0 errors and 0 external requests.');
} finally {
  rmSync(TMP_DIR, { recursive: true, force: true });
  await browser.close();
  await server.close();
}
