/**
 * Publication & Design-Tool Export Engine (`designExport.ts`).
 *
 * Produces zero-dependency, print-ready outputs tailored for Adobe Photoshop, Adobe Illustrator,
 * Affinity Designer/Photo, BioRender, and scientific publications:
 *   1. `stampPngDpi(bytes, 300)` — injects a standards-compliant PNG `pHYs` chunk (11,811 px/m = 300 DPI).
 *   2. `buildLayeredPSD(w, h, layers, 300)` — binary Adobe Photoshop `.psd` (v1, 8-bit RGBA, 300 DPI,
 *      PackBits RLE compression) with separate named layers per complex chain/ligand or per Zoo specimen!
 *   3. `buildIllustratorSVG(opts)` — Adobe Illustrator-native SVG 1.1 with exact 300-DPI physical dimensions,
 *      independent named `<g id="...">` groups per subunit or Zoo specimen, lossless embedded artwork,
 *      and editable vector `<text>` labels!
 */

// =========================================================================
// 1. PNG 300-DPI `pHYs` CHUNK STAMPER
// =========================================================================
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Insert a 300-DPI `pHYs` chunk directly after `IHDR` in a valid PNG buffer. */
export function stampPngDpi(png: Uint8Array, dpi = 300): Uint8Array {
  // Minimum PNG: 8-byte sig + 25-byte IHDR
  if (png.length < 33 || png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) {
    return png;
  }
  const ppm = Math.round(dpi / 0.0254); // 300 DPI -> 11811 pixels per meter
  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9, false); // data length = 9
  chunk[4] = 0x70; chunk[5] = 0x48; chunk[6] = 0x59; chunk[7] = 0x73; // "pHYs"
  dv.setUint32(8, ppm, false);  // X pixels per unit
  dv.setUint32(12, ppm, false); // Y pixels per unit
  chunk[16] = 1;                // unit = meter
  dv.setUint32(17, crc32(chunk.subarray(4, 17)), false);

  const ihdrLen = new DataView(png.buffer, png.byteOffset + 8, 4).getUint32(0, false);
  const insertAt = 8 + 4 + 4 + ihdrLen + 4;
  if (insertAt > png.length) return png;

  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(png.subarray(insertAt), insertAt + chunk.length);
  return out;
}

export async function stampPngBlobDpi(blob: Blob, dpi = 300): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const stamped = stampPngDpi(bytes, dpi);
  return new Blob([stamped.buffer as ArrayBuffer], { type: 'image/png' });
}

// =========================================================================
// 2. LAYERED ADOBE PHOTOSHOP `.psd` WRITER (8-bit RGBA, 300 DPI, PackBits RLE)
// =========================================================================
export interface PsdLayerInput {
  name: string;
  /** Left & top offset inside the document canvas (pixels, default 0, 0). */
  left?: number;
  top?: number;
  width: number;
  height: number;
  /** Straight RGBA pixel data (`width * height * 4`). */
  rgba: Uint8ClampedArray | Uint8Array;
  opacity?: number; // 0..255, default 255
  visible?: boolean; // default true
}

/** PackBits RLE encoder for a single 8-bit scanline (spec-compliant with Adobe PSD Compression=1). */
function encodePackBitsRow(row: Uint8Array): Uint8Array {
  const n = row.length;
  const out: number[] = [];
  let i = 0;
  while (i < n) {
    // Check for run of >= 3 identical bytes
    let run = 1;
    while (i + run < n && run < 128 && row[i + run] === row[i]) run++;
    if (run >= 3) {
      out.push((257 - run) & 0xff, row[i]);
      i += run;
    } else {
      const start = i;
      let lit = 0;
      while (i < n && lit < 128) {
        if (i + 2 < n && row[i] === row[i + 1] && row[i] === row[i + 2]) break;
        i++;
        lit++;
      }
      out.push((lit - 1) & 0xff);
      for (let k = 0; k < lit; k++) out.push(row[start + k]);
    }
  }
  return new Uint8Array(out);
}

/** Encode a single 2D channel plane (`w * h`) as PSD RLE (compression=1, row byte-counts + packed rows). */
function encodeChannelRLE(plane: Uint8Array, w: number, h: number): { rowLengths: Uint16Array; data: Uint8Array } {
  const rowLengths = new Uint16Array(h);
  const rows: Uint8Array[] = [];
  let total = 0;
  for (let y = 0; y < h; y++) {
    const packed = encodePackBitsRow(plane.subarray(y * w, (y + 1) * w));
    rowLengths[y] = packed.length;
    rows.push(packed);
    total += packed.length;
  }
  const data = new Uint8Array(total);
  let off = 0;
  for (const r of rows) {
    data.set(r, off);
    off += r.length;
  }
  return { rowLengths, data };
}

