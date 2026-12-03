#!/usr/bin/env python3
"""Convert local reproducible clips into bounded, frame-level measurements."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys

SOURCE = "https://upload.wikimedia.org/wikipedia/commons/7/70/Red_flowers.webm"
SHA256 = "84e7b0ed677ab884de0f5b05ee004950c4a610e02796b8e63d393451402af587"
ROOT = Path(__file__).resolve().parents[1]


def cmd(*parts):
    return subprocess.check_output(parts)


def extract(path, crop, pts, color):
    x, y, w, h = crop
    data = cmd("ffmpeg", "-v", "error", "-threads", "1", "-filter_threads", "1", "-i", str(path),
               "-an", "-vf", f"crop={w}:{h}:{x}:{y}", "-pix_fmt", "rgb24", "-threads", "1",
               "-f", "rawvideo", "-")
    n = w * h * 3
    if len(data) != n * len(pts):
        raise ValueError(f"decoded {len(data)//n} frames, expected {len(pts)}")
    last = None
    rows = []
    for i, ms in enumerate(pts):
        rgb = data[i*n:(i+1)*n]
        rmin, gmax, bmax = color
        red = sum(r >= rmin and g <= gmax and b <= bmax for r,g,b in zip(rgb[::3],rgb[1::3],rgb[2::3]))
        mad = 0 if last is None else sum(abs(a-b) for a,b in zip(last, rgb)) / n
        rows.append([ms, round(red / (n / 3), 6), round(mad, 6)])
        last = rgb
    return rows


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python3 tools/export-web.py SOURCE_WEBM OUTPUT_DIR")
    source, out = (Path(p).resolve() for p in sys.argv[1:])
    if source.stat().st_size > 16 * 1024 * 1024 or hashlib.sha256(source.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Wikimedia source checksum or size changed; refusing to build")
    out.mkdir(parents=True, exist_ok=True)
    stem = ROOT / "fixtures/staged/proof-10s"
    proof = json.loads((stem / 'timestamps.json').read_text())
    pts = proof["pts_ms"]
    events=json.loads((stem / 'labels.json').read_text())["events"]
    open_clip = out / "red-flowers.mp4"
    subprocess.run(["ffmpeg","-y","-v","error","-threads","1","-filter_threads","1","-i",str(source),
                    "-t","12","-an","-vf","scale=320:180,fps=20","-c:v","libx264","-threads","1",
                    "-crf","27","-movflags","+faststart",str(open_clip)],check=True)
    ffout = cmd("ffprobe","-v","error","-select_streams","v:0","-show_entries",
                "frame=best_effort_timestamp_time","-of","json",str(open_clip))
    open_pts = [round(float(x["best_effort_timestamp_time"])*1000) for x in json.loads(ffout)["frames"]]
    traces = {
        "proof": {"frames": extract(stem/"clip.mp4", (120,80,80,80), pts, (200,40,40)),
                  "events": events, "clip": "proof.mp4", "threshold": 0.5, "motion": 20,
                  "crop": [120,80,80,80]},
        "open": {"frames": extract(open_clip,(112,44,96,96),open_pts,(135,95,125)),
                 "events": None, "clip": "red-flowers.mp4", "threshold": 0.15, "motion": 6,
                 "crop": [112,44,96,96], "sourceSha256": SHA256},
    }
    (out / "frames.json").write_text(json.dumps(traces,separators=(",", ":"))+"\n")
    shutil.copyfile(stem / "clip.mp4", out / "proof.mp4")
    for name in ("index.html", "sampler.mjs", "app.mjs", "style.css"):
        shutil.copyfile(ROOT / "web" / name, out / name)


if __name__ == "__main__":
    main()
