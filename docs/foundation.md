# Open-source foundations

The engine is C++17. CI compiles it with g++ and runs `framebudget traces` on `data/frames.json`.

The extract is produced by [Perfetto](https://github.com/google/perfetto) `trace_processor_shell` v59.1, Apache-2.0, pinned by URL and SHA-256 in `tools/extract_frames.py`. The traces themselves are Perfetto’s published test data, also Apache-2.0. OpenCV (Apache-2.0) remains on the synthetic fixture path only. nlohmann/json 3.11.3 (MIT) parses the extract. libavutil (LGPL-2.1-or-later) is still linked for the fixture decoder.

The GitHub Pages view is JavaScript (`web/score.mjs`). It recomputes the same integer comparisons as `src/frame_trace.cpp`. It is not WebAssembly, it does not embed the C++ binary, and it does not ship a browser build of trace_processor or OpenCV. Emscripten was not added.

The synthetic clips under `fixtures/` stay as a sampler self-check. They are not the data behind the page.
