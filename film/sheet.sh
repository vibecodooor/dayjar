#!/bin/bash
# Contact sheet of chosen frames: sheet.sh <frames dir> <out.jpg> <columns> <width> <frame number>...
set -e
dir=$1 out=$2 columns=$3 width=$4
shift 4
rows=$(( ($# + columns - 1) / columns ))
for frame in "$@"; do printf "file '%s/frame_%04d.png'\n" "$dir" "$frame"; done > "$out.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$out.txt" \
  -vf "scale=$width:-2,tile=${columns}x${rows}:padding=6:color=black" -frames:v 1 -q:v 3 "$out"
