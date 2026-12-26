#!/bin/bash
# Log the current step at its second in the segment being recorded (steps.tsv), for the edit and the script.
#   mark.sh "<step name>" [session] [css-selector]
# When session and css-selector are given, captures the union DOM viewport pixel box of all matching elements
# (`querySelectorAll` + `getBoundingClientRect() * devicePixelRatio`), stores it in raw/<segment>.boxes.json under
# `named[<step name>]` (for `【框 t0–t1 @<step name>】`), and also logs `坐标 x1,y1,x2,y2` into steps.tsv.
cd "${VIDEO_DIR:-$PWD}"
start=$(cat record_start)
box=""
boxes_file=""
if [ -n "${2:-}" ] && [ -f ".rec-$2" ]; then
  seg_file=$(sed -n '2p' ".rec-$2")
  [ -n "$seg_file" ] && boxes_file="${seg_file%.mkv}.boxes.json"
fi
if [ -n "${2:-}" ] && [ -n "${3:-}" ]; then
  sel_json=$(python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$3")
  box=$(agent-browser --session "$2" eval "(() => { const rects = [...document.querySelectorAll($sel_json)].map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0); if (!rects.length) return ''; const d = window.devicePixelRatio || 1; return [Math.round(Math.min(...rects.map(r => r.left))*d), Math.round(Math.min(...rects.map(r => r.top))*d), Math.round(Math.max(...rects.map(r => r.right))*d), Math.round(Math.max(...rects.map(r => r.bottom))*d)].join(','); })()" 2>/dev/null | tr -d '"' | tail -1 || true)
fi
python3 - "$start" "$1" "$box" "$boxes_file" >> steps.tsv <<'PY'
import json, pathlib, re, sys, time
t = round(time.time() - float(sys.argv[1]), 2)
name, raw_box, boxes_path = sys.argv[2], sys.argv[3].strip(), sys.argv[4].strip()
cols = [f"{t:.1f}", name]
m = re.fullmatch(r"(?:坐标\s+)?(\d+),(\d+),(\d+),(\d+)", raw_box)
if m:
    coords = [int(v) for v in m.groups()]
    cols.append(f"坐标 {','.join(m.groups())}")
    if boxes_path:
        p = pathlib.Path(boxes_path)
        data = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"named": {}, "clicks": []}
        data.setdefault("named", {})[name] = {"t": t, "box": coords}
        data.setdefault("clicks", [])
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
print("\t".join(cols))
PY
