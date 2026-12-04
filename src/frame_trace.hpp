// SPDX-License-Identifier: MIT
#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace fb {

// One measured slice. t_us is microseconds after the first slice in the series.
// dur_us is the slice duration in microseconds. Both come from Perfetto
// nanosecond timestamps divided by 1000 with a zero remainder.
struct TraceSample {
  std::int64_t t_us = 0;
  std::int64_t dur_us = 0;
};

struct TraceSeries {
  std::string id;
  std::string slice;
  std::string event_type;
  std::string meaning;
  std::vector<TraceSample> samples;
};

struct VsyncPeriod {
  bool present = false;
  int events = 0;
  int gaps = 0;
  std::int64_t min_us = 0;
  std::int64_t max_us = 0;
  std::int64_t mid_us = 0;
};

struct BeginImplFrame {
  bool present = false;
  int events = 0;
  std::int64_t min_us = 0;
  std::int64_t max_us = 0;
};

struct TraceRecord {
  std::string id;
  std::string title;
  std::string file;
  std::string source_url;
  std::string sha256;
  std::string licence;
  std::string fingerprint;
  std::string budget_note;
  bool budget_recorded = false;
  int slice_rows = 0;
  std::int64_t span_us = 0;
  std::int64_t bytes = 0;
  VsyncPeriod vsync;
  BeginImplFrame begin_impl_frame;
  std::vector<TraceSeries> series;
};

struct TraceDocument {
  std::string schema;
  std::int64_t budget_us = 0;
  std::string budget_label;
  std::vector<TraceRecord> traces;
};

struct SeriesScore {
  int rows = 0;
  int over_budget = 0;
  int within_budget = 0;
  std::int64_t min_us = 0;
  std::int64_t max_us = 0;
  // Value at index rows/2 after sorting durations ascending.
  // For an even count this is the upper of the two central values.
  std::int64_t mid_us = 0;
};

TraceDocument load_trace_document(const std::string& path);
SeriesScore score_series(const TraceSeries& series, std::int64_t budget_us);
int count_duration_band(const TraceSeries& series, std::int64_t lo_us, std::int64_t hi_us);

}  // namespace fb
