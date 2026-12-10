/**
 * Multi-Modality Biomolecular Catalog & Curated Multi-Style Mix Recipes.
 *
 * Supplies instant zero-latency bundled starter specimens for EVERY modality and combination
 * (Proteins & Enzymes, AlphaFold pLDDT, B-DNA, tRNA, Riboswitch, G-Quadruplex, Enzyme+Drug+Pocket,
 * Protein+DNA, Antibody+Antigen, PROTAC Ternary Complex, CRISPR Protein+RNA+DNA) so users always
 * know "where am I?" and can explore mixed-style biomolecular art in one click.
 */
import type { Modality } from '../model/biomolecule';

export interface ModalityTheme {
  id: Modality;
  label: string;
  shortLabel: string;
  accent: string;
  tint: string;
  description: string;
  /** Compact inline SVG icon (14x14 viewBox) for unmistakable visual orientation. */
  iconSvg: string;
}

export const MODALITY_THEMES: Record<Modality, ModalityTheme> = {
  'small-molecule': {
    id: 'small-molecule',
    label: 'Small Molecules',
    shortLabel: 'Small Mol',
    accent: '#b85d19',
    tint: 'rgba(184, 93, 25, 0.11)',
    description: 'Natural products, drugs, metabolites & synthetic small molecules',
    iconSvg:
      '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="8,1.8 13.4,4.9 13.4,11.1 8,14.2 2.6,11.1 2.6,4.9"/><circle cx="8" cy="8" r="2.2"/></svg>',
  },
  protein: {
    id: 'protein',
    label: 'Proteins',
    shortLabel: 'Proteins',
    accent: '#1d5bbf',
    tint: 'rgba(29, 91, 191, 0.11)',
    description: 'Enzymes, folds, oligomers & AlphaFold / Boltz predicted structures',
    iconSvg:
      '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 12.5C5.2 12.5 5.2 3.5 8 3.5C10.8 3.5 10.8 12.5 13 12.5"/><path d="M3 6.5C5 6.5 6 9.5 8 9.5C10 9.5 11 6.5 13 6.5" opacity="0.55"/></svg>',
  },
  nucleic: {
    id: 'nucleic',
    label: 'DNA & RNA',
    shortLabel: 'DNA / RNA',
    accent: '#0f7b6c',
    tint: 'rgba(15, 123, 108, 0.11)',
    description: 'B-DNA double helices, tRNA cloverleafs, riboswitches & G-quadruplexes',
    iconSvg:
      '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"><path d="M4.2 2C4.2 5.5 11.8 5.5 11.8 8C11.8 10.5 4.2 10.5 4.2 14"/><path d="M11.8 2C11.8 5.5 4.2 5.5 4.2 8C4.2 10.5 11.8 10.5 11.8 14"/><line x1="5.5" y1="4.5" x2="10.5" y2="4.5"/><line x1="5.5" y1="11.5" x2="10.5" y2="11.5"/></svg>',
  },
  complex: {
    id: 'complex',
    label: 'Complexes',
    shortLabel: 'Complexes',
    accent: '#6d39b8',
    tint: 'rgba(109, 57, 184, 0.11)',
    description: 'Enzyme + Drug + Pocket, Antibody-Antigen, CRISPR, Protein-DNA & PROTACs',
    iconSvg:
      '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6.2" cy="8" r="4.1"/><circle cx="9.8" cy="8" r="4.1"/></svg>',
  },
};

export interface ComplexMixPreset {
  id: string;
  label: string;
  description: string;
  /** Map from entity ID prefix (e.g. 'A', 'B', 'MK1', 'POCKET') to style/visibility/colorScheme. */
  entities: Record<string, { style?: string; visible?: boolean; colorScheme?: string }>;
}

export interface BioSampleEntry {
  id: string;
  name: string;
  shortName: string;
  file: string;
  modality: Modality;
  nucleicType?: 'dna' | 'rna';
  pdbId?: string;
  uniprotId?: string;
  tag: string;
  description: string;
  defaultColorScheme?: 'style' | 'ss' | 'chain' | 'plddt' | 'hydrophobicity' | 'rainbow' | 'base';
  /** If true, stays in Galleries & Zoos without crowding the compact top quick-pill bar. */
  barHidden?: boolean;
  mixPresets?: ComplexMixPreset[];
}

