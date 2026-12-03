#!/usr/bin/env bash
set -euo pipefail
target=${1:-"red-flowers-source.webm"}
curl --fail --location --retry 2 --max-time 120 -A 'FrameBudget open-source benchmark' \
  https://upload.wikimedia.org/wikipedia/commons/7/70/Red_flowers.webm --output "$target"
printf '%s  %s\n' 84e7b0ed677ab884de0f5b05ee004950c4a610e02796b8e63d393451402af587 "$target" | sha256sum -c
