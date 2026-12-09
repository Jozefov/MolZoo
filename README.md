# MolArt (Small Molecules & Natural Products)

Artist-inspired 3D renderings of small molecules and natural products in the browser, adapted from [martin-steinegger/molart](https://github.com/martin-steinegger/molart) (MIT).

MolArt loads small-molecule structures from **PubChem**, **Natural Products** databases (curated natural-product gallery, ChEMBL Natural Products, NPAtlas, plus NCI Cactus 3D conformer generation), or local files (`.sdf`, `.mol`, `.mol2`, `.xyz`, `.pdb`), and renders them across **21 artist-inspired styles** — keeping atomic coordinates strictly immutable.

## 33 Sculptural, Tactile & Artistic Styles

- **12 Sculptural & Tactile Objects (non-ball-and-stick forms):**
  - **Gummy Bear** (translucent fruit-candy metaballs with backlit syrup glow, wet sugar-glaze highlights & flavor swatches)
  - **Silicone** (seamless soft-touch Apple elastomer cushions with powdery matte subsurface scatter & pastel swatches)
  - **Liquid Chrome** (coalescing mercury sculpture reflecting studio softboxes & chromatic rim dispersion)
  - **Balloon** (inflated Jeff Koons anodized mylar chambers with pinched seam crinkles)
  - **Crystal** (faceted hexagonal quartz spires with depth-peeled mineral refraction)
  - **Soap Bubble** (coalescing giant iridescent soap bubbles & thin gossamer ring films with thin-film rainbow optics)
  - **Coral** (irregular budding reef polyps with Voronoi sponge cavities & bone-ivory tips)
  - **Origami** (razor-creased folded Japanese washi paper rosettes & crane wings)
  - **Porcelain** (kiln-fired celadon jade glaze with crazing crackle & stoneware undertones)
  - **Clay** (hand-squished stop-motion plasticine lumps with sculpted fingerprint ridges)
  - **Carved Wood** (interlocking walnut, birch & charred driftwood totem slabs with 3D annual rings)
  - **Velvet Fuzz** (bioluminescent plush moss clusters with inverted-Fresnel neon microfiber halos)
- **Classic Artists (15) with Bold Abstract Art Mode:** Egon Schiele, Pablo Picasso, Gustav Klimt, Vincent van Gogh, Salvador Dalí, Claude Monet, Katsushika Hokusai, Georgia O'Keeffe, Andy Warhol, Jackson Pollock, Wassily Kandinsky, Henri Matisse, Piet Mondrian, Leonardo da Vinci, and Sumi-e ink.
- **Scientific & Material (6):** Scientific (CPK pastel-on-paper), Glass (dichroic blown glass — melts into continuous Murano glass in Art mode), Frosted, Surface, Cartoon, and ASCII.

## Small-Molecule Features

- **PubChem Lookup:** Fetch 3D conformers directly by compound name (`caffeine`, `curcumin`, `paclitaxel`), PubChem CID (`2519`), InChIKey, or SMILES — with automatic NCI Cactus 3D conformer fallback and 2D fallback when no precomputed 3D conformer exists.
- **Natural Products Gallery & Search:** 15 bundled real 3D natural-product SDFs (*Paclitaxel / Taxol*, *Artemisinin*, *Strychnine*, *Morphine*, *Quinine*, *Penicillin G*, *Erythromycin*, *Heme b*, *Colchicine*, *EGCG*, *Curcumin*, *Capsaicin*, *Psilocybin*, *Resveratrol*, *Caffeine*) plus live natural-product search (ChEMBL Natural Products, NPAtlas, PubChem) with biosynthetic class & organism metadata.
- **Universal Form × Style Matrix:** Combine ANY of the 33 styles with ANY 3D form right in the dock — **Auto** (each style's signature geometry), **Flow** (unbroken Catmull-Rom calligraphic ribbons with zero atom/bond seams), **Blob** (one unified organic metaball sculpture), **Ball & Stick**, **Sticks**, or **Spacefill** — plus toggle hydrogens (`H`).
- **Science | Art Mode:** Science mode keeps faithful molecular geometry; Art mode (opt-in, clearly labelled) reshapes rings into sculpted medallions, discs, or cubist planes without ever mutating coordinates.
- **Multi-Component Support:** Per-component styling for salts, co-crystals, and host-guest complexes.
- **Lighting & Export:** 4-light draggable sun pad with cast shadows, same-view 21-style comparison gallery, and PNG export up to 4K (opaque white or transparent background).

## Run

Requires Node 20 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + static build in dist/
npm test           # unit tests (parsers, ring perception, geometry, immutability)
```

## Command Line

Renders with headless Chromium (`npx playwright-core install chromium`) using the same WebGL2 renderer as the interactive app:

```sh
node cli/molart.mjs render public/samples/paclitaxel.sdf --style klimt --width 2400 --output taxol-klimt.png
node cli/molart.mjs render --pubchem caffeine --style glass --rep sticks --output caffeine-glass.png
node cli/molart.mjs render --np artemisinin --style vangogh --art --output artemisinin-vangogh.png
node cli/molart.mjs gallery public/samples/strychnine.sdf --size 1024 --output-dir outputs/
node cli/molart.mjs styles
```

## Credits & License

Adapted from [martin-steinegger/molart](https://github.com/martin-steinegger/molart) by Martin Steinegger (MIT License). See [LICENSE](LICENSE).