export const CURATED_BIO_SAMPLES: BioSampleEntry[] = [
  // ---- PROTEINS & ENZYMES ----
  {
    id: '1tim',
    name: 'TIM Barrel Enzyme (1TIM)',
    shortName: 'TIM Barrel',
    file: 'bio/1TIM.cif.gz',
    modality: 'protein',
    pdbId: '1TIM',
    tag: 'Classic α/β Enzyme',
    description: 'Triosephosphate isomerase homodimer with iconic 8-fold alpha/beta barrel',
  },
  {
    id: '1ubq',
    name: 'Ubiquitin (1UBQ)',
    shortName: 'Ubiquitin',
    file: 'bio/1UBQ.cif.gz',
    modality: 'protein',
    pdbId: '1UBQ',
    tag: '76-aa Fold',
    description: 'Compact 76-residue ubiquitin beta-grasp fold, ideal for sculptural styles',
  },
  {
    id: '1ema',
    name: 'Green Fluorescent Protein (1EMA)',
    shortName: 'GFP Barrel',
    file: 'bio/1EMA.cif.gz',
    modality: 'protein',
    pdbId: '1EMA',
    tag: '11-Strand β-Barrel',
    description: 'Jellyfish GFP 11-strand beta-barrel enclosing its internal glowing chromophore',
  },
  {
    id: 'af-p53',
    name: 'Human p53 (AlphaFold P04637)',
    shortName: 'AlphaFold p53',
    file: 'bio/AF-P04637.cif.gz',
    modality: 'protein',
    uniprotId: 'P04637',
    tag: 'AlphaFold pLDDT',
    description: 'AlphaFold DB v6 predicted tumor suppressor p53 with folded DNA-binding core and flexible tails',
    defaultColorScheme: 'plddt',
  },
  {
    id: '4hhb',
    name: 'Human Hemoglobin (4HHB)',
    shortName: 'Hemoglobin',
    file: 'bio/4HHB.cif.gz',
    modality: 'protein',
    pdbId: '4HHB',
    tag: 'α2β2 + 4 Heme',
    description: 'Oxygen-carrying hemoglobin tetramer with four iron-porphyrin heme prosthetic groups',
    mixPresets: [
      {
        id: 'hemo-classic',
        label: 'Porcelain α + Glass β + Gummy Heme',
        description: 'Alpha chains in Porcelain, Beta chains in Dichroic Glass, Heme groups in Gummy Bear',
        entities: {
          A: { style: 'ceramic', visible: true },
          C: { style: 'ceramic', visible: true },
          B: { style: 'glass', visible: true },
          D: { style: 'glass', visible: true },
          HEM: { style: 'gummy', visible: true },
        },
      },
    ],
  },

  // ---- DNA & RNA ----
  {
    id: '1bna',
    name: 'Drew-Dickerson B-DNA (1BNA)',
    shortName: 'B-DNA',
    file: 'bio/1BNA.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '1BNA',
    tag: 'B-DNA Helix',
    description: 'Iconic 12-bp Watson-Crick B-DNA dodecamer double helix',
    defaultColorScheme: 'base',
  },
  {
    id: '1dcg',
    name: 'Left-Handed Z-DNA (1DCG)',
    shortName: 'Z-DNA',
    file: 'bio/1DCG.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '1DCG',
    tag: 'Z-DNA Helix',
    description: 'First crystal structure of left-handed zigzag Z-DNA double helix',
    defaultColorScheme: 'base',
    barHidden: true,
  },
  {
    id: '7ywh',
    name: '6-Helix DNA Origami Nanopore (7YWH)',
    shortName: 'DNA Nanopore',
    file: 'bio/7YWH.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '7YWH',
    tag: '300-nt DNA Origami',
    description: 'Cryo-EM six-helix DNA origami bundle nanopore (6 strands, 300 nucleotides)',
    defaultColorScheme: 'base',
  },
  {
    id: '7u44',
    name: '3D DNA Tensegrity Triangle (7U44)',
    shortName: 'DNA Triangle',
    file: 'bio/7U44.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '7U44',
    tag: '230-nt DNA Cage',
    description: 'Self-assembling 3D DNA tensegrity triangle crystal motif (7 strands, 230 nucleotides)',
    defaultColorScheme: 'base',
  },
  {
    id: '1dcw',
    name: '4-Way DNA Holliday Junction (1DCW)',
    shortName: 'Holliday Jct',
    file: 'bio/1DCW.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '1DCW',
    tag: '4-Way DNA Cross',
    description: 'Branched 4-strand DNA Holliday recombination junction (40 nucleotides)',
    defaultColorScheme: 'base',
    barHidden: true,
  },
  {
    id: '1bwg',
    name: 'DNA Triple Helix (1BWG)',
    shortName: 'DNA Triplex',
    file: 'bio/1BWG.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '1BWG',
    tag: '3-Strand DNA',
    description: 'Three-stranded intermolecular DNA triple helix with 5-prime and 3-prime junctions',
    defaultColorScheme: 'base',
    barHidden: true,
  },
  {
    id: '1kf1',
    name: 'Human Telomeric G-Quadruplex (1KF1)',
    shortName: 'G-Quadruplex',
    file: 'bio/1KF1.cif.gz',
    modality: 'nucleic',
    nucleicType: 'dna',
    pdbId: '1KF1',
    tag: '4-Strand DNA',
    description: 'Parallel human telomeric DNA G-quadruplex stabilized by K+ ions',
    defaultColorScheme: 'base',
  },
  {
    id: '1ehz',
    name: 'Yeast tRNA-Phe (1EHZ)',
    shortName: 'tRNA',
    file: 'bio/1EHZ.cif.gz',
    modality: 'nucleic',
    nucleicType: 'rna',
    pdbId: '1EHZ',
    tag: 'L-Shaped RNA',
    description: 'Transfer RNA tertiary L-fold with anticodon loop and Mg2+ ions',
    defaultColorScheme: 'base',
  },
  {
    id: '2gis',
    name: 'SAM-I Riboswitch (2GIS)',
    shortName: 'Riboswitch',
    file: 'bio/2GIS.cif.gz',
    modality: 'nucleic',
    nucleicType: 'rna',
    pdbId: '2GIS',
    tag: 'RNA + SAM',
    description: 'Structured regulatory RNA aptamer bound to S-adenosylmethionine',
    defaultColorScheme: 'base',
    barHidden: true,
    mixPresets: [
      {
        id: 'ribo-mix',
        label: 'Glass RNA + Gummy SAM',
        description: 'Dichroic Glass RNA fold cradling a juicy Gummy Bear SAM cofactor',
        entities: {
          A: { style: 'glass', visible: true },
          SAM: { style: 'gummy', visible: true },
          POCKET: { style: 'normal', visible: true },
        },
      },
    ],
  },
  {
    id: '2oeu',
    name: 'Hammerhead Ribozyme (2OEU)',
    shortName: 'Ribozyme',
    file: 'bio/2OEU.cif.gz',
    modality: 'nucleic',
    nucleicType: 'rna',
    pdbId: '2OEU',
    tag: 'Catalytic RNA',
    description: 'Full-length self-cleaving catalytic Hammerhead Ribozyme RNA junction',
    defaultColorScheme: 'base',
  },
  {
    id: '3dil',
    name: 'Lysine Riboswitch RNA (3DIL)',
    shortName: 'Lysine RNA',
    file: 'bio/3DIL.cif.gz',
    modality: 'nucleic',
    nucleicType: 'rna',
    pdbId: '3DIL',
    tag: '173-nt 5-Way RNA',
    description: 'Large 173-nucleotide 5-way junction Lysine Riboswitch regulatory RNA fold',
    defaultColorScheme: 'base',
    barHidden: true,
  },

  // ---- BIOMOLECULAR COMPLEXES ----
  {
    id: '1hsg',
    name: 'HIV-1 Protease + Indinavir (1HSG)',
    shortName: 'Enzyme + Drug',
    file: 'bio/1HSG.cif.gz',
    modality: 'complex',
    pdbId: '1HSG',
    tag: 'Enzyme + Drug + Pocket',
    description: 'HIV-1 protease homodimer bound to Indinavir with catalytic Asp25 pocket',
    mixPresets: [
      {
        id: 'hsg-ice-gummy',
        label: 'Ice + Ceramic + Gummy Drug',
        description: 'Chain A in Frosted Ice, Chain B in Porcelain, Pocket in Coral, Indinavir in Gummy Bear',
        entities: {
          A: { style: 'frosted', visible: true },
          B: { style: 'ceramic', visible: true },
          POCKET: { style: 'coral', visible: true },
          MK1: { style: 'gummy', visible: true },
        },
      },
      {
        id: 'hsg-hokusai-dimsum',
        label: 'Hokusai + Origami + Dim Sum Drug',
        description: 'Wave-crested Chain A, Folded Origami Chain B, and Cantonese Dim Sum drug',
        entities: {
          A: { style: 'hokusai', visible: true },
          B: { style: 'origami', visible: true },
          POCKET: { style: 'normal', visible: true },
          MK1: { style: 'dimsum', visible: true },
        },
      },
    ],
  },
  {
    id: '1zaa',
    name: 'Zif268 Zinc Finger + DNA (1ZAA)',
    shortName: 'Protein + DNA',
    file: 'bio/1ZAA.cif.gz',
    modality: 'complex',
    pdbId: '1ZAA',
    tag: 'Protein + DNA + Zn',
    description: 'Three Cys2His2 zinc fingers gripping the major groove of double-stranded DNA',
    mixPresets: [
      {
        id: 'zaa-coral-glass',
        label: 'Plush Protein + Glass DNA',
        description: 'Plush Fur zinc finger protein clasping a hand-blown Dichroic Glass DNA double helix',
        entities: {
          C: { style: 'velvet', visible: true },
          A: { style: 'glass', visible: true },
          B: { style: 'glass', visible: true },
          ZN: { style: 'chrome', visible: true },
        },
      },
    ],
  },
  {
    id: '7e23',
    name: 'Antibody Nanobody + Spike RBD (7E23)',
    shortName: 'Antibody',
    file: 'bio/7E23.cif.gz',
    modality: 'complex',
    pdbId: '7E23',
    tag: 'Antibody + Antigen',
    description: 'Neutralizing antibody domain bound directly to the SARS-CoV-2 Spike receptor-binding domain',
    mixPresets: [
      {
        id: 'ab-velvet-glass',
        label: 'Porcelain Antigen + Gummy Antibody',
        description: 'Celadon Porcelain Spike RBD bound to Gummy Bear & Dichroic Glass antibody chains',
        entities: {
          A: { style: 'ceramic', visible: true },
          B: { style: 'gummy', visible: true },
          C: { style: 'glass', visible: true },
          NAG: { style: 'coral', visible: true },
        },
      },
    ],
  },
  {
    id: '5t35',
    name: 'VHL + MZ1 PROTAC + BRD4 (5T35)',
    shortName: 'PROTAC',
    file: 'bio/5T35.cif.gz',
    modality: 'complex',
    pdbId: '5T35',
    tag: 'E3 + PROTAC + Target',
    description: 'Targeted protein degradation ternary complex glued together by the bifunctional MZ1 PROTAC',
    mixPresets: [
      {
        id: 'protac-mix',
        label: 'Ceramic E3 + Gummy PROTAC + Glass BRD4',
        description: 'Spotlights one clean VHL-EloBC + MZ1 PROTAC (759) + BRD4 ternary complex with active pocket',
        entities: {
          A: { style: 'ceramic', visible: true },
          B: { style: 'silicone', visible: true },
          C: { style: 'glass', visible: true },
          D: { style: 'ceramic', visible: true },
          '759_D': { style: 'gummy', visible: true },
          'POCKET_759_D': { style: 'coral', visible: true },
          E: { visible: false },
          F: { visible: false },
          G: { visible: false },
          H: { visible: false },
          '759_H': { visible: false },
          'POCKET_759_H': { visible: false },
        },
      },
    ],
  },
  {
    id: '4oo8',
    name: 'CRISPR-Cas9 + sgRNA + DNA (4OO8)',
    shortName: 'CRISPR-Cas9',
    file: 'bio/4OO8.cif.gz',
    modality: 'complex',
    pdbId: '4OO8',
    tag: 'Protein + RNA + DNA',
    description: 'Full CRISPR-Cas9 ribonucleoprotein guided by sgRNA targeting double-stranded DNA',
    mixPresets: [
      {
        id: 'crispr-mix',
        label: 'Porcelain Cas9 + Glass sgRNA + Gummy DNA',
        description: 'Spotlights one complete CRISPR-Cas9 ribonucleoprotein with Glass guide RNA and Gummy target DNA',
        entities: {
          A: { style: 'ceramic', visible: true },
          B: { style: 'glass', visible: true },
          C: { style: 'gummy', visible: true },
          D: { visible: false },
          E: { visible: false },
          F: { visible: false },
        },
      },
      {
        id: 'crispr-art',
        label: 'Hokusai Cas9 + Slovak Folk RNA + Glass DNA',
        description: 'Fine-art CRISPR ribonucleoprotein combining Japanese waves, folk RNA, and blown-glass target DNA',
        entities: {
          A: { style: 'hokusai', visible: true },
          B: { style: 'slovakfolk', visible: true },
          C: { style: 'glass', visible: true },
          D: { visible: false },
          E: { visible: false },
          F: { visible: false },
        },
      },
    ],
  },
  {
    id: '1aoi',
    name: 'Nucleosome Core + 146-bp DNA (1AOI)',
    shortName: 'Nucleosome',
    file: 'bio/1AOI.cif.gz',
    modality: 'complex',
    pdbId: '1AOI',
    tag: 'Histones + 146bp DNA',
    description: 'Chromatin nucleosome octamer wrapped by a 146-base-pair superhelical DNA ring',
    barHidden: true,
    mixPresets: [
      {
        id: 'nuc-porcelain-glass',
        label: 'Porcelain Histones + Glass Superhelical DNA',
        description: 'Kiln-fired Porcelain histone octamer wrapped by iridescent Glass 146-bp DNA',
        entities: {
          A: { style: 'ceramic', visible: true },
          B: { style: 'ceramic', visible: true },
          C: { style: 'ceramic', visible: true },
          D: { style: 'ceramic', visible: true },
          E: { style: 'ceramic', visible: true },
          F: { style: 'ceramic', visible: true },
          G: { style: 'ceramic', visible: true },
          H: { style: 'ceramic', visible: true },
          I: { style: 'glass', visible: true },
          J: { style: 'glass', visible: true },
        },
      },
      {
        id: 'nuc-wood-coral',
        label: 'Carved Wood Histones + Coral DNA Ring',
        description: 'Gnarled Carved Wood histone core encircled by a Great Barrier Coral Reef DNA superhelix',
        entities: {
          A: { style: 'woodcut', visible: true },
          B: { style: 'woodcut', visible: true },
          C: { style: 'woodcut', visible: true },
          D: { style: 'woodcut', visible: true },
          E: { style: 'woodcut', visible: true },
          F: { style: 'woodcut', visible: true },
          G: { style: 'woodcut', visible: true },
          H: { style: 'woodcut', visible: true },
          I: { style: 'coral', visible: true },
          J: { style: 'coral', visible: true },
        },
      },
    ],
  },
];

