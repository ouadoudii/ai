#!/usr/bin/env bash
set -euo pipefail
umask 077
DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
MODE="${1:-}"
[[ "$MODE" == --validate-fixture-response && $# == 2 ]] || { echo 'invalid_mode'; exit 2; }
START="$(date +%s)"
WORK="$(mktemp -d "${RUNNER_TEMP:-/tmp}/rhythm-cpu-pilot.XXXXXXXX")"
trap 'code=$?; rm -rf -- "$WORK"; printf "mode=%s elapsed_seconds=%d exit=%d\n" "$MODE" "$(( $(date +%s) - START ))" "$code"' EXIT
GIT_BIN="$(command -v git)"
NODE_BIN="$(command -v node)"
PYTHON_BIN="$(command -v python3)"
mkdir "$WORK/home" "$WORK/repo"
# New synthetic repository only, no hooks, global config, workspace remote, or credentials.
g() { env -i "PATH=/usr/local/bin:/usr/bin:/bin" HOME="$WORK/home" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null "$GIT_BIN" "$@"; }
n() { env -i HOME="$WORK/home" PATH=/usr/local/bin:/usr/bin:/bin "$NODE_BIN" "$1"; }
cp -- "$DIR/fixture/meal-location.mjs" "$DIR/fixture/acceptance.mjs" "$WORK/repo/"
g -C "$WORK/repo" init -q -b fixture
g -C "$WORK/repo" add -- meal-location.mjs acceptance.mjs
g -C "$WORK/repo" -c user.name='Rhythm fixture' -c user.email='fixture@invalid.example' -c core.hooksPath=/dev/null commit -qm 'Synthetic test baseline'
g -C "$WORK/repo" worktree add -q --detach "$WORK/tree" HEAD

status=0
baseline="$(n "$WORK/tree/acceptance.mjs" 2>"$WORK/test.err")" || status=$?
[[ "$status" == 42 && "$baseline" == expected_home_default_regression && ! -s "$WORK/test.err" ]] || { echo 'baseline_not_expected_failure'; exit 1; }
printf 'baseline=expected_red\n'

head -c 257 -- "$2" >"$WORK/response.json"

"$PYTHON_BIN" -I "$DIR/guard.py" "$WORK/tree/meal-location.mjs" "$WORK/response.json" >"$WORK/change.patch"
g -C "$WORK/tree" apply --check --index -- "$WORK/change.patch"
g -C "$WORK/tree" apply -- "$WORK/change.patch"
[[ "$(g -C "$WORK/tree" diff --name-only)" == meal-location.mjs ]] || { echo 'unexpected_changed_file'; exit 1; }
[[ -z "$(g -C "$WORK/tree" ls-files --others --exclude-standard)" ]] || { echo 'unexpected_untracked_output'; exit 1; }
g -C "$WORK/tree" diff --check
accepted="$(n "$WORK/tree/acceptance.mjs" 2>"$WORK/test.err")" || { echo 'patch_failed_acceptance'; exit 1; }
[[ "$accepted" == six_acceptance_cases_pass && ! -s "$WORK/test.err" ]] || exit 1
printf 'patch_scope=synthetic_fixture_only\nacceptance=6_pass\n'
