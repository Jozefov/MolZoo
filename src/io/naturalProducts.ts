/**
 * Curated natural products & iconic small molecules bundled as real 3D SDFs in public/samples/,
 * plus extended natural-product metadata (organism, biosynthetic class, PubChem CID).
 */
export interface NaturalProductEntry {
  id: string;
  name: string;
  shortName?: string;
  mw?: number;
  label: string;
  cid: number;
  npClass: string;
  organism: string;
  file?: string;
  aliases?: string[];
  ccd?: string;
}

export const CURATED_SAMPLES: readonly NaturalProductEntry[] = [
  {
    id: 'paclitaxel',
    name: 'Paclitaxel (Taxol)',
    shortName: 'Taxol',
    mw: 854,
    label: 'Paclitaxel (Taxol) — 854 Da · taxane diterpenoid',
    cid: 36314,
    ccd: 'TA1',
    npClass: 'Taxane diterpenoid',
    organism: 'Taxus brevifolia (Pacific yew)',
    file: 'paclitaxel.sdf',
    aliases: ['taxol', 'ta1', 'cnp0122325'],
  },
  {
    id: 'vitamin-b12',
    name: 'Vitamin B₁₂ (Cobalamin)',
    shortName: 'Vitamin B₁₂',
    mw: 1355,
    label: 'Vitamin B₁₂ (Cobalamin) — 1355 Da · cobalt corrinoid',
    cid: 5311498,
    ccd: 'B12',
    npClass: 'Organometallic corrinoid cofactor',
    organism: 'Bacterial biosynthesis',
    file: 'vitamin-b12.sdf',
    aliases: ['cobalamin', 'cyanocobalamin', 'b12'],
  },
  {
    id: 'rapamycin',
    name: 'Rapamycin (Sirolimus)',
    shortName: 'Rapamycin',
    mw: 914,
    label: 'Rapamycin (Sirolimus) — 914 Da · polyketide macrocycle',
    cid: 5284616,
    ccd: 'RAP',
    npClass: 'Polyketide-NRPS macrocycle',
    organism: 'Streptomyces hygroscopicus (Easter Island)',
    file: 'rapamycin.sdf',
    aliases: ['sirolimus', 'rap'],
  },
  {
    id: 'okadaic-acid',
    name: 'Okadaic Acid',
    shortName: 'Okadaic Acid',
    mw: 805,
    label: 'Okadaic Acid — 805 Da · marine polyether toxin',
    cid: 446512,
    ccd: 'OKA',
    npClass: 'Marine spiroketal polyether toxin',
    organism: 'Prorocentrum & Dinophysis dinoflagellates',
    file: 'okadaic-acid.sdf',
    aliases: ['oka', 'polyether toxin', 'marine toxin'],
  },
  {
    id: 't2-mycotoxin',
    name: 'T-2 Mycotoxin',
    shortName: 'T-2 Mycotoxin',
    mw: 467,
    label: 'T-2 Mycotoxin — 467 Da · trichothecene mycotoxin',
    cid: 5284461,
    npClass: 'Trichothecene sesquiterpene mycotoxin',
    organism: 'Fusarium sporotrichioides',
    file: 't2-mycotoxin.sdf',
    aliases: ['t-2 toxin', 't2 toxin', 'mycotoxin', 'trichothecene'],
  },
  {
    id: 'chlorophyll-a',
    name: 'Chlorophyll a',
    shortName: 'Chlorophyll a',
    mw: 893,
    label: 'Chlorophyll a — 893 Da · magnesium chlorin pigment',
    cid: 5748352,
    ccd: 'CLA',
    npClass: 'Tetrapyrrole chlorin / photosynthetic pigment',
    organism: 'Plants, algae & cyanobacteria',
    file: 'chlorophyll-a.sdf',
    aliases: ['cla', 'chlorophyll'],
  },
  {
    id: 'artemisinin',
    name: 'Artemisinin',
    label: 'Artemisinin — sesquiterpene lactone · sweet wormwood',
    cid: 68827,
    npClass: 'Sesquiterpene lactone endoperoxide',
    organism: 'Artemisia annua (sweet wormwood)',
    file: 'artemisinin.sdf',
    aliases: ['qinghaosu'],
  },
  {
    id: 'strychnine',
    name: 'Strychnine',
    label: 'Strychnine — heptacyclic indole alkaloid',
    cid: 441071,
    npClass: 'Terpene indole alkaloid',
    organism: 'Strychnos nux-vomica',
    file: 'strychnine.sdf',
  },
  {
    id: 'morphine',
    name: 'Morphine',
    label: 'Morphine — pentacyclic benzylisoquinoline alkaloid',
    cid: 5288826,
    npClass: 'Benzylisoquinoline alkaloid',
    organism: 'Papaver somniferum (opium poppy)',
    file: 'morphine.sdf',
  },
  {
    id: 'quinine',
    name: 'Quinine',
    label: 'Quinine — cinchona alkaloid · antimalarial',
    cid: 3034034,
    npClass: 'Quinoline alkaloid',
    organism: 'Cinchona officinalis',
    file: 'quinine.sdf',
  },
  {
    id: 'penicillin-g',
    name: 'Penicillin G',
    label: 'Penicillin G — β-lactam antibiotic · Penicillium',
    cid: 5904,
    npClass: 'β-Lactam nonribosomal peptide',
    organism: 'Penicillium chrysogenum',
    file: 'penicillin-g.sdf',
    aliases: ['benzylpenicillin', 'penicillin'],
  },
  {
    id: 'erythromycin',
    name: 'Erythromycin',
    label: 'Erythromycin — polyketide macrolide · macrocycle',
    cid: 12560,
    ccd: 'ERY',
    npClass: 'Polyketide macrolide',
    organism: 'Saccharopolyspora erythraea',
    file: 'erythromycin.sdf',
  },
  {
    id: 'heme',
    name: 'Heme b',
    label: 'Heme b — iron porphyrin natural cofactor',
    cid: 4973,
    ccd: 'HEM',
    npClass: 'Tetrapyrrole / metalloporphyrin',
    organism: 'Ubiquitous biological cofactor',
    file: 'heme.sdf',
    aliases: ['protoporphyrin ix', 'haem', 'hem'],
  },
  {
    id: 'colchicine',
    name: 'Colchicine',
    label: 'Colchicine — tropolone alkaloid · autumn crocus',
    cid: 6167,
    npClass: 'Tropolone alkaloid',
    organism: 'Colchicum autumnale (autumn crocus)',
    file: 'colchicine.sdf',
  },
  {
    id: 'egcg',
    name: 'EGCG',
    label: 'EGCG — green tea catechin polyphenol',
    cid: 65064,
    npClass: 'Flavonoid / catechin gallate',
    organism: 'Camellia sinensis (green tea)',
    file: 'egcg.sdf',
    aliases: ['epigallocatechin gallate'],
  },
  {
    id: 'curcumin',
    name: 'Curcumin',
    label: 'Curcumin — diarylheptanoid · turmeric',
    cid: 969516,
    npClass: 'Diarylheptanoid polyphenol',
    organism: 'Curcuma longa (turmeric)',
    file: 'curcumin.sdf',
  },
  {
    id: 'capsaicin',
    name: 'Capsaicin',
    label: 'Capsaicin — vanilloid alkaloid · chili pepper',
    cid: 1548943,
    npClass: 'Vanilloid protoalkaloid',
    organism: 'Capsicum annuum (chili pepper)',
    file: 'capsaicin.sdf',
  },
  {
    id: 'psilocybin',
    name: 'Psilocybin',
    label: 'Psilocybin — phosphorylated tryptamine alkaloid',
    cid: 10624,
    npClass: 'Indole / tryptamine alkaloid',
    organism: 'Psilocybe cubensis',
    file: 'psilocybin.sdf',
  },
  {
    id: 'resveratrol',
    name: 'Resveratrol',
    label: 'Resveratrol — stilbenoid polyphenol · grapevine',
    cid: 445154,
    npClass: 'Stilbenoid polyphenol',
    organism: 'Vitis vinifera (grapevine)',
    file: 'resveratrol.sdf',
  },
  {
    id: 'caffeine',
    name: 'Caffeine',
    label: 'Caffeine — xanthine purine alkaloid · coffee',
    cid: 2519,
    npClass: 'Purine alkaloid',
    organism: 'Coffea arabica (coffee)',
    file: 'caffeine.sdf',
  },
];