export interface ExtraBioSample {
  id: string;
  label: string;
  shortName: string;
  modality: Exclude<Modality, 'small-molecule'>;
  nucleicType?: 'dna' | 'rna';
  source: 'pdb' | 'alphafold';
  accession: string;
  bioAssembly?: boolean;
  tag: string;
}

/** Curated live-fetch biomolecular examples (fetched on-demand from RCSB PDB or AlphaFold DB). */
export const EXTRA_BIO_SAMPLES: ExtraBioSample[] = [
  // ---- MORE PROTEINS & ENZYMES (Live RCSB PDB / AlphaFold DB) ----
  { id: 'pdb-1bg2', label: 'Kinesin-1 Motor Domain (1BG2 · + ADP)', shortName: 'Kinesin Motor', modality: 'protein', source: 'pdb', accession: '1BG2', tag: 'Molecular Motor' },
  { id: 'pdb-1vom', label: 'Myosin II Motor Domain (1VOM · 730 aa)', shortName: 'Myosin Motor', modality: 'protein', source: 'pdb', accession: '1VOM', tag: 'Molecular Motor' },
  { id: 'pdb-2rh1', label: 'Beta2-Adrenergic GPCR (2RH1 · 7-TM)', shortName: 'GPCR 7-TM', modality: 'protein', source: 'pdb', accession: '2RH1', tag: 'Membrane GPCR' },
  { id: 'pdb-1lyz', label: 'Lysozyme (1LYZ · 129 aa enzyme)', shortName: 'Lysozyme', modality: 'protein', source: 'pdb', accession: '1LYZ', tag: 'Hydrolase' },
  { id: 'pdb-1mbn', label: 'Myoglobin (1MBN · 153 aa globin)', shortName: 'Myoglobin', modality: 'protein', source: 'pdb', accession: '1MBN', tag: 'All-alpha' },
  { id: 'pdb-1crn', label: 'Crambin (1CRN · 0.54 A seed protein)', shortName: 'Crambin', modality: 'protein', source: 'pdb', accession: '1CRN', tag: 'Ultra-high res' },
  { id: 'pdb-4ake', label: 'Adenylate Kinase (4AKE · open fold)', shortName: 'AdK Kinase', modality: 'protein', source: 'pdb', accession: '4AKE', tag: 'Kinase' },
  { id: 'af-p01308', label: 'Human Insulin (AlphaFold P01308)', shortName: 'Insulin (AF)', modality: 'protein', source: 'alphafold', accession: 'P01308', tag: 'AlphaFold pLDDT' },
  { id: 'af-p00533', label: 'Human EGFR Receptor (AlphaFold P00533 · 1210 aa)', shortName: 'EGFR (AF)', modality: 'protein', source: 'alphafold', accession: 'P00533', tag: 'AlphaFold pLDDT' },
  { id: 'af-p69905', label: 'Hemoglobin Alpha (AlphaFold P69905)', shortName: 'HBA1 (AF)', modality: 'protein', source: 'alphafold', accession: 'P69905', tag: 'AlphaFold pLDDT' },
  { id: 'af-p01112', label: 'Human HRAS GTPase (AlphaFold P01112)', shortName: 'HRAS (AF)', modality: 'protein', source: 'alphafold', accession: 'P01112', tag: 'AlphaFold pLDDT' },

  // ---- MORE DNA & RNA (Live RCSB PDB) ----
  { id: 'pdb-1ana', label: 'A-Form DNA Helix (1ANA · 8 bp)', shortName: 'A-DNA', modality: 'nucleic', nucleicType: 'dna', source: 'pdb', accession: '1ANA', tag: 'A-DNA' },
  { id: 'pdb-1dcw', label: 'DNA Holliday Junction (1DCW · 4-way)', shortName: 'Holliday Jct', modality: 'nucleic', nucleicType: 'dna', source: 'pdb', accession: '1DCW', tag: '4-Way DNA' },
  { id: 'pdb-1fq2', label: 'DNA-RNA Hybrid Duplex (1FQ2)', shortName: 'DNA-RNA Hybrid', modality: 'nucleic', nucleicType: 'dna', source: 'pdb', accession: '1FQ2', tag: 'Hybrid' },
  { id: 'pdb-1anr', label: 'HIV-1 TAR Stem-Loop RNA (1ANR)', shortName: 'HIV TAR RNA', modality: 'nucleic', nucleicType: 'rna', source: 'pdb', accession: '1ANR', tag: 'Viral RNA' },
  { id: 'pdb-1m5k', label: 'Hairpin Ribozyme (1M5K · catalytic RNA)', shortName: 'Hairpin Ribo', modality: 'nucleic', nucleicType: 'rna', source: 'pdb', accession: '1M5K', tag: 'Ribozyme' },
  { id: 'pdb-1y26', label: 'Guanine Riboswitch (1Y26 · RNA + HPA)', shortName: 'Guanine Ribo', modality: 'nucleic', nucleicType: 'rna', source: 'pdb', accession: '1Y26', tag: 'Riboswitch' },
  { id: 'pdb-2a43', label: 'Viral RNA Pseudoknot (2A43)', shortName: 'Pseudoknot', modality: 'nucleic', nucleicType: 'rna', source: 'pdb', accession: '2A43', tag: 'Pseudoknot' },

  // ---- MORE BIOMOLECULAR COMPLEXES (Live RCSB PDB) ----
  { id: 'pdb-1bmf', label: 'F1-ATPase Rotary Motor (1BMF · 7 chains)', shortName: 'F1-ATPase', modality: 'complex', source: 'pdb', accession: '1BMF', tag: 'Rotary Motor' },
  { id: 'pdb-1got', label: 'G-Protein Trimeric WD40 Propeller (1GOT)', shortName: 'G-Protein', modality: 'complex', source: 'pdb', accession: '1GOT', tag: 'WD40 Propeller' },
  { id: 'pdb-1k4c', label: 'KcsA K+ Channel Tetramer (1K4C · Bio Assembly)', shortName: 'K+ Channel', modality: 'complex', source: 'pdb', accession: '1K4C', bioAssembly: true, tag: 'Ion Channel' },
  { id: 'pdb-1aon', label: 'GroEL-GroES Chaperonin (1AON · 21 chains)', shortName: 'GroEL-GroES', modality: 'complex', source: 'pdb', accession: '1AON', tag: 'Mega-Chaperonin' },
  { id: 'pdb-1iep', label: 'Abl Kinase + Imatinib / Gleevec (1IEP)', shortName: 'Kinase+Gleevec', modality: 'complex', source: 'pdb', accession: '1IEP', tag: 'Kinase + Drug' },
  { id: 'pdb-3mxf', label: 'BRD4 Bromodomain + JQ1 (3MXF)', shortName: 'BRD4+JQ1', modality: 'complex', source: 'pdb', accession: '3MXF', tag: 'Epigenetic Drug' },
  { id: 'pdb-5ggs', label: 'PD-1 + Pembrolizumab Fab (5GGS)', shortName: 'PD-1+Antibody', modality: 'complex', source: 'pdb', accession: '5GGS', tag: 'Immunotherapy' },
  { id: 'pdb-6m0j', label: 'SARS-CoV-2 RBD + Human ACE2 (6M0J)', shortName: 'Spike+ACE2', modality: 'complex', source: 'pdb', accession: '6M0J', tag: 'Virus + Receptor' },
  { id: 'pdb-1tup', label: 'p53 Tumor Suppressor + DNA (1TUP)', shortName: 'p53+DNA', modality: 'complex', source: 'pdb', accession: '1TUP', tag: 'Protein + DNA' },
  { id: 'pdb-1aoi', label: 'Nucleosome Core Histones + DNA (1AOI)', shortName: 'Nucleosome', modality: 'complex', source: 'pdb', accession: '1AOI', tag: 'Chromatin' },
  { id: 'pdb-1a02', label: 'NFAT + Fos-Jun + DNA (1A02)', shortName: 'TF + DNA', modality: 'complex', source: 'pdb', accession: '1A02', tag: 'Transcription' },
];

export function samplesForModality(modality: Modality): BioSampleEntry[] {
  return CURATED_BIO_SAMPLES.filter((s) => s.modality === modality);
}

export function extraBioSamplesForModality(modality: Exclude<Modality, 'small-molecule'>): ExtraBioSample[] {
  return EXTRA_BIO_SAMPLES.filter((s) => s.modality === modality);
}
