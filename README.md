# Kaoly Cluster Atlas

I made 48 versions of a little orange figure for my profile photo. This study compares how they look in 96 px and 48 px avatars, then picks three real designs to put in front of people.

![The three-dimensional shoulder study, from the original profile photo to three representative designs](media/kaoly-shoulder-study.gif)

The film above is 21.84 seconds long. The interactive player below explores the same data in a separate 20-second walkthrough.

## Run locally

Run these commands from this directory. The checked-in WebAssembly binary and projection let you build the player using Node.js alone.

```sh
node tools/site.mjs
node tools/serve.mjs
```

Open `web/index.html` directly to play offline, including from a fresh checkout. The build also writes the same self-contained player to `dist/Kaoly-Cluster-Atlas.html`. The server address opens the hosted version with content-addressed asset URLs. Edit the HTML shell in `tools/player-template.html` and run `node tools/site.mjs` to refresh all three entry points.

## Reproduce the analysis and GIF

The analysis uses Rust, base R and SQLite. The renderer uses Node.js, a C compiler, pkg-config, Fontconfig, librsvg, Cairo and FFmpeg. Use a Rust toolchain with the wasm32-unknown-unknown target installed.

```sh
cargo build --offline --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/kaoly_cluster_atlas.wasm web/atlas.wasm
node tools/data.mjs
node tools/render.mjs
node tools/render.mjs
node tools/site.mjs
node tools/check-cache.mjs
```

Rust computes pairwise Euclidean distances at each resolution, divides by that resolution's median positive pair distance, and averages the two. The medoid search uses 38 unique signals with equal weight. Counts then assign all 48 original exports to their closest medoid. Base R computes classical MDS with an explicit Jacobi eigensolver. SQLite independently checks the best of 8,436 triples on the Rust distance matrix. The resulting cluster counts are 42, 1 and 5. Cluster size measures how these exports distribute across the design space. The study contains no visitor or click observations.

## Rendering and caching

### GTM profile-photo study

Run `node tools/render.mjs --short` for the 21.84-second loop, `dist/Kaoly-GTM-shoulder-space.gif`, and the review sheet, `dist/short-sheet.jpg`. Add `--preview` for the first frame. The loop contains 262 frames on a 12 fps grid. GIF frame delays use centiseconds and the final hold absorbs rounding.

The film opens on Gabriel and his GTM question. Three same-scale shoulder crops introduce the experiment. A fixed three-dimensional MDS view explains the shortlist, then the actual chosen photograph and a detail of its shoulder close the loop. The two dot moves each take 0.25 seconds.

`tools/short-vectors.R` reconstructs the signed RGB vectors at both avatar sizes. It computes pair distances through Gram matrices, normalizes by the median positive pair distance at each size and averages the scales. Each distinct signal carries one vote in the exhaustive three-medoid search. All original exports receive their nearest medoid's label. The renderer uses the R results after checking every distance and assignment against Rust/Wasm. SQLite independently searches the Rust distance matrix when running `tools/data.mjs`.

R double-centers the squared distances and computes the three leading eigenpairs for the map. All three coordinates are checked against the reference Jacobi projection. `web/space-3d.mjs` uses one fixed orthographic camera for the grid, ticks and points. Group hues identify the same medoids in the cloud and in the shortlist. Rings mark medoids, dashed stems project them onto the floor, and edges link up to two nearest distinct designs in the same full-distance cluster. The orange floor contours show the density of distinct designs in the first two MDS dimensions. After merging, marker area is proportional to the number of underlying exports.

For the animation review, verify the encoded mark against #C45B20 within six units per RGB channel, identical shoulder crop windows and scale, frame count equal to duration times fps, a clean loop cut and a target below 3 MB. Report any size overrun and its cause. Include `dist/short-sheet.jpg` with timestamped frames of the opening, merge, slide, shortlist and ending.

### Atlas renderer

The C renderer keeps each chapter background in memory. The pixel scan and distance scan advance only when their column or row changes. Each frame key depends on its static scene, dynamic marks and a rasterizer fingerprint. The GIF cache key includes the ordered frame keys and encoding settings. Temporary files are renamed into place after their contents are ready. The output is 800 × 800 at 12 fps.

The hosted player gives immutable cache headers to content-addressed files and revalidates the HTML shell. The browser keeps the background SVG mounted between chapter changes and reuses motion markup on replay. The standalone HTML embeds every resource so it can play offline. The project uses no npm packages, external Rust crates or R packages.
