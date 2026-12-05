import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countBand, leadFinding, scoreSeries } from "../web/score.mjs";

const doc = JSON.parse(readFileSync(new URL("../data/frames.json", import.meta.url), "utf8"));
const lead = leadFinding(doc);
assert.equal(lead.touch.rows, 265);
assert.equal(lead.touch.over, 0);
assert.equal(lead.touch.max, 7170);
assert.equal(lead.scroll.rows, 248);
assert.equal(lead.scroll.over, 84);
assert.equal(lead.fling.rows, 7);
assert.equal(lead.fling.over, 7);
assert.equal(lead.fling.min, 45809);
assert.equal(lead.fling.max, 47876);
assert.equal(
  lead.text,
  "All 265 touch-move latencies finished in 7.170 ms or less. All 7 fling updates took between 45.809 ms and 47.876 ms. 84 of 248 gesture-scroll updates ran past 16.666 ms.",
);

const oriole = doc.traces.find((trace) => trace.id === "oriole-rendering");
const presented = oriole.series.find((series) => series.id === "presented");
const presentedScore = scoreSeries(presented.samples, doc.budget_us);
assert.equal(presentedScore.rows, 672);
assert.equal(presentedScore.over, 672);
assert.equal(presentedScore.min, 21271);
assert.equal(countBand(presented.samples, 46000, 47000), 631);
assert.equal(oriole.begin_impl_frame.events, 740);
assert.equal(oriole.begin_impl_frame.min_us, 16666);
assert.equal(oriole.begin_impl_frame.max_us, 16666);

const page = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
assert.match(page, /not WebAssembly/);
assert.match(page, /All 265 touch-move latencies finished in 7\.170 ms or less/);
assert.match(page, /84 of 248 gesture-scroll updates ran past 16\.666 ms/);
assert.doesNotMatch(page, /WebAssembly build|compiled to WebAssembly|wasm scorer/i);
assert.doesNotMatch(page, /red-flowers|proof\.mp4/);
assert.equal(doc.traces.reduce((sum, trace) => sum + trace.series.reduce((inner, series) => inner + series.rows, 0), 0), 1554);

console.log("JavaScript scorer matched the Perfetto extract. The page does not claim WebAssembly.");
