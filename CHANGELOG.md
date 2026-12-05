# Changelog

## 0.2.0

- The public demo scores real Perfetto Chrome traces instead of a staged clip. `framebudget traces` reads `data/frames.json`.
- Three Apache-2.0 test traces: a bramble scroll, a flame scroll, and an oriole rendering trace. Sources, checksums, and row counts are in `docs/data-sources.md`.
- On the bramble trace, 265 touch-move latencies all finish within 7.170 ms, 84 of 248 gesture-scroll updates pass 16.666 ms, and all 7 fling updates take 45.809–47.876 ms.
- The GitHub Pages view is JavaScript. It is not WebAssembly. CI builds the C++ program and prints the trace table.
- The synthetic fixture sampler remains available as `compare --dataset staged` and is labeled as a fixture.

## 0.1.0

First working release.

- Staged synthetic clips and single-class interval labels for a short event, a long event, an event-free false alarm, an edge-entry pair, a variable presentation clock, a noisy event-free clip, and a tune clip that is not part of the eval set.
- `validate`, `eval`, and `compare` commands. `compare --dataset staged --budgets 1,2,5` writes `report.json` and `report.html`.
- The same color-and-region detector runs under full-frame, uniform, and bounded motion policies. Recall is event-level, split into short and long bands. Detector calls, motion checks, and decoded frames are separate counts.
- On `proof-10s`, full frame scores 2/2 and uniform sampling at 1 Hz scores 1/2, missing `proof-short`, while both policies decode 200 frames.
