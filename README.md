# FrameBudget

**Live demo:** https://harry0052.github.io/framebudget/

`.github/workflows/pages.yml` publishes that site with `actions/configure-pages`, `actions/upload-pages-artifact`, and `actions/deploy-pages`. The repository has to use GitHub Actions as its Pages source (`build_type=workflow`) before the URL serves the bundle.

Secondary copy: https://framebudget-demo.harrymalhi.chatgpt.site

[![CI](https://github.com/Harry0052/framebudget/actions/workflows/ci.yml/badge.svg)](https://github.com/Harry0052/framebudget/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

FrameBudget scores real Chrome frame slices from public Perfetto traces against one refresh, 16.666 ms. The program CI compiles is **C++17**. The page is **JavaScript** that scores the same extract. It is not WebAssembly, and it does not decode video.

On the Perfetto scroll trace recorded on a `google/bramble` userdebug build (Pixel 4a (5G)), all **265** touch-move latencies finished in **7.170 ms** or less. All **7** fling updates took between **45.809 ms** and **47.876 ms**. **84 of 248** gesture-scroll updates ran past 16.666 ms. Source, licence, and row counts are in [docs/data-sources.md](docs/data-sources.md). The same counts are what `framebudget traces` prints.

![FrameBudget demo. 265 of 265 touch-moves sit inside one refresh, 84 of 248 gesture-scroll updates sit past it, and all 7 flings sit past it.](docs/demo.png)

```mermaid
flowchart LR
  subgraph sources [Apache-2.0 Perfetto test traces]
    Bramble[bramble scroll]
    Flame[flame scroll]
    Oriole[oriole rendering]
  end
  TP[trace_processor_shell v59.1]
  Extract[tools/extract_frames.py]
  JSON[data/frames.json]
  CPP[C++ framebudget traces]
  JS[JavaScript score.mjs]
  Pages[GitHub Pages]
  Bramble --> Extract
  Flame --> Extract
  Oriole --> Extract
  TP --> Extract
  Extract --> JSON
  JSON --> CPP
  JSON --> JS
  JS --> Pages
  CPP --> Report[report.json]
```

## What a count means

A slice is over the line when its duration is greater than 16,666 µs. On `chrome_rendering_desktop.pftrace` that number is the trace’s own refresh: `Scheduler::BeginImplFrame` records `interval_us` 16666 on all 740 events. The scroll traces do not record `interval_us`. Their slices are compared with the same 16,666 µs, and the bramble file’s median gap between VSync timestamps is 16.719 ms (132 gaps).

`EventLatency` is Chrome’s latency for one input event. `PipelineReporter` duration is pipeline latency until presentation. Chrome’s `STATE_DROPPED` label is a different field. On the oriole trace the 2 dropped reporters last 16.176 ms and 16.305 ms, and all 672 presented reporters last longer than 16.666 ms. The duration is not the dropped-frame flag. 631 of those 672 presented slices fall between 46.000 ms and 46.999 ms.

The present-stage slices on the flame trace include the wait until presentation. 281 of 298 are longer than 16.666 ms. That is not a dropped-frame count.

## Build

Tested on Ubuntu 24.04 with g++ 13 and OpenCV 4.6. OpenCV is only used by the synthetic fixture commands. `traces` reads JSON.

```sh
sudo apt-get update
sudo apt-get install -y build-essential cmake pkg-config libopencv-dev libavutil-dev
CXX=g++ cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/framebudget traces --input data/frames.json --output out/traces
node tools/verify-web.mjs
```

If `c++` is not g++, keep `CXX=g++`. The trace command does not download anything. Regenerating `data/frames.json` does: `python3 tools/extract_frames.py` fetches the pinned traces and Perfetto’s `trace_processor_shell` v59.1 for linux-amd64, checks SHA-256, and rewrites the extract.

To view the page locally, copy `web/` and `data/frames.json` into one directory and serve it. Asset URLs are relative, so the same files work at `https://harry0052.github.io/framebudget/`.

Optional sanitizer build:

```sh
CXX=g++ cmake -S . -B build-san -DCMAKE_BUILD_TYPE=Debug -DFRAMEBUDGET_SANITIZERS=ON
cmake --build build-san -j
ctest --test-dir build-san --output-on-failure
```

## Traces

| Id | File | Device fingerprint | Scored rows | Slices in the trace |
| --- | --- | --- | ---: | ---: |
| `bramble-scroll` | `scrolling_with_blocked_nonblocked_frames.pftrace` | `google/bramble/...Tiramisu...` | 520 | 42,021 |
| `flame-scroll` | `chrome_scroll_without_vsync.pftrace` | `google/flame/...Android 10...` | 298 | 20,679 |
| `oriole-rendering` | `chrome_rendering_desktop.pftrace` | `google/oriole/...Android 12...` | 736 | 111,472 |

1,554 scored rows in total, taken from 174,172 slices. Full URLs, checksums, and the licence are in [docs/data-sources.md](docs/data-sources.md). Measured counts are in [docs/validation.md](docs/validation.md).

## Synthetic fixtures

`framebudget compare --dataset staged` still scores the generated clips under `fixtures/`. Those clips are a sampler self-check (a red square on a fixed camera). They are not the demo, and a recall number from them is not a measurement of a phone. The unit test still requires the old proof case: full frame 2/2, uniform at 1 Hz misses `proof-short`.

## Layout

Stdout of `traces` is JSON. The table goes to stderr. Exit codes: 0 success, 2 usage, 3 rejected input, 4 unexpected failure. The extract contract is in [docs/schema.md](docs/schema.md).

Code is MIT. Third-party terms are in [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).
