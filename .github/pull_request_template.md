## What changed

## How it was checked

- [ ] `cmake --build` and `ctest` pass
- [ ] `./build/framebudget traces --input data/frames.json` matches `docs/validation.md`
- [ ] `node tools/verify-web.mjs` passes
- [ ] The page still says the browser view is JavaScript, not WebAssembly

## Data

If a trace or a scored count changed, update `docs/data-sources.md` and `docs/validation.md` from a fresh extract. Do not paste numbers that the command did not print.
