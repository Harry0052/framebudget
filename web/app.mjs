import { countBand, formatMs, leadFinding, scoreSeries, traceById } from "./score.mjs";

const finding = document.querySelector("#finding");
const stats = document.querySelector("#stats");
const method = document.querySelector("#method");
const source = document.querySelector("#source");
const eyebrow = document.querySelector("#eyebrow");
const picker = document.querySelector("#picker");
const panels = document.querySelector("#panels");

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function histogram(samples, budgetUs) {
  const durations = samples.map((sample) => sample[1]);
  const peak = durations.reduce((max, dur) => Math.max(max, dur), budgetUs);
  const limit = Math.ceil(peak * 1.08);
  const bins = 32;
  const width = limit / bins;
  const counts = new Array(bins).fill(0);
  for (const dur of durations) {
    let index = Math.floor(dur / width);
    if (index >= bins) index = bins - 1;
    if (index < 0) index = 0;
    counts[index] += 1;
  }
  const tallest = Math.max(...counts, 1);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 100");
  svg.setAttribute("role", "img");
  const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
  title.textContent = "Duration histogram with a line at 16.666 ms";
  svg.append(title);
  counts.forEach((count, index) => {
    const bar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    const h = (count / tallest) * 86;
    bar.setAttribute("x", String((index * 320) / bins + 0.6));
    bar.setAttribute("y", String(92 - h));
    bar.setAttribute("width", String(320 / bins - 1.2));
    bar.setAttribute("height", String(h));
    bar.setAttribute("fill", "#b7ab98");
    svg.append(bar);
  });
  const x = (budgetUs / limit) * 320;
  const mark = document.createElementNS("http://www.w3.org/2000/svg", "line");
  mark.setAttribute("x1", String(x));
  mark.setAttribute("x2", String(x));
  mark.setAttribute("y1", "4");
  mark.setAttribute("y2", "96");
  mark.setAttribute("stroke", "#9a3412");
  mark.setAttribute("stroke-width", "1.4");
  svg.append(mark);
  return { svg, limit };
}

function chartCard(series, budgetUs) {
  const score = scoreSeries(series.samples, budgetUs);
  const card = el("article", null, "chart");
  const name = series.event_type || series.slice;
  card.append(el("h3", name));
  card.append(
    el(
      "p",
      `${score.rows} slices · ${score.within} within · ${score.over} over · min ${formatMs(score.min)} · midpoint ${formatMs(score.mid)} · max ${formatMs(score.max)}. Red line: ${formatMs(budgetUs)}.`,
    ),
  );
  const drawn = histogram(series.samples, budgetUs);
  drawn.svg.setAttribute("aria-label", `${name}: ${score.over} of ${score.rows} longer than ${formatMs(budgetUs)}`);
  card.append(drawn.svg);
  const axis = el("div", null, "axis");
  axis.append(el("span", "0"));
  axis.append(el("span", formatMs(drawn.limit)));
  card.append(axis);
  return card;
}

function orioleNote(doc) {
  const trace = traceById(doc, "oriole-rendering");
  const presented = trace.series.find((series) => series.id === "presented");
  const dropped = trace.series.find((series) => series.id === "dropped");
  const presentedScore = scoreSeries(presented.samples, doc.budget_us);
  const droppedScore = scoreSeries(dropped.samples, doc.budget_us);
  const band = countBand(presented.samples, 46000, 47000);
  return (
    `${presentedScore.rows} frames Chrome marked STATE_PRESENTED_ALL are all longer than ${formatMs(doc.budget_us)} ` +
    `(shortest ${formatMs(presentedScore.min)}). ${band} of them last between 46.000 ms and 46.999 ms. ` +
    `The ${droppedScore.rows} frames marked STATE_DROPPED last ${formatMs(droppedScore.min)} and ${formatMs(droppedScore.max)}, ` +
    `both under the same line. The label and the duration are not the same fact.`
  );
}

