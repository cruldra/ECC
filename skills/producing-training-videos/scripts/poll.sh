#!/bin/bash
# Wait while the page shows a "busy" text (e.g. an agent's stop button), then print the page's tail.
#   poll.sh <session> "<busy text>" [max seconds, default 1200]
S=$1; BUSY=$2; limit=${3:-1200}
for ((t=0; t<limit; t+=20)); do
  agent-browser --session "$S" snapshot -c 2>&1 | grep -qF "$BUSY" || { echo "[$t s] idle"; break; }
  sleep 20
done
agent-browser --session "$S" snapshot -c 2>&1 | tail -60
