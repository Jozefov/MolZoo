import type { LoadMetadata } from './load';
import { matchCuratedNaturalProduct, NaturalProductEntry } from './naturalProducts';

export interface FetchedMolecule {
  sdf: string;
  fileName: string;
  meta: LoadMetadata;
}

const PUBCHEM = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound';
const CACTUS = 'https://cactus.nci.nih.gov/chemical/structure';
const CHEMBL = 'https://www.ebi.ac.uk/chembl/api/data';

interface PubChemProps {
  CID?: number;
  Title?: string;
  IUPACName?: string;
  MolecularFormula?: string;
  MolecularWeight?: string | number;
  CanonicalSMILES?: string;
  ConnectivitySMILES?: string;
  SMILES?: string;
  InChIKey?: string;
}

const INCHIKEY_RE = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/;
const CID_RE = /^(?:cid[:\s-]*)?(\d+)$/i;
const CHEMBL_RE = /^CHEMBL\d+$/i;
const NPA_RE = /^NPA\d+$/i;
const CNP_RE = /^CNP\d+$/i;
const LTS_RE = /^LTS\d+$/i;

function looksLikeSmiles(raw: string): boolean {
  const s = raw.trim();
  if (/^smiles:/i.test(s)) return true;
  if (/\s/.test(s)) return false;
  if (INCHIKEY_RE.test(s) || CID_RE.test(s) || CHEMBL_RE.test(s) || NPA_RE.test(s) || CNP_RE.test(s) || LTS_RE.test(s)) return false;
  // Contains SMILES syntax characters (rings, branches, double/triple bonds, stereo, bracket atoms)
  return /[=#()[\]@\\/]/.test(s) && /^[A-Za-z0-9@+\-[\]()=#$:/\\.%*]+$/.test(s);
}

async function fetchTextOk(url: string, init?: RequestInit): Promise<string | null> {
  try {
    const res = await fetch(url, init);
    if (!res.ok) return null;
    const text = await res.text();
    return text.trim().length > 0 ? text : null;
  } catch {
    return null;
  }
}

async function fetchJsonOk<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchPubChemProps(namespace: 'cid' | 'name' | 'inchikey' | 'smiles', id: string): Promise<PubChemProps | null> {
  const fields = 'Title,IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChIKey';
  const url =
    namespace === 'smiles'
      ? `${PUBCHEM}/smiles/property/${fields}/JSON`
      : `${PUBCHEM}/${namespace}/${encodeURIComponent(id)}/property/${fields}/JSON`;
  const init: RequestInit | undefined =
    namespace === 'smiles'
      ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `smiles=${encodeURIComponent(id)}` }
      : undefined;
  const data = await fetchJsonOk<{ PropertyTable?: { Properties?: PubChemProps[] } }>(url, init);
  return data?.PropertyTable?.Properties?.[0] ?? null;
}

async function fetchPubChemSdf(namespace: 'cid' | 'name' | 'inchikey' | 'smiles', id: string, recordType: '3d' | '2d'): Promise<string | null> {
  const url =
    namespace === 'smiles'
      ? `${PUBCHEM}/smiles/SDF?record_type=${recordType}`
      : `${PUBCHEM}/${namespace}/${encodeURIComponent(id)}/SDF?record_type=${recordType}`;
  const init: RequestInit | undefined =
    namespace === 'smiles'
      ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `smiles=${encodeURIComponent(id)}` }
      : undefined;
  return await fetchTextOk(url, init);
}

async function fetchCactus3dSdf(identifier: string): Promise<string | null> {
  const url = `${CACTUS}/${encodeURIComponent(identifier)}/sdf?get3d=true`;
  const text = await fetchTextOk(url);
  if (!text || !text.includes('M  END')) return null;
  return text;
}

/**
 * Fetch a small molecule from PubChem by Name, CID, InChIKey, or SMILES.
 * Always prefers a 3D conformer (PubChem 3D -> NCI Cactus 3D -> PubChem 2D fallback).
 */
