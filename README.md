# MolArt (Small Molecules & Natural Products)

Artist-inspired 3D renderings of small molecules and natural products in the browser, adapted from [martin-steinegger/molart](https://github.com/martin-steinegger/molart) (MIT).

MolArt loads small-molecule structures from **PubChem**, **Natural Products** databases (20 bundled 3D natural products + ChEMBL Natural Products, NPAtlas, and NCI Cactus 3D conformer generation), or local files (`.sdf`/`.mol` V2000 & V3000, `.mol2`, `.cif`/`.mmcif` Cartesian & fractional, `.xyz` incl. QM atomic numbers & trajectories, `.pdb`, `.smi`), exports high-res PNGs (up to 4K) and `.sdf` structures, and renders across **35 artist-inspired & 3D sculptural styles** — keeping atomic coordinates strictly immutable.

## 35 Sculptural 3D Worlds, Tactile & Artistic Styles

- **14 Sculptural 3D Worlds & Tactile Objects (real appended 3D micro-architecture, not flat wallpaper):**
  - **Plush Fur** (18,500+ Cinema4D-grade hair-thin curved 3D velvet fibers radiating off sinuous molecular tubes with Kajiya-Kay sheen & backlit halos)
  - **Forest Moss** (overgrown floating botanical ruin: weathered stone beams blanketed in 19,500+ 3D grass & moss blades, splintered deadwood stumps, red-cap mushrooms, pink heather flowers & 3 multi-species 3D butterflies: Blue Morpho, Sunset Monarch & Orchid Swallowtail)
  - **Floral Vine** (slender twisting botanical stems wrapped in curved 3D pointed leaves and multi-layered blooming 3D roses with coiled crimson hearts)
  - **Coral Reef** (living marine ecosystem: 3D-sculpted brain-coral ridges, branching staghorn coral with rounded ivory buds, ruffled plating shelves, clustered hollow polyp chimneys, blooming sea anemones & swimming 3D Nemo clownfish)
  - **Origami** (watertight folded Japanese *kami* paper sculpture: continuous V-pleated ribbons, pinwheel ring rosettes & swept crane wings with crisp white undersides)
  - **Carved Wood** (gnarled 3D driftwood & bonsai timber: deeply furrowed bark limbs, protruding forked twigs & splinters, exposed saw-cut log rings, curling blond wood shavings & woody bracket fungi)
  - **Balloon** (continuous Jeff Koons twisted sausage chambers with pinched twist-knots, radiating 3D latex pleats & tied balloon tails)
  - **Gummy Bear** (translucent fruit-candy metaballs with backlit syrup glow, wet sugar-glaze highlights & flavor swatches)
  - **Silicone** (seamless soft-touch Apple elastomer cushions with powdery matte subsurface scatter & pastel swatches)
  - **Liquid Chrome** (coalescing mercury sculpture reflecting studio softboxes & chromatic rim dispersion)
  - **Crystal** (faceted hexagonal quartz spires with depth-peeled mineral refraction)
  - **Soap Bubble** (coalescing giant iridescent soap bubbles & thin gossamer ring films with thin-film rainbow optics)
  - **Porcelain** (kiln-fired celadon jade glaze with crazing crackle & stoneware undertones)
  - **Clay** (hand-squished stop-motion plasticine lumps with sculpted fingerprint ridges)
- **Classic Artists (15) — 3D Fine-Art Installations in `Auto` Mode:**
  - **Dalí** (draped 3D melting pocket watches with Roman dials & bent hands, molten drips & wooden Y-crutches), **Van Gogh** (hundreds of 3D thick-oil Starry Night impasto slabs & swirling golden star halos), **Hokusai** (curling 3D Great Wave ocean crests bursting into jagged white foam claws & Edo seal), **Klimt** (floating 3D hammered gold-leaf & jewel mosaic tiles, golden spiral filigree & peacock eyes), **Monet** (600+ floating Impressionist paint flecks & blooming 3D Giverny water-lilies), **Picasso** (exploded 3D cubist canvas & vintage newspaper collage planes + black guitar strings), **Sumi-e** (flying-white dry-brush ink wisps, calligraphic bamboo leaves & vermilion hanko seal), **Kandinsky** (orbiting 3D Bauhaus rings, primary orbs & intersecting black vectors), **Pollock** (flung action-painting enamel skeins & droplets), plus **Egon Schiele**, **Georgia O'Keeffe**, **Andy Warhol**, **Henri Matisse**, **Piet Mondrian**, and **Leonardo da Vinci**.
  - Switch the bottom Form dock to **Flow**, **Blob**, **Ball & Stick**, **Sticks**, or **Spacefill** at any time to remix any artist onto a clean molecular form!
- **Scientific & Material (6):** Scientific (CPK pastel-on-paper), Glass (dichroic blown glass — melts into continuous Murano glass in Art mode), Frosted, Surface, Cartoon, and ASCII.

## Small-Molecule Features

- **PubChem Lookup:** Fetch 3D conformers directly by compound name (`caffeine`, `curcumin`, `paclitaxel`), PubChem CID (`2519`), InChIKey, or SMILES — with automatic NCI Cactus 3D conformer fallback and 2D fallback when no precomputed 3D conformer exists.
- **Natural Products Gallery & Search:** 15 bundled real 3D natural-product SDFs (*Paclitaxel / Taxol*, *Artemisinin*, *Strychnine*, *Morphine*, *Quinine*, *Penicillin G*, *Erythromycin*, *Heme b*, *Colchicine*, *EGCG*, *Curcumin*, *Capsaicin*, *Psilocybin*, *Resveratrol*, *Caffeine*) plus live natural-product search (ChEMBL Natural Products, NPAtlas, PubChem) with biosynthetic class & organism metadata.
- **Universal Form × Style Matrix:** Combine ANY of the 35 styles with ANY 3D form right in the dock — **Auto** (each style's signature geometry), **Flow** (unbroken Catmull-Rom calligraphic ribbons with zero atom/bond seams), **Blob** (one unified organic metaball sculpture), **Ball & Stick**, **Sticks**, or **Spacefill** — plus toggle hydrogens (`H`).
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
