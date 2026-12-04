// Scores the checked-in Perfetto extract. Integer microseconds only.
// This is a JavaScript port of src/frame_trace.cpp. It is not WebAssembly.

export function formatMs(us) {
  const sign = us < 0 ? "-" : "";
  const value = Math.abs(us);
  const whole = Math.floor(value / 1000);
  const frac = String(value % 1000).padStart(3, "0");
  return `${sign}${whole}.${frac} ms`;
}

export function scoreSeries(samples, budgetUs) {
  if (!Number.isInteger(budgetUs) || budgetUs < 1) {
    throw new RangeError("budget_us must be a positive integer");
  }
  if (samples.length === 0) {
    return { rows: 0, over: 0, within: 0, min: 0, max: 0, mid: 0 };
  }
  let over = 0;
  let min = samples[0][1];
  let max = samples[0][1];
  const durations = [];
  for (const sample of samples) {
    if (!Array.isArray(sample) || sample.length !== 2) throw new RangeError("sample");
    const dur = sample[1];
    if (!Number.isInteger(dur) || dur < 0) throw new RangeError("duration");
    if (dur > budgetUs) over += 1;
    if (dur < min) min = dur;
    if (dur > max) max = dur;
    durations.push(dur);
  }
  durations.sort((a, b) => a - b);
  return {
    rows: samples.length,
    over,
    within: samples.length - over,
    min,
    max,
    mid: durations[Math.floor(samples.length / 2)],
  };
}

export function countBand(samples, lo, hi) {
  let count = 0;
  for (const sample of samples) {
    if (sample[1] >= lo && sample[1] < hi) count += 1;
  }
  return count;
}

export function seriesById(trace, id) {
  const series = trace.series.find((item) => item.id === id);
  if (!series) throw new Error(`missing series ${id}`);
  return series;
}

export function traceById(doc, id) {
  const trace = doc.traces.find((item) => item.id === id);
  if (!trace) throw new Error(`missing trace ${id}`);
  return trace;
}

export function leadFinding(doc) {
  const budget = doc.budget_us;
  const trace = traceById(doc, "bramble-scroll");
  const touch = scoreSeries(seriesById(trace, "touch-moved").samples, budget);
  const scroll = scoreSeries(seriesById(trace, "gesture-scroll-update").samples, budget);
  const fling = scoreSeries(seriesById(trace, "inertial-scroll-update").samples, budget);
  const text =
    `All ${touch.rows} touch-move latencies finished in ${formatMs(touch.max)} or less. ` +
    `All ${fling.rows} fling updates took between ${formatMs(fling.min)} and ${formatMs(fling.max)}. ` +
    `${scroll.over} of ${scroll.rows} gesture-scroll updates ran past ${formatMs(budget)}.`;
  return { trace, touch, scroll, fling, text, budget };
}
