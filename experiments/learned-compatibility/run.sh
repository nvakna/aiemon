#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
both() {
  node "$1" ja "${@:2}" & local ja=$!
  node "$1" en "${@:2}" & local en=$!
  local status=0
  wait "$ja" || status=1
  wait "$en" || status=1
  return "$status"
}
case "${1:-all}" in
 all)
   both encode.mjs
   bash prepare.sh
   both encode.mjs --swaps --checks --frames
   ;;
 cached) bash prepare.sh ;;
 replay) ;;
 *) echo 'Usage: bash run.sh [all|cached|replay]' >&2; exit 2 ;;
esac
if [[ "${1:-all}" != replay ]]; then
  both augment.mjs
  node train.mjs
fi
node evaluate.mjs | tee scores.log
node validate.mjs
if [[ "${1:-all}" == all ]]; then both frames.mjs; fi
node --test experiment.test.mjs
