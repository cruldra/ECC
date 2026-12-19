#!/bin/bash
# Contact sheets of a recording with a time label on every frame, for building the fact timeline.
# Scene detection misses small actions (switching a tab, typing): for those stretches sample every
# second instead, e.g. ffmpeg -ss <s> -i <video> -t <n> -vf fps=1 ...
#   scenes.sh <video> [scene threshold 0.03] [min gap seconds 1.5] [out dir work/frames/<name>]
set -e
f=$1; th=${2:-0.03}; gap=${3:-1.5}
name=$(basename "$f"); name=${name%.*}
out=${4:-work/frames/$name}
FF=${FFMPEG:-ffmpeg}
rm -rf "$out"; mkdir -p "$out"
"$FF" -v info -i "$f" -vf "select='gt(scene,$th)',showinfo" -an -f null - 2>&1 \
  | sed -n 's/.*pts_time:\([0-9.]*\).*/\1/p' > "$out/times.txt"
python3 - "$out/times.txt" "$gap" > "$out/keep.txt" <<'PY'
import sys
ts = [0.0] + [float(x) for x in open(sys.argv[1]) if x.strip()]
keep = []
for t in sorted(ts):
    if not keep or t - keep[-1] >= float(sys.argv[2]):
        keep.append(t)
print("\n".join(f"{t:.1f}" for t in keep))
PY
args=()
while read -r t; do
  png="$out/$(printf '%07.1f' "$t").png"
  "$FF" -v error -y -ss "$t" -i "$f" -frames:v 1 -vf scale=800:-1 "$png"
  args+=(-label "$(python3 -c "t=float('$t');print(f'{int(t//60):02d}:{t%60:04.1f}')")" "$png")
done < "$out/keep.txt"
montage "${args[@]}" -tile 2x3 -geometry 800x450+4+4 -pointsize 22 -fill white -background '#333' \
  -font "${LABEL_FONT:-/System/Library/Fonts/Menlo.ttc}" "$out/sheet-%02d.png"
echo "$name: $(wc -l < "$out/keep.txt" | tr -d ' ') frames -> $(ls "$out"/sheet-*.png | wc -l | tr -d ' ') sheets in $out"
