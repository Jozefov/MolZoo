# MolZoo API, CLI & Scene Recipe Reference

MolZoo exposes four clean interfaces designed for both interactive human workflows and automated AI agent pipelines:

1. **CLI (`cli/molzoo.mjs`)** for headless WebGL2 rendering, inspection, and batch figure generation.
2. **Browser JavaScript API (`window.molzoo`)** for scripting, Playwright automation, and agent control (with `window.molart` preserved as a compatibility alias).
3. **URL Deep-Links** for instant bookmarkable views into any Zoo or Studio scene.
4. **Scene Recipes (`.molzoo.json`)** for reproducible multi-chain biomolecular figures.

---

## 1. Command-Line Interface (`cli/molzoo.mjs`)

### Subcommands

| Command | Purpose |
| :--- | :--- |
| `molzoo styles [--json]` | List all 47 styles (`id`, `label`, `group`, `deformable`, `hasPalette`, `hasArt`, `technique`). |
| `molzoo samples [--json]` | List all bundled small-molecule (`--sample`) and biomolecular (`--bio`) examples with their mix presets. |
| `molzoo inspect <source> [--assembly]` | Print JSON metadata (modality, formula, heavy atoms, entities, chains, ligands, pockets, coordinate fingerprint). |
| `molzoo render <source> [flags]` | Render a PNG (up to 4K+) and print JSON metadata including output path, entity count, fingerprint, and camera. |
| `molzoo gallery <source> [flags]` | Render the same camera viewpoint across multiple styles into `--output-dir`. |

### Structure Sources (`<source>`)

Provide exactly one source:
- `<file>`: Local `.sdf`, `.mol`, `.mol2`, `.xyz`, `.pdb`, `.pdb.gz`, `.cif`, `.mmcif`, `.cif.gz`, or `.bcif` file.
- `--sample <id>`: Bundled 3D small molecule (e.g., `paclitaxel`, `artemisinin`, `vitamin-b12`, `rapamycin`, `okadaic-acid`, `t2-mycotoxin`).
- `--bio <id>`: Bundled real 3D biomolecule (e.g., `1tim`, `1ubq`, `1ema`, `af-p53`, `1bna`, `1dcg`, `1kf1`, `1ehz`, `2gis`, `2oeu`, `1hsg`, `1zaa`, `7e23`, `5t35`, `4oo8`, `4hhb`).
- `--pdb <4char>` `[--assembly]`: Live fetch from RCSB PDB (with optional biological assembly).
- `--alphafold <uniprot>`: Live fetch from AlphaFold DB v6 (automatically populates per-residue pLDDT confidence).
- `--pubchem <query>`: Live lookup by compound name, PubChem CID, InChIKey, or SMILES.
- `--np <query>`: Live lookup across natural-product sources (ChEMBL, NPAtlas, PubChem).
- `--recipe <file.molzoo.json>`: Load a full saved MolZoo Scene Recipe (structure, styles, per-chain overrides, and camera).

### Render Flags

| Flag | Values / Example | Description |
| :--- | :--- | :--- |
| `--style <id>` | `normal`, `gummy`, `ceramic`, `frosted`, `hokusai`, `dimsum`, ... | Base artistic style for the structure. |
| `--rep <mode>` | `auto`, `ribbon`, `surface`, `flow`, `blob`, `ball-stick`, `sticks`, `spacefill` | 3D molecular form (`ribbon`/`surface` for macromolecules; `blob`/`spacefill` for small molecules). |
| `--color-scheme <cs>` | `style`, `ss`, `chain`, `plddt`, `hydrophobicity`, `rainbow`, `base` | Macromolecular coloring mode. |
| `--chain-style <list>` | `A=frosted,B=ceramic,MK1=gummy,POCKET=coral` | Per-entity style overrides. Supports exact entity IDs or prefixes (`MK1`, `POCKET`, `759`, chain `A`). |
| `--hide <ids>` | `D,E,F` | Hide entities by ID or prefix (useful for multi-copy asymmetric units). |
| `--frame <ids>` | `A,B,C` | Center and frame camera cleanly onto the listed entity IDs. |
| `--mix <id\|auto>` | `auto` or a preset ID from `samples --json` | Apply a curated multi-style mix preset or automatic contrasting material mix. |
| `--colors '#a,#b'` | `'#5cc8e8,#4a6cf0'` | Two-color palette override for palette-enabled styles (`glass`, `gummy`, `silicone`, `soap`, `velvet`). |
| `--art` | boolean flag | Enable expressive Art Mode (display mesh only; coordinates remain immutable). |
| `--deform <0..1>` | `0.5` | Artistic deformation intensity on deformable styles (e.g. `dali`). |
| `--hydrogens` | boolean flag | Show explicit hydrogens (small molecules). |
| `--seed <n>` | `42` | Deterministic procedural seed. |
| `--camera <file.json>` | `cam.json` | Apply saved camera JSON (`{ position, target, up }`). |
| `--width <px>` / `--height <px>` | `2400` | Output image dimensions in pixels. |
| `--transparent` | boolean flag | Render transparent PNG background (alpha channel). |
| `--output <path>` | `out.png` | Output PNG path. |

