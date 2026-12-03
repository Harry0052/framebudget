# Data

- **Controlled proxy:** repository MIT fixture `fixtures/staged/proof-10s`, authored two known intervals, checksummed by existing fixture manifest. This demonstrates sampling against a known schedule, not accuracy on real accidents.
- **Open observed clip:** [Red flowers](https://commons.wikimedia.org/wiki/File:Red_flowers.webm) by [Editor](https://www.youtube.com/user/Editor), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Original SHA-256 is pinned in the fetcher. The first 12 seconds are resized to 320×180, converted to a 20 Hz analysis clip, and muted. Extracted measured RGB color fractions and frame-to-frame mean absolute differences are confined to the documented crop. The real clip has no separately annotated event truth; recall, false alarm rate, and safety-performance claims are withheld.

Reproduce using `bash tools/fetch-data.sh` then `python3 tools/export-web.py red-flowers-source.webm public-demo` with FFmpeg and ffprobe on PATH. No video library or account is downloaded by the app.

The Pages workflow verifies the compact checked-in release evidence with SHA-256 and mirrors it without installing a decoder. Regenerate from the pinned raw source with the commands above.
