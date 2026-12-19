#!/bin/bash
# Log the current step at its second in the segment being recorded (steps.tsv), for the edit and the script.
#   mark.sh "<step name>"
cd "${VIDEO_DIR:-$PWD}"
start=$(cat record_start)
python3 - "$start" "$1" >> steps.tsv <<'PY'
import sys, time
print(f"{time.time() - float(sys.argv[1]):.1f}\t{sys.argv[2]}")
PY
