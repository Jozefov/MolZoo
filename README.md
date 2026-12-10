# MolZoo

Artist-inspired 3D biomolecular zoo and studio in the browser and on the command line.

**[Launch Live Web App](https://jozefov.github.io/MolZoo/)** · **[Automation & API Docs](docs/API.md)** · **[HD Promo Video](promo/molzoo-promo.mp4)**

<p align="center">
  <img src="docs/molzoo-promo.webp" alt="MolZoo 3D Biomolecular Art Studio and Molecular Zoos seamless loop showcase" width="800" />
</p>

> **Inspiration & Acknowledgment:** MolZoo was highly inspired by Martin Steinegger's **[MolArt](https://martin-steinegger.github.io/molart/)** ([GitHub repository](https://github.com/martin-steinegger/molart), MIT License). Thank you for creating such an inspiring foundation!

MolZoo renders **Small Molecules & Natural Products**, **Proteins & Enzymes**, **DNA & RNA**, and **Mixed-Style Biomolecular Complexes** across **47 artistic, sculptural, folk, food, holiday, and scientific styles** using a single WebGL2 engine, while keeping atomic coordinates strictly immutable.

## Highlights

- **4 Biomolecular Modalities with Color-Coded Navigation:**
  - **Small Molecules & Natural Products** (20 bundled 3D natural products + live PubChem, ChEMBL, NPAtlas, and NCI Cactus 3D conformer lookup)
  - **Proteins & Enzymes** (Richardson ribbons, beta-sheet arrowheads, DSSP secondary structure, adaptive Gaussian surfaces, AlphaFold pLDDT confidence, plus live RCSB PDB and AlphaFold DB v6 fetch)
  - **DNA & RNA** (smooth sugar-phosphate tubes, paired nucleobase slabs, H-bond rungs, and nucleobase coloring across B-DNA, left-handed Z-DNA, G-Quadruplex, 6-Helix DNA Nanopore, 3D DNA Triangle, 4-Way Holliday Junction, DNA Triple Helix, Yeast tRNA, Lysine & SAM Riboswitches, and Hammerhead Ribozyme)
  - **Mixed-Style Biomolecular Complexes** (per-chain, per-ligand, per-ion, and 4.5 A binding-pocket style mixing with one-click Mix Presets, docked ligand `.sdf`/`.mol2` overlay, and shareable `.molzoo.json` Scene Recipes)
- **6 Dedicated Pre-Rendered Molecular Zoos (72 Specimens):**
  - Opens directly into the **Small Molecules & Natural Products Zoo** in interactive 3D spherical **Orbit** constellation, with single-layer **Circle** grid layout, elastic spring entrances, live 3D WebGL2 mini-inspector per specimen, Reset view, and 4K publication poster export.
  - Switch instantaneously between **Small Mol** (16), **Proteins** (14), **DNA** (14), **RNA** (14), **Complexes** (14), and **All** (24), each pre-rendered and alpha-normalized for consistent visual scale.
- **47 Artistic & Sculptural Styles (8 Organized Groups) with Full Color Swatches Across All Modalities:**
  - **Classic:** Scientific (CPK / Ribbon), Surface
  - **Nature:** Forest Moss, Borneo Burn, Floral Vine, Coral Reef, Carved Wood
  - **Food:** Dim Sum, Spaghetti, Kompot
  - **Folk:** Slovak Folk, Cicmany
  - **Holidays:** Christmas, Halloween, Valentine, Easter
  - **Materials:** Plush Fur, Origami, Balloon, Gummy Bear, Silicone, Liquid Chrome, Glass, Frozen Ice, Crystal, Soap Bubble, Porcelain, Clay
  - **Playful:** Children Drawing, Cartoon (3D emoji faces), ASCII
  - **Artists:** Klimt, Van Gogh, Monet, Dali, Picasso, Hokusai, Sumi-e, da Vinci, Schiele, O'Keeffe, Matisse, Kandinsky, Mondrian, Pollock, Warhol, Basquiat
- **Strict Scientific & Publication Export Integrity:**
  - Atomic coordinates (`mol.coords`) are never mutated by any style, deformation, or art mode.
  - Supports `.cif` / `.mmcif`, `.cif.gz`, BinaryCIF (`.bcif`), `.pdb` / `.pdb.gz`, `.sdf` / `.mol` (V2000 & V3000), `.mol2`, `.xyz`, `.smi`, and `.molzoo.json` Scene Recipes.
  - Export publication figures directly for **Adobe Photoshop** (`.psd` with transparent & white layers), **Adobe Illustrator** (layered `.svg`), high-resolution **PNG** (up to 4K, white or transparent), `.sdf` / `.pdb` coordinates, and reproducible `.molzoo.json` recipes.

## Quick Start

Requires Node.js 20 or newer.

```sh
npm install
npm run dev        # Launch interactive app at http://localhost:5173
npm run build      # TypeScript check + production static bundle in dist/
npm test           # Unit & 3D scale calibration tests (Vitest)
npm run test:e2e   # Production bundle browser verification (Playwright)
npm run build:zoo  # Regenerate all 6 modality Zoos in public/zoo/
```

## Command Line (Humans & AI Agents)

The CLI drives headless Chromium (`npx playwright-core install chromium`) using the exact same WebGL2 renderer as the interactive Studio.

```sh
# Discover all 47 styles and all bundled small-molecule / biomolecular samples (machine-readable JSON)
node cli/molzoo.mjs styles --json
node cli/molzoo.mjs samples --json

# Inspect chains, ligands, binding pockets, and coordinate fingerprint of any structure
node cli/molzoo.mjs inspect --bio 1hsg
node cli/molzoo.mjs inspect --pdb 4OO8

# Render a small molecule or natural product
node cli/molzoo.mjs render --sample paclitaxel --style klimt --width 2400 --output taxol-klimt.png
node cli/molzoo.mjs render --pubchem caffeine --style glass --rep sticks --output caffeine-glass.png

# Render a protein, AlphaFold model, DNA, or RNA structure
node cli/molzoo.mjs render --bio 1tim --style dimsum --width 2048 --output tim-dimsum.png
node cli/molzoo.mjs render --alphafold P01308 --color-scheme plddt --output insulin-plddt.png
node cli/molzoo.mjs render --bio 1dcg --style hokusai --output zdna-hokusai.png
node cli/molzoo.mjs render --bio 2oeu --style slovakfolk --output ribozyme-folk.png

# Render a mixed-style biomolecular complex (prefix matching on ligands & pockets!)
node cli/molzoo.mjs render --bio 1hsg \
  --chain-style A=frosted,B=ceramic,MK1=gummy,POCKET=coral \
  --width 2400 --output hiv-protease-mix.png

# Isolate one biological copy in a multi-copy asymmetric unit (e.g. CRISPR-Cas9)
node cli/molzoo.mjs render --bio 4oo8 \
  --chain-style A=ceramic,B=glass,C=gummy \
  --hide D,E,F --frame A,B,C --output crispr-mix.png

# Render directly from a saved .molzoo.json Scene Recipe
node cli/molzoo.mjs render --recipe scene.molzoo.json --width 3072 --output figure.png
```

## Documentation & Automation API

See [docs/API.md](docs/API.md) for the complete reference covering:
- **Browser Automation API (`window.molzoo`)** for AI agents and scripts
- **CLI Reference (`cli/molzoo.mjs`)** with all flags and JSON outputs
- **URL Deep-Links** (`?zoo=dna`, `?bio=1hsg`, `?pdb=1TIM`, `?af=P04637`, `?sample=paclitaxel`)
- **Scene Recipe Schema (`.molzoo.json`)** for reproducible publication figures

## Credits & License

MolZoo was highly inspired by Martin Steinegger's **[MolArt](https://martin-steinegger.github.io/molart/)** ([martin-steinegger/molart](https://github.com/martin-steinegger/molart), MIT License). Thank you for creating such an inspiring foundation! See [LICENSE](LICENSE).
