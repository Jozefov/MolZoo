# MolArt

Artist-inspired 3D biomolecular visualization in the browser and on the command line, adapted and expanded from [martin-steinegger/molart](https://github.com/martin-steinegger/molart) (MIT).

MolArt renders **Small Molecules & Natural Products**, **Proteins & Enzymes**, **DNA & RNA**, and **Mixed-Style Biomolecular Complexes** across **43 artistic, sculptural, folk, food, and scientific styles** using a single WebGL2 engine, while keeping atomic coordinates strictly immutable.

## Highlights

- **4 Biomolecular Modalities with Color-Coded Navigation:**
  - **Small Molecules & Natural Products** (20 bundled 3D natural products + live PubChem, ChEMBL, NPAtlas, and NCI Cactus 3D conformer lookup)
  - **Proteins & Enzymes** (Richardson ribbons, beta-sheet arrowheads, DSSP secondary structure, adaptive Gaussian surfaces, AlphaFold pLDDT confidence, plus live RCSB PDB and AlphaFold DB v6 fetch)
  - **DNA & RNA** (smooth sugar-phosphate tubes, paired nucleobase slabs, H-bond rungs, and nucleobase coloring across B-DNA, left-handed Z-DNA, G-Quadruplex, tRNA, SAM Riboswitch, and Hammerhead Ribozyme)
  - **Mixed-Style Biomolecular Complexes** (per-chain, per-ligand, per-ion, and 4.5 A binding-pocket style mixing with one-click Mix Presets, docked ligand `.sdf`/`.mol2` overlay, and shareable `.molart.json` Scene Recipes)
- **6 Dedicated Pre-Rendered Molecular Zoos:**
  - Interactive 3D spherical **Orbit** constellation and single-layer **Circle** circular grid with elastic spring entrances, live 3D WebGL2 mini-inspector per specimen, and 4K publication poster export.
  - Switch instantaneously between **All** (24), **Small Mol** (16), **Proteins** (12), **DNA** (10), **RNA** (10), and **Complexes** (12), each pre-rendered and alpha-normalized for consistent visual scale.
- **43 Artistic & Sculptural Styles (6 Organized Groups):**
  - **Scientific:** Scientific (CPK / Ribbon), Glass, Frosted Ice, Surface
  - **Materials:** Gummy Bear, Silicone, Liquid Chrome, Crystal, Soap Bubble, Porcelain, Clay, Origami, Balloon
  - **Nature:** Plush Fur, Forest Moss, Floral Vine, Coral Reef, Carved Wood, Borneo Burn
  - **Food:** Dim Sum, Kompot, Spaghetti
  - **Folk:** Slovak Folk, Cicmany
  - **Artists:** Van Gogh, Monet, Klimt, Hokusai, Sumi-e, Dali, Picasso, Kandinsky, Pollock, Schiele, O'Keeffe, Warhol, Matisse, Mondrian, Da Vinci, Basquiat
  - **Playful:** Cartoon (3D emoji faces), Children Drawing, ASCII
- **Strict Scientific & Coordinate Integrity:**
  - Atomic coordinates (`mol.coords`) are never mutated by any style, deformation, or art mode.
  - Supports `.cif` / `.mmcif`, `.cif.gz`, BinaryCIF (`.bcif`), `.pdb` / `.pdb.gz`, `.sdf` / `.mol` (V2000 & V3000), `.mol2`, `.xyz`, `.smi`, and `.molart.json` Scene Recipes.
  - Export full-resolution PNGs (up to 4K, white or transparent), `.sdf` / `.pdb` coordinates, and reproducible `.molart.json` recipes.

## Quick Start

Requires Node.js 20 or newer.

```sh
npm install
npm run dev        # Launch interactive app at http://localhost:5173
npm run build      # TypeScript check + production static bundle in dist/
npm test           # Unit & 3D scale calibration tests (Vitest)
npm run build:zoo  # Regenerate all 6 modality Zoos in public/zoo/
```

## Command Line (Humans & AI Agents)

The CLI drives headless Chromium (`npx playwright-core install chromium`) using the exact same WebGL2 renderer as the interactive Studio.

```sh
# Discover all 43 styles and all bundled small-molecule / biomolecular samples (machine-readable JSON)
node cli/molart.mjs styles --json
node cli/molart.mjs samples --json

# Inspect chains, ligands, binding pockets, and coordinate fingerprint of any structure
node cli/molart.mjs inspect --bio 1hsg
node cli/molart.mjs inspect --pdb 4OO8

# Render a small molecule or natural product
node cli/molart.mjs render --sample paclitaxel --style klimt --width 2400 --output taxol-klimt.png
node cli/molart.mjs render --pubchem caffeine --style glass --rep sticks --output caffeine-glass.png

# Render a protein, AlphaFold model, DNA, or RNA structure
node cli/molart.mjs render --bio 1tim --style dimsum --width 2048 --output tim-dimsum.png
node cli/molart.mjs render --alphafold P01308 --color-scheme plddt --output insulin-plddt.png
node cli/molart.mjs render --bio 1dcg --style hokusai --output zdna-hokusai.png
node cli/molart.mjs render --bio 2oeu --style slovakfolk --output ribozyme-folk.png

# Render a mixed-style biomolecular complex (prefix matching on ligands & pockets!)
node cli/molart.mjs render --bio 1hsg \
  --chain-style A=frosted,B=ceramic,MK1=gummy,POCKET=coral \
  --width 2400 --output hiv-protease-mix.png

# Isolate one biological copy in a multi-copy asymmetric unit (e.g. CRISPR-Cas9)
node cli/molart.mjs render --bio 4oo8 \
  --chain-style A=ceramic,B=glass,C=gummy \
  --hide D,E,F --frame A,B,C --output crispr-mix.png

# Render directly from a saved .molart.json Scene Recipe
node cli/molart.mjs render --recipe scene.molart.json --width 3072 --output figure.png
```

## Documentation & Automation API

See [docs/API.md](docs/API.md) for the complete reference covering:
- **Browser Automation API (`window.molart`)** for AI agents and scripts
- **CLI Reference (`cli/molart.mjs`)** with all flags and JSON outputs
- **URL Deep-Links** (`?zoo=dna`, `?bio=1hsg`, `?pdb=1TIM`, `?af=P04637`, `?sample=paclitaxel`)
- **Scene Recipe Schema (`.molart.json`)** for reproducible publication figures

## Credits & License

Adapted and expanded from [martin-steinegger/molart](https://github.com/martin-steinegger/molart) by Martin Steinegger (MIT License). See [LICENSE](LICENSE).
