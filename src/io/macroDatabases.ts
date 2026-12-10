/**
 * Live CORS-Enabled Biomolecular Database Loaders:
 *   - RCSB PDB (`files.rcsb.org` mmCIF + Biological Assembly + `search.rcsb.org` keyword search)
 *   - AlphaFold DB (`alphafold.ebi.ac.uk/api/prediction/{uniprot}` -> latest v6 mmCIF with pLDDT)
 */
import type { LoadMetadata } from './load';

export interface MacroFetchResult {
  text: string;
  fileName: string;
  meta: LoadMetadata;
  pdbId?: string;
  uniprotId?: string;
  bioAssembly?: boolean;
}

export interface RcsbSearchHit {
  pdbId: string;
  title: string;
  method?: string;
  resolution?: number;
}

const PDB_ID_RE = /^[0-9][A-Za-z0-9]{3}$/;
const UNIPROT_RE = /^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/i;

export function looksLikePdbId(q: string): boolean {
  return PDB_ID_RE.test(q.trim());
}

export function looksLikeUniProtId(q: string): boolean {
  return UNIPROT_RE.test(q.trim());
}

/**
 * Fetch an experimental structure from RCSB PDB as mmCIF (optionally Biological Assembly 1).
 * Automatically falls back to the asymmetric unit `.cif` if `-assembly1.cif` is unavailable.
 */
export async function fetchFromRCSB(
  rawId: string,
  options: { bioAssembly?: boolean } = {},
): Promise<MacroFetchResult> {
  const id = rawId.trim().toUpperCase();
  if (!PDB_ID_RE.test(id)) {
    throw new Error(`"${rawId}" is not a valid 4-character PDB ID (example: 1TIM, 1HSG, 4OO8).`);
  }

  let text = '';
  let usedAssembly = false;
  if (options.bioAssembly) {
    const resAsm = await fetch(`https://files.rcsb.org/download/${id}-assembly1.cif`);
    if (resAsm.ok) {
      text = await resAsm.text();
      usedAssembly = true;
    }
  }
  if (!text) {
    const res = await fetch(`https://files.rcsb.org/download/${id}.cif`);
    if (!res.ok) {
      throw new Error(`RCSB PDB entry "${id}" was not found (HTTP ${res.status}).`);
    }
    text = await res.text();
  }

  // Optional fast metadata enrichment (non-fatal if offline or rate-limited)
  let title = id;
  let method = '';
  let resolution = '';
  try {
    const metaRes = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${id}`);
    if (metaRes.ok) {
      const json = (await metaRes.json()) as {
        struct?: { title?: string };
        exptl?: { method?: string }[];
        rcsb_entry_info?: { resolution_combined?: number[] };
      };
      if (json.struct?.title) title = json.struct.title;
      if (json.exptl?.[0]?.method) method = json.exptl[0].method;
      if (json.rcsb_entry_info?.resolution_combined?.[0]) {
        resolution = `${json.rcsb_entry_info.resolution_combined[0].toFixed(2)} A`;
      }
    }
  } catch {
    /* keep parsed mmCIF metadata */
  }

  const parts = [`RCSB PDB ${id}`];
  if (usedAssembly) parts.push('Bio Assembly 1');
  if (method) parts.push(method);
  if (resolution) parts.push(resolution);

  return {
    text,
    fileName: `${id}${usedAssembly ? '-assembly1' : ''}.cif`,
    meta: {
      id,
      title,
      source: parts.join(' · '),
    },
    pdbId: id,
    bioAssembly: usedAssembly,
  };
}

/**
 * Search RCSB PDB by free-text keyword (e.g. "insulin", "CRISPR", "spike antibody") using Search API v2.
 */
export async function searchRCSB(query: string, limit = 6): Promise<RcsbSearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  const body = {
    query: {
      type: 'terminal',
      service: 'full_text',
      parameters: { value: q },
    },
    return_type: 'entry',
    request_options: {
      paginate: { start: 0, rows: limit },
      sort: [{ sort_by: 'score', direction: 'desc' }],
    },
  };
  const res = await fetch('https://search.rcsb.org/rcsbsearch/v2/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { result_set?: { identifier: string }[] };
  const ids = (data.result_set ?? []).map((r) => r.identifier).slice(0, limit);
  if (ids.length === 0) return [];

  // Fetch compact titles in parallel
  const hits = await Promise.all(
    ids.map(async (pdbId): Promise<RcsbSearchHit> => {
      try {
        const mr = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${pdbId}`);
        if (mr.ok) {
          const j = (await mr.json()) as {
            struct?: { title?: string };
            exptl?: { method?: string }[];
            rcsb_entry_info?: { resolution_combined?: number[] };
          };
          return {
            pdbId,
            title: j.struct?.title ?? pdbId,
            method: j.exptl?.[0]?.method,
            resolution: j.rcsb_entry_info?.resolution_combined?.[0],
          };
        }
      } catch {
        /* ignore */
      }
      return { pdbId, title: pdbId };
    }),
  );
  return hits;
}

/**
 * Fetch an AlphaFold DB predicted structure by UniProt Accession (e.g. P04637, P01308).
 * Dynamically queries `/api/prediction/{uniprot}` to resolve the current model version (`v6`+).
 */
export async function fetchFromAlphaFold(rawUniProt: string): Promise<MacroFetchResult> {
  const acc = rawUniProt.trim().toUpperCase();
  if (!acc) throw new Error('Enter a UniProt accession (example: P04637, P01308, P69905).');

  const apiRes = await fetch(`https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(acc)}`);
  if (!apiRes.ok) {
    throw new Error(`AlphaFold DB has no prediction for UniProt "${acc}" (HTTP ${apiRes.status}).`);
  }
  const entries = (await apiRes.json()) as {
    cifUrl?: string;
    entryId?: string;
    uniprotDescription?: string;
    organismScientificName?: string;
    gene?: string;
    latestVersion?: number;
  }[];
  const entry = entries[0];
  if (!entry?.cifUrl) {
    throw new Error(`AlphaFold DB did not return an mmCIF URL for "${acc}".`);
  }

  const cifRes = await fetch(entry.cifUrl);
  if (!cifRes.ok) {
    throw new Error(`Failed to download AlphaFold mmCIF for "${acc}" (HTTP ${cifRes.status}).`);
  }
  const text = await cifRes.text();
  const label = entry.gene ? `${entry.gene} (${acc})` : entry.entryId ?? `AF-${acc}`;
  return {
    text,
    fileName: `${entry.entryId ?? `AF-${acc}`}.cif`,
    meta: {
      id: label,
      title: entry.uniprotDescription ?? label,
      organism: entry.organismScientificName,
      source: `AlphaFold DB v${entry.latestVersion ?? 6} · UniProt ${acc}`,
    },
    uniprotId: acc,
  };
}
