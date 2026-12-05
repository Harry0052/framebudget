# Contributing

FrameBudget’s demo is the C++ trace scorer and the JavaScript page that scores the same extract. Changes should keep `framebudget traces` runnable from the committed `data/frames.json` with no network call and no paid service.

## Build and test

Install the packages in the README, then from a clean checkout:

```sh
CXX=g++ cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/framebudget traces --input data/frames.json --output out/traces
node tools/verify-web.mjs
```

If `c++` is not g++, keep `CXX=g++`.

Sanitizers:

```sh
CXX=g++ cmake -S . -B build-san -DCMAKE_BUILD_TYPE=Debug -DFRAMEBUDGET_SANITIZERS=ON
cmake --build build-san -j
ctest --test-dir build-san --output-on-failure
```

## Traces

Do not type durations into `data/frames.json`. Change `tools/extract_frames.py`, run it, and commit the file it writes. The script checks SHA-256 of the upstream traces. If a count in the README changes, update `docs/data-sources.md` and `docs/validation.md` from the command output.

The pinned `trace_processor_shell` is the linux-amd64 build of Perfetto v59.1. Regeneration needs that architecture or a replacement pin with its own checksum.

## Fixtures

The MP4 clips under `fixtures/` are generated. They are not the demo. Do not replace them with footage you do not have rights to. To regenerate them you need `ffmpeg` on `PATH`:

```sh
python3 tools/generate_fixtures.py
```

The color threshold in `fixtures/detector.json` is frozen from `session-tune`. Do not retune it on `session-eval`.

## Reports

Stdout is JSON. Human text goes to stderr. Keep those streams separate.

## Page

The page must keep working from a project site at `/framebudget/`. Use relative URLs. Do not describe the browser file as WebAssembly. `web/score.mjs` and `src/frame_trace.cpp` must agree on the counts in `docs/validation.md`.
