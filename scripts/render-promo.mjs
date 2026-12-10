/**
 * MolZoo Cinematic Seamless-Loop Promo Video Renderer (1280x720 @ 30fps, 29.0s = 870 frames).
 *
 * Narrative arc (100% pixel-exact seamless infinite loop):
 *   - Frame 0: Opens on Indinavir (MK1 from HIV-1 Protease 1HSG) in Gummy Bear at warm Sunrise light.
 *   - Act 1A (0.0s -> 7.8s): Indinavir morphs through 13 styles, accelerating smoothly while the sun
 *     sweeps from Sunrise to Noon across the white canvas and the camera gently orbits.
 *   - Act 1B (7.8s -> 15.6s): Faster & faster! Both molecules AND styles transform across ALL 4
 *     modalities (Small Molecules -> Proteins -> DNA -> RNA -> Mixed Complexes) as light sweeps to Sunset.
 *   - Act 2 (15.6s -> 24.4s): Joyful Apple-Messages elastic jump into the 3D rotating Molecular Zoos:
 *     Small Molecules -> RNA Zoo -> DNA Zoo -> Proteins Zoo -> Complexes Zoo (slowing down on 1HSG).
 *   - Act 3 (24.4s -> 29.0s): Smooth dive from Complexes Zoo into live 3D HIV-1 Protease + Indinavir
 *     (Ice + Porcelain + Coral Pocket + Gummy Bear Indinavir), followed by a 2-layer VFX zoom straight
 *     into the active site as the enzyme dissolves away, landing on the EXACT Frame 0 camera & sunrise!
 *
 * Outputs:
 *   - promo/molzoo-promo.mp4   (1280x720 30fps H.264 HD, LinkedIn / social / GitHub <video> ready)
 *   - docs/molzoo-promo.webp   (800x450 15fps animated WebP, native inline GitHub README embed)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { findChromium, openApp, serveStatic } from '../cli/browser.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const FRAME_DIR = process.argv[2] || path.join(os.tmpdir(), 'molzoo-promo-frames');
const OUT_MP4 = path.join(ROOT, 'promo', 'molzoo-promo.mp4');
const OUT_WEBP = path.join(ROOT, 'docs', 'molzoo-promo.webp');

const W = 1280;
const H = 720;
const FPS = 30;
const TOTAL_SEC = 17.0;
const TOTAL_FRAMES = Math.round(TOTAL_SEC * FPS); // 510

fs.rmSync(FRAME_DIR, { recursive: true, force: true });
fs.mkdirSync(FRAME_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });
fs.mkdirSync(path.dirname(OUT_WEBP), { recursive: true });

// =========================================================================
// SUNRISE -> NOON -> GOLDEN HOUR -> SUNSET TIMELAPSE CURVE
// =========================================================================
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
function easeInOutCubic(t) {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function lerpHex(c1, c2, t) {
  const n1 = parseInt(c1.slice(1), 16);
  const n2 = parseInt(c2.slice(1), 16);
  const r = Math.round(lerp((n1 >> 16) & 255, (n2 >> 16) & 255, t));
  const g = Math.round(lerp((n1 >> 8) & 255, (n2 >> 8) & 255, t));
  const b = Math.round(lerp(n1 & 255, n2 & 255, t));
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Map dayProgress p in [0, 1] (0 = Sunrise, 0.5 = High Noon, 1 = Sunset) to PadLight + label. */
function sunState(p) {
  p = clamp01(p);
  const angle = lerp(Math.PI * 0.88, Math.PI * 0.12, p); // Left sunrise -> overhead noon -> right sunset
  const x = Math.cos(angle) * 0.88;
  const y = 0.18 + Math.sin(angle) * 0.72;
  let color;
  if (p < 0.25) color = lerpHex('#ffbc78', '#fff0d8', p / 0.25);
  else if (p < 0.55) color = lerpHex('#fff0d8', '#ffffff', (p - 0.25) / 0.30);
  else if (p < 0.80) color = lerpHex('#ffffff', '#ffd494', (p - 0.55) / 0.25);
  else color = lerpHex('#ffd494', '#ff9662', (p - 0.80) / 0.20);
  const phase = p < 0.22 ? 'SUNRISE' : p < 0.42 ? 'MORNING' : p < 0.62 ? 'NOON' : p < 0.82 ? 'GOLDEN HOUR' : 'SUNSET';
  return { x, y, color, phase, p };
}