/** Five chemically diverse, large (>460–1,355 Da) default exemplars pinned in the top bar for one-click access. */
export const DEFAULT_EXEMPLAR_IDS = [
  'paclitaxel',
  'vitamin-b12',
  'rapamycin',
  'okadaic-acid',
  't2-mycotoxin',
] as const;

/** Additional famous natural products fetched on demand via PubChem / Cactus 3D. */
export const EXTRA_NATURAL_PRODUCTS: readonly NaturalProductEntry[] = [
  { id: 'quercetin', name: 'Quercetin', label: 'Quercetin — flavonol polyphenol', cid: 5280343, npClass: 'Flavonol', organism: 'Quercus / Allium cepa' },
  { id: 'berberine', name: 'Berberine', label: 'Berberine — isoquinoline alkaloid', cid: 2353, npClass: 'Isoquinoline alkaloid', organism: 'Berberis vulgaris' },
  { id: 'atropine', name: 'Atropine', label: 'Atropine — tropane alkaloid', cid: 174174, npClass: 'Tropane alkaloid', organism: 'Atropa belladonna' },
  { id: 'nicotine', name: 'Nicotine', label: 'Nicotine — pyridine-pyrrolidine alkaloid', cid: 89594, npClass: 'Pyridine alkaloid', organism: 'Nicotiana tabacum' },
  { id: 'menthol', name: 'Menthol', label: 'Menthol — cyclic monoterpenoid', cid: 16666, npClass: 'Monoterpenoid', organism: 'Mentha piperita (peppermint)' },
  { id: 'limonene', name: 'Limonene', label: 'Limonene — citrus monoterpene', cid: 22311, npClass: 'Monoterpene', organism: 'Citrus sinensis (orange peel)' },
  { id: 'alpha-pinene', name: 'α-Pinene', label: 'α-Pinene — bicyclic pine monoterpene', cid: 6654, npClass: 'Bicyclic monoterpene', organism: 'Pinus sylvestris (Scots pine)', aliases: ['pinene', 'a-pinene'] },
  { id: 'cholesterol', name: 'Cholesterol', label: 'Cholesterol — tetracyclic sterol', cid: 5997, npClass: 'Sterol / triterpenoid', organism: 'Animal cell membranes' },
  { id: 'dopamine', name: 'Dopamine', label: 'Dopamine — catecholamine neurotransmitter', cid: 681, npClass: 'Catecholamine', organism: 'Ubiquitous metazoan neurotransmitter' },
  { id: 'serotonin', name: 'Serotonin', label: 'Serotonin — monoamine tryptamine', cid: 5202, npClass: 'Tryptamine', organism: 'Ubiquitous neurotransmitter' },
  { id: 'melatonin', name: 'Melatonin', label: 'Melatonin — indoleamine hormone', cid: 896, npClass: 'Indoleamine', organism: 'Vertebrates & plants' },
  { id: 'ascorbic-acid', name: 'Vitamin C (Ascorbic acid)', label: 'Vitamin C — natural antioxidant lactone', cid: 54670067, npClass: 'Sugar acid lactone', organism: 'Citrus & plants', aliases: ['vitamin c', 'ascorbate'] },
  { id: 'vanillin', name: 'Vanillin', label: 'Vanillin — phenolic aldehyde · vanilla bean', cid: 1183, npClass: 'Phenolic aldehyde', organism: 'Vanilla planifolia' },
  { id: 'piperine', name: 'Piperine', label: 'Piperine — piperidine alkaloid · black pepper', cid: 638024, npClass: 'Piperidine alkaloid', organism: 'Piper nigrum (black pepper)' },
  { id: 'lycopene', name: 'Lycopene', label: 'Lycopene — carotenoid pigment · tomato', cid: 446925, npClass: 'Tetraterpenoid carotenoid', organism: 'Solanum lycopersicum (tomato)' },
  { id: 'salicylic-acid', name: 'Salicylic acid', label: 'Salicylic acid — willow bark phenolic acid', cid: 338, npClass: 'Phenolic acid', organism: 'Salix alba (white willow)' },
];

export function matchCuratedNaturalProduct(query: string): NaturalProductEntry | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const all = [...CURATED_SAMPLES, ...EXTRA_NATURAL_PRODUCTS];
  return all.find(
    (e) =>
      e.id.toLowerCase() === q ||
      e.name.toLowerCase() === q ||
      String(e.cid) === q ||
      e.ccd?.toLowerCase() === q ||
      e.aliases?.some((a) => a.toLowerCase() === q),
  );
}
