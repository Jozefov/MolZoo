/**
 * Compact BinaryCIF (`.bcif`) Decoder (MessagePack + BinaryCIF Column Encodings).
 *
 * Supports RCSB ModelServer / Mol* `.bcif` binary files with zero external dependencies:
 *   - MessagePack container decoding
 *   - Encodings: ByteArray, FixedPoint, IntervalQuantization, RunLength, Delta, IntegerPacking, StringArray
 */
import { MoleculeParseError } from './types';

function decodeMsgPack(bytes: Uint8Array): unknown {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0;

  const readStr = (len: number): string => {
    const slice = bytes.subarray(pos, pos + len);
    pos += len;
    return new TextDecoder('utf-8').decode(slice);
  };
  const readBin = (len: number): Uint8Array => {
    const slice = bytes.subarray(pos, pos + len);
    pos += len;
    return slice;
  };
  const readArr = (len: number): unknown[] => {
    const out = new Array(len);
    for (let i = 0; i < len; i++) out[i] = read();
    return out;
  };
  const readMap = (len: number): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (let i = 0; i < len; i++) {
      const k = String(read());
      out[k] = read();
    }
    return out;
  };

  function read(): unknown {
    if (pos >= bytes.length) throw new MoleculeParseError('Unexpected end of BinaryCIF MessagePack stream.');
    const b = bytes[pos++];
    if (b <= 0x7f) return b;
    if (b >= 0xe0) return b - 256;
    if ((b & 0xf0) === 0x80) return readMap(b & 0x0f);
    if ((b & 0xf0) === 0x90) return readArr(b & 0x0f);
    if ((b & 0xe0) === 0xa0) return readStr(b & 0x1f);
    switch (b) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;
      case 0xc4: return readBin(bytes[pos++]);
      case 0xc5: { const l = view.getUint16(pos); pos += 2; return readBin(l); }
      case 0xc6: { const l = view.getUint32(pos); pos += 4; return readBin(l); }
      case 0xca: { const v = view.getFloat32(pos); pos += 4; return v; }
      case 0xcb: { const v = view.getFloat64(pos); pos += 8; return v; }
      case 0xcc: return bytes[pos++];
      case 0xcd: { const v = view.getUint16(pos); pos += 2; return v; }
      case 0xce: { const v = view.getUint32(pos); pos += 4; return v; }
      case 0xcf: { const hi = view.getUint32(pos), lo = view.getUint32(pos + 4); pos += 8; return hi * 4294967296 + lo; }
      case 0xd0: { const v = view.getInt8(pos); pos += 1; return v; }
      case 0xd1: { const v = view.getInt16(pos); pos += 2; return v; }
      case 0xd2: { const v = view.getInt32(pos); pos += 4; return v; }
      case 0xd3: { const hi = view.getInt32(pos), lo = view.getUint32(pos + 4); pos += 8; return hi * 4294967296 + lo; }
      case 0xd9: return readStr(bytes[pos++]);
      case 0xda: { const l = view.getUint16(pos); pos += 2; return readStr(l); }
      case 0xdb: { const l = view.getUint32(pos); pos += 4; return readStr(l); }
      case 0xdc: { const l = view.getUint16(pos); pos += 2; return readArr(l); }
      case 0xdd: { const l = view.getUint32(pos); pos += 4; return readArr(l); }
      case 0xde: { const l = view.getUint16(pos); pos += 2; return readMap(l); }
      case 0xdf: { const l = view.getUint32(pos); pos += 4; return readMap(l); }
      default:
        throw new MoleculeParseError(`Unsupported MessagePack tag 0x${b.toString(16)} in BinaryCIF.`);
    }
  }
  return read();
}

interface BcifEncoding {
  kind: string;
  type?: number;
  factor?: number;
  srcType?: number;
  origin?: number;
  srcSize?: number;
  min?: number;
  max?: number;
  numSteps?: number;
  byteCount?: number;
  isUnsigned?: boolean;
  dataEncoding?: BcifEncoding[];
  stringData?: string;
  offsetEncoding?: BcifEncoding[];
  offsets?: Uint8Array;
}

type NumArray = Int8Array | Int16Array | Int32Array | Uint8Array | Uint16Array | Uint32Array | Float32Array | Float64Array;

function typedArrayOf(type: number, bytes: Uint8Array): NumArray {
  // Copy into aligned buffer so typed array views never fail on unaligned MessagePack slices
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  switch (type) {
    case 1: return new Int8Array(buf);
    case 2: return new Int16Array(buf);
    case 3: return new Int32Array(buf);
    case 4: return new Uint8Array(buf);
    case 5: return new Uint16Array(buf);
    case 6: return new Uint32Array(buf);
    case 32: return new Float32Array(buf);
    case 33: return new Float64Array(buf);
    default: return new Int32Array(buf);
  }
}