class BinaryWriter {
  private chunks: Uint8Array[] = [];
  private total = 0;

  writeBytes(b: Uint8Array) {
    this.chunks.push(b);
    this.total += b.length;
  }
  writeAscii(s: string) {
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0x7f;
    this.writeBytes(b);
  }
  writeU8(v: number) {
    this.writeBytes(new Uint8Array([v & 0xff]));
  }
  writeU16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v & 0xffff, false);
    this.writeBytes(b);
  }
  writeI16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setInt16(0, v, false);
    this.writeBytes(b);
  }
  writeU32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v >>> 0, false);
    this.writeBytes(b);
  }
  writeI32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v | 0, false);
    this.writeBytes(b);
  }
  get length() {
    return this.total;
  }
  finish(): Uint8Array {
    const out = new Uint8Array(this.total);
    let off = 0;
    for (const c of this.chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }
}

/** Alpha-over composite all visible layers onto a flat `w x h` RGBA buffer for the PSD composite preview. */
function flattenLayers(w: number, h: number, layers: readonly PsdLayerInput[]): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (const l of layers) {
    if (l.visible === false) continue;
    const lx0 = Math.round(l.left ?? 0);
    const ly0 = Math.round(l.top ?? 0);
    const lOp = (l.opacity ?? 255) / 255;
    for (let y = 0; y < l.height; y++) {
      const dy = ly0 + y;
      if (dy < 0 || dy >= h) continue;
      for (let x = 0; x < l.width; x++) {
        const dx = lx0 + x;
        if (dx < 0 || dx >= w) continue;
        const si = (y * l.width + x) * 4;
        const sa = (l.rgba[si + 3] / 255) * lOp;
        if (sa <= 0) continue;
        const di = (dy * w + dx) * 4;
        const da = out[di + 3] / 255;
        const oa = sa + da * (1 - sa);
        if (oa > 0) {
          out[di] = Math.round((l.rgba[si] * sa + out[di] * da * (1 - sa)) / oa);
          out[di + 1] = Math.round((l.rgba[si + 1] * sa + out[di + 1] * da * (1 - sa)) / oa);
          out[di + 2] = Math.round((l.rgba[si + 2] * sa + out[di + 2] * da * (1 - sa)) / oa);
          out[di + 3] = Math.round(oa * 255);
        }
      }
    }
  }
  return out;
}

/**
 * Build a spec-compliant layered Adobe Photoshop `.psd` binary file (8-bit RGBA, 300 DPI).
 * Layers are ordered bottom-to-top (e.g. `[Background, Chain A, Chain B, Ligand, Labels]`).
 */
