import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildIllustratorSVG, buildLayeredPSD, stampPngDpi } from '../src/io/designExport';

/** Minimal valid 1x1 transparent PNG bytes for testing `stampPngDpi`. */
const MINIMAL_PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, // PNG signature
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, // IHDR len + type
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, // RGBA + CRC
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82, // IEND
]);

describe('Design-tool exports (300-DPI PNG, layered Photoshop PSD, Illustrator SVG)', () => {
  it('stamps a spec-compliant 300-DPI pHYs chunk into PNG output', () => {
    const out = stampPngDpi(MINIMAL_PNG, 300);
    expect(out.length).toBe(MINIMAL_PNG.length + 21);
    const dv = new DataView(out.buffer, out.byteOffset);
    // pHYs chunk starts immediately after 8-byte sig + 25-byte IHDR = byte 33
    expect(dv.getUint32(33, false)).toBe(9);
    expect(String.fromCharCode(out[37], out[38], out[39], out[40])).toBe('pHYs');
    expect(dv.getUint32(41, false)).toBe(11811); // 300 DPI in px/meter
    expect(dv.getUint32(45, false)).toBe(11811);
    expect(out[49]).toBe(1); // meter unit
  });

  it('builds a spec-compliant multi-layer 300-DPI Adobe Photoshop .psd binary', () => {
    const w = 16, h = 12;
    const bg = new Uint8ClampedArray(w * h * 4).fill(255);
    const chainA = new Uint8ClampedArray(8 * 8 * 4);
    for (let i = 0; i < 64; i++) {
      chainA[4 * i] = 220; chainA[4 * i + 1] = 60; chainA[4 * i + 2] = 40; chainA[4 * i + 3] = 255;
    }
    const psd = buildLayeredPSD(
      w,
      h,
      [
        { name: 'Background', width: w, height: h, rgba: bg, visible: true },
        { name: 'Chain A - Coral Reef', left: 4, top: 2, width: 8, height: 8, rgba: chainA, visible: true },
      ],
      300,
    );
    const dv = new DataView(psd.buffer, psd.byteOffset);
    // Header checks
    expect(String.fromCharCode(psd[0], psd[1], psd[2], psd[3])).toBe('8BPS');
    expect(dv.getUint16(4, false)).toBe(1); // PSD v1
    expect(dv.getUint16(12, false)).toBe(4); // RGBA
    expect(dv.getUint32(14, false)).toBe(h);
    expect(dv.getUint32(18, false)).toBe(w);
    expect(dv.getUint16(22, false)).toBe(8); // 8-bit
    expect(dv.getUint16(24, false)).toBe(3); // RGB mode
    // Image Resources section starts at offset 26 + 4 (empty color mode) = 30
    const resLen = dv.getUint32(30, false);
    expect(resLen).toBeGreaterThanOrEqual(28);
    expect(String.fromCharCode(psd[34], psd[35], psd[36], psd[37])).toBe('8BIM');
    expect(dv.getUint16(38, false)).toBe(0x03ed); // ResolutionInfo
    expect(dv.getUint32(46, false)).toBe(300 * 65536); // 300 DPI fixed point
    // Layer count inside Layer & Mask section
    const lmOff = 34 + resLen;
    const lmLen = dv.getUint32(lmOff, false);
    expect(lmLen).toBeGreaterThan(60);
    const layerCount = dv.getInt16(lmOff + 8, false);
    expect(layerCount).toBe(-2); // 2 layers with merged alpha transparency
  });

  it('builds an Adobe Illustrator-native 300-DPI SVG with named <g> layers and editable <text>', () => {
    const svg = buildIllustratorSVG({
      width: 2400,
      height: 2400,
      dpi: 300,
      background: '#ffffff',
      title: 'DNA Structures Zoo',
      subtitle: '14 specimens · MolArt 300 DPI',
      layers: [
        {
          id: 'dna-nanopore',
          label: '6-Helix DNA Nanopore',
          dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
          x: 200,
          y: 300,
          width: 480,
          height: 480,
          caption: '6-Helix DNA Nanopore (7YWH)',
          subCaption: 'Coral Reef',
          captionX: 440,
          captionY: 810,
        },
      ],
    });
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
    expect(svg).toContain('width="203.20mm" height="203.20mm" viewBox="0 0 2400 2400"');
    expect(svg).toContain('<g id="Background">');
    expect(svg).toContain('<g id="dna-nanopore_1">');
    expect(svg).toContain('<text ');
    expect(svg).toContain('6-Helix DNA Nanopore (7YWH)');
    expect(svg).toContain('<g id="Header_Labels">');
  });

  it('verifies every curated Zoo manifest contains at least 14 specimens', () => {
    const manifests = [
      'default-zoo.json',
      'zoo-small-molecule.json',
      'zoo-protein.json',
      'zoo-dna.json',
      'zoo-rna.json',
      'zoo-complex.json',
    ];
    for (const file of manifests) {
      const json = JSON.parse(readFileSync(join(process.cwd(), 'public', 'zoo', file), 'utf8'));
      expect(json.items.length, `${file} specimen count`).toBeGreaterThanOrEqual(14);
    }
  });
});
