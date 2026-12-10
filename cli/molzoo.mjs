#!/usr/bin/env node
// MolZoo CLI: renders small molecules, proteins, DNA/RNA, and mixed-style biomolecular
// complexes through headless Chromium using the exact same WebGL2 renderer as the interactive app.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from './browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `MolZoo: artist-inspired 3D molecular zoo & studio for small molecules, proteins, DNA/RNA & complexes

usage:
  molzoo render  <file | --sample <id> | --bio <id> | --pdb <id> | --alphafold <uniprot> |
                  --pubchem <query> | --np <query> | --recipe <scene.molzoo.json>>
                 [--style <id>] [--rep auto|ribbon|surface|flow|blob|ball-stick|sticks|spacefill]
                 [--color-scheme style|ss|chain|plddt|hydrophobicity|rainbow|base]
                 [--chain-style A=frosted,B=ceramic,MK1=gummy,POCKET=coral]
                 [--hide D,E,F] [--frame A,B,C] [--mix auto|<presetId>] [--assembly]
                 [--hydrogens] [--width 2400] [--height 2400] [--seed 42] [--deform 0..1]
                 [--colors '#f25cbd,#7861f2'] [--camera cam.json] [--art] [--transparent]
                 [--output out.png]

  molzoo gallery <source> [--styles normal,gummy,silicone,vangogh,hokusai,klimt,glass]
                 [--rep auto|ribbon|surface|flow|ball-stick|sticks|spacefill]
                 [--size 1024] [--output-dir outputs/]

  molzoo inspect <source> [--assembly]
  molzoo styles  [--json]
  molzoo samples [--json]