export function buildLayeredPSD(
  width: number,
  height: number,
  layers: readonly PsdLayerInput[],
  dpi = 300,
): Uint8Array {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const doc = new BinaryWriter();

  // ---- 1. File Header (26 bytes) ----
  doc.writeAscii('8BPS');
  doc.writeU16(1); // Version 1 (PSD)
  doc.writeBytes(new Uint8Array(6)); // Reserved
  doc.writeU16(4); // Channels: R, G, B, A
  doc.writeU32(h);
  doc.writeU32(w);
  doc.writeU16(8); // 8 bits per channel
  doc.writeU16(3); // Color mode: 3 = RGB

  // ---- 2. Color Mode Data (empty for RGB) ----
  doc.writeU32(0);

  // ---- 3. Image Resources Section (ResolutionInfo 0x03ED = 300 DPI) ----
  const resBlock = new BinaryWriter();
  resBlock.writeAscii('8BIM');
  resBlock.writeU16(0x03ed); // ResolutionInfo
  resBlock.writeU16(0);      // Empty Pascal name (padded to even)
  resBlock.writeU32(16);     // Resource data size = 16 bytes
  const fixedDpi = Math.round(dpi * 65536); // 16.16 fixed point
  resBlock.writeU32(fixedDpi); // hRes
  resBlock.writeU16(1);        // hResUnit = pixels/inch
  resBlock.writeU16(2);        // widthUnit = cm
  resBlock.writeU32(fixedDpi); // vRes
  resBlock.writeU16(1);        // vResUnit = pixels/inch
  resBlock.writeU16(2);        // heightUnit = cm
  const resBytes = resBlock.finish();
  doc.writeU32(resBytes.length);
  doc.writeBytes(resBytes);

  // ---- 4. Layer and Mask Information Section ----
  const layerInfo = new BinaryWriter();
  // Negative layer count signals the first alpha channel in merged data contains transparency for merged result
  layerInfo.writeI16(-layers.length);

  // Pre-encode all 4 channels (A=-1, R=0, G=1, B=2) for every layer so we know exact byte lengths
  const encodedLayers = layers.map((l) => {
    const lw = Math.max(0, Math.round(l.width));
    const lh = Math.max(0, Math.round(l.height));
    const left = Math.round(l.left ?? 0);
    const top = Math.round(l.top ?? 0);
    const planes: [number, Uint8Array][] = [
      [-1, new Uint8Array(lw * lh)],
      [0, new Uint8Array(lw * lh)],
      [1, new Uint8Array(lw * lh)],
      [2, new Uint8Array(lw * lh)],
    ];
    for (let i = 0; i < lw * lh; i++) {
      planes[1][1][i] = l.rgba[4 * i];
      planes[2][1][i] = l.rgba[4 * i + 1];
      planes[3][1][i] = l.rgba[4 * i + 2];
      planes[0][1][i] = l.rgba[4 * i + 3];
    }
    const chans = planes.map(([cid, pl]) => {
      const rle = encodeChannelRLE(pl, lw, lh);
      const cw = new BinaryWriter();
      cw.writeU16(1); // Compression = 1 (PackBits RLE)
      for (let y = 0; y < lh; y++) cw.writeU16(rle.rowLengths[y]);
      cw.writeBytes(rle.data);
      const bytes = cw.finish();
      return { cid, bytes };
    });
    return { l, lw, lh, left, top, chans };
  });

  // Layer records
  for (const el of encodedLayers) {
    layerInfo.writeI32(el.top);
    layerInfo.writeI32(el.left);
    layerInfo.writeI32(el.top + el.lh);
    layerInfo.writeI32(el.left + el.lw);
    layerInfo.writeU16(4); // 4 channels: A, R, G, B
    for (const ch of el.chans) {
      layerInfo.writeI16(ch.cid);
      layerInfo.writeU32(ch.bytes.length);
    }
    layerInfo.writeAscii('8BIM');
    layerInfo.writeAscii('norm'); // Normal blend mode
    layerInfo.writeU8(el.l.opacity ?? 255);
    layerInfo.writeU8(0); // Clipping = base
    // Flags: bit 1 = visible(0) / hidden(1)
    layerInfo.writeU8(el.l.visible === false ? 0x02 : 0x00);
    layerInfo.writeU8(0); // Filler

    // Extra data: mask(0) + blending ranges(0) + Pascal layer name (padded to multiple of 4)
    const cleanName = el.l.name.replace(/[^\x20-\x7e]/g, ' ').trim().slice(0, 63) || 'Layer';
    const nameLen = cleanName.length;
    const paddedNameLen = Math.ceil((nameLen + 1) / 4) * 4;
    const extra = new BinaryWriter();
    extra.writeU32(0); // Layer mask data size
    extra.writeU32(0); // Blending ranges size
    extra.writeU8(nameLen);
    extra.writeAscii(cleanName);
    for (let p = nameLen + 1; p < paddedNameLen; p++) extra.writeU8(0);
    const extraBytes = extra.finish();
    layerInfo.writeU32(extraBytes.length);
    layerInfo.writeBytes(extraBytes);
  }

  // Channel image data for every layer in order
  for (const el of encodedLayers) {
    for (const ch of el.chans) layerInfo.writeBytes(ch.bytes);
  }
  const layerInfoRaw = layerInfo.finish();
  const layerInfoPad = layerInfoRaw.length % 2 === 1 ? 1 : 0;

  const lmSection = new BinaryWriter();
  lmSection.writeU32(layerInfoRaw.length + layerInfoPad);
  lmSection.writeBytes(layerInfoRaw);
  if (layerInfoPad) lmSection.writeU8(0);
  lmSection.writeU32(0); // Global layer mask info length = 0
  const lmBytes = lmSection.finish();
  doc.writeU32(lmBytes.length);
  doc.writeBytes(lmBytes);

  // ---- 5. Merged Composite Image Data (RLE-compressed R, G, B, A planes) ----
  const flat = flattenLayers(w, h, layers);
  const compPlanes = [new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h), new Uint8Array(w * h)];
  for (let i = 0; i < w * h; i++) {
    compPlanes[0][i] = flat[4 * i];
    compPlanes[1][i] = flat[4 * i + 1];
    compPlanes[2][i] = flat[4 * i + 2];
    compPlanes[3][i] = flat[4 * i + 3];
  }
  const compRles = compPlanes.map((pl) => encodeChannelRLE(pl, w, h));
  doc.writeU16(1); // Compression = 1 (PackBits RLE)
  for (const cr of compRles) {
    for (let y = 0; y < h; y++) doc.writeU16(cr.rowLengths[y]);
  }
  for (const cr of compRles) doc.writeBytes(cr.data);

  return doc.finish();
}

