#!/usr/bin/env node
/**
 * Pre-builds all 6 curated Modality Molecular Zoos in `public/zoo/`:
 *   - default-zoo.json         (All, 24 specimens)
 *   - zoo-small-molecule.json  (Small Molecules & Natural Products, 16 specimens)
 *   - zoo-protein.json         (Proteins & Enzymes, 12 specimens)
 *   - zoo-dna.json             (DNA Structures, 10 specimens)
 *   - zoo-rna.json             (RNA Folds, 10 specimens)
 *   - zoo-complex.json         (Biomolecular Complexes, 12 specimens)
 *
 * Every transparent 640x640 thumbnail is rendered through the exact headless WebGL2
 * MolZoo renderer and automatically alpha-bounding-box normalized to a uniform 82%
 * visual fill so specimen scales are consistent across Orbit and Circle layouts.
 *
 * Run: `npm run build && npm run build:zoo`
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { launch, openApp, serveStatic } from '../cli/browser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'zoo');
const THUMB_DIR = join(OUT_DIR, 'thumbs');
const RENDER_SIZE = 768;
const THUMB_SIZE = 640;

const SMALL_MOL_SPECS = [
  { id: 'taxol-dimsum',       modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'paclitaxel',   file: 'paclitaxel.sdf',   name: 'Paclitaxel (Taxol)', style: 'dimsum',     styleLabel: 'Dim Sum',          seed: 42 },
  { id: 'artemisinin-pasta',  modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'artemisinin',  file: 'artemisinin.sdf',  name: 'Artemisinin',        style: 'spaghetti',  styleLabel: 'Spaghetti',        seed: 42 },
  { id: 'b12-coral',          modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'vitamin-b12',  file: 'vitamin-b12.sdf',  name: 'Vitamin B₁₂',        style: 'coral',      styleLabel: 'Coral Reef',       seed: 42 },
  { id: 'rapamycin-borneo',   modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'rapamycin',    file: 'rapamycin.sdf',    name: 'Rapamycin',          style: 'borneo',     styleLabel: 'Borneo Burn',      seed: 42 },
  { id: 'okadaic-moss',       modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'okadaic-acid', file: 'okadaic-acid.sdf', name: 'Okadaic Acid',       style: 'terrarium',  styleLabel: 'Forest Moss',      seed: 42 },
  { id: 't2-kompot',          modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 't2-mycotoxin', file: 't2-mycotoxin.sdf', name: 'T-2 Mycotoxin',      style: 'kompot',     styleLabel: 'Kompót',           seed: 42 },
  { id: 'morphine-folk',      modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'morphine',     file: 'morphine.sdf',     name: 'Morphine',           style: 'slovakfolk', styleLabel: 'Slovak Folk',      seed: 42 },
  { id: 'strychnine-cicmany', modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'strychnine',   file: 'strychnine.sdf',   name: 'Strychnine',         style: 'cicmany',    styleLabel: 'Čičmany',          seed: 42 },
  { id: 'quinine-fur',        modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'quinine',      file: 'quinine.sdf',      name: 'Quinine',            style: 'velvet',     styleLabel: 'Plush Fur',        seed: 42 },
  { id: 'erythro-gummy',      modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'erythromycin', file: 'erythromycin.sdf', name: 'Erythromycin',       style: 'gummy',      styleLabel: 'Gummy Bear',       seed: 42 },
  { id: 'heme-klimt',         modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'heme',         file: 'heme.sdf',         name: 'Heme b',             style: 'klimt',      styleLabel: 'Klimt',            seed: 42 },
  { id: 'taxol-children',     modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'paclitaxel',   file: 'paclitaxel.sdf',   name: 'Taxol Storybook',    style: 'children',   styleLabel: 'Children Drawing', seed: 7 },
  { id: 'penicillin-glass',   modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'penicillin-g', file: 'penicillin-g.sdf', name: 'Penicillin G',       style: 'glass',      styleLabel: 'Glass',            seed: 42 },
  { id: 'colchicine-hokusai', modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'colchicine',   file: 'colchicine.sdf',   name: 'Colchicine',         style: 'hokusai',    styleLabel: 'Hokusai',          seed: 42 },
  { id: 'curcumin-origami',   modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'curcumin',     file: 'curcumin.sdf',     name: 'Curcumin',           style: 'origami',    styleLabel: 'Origami',          seed: 42 },
  { id: 'caffeine-silicone',  modality: 'small-molecule', zooGroup: 'small-molecule', sampleId: 'caffeine',     file: 'caffeine.sdf',     name: 'Caffeine',           style: 'silicone',   styleLabel: 'Silicone',         seed: 42 },
];

const PROTEIN_SPECS = [
  { id: 'tim-dimsum',      modality: 'protein', zooGroup: 'protein', bioSampleId: '1tim',   file: 'bio/1TIM.cif.gz',      name: 'TIM Barrel (1TIM)',  style: 'dimsum',    styleLabel: 'Dim Sum',          seed: 7 },
  { id: 'ubq-borneo',      modality: 'protein', zooGroup: 'protein', bioSampleId: '1ubq',   file: 'bio/1UBQ.cif.gz',      name: 'Ubiquitin (1UBQ)',   style: 'borneo',    styleLabel: 'Borneo Burn',      seed: 7 },
  { id: 'gfp-glass',       modality: 'protein', zooGroup: 'protein', bioSampleId: '1ema',   file: 'bio/1EMA.cif.gz',      name: 'GFP Barrel (1EMA)',  style: 'glass',     styleLabel: 'Glass',            seed: 7 },
  { id: 'af-p53-plddt',    modality: 'protein', zooGroup: 'protein', bioSampleId: 'af-p53', file: 'bio/AF-P04637.cif.gz', name: 'AlphaFold p53',      style: 'normal',    styleLabel: 'pLDDT Ribbon',     colorScheme: 'plddt', seed: 7 },
  { id: 'hb-ceramic',      modality: 'protein', zooGroup: 'protein', bioSampleId: '4hhb',   file: 'bio/4HHB.cif.gz',      name: 'Hemoglobin (4HHB)',  style: 'ceramic',   styleLabel: 'Porcelain',        seed: 7 },
  { id: 'ubq-dali',        modality: 'protein', zooGroup: 'protein', bioSampleId: '1ubq',   file: 'bio/1UBQ.cif.gz',      name: 'Ubiquitin Dalí',     style: 'dali',      styleLabel: 'Dalí',             seed: 7 },
  { id: 'tim-children',    modality: 'protein', zooGroup: 'protein', bioSampleId: '1tim',   file: 'bio/1TIM.cif.gz',      name: 'TIM Storybook',      style: 'children',  styleLabel: 'Children Drawing', seed: 7 },
  { id: 'gfp-coral',       modality: 'protein', zooGroup: 'protein', bioSampleId: '1ema',   file: 'bio/1EMA.cif.gz',      name: 'GFP Reef (1EMA)',    style: 'coral',     styleLabel: 'Coral Reef',       seed: 7 },
  { id: 'ubq-velvet',      modality: 'protein', zooGroup: 'protein', bioSampleId: '1ubq',   file: 'bio/1UBQ.cif.gz',      name: 'Ubiquitin Fur',      style: 'velvet',    styleLabel: 'Plush Fur',        seed: 7 },
  { id: 'tim-vangogh',     modality: 'protein', zooGroup: 'protein', bioSampleId: '1tim',   file: 'bio/1TIM.cif.gz',      name: 'TIM Starry Night',   style: 'vangogh',   styleLabel: 'Van Gogh',         seed: 7 },
  { id: 'ubq-origami',     modality: 'protein', zooGroup: 'protein', bioSampleId: '1ubq',   file: 'bio/1UBQ.cif.gz',      name: 'Ubiquitin Origami',  style: 'origami',   styleLabel: 'Origami',          seed: 7 },
  { id: 'gfp-moss',        modality: 'protein', zooGroup: 'protein', bioSampleId: '1ema',   file: 'bio/1EMA.cif.gz',      name: 'GFP Moss (1EMA)',    style: 'terrarium', styleLabel: 'Forest Moss',      seed: 7 },
  { id: 'tim-mondrian',    modality: 'protein', zooGroup: 'protein', bioSampleId: '1tim',   file: 'bio/1TIM.cif.gz',      name: 'TIM Mondrian',       style: 'mondrian',  styleLabel: 'Mondrian',         seed: 7 },
  { id: 'gfp-cicmany',     modality: 'protein', zooGroup: 'protein', bioSampleId: '1ema',   file: 'bio/1EMA.cif.gz',      name: 'GFP Čičmany (1EMA)', style: 'cicmany',   styleLabel: 'Čičmany',          seed: 7 },
];

const DNA_SPECS = [
  { id: 'dna-nanopore-base',    modality: 'nucleic', zooGroup: 'dna', bioSampleId: '7ywh', file: 'bio/7YWH.cif.gz', name: '6-Helix DNA Nanopore (7YWH)', style: 'normal',     styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'dna-nanopore-coral',   modality: 'nucleic', zooGroup: 'dna', bioSampleId: '7ywh', file: 'bio/7YWH.cif.gz', name: 'DNA Nanopore Reef',           style: 'coral',      styleLabel: 'Coral Reef',  seed: 7 },
  { id: 'dna-triangle-glass',   modality: 'nucleic', zooGroup: 'dna', bioSampleId: '7u44', file: 'bio/7U44.cif.gz', name: '3D DNA Triangle (7U44)',      style: 'glass',      styleLabel: 'Glass',       seed: 7 },
  { id: 'dna-triangle-origami', modality: 'nucleic', zooGroup: 'dna', bioSampleId: '7u44', file: 'bio/7U44.cif.gz', name: 'DNA Triangle Origami',        style: 'origami',    styleLabel: 'Origami',     seed: 7 },
  { id: 'dna-holliday-dimsum',  modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1dcw', file: 'bio/1DCW.cif.gz', name: '4-Way Holliday Jct (1DCW)',   style: 'dimsum',     styleLabel: 'Dim Sum',     seed: 7 },
  { id: 'dna-triplex-spaghetti',modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1bwg', file: 'bio/1BWG.cif.gz', name: 'DNA Triple Helix (1BWG)',     style: 'spaghetti',  styleLabel: 'Spaghetti',   seed: 7 },
  { id: 'bdna-hokusai',         modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1bna', file: 'bio/1BNA.cif.gz', name: 'B-DNA (1BNA)',                style: 'hokusai',    styleLabel: 'Hokusai',     seed: 7 },
  { id: 'bdna-slovakfolk',      modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1bna', file: 'bio/1BNA.cif.gz', name: 'B-DNA Folk (1BNA)',           style: 'slovakfolk', styleLabel: 'Slovak Folk', seed: 7 },
  { id: 'bdna-glass',           modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1bna', file: 'bio/1BNA.cif.gz', name: 'B-DNA Glass (1BNA)',          style: 'glass',      styleLabel: 'Glass',       seed: 7 },
  { id: 'bdna-basquiat',        modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1bna', file: 'bio/1BNA.cif.gz', name: 'B-DNA Basquiat',              style: 'basquiat',   styleLabel: 'Basquiat',    seed: 7 },
  { id: 'zdna-base',            modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1dcg', file: 'bio/1DCG.cif.gz', name: 'Z-DNA (1DCG)',                style: 'normal',     styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'zdna-klimt',           modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1dcg', file: 'bio/1DCG.cif.gz', name: 'Z-DNA Klimt (1DCG)',          style: 'klimt',      styleLabel: 'Klimt',       seed: 7 },
  { id: 'gquad-base',           modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1kf1', file: 'bio/1KF1.cif.gz', name: 'G-Quadruplex (1KF1)',         style: 'normal',     styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'gquad-cicmany',        modality: 'nucleic', zooGroup: 'dna', bioSampleId: '1kf1', file: 'bio/1KF1.cif.gz', name: 'G-Quadruplex Čičmany',        style: 'cicmany',    styleLabel: 'Čičmany',     seed: 7 },
];

const RNA_SPECS = [
  { id: 'lysine-rna-base',    modality: 'nucleic', zooGroup: 'rna', bioSampleId: '3dil', file: 'bio/3DIL.cif.gz', name: 'Lysine Riboswitch (3DIL)',   style: 'normal',    styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'lysine-rna-coral',   modality: 'nucleic', zooGroup: 'rna', bioSampleId: '3dil', file: 'bio/3DIL.cif.gz', name: 'Lysine RNA Reef',            style: 'coral',     styleLabel: 'Coral Reef',  seed: 7 },
  { id: 'lysine-rna-origami', modality: 'nucleic', zooGroup: 'rna', bioSampleId: '3dil', file: 'bio/3DIL.cif.gz', name: 'Lysine RNA Origami',         style: 'origami',   styleLabel: 'Origami',     seed: 7 },
  { id: 'trna-toon',          modality: 'nucleic', zooGroup: 'rna', bioSampleId: '1ehz', file: 'bio/1EHZ.cif.gz', name: 'Yeast tRNA (1EHZ)',          style: 'toon',      styleLabel: 'Cartoon',     seed: 7 },
  { id: 'trna-base',          modality: 'nucleic', zooGroup: 'rna', bioSampleId: '1ehz', file: 'bio/1EHZ.cif.gz', name: 'Yeast tRNA Base',            style: 'normal',    styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'trna-moss',          modality: 'nucleic', zooGroup: 'rna', bioSampleId: '1ehz', file: 'bio/1EHZ.cif.gz', name: 'Yeast tRNA Moss',            style: 'terrarium', styleLabel: 'Forest Moss', seed: 7 },
  { id: 'trna-ceramic',       modality: 'nucleic', zooGroup: 'rna', bioSampleId: '1ehz', file: 'bio/1EHZ.cif.gz', name: 'Yeast tRNA Porcelain',       style: 'ceramic',   styleLabel: 'Porcelain',   seed: 7 },
  { id: 'ribo-glass',         modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2gis', file: 'bio/2GIS.cif.gz', name: 'SAM Riboswitch (2GIS)',      style: 'glass',     styleLabel: 'Glass',       seed: 7 },
  { id: 'ribo-gummy',         modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2gis', file: 'bio/2GIS.cif.gz', name: 'SAM Riboswitch Gummy',       style: 'gummy',     styleLabel: 'Gummy Bear',  seed: 7 },
  { id: 'ribo-floral',        modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2gis', file: 'bio/2GIS.cif.gz', name: 'SAM Riboswitch Vine',        style: 'botanical', styleLabel: 'Floral Vine', seed: 7 },
  { id: 'hhrz-base',          modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2oeu', file: 'bio/2OEU.cif.gz', name: 'Hammerhead Ribozyme (2OEU)', style: 'normal',    styleLabel: 'Nucleobase',  colorScheme: 'base', seed: 7 },
  { id: 'hhrz-hokusai',       modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2oeu', file: 'bio/2OEU.cif.gz', name: 'Ribozyme Hokusai',           style: 'hokusai',   styleLabel: 'Hokusai',     seed: 7 },
  { id: 'hhrz-spaghetti',     modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2oeu', file: 'bio/2OEU.cif.gz', name: 'Ribozyme Spaghetti',         style: 'spaghetti', styleLabel: 'Spaghetti',   seed: 7 },
  { id: 'hhrz-balloon',       modality: 'nucleic', zooGroup: 'rna', bioSampleId: '2oeu', file: 'bio/2OEU.cif.gz', name: 'Ribozyme Balloon',           style: 'balloon',   styleLabel: 'Balloon',     seed: 7 },
];

const COMPLEX_SPECS = [
  {
    id: 'hiv-ice-gummy',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1hsg',
    file: 'bio/1HSG.cif.gz',
    name: 'HIV-1 Protease + Drug',
    style: 'normal',
    styleLabel: 'Ice + Porcelain + Gummy',
    seed: 7,
    entityStyles: {
      A: { style: 'frosted', visible: true },
      B: { style: 'ceramic', visible: true },
      POCKET: { style: 'coral', visible: true },
      MK1: { style: 'gummy', visible: true },
    },
  },
  {
    id: 'hiv-hokusai-origami',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1hsg',
    file: 'bio/1HSG.cif.gz',
    name: 'HIV-1 Protease Gallery',
    style: 'normal',
    styleLabel: 'Hokusai + Origami + Dim Sum',
    seed: 7,
    entityStyles: {
      A: { style: 'hokusai', visible: true },
      B: { style: 'origami', visible: true },
      POCKET: { style: 'normal', visible: true },
      MK1: { style: 'dimsum', visible: true },
    },
  },
  {
    id: 'zif268-fur-glass',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1zaa',
    file: 'bio/1ZAA.cif.gz',
    name: 'Zinc Finger + DNA (1ZAA)',
    style: 'normal',
    styleLabel: 'Plush + Glass',
    seed: 7,
    entityStyles: {
      C: { style: 'velvet', visible: true },
      A: { style: 'glass', visible: true },
      B: { style: 'glass', visible: true },
      ZN: { style: 'chrome', visible: true },
    },
  },
  {
    id: 'zif268-moss-gummy',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1zaa',
    file: 'bio/1ZAA.cif.gz',
    name: 'Zinc Finger Botanical',
    style: 'normal',
    styleLabel: 'Moss + Gummy DNA',
    seed: 7,
    entityStyles: {
      C: { style: 'terrarium', visible: true },
      A: { style: 'gummy', visible: true },
      B: { style: 'gummy', visible: true },
      ZN: { style: 'klimt', visible: true },
    },
  },
  {
    id: 'crispr-cas9-mix',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '4oo8',
    file: 'bio/4OO8.cif.gz',
    name: 'CRISPR-Cas9 + sgRNA + DNA',
    style: 'normal',
    styleLabel: 'Porcelain + Glass + Gummy',
    seed: 7,
    entityStyles: {
      A: { style: 'ceramic', visible: true },
      B: { style: 'glass', visible: true },
      C: { style: 'gummy', visible: true },
      D: { visible: false },
      E: { visible: false },
      F: { visible: false },
    },
    frame: ['A', 'B', 'C'],
  },
  {
    id: 'crispr-hokusai-mix',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '4oo8',
    file: 'bio/4OO8.cif.gz',
    name: 'CRISPR-Cas9 Fine Art',
    style: 'normal',
    styleLabel: 'Hokusai + Coral + Dim Sum',
    seed: 7,
    entityStyles: {
      A: { style: 'hokusai', visible: true },
      B: { style: 'coral', visible: true },
      C: { style: 'dimsum', visible: true },
      D: { visible: false },
      E: { visible: false },
      F: { visible: false },
    },
    frame: ['A', 'B', 'C'],
  },
  {
    id: 'antibody-velvet-glass',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '7e23',
    file: 'bio/7E23.cif.gz',
    name: 'Antibody + Antigen (7E23)',
    style: 'normal',
    styleLabel: 'Plush + Porcelain + Glass',
    seed: 7,
    entityStyles: {
      H: { style: 'velvet', visible: true },
      L: { style: 'ceramic', visible: true },
      A: { style: 'glass', visible: true },
    },
  },
  {
    id: 'antibody-folk-ice',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '7e23',
    file: 'bio/7E23.cif.gz',
    name: 'Antibody Folk Mix',
    style: 'normal',
    styleLabel: 'Slovak Folk + Ice + Gummy',
    seed: 7,
    entityStyles: {
      H: { style: 'slovakfolk', visible: true },
      L: { style: 'frosted', visible: true },
      A: { style: 'gummy', visible: true },
    },
  },
  {
    id: 'protac-ternary-mix',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '5t35',
    file: 'bio/5T35.cif.gz',
    name: 'PROTAC Ternary (5T35)',
    style: 'normal',
    styleLabel: 'Ice + Porcelain + Gummy',
    seed: 7,
    entityStyles: {
      A: { style: 'frosted', visible: true },
      B: { style: 'ceramic', visible: true },
      C: { style: 'silicone', visible: true },
      D: { style: 'glass', visible: true },
      '759_D': { style: 'gummy', visible: true },
      POCKET_759_D: { style: 'coral', visible: true },
      E: { visible: false },
      F: { visible: false },
      G: { visible: false },
      H: { visible: false },
      '759_H': { visible: false },
      POCKET_759_H: { visible: false },
    },
    frame: ['A', 'B', 'C', 'D', '759_D_401'],
  },
  {
    id: 'protac-wood-glass',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '5t35',
    file: 'bio/5T35.cif.gz',
    name: 'PROTAC Craft Mix',
    style: 'normal',
    styleLabel: 'Wood + Origami + Chrome',
    seed: 7,
    entityStyles: {
      A: { style: 'woodcut', visible: true },
      B: { style: 'origami', visible: true },
      C: { style: 'ceramic', visible: true },
      D: { style: 'glass', visible: true },
      '759_D': { style: 'chrome', visible: true },
      E: { visible: false },
      F: { visible: false },
      G: { visible: false },
      H: { visible: false },
      '759_H': { visible: false },
      POCKET_759_H: { visible: false },
    },
    frame: ['A', 'B', 'C', 'D', '759_D_401'],
  },
  {
    id: 'hemoglobin-tetramer',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '4hhb',
    file: 'bio/4HHB.cif.gz',
    name: 'Hemoglobin (4HHB)',
    style: 'normal',
    styleLabel: 'Porcelain + Glass + Heme',
    seed: 7,
    entityStyles: {
      A: { style: 'ceramic', visible: true },
      B: { style: 'glass', visible: true },
      C: { style: 'ceramic', visible: true },
      D: { style: 'glass', visible: true },
      HEM: { style: 'gummy', visible: true },
    },
  },
  {
    id: 'riboswitch-sam-mix',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '2gis',
    file: 'bio/2GIS.cif.gz',
    name: 'Riboswitch + SAM (2GIS)',
    style: 'normal',
    styleLabel: 'Glass + Gummy + Coral',
    seed: 7,
    entityStyles: {
      A: { style: 'glass', visible: true },
      SAM: { style: 'gummy', visible: true },
      POCKET: { style: 'coral', visible: true },
    },
  },
  {
    id: 'nucleosome-porcelain-glass',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1aoi',
    file: 'bio/1AOI.cif.gz',
    name: 'Nucleosome + 146bp DNA (1AOI)',
    style: 'normal',
    styleLabel: 'Porcelain + Glass DNA',
    seed: 7,
    entityStyles: {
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
    id: 'nucleosome-wood-coral',
    modality: 'complex',
    zooGroup: 'complex',
    bioSampleId: '1aoi',
    file: 'bio/1AOI.cif.gz',
    name: 'Nucleosome Reef (1AOI)',
    style: 'normal',
    styleLabel: 'Wood + Coral DNA',
    seed: 7,
    entityStyles: {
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
];

// Curated 24-specimen "All" Zoo (8 Small Mol + 4 Proteins + 4 DNA + 4 RNA + 4 Complexes)
const ALL_ZOO_IDS = [
  // Small Molecules (8)
  'taxol-dimsum', 'artemisinin-pasta', 'b12-coral', 'rapamycin-borneo',
  'okadaic-moss', 't2-kompot', 'morphine-folk', 'taxol-children',
  // Proteins (4)
  'tim-dimsum', 'tim-mondrian', 'gfp-coral', 'af-p53-plddt',
  // DNA (4)
  'dna-nanopore-coral', 'dna-triangle-glass', 'dna-holliday-dimsum', 'bdna-hokusai',
  // RNA (4)
  'lysine-rna-base', 'trna-toon', 'ribo-glass', 'hhrz-spaghetti',
  // Complexes (4)
  'hiv-ice-gummy', 'zif268-fur-glass', 'crispr-cas9-mix', 'nucleosome-porcelain-glass',
];

const UNIQUE_SPECS = [
  ...SMALL_MOL_SPECS,
  ...PROTEIN_SPECS,
  ...DNA_SPECS,
  ...RNA_SPECS,
  ...COMPLEX_SPECS,
];

async function main() {
  const resume = process.argv.includes('--resume');
  const dist = join(ROOT, 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });
  }
  mkdirSync(THUMB_DIR, { recursive: true });

  const server = await serveStatic(dist);
  const { browser, page, errors } = await launch({ width: 960, height: 960 });
  const renderedById = new Map();

  try {
    await openApp(page, server.url, 'empty=1');
    for (let i = 0; i < UNIQUE_SPECS.length; i++) {
      const spec = UNIQUE_SPECS[i];
      const filePath = join(ROOT, 'public', 'samples', spec.file);
      let buf = readFileSync(filePath);
      let loadName = spec.file.split('/').pop();
      if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
        buf = gunzipSync(buf);
        loadName = loadName.replace(/\.gz$/i, '');
      }
      const text = buf.toString('utf8');
      const thumbRel = `zoo/thumbs/${spec.id}.png`;
      const thumbAbs = join(ROOT, 'public', thumbRel);
      const skipRender = resume && existsSync(thumbAbs);

      const { info, resolvedEntities } = await page.evaluate(
        async ([t, f, seed, style, scheme, entityStyles, frameIds, skip]) => {
          const res = await window.molzoo.loadText(t, f);
          const resolved = {};
          if (skip) {
            if (entityStyles) {
              const ents = res?.entities ?? [];
              for (const [k, cfg] of Object.entries(entityStyles)) {
                const matches = ents.filter((e) => e.id === k || e.id.startsWith(k));
                for (const m of matches.length ? matches : [{ id: k }]) resolved[m.id] = cfg;
              }
            }
            return { info: res, resolvedEntities: Object.keys(resolved).length ? resolved : undefined };
          }
          window.molzoo.setSeed(seed);
          window.molzoo.setRepresentation('auto');
          window.molzoo.setShowHydrogens(false);
          window.molzoo.setArtMode(false);
          window.molzoo.setDeform(0);
          window.molzoo.setColorScheme(scheme || 'style');
          window.molzoo.setStyle(style);
          if (entityStyles) {
            for (const [k, cfg] of Object.entries(entityStyles)) {
              const matched = window.molzoo.setEntityStyle(k, cfg.style ?? null, cfg);
              for (const mid of matched) resolved[mid] = cfg;
            }
          }
          if (frameIds?.length) window.molzoo.frameComponents(frameIds);
          else window.molzoo.resetCamera();
          return { info: res, resolvedEntities: Object.keys(resolved).length ? resolved : undefined };
        },
        [text, loadName, spec.seed, spec.style, spec.colorScheme ?? 'style', spec.entityStyles ?? null, spec.frame ?? null, skipRender],
      );

      if (!skipRender) {
        // Render high-res transparent PNG and alpha-bounding-box normalize to uniform 82% fill
        const normB64 = await page.evaluate(async ([renderSz, outSz]) => {
          const rawB64 = await window.molzoo.exportPNGBase64(renderSz, renderSz, { transparent: true });
          const img = new Image();
          img.src = `data:image/png;base64,${rawB64}`;
          await img.decode();

          const src = document.createElement('canvas');
          src.width = renderSz;
          src.height = renderSz;
          const sctx = src.getContext('2d', { willReadFrequently: true });
          sctx.drawImage(img, 0, 0);
          const data = sctx.getImageData(0, 0, renderSz, renderSz).data;

          let minX = renderSz, minY = renderSz, maxX = -1, maxY = -1;
          for (let y = 0; y < renderSz; y++) {
            for (let x = 0; x < renderSz; x++) {
              const a = data[(y * renderSz + x) * 4 + 3];
              if (a > 12) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }

          const dst = document.createElement('canvas');
          dst.width = outSz;
          dst.height = outSz;
          const dctx = dst.getContext('2d');
          dctx.imageSmoothingEnabled = true;
          dctx.imageSmoothingQuality = 'high';

          if (maxX >= minX && maxY >= minY) {
            const bw = maxX - minX + 1;
            const bh = maxY - minY + 1;
            const target = outSz * 0.82;
            const scale = target / Math.max(bw, bh);
            const dw = bw * scale;
            const dh = bh * scale;
            const dx = (outSz - dw) * 0.5;
            const dy = (outSz - dh) * 0.5;
            dctx.drawImage(src, minX, minY, bw, bh, dx, dy, dw, dh);
          } else {
            dctx.drawImage(src, 0, 0, outSz, outSz);
          }

          const url = dst.toDataURL('image/png');
          return url.slice('data:image/png;base64,'.length);
        }, [RENDER_SIZE, THUMB_SIZE]);

        writeFileSync(thumbAbs, Buffer.from(normB64, 'base64'));
      }

      const item = {
        id: spec.id,
        name: spec.name,
        formula: info.formula,
        mw: Math.round(info.molecularWeight || 0),
        modality: spec.modality,
        zooGroup: spec.zooGroup,
        ...(spec.sampleId ? { sampleId: spec.sampleId } : {}),
        ...(spec.bioSampleId ? { bioSampleId: spec.bioSampleId } : {}),
        style: spec.style,
        styleLabel: spec.styleLabel,
        representation: 'auto',
        ...(spec.colorScheme ? { colorScheme: spec.colorScheme } : {}),
        ...(resolvedEntities ? { entityStyles: resolvedEntities } : {}),
        artMode: false,
        showHydrogens: false,
        seed: spec.seed,
        thumb: thumbRel,
      };
      renderedById.set(spec.id, item);
      console.log(`[${String(i + 1).padStart(2, ' ')}/${UNIQUE_SPECS.length}] (${spec.zooGroup.padEnd(14)}) ${spec.name} × ${spec.styleLabel} -> public/${thumbRel}`);
    }

    if (errors.length) {
      throw new Error('Browser errors while generating Zoos:\n' + errors.join('\n'));
    }

    const today = new Date().toISOString().slice(0, 10);
    const writeManifest = (fileName, title, itemList) => {
      const manifest = { version: 3, title, generatedAt: today, items: itemList };
      writeFileSync(join(OUT_DIR, fileName), JSON.stringify(manifest, null, 2) + '\n');
      console.log(`Wrote public/zoo/${fileName} (${itemList.length} specimens).`);
    };

    const pick = (ids) => ids.map((id) => renderedById.get(id)).filter(Boolean);
    writeManifest('default-zoo.json', 'MolZoo Multi-Modality Zoo', pick(ALL_ZOO_IDS));
    writeManifest('zoo-small-molecule.json', 'Small Molecules & Natural Products Zoo', SMALL_MOL_SPECS.map((s) => renderedById.get(s.id)));
    writeManifest('zoo-protein.json', 'Proteins & Enzymes Zoo', PROTEIN_SPECS.map((s) => renderedById.get(s.id)));
    writeManifest('zoo-dna.json', 'DNA Structures Zoo', DNA_SPECS.map((s) => renderedById.get(s.id)));
    writeManifest('zoo-rna.json', 'RNA Folds Zoo', RNA_SPECS.map((s) => renderedById.get(s.id)));
    writeManifest('zoo-complex.json', 'Biomolecular Complexes Zoo', COMPLEX_SPECS.map((s) => renderedById.get(s.id)));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