function decodeEncodedData(data: Uint8Array, encodings: BcifEncoding[]): NumArray | string[] {
  let cur: unknown = data;
  for (let i = encodings.length - 1; i >= 0; i--) {
    const enc = encodings[i];
    if (enc.kind === 'ByteArray') {
      cur = typedArrayOf(enc.type ?? 3, cur as Uint8Array);
    } else if (enc.kind === 'FixedPoint') {
      const src = cur as NumArray;
      const f = enc.factor ?? 1;
      const out = new Float64Array(src.length);
      for (let k = 0; k < src.length; k++) out[k] = src[k] / f;
      cur = out;
    } else if (enc.kind === 'IntervalQuantization') {
      const src = cur as NumArray;
      const min = enc.min ?? 0, max = enc.max ?? 1, steps = enc.numSteps ?? 255;
      const delta = (max - min) / Math.max(1, steps - 1);
      const out = new Float64Array(src.length);
      for (let k = 0; k < src.length; k++) out[k] = min + delta * src[k];
      cur = out;
    } else if (enc.kind === 'RunLength') {
      const src = cur as NumArray;
      const out = new Int32Array(enc.srcSize ?? 0);
      let o = 0;
      for (let k = 0; k + 1 < src.length; k += 2) {
        const val = src[k], cnt = src[k + 1];
        for (let c = 0; c < cnt && o < out.length; c++) out[o++] = val;
      }
      cur = out;
    } else if (enc.kind === 'Delta') {
      const src = cur as NumArray;
      const out = new Int32Array(src.length);
      let acc = enc.origin ?? 0;
      for (let k = 0; k < src.length; k++) {
        acc += src[k];
        out[k] = acc;
      }
      cur = out;
    } else if (enc.kind === 'IntegerPacking') {
      const src = cur as NumArray;
      const unsigned = !!enc.isUnsigned;
      const lim = enc.byteCount === 1 ? (unsigned ? 0xff : 0x7f) : (unsigned ? 0xffff : 0x7fff);
      const low = unsigned ? 0 : -lim - 1;
      const out: number[] = [];
      let k = 0;
      while (k < src.length) {
        let v = 0;
        while (k < src.length) {
          const x = src[k++];
          v += x;
          if (x !== lim && x !== low) break;
        }
        out.push(v);
      }
      cur = new Int32Array(out);
    } else if (enc.kind === 'StringArray') {
      const indices = decodeEncodedData(cur as Uint8Array, enc.dataEncoding ?? []) as NumArray;
      const offsets = decodeEncodedData(enc.offsets ?? new Uint8Array(0), enc.offsetEncoding ?? []) as NumArray;
      const str = enc.stringData ?? '';
      const pool: string[] = [];
      for (let k = 0; k + 1 < offsets.length; k++) {
        pool.push(str.slice(offsets[k], offsets[k + 1]));
      }
      const out: string[] = new Array(indices.length);
      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k];
        out[k] = idx >= 0 && idx < pool.length ? pool[idx] : '';
      }
      cur = out;
    }
  }
  return cur as NumArray | string[];
}

export interface DecodedBcifCategory {
  name: string;
  rowCount: number;
  columns: Map<string, (row: number) => string>;
  numColumns: Map<string, (row: number) => number>;
}

export interface DecodedBcifBlock {
  header: string;
  categories: Map<string, DecodedBcifCategory>;
}

export function isBinaryCif(bytes: Uint8Array): boolean {
  // BinaryCIF starts with a MessagePack map containing keys like "version" / "encoder" / "dataBlocks"
  if (bytes.length < 16) return false;
  const b0 = bytes[0];
  return (b0 >= 0x81 && b0 <= 0x8f) || b0 === 0xde || b0 === 0xdf;
}

export function decodeBinaryCif(bytes: Uint8Array): DecodedBcifBlock {
  const root = decodeMsgPack(bytes) as {
    dataBlocks?: {
      header?: string;
      categories?: {
        name: string;
        rowCount: number;
        columns: { name: string; data: { data: Uint8Array; encoding: BcifEncoding[] }; mask?: { data: Uint8Array; encoding: BcifEncoding[] } }[];
      }[];
    }[];
  };
  const block = root?.dataBlocks?.[0];
  if (!block || !Array.isArray(block.categories)) {
    throw new MoleculeParseError('Invalid BinaryCIF file: missing dataBlocks.');
  }

  const categories = new Map<string, DecodedBcifCategory>();
  for (const cat of block.categories) {
    const colStr = new Map<string, (row: number) => string>();
    const colNum = new Map<string, (row: number) => number>();
    for (const col of cat.columns) {
      const decoded = decodeEncodedData(col.data.data, col.data.encoding);
      const mask = col.mask ? (decodeEncodedData(col.mask.data, col.mask.encoding) as NumArray) : null;
      const key = col.name.toLowerCase();
      if (Array.isArray(decoded)) {
        colStr.set(key, (r) => (mask && mask[r] !== 0 ? '' : decoded[r] ?? ''));
        colNum.set(key, (r) => (mask && mask[r] !== 0 ? NaN : parseFloat(decoded[r] ?? '')));
      } else {
        colStr.set(key, (r) => (mask && mask[r] !== 0 ? '' : String(decoded[r])));
        colNum.set(key, (r) => (mask && mask[r] !== 0 ? NaN : Number(decoded[r])));
      }
    }
    categories.set(cat.name.toLowerCase(), {
      name: cat.name.toLowerCase(),
      rowCount: cat.rowCount,
      columns: colStr,
      numColumns: colNum,
    });
  }
  return { header: block.header ?? 'structure', categories };
}
