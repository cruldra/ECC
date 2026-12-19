#!/bin/bash
# Watchdog for the segment being recorded. Run it in the background right after rec.sh.
# If the ffmpeg encoder for that file exits (agent-browser drops it when the encoder falls behind
# under load, and only reports it at `record stop`), restart into the next part file and exit,
# so the background-task notification tells you it happened.
# File size is no signal: recording is variable frame rate, a static page writes nothing for minutes.
#   watch.sh <session> <segment-name> [part]
cd "${VIDEO_DIR:-$PWD}"
S=$1; NAME=$2; PART=${3:-1}
BASE="$NAME$([ "$PART" -gt 1 ] && echo "-p$PART").mkv"
HERE=$(cd "$(dirname "$0")" && pwd)
miss=0
while sleep 5; do
  if pgrep -f "ffmpeg.*$BASE" >/dev/null; then miss=0; else miss=$((miss+1)); fi
  if [ $miss -ge 2 ]; then
    echo "$(date +%T) recording dropped: encoder for $BASE exited, continuing in part $((PART+1))" | tee -a rec-alerts.log
    agent-browser --session "$S" record stop 2>&1 | tail -1
    "$HERE/rec.sh" "$S" "$NAME" $((PART+1))
    "$HERE/mark.sh" "(resumed)"
    echo "next: $HERE/watch.sh $S $NAME $((PART+1))"
    exit 3
  fi
done
