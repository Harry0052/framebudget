# Validation

Recorded on 2026-12-04. The numbers below were printed by the commands on this machine. A duration is over budget when it is greater than 16,666 µs. The midpoint is the value at index `n // 2` after sorting durations ascending. For an even count that is the upper of the two central values.

There is no model and no error rate against a hidden label set. The check is that a fresh extract matches the committed file, and that the C++ scorer and the JavaScript scorer print the same counts from it. Mismatches against the locked counts below: 0.

## Host

- Linux 6.12.115+, x86_64
- g++ 13.3.0, CMake 3.28.3, OpenCV 4.6.0
- `trace_processor_shell` v59.1, SHA-256 `2434129a3af4dc9e2034a476f7b76447b490975213e301769310d3bd0d5d6458`
- Node.js 22.23.5 for `tools/verify-web.mjs`

## Commands

```sh
CXX=g++ cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
./build/framebudget traces --input data/frames.json --output out/traces
node tools/verify-web.mjs
python3 tools/extract_frames.py --out /tmp/frames.check.json
diff -q data/frames.json /tmp/frames.check.json
CXX=g++ cmake -S . -B build-san -DCMAKE_BUILD_TYPE=Debug -DFRAMEBUDGET_SANITIZERS=ON
cmake --build build-san -j
ctest --test-dir build-san --output-on-failure
```

Release `ctest`: 1/1 passed in 0.33 s. Address and undefined-behavior sanitizers: 1/1 passed in 1.45 s. `diff` reported the re-extract identical to `data/frames.json`. `node tools/verify-web.mjs` printed that the JavaScript scorer matched the extract.

## Measured counts

`framebudget traces` on the committed extract, budget 16666 µs.

| Trace | Series | Rows | Over | Within | Min µs | Mid µs | Max µs |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| bramble-scroll | touch-moved (`TOUCH_MOVED`) | 265 | 0 | 265 | 2172 | 3358 | 7170 |
| bramble-scroll | gesture-scroll-update | 248 | 84 | 164 | 3381 | 12528 | 51303 |
| bramble-scroll | inertial-scroll-update | 7 | 7 | 0 | 45809 | 47851 | 47876 |
| flame-scroll | present-stage | 298 | 281 | 17 | 12223 | 27624 | 40916 |
| oriole-rendering | presented (`STATE_PRESENTED_ALL`) | 672 | 672 | 0 | 21271 | 46345 | 96746 |
| oriole-rendering | no-update | 62 | 12 | 50 | 81 | 125 | 32859 |
| oriole-rendering | dropped (`STATE_DROPPED`) | 2 | 0 | 2 | 16176 | 16305 | 16305 |

Other facts the same run locks, and the unit test checks:

- bramble VSync gaps: 132, midpoint 16,719 µs. The trace does not record `interval_us`.
- oriole `BeginImplFrame`: 740 events, `interval_us` 16666 and 16666.
- Presented slices with duration in `[46000, 47000)` µs: 631.
- Scored rows across the file: 1,554.
- The two `STATE_DROPPED` durations are under 16,666 µs. All 672 `STATE_PRESENTED_ALL` durations are over it. PipelineReporter duration is not Chrome’s dropped-frame flag.
- Flame present-stage durations include the wait for presentation. 281 over the line is not a dropped-frame rate.

In milliseconds, the first-screen sentence is: all 265 touch-move latencies finished in 7.170 ms or less; all 7 fling updates took between 45.809 ms and 47.876 ms; 84 of 248 gesture-scroll updates ran past 16.666 ms.

## What this does not validate

- It does not estimate how often a phone drops a frame in ordinary use. These are three published test traces.
- It does not treat a long `PipelineReporter` or a long present-stage slice as a missed deadline.
- The 16,666 µs line on bramble and flame is a comparison with the interval the oriole trace records. It is not a field in those two files. Bramble’s own median VSync gap is 16.719 ms, 53 µs longer than the line.

## Synthetic fixture self-check

`ctest` still runs the staged-clip sampler. On this host, `framebudget compare --dataset staged --budgets 1,2,5` exited 0 and recommended motion at 1 Hz: 0 missed events, 15 detector calls, 816 decoded frames. The unit test still requires full-frame recall 2/2 and uniform 1 Hz missing `proof-short` on `fixtures/staged/proof-10s`. Those clips are generated. Their recall is not a property of the Perfetto traces and it is not shown on the demo page.
