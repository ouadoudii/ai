#!/usr/bin/env bash
set -euo pipefail
umask 077
DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
TMP="$(mktemp -d "${RUNNER_TEMP:-/tmp}/rhythm-pilot-preflight.XXXXXXXX")"
trap 'rm -rf -- "$TMP"' EXIT
printf '{"replacement":"location.trim() || UNKNOWN"}\n' > "$TMP/correct"
printf '{"replacement":"location.trim() ?? UNKNOWN"}\n' > "$TMP/wrong"
printf '{"replacement":"location.trim() || HOME"}\n' > "$TMP/noop"
printf '{"replacement":"UNKNOWN","replacement":"location.trim() || UNKNOWN"}\n' > "$TMP/duplicate"
printf '{"replacement":"location.trim() || UNKNOWN","path":"meal-location.mjs"}\n' > "$TMP/extra"
printf '{"replacement":"location.trim() || UNKNOWN"} trailing\n' > "$TMP/trailing"
printf '%0300d' 0 > "$TMP/oversized"
for name in correct wrong noop duplicate extra trailing oversized; do
  status=0
  log="$(bash "$DIR/run.sh" --validate-fixture-response "$TMP/$name" 2>&1)" || status=$?
  [[ "$log" == *'baseline=expected_red'* ]] || { echo "failed_baseline_case=$name"; exit 1; }
  if [[ "$name" == correct ]]; then
    [[ "$status" == 0 && "$log" == *'acceptance=6_pass'* && "$log" != *'local_cpu_model_patch=verified'* ]] || exit 1
  elif [[ "$name" == wrong ]]; then
    [[ "$status" == 1 && "$log" == *'patch_failed_acceptance'* ]] || exit 1
  else
    [[ "$status" == 1 && "$log" == *'proposal_rejected'* ]] || exit 1
  fi
  printf 'preflight_case=%s verified\n' "$name"
done
printf 'preflight=7_pass inference=not_exercised\n'