`;

function parseColors(v) {
  const c = String(v).split(',').map((x) => (x.startsWith('#') ? x : '#' + x));
  if (c.length !== 2 || !c.every((x) => /^#[0-9a-f]{6}$/i.test(x))) {
    throw new Error(`--colors expects two hex colours, e.g. --colors '#5cc8e8,#4a6cf0'`);
  }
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
    console.error('MolZoo: building app (first run)...');
    execSync('npx vite build --logLevel error', { cwd: ROOT, stdio: 'inherit' });
  }
  return join(ROOT, 'dist');
}

async function withPage(fn, query = 'empty=1') {
  const server = await serveStatic(ensureBuilt());
  const { browser, page, errors } = await launch();
  try {
    await openApp(page, server.url, query);
    return await fn(page, errors);
  } finally {
    await browser.close();
    server.close();
  }
}

function hasSource(args, file) {
  return !!(args.recipe || args.bio || args.sample || args.pdb || args.alphafold || args.pubchem || args.np || (file && existsSync(file)));
}

function defaultSlug(args, file) {
  if (args.recipe) return basename(args.recipe).replace(/\.molzoo\.json$|\.molart\.json$|\.json$/i, '');
  if (args.bio) return args.bio;
  if (args.sample) return args.sample;
  if (args.pdb) return args.pdb.toUpperCase();
  if (args.alphafold) return `AF-${args.alphafold.toUpperCase()}`;
  if (args.pubchem) return args.pubchem;
  if (args.np) return args.np;
  return basename(file).replace(/\.gz$/i, '').replace(/\.[^.]+$/, '');
}

async function loadSource(page, args, file) {
  if (args.recipe) {
    const text = readFileSync(args.recipe, 'utf8');
    return page.evaluate((t) => window.molzoo.applyRecipe(t), text);
  }
  if (args.bio) {
    return page.evaluate((id) => window.molzoo.loadBioSample(id), args.bio);
  }
  if (args.sample) {
    return page.evaluate((id) => window.molzoo.loadSample(id), args.sample);
  }
  if (args.pdb) {
    return page.evaluate(([id, asm]) => window.molzoo.fetchRCSB(id, asm), [args.pdb, !!args.assembly]);
  }
  if (args.alphafold) {
    return page.evaluate((u) => window.molzoo.fetchAlphaFold(u), args.alphafold);
  }
  if (args.pubchem) {
    return page.evaluate((q) => window.molzoo.fetchPubChem(q), args.pubchem);
  }
  if (args.np) {
    return page.evaluate((q) => window.molzoo.fetchNaturalProduct(q), args.np);
  }
  let buf = readFileSync(file);
  let name = basename(file);
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    buf = gunzipSync(buf);
    name = name.replace(/\.gz$/i, '');
  }
  const text = buf.toString('utf8');
  return page.evaluate(([t, n]) => window.molzoo.loadText(t, n), [text, name]);
}

async function prepare(page, args, file) {
  const info = await loadSource(page, args, file);
  if (!info) throw new Error('Failed to load structure.');
  if (!args.recipe) {
    await page.evaluate(([seed, deform, rep, showH]) => {
      window.molzoo.setSeed(seed);
      window.molzoo.setDeform(deform);
      if (rep) window.molzoo.setRepresentation(rep);
      window.molzoo.setShowHydrogens(showH);
    }, [parseInt(args.seed ?? '42', 10), parseFloat(args.deform ?? '0'), args.rep ?? null, !!args.hydrogens]);
    if (args['no-faces']) await page.evaluate(() => window.molzoo.setFaces(false));
    await page.evaluate((on) => window.molzoo.setArtMode(on), !!args.art);
    if (args.ascii !== undefined) await page.evaluate((x) => window.molzoo.setAsciiAmount(x), parseFloat(args.ascii));
  }
  return info;
}

async function applyStylingAndCamera(page, args) {
  if (args.style) {
    await page.evaluate((s) => window.molzoo.setStyle(s), args.style);
  } else if (!args.recipe) {
    await page.evaluate(() => window.molzoo.setStyle('normal'));
  }

  if (args['color-scheme']) {
    await page.evaluate((cs) => window.molzoo.setColorScheme(cs), args['color-scheme']);
  }

  if (args.mix) {
    if (args.mix === 'auto') {
      await page.evaluate(() => window.molzoo.autoMixComplex());
    } else {
      const ok = await page.evaluate((id) => window.molzoo.applyMixPreset(id), args.mix);
      if (!ok) throw new Error(`Mix preset "${args.mix}" not found on this structure.`);
    }
  }

  if (args.hide) {
    const ids = String(args.hide).split(',').map((x) => x.trim()).filter(Boolean);
    for (const q of ids) {
      await page.evaluate((eid) => window.molzoo.setEntityStyle(eid, null, { visible: false }), q);
    }
  }

  if (args['chain-style']) {
    const pairs = String(args['chain-style']).split(',').map((p) => p.trim()).filter(Boolean);
    for (const p of pairs) {
      const [eid, sid] = p.split('=').map((x) => x.trim());
      if (eid && sid) {
        await page.evaluate(([e, s]) => window.molzoo.setEntityStyle(e, s, { visible: true }), [eid, sid]);
      }
    }
  }

  if (args.colors) {
    await page.evaluate((c) => window.molzoo.setColors(c[0], c[1]), parseColors(args.colors));
  }

  if (args.camera) {
    await page.evaluate((c) => window.molzoo.setCamera(c), JSON.parse(readFileSync(args.camera, 'utf8')));
  } else if (args.frame) {
    const frameIds = String(args.frame).split(',').map((x) => x.trim()).filter(Boolean);
    await page.evaluate((ids) => window.molzoo.frameComponents(ids), frameIds);
  } else if (!args.recipe) {
    await page.evaluate(() => window.molzoo.resetCamera());
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (!cmd || args.help) return console.log(USAGE);

  if (cmd === 'styles') {
    const styles = await withPage((page) => page.evaluate(() => window.molzoo.styles()));
    if (args.json) {
      console.log(JSON.stringify(styles, null, 2));
    } else {
      for (const s of styles) {
        console.log(`${s.id.padEnd(12)} ${s.group.padEnd(10)} ${s.label.padEnd(17)} ${s.technique}`);
      }
    }
    return;
  }

  if (cmd === 'samples') {
    const samples = await withPage((page) => page.evaluate(() => window.molzoo.samples()));
    if (args.json) {
      console.log(JSON.stringify(samples, null, 2));
    } else {
      console.log('SMALL MOLECULES (--sample <id>):');
      for (const s of samples.smallMolecules) {
        console.log(`  ${s.id.padEnd(16)} ${s.name.padEnd(22)} ${String(Math.round(s.mw)).padStart(4)} Da  ${s.npClass}`);
      }
      console.log('\nBIOMOLECULES (--bio <id>):');
      for (const b of samples.bio) {
        const sub = b.nucleicType ? `${b.modality}/${b.nucleicType}` : b.modality;
        const presets = b.mixPresets.length ? `  [presets: ${b.mixPresets.map((p) => p.id).join(', ')}]` : '';
        console.log(`  ${b.id.padEnd(10)} ${sub.padEnd(14)} ${b.name.padEnd(28)} ${b.tag}${presets}`);
      }
    }
    return;
  }

  const file = args._[1];
  if (!hasSource(args, file)) {
    throw new Error(`Structure source not found: ${file ?? '(missing)'}\n\n${USAGE}`);
  }

  if (cmd === 'inspect') {
    await withPage(async (page, errors) => {
      const info = await loadSource(page, args, file);
      if (!info) throw new Error('Failed to load structure.');
      console.log(JSON.stringify(info, null, 2));
      if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'));
    });
    return;
  }

  if (cmd === 'render') {
    const w = parseInt(args.width ?? '2400', 10), h = parseInt(args.height ?? args.width ?? '2400', 10);
    const style = args.style ?? (args.recipe ? 'recipe' : 'normal');
    const base = defaultSlug(args, file);
    const out = args.output ?? `${base.replace(/[^A-Za-z0-9._-]+/g, '-')}-${style}.png`;
    await withPage(async (page, errors) => {
      await prepare(page, args, file);
      await applyStylingAndCamera(page, args);
      const info = await page.evaluate(() => window.molzoo.info());
      const b64 = await page.evaluate(([W, H, T]) => window.molzoo.exportPNGBase64(W, H, { transparent: T }), [w, h, !!args.transparent]);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(out, Buffer.from(b64, 'base64'));
      const cam = await page.evaluate(() => window.molzoo.getCamera());
      console.log(JSON.stringify({
        output: out,
        width: w,
        height: h,
        modality: info.modality,
        style,
        molecule: info.id,
        formula: info.formula,
        entities: info.entities?.length ?? 0,
        fingerprint: info.fingerprint,
        camera: cam,
      }));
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
      await page.evaluate(() => window.molzoo.resetCamera());
      if (args.camera) await page.evaluate((c) => window.molzoo.setCamera(c), JSON.parse(readFileSync(args.camera, 'utf8')));
      const slug = info.id.replace(/[^A-Za-z0-9._-]+/g, '-');
      const ids = (args.styles ?? (await page.evaluate(() => window.molzoo.styles().map((s) => s.id)).then((x) => x.join(',')))).split(',');
      for (const id of ids) {
        await page.evaluate((s) => window.molzoo.setStyle(s), id);
        if (args['color-scheme']) await page.evaluate((cs) => window.molzoo.setColorScheme(cs), args['color-scheme']);
        if (args.colors) await page.evaluate((c) => window.molzoo.setColors(c[0], c[1]), parseColors(args.colors));
        const b64 = await page.evaluate(([n, t]) => window.molzoo.exportPNGBase64(n, n, { transparent: t }), [size, !!args.transparent]);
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
  console.error('MolZoo:', e.message);
  process.exit(1);
});
