#!/bin/bash
# Log the current step at its second in the segment being recorded (steps.tsv), for the edit and the script.
#   mark.sh "<step name>" [session] [css-selector]
# When session and css-selector are given, also records the element's exact viewport pixel box (`坐标 x1,y1,x2,y2`)
# so highlight marks in the voiceover script do not have to guess container bounds via OCR.
cd "${VIDEO_DIR:-$PWD}"
start=$(cat record_start)
box=""
if [ -n "${2:-}" ] && [ -n "${3:-}" ]; then
  box=$(agent-browser --session "$2" eval "(() => { const el = document.querySelector($(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$3")); if (!el) return ''; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? '坐标 ' + [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(',') : ''; })()" 2>/dev/null | tr -d '"' | tail -1 || true)
fi
python3 - "$start" "$1" "$box" >> steps.tsv <<'PY'
import sys, time
cols = [f"{time.time() - float(sys.argv[1]):.1f}", sys.argv[2]]
if sys.argv[3]:
    cols.append(sys.argv[3])
print("\t".join(cols))
PY
