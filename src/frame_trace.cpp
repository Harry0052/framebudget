// SPDX-License-Identifier: MIT
#include "frame_trace.hpp"

#include "error.hpp"

#include <nlohmann/json.hpp>

#include <algorithm>
#include <fstream>
#include <sstream>

namespace fb {
namespace {

constexpr std::uintmax_t kMaxExtractBytes = 2ull * 1024ull * 1024ull;
constexpr std::size_t kMaxSamples = 100000;

std::int64_t require_i64(const nlohmann::json& value, const std::string& where) {
  if (value.is_number_integer()) return value.get<std::int64_t>();
  if (value.is_number_unsigned()) return static_cast<std::int64_t>(value.get<std::uint64_t>());
  throw Error("invalid_trace", where + " must be an integer.");
}

std::int64_t non_negative(const nlohmann::json& value, const std::string& where) {
  const std::int64_t number = require_i64(value, where);
  if (number < 0) throw Error("invalid_trace", where + " must be zero or positive.");
  return number;
}

std::string require_string(const nlohmann::json& object, const char* key) {
  if (!object.contains(key) || !object.at(key).is_string() || object.at(key).get<std::string>().empty()) {
    throw Error("invalid_trace", std::string("missing string ") + key + ".");
  }
  return object.at(key).get<std::string>();
}

TraceSeries parse_series(const nlohmann::json& node, const std::string& trace_id) {
  TraceSeries series;
  series.id = require_string(node, "id");
  series.slice = require_string(node, "slice");
  if (node.contains("event_type") && !node.at("event_type").is_null()) {
    if (!node.at("event_type").is_string()) throw Error("invalid_trace", "event_type must be a string.");
    series.event_type = node.at("event_type").get<std::string>();
  }
  if (node.contains("meaning") && node.at("meaning").is_string()) {
    series.meaning = node.at("meaning").get<std::string>();
  }
  if (!node.contains("samples") || !node.at("samples").is_array()) {
    throw Error("invalid_trace", "series " + series.id + " is missing samples.");
  }
  const auto& samples = node.at("samples");
  if (samples.size() > kMaxSamples) {
    throw Error("invalid_trace", "series " + series.id + " has more than 100000 samples.");
  }
  series.samples.reserve(samples.size());
  std::int64_t previous = 0;
  bool first = true;
  for (const auto& sample : samples) {
    if (!sample.is_array() || sample.size() != 2) {
      throw Error("invalid_trace", "each sample in " + trace_id + " must be [t_us, dur_us].");
    }
    TraceSample row;
    row.t_us = non_negative(sample.at(0), "t_us");
    row.dur_us = non_negative(sample.at(1), "dur_us");
    if (!first && row.t_us < previous) {
      throw Error("invalid_trace", "samples in " + series.id + " are not in time order.");
    }
    previous = row.t_us;
    first = false;
    series.samples.push_back(row);
  }
  if (node.contains("rows")) {
    const int declared = static_cast<int>(non_negative(node.at("rows"), "rows"));
    if (declared != static_cast<int>(series.samples.size())) {
      throw Error("invalid_trace", "rows does not match samples in " + series.id + ".");
    }
  }
  return series;
}

}  // namespace

TraceDocument load_trace_document(const std::string& path) {
  std::ifstream in(path, std::ios::binary);
  if (!in) throw Error("io_error", "Could not read trace extract " + path + ".");
  std::ostringstream buffer;
  buffer << in.rdbuf();
  const std::string text = buffer.str();
  if (text.size() > kMaxExtractBytes) {
    throw Error("invalid_trace", "trace extract is larger than 2 MiB.");
  }
  nlohmann::json doc;
  try {
    doc = nlohmann::json::parse(text);
  } catch (const nlohmann::json::exception& err) {
    throw Error("invalid_trace", std::string("trace extract is not JSON: ") + err.what());
  }
  if (!doc.is_object()) throw Error("invalid_trace", "trace extract must be an object.");
  TraceDocument out;
  out.schema = require_string(doc, "schema");
  if (out.schema != "framebudget.traces/1") {
    throw Error("invalid_trace", "unsupported schema " + out.schema + ".");
  }
  if (!doc.contains("budget_us")) throw Error("invalid_trace", "missing budget_us.");
  out.budget_us = non_negative(doc.at("budget_us"), "budget_us");
  if (out.budget_us < 1) throw Error("invalid_trace", "budget_us must be positive.");
  if (doc.contains("budget_label") && doc.at("budget_label").is_string()) {
    out.budget_label = doc.at("budget_label").get<std::string>();
  }
  if (!doc.contains("traces") || !doc.at("traces").is_array() || doc.at("traces").empty()) {
    throw Error("invalid_trace", "traces must be a non-empty array.");
  }
  for (const auto& node : doc.at("traces")) {
    if (!node.is_object()) throw Error("invalid_trace", "each trace must be an object.");
    TraceRecord trace;
    trace.id = require_string(node, "id");
    trace.title = require_string(node, "title");
    trace.file = require_string(node, "file");
    trace.source_url = require_string(node, "source_url");
    trace.sha256 = require_string(node, "sha256");
    trace.licence = require_string(node, "licence");
    if (trace.sha256.size() != 64) throw Error("invalid_trace", "sha256 must be 64 hex characters.");
    if (node.contains("fingerprint") && node.at("fingerprint").is_string()) {
      trace.fingerprint = node.at("fingerprint").get<std::string>();
    }
    if (node.contains("budget_note") && node.at("budget_note").is_string()) {
      trace.budget_note = node.at("budget_note").get<std::string>();
    }
    trace.budget_recorded = node.value("budget_recorded", false);
    if (node.contains("slice_rows")) trace.slice_rows = static_cast<int>(non_negative(node.at("slice_rows"), "slice_rows"));
    if (node.contains("span_us")) trace.span_us = non_negative(node.at("span_us"), "span_us");
    if (node.contains("bytes")) trace.bytes = non_negative(node.at("bytes"), "bytes");
    if (node.contains("vsync")) {
      const auto& vsync = node.at("vsync");
      if (!vsync.is_object()) throw Error("invalid_trace", "vsync must be an object.");
      trace.vsync.present = true;
      trace.vsync.events = static_cast<int>(non_negative(vsync.at("events"), "vsync.events"));
      trace.vsync.gaps = static_cast<int>(non_negative(vsync.at("gaps"), "vsync.gaps"));
      trace.vsync.min_us = non_negative(vsync.at("min_us"), "vsync.min_us");
      trace.vsync.max_us = non_negative(vsync.at("max_us"), "vsync.max_us");
      trace.vsync.mid_us = non_negative(vsync.at("mid_us"), "vsync.mid_us");
    }
    if (node.contains("begin_impl_frame")) {
      const auto& begin = node.at("begin_impl_frame");
      if (!begin.is_object()) throw Error("invalid_trace", "begin_impl_frame must be an object.");
      trace.begin_impl_frame.present = true;
      trace.begin_impl_frame.events = static_cast<int>(non_negative(begin.at("events"), "begin_impl_frame.events"));
      trace.begin_impl_frame.min_us = non_negative(begin.at("min_us"), "begin_impl_frame.min_us");
      trace.begin_impl_frame.max_us = non_negative(begin.at("max_us"), "begin_impl_frame.max_us");
    }
    if (!node.contains("series") || !node.at("series").is_array() || node.at("series").empty()) {
      throw Error("invalid_trace", "trace " + trace.id + " has no series.");
    }
    for (const auto& series_node : node.at("series")) {
      trace.series.push_back(parse_series(series_node, trace.id));
    }
    out.traces.push_back(std::move(trace));
  }
  return out;
}

SeriesScore score_series(const TraceSeries& series, std::int64_t budget_us) {
  if (budget_us < 1) throw Error("invalid_trace", "budget_us must be positive.");
  SeriesScore score;
  score.rows = static_cast<int>(series.samples.size());
  if (score.rows == 0) return score;
  std::vector<std::int64_t> durations;
  durations.reserve(series.samples.size());
  score.min_us = series.samples.front().dur_us;
  score.max_us = series.samples.front().dur_us;
  for (const TraceSample& sample : series.samples) {
    if (sample.dur_us > budget_us) score.over_budget += 1;
    if (sample.dur_us < score.min_us) score.min_us = sample.dur_us;
    if (sample.dur_us > score.max_us) score.max_us = sample.dur_us;
    durations.push_back(sample.dur_us);
  }
  score.within_budget = score.rows - score.over_budget;
  std::sort(durations.begin(), durations.end());
  score.mid_us = durations[static_cast<std::size_t>(score.rows / 2)];
  return score;
}

int count_duration_band(const TraceSeries& series, std::int64_t lo_us, std::int64_t hi_us) {
  int count = 0;
  for (const TraceSample& sample : series.samples) {
    if (sample.dur_us >= lo_us && sample.dur_us < hi_us) count += 1;
  }
  return count;
}

}  // namespace fb