---

## 2. Browser Automation API (`window.molzoo`)

When running MolZoo in a browser or Playwright session, `window.molzoo` exposes the full application state and renderer controls (`window.molart` is kept as an alias).

### Discovery & Inspection

- `window.molzoo.version`: Renderer version string.
- `window.molzoo.ready()`: Returns `true` once a structure is loaded.
- `window.molzoo.styles()`: Returns array of `{ id, label, group, deformable, hasPalette, hasArt, technique }`.
- `window.molzoo.samples()`: Returns `{ smallMolecules: [...], bio: [...] }` with all bundled specimens and complex mix presets.
- `window.molzoo.info()`: Returns active structure summary (`id`, `formula`, `molecularWeight`, `atoms`, `heavyAtoms`, `bonds`, `rings`, `components`, `modality`, `entities`, `fingerprint`, `notes`).
- `window.molzoo.entities()`: Returns live per-entity state (`{ id, kind, chainId, label, residues, heavyAtoms, visible, style, colorScheme }[]`).
- `window.molzoo.fingerprint()`: Returns deterministic SHA-style coordinate fingerprint proving coordinates were never mutated.

### Loading Structures

- `await window.molzoo.loadSample(id)`: Load bundled small molecule (`'paclitaxel'`, `'artemisinin'`, etc.).
- `await window.molzoo.loadBioSample(id)`: Load bundled biomolecule (`'1tim'`, `'1bna'`, `'1dcg'`, `'1ehz'`, `'2oeu'`, `'1hsg'`, `'4oo8'`, `'af-p53'`, etc.).
- `await window.molzoo.loadText(text, fileName)`: Parse and mount raw structure text (`.sdf`, `.mol`, `.mol2`, `.xyz`, `.pdb`, `.cif`).
- `await window.molzoo.fetchPubChem(query)`: Fetch 3D conformer from PubChem by name, CID, InChIKey, or SMILES.
- `await window.molzoo.fetchNaturalProduct(query)`: Search natural products and fetch 3D coordinates.
- `await window.molzoo.fetchRCSB(pdbId, bioAssembly = false)`: Fetch mmCIF from RCSB PDB.
- `await window.molzoo.fetchAlphaFold(uniprotId)`: Fetch AlphaFold DB v6 structure with pLDDT confidence.
- `await window.molzoo.switchModality(mod)`: Switch active Studio modality (`'small-molecule' | 'protein' | 'nucleic' | 'complex'`).

### Styling, Mixing & Scene Recipes

- `window.molzoo.setStyle(styleId)`: Set global style.
- `window.molzoo.setRepresentation(rep)`: Set representation (`'auto' | 'ribbon' | 'surface' | 'flow' | 'blob' | 'ball-stick' | 'sticks' | 'spacefill'`).
- `window.molzoo.setColorScheme(scheme)`: Set macromolecule color scheme (`'style' | 'ss' | 'chain' | 'plddt' | 'hydrophobicity' | 'rainbow' | 'base'`).
- `window.molzoo.setEntityStyle(entityIdOrPrefix, styleId, opts?)`: Style or hide one or more entities by exact ID or prefix (`'A'`, `'MK1'`, `'POCKET'`, `'759'`). `opts`: `{ visible?, rep?, colorScheme?, colors? }`. Returns matched entity IDs.
- `window.molzoo.applyMixPreset(presetIdOrIndex)`: Apply a curated complex mix preset on the active biomolecule.
- `window.molzoo.autoMixComplex()`: Automatically assign contrasting tactile materials to each chain, ligand, pocket, and ion.
- `window.molzoo.setColors(hexA, hexB)` / `setColors(null)`: Set or reset palette colors.
- `window.molzoo.setArtMode(on)`, `setDeform(0..1)`, `setSeed(n)`, `setShowHydrogens(on)`, `setFaces(on)`, `setAsciiAmount(0..1)`.
- `window.molzoo.setLights(lights | null)`: Configure up to 4 directional sunlights (`{ x, y, color }[]`).
- `window.molzoo.exportRecipe()`: Return a `.molzoo.json` Scene Recipe object.
- `await window.molzoo.applyRecipe(recipeOrJsonString)`: Restore a Scene Recipe completely.