// =========================================================================
// 3. ADOBE ILLUSTRATOR-NATIVE LAYERED SVG EXPORTER
// =========================================================================
export interface SvgImageLayer {
  id: string;
  label: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Optional editable vector text label placed cleanly beneath the item (for Zoo specimens). */
  caption?: string;
  subCaption?: string;
  captionX?: number;
  captionY?: number;
  captionFontSize?: number;
  captionColor?: string;
  subCaptionColor?: string;
}

export interface IllustratorSvgOptions {
  width: number;
  height: number;
  dpi?: number;
  background?: string | null; // e.g. '#ffffff', '#101218', or null for transparent
  title?: string;
  subtitle?: string;
  titleColor?: string;
  subtitleColor?: string;
  layers: readonly SvgImageLayer[];
}

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeSvgId(s: string, idx: number): string {
  const clean = s.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
  return clean ? `${clean}_${idx + 1}` : `Layer_${idx + 1}`;
}

/**
 * Generate a clean, Adobe Illustrator-compatible SVG 1.1 document with physical 300-DPI
 * artboard dimensions, named `<g id="...">` groups (which Illustrator imports directly as
 * editable Layers/Sublayers), lossless embedded PNG artwork, and live editable `<text>` labels.
 */
export function buildIllustratorSVG(opts: IllustratorSvgOptions): string {
  const dpi = opts.dpi ?? 300;
  const wMm = ((opts.width / dpi) * 25.4).toFixed(2);
  const hMm = ((opts.height / dpi) * 25.4).toFixed(2);
  const lines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1"`,
    `     width="${wMm}mm" height="${hMm}mm" viewBox="0 0 ${opts.width} ${opts.height}">`,
    `  <title>${escXml(opts.title ?? 'MolZoo Export')}</title>`,
  ];

  if (opts.background) {
    lines.push(
      `  <g id="Background">`,
      `    <rect x="0" y="0" width="${opts.width}" height="${opts.height}" fill="${escXml(opts.background)}"/>`,
      `  </g>`,
    );
  }

  for (let i = 0; i < opts.layers.length; i++) {
    const l = opts.layers[i];
    const gid = safeSvgId(l.id || l.label, i);
    lines.push(`  <g id="${escXml(gid)}">`);
    lines.push(
      `    <image x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}" width="${l.width.toFixed(1)}" height="${l.height.toFixed(1)}" preserveAspectRatio="xMidYMid meet" href="${l.dataUrl}" xlink:href="${l.dataUrl}"/>`,
    );
    if (l.caption && l.captionX !== undefined && l.captionY !== undefined) {
      const fs = Math.round(l.captionFontSize ?? 22);
      const col = l.captionColor ?? '#1d1d1f';
      const subCol = l.subCaptionColor ?? '#6e6e73';
      lines.push(
        `    <text x="${l.captionX.toFixed(1)}" y="${l.captionY.toFixed(1)}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${fs}" font-weight="600" fill="${escXml(col)}">${escXml(l.caption)}</text>`,
      );
      if (l.subCaption) {
        lines.push(
          `    <text x="${l.captionX.toFixed(1)}" y="${(l.captionY + fs * 1.25).toFixed(1)}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${Math.round(fs * 0.82)}" font-weight="400" fill="${escXml(subCol)}">${escXml(l.subCaption)}</text>`,
        );
      }
    }
    lines.push(`  </g>`);
  }

  if (opts.title) {
    const fs = Math.max(24, Math.round(opts.width * 0.022));
    const padX = Math.round(opts.width * 0.035);
    const padY = Math.round(opts.height * 0.048);
    const tCol = opts.titleColor ?? '#1d1d1f';
    const sCol = opts.subtitleColor ?? '#6e6e73';
    lines.push(`  <g id="Header_Labels">`);
    lines.push(
      `    <text x="${padX}" y="${padY}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${fs}" font-weight="600" fill="${escXml(tCol)}">${escXml(opts.title)}</text>`,
    );
    if (opts.subtitle) {
      lines.push(
        `    <text x="${padX}" y="${Math.round(padY + fs * 1.28)}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${Math.round(fs * 0.56)}" font-weight="400" fill="${escXml(sCol)}">${escXml(opts.subtitle)}</text>`,
      );
    }
    lines.push(`  </g>`);
  }

  lines.push(`</svg>`);
  return lines.join('\n');
}

/** Decode a PNG Blob into a straight RGBA pixel buffer for PSD layer assembly. */
export async function pngBlobToRgba(blob: Blob, targetW: number, targetH: number): Promise<Uint8ClampedArray> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = targetW;
    c.height = targetH;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return ctx.getImageData(0, 0, targetW, targetH).data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Convert a Blob to a `data:...;base64,...` URL for lossless embedding inside Illustrator SVGs. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => res(String(reader.result));
    reader.onerror = () => rej(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

/** Trigger an immediate browser file download for any Blob (`.png`, `.psd`, `.svg`, `.json`). */
export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
