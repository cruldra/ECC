#!/bin/bash
# Start a recording segment, restart into the next part file, or stop.
#   rec.sh <session> <segment-name> [part]   start (part 1) or restart into <segment-name>-p<part>.mkv
#   rec.sh stop <session>                    stop and kill that session's watchdog
# Run from the video work directory (VIDEO_DIR overrides). Files go to raw/ as absolute paths,
# because agent-browser resolves relative paths against its daemon's cwd and fails silently.
set -e
cd "${VIDEO_DIR:-$PWD}"
if [ "$1" = stop ]; then
  pkill -f "watch.sh $2" 2>/dev/null || true
  agent-browser --session "$2" record stop
  exit $?
fi
S=$1; NAME=$2; PART=${3:-1}
mkdir -p raw
SUFFIX=""
[ "$PART" -gt 1 ] && SUFFIX="-p$PART"
FILE="$PWD/raw/$NAME$SUFFIX.mkv"
if [ "$PART" -gt 1 ]; then
  agent-browser --session "$S" record restart "$FILE" --fps 15 --cursor
else
  agent-browser --session "$S" record start "$FILE" --fps 15 --cursor
fi
python3 -c 'import time;print(f"{time.time():.1f}")' > record_start
printf '\n# %s\n' "$(basename "$FILE")" >> steps.tsv
