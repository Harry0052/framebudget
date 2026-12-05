#!/usr/bin/env python3
"""Pull frame slices out of pinned Perfetto test traces.

The traces are the Apache-2.0 test inputs published by google/perfetto.
trace_processor_shell (Apache-2.0, Perfetto v59.1) runs the SQL. This script
writes data/frames.json. Durations are integer microseconds: Perfetto stores
slice.dur in nanoseconds, and every value used here divides by 1000 exactly.

Nothing in the output is sampled, simulated, or hand-edited. Re-running the
script on the same bytes is the check that the file still matches the traces.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUCKET = "https://storage.googleapis.com/perfetto/test_data"
TP_URL = "https://commondatastorage.googleapis.com/perfetto-luci-artifacts/v59.1/linux-amd64/trace_processor_shell"
TP_SHA256 = "2434129a3af4dc9e2034a476f7b76447b490975213e301769310d3bd0d5d6458"
BUDGET_US = 16666

TRACES = [
    {
        "id": "bramble-scroll",
        "title": "Scrolling with blocked and non-blocked frames",
        "file": "scrolling_with_blocked_nonblocked_frames.pftrace",
        "sha256": "25f78adb06ccbff3bc0d5a80993370c22eadc6685d66b005f1a35268752f847f",
        "budget_recorded": False,
        "budget_note": (
            "This trace does not record Scheduler::BeginImplFrame interval_us. "
            "Slices are compared with 16666 µs, and the trace's own VSync spacing "
            "is reported beside that line."
        ),
    },
    {
        "id": "flame-scroll",
        "title": "Chrome scroll without vsync",
        "file": "chrome_scroll_without_vsync.pftrace",
        "sha256": "74890239a1042cb93a87b8b5b5d9942f821ed3cc0c1236e7734d45a550e3cde4",
        "budget_recorded": False,
        "budget_note": (
            "This trace does not record interval_us. "
            "SubmitCompositorFrameToPresentationCompositorFrame includes the wait "
            "until presentation, so a duration past 16666 µs is not by itself a dropped frame."
        ),
    },
    {
        "id": "oriole-rendering",
        "title": "Chrome rendering on Android",
        "file": "chrome_rendering_desktop.pftrace",
        "sha256": "f61971e42ea0ce0f6da71c87a0ab19da0e13deca0fa90c6bdc98782af01ae702",
        "budget_recorded": True,
        "budget_note": (
            "Scheduler::BeginImplFrame debug.args.interval_us is 16666 on every "
            "BeginImplFrame in this trace. That recorded refresh is the budget."
        ),
    },
]


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download(url: str, dest: Path, digest: str) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and sha256_file(dest) == digest:
        return
    tmp = dest.with_suffix(dest.suffix + ".partial")
    urllib.request.urlretrieve(url, tmp)
    actual = sha256_file(tmp)
    if actual != digest:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"checksum mismatch for {url}: {actual} != {digest}")
    tmp.replace(dest)


def query(tp: Path, trace: Path, sql: str) -> list[dict[str, str]]:
    result = subprocess.run(
        [str(tp), f"--query-string={sql}", str(trace)],
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise SystemExit(result.stderr.strip() or f"trace_processor failed on {trace.name}")
    # Banner and progress stay on stderr. stdout is CSV.
    text = result.stdout.strip()
    if not text:
        raise SystemExit(f"empty query result for {trace.name}: {sql[:80]}")
    return list(csv.DictReader(io.StringIO(text)))


def us_from_ns(value: str, what: str) -> int:
    ns = int(value)
    if ns % 1000 != 0:
        raise SystemExit(f"{what} is not a whole number of microseconds: {ns} ns")
    return ns // 1000


def metadata(tp: Path, trace: Path) -> dict[str, str]:
    rows = query(
        tp,
        trace,
        "SELECT name, ifnull(str_value, '') AS str_value FROM metadata "
        "WHERE name IN ('android_build_fingerprint','system_name','system_release','trace_uuid')",
    )
    return {row["name"]: row["str_value"] for row in rows}


def slice_span(tp: Path, trace: Path) -> tuple[int, int]:
    rows = query(tp, trace, "SELECT count(*) AS n, max(ts) - min(ts) AS span_ns FROM slice")
    span_ns = int(rows[0]["span_ns"])
    if span_ns % 1000 != 0:
        raise SystemExit(f"span is not a whole number of microseconds: {span_ns}")
    return int(rows[0]["n"]), span_ns // 1000


def samples_for(tp: Path, trace: Path, where: str) -> list[list[int]]:
    rows = query(
        tp,
        trace,
        "SELECT ts, dur FROM slice WHERE "
        + where
        + " ORDER BY ts, id",
    )
    if not rows:
        raise SystemExit(f"no rows for {where}")
    origin = int(rows[0]["ts"])
    samples = []
    for row in rows:
        ts = int(row["ts"])
        rel = ts - origin
        if rel % 1000 != 0:
            raise SystemExit(f"timestamp is not a whole number of microseconds: {ts}")
        samples.append([rel // 1000, us_from_ns(row["dur"], where)])
    return samples


def vsync_period(tp: Path, trace: Path) -> dict[str, int]:
    rows = query(
        tp,
        trace,
        "WITH v AS (SELECT ts, track_id, id FROM slice WHERE name = 'VSync') "
        "SELECT gap FROM ("
        "SELECT ts - lag(ts) OVER (PARTITION BY track_id ORDER BY ts, id) AS gap FROM v"
        ") WHERE gap IS NOT NULL ORDER BY gap",
    )
    gaps = [us_from_ns(row["gap"], "VSync gap") for row in rows]
    events = query(tp, trace, "SELECT count(*) AS n, count(DISTINCT track_id) AS tracks FROM slice WHERE name = 'VSync'")
    if int(events[0]["tracks"]) != 1:
        raise SystemExit("expected one VSync track")
    mid = gaps[len(gaps) // 2]
    return {
        "events": int(events[0]["n"]),
        "tracks": 1,
        "gaps": len(gaps),
        "min_us": gaps[0],
        "max_us": gaps[-1],
        "mid_us": mid,
    }


def begin_impl_interval(tp: Path, trace: Path) -> dict[str, int]:
    rows = query(
        tp,
        trace,
        "SELECT count(*) AS n, "
        "min(EXTRACT_ARG(arg_set_id, 'debug.args.interval_us')) AS min_us, "
        "max(EXTRACT_ARG(arg_set_id, 'debug.args.interval_us')) AS max_us "
        "FROM slice WHERE name = 'Scheduler::BeginImplFrame'",
    )
    found = {
        "events": int(float(rows[0]["n"])),
        "min_us": int(float(rows[0]["min_us"])),
        "max_us": int(float(rows[0]["max_us"])),
    }
    if found["min_us"] != BUDGET_US or found["max_us"] != BUDGET_US:
        raise SystemExit(f"BeginImplFrame interval changed: {found}")
    return found


def series(spec_id: str, slice_name: str, event_type: str, meaning: str, samples: list[list[int]]) -> dict:
    return {
        "id": spec_id,
        "slice": slice_name,
        "event_type": event_type,
        "meaning": meaning,
        "rows": len(samples),
        "samples": samples,
    }


def build_trace(tp: Path, cache: Path, spec: dict) -> dict:
    url = f"{BUCKET}/{spec['file']}-{spec['sha256']}"
    path = cache / spec["file"]
    download(url, path, spec["sha256"])
    meta = metadata(tp, path)
    slice_rows, span_us = slice_span(tp, path)
    body = {
        "id": spec["id"],
        "title": spec["title"],
        "file": spec["file"],
        "source_url": url,
        "sha256": spec["sha256"],
        "bytes": path.stat().st_size,
        "licence": "Apache-2.0",
        "licence_url": "https://www.apache.org/licenses/LICENSE-2.0",
        "project_url": "https://github.com/google/perfetto",
        "fingerprint": meta.get("android_build_fingerprint", ""),
        "system_name": meta.get("system_name", ""),
        "system_release": meta.get("system_release", ""),
        "trace_uuid": meta.get("trace_uuid", ""),
        "slice_rows": slice_rows,
        "span_us": span_us,
        "budget_recorded": spec["budget_recorded"],
        "budget_note": spec["budget_note"],
    }
    if spec["id"] == "bramble-scroll":
        body["vsync"] = vsync_period(tp, path)
        body["series"] = [
            series(
                "touch-moved",
                "EventLatency",
                "TOUCH_MOVED",
                "Chrome EventLatency for a touch-move, from the input timestamp to the end of that latency tracker.",
                samples_for(
                    tp,
                    path,
                    "name = 'EventLatency' AND EXTRACT_ARG(arg_set_id, 'event_latency.event_type') = 'TOUCH_MOVED'",
                ),
            ),
            series(
                "gesture-scroll-update",
                "EventLatency",
                "GESTURE_SCROLL_UPDATE",
                "Chrome EventLatency for a gesture scroll update, the same tracker as touch-move but for the scroll event.",
                samples_for(
                    tp,
                    path,
                    "name = 'EventLatency' AND EXTRACT_ARG(arg_set_id, 'event_latency.event_type') = 'GESTURE_SCROLL_UPDATE'",
                ),
            ),
            series(
                "inertial-scroll-update",
                "EventLatency",
                "INERTIAL_GESTURE_SCROLL_UPDATE",
                "Chrome EventLatency for an inertial scroll update (the fling after the finger lifts).",
                samples_for(
                    tp,
                    path,
                    "name = 'EventLatency' AND EXTRACT_ARG(arg_set_id, 'event_latency.event_type') = 'INERTIAL_GESTURE_SCROLL_UPDATE'",
                ),
            ),
        ]
    elif spec["id"] == "flame-scroll":
        body["series"] = [
            series(
                "present-stage",
                "SubmitCompositorFrameToPresentationCompositorFrame",
                "",
                "Duration of the submit-to-presentation stage. It includes waiting for presentation, so it is not a dropped-frame flag.",
                samples_for(tp, path, "name = 'SubmitCompositorFrameToPresentationCompositorFrame'"),
            )
        ]
    elif spec["id"] == "oriole-rendering":
        body["begin_impl_frame"] = begin_impl_interval(tp, path)
        body["series"] = [
            series(
                "presented",
                "PipelineReporter",
                "STATE_PRESENTED_ALL",
                "PipelineReporter slices Chrome marked STATE_PRESENTED_ALL. Duration is pipeline latency until presentation, not a miss.",
                samples_for(
                    tp,
                    path,
                    "name = 'PipelineReporter' AND EXTRACT_ARG(arg_set_id, 'chrome_frame_reporter.state') = 'STATE_PRESENTED_ALL'",
                ),
            ),
            series(
                "no-update",
                "PipelineReporter",
                "STATE_NO_UPDATE_DESIRED",
                "PipelineReporter slices Chrome marked STATE_NO_UPDATE_DESIRED.",
                samples_for(
                    tp,
                    path,
                    "name = 'PipelineReporter' AND EXTRACT_ARG(arg_set_id, 'chrome_frame_reporter.state') = 'STATE_NO_UPDATE_DESIRED'",
                ),
            ),
            series(
                "dropped",
                "PipelineReporter",
                "STATE_DROPPED",
                "PipelineReporter slices Chrome marked STATE_DROPPED.",
                samples_for(
                    tp,
                    path,
                    "name = 'PipelineReporter' AND EXTRACT_ARG(arg_set_id, 'chrome_frame_reporter.state') = 'STATE_DROPPED'",
                ),
            ),
        ]
    else:
        raise SystemExit(f"unknown trace {spec['id']}")
    return body


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract pinned Perfetto frame slices to JSON")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "frames.json")
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache" / "framebudget")
    parser.add_argument("--tp", type=Path, default=None)
    args = parser.parse_args()
    cache = args.cache
    cache.mkdir(parents=True, exist_ok=True)
    tp = args.tp if args.tp else cache / "trace_processor_shell"
    download(TP_URL, tp, TP_SHA256)
    tp.chmod(0o755)
    document = {
        "schema": "framebudget.traces/1",
        "budget_us": BUDGET_US,
        "budget_label": "16.666 ms (16666 µs)",
        "extractor": "tools/extract_frames.py",
        "trace_processor": {
            "version": "v59.1",
            "url": TP_URL,
            "sha256": TP_SHA256,
        },
        "traces": [build_trace(tp, cache, spec) for spec in TRACES],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n")
    scored = 0
    for trace in document["traces"]:
        rows = sum(series["rows"] for series in trace["series"])
        scored += rows
        print(f"{trace['id']}: slice_rows={trace['slice_rows']} scored_rows={rows} bytes={trace['bytes']}")
    print(f"wrote {args.out} scored_rows={scored}")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        sys.exit(exc.stderr or str(exc))