/** Orbit a CameraState horizontally around its target by yawRad (and slight pitchRad). */
function orbitCamera(baseCam, yawRad, pitchRad = 0, zoomMul = 1.0) {
  const t = baseCam.target;
  const up = norm3(baseCam.up);
  let d = [baseCam.position[0] - t[0], baseCam.position[1] - t[1], baseCam.position[2] - t[2]];
  // Rotate d around up by yawRad (Rodrigues)
  d = rotAxis(d, up, yawRad);
  // Rotate around camera right by pitchRad
  const right = norm3(cross3(up, d));
  d = rotAxis(d, right, pitchRad);
  const newUp = norm3(rotAxis(up, right, pitchRad));
  return {
    position: [t[0] + d[0] * zoomMul, t[1] + d[1] * zoomMul, t[2] + d[2] * zoomMul],
    target: [...t],
    up: newUp,
    fov: baseCam.fov,
  };
}
function cross3(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function rotAxis(v, k, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const kv = cross3(k, v);
  const dk = dot3(k, v);
  return [
    v[0] * c + kv[0] * s + k[0] * dk * (1 - c),
    v[1] * c + kv[1] * s + k[1] * dk * (1 - c),
    v[2] * c + kv[2] * s + k[2] * dk * (1 - c),
  ];
}
function lerpCam(a, b, u) {
  const pos = [lerp(a.position[0], b.position[0], u), lerp(a.position[1], b.position[1], u), lerp(a.position[2], b.position[2], u)];
  const target = [lerp(a.target[0], b.target[0], u), lerp(a.target[1], b.target[1], u), lerp(a.target[2], b.target[2], u)];
  const up = norm3([lerp(a.up[0], b.up[0], u), lerp(a.up[1], b.up[1], u), lerp(a.up[2], b.up[2], u)]);
  return { position: pos, target, up, fov: lerp(a.fov, b.fov, u) };
}

// =========================================================================
// ACT 1 TIMELINE: 30 ACCELERATING STYLE + MODALITY SHOTS (0.00s -> 9.20s)
// =========================================================================
const ACT1_SHOTS = [
  // Phase 1A: Hero Indinavir (MK1 inside 1HSG) opening in Slovak Folk, accelerating through 10 styles
  { dur: 0.82, kind: 'mk1', style: 'slovakfolk', styleLabel: 'Slovak Folk',     molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.62, kind: 'mk1', style: 'glass',      styleLabel: 'Dichroic Glass',  molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.52, kind: 'mk1', style: 'ceramic',    styleLabel: 'Porcelain',       molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.44, kind: 'mk1', style: 'iridescent', styleLabel: 'Soap Bubble',     molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.38, kind: 'mk1', style: 'gummy',      styleLabel: 'Gummy Bear',      molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.34, kind: 'mk1', style: 'chrome',     styleLabel: 'Liquid Chrome',   molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.30, kind: 'mk1', style: 'velvet',     styleLabel: 'Plush Fur',       molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.28, kind: 'mk1', style: 'origami',    styleLabel: 'Origami',         molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.24, kind: 'mk1', style: 'klimt',      styleLabel: 'Klimt',           molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },
  { dur: 0.22, kind: 'mk1', style: 'basquiat',   styleLabel: 'Basquiat',        molLabel: 'Indinavir', mod: 'SMALL MOL', accent: '#b85d19' },

  // Phase 1B: Faster & faster! Molecules AND styles change across ALL 4 modalities!
  { dur: 0.42, kind: 'sample', sampleId: 'paclitaxel', style: 'terrarium',  styleLabel: 'Forest Moss',      molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.28, kind: 'sample', sampleId: 'paclitaxel', style: 'dimsum',     styleLabel: 'Dim Sum',          molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.26, kind: 'sample', sampleId: 'paclitaxel', style: 'spaghetti',  styleLabel: 'Spaghetti',        molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.24, kind: 'sample', sampleId: 'paclitaxel', style: 'kompot',     styleLabel: 'Kompot',           molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.24, kind: 'sample', sampleId: 'paclitaxel', style: 'children',   styleLabel: 'Children Drawing', molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.22, kind: 'sample', sampleId: 'paclitaxel', style: 'davinci',    styleLabel: 'da Vinci',         molLabel: 'Paclitaxel',        mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.22, kind: 'sample', sampleId: 'artemisinin', style: 'cicmany',   styleLabel: 'Cicmany',          molLabel: 'Artemisinin',       mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },
  { dur: 0.22, kind: 'sample', sampleId: 'artemisinin', style: 'botanical', styleLabel: 'Floral Vine',      molLabel: 'Artemisinin',       mod: 'SMALL MOL', accent: '#b85d19', frontStage: true },

  // Proteins
  { dur: 0.34, kind: 'bio', modKey: 'protein', bioId: '1ubq', style: 'terrarium',  styleLabel: 'Forest Moss',  molLabel: 'Ubiquitin (1UBQ)',   mod: 'PROTEIN', accent: '#1d5bbf', frontStage: true },
  { dur: 0.24, kind: 'bio', modKey: 'protein', bioId: '1ubq', style: 'hokusai',    styleLabel: 'Hokusai',      molLabel: 'Ubiquitin (1UBQ)',   mod: 'PROTEIN', accent: '#1d5bbf', frontStage: true },
  { dur: 0.28, kind: 'bio', modKey: 'protein', bioId: '1tim', style: 'klimt',      styleLabel: 'Klimt',        molLabel: 'TIM Barrel (1TIM)',  mod: 'PROTEIN', accent: '#1d5bbf', frontStage: true },
  { dur: 0.22, kind: 'bio', modKey: 'protein', bioId: '1tim', style: 'origami',    styleLabel: 'Origami',      molLabel: 'TIM Barrel (1TIM)',  mod: 'PROTEIN', accent: '#1d5bbf' },
  { dur: 0.22, kind: 'bio', modKey: 'protein', bioId: '1ema', style: 'iridescent', styleLabel: 'Soap Bubble',  molLabel: 'GFP Barrel (1EMA)',  mod: 'PROTEIN', accent: '#1d5bbf' },

  // DNA & RNA
  { dur: 0.28, kind: 'bio', modKey: 'nucleic', bioId: '1bna', style: 'glass',      styleLabel: 'Dichroic Glass', molLabel: 'B-DNA (1BNA)',       mod: 'DNA', accent: '#0f7b6c' },
  { dur: 0.22, kind: 'bio', modKey: 'nucleic', bioId: '1bna', style: 'christmas',  styleLabel: 'Christmas',      molLabel: 'B-DNA (1BNA)',       mod: 'DNA', accent: '#0f7b6c', frontStage: true },
  { dur: 0.22, kind: 'bio', modKey: 'nucleic', bioId: '1kf1', style: 'crystal',    styleLabel: 'Crystal',        molLabel: 'G-Quadruplex (1KF1)',mod: 'DNA', accent: '#0f7b6c' },
  { dur: 0.26, kind: 'bio', modKey: 'nucleic', bioId: '1ehz', style: 'vangogh',    styleLabel: 'Van Gogh',       molLabel: 'Yeast tRNA (1EHZ)',  mod: 'RNA', accent: '#0f7b6c', frontStage: true },
  { dur: 0.22, kind: 'bio', modKey: 'nucleic', bioId: '1ehz', style: 'slovakfolk', styleLabel: 'Slovak Folk',    molLabel: 'Yeast tRNA (1EHZ)',  mod: 'RNA', accent: '#0f7b6c', frontStage: true },

  // Mixed-Style Complexes
  { dur: 0.30, kind: 'complex', bioId: '1zaa', mixIdx: 0, styleLabel: 'Plush Fur + Glass',        molLabel: 'Zinc Finger + DNA (1ZAA)',  mod: 'COMPLEX', accent: '#6d39b8' },
  { dur: 0.30, kind: 'complex', bioId: '7e23', mixIdx: 0, styleLabel: 'Porcelain + Gummy + Glass', molLabel: 'Antibody + Spike (7E23)',   mod: 'COMPLEX', accent: '#6d39b8' },
];

// Normalize Act 1 total duration to exactly 9.20s
const rawAct1 = ACT1_SHOTS.reduce((s, x) => s + x.dur, 0);
const ACT1_END = 9.20;
let accT = 0;
for (const sh of ACT1_SHOTS) {
  sh.t0 = accT;
  sh.dur = (sh.dur / rawAct1) * ACT1_END;
  accT += sh.dur;
  sh.t1 = accT;
}

// =========================================================================
// ACT 2 TIMELINE: 3D ROTATING ZOOS (9.20s -> 14.20s)
// =========================================================================
const ACT2_ZOOS = [
  { key: 'small-molecule', file: 'zoo/zoo-small-molecule.json', t0: 9.20,  t1: 10.20, label: 'Small Molecules Zoo',        sub: '16 Natural Products & Drugs',       mod: 'ZOO',         accent: '#b85d19' },
  { key: 'rna',            file: 'zoo/zoo-rna.json',            t0: 10.20, t1: 11.15, label: 'RNA Folds Zoo',              sub: '14 Catalytic & Regulatory RNAs',    mod: 'RNA ZOO',     accent: '#0f7b6c' },
  { key: 'dna',            file: 'zoo/zoo-dna.json',            t0: 11.15, t1: 12.10, label: 'DNA Structures Zoo',         sub: '14 Helices, Origami & Junctions',   mod: 'DNA ZOO',     accent: '#0f7b6c' },
  { key: 'protein',        file: 'zoo/zoo-protein.json',        t0: 12.10, t1: 13.05, label: 'Proteins & Enzymes Zoo',     sub: '14 Folds, Barrels & AlphaFold',     mod: 'PROTEIN ZOO', accent: '#1d5bbf' },
  { key: 'complex',        file: 'zoo/zoo-complex.json',        t0: 13.05, t1: 14.20, label: 'Biomolecular Complexes Zoo', sub: '14 Mixed-Style Multi-Chain Scenes', mod: 'COMPLEX ZOO', accent: '#6d39b8' },
];

const ACT3_ZOO_DIVE_END = 14.80;
const ACT3_COMPLEX_HOLD_END = 15.55;
const ACT3_END = TOTAL_SEC; // 17.00s

const srv = await serveStatic(DIST);
const browser = await chromium.launch({
  executablePath: findChromium(),
  headless: true,
  args: ['--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await openApp(page, srv.url, '');

// Hide Studio UI chrome inside our recording tab ONLY so WebGL canvas fills 100% of 1280x720!
await page.addStyleTag({
  content: `
    header, .dock, .drawer, .palette-bar, .status, .mod-bar, .bio-bar, .target-bar, .zoo-overlay, #drop, .error-bar {
      display: none !important;
    }
    html, body, #app, main, .stage, canvas {
      position: fixed !important;
      inset: 0 !important;
      width: ${W}px !important;
      height: ${H}px !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
    }
  `,
});

// Initialize in-page 1280x720 compositor + Zoo sprite loader + Apple-Keynote HUD painter
await page.evaluate(async ({ W, H, zooDecks }) => {
  window.molzoo.closeZoo();
  const comp = document.createElement('canvas');
  comp.width = W;
  comp.height = H;
  const ctx = comp.getContext('2d', { alpha: false });

  // Secondary offscreen buffer for 2-layer VFX dissolves
  const bufA = document.createElement('canvas');
  bufA.width = W;
  bufA.height = H;
  const ctxA = bufA.getContext('2d', { alpha: false });

  // Load all 5 Zoo manifests + high-res PNG sprites into memory once!
  const zoos = {};
  const fibonacciSpherePoint = (i, n) => {
    if (n <= 1) return [0, 0, 1];
    const golden = Math.PI * (3 - Math.sqrt(5));
    const y = 1 - ((i + 0.5) / n) * (n <= 6 ? 1.35 : 1.92);
    const yc = Math.max(-0.96, Math.min(0.96, y));
    const r = Math.sqrt(Math.max(0, 1 - yc * yc));
    const theta = golden * i;
    const p = [Math.sin(theta) * r, yc, Math.cos(theta) * r];
    const l = Math.hypot(p[0], p[1], p[2]) || 1;
    return [p[0] / l, p[1] / l, p[2] / l];
  };

  for (const d of zooDecks) {
    const manifest = await (await fetch(d.file)).json();
    const items = await Promise.all(
      manifest.items.map(async (it, i) => {
        const img = new Image();
        img.src = it.thumb;
        await img.decode();
        return {
          ...it,
          img,
          spherePos: it.pos ? it.pos : fibonacciSpherePoint(i, manifest.items.length),
          index: i,
        };
      }),
    );
    zoos[d.key] = { ...d, items };
  }

  const rotatePt = (p, yaw, pitch) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const x1 = p[0] * cy + p[2] * sy;
    const z1 = -p[0] * sy + p[2] * cy;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const y2 = p[1] * cp - z1 * sp;
    const z2 = p[1] * sp + z1 * cp;
    return [x1, y2, z2];
  };

  const emojiSpring = (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return 1 - Math.exp(-5.5 * t) * Math.cos(12.0 * t);
  };

  const drawRoundedRect = (c, x, y, w, h, r) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.closePath();
  };

  const drawHud = (c, hud) => {
    const font = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", sans-serif';
    c.save();

    // Top-left crisp MolZoo brand mark
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#181512';
    c.font = `700 24px ${font}`;
    c.fillText('MolZoo', 36, 42);
    c.fillStyle = '#807971';
    c.font = `500 13px ${font}`;
    c.fillText('Biomolecular Art Studio', 132, 43);

    // Top-right subtle Sunrise -> Sunset arc (Act 1) OR Zoo counter (Act 2)
    if (hud.sun) {
      const pw = 176, ph = 36, px = W - pw - 34, py = 24;
      c.save();
      c.shadowColor = 'rgba(20, 16, 12, 0.06)';
      c.shadowBlur = 14;
      c.shadowOffsetY = 4;
      drawRoundedRect(c, px, py, pw, ph, 18);
      c.fillStyle = 'rgba(255, 255, 255, 0.90)';
      c.fill();
      c.restore();
      drawRoundedRect(c, px, py, pw, ph, 18);
      c.strokeStyle = 'rgba(24, 21, 18, 0.08)';
      c.lineWidth = 1;
      c.stroke();

      // Delicate golden sunrise-to-sunset arc
      const ax = px + 44, ay = py + 25, ar = 20;
      c.beginPath();
      c.arc(ax, ay, ar, Math.PI * 1.06, Math.PI * 1.94, false);
      c.strokeStyle = 'rgba(184, 134, 64, 0.28)';
      c.lineWidth = 1.6;
      c.stroke();
      const sAng = Math.PI * 1.06 + hud.sun.p * (Math.PI * 0.88);
      const sx = ax + Math.cos(sAng) * ar;
      const sy = ay + Math.sin(sAng) * ar;
      c.beginPath();
      c.arc(sx, sy, 4.6, 0, Math.PI * 2);
      c.fillStyle = hud.sun.p < 0.25 ? '#f59f45' : hud.sun.p > 0.78 ? '#ef6f3c' : '#f4b93e';
      c.fill();

      c.fillStyle = '#5c554d';
      c.font = `600 11px ${font}`;
      c.textAlign = 'left';
      c.fillText(hud.sun.phase, px + 76, py + 19);
    } else if (hud.topBadge) {
      c.font = `600 11.5px ${font}`;
      const tw = c.measureText(hud.topBadge).width;
      const pw = tw + 30, ph = 34, px = W - pw - 34, py = 25;
      c.save();
      c.shadowColor = 'rgba(20, 16, 12, 0.06)';
      c.shadowBlur = 14;
      c.shadowOffsetY = 4;
      drawRoundedRect(c, px, py, pw, ph, 17);
      c.fillStyle = 'rgba(255, 255, 255, 0.90)';
      c.fill();
      c.restore();
      drawRoundedRect(c, px, py, pw, ph, 17);
      c.strokeStyle = 'rgba(24, 21, 18, 0.08)';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = '#5c554d';
      c.textAlign = 'center';
      c.fillText(hud.topBadge, px + pw / 2, py + 18);
    }

    // Bottom-center crisp Apple-style floating Style + Molecule / Zoo Label
    if (hud.styleLabel) {
      const pop = hud.popScale || 1.0;
      const modText = (hud.mod || '').toUpperCase();
      const styleText = hud.styleLabel;
      const molText = hud.molLabel || '';

      c.font = `700 11px ${font}`;
      const modW = modText ? c.measureText(modText).width + 20 : 0;
      c.font = `700 20px ${font}`;
      const styleW = c.measureText(styleText).width;
      c.font = `500 14.5px ${font}`;
      const molW = molText ? c.measureText(molText).width + 22 : 0;

      const pillW = Math.min(W - 80, 22 + modW + (modW ? 12 : 0) + styleW + molW + 24);
      const pillH = 50;
      const cx = W / 2;
      const cy = H - 46;

      c.save();
      c.translate(cx, cy);
      c.scale(pop, pop);
      c.globalAlpha = hud.alpha ?? 1.0;

      c.save();
      c.shadowColor = 'rgba(18, 15, 12, 0.10)';
      c.shadowBlur = 24;
      c.shadowOffsetY = 6;
      drawRoundedRect(c, -pillW / 2, -pillH / 2, pillW, pillH, 25);
      c.fillStyle = 'rgba(255, 255, 255, 0.94)';
      c.fill();
      c.restore();

      drawRoundedRect(c, -pillW / 2, -pillH / 2, pillW, pillH, 25);
      c.strokeStyle = 'rgba(24, 21, 18, 0.09)';
      c.lineWidth = 1.2;
      c.stroke();

      let curX = -pillW / 2 + 16;
      if (modText) {
        const accent = hud.accent || '#333333';
        drawRoundedRect(c, curX, -13, modW, 26, 13);
        c.fillStyle = accent + '1c';
        c.fill();
        c.fillStyle = accent;
        c.font = `700 11px ${font}`;
        c.textAlign = 'center';
        c.fillText(modText, curX + modW / 2, 0.5);
        curX += modW + 12;
      }

      c.fillStyle = '#181512';
      c.font = `700 20px ${font}`;
      c.textAlign = 'left';
      c.fillText(styleText, curX, 0.5);
      curX += styleW;

      if (molText) {
        c.fillStyle = '#b4ada4';
        c.font = `500 16px ${font}`;
        c.fillText('·', curX + 8, 0.5);
        c.fillStyle = '#6d665e';
        c.font = `500 14.5px ${font}`;
        c.fillText(molText, curX + 20, 0.5);
      }

      c.restore();
    }

    c.restore();
  };

  /** Draw a 3D rotating Molecular Zoo directly onto targetCtx with Apple-Messages spring bounce. */
  const drawZooOrb = (c, zooKey, opts) => {
    const deck = zoos[zooKey];
    const items = deck.items;
    const { yaw, pitch, enterElapsed, zoomMul = 1.0, fadeOthers = 1.0, heroId = null, globalAlpha = 1.0 } = opts;
    const cx = W / 2;
    const cy = H / 2 - 10;
    const R = Math.min(W, H) * 0.345 * zoomMul;
    const baseSize = Math.min(W, H) * (items.length <= 14 ? 0.255 : 0.235) * zoomMul;

    const projected = items.map((it) => {
      const rp = rotatePt(it.spherePos, yaw, pitch);
      const persp = 3.25 / (3.25 - rp[2]);
      const sx = cx + rp[0] * R * persp;
      const sy = cy - rp[1] * R * persp;
      const depthNorm = (rp[2] + 1) * 0.5; // 0 = back, 1 = front
      return { it, rp, sx, sy, persp, depthNorm };
    });
    projected.sort((a, b) => a.rp[2] - b.rp[2]);

    c.save();
    for (const p of projected) {
      const isHero = heroId && p.it.id === heroId;
      const stagger = p.it.index * 0.018;
      const spring = enterElapsed !== null ? emojiSpring((enterElapsed - stagger) / 0.38) : 1.0;
      if (spring <= 0.01) continue;
      const sScale = (0.58 + 0.48 * p.depthNorm) * (p.it.scale ?? 1.0) * spring;
      const drawSize = baseSize * sScale;
      const alpha = globalAlpha * (0.36 + 0.64 * p.depthNorm) * (isHero ? 1.0 : fadeOthers);
      if (alpha <= 0.01) continue;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(1, alpha));
      c.translate(p.sx, p.sy);
      // Gentle individual breathing float
      const bob = Math.sin(yaw * 2.4 + p.it.index * 1.17) * 3.5 * (isHero ? fadeOthers : 1.0);
      const tilt = Math.sin(yaw * 1.8 + p.it.index * 0.9) * 0.035 * (isHero ? fadeOthers : 1.0);
      c.translate(0, bob);
      c.rotate(tilt);
      c.drawImage(p.it.img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      c.restore();
    }
    c.restore();
  };

  window.__promo = {
    comp, ctx, bufA, ctxA, zoos, drawHud, drawZooOrb,
    waitFrame: (n = 3) => new Promise((res) => {
      let left = n;
      const step = () => (--left <= 0 ? res() : requestAnimationFrame(step));
      requestAnimationFrame(step);
    }),
    captureWebGLTo: (target) => {
      const glCanvas = document.querySelector('canvas');
      target.fillStyle = '#ffffff';
      target.fillRect(0, 0, W, H);
      target.drawImage(glCanvas, 0, 0, W, H);
    },
    exportCompBase64: () => comp.toDataURL('image/png').split(',')[1],
    getComplexHeroRot: () => {
      // Compute exact (yaw, pitch) so hiv-ice-gummy (items[0]) sits dead-center front (0, 0, +1)!
      const p = zoos.complex.items[0].spherePos;
      const yaw = Math.atan2(-p[0], p[2]);
      const z1 = -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw);
      const pitch = Math.atan2(p[1], z1);
      return { yaw, pitch };
    },
  };
}, { W, H, zooDecks: ACT2_ZOOS });

const saveFrame = async (idx) => {
  const b64 = await page.evaluate(() => window.__promo.exportCompBase64());
  fs.writeFileSync(path.join(FRAME_DIR, `frame_${String(idx).padStart(4, '0')}.png`), Buffer.from(b64, 'base64'));
};

// =========================================================================
// CALIBRATE EXACT FRAME-0 ANCHOR CAMERA (`camMK1`) & COMPLEX CAMERA (`camComplex`)
// =========================================================================
const { camMK1, camComplex, heroRot } = await page.evaluate(async () => {
  await window.molzoo.switchModality('complex');
  await window.molzoo.loadBioSample('1hsg');
  window.molzoo.applyMixPreset(0);
  window.molzoo.setEntityStyle('MK1', 'slovakfolk', { visible: true });
  window.molzoo.resetCamera();
  await window.__promo.waitFrame(3);
  const camComplex = window.molzoo.getCamera();

  window.molzoo.setEntityStyle('A', null, { visible: false });
  window.molzoo.setEntityStyle('B', null, { visible: false });
  window.molzoo.setEntityStyle('POCKET', null, { visible: false });
  window.molzoo.setEntityStyle('MK1', 'slovakfolk', { visible: true });
  window.molzoo.frameComponents(['MK1']);
  await window.__promo.waitFrame(3);
  const camMK1 = window.molzoo.getCamera();
  return { camMK1, camComplex, heroRot: window.__promo.getComplexHeroRot() };
});
console.log('Calibrated cameras:', { camMK1, camComplex, heroRot });

const tStart = performance.now();
let currentKey = '';
let currentBaseCam = camMK1;
let lastAct1ShotIdx = -1;
let shotChangeFrame = 0;

// =========================================================================
// RENDER ALL 870 FRAMES (29.0s @ 30fps)
// =========================================================================
for (let f = 0; f < TOTAL_FRAMES; f++) {
  const t = f / FPS;

  if (t < ACT1_END) {
    // ---------------------------------------------------------------------
    // ACT 1: ACCELERATING STYLES & MODALITIES + SUNRISE-TO-SUNSET TIMELAPSE
    // ---------------------------------------------------------------------
    let si = ACT1_SHOTS.findIndex((sh) => t >= sh.t0 && t < sh.t1);
    if (si < 0) si = ACT1_SHOTS.length - 1;
    const sh = ACT1_SHOTS[si];
    const localT = t - sh.t0;
    const dayP = t / ACT1_END;
    const sun = sunState(dayP);

    if (si !== lastAct1ShotIdx) {
      lastAct1ShotIdx = si;
      shotChangeFrame = f;
      const molKey = sh.kind === 'mk1' ? 'mk1' : sh.kind === 'sample' ? `s:${sh.sampleId}` : `${sh.kind}:${sh.bioId}`;
      const needMolLoad = molKey !== currentKey;
      currentKey = molKey;

      currentBaseCam = await page.evaluate(async ({ sh, needMolLoad, camMK1 }) => {
        if (sh.kind === 'mk1') {
          if (needMolLoad) {
            await window.molzoo.switchModality('complex');
            await window.molzoo.loadBioSample('1hsg');
            window.molzoo.setEntityStyle('A', null, { visible: false });
            window.molzoo.setEntityStyle('B', null, { visible: false });
            window.molzoo.setEntityStyle('POCKET', null, { visible: false });
          }
          window.molzoo.setEntityStyle('MK1', sh.style, { visible: true });
          window.molzoo.setCamera(camMK1);
          return camMK1;
        } else if (sh.kind === 'sample') {
          if (needMolLoad) {
            await window.molzoo.switchModality('small-molecule');
            await window.molzoo.loadSample(sh.sampleId);
          }
          window.molzoo.setStyle(sh.style);
          if (needMolLoad || sh.frontStage) window.molzoo.resetCamera();
          return window.molzoo.getCamera();
        } else if (sh.kind === 'bio') {
          if (needMolLoad) {
            await window.molzoo.switchModality(sh.modKey);
            await window.molzoo.loadBioSample(sh.bioId);
          }
          window.molzoo.setStyle(sh.style);
          if (needMolLoad || sh.frontStage) window.molzoo.resetCamera();
          return window.molzoo.getCamera();
        } else {
          // Complex mix preset
          await window.molzoo.switchModality('complex');
          await window.molzoo.loadBioSample(sh.bioId);
          window.molzoo.applyMixPreset(sh.mixIdx);
          window.molzoo.resetCamera();
          return window.molzoo.getCamera();
        }
      }, { sh, needMolLoad, camMK1 });
    }

    // Smooth camera orbit (starts at exact 0.0 rad at Frame 0 for exact seamless loop!)
    const yaw = sh.kind === 'mk1'
      ? Math.sin(t * 0.65) * 0.42 // t=0 -> yaw=0.0 EXACT!
      : sh.frontStage
        ? (localT - sh.dur * 0.5) * 0.24 // subtle gentle parallax keeping front-staged art centered
        : (localT - sh.dur * 0.5) * 0.52;
    const pitch = sh.kind === 'mk1' ? Math.sin(t * 0.45) * 0.10 : 0.03 * Math.sin(t * 1.4);
    const cam = orbitCamera(currentBaseCam, yaw, pitch, 1.0);
    const popAge = (f - shotChangeFrame) / 5;
    const popScale = popAge < 1 ? 1.0 + 0.045 * Math.sin(popAge * Math.PI) : 1.0;

    await page.evaluate(async ({ cam, sun, sh, popScale }) => {
      window.molzoo.setLights([{ x: sun.x, y: sun.y, color: sun.color }]);
      window.molzoo.setCamera(cam);
      await window.__promo.waitFrame(3);
      const { ctx, captureWebGLTo, drawHud } = window.__promo;
      captureWebGLTo(ctx);
      drawHud(ctx, {
        sun,
        mod: sh.mod,
        accent: sh.accent,
        styleLabel: sh.styleLabel,
        molLabel: sh.molLabel,
        popScale,
      });
    }, { cam, sun, sh, popScale });

    // Save the final Act 1 frame into bufA for smooth Jump-to-Zoo transition!
    if (f === Math.floor(ACT1_END * FPS) - 1) {
      await page.evaluate(() => window.__promo.captureWebGLTo(window.__promo.ctxA));
    }

  } else if (t < ACT2_ZOOS[ACT2_ZOOS.length - 1].t1) {
    // ---------------------------------------------------------------------
    // ACT 2: JUMP TO THE 3D ROTATING MOLECULAR ZOOS
    //   Small Molecules -> RNA -> DNA -> Proteins -> Complexes (slowing on 1HSG!)
    // ---------------------------------------------------------------------
    let zi = ACT2_ZOOS.findIndex((z) => t >= z.t0 && t < z.t1);
    if (zi < 0) zi = ACT2_ZOOS.length - 1;
    const zoo = ACT2_ZOOS[zi];
    const localT = t - zoo.t0;
    const dur = zoo.t1 - zoo.t0;
    const u = localT / dur;

    const isLastZoo = zi === ACT2_ZOOS.length - 1;
    let yaw, pitch;
    if (isLastZoo) {
      // Smoothly decelerate into heroRot so hiv-ice-gummy glides dead-center front!
      const rem = 1.0 - easeInOutCubic(u);
      yaw = heroRot.yaw - rem * 1.15;
      pitch = heroRot.pitch + rem * 0.22;
    } else {
      yaw = localT * 0.52 + zi * 0.85;
      pitch = 0.14 * Math.sin(localT * 1.2 + zi);
    }

    const prevZoo = zi > 0 ? ACT2_ZOOS[zi - 1] : null;
    const popScale = localT < 0.20 ? 1.0 + 0.045 * Math.sin((localT / 0.20) * Math.PI) : 1.0;

    await page.evaluate(({ zoo, prevZoo, zi, localT, yaw, pitch, popScale, W, H }) => {
      const { ctx, bufA, drawZooOrb, drawHud } = window.__promo;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      // Brief outgoing blend during first 0.24s of each Zoo jump
      if (localT < 0.24) {
        const outA = 1.0 - localT / 0.24;
        if (zi === 0) {
          // Jump from Act 1 last complex into Small Molecules Zoo
          ctx.save();
          ctx.globalAlpha = outA * 0.85;
          const sc = 1.0 - (1 - outA) * 0.35;
          ctx.translate(W / 2, H / 2);
          ctx.scale(sc, sc);
          ctx.drawImage(bufA, -W / 2, -H / 2);
          ctx.restore();
        } else if (prevZoo) {
          const prevDur = prevZoo.t1 - prevZoo.t0;
          drawZooOrb(ctx, prevZoo.key, {
            yaw: (prevDur + localT) * 0.52 + (zi - 1) * 0.85,
            pitch: 0.14 * Math.sin((prevDur + localT) * 1.2 + (zi - 1)),
            enterElapsed: null,
            zoomMul: 1.0 + (1 - outA) * 0.22,
            globalAlpha: outA * 0.8,
          });
        }
      }

      drawZooOrb(ctx, zoo.key, {
        yaw,
        pitch,
        enterElapsed: localT,
        zoomMul: 1.0,
        globalAlpha: 1.0,
      });

      drawHud(ctx, {
        topBadge: '6 ZOOS · 72 SPECIMENS',
        mod: zoo.mod,
        accent: zoo.accent,
        styleLabel: zoo.label,
        molLabel: zoo.sub,
        popScale,
      });
    }, { zoo, prevZoo, zi, localT, yaw, pitch, popScale, W, H });

  } else if (t < ACT3_ZOO_DIVE_END) {
    // ---------------------------------------------------------------------
    // ACT 3A (24.40s -> 25.35s): DIVE FROM COMPLEXES ZOO -> LIVE 3D 1HSG COMPLEX
    // ---------------------------------------------------------------------
    const u = (t - ACT2_ZOOS[ACT2_ZOOS.length - 1].t1) / (ACT3_ZOO_DIVE_END - ACT2_ZOOS[ACT2_ZOOS.length - 1].t1);
    const e = easeInOutCubic(u);

    // Ensure live 3D 1HSG full complex is loaded once (with Slovak Folk Indinavir inside!)
    if (currentKey !== '1hsg-full') {
      currentKey = '1hsg-full';
      await page.evaluate(async ({ camComplex }) => {
        await window.molzoo.switchModality('complex');
        await window.molzoo.loadBioSample('1hsg');
        window.molzoo.applyMixPreset(0);
        window.molzoo.setEntityStyle('MK1', 'slovakfolk', { visible: true });
        window.molzoo.setLights([{ x: 0.42, y: 0.68, color: '#ffe5be' }]);
        window.molzoo.setCamera(camComplex);
        await window.__promo.waitFrame(4);
      }, { camComplex });
    }

    const startCam = orbitCamera(camComplex, -0.18, 0.04, 1.38 - 0.38 * e);
    const liveAlpha = smoothstep(0.32, 0.88, u);
    const zooZoom = 1.0 + e * 2.55;
    const fadeOthers = 1.0 - smoothstep(0.05, 0.58, u);

    await page.evaluate(async ({ startCam, heroRot, zooZoom, fadeOthers, liveAlpha, u, W, H }) => {
      window.molzoo.setCamera(startCam);
      await window.__promo.waitFrame(3);
      const { ctx, bufA, ctxA, captureWebGLTo, drawZooOrb, drawHud } = window.__promo;
      captureWebGLTo(ctxA);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      if (liveAlpha < 0.99) {
        drawZooOrb(ctx, 'complex', {
          yaw: heroRot.yaw,
          pitch: heroRot.pitch,
          enterElapsed: null,
          zoomMul: zooZoom,
          fadeOthers,
          heroId: 'hiv-ice-gummy',
          globalAlpha: 1.0 - liveAlpha * 0.95,
        });
      }
      if (liveAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = liveAlpha;
        ctx.drawImage(bufA, 0, 0);
        ctx.restore();
      }

      drawHud(ctx, {
        topBadge: u < 0.5 ? 'COMPLEXES ZOO' : 'LIVE 3D STUDIO',
        mod: 'COMPLEX',
        accent: '#6d39b8',
        styleLabel: 'Ice + Porcelain + Slovak Folk',
        molLabel: 'HIV-1 Protease + Indinavir (1HSG)',
        popScale: 1.0,
      });
    }, { startCam, heroRot, zooZoom, fadeOthers, liveAlpha, u, W, H });

  } else if (t < ACT3_COMPLEX_HOLD_END) {
    // ---------------------------------------------------------------------
    // ACT 3B (25.35s -> 26.65s): HERO 1HSG COMPLEX ORBIT (SHOWING DRUG IN POCKET!)
    // ---------------------------------------------------------------------
    const u = (t - ACT3_ZOO_DIVE_END) / (ACT3_COMPLEX_HOLD_END - ACT3_ZOO_DIVE_END);
    const cam = orbitCamera(camComplex, lerp(-0.18, 0.14, easeInOutCubic(u)), lerp(0.04, 0.0, u), 1.0);
    const sunX = lerp(0.42, -0.25, u);
    const sunY = lerp(0.68, 0.56, u);
    const sunCol = lerpHex('#ffe5be', '#ffdfb2', u);

    await page.evaluate(async ({ cam, sunX, sunY, sunCol }) => {
      window.molzoo.setLights([{ x: sunX, y: sunY, color: sunCol }]);
      window.molzoo.setCamera(cam);
      await window.__promo.waitFrame(3);
      const { ctx, captureWebGLTo, drawHud } = window.__promo;
      captureWebGLTo(ctx);
      drawHud(ctx, {
        topBadge: 'MIXED-STYLE COMPLEX',
        mod: 'COMPLEX',
        accent: '#6d39b8',
        styleLabel: 'Ice + Porcelain + Slovak Folk',
        molLabel: 'HIV-1 Protease + Indinavir (1HSG)',
        popScale: 1.0,
      });
    }, { cam, sunX, sunY, sunCol });

  } else {
    // ---------------------------------------------------------------------
    // ACT 3C (26.65s -> 29.00s): SEAMLESS LOOP DIVE STRAIGHT INTO INDINAVIR (MK1) -> FRAME 0!
    //   Two-layer VFX dissolve at the EXACT same camera: Enzyme melts away around MK1!
    // ---------------------------------------------------------------------
    const u = Math.min(1, (t - ACT3_COMPLEX_HOLD_END) / (ACT3_END - ACT3_COMPLEX_HOLD_END));
    const e = easeInOutCubic(u);
    const camStart = orbitCamera(camComplex, 0.14, 0.0, 1.0);
    const cam = lerpCam(camStart, camMK1, e);
    const sun0 = sunState(0); // EXACT Frame 0 Sunrise!
    const sunX = lerp(-0.25, sun0.x, e);
    const sunY = lerp(0.56, sun0.y, e);
    const sunCol = lerpHex('#ffdfb2', sun0.color, e);
    const isoAlpha = smoothstep(0.28, 0.84, u);
    const showStartLabel = u > 0.62;
    const labelPop = Math.abs(u - 0.64) < 0.05 ? 1.03 : 1.0;

    await page.evaluate(async ({ cam, sunX, sunY, sunCol, isoAlpha, showStartLabel, labelPop, sun0, u, W, H }) => {
      const { ctx, bufA, ctxA, captureWebGLTo, drawHud } = window.__promo;
      window.molzoo.setLights([{ x: sunX, y: sunY, color: sunCol }]);
      window.molzoo.setCamera(cam);

      if (isoAlpha < 0.99) {
        // Layer A: Full Complex (with Slovak Folk Indinavir inside!)
        window.molzoo.setEntityStyle('A', 'frosted', { visible: true });
        window.molzoo.setEntityStyle('B', 'ceramic', { visible: true });
        window.molzoo.setEntityStyle('POCKET', 'coral', { visible: true });
        window.molzoo.setEntityStyle('MK1', 'slovakfolk', { visible: true });
        await window.__promo.waitFrame(3);
        captureWebGLTo(ctxA);
      }

      if (isoAlpha > 0.01) {
        // Layer B: Isolated Slovak Folk Indinavir (MK1) at the EXACT SAME camera!
        window.molzoo.setEntityStyle('A', null, { visible: false });
        window.molzoo.setEntityStyle('B', null, { visible: false });
        window.molzoo.setEntityStyle('POCKET', null, { visible: false });
        window.molzoo.setEntityStyle('MK1', 'slovakfolk', { visible: true });
        await window.__promo.waitFrame(3);
        captureWebGLTo(ctx);
      }

      if (isoAlpha <= 0.01) {
        ctx.drawImage(bufA, 0, 0);
      } else if (isoAlpha < 0.99) {
        // Composite isolated MK1 smoothly over full complex (MK1 stays 100% locked in 3D!)
        const tmp = document.createElement('canvas');
        tmp.width = W; tmp.height = H;
        tmp.getContext('2d').drawImage(window.__promo.comp, 0, 0);
        ctx.drawImage(bufA, 0, 0);
        ctx.save();
        ctx.globalAlpha = isoAlpha;
        ctx.drawImage(tmp, 0, 0);
        ctx.restore();
      }

      drawHud(ctx, showStartLabel
        ? {
            sun: { ...sun0, p: 0 },
            mod: 'SMALL MOL',
            accent: '#b85d19',
            styleLabel: 'Slovak Folk',
            molLabel: 'Indinavir',
            popScale: labelPop,
          }
        : {
            topBadge: 'ZOOM TO ACTIVE SITE',
            mod: 'COMPLEX',
            accent: '#6d39b8',
            styleLabel: 'Ice + Porcelain + Slovak Folk',
            molLabel: 'HIV-1 Protease + Indinavir (1HSG)',
            popScale: 1.0,
          });
    }, { cam, sunX, sunY, sunCol, isoAlpha, showStartLabel, labelPop, sun0, u, W, H });
  }

  await saveFrame(f);
  if ((f + 1) % 90 === 0 || f === TOTAL_FRAMES - 1) {
    const sec = ((performance.now() - tStart) / 1000).toFixed(1);
    console.log(`Rendered ${f + 1} / ${TOTAL_FRAMES} frames (${sec}s)`);
  }
}

await browser.close();
srv.close();

if (errors.length > 0) {
  console.error('Browser errors:', errors);
  process.exit(1);
}

// =========================================================================
// ENCODE HD MP4 (LINKEDIN / SOCIAL) & ANIMATED WEBP (GITHUB README)
// =========================================================================
console.log('Encoding HD MP4...');
const mp4Res = spawnSync('ffmpeg', [
  '-y',
  '-framerate', String(FPS),
  '-i', path.join(FRAME_DIR, 'frame_%04d.png'),
  '-c:v', 'libx264',
  '-profile:v', 'high',
  '-pix_fmt', 'yuv420p',
  '-crf', '19',
  '-preset', 'slow',
  '-movflags', '+faststart',
  OUT_MP4,
], { stdio: 'inherit' });
if (mp4Res.status !== 0) process.exit(mp4Res.status ?? 1);

console.log('Encoding GitHub README Animated WebP...');
const webpRes = spawnSync('ffmpeg', [
  '-y',
  '-framerate', String(FPS),
  '-i', path.join(FRAME_DIR, 'frame_%04d.png'),
  '-vf', 'fps=15,scale=800:450:flags=lanczos',
  '-c:v', 'libwebp',
  '-loop', '0',
  '-lossless', '0',
  '-q:v', '62',
  '-compression_level', '5',
  OUT_WEBP,
], { stdio: 'inherit' });
if (webpRes.status !== 0) process.exit(webpRes.status ?? 1);

const mp4MB = (fs.statSync(OUT_MP4).size / (1024 * 1024)).toFixed(2);
const webpMB = (fs.statSync(OUT_WEBP).size / (1024 * 1024)).toFixed(2);
console.log(`DONE! MP4: ${OUT_MP4} (${mp4MB} MB) | WebP: ${OUT_WEBP} (${webpMB} MB)`);
