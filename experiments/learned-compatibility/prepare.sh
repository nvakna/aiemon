#!/bin/bash
set -eu
cd "$(dirname "$0")"
pids=()
for lang in ja en; do
 for p in 0 1 2 3; do
  node extract.mjs "$lang" "$p" 4 > "$lang-$p.log" 2>&1 &
  pids+=($!)
 done
done
status=0
for pid in "${pids[@]}"; do wait "$pid" || status=1; done
tail -n 3 *-?.log
exit "$status"
