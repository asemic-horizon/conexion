# Conexion

A workbench for formal concept analysis that runs in the browser: a rebuild of Serhiy Yevtushenko's [Concept Explorer](https://conexp.sourceforge.net/) (ConExp). Type or import a table of objects × attributes; get its concept lattice, implication base, association rules, and an attribute exploration dialogue. No server, no install.

## Run

    npm run build        # writes dist/, no dependencies
    open dist/index.html

`dist/conexion.html` is the workbench alone in one file, usable offline.

## Layout

| Path | What it is |
| --- | --- |
| `src/engine.js` | Contexts, concepts, lattices, implications, rules, layouts, file formats, scaling. No DOM: runs in the page, in workers and in Node |
| `src/app.html`, `src/app.js` | The workbench |
| `src/home.html`, `src/references.json` | The homepage. Its lattice is computed from `references.json`, so adding a work there redraws it |
| `src/examples.json` | Bundled contexts |
| `build.mjs` | Inlines the above; nothing is minified |

## Test

    npm test             # engine against test/oracle.json
    npm run test:ui      # needs Python with playwright

`oracle.json` comes from `test/gen_oracle.py`: lattices from PyPI `concepts`, and stem bases, stability and arrow relations by brute force on contexts small enough to enumerate. `CONEXP_NG=/path/to/conexp-ng npm test` also reads that project's example files, which are GPL and so not copied here.

## Deploy

`.github/workflows/pages.yml` tests, builds and deploys every push to `main`. Once per repository: **Settings → Pages → Source → GitHub Actions**.

## Known limits

- Options → "Hide empty top and bottom" affects the drawing and its SVG, PNG and TikZ exports only. Counts, rules and `.cex` files keep both concepts.
- Diagrams stop at 1,200 concepts; above that the app offers an iceberg lattice.
- The implication base uses plain NextClosure, exponential in the worst case. Wide contexts are slow.
- `.cex` files round-trip here and conexp-ng's examples load, but output has not been opened in the Java ConExp 1.3.
- `.cxt` export leaves the title line blank, because PyPI `concepts` rejects a filled one.

## Licence

MIT. Concept enumeration, examples and fixtures derive from [concepts](https://github.com/xflr6/concepts) by Sebastian Bank, MIT. No code comes from ConExp or ConExp-NG.
