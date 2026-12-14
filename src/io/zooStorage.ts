/**
 * Persistent IndexedDB Storage & Deduplicated Structure Cache for MolZoo.
 *
 * Solves localStorage's ~5 MB quota ceiling so users can upload large `.pdb` / `.cif` / `.sdf`
 * structures, save dozens of custom mixed-modality specimens into "My Zoo", rearrange any Zoo,
 * and save/load multiple named custom Zoo collections across browser sessions.
 *
 * Falls back gracefully to in-memory storage when IndexedDB is unavailable (e.g. private sandboxes
 * or Node test environments).
 */

const DB_NAME = 'molzoo-storage';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_STRUCTURES = 'structures';

export interface CachedStructure {
  key: string;
  fileName: string;
  text: string;
  savedAt: string;
}

export interface SavedZooCollection {
  id: string;
  name: string;
  savedAt: string;
  items: unknown[];
}

export interface PersistedZooState {
  version: 4;
  customItems: unknown[];
  deckOverrides: Record<string, { items: unknown[]; title?: string }>;
  savedZoos: SavedZooCollection[];
}

const memKv = new Map<string, unknown>();
const memStructures = new Map<string, CachedStructure>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
        if (!db.objectStoreNames.contains(STORE_STRUCTURES)) db.createObjectStore(STORE_STRUCTURES, { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/** Fast deterministic FNV-1a 64-bit-like hash for deduplicating cached structure texts. */
export function hashStructureText(text: string, fileName: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = `${fileName.toLowerCase()}\0${text}`;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  return `s_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${text.length.toString(36)}`;
}

export async function cacheStructureText(text: string, fileName: string): Promise<string> {
  const key = hashStructureText(text, fileName);
  const rec: CachedStructure = { key, fileName, text, savedAt: new Date().toISOString() };
  memStructures.set(key, rec);
  const db = await openDb();
  if (!db) return key;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_STRUCTURES, 'readwrite');
      tx.objectStore(STORE_STRUCTURES).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return key;
}

export async function loadCachedStructure(key: string): Promise<CachedStructure | null> {
  const cached = memStructures.get(key);
  if (cached) return cached;
  const db = await openDb();
  if (!db) return null;
  return await new Promise<CachedStructure | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_STRUCTURES, 'readonly');
      const req = tx.objectStore(STORE_STRUCTURES).get(key);
      req.onsuccess = () => {
        const res = (req.result as CachedStructure | undefined) ?? null;
        if (res) memStructures.set(key, res);
        resolve(res);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPersistedZooState(): Promise<PersistedZooState | null> {
  const db = await openDb();
  if (db) {
    const val = await new Promise<PersistedZooState | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_KV, 'readonly');
        const req = tx.objectStore(STORE_KV).get('zoo-state');
        req.onsuccess = () => resolve((req.result as PersistedZooState | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (val) return val;
  }
  return (memKv.get('zoo-state') as PersistedZooState | undefined) ?? null;
}

export async function savePersistedZooState(state: PersistedZooState): Promise<void> {
  memKv.set('zoo-state', state);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(state, 'zoo-state');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllZooCache(): Promise<void> {
  memKv.clear();
  memStructures.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_KV, STORE_STRUCTURES], 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.objectStore(STORE_STRUCTURES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getZooCacheStats(): Promise<{ structures: number; approxMB: number }> {
  const db = await openDb();
  if (!db) {
    let bytes = 0;
    for (const s of memStructures.values()) bytes += s.text.length * 2;
    return { structures: memStructures.size, approxMB: Math.round((bytes / (1024 * 1024)) * 100) / 100 };
  }
  return await new Promise<{ structures: number; approxMB: number }>((resolve) => {
    try {
      const tx = db.transaction(STORE_STRUCTURES, 'readonly');
      const req = tx.objectStore(STORE_STRUCTURES).getAll();
      req.onsuccess = () => {
        const list = (req.result as CachedStructure[] | undefined) ?? [];
        let bytes = 0;
        for (const s of list) bytes += s.text.length * 2;
        resolve({ structures: list.length, approxMB: Math.round((bytes / (1024 * 1024)) * 100) / 100 });
      };
      req.onerror = () => resolve({ structures: memStructures.size, approxMB: 0 });
    } catch {
      resolve({ structures: memStructures.size, approxMB: 0 });
    }
  });
}

/**
 * Alpha-crop & center a transparent PNG blob into a crisp square thumbnail (`size x size`, ~84% fill)
 * so user-added specimens match the consistent visual scale of curated Zoo thumbnails.
 */
export async function normalizeThumbBlob(blob: Blob, size = 512): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || size;
    const h = img.naturalHeight || size;
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const sctx = src.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(img, 0, 0, w, h);
    const data = sctx.getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      return src.toDataURL('image/png');
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const targetSpan = size * 0.84;
    const scale = targetSpan / Math.max(bw, bh);
    const dw = bw * scale;
    const dh = bh * scale;
    const dx = (size - dw) * 0.5;
    const dy = (size - dh) * 0.5;

    const out = document.createElement('canvas');
    out.width = size;
    out.height = size;
    const octx = out.getContext('2d')!;
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(src, minX, minY, bw, bh, dx, dy, dw, dh);
    return out.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