export async function fetchFromPubChem(rawQuery: string, extraMeta: LoadMetadata = {}): Promise<FetchedMolecule> {
  const q = rawQuery.trim();
  if (!q) throw new Error('Enter a compound name, PubChem CID, InChIKey, or SMILES.');

  let namespace: 'cid' | 'name' | 'inchikey' | 'smiles';
  let id = q;

  const cidMatch = CID_RE.exec(q);
  if (cidMatch) {
    namespace = 'cid';
    id = cidMatch[1];
  } else if (INCHIKEY_RE.test(q.toUpperCase())) {
    namespace = 'inchikey';
    id = q.toUpperCase();
  } else if (looksLikeSmiles(q)) {
    namespace = 'smiles';
    id = q.replace(/^smiles:/i, '').trim();
  } else {
    namespace = 'name';
  }

  // Fetch metadata and 3D conformer in parallel
  const [props, sdf3d] = await Promise.all([
    fetchPubChemProps(namespace, id),
    fetchPubChemSdf(namespace, id, '3d'),
  ]);

  const cid = props?.CID ?? (namespace === 'cid' ? parseInt(id, 10) : undefined);
  const smiles = props?.CanonicalSMILES ?? props?.ConnectivitySMILES ?? props?.SMILES ?? (namespace === 'smiles' ? id : undefined);
  const inchiKey = props?.InChIKey ?? (namespace === 'inchikey' ? id : undefined);
  const displayName = extraMeta.id ?? props?.Title ?? (namespace === 'name' ? q : cid ? `CID-${cid}` : 'Molecule');

  let sdf = sdf3d;
  let source = extraMeta.source ?? (cid ? `PubChem CID ${cid} (3D)` : 'PubChem (3D)');
  const notes = [...(extraMeta.notes ?? [])];

  // Fallback 1: PubChem 3D by resolved CID (sometimes name lookup works for props but needs CID for SDF)
  if (!sdf && cid) {
    sdf = await fetchPubChemSdf('cid', String(cid), '3d');
  }

  // Fallback 2: Generate 3D conformer via NCI Cactus (handles large natural products & custom SMILES)
  if (!sdf) {
    const cactusTarget = smiles ?? inchiKey ?? (namespace === 'name' ? id : undefined);
    if (cactusTarget) {
      sdf = await fetchCactus3dSdf(cactusTarget);
      if (sdf) {
        source = cid ? `PubChem CID ${cid} + NCI Cactus 3D` : 'NCI Cactus 3D';
        notes.push('3D conformer generated via NCI Cactus (no precomputed PubChem 3D conformer).');
      }
    }
  }

  // Fallback 3: PubChem 2D SDF so the user still gets the structure
  if (!sdf) {
    sdf = cid ? await fetchPubChemSdf('cid', String(cid), '2d') : await fetchPubChemSdf(namespace, id, '2d');
    if (sdf) {
      source = cid ? `PubChem CID ${cid} (2D)` : 'PubChem (2D)';
    }
  }

  if (!sdf) {
    throw new Error(`Could not find "${q}" in PubChem or generate a 3D conformer. Try a compound name, CID (e.g. 2519), InChIKey, or SMILES.`);
  }

  return {
    sdf,
    fileName: `${displayName.replace(/[^A-Za-z0-9._-]+/g, '_')}.sdf`,
    meta: {
      id: displayName,
      title: extraMeta.title ?? props?.IUPACName ?? '',
      source,
      pubchemCid: cid ?? extraMeta.pubchemCid,
      smiles: smiles ?? extraMeta.smiles,
      inchiKey: inchiKey ?? extraMeta.inchiKey,
      naturalProductId: extraMeta.naturalProductId,
      organism: extraMeta.organism,
      npClass: extraMeta.npClass,
      notes,
    },
  };
}

interface ChemblMolecule {
  molecule_chembl_id?: string;
  pref_name?: string;
  natural_product?: number;
  molecule_structures?: {
    canonical_smiles?: string;
    standard_inchi_key?: string;
  };
}

/**
 * Fetch a Natural Product from curated catalog, ChEMBL Natural Products (CORS-enabled),
 * NPAtlas/LOTUS/COCONUT identifiers, or PubChem natural-product name search.
 */
