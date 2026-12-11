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

The C renderer keeps each chapter background in memory. The pixel scan and distance scan advance only when their column or row changes. Each frame key depends on its static scene, dynamic marks and a rasterizer fingerprint. The GIF cache key includes the ordered frame keys and encoding settings. Temporary files are renamed into place after their contents are ready. The output is 800 × 800 at 12 fps.

The hosted player gives immutable cache headers to content-addressed files and revalidates the HTML shell. The browser keeps the background SVG mounted between chapter changes and reuses motion markup on replay. The standalone HTML embeds every resource so it can play offline. The project uses no npm packages, external Rust crates or R packages.
