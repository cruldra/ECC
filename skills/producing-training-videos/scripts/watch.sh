#!/bin/bash
# Watchdog for the segment being recorded. Run it in the background right after rec.sh.
# If the recorder exits on its own (browser or tab closed, killed under load), encode the frames it left on disk,
# restart into the next part file and exit, so the background-task notification tells you it happened.
# File size is no signal: a static page sends no frames for minutes.
#   watch.sh <session> <segment-name> [part]
HERE=$(cd "$(dirname "$0")" && pwd)
cd "${VIDEO_DIR:-$PWD}"
S=$1; NAME=$2; PART=${3:-1}
STATE=".rec-$S"
while sleep "${WATCH_INTERVAL:-5}"; do
  [ -f "$STATE" ] || exit 0
  { read -r PID; read -r FILE; } < "$STATE"
  kill -0 "$PID" 2>/dev/null && continue
  echo "$(date +%T) recording dropped: recorder for $(basename "$FILE") exited, continuing in part $((PART+1))" | tee -a rec-alerts.log
  "$HERE/rec.sh" stop "$S"
  "$HERE/rec.sh" "$S" "$NAME" $((PART+1)) || exit 4
  "$HERE/mark.sh" "(resumed)"
  echo "next: $HERE/watch.sh $S $NAME $((PART+1))"
  exit 3
done
