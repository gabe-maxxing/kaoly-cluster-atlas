# Kaoly Cluster Atlas

An English, 20-second visualization of 48 shoulder-buddy designs. Each point represents a distinct design signal. Distances use shoulder-crop RGB changes at 96 and 48 px. Cluster membership uses both full feature vectors. The three-dimensional projection is for display.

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

Run `node tools/render.mjs --short` for the 18.2-second loop and review sheet. The outputs are `dist/Kaoly-GTM-signal-space-18s2.gif` and `dist/short-sheet.jpg`. Its 218 frames run on a 12 fps time grid with a slightly longer final hold to reach exactly 18.2 seconds. Add `--preview` to render only the two opening PNGs. Edit the layout and timing constants at the top of `web/scene-short.mjs`.

The short version follows banner B. Use square photo crops, one-pixel borders, Helvetica Neue, tabular figures and open space. Keep the camera and photos still. Dot motion consists of two eased moves, merging zero-distance repeats and sliding to their representative. Source positions from the first two MDS coordinates, repeat membership from the distance matrix, and representatives and counts from the fitted model.

The opening portrait introduces the tiny addition to Gabriel’s own profile photo. At 3.5 seconds the film cuts to three shoulder details, compares two avatar sizes, and shows the designs Gabriel would test with people. It closes on “Pixel distance isn’t taste.” Helvetica Neue Regular supplies U+2019 and equal-width digits. Its missing U+2192 glyph is drawn as a vector path aligned to the two text runs.

`tools/short-vectors.R` reads both sparse, signed RGB matrices from the original packet. It computes each scale's Euclidean distances through Gram matrices, normalizes by its median positive pair distance and averages the scales. Each distinct signal carries one vote in the exhaustive three-medoid fit. All 48 exports then receive their nearest medoid's label. The renderer uses these R results after checking every distance and assignment against Rust/Wasm. The two coordinate axes come from double-centering and eigendecomposition in R. The screen transform uses one pixels-per-unit scale for both axes.

The 2D embedding has relative distance error 0.379, computed as the Frobenius norm of the pair-distance residual divided by the norm of the original distance matrix. The medoid search uses the original matrix. During the merge, the total area of the dots representing each coincident group is conserved. The final columns are an arrangement by cluster membership.

The two axes show the first and second classical MDS coordinates. The highlighted rectangle is drawn again at eight times the linear scale, centered on the representative of the largest cluster. Both views use equal horizontal and vertical units. The orange lines show density contours for the 38 distinct projected positions. Base R estimates density with an isotropic Gaussian kernel whose bandwidth is the median distance to the third-nearest distinct position. The five contours are at 10%, 25%, 50%, 75% and 90% of peak density. Dot merging lasts 0.50 seconds. Reassignment to the display columns takes seven frames.

For the animation review, verify the encoded mark against #C45B20 within six units per RGB channel, identical shoulder crop windows and scale, frame count equal to duration times fps, a clean loop cut and a target below 3 MB. Report any size overrun and its cause. Include `dist/short-sheet.jpg` with timestamped frames of the opening, merge, slide, shortlist and ending.

### Atlas renderer

The C renderer keeps each chapter background in memory. The pixel scan and distance scan advance only when their column or row changes. Each frame key depends on its static scene, dynamic marks and a rasterizer fingerprint. The GIF cache key includes the ordered frame keys and encoding settings. Temporary files are renamed into place after their contents are ready. The output is 800 × 800 at 12 fps.

The hosted player gives immutable cache headers to content-addressed files and revalidates the HTML shell. The browser keeps the background SVG mounted between chapter changes and reuses motion markup on replay. The standalone HTML embeds every resource so it can play offline. The project uses no npm packages, external Rust crates or R packages.
