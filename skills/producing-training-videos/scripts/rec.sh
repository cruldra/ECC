#!/bin/bash
# Start a recording segment, restart into the next part file, or stop.
#   rec.sh <session> <segment-name> [part]   start (part 1) or restart into <segment-name>-p<part>.mkv
#   rec.sh stop <session>                    stop, encode, and end that session's watchdog
# Run from the video work directory (VIDEO_DIR overrides). record.mjs records at 60 fps; its log is raw/<segment>.log.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
cd "${VIDEO_DIR:-$PWD}"
if [ "$1" = stop ]; then
  STATE=".rec-$2"
  [ -f "$STATE" ] || { echo "session $2 is not recording" >&2; exit 1; }
  { read -r PID; read -r FILE; } < "$STATE"
  rm "$STATE" # watch.sh takes a missing state file as an intended stop
  if kill -TERM "$PID" 2>/dev/null; then
    while kill -0 "$PID" 2>/dev/null; do sleep 0.2; done
  elif [ ! -s "$FILE" ]; then
    node "$HERE/record.mjs" --encode "$FILE" >> "${FILE%.mkv}.log" 2>&1 || true
  fi
  tail -1 "${FILE%.mkv}.log"
  [ -s "$FILE" ]
  exit $?
fi
S=$1; NAME=$2; PART=${3:-1}
mkdir -p raw
SUFFIX=""
[ "$PART" -gt 1 ] && SUFFIX="-p$PART"
FILE="$PWD/raw/$NAME$SUFFIX.mkv"
[ -e "$FILE" ] && { echo "$FILE exists: pick another name, recordings are never overwritten" >&2; exit 1; }
rm -f "${FILE%.mkv}.frames/start"
CDP=$(agent-browser --session "$S" get cdp-url | tail -1)
URL=$(agent-browser --session "$S" get url | tail -1)
nohup node "$HERE/record.mjs" "$CDP" "$FILE" "$URL" > "${FILE%.mkv}.log" 2>&1 &
PID=$!
for _ in $(seq 100); do
  [ -s "${FILE%.mkv}.frames/start" ] && break
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.1
done
[ -s "${FILE%.mkv}.frames/start" ] || { echo "recording did not start:" >&2; cat "${FILE%.mkv}.log" >&2; exit 1; }
printf '%s\n%s\n' "$PID" "$FILE" > ".rec-$S"
cp "${FILE%.mkv}.frames/start" record_start
printf '\n# %s\n' "$(basename "$FILE")" >> steps.tsv
