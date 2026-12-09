#!/usr/bin/env node
// MolArt CLI — renders small molecules and natural products through headless Chromium
// using the exact same WebGL2 renderer as the interactive app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from './browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `MolArt: artist-inspired 3D renderings of small molecules & natural products

usage:
  molart render  <file.sdf|.mol|.mol2|.xyz|.pdb | --pubchem <query> | --np <query>>
                 --style <id> [--rep auto|flow|blob|ball-stick|sticks|spacefill] [--hydrogens]
                 [--width 2400] [--height 2400] [--seed 42] [--deform 0..1]
                 [--colors '#f25cbd,#7861f2'] [--camera cam.json] [--art] [--transparent]
                 [--output out.png]
  molart gallery <file | --pubchem <query> | --np <query>>
                 [--styles normal,gummy,silicone,vangogh,hokusai,klimt,glass]
                 [--rep auto|flow|ball-stick|sticks|spacefill] [--size 1024] [--output-dir outputs/]
  molart styles
`;

function parseColors(v) {
  const c = String(v).split(',').map((x) => (x.startsWith('#') ? x : '#' + x));
  if (c.length !== 2 || !c.every((x) => /^#[0-9a-f]{6}$/i.test(x))) throw new Error(`--colors expects two hex colours, e.g. --colors '#5cc8e8,#4a6cf0'`);
  return c;
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      out[k] = v;
    } else out._.push(a);
  }
  return out;
}

function ensureBuilt() {
  const dist = join(ROOT, 'dist', 'index.html');
  if (!existsSync(dist)) {
    console.error('MolArt: building app (first run)…');
    execSync('npx vite build --logLevel error', { cwd: ROOT, stdio: 'inherit' });
  }
  return join(ROOT, 'dist');
}

async function withPage(fn) {
  const server = await serveStatic(ensureBuilt());
  const { browser, page, errors } = await launch();
  try {
    await openApp(page, server.url);
    return await fn(page, errors);
  } finally {
    await browser.close();
    server.close();
  }
}

async function prepare(page, args, file) {
  let info;
  if (args.pubchem) {
    info = await page.evaluate((q) => window.molart.fetchPubChem(q), args.pubchem);
  } else if (args.np) {
    info = await page.evaluate((q) => window.molart.fetchNaturalProduct(q), args.np);
  } else {
    let buf = readFileSync(file);
    let name = basename(file);
    if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
      buf = gunzipSync(buf);
      name = name.replace(/\.gz$/i, '');
    }
    const text = buf.toString('utf8');
    info = await page.evaluate(([t, n]) => window.molart.loadText(t, n), [text, name]);
  }
  if (!info) throw new Error('Failed to load molecule.');
  await page.evaluate(([seed, deform, rep, showH]) => {
    window.molart.setSeed(seed);
    window.molart.setDeform(deform);
    if (rep) window.molart.setRepresentation(rep);
    window.molart.setShowHydrogens(showH);
  }, [parseInt(args.seed ?? '42', 10), parseFloat(args.deform ?? '0'), args.rep ?? null, !!args.hydrogens]);
  if (args['no-faces']) await page.evaluate(() => window.molart.setFaces(false));
  await page.evaluate((on) => window.molart.setArtMode(on), !!args.art);
  if (args.ascii !== undefined) await page.evaluate((x) => window.molart.setAsciiAmount(x), parseFloat(args.ascii));
  await page.evaluate(() => window.molart.resetCamera());
  if (args.camera) await page.evaluate((c) => window.molart.setCamera(c), JSON.parse(readFileSync(args.camera, 'utf8')));
  return info;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (!cmd || args.help) return console.log(USAGE);

  if (cmd === 'styles') {
    const styles = await withPage((page) => page.evaluate(() => window.molart.styles()));
    for (const s of styles) console.log(`${s.id.padEnd(10)} ${s.label.padEnd(11)} ${s.technique}`);
    return;
  }

  const file = args._[1];
  if (!args.pubchem && !args.np && (!file || !existsSync(file))) {
    throw new Error(`Structure file not found: ${file ?? '(missing)'}\n\n${USAGE}`);
  }

  if (cmd === 'render') {
    const w = parseInt(args.width ?? '2400', 10), h = parseInt(args.height ?? args.width ?? '2400', 10);
    const style = args.style ?? 'normal';
    const base = args.pubchem ?? args.np ?? basename(file).replace(/\.[^.]+$/, '');
    const out = args.output ?? `${base.replace(/[^A-Za-z0-9._-]+/g, '-')}-${style}.png`;
    await withPage(async (page, errors) => {
      const info = await prepare(page, args, file);
      await page.evaluate((s) => window.molart.setStyle(s), style);
      if (args['color-scheme']) await page.evaluate((cs) => window.molart.setColorScheme(cs), args['color-scheme']);
      if (args['chain-style']) {
        const pairs = String(args['chain-style']).split(',').map((p) => p.trim()).filter(Boolean);
        for (const p of pairs) {
          const [eid, sid] = p.split('=').map((x) => x.trim());
          if (eid && sid) await page.evaluate(([e, s]) => window.molart.setEntityStyle(e, s, { visible: true }), [eid, sid]);
        }
      }
      if (args.colors) await page.evaluate((c) => window.molart.setColors(c[0], c[1]), parseColors(args.colors));
      const b64 = await page.evaluate(([W, H, T]) => window.molart.exportPNGBase64(W, H, { transparent: T }), [w, h, !!args.transparent]);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(out, Buffer.from(b64, 'base64'));
      const cam = await page.evaluate(() => window.molart.getCamera());
      console.log(JSON.stringify({ output: out, width: w, height: h, style, molecule: info.id, formula: info.formula, fingerprint: info.fingerprint, camera: cam }));
      if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'));
    });
    return;
  }

  if (cmd === 'gallery') {
    const size = parseInt(args.size ?? '1024', 10);
    const outDir = args['output-dir'] ?? 'outputs';
    mkdirSync(outDir, { recursive: true });
    await withPage(async (page, errors) => {
      const info = await prepare(page, args, file);
      const slug = info.id.replace(/[^A-Za-z0-9._-]+/g, '-');
      const ids = (args.styles ?? (await page.evaluate(() => window.molart.styles().map((s) => s.id)).then((x) => x.join(',')))).split(',');
      for (const id of ids) {
        await page.evaluate((s) => window.molart.setStyle(s), id);
        if (args.colors) await page.evaluate((c) => window.molart.setColors(c[0], c[1]), parseColors(args.colors));
        const b64 = await page.evaluate(([n]) => window.molart.exportPNGBase64(n, n), [size]);
        const p = join(outDir, `${slug}-${id}.png`);
        writeFileSync(p, Buffer.from(b64, 'base64'));
        console.log(p);
      }
      if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'));
    });
    return;
  }

  throw new Error(`Unknown command "${cmd}".\n\n${USAGE}`);
}

main().catch((e) => {
  console.error('MolArt:', e.message);
  process.exit(1);
});
