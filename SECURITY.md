# Security

`framebudget traces` reads a local JSON extract and writes `report.json` under the directory you pass as `--output`. The trace command does not open the network. The synthetic fixture commands read local video and label files. The tool does not authenticate users and it does not send files anywhere.

`tools/extract_frames.py` downloads the pinned Perfetto traces and `trace_processor_shell` over HTTPS and checks SHA-256 before use. That script is for regeneration, not the scoring path.

## Reporting a vulnerability

Use GitHub private vulnerability reporting:

https://github.com/Harry0052/framebudget/security

Please include the version or commit, the command you ran, and what you expected to happen. Do not attach private footage or a private trace. A synthetic file that reproduces the issue is enough.

## Scope

In scope: JSON and media parsing, resource limits, path handling, and crashes or memory errors in this tool.

Out of scope: using a trace score as a safety, alarm, or surveillance system. A report describes the slices in the file you passed. It is not a claim about a device you did not trace.

The extract is capped at 2 MiB and each series at 100,000 samples. Media limits for the fixture commands are in `docs/schema.md`.