function flameNote(doc) {
  const trace = traceById(doc, "flame-scroll");
  const score = scoreSeries(trace.series[0].samples, doc.budget_us);
  return (
    `${score.rows} submit-to-presentation slices. ${score.over} are longer than ${formatMs(doc.budget_us)} and ${score.within} are not ` +
    `(shortest ${formatMs(score.min)}, midpoint ${formatMs(score.mid)}). This stage waits for presentation, so a long slice is not a dropped frame.`
  );
}

function renderTrace(doc, id) {
  const trace = traceById(doc, id);
  panels.replaceChildren();
  const panel = el("div", null, "panel");
  let caveat = trace.budget_note;
  if (id === "oriole-rendering") caveat = orioleNote(doc);
  if (id === "flame-scroll") caveat = flameNote(doc);
  if (id === "bramble-scroll") {
    caveat =
      `Touch-move, gesture scroll, and fling are three event_type values on the same EventLatency slice. ` +
      trace.budget_note;
  }
  panel.append(el("p", caveat, "caveat"));
  for (const series of trace.series) panel.append(chartCard(series, doc.budget_us));
  panels.append(panel);
  for (const button of picker.querySelectorAll("button")) {
    button.setAttribute("aria-selected", button.dataset.id === id ? "true" : "false");
  }
}

function render(doc) {
  const lead = leadFinding(doc);
  finding.textContent = lead.text;
  eyebrow.textContent = "Perfetto · scrolling_with_blocked_nonblocked_frames.pftrace · Apache-2.0";
  stats.hidden = false;
  stats.replaceChildren(
    card("within", `${lead.touch.within} of ${lead.touch.rows}`, `touch-moves within ${formatMs(lead.budget)}, longest ${formatMs(lead.touch.max)}`),
    card("over", `${lead.scroll.over} of ${lead.scroll.rows}`, "gesture-scroll updates longer than one refresh"),
    card("over", `${lead.fling.over} of ${lead.fling.rows}`, `fling updates, ${formatMs(lead.fling.min)} to ${formatMs(lead.fling.max)}`),
  );
  const vsync = lead.trace.vsync;
  method.textContent =
    `Compared with ${formatMs(lead.budget)}. The Pixel 6 trace records that interval on all ${traceById(doc, "oriole-rendering").begin_impl_frame.events} BeginImplFrame events. ` +
    `This scroll trace’s median gap across ${vsync.gaps} VSync intervals is ${formatMs(vsync.mid_us)}.`;
  const link = document.createElement("a");
  link.href = lead.trace.source_url;
  lead.trace.file.split("_").forEach((part, index, parts) => {
    link.append(part);
    if (index < parts.length - 1) {
      link.append("_", document.createElement("wbr"));
    }
  });
  const hash = el("span", `SHA-256 ${lead.trace.sha256}`, "hash");
  source.replaceChildren(
    "Source ",
    link,
    `. ${lead.touch.rows + lead.scroll.rows + lead.fling.rows} scored EventLatency rows from ${lead.trace.slice_rows.toLocaleString("en-GB")} slices. Apache-2.0. Fingerprint ${lead.trace.fingerprint}.`,
    hash,
  );

  picker.replaceChildren();
  for (const trace of doc.traces) {
    const button = el("button", trace.title);
    button.type = "button";
    button.dataset.id = trace.id;
    button.setAttribute("role", "tab");
    button.addEventListener("click", () => renderTrace(doc, trace.id));
    picker.append(button);
  }
  renderTrace(doc, "bramble-scroll");
}

function card(kind, value, caption) {
  const node = el("article", null, `stat ${kind}`);
  node.append(el("b", value));
  node.append(el("span", caption));
  return node;
}

try {
  const response = await fetch("./frames.json", { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const doc = await response.json();
  if (doc.schema !== "framebudget.traces/1") throw new Error("unexpected extract");
  render(doc);
} catch (error) {
  finding.textContent = "The measured frame extract did not load.";
  method.textContent = "This page only reads frames.json next to itself. Nothing is invented in its place.";
  source.textContent = error instanceof Error ? error.message : "Load failed.";
}