### Camera & Rendering

- `window.molzoo.getCamera()` / `setCamera({ position, target, up })` / `resetCamera()`
- `window.molzoo.frameComponents(entityIds)`: Frame camera tightly around specific chains/entities.
- `await window.molzoo.exportPNGBase64(width, height, { transparent?: boolean })`: Render high-resolution PNG and return base64.
- `window.molzoo.exportStats(width, height, transparent?)`: Fast pixel diagnostics (`corners`, `minAlpha`, `nonWhiteFraction`, `hash`).

### Molecular Zoo Controls

- `await window.molzoo.openZoo(zooKey?)`: Open the interactive Zoo (`'all' | 'small-molecule' | 'protein' | 'dna' | 'rna' | 'complex'`).
- `await window.molzoo.switchZoo(zooKey)`: Switch to another modality Zoo deck instantaneously.
- `window.molzoo.closeZoo()`: Return to the 3D Studio.
- `window.molzoo.setZooLayout('orbit' | 'circle')`: Toggle between 3D spherical Orbit and single-layer Circle grid.
- `window.molzoo.setZooLabels(on)`: Toggle specimen captions.
- `window.molzoo.zooInfo()`: Return `{ open, activeZoo, count, items }`.

---

## 3. URL Deep-Links

| URL Query | Result |
| :--- | :--- |
| `/` | Opens the Small Molecules & Natural Products Zoo (`small-molecule`, 16 specimens) in Orbit mode. |
| `/?zoo=all` | Opens the Multi-Modality Zoo (`all`, 24 specimens) in Orbit mode. |
| `/?zoo=protein` | Opens the dedicated Proteins Zoo (14 specimens). |
| `/?zoo=dna&layout=circle` | Opens the DNA Zoo (14 specimens) in single-layer Circle grid layout. |
| `/?zoo=rna` | Opens the RNA Zoo (14 specimens). |
| `/?zoo=complex` | Opens the Biomolecular Complexes Zoo (14 specimens). |
| `/?zoo=small-molecule` | Opens the Small Molecules & Natural Products Zoo (16 specimens). |
| `/?studio=1&sample=paclitaxel&style=klimt` | Opens directly in Studio with Paclitaxel in Klimt style. |
| `/?bio=1hsg&style=frosted` | Opens HIV-1 Protease + Indinavir directly in Studio. |
| `/?pdb=1TIM&assembly=1&style=ceramic` | Fetches 1TIM biological assembly live from RCSB PDB. |
| `/?af=P01308&scheme=plddt` | Fetches Human Insulin from AlphaFold DB colored by pLDDT. |
| `/?pubchem=artemisinin&style=spaghetti` | Fetches Artemisinin from PubChem in Spaghetti style. |

---

## 4. Scene Recipe Format (`.molzoo.json`)

Scene recipes capture the exact structure source, global rendering parameters, per-entity overrides, and camera pose in a compact portable JSON file. Drop any `.molzoo.json` (or legacy `.molart.json`) onto the Studio canvas or pass it via `molzoo render --recipe file.molzoo.json`.

```json
{
  "format": "molzoo-scene",
  "version": 1,
  "name": "HIV-1 Protease + Indinavir",
  "modality": "complex",
  "source": { "bioSampleId": "1hsg", "pdbId": "1HSG" },
  "global": {
    "style": "normal",
    "representation": "auto",
    "colorScheme": "style",
    "artMode": false,
    "showHydrogens": false,
    "seed": 7,
    "deform": 0
  },
  "entities": {
    "A": { "style": "frosted", "visible": true },
    "B": { "style": "ceramic", "visible": true },
    "MK1_B_902": { "style": "gummy", "visible": true },
    "POCKET_MK1_B_902": { "style": "coral", "visible": true }
  },
  "camera": {
    "position": [0, 0, 58],
    "target": [0, 0, 0],
    "up": [0, 1, 0]
  }
}
```