export async function fetchNaturalProduct(rawQuery: string): Promise<FetchedMolecule> {
  const q = rawQuery.trim();
  if (!q) throw new Error('Enter a natural product name (e.g. Artemisinin, Quercetin, Berberine), COCONUT/NPAtlas ID, or ChEMBL ID.');

  // 1. Check curated natural-product registry first for rich organism + class metadata
  const curated: NaturalProductEntry | undefined = matchCuratedNaturalProduct(q);
  if (curated) {
    // If a bundled 3D sample exists, try fetching it locally first (works offline too!)
    if (curated.file) {
      const local = await fetchTextOk(`samples/${curated.file}`);
      if (local) {
        return {
          sdf: local,
          fileName: curated.file,
          meta: {
            id: curated.name,
            source: curated.ccd ? `Natural Product · PubChem CID ${curated.cid} / CCD ${curated.ccd}` : `Natural Product · PubChem CID ${curated.cid}`,
            pubchemCid: curated.cid,
            organism: curated.organism,
            npClass: curated.npClass,
          },
        };
      }
    }
    return await fetchFromPubChem(String(curated.cid), {
      id: curated.name,
      source: `Natural Product · PubChem CID ${curated.cid}`,
      pubchemCid: curated.cid,
      organism: curated.organism,
      npClass: curated.npClass,
    });
  }

  // 2. ChEMBL ID or ChEMBL natural_product=1 search (CORS: *)
  if (CHEMBL_RE.test(q)) {
    const data = await fetchJsonOk<ChemblMolecule>(`${CHEMBL}/molecule/${encodeURIComponent(q.toUpperCase())}.json`);
    const ik = data?.molecule_structures?.standard_inchi_key;
    const smi = data?.molecule_structures?.canonical_smiles;
    if (ik || smi) {
      return await fetchFromPubChem(ik ?? smi!, {
        id: data?.pref_name ?? q.toUpperCase(),
        source: `ChEMBL ${q.toUpperCase()}${data?.natural_product === 1 ? ' (Natural Product)' : ''}`,
        smiles: smi,
        inchiKey: ik,
        naturalProductId: q.toUpperCase(),
      });
    }
  }

  // 3. NPAtlas / LOTUS / COCONUT IDs (attempt direct API where CORS/Node allows, plus ChEMBL cross-ref)
  if (NPA_RE.test(q)) {
    const id = q.toUpperCase();
    const npa = await fetchJsonOk<{ original_name?: string; smiles?: string; inchikey?: string; origin_organism?: { genus?: string; species?: string } }>(
      `https://www.npatlas.org/api/v1/compound/${encodeURIComponent(id)}`,
    );
    if (npa && (npa.inchikey || npa.smiles)) {
      const org = npa.origin_organism ? [npa.origin_organism.genus, npa.origin_organism.species].filter(Boolean).join(' ') : undefined;
      return await fetchFromPubChem(npa.inchikey ?? npa.smiles!, {
        id: npa.original_name || id,
        source: `NPAtlas ${id}`,
        naturalProductId: id,
        organism: org,
        smiles: npa.smiles,
        inchiKey: npa.inchikey,
      });
    }
  }

  // 4. Search ChEMBL natural products (`natural_product=1`) by name/synonym (CORS-friendly)
  if (!looksLikeSmiles(q) && !CID_RE.test(q) && !INCHIKEY_RE.test(q.toUpperCase()) && !CNP_RE.test(q) && !LTS_RE.test(q)) {
    const chemblSearch = await fetchJsonOk<{ molecules?: ChemblMolecule[] }>(
      `${CHEMBL}/molecule/search.json?q=${encodeURIComponent(q)}&limit=5`,
    );
    const hit = chemblSearch?.molecules?.find((m) => m.natural_product === 1 && (m.molecule_structures?.standard_inchi_key || m.molecule_structures?.canonical_smiles));
    if (hit && hit.molecule_structures) {
      const target = hit.molecule_structures.standard_inchi_key ?? hit.molecule_structures.canonical_smiles!;
      return await fetchFromPubChem(target, {
        id: hit.pref_name ? titleCase(hit.pref_name) : q,
        source: `Natural Product · ChEMBL ${hit.molecule_chembl_id ?? ''}`.trim(),
        naturalProductId: hit.molecule_chembl_id,
        smiles: hit.molecule_structures.canonical_smiles,
        inchiKey: hit.molecule_structures.standard_inchi_key,
      });
    }
  }

  // 5. Fallback to PubChem directly (covers thousands of natural products by common name, InChIKey, SMILES, or CID)
  return await fetchFromPubChem(q);
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

/** PubChem autocomplete suggestions (CORS-enabled). */
export async function suggestCompounds(prefix: string, limit = 6): Promise<string[]> {
  const q = prefix.trim();
  if (q.length < 2 || looksLikeSmiles(q) || CID_RE.test(q)) return [];
  const data = await fetchJsonOk<{ dictionary_terms?: { compound?: string[] } }>(
    `https://pubchem.ncbi.nlm.nih.gov/rest/autocomplete/compound/${encodeURIComponent(q)}/json?limit=${limit}`,
  );
  return data?.dictionary_terms?.compound ?? [];
}
