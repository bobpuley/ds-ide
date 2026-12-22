#!/usr/bin/env bash
# M1 runtime integration tests.
# Builds bypass (+ Osc if DaisySP available) then runs all three test suites.
#
# Environment:
#   DAISYSP_DIR  — path to DaisySP Source/ directory (optional; Osc test skipped if absent)
#
# Exit code: 0 = all pass, 1 = any failure.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TESTS_DIR="${REPO_ROOT}/tests/runtime"
PYTHON="${PYTHON:-python3}"

pass=0; fail=0

run_test() {
    local label="$1"
    local script="$2"
    echo ""
    if "${PYTHON}" "${TESTS_DIR}/${script}"; then
        echo "  → ${label}: PASS"
        ((pass++)) || true
    else
        echo "  → ${label}: FAIL"
        ((fail++)) || true
    fi
}

echo "=== M1/M7 runtime integration tests ==="
echo "Python : $("${PYTHON}" --version)"
echo "Repo   : ${REPO_ROOT}"
[ -n "${DAISYSP_DIR:-}" ] && echo "DaisySP: ${DAISYSP_DIR}" || echo "DaisySP: (not set — Osc/inout tests will auto-detect or skip)"
echo ""

run_test "bypass (out==in)"        "test_bypass.py"
run_test "determinism (NFR-6)"     "test_determinism.py"
run_test "Osc (oscillator)"        "test_osc.py"
run_test "inout (AC-8 block-form)" "test_inout.py"
run_test "WAV input (AC-10)"       "test_wav.py"
run_test "buttons + LED (AC-11)"   "test_buttons.py"
run_test "config reload (FR-EMU-7)" "test_config_reload.py"
run_test "shutdown recording (FR-EMU-8)" "test_shutdown_recording.py"
run_test "scope capture (FR-SCI-14b)" "test_scope_capture.py"
run_test "input generators (FR-GEN-3)" "test_generators.py"
run_test "TCP transport (FR-WIN-IPC-1)" "test_tcp_transport.py"
run_test "block size + two-thread telemetry (FR-EMU-12/13)" "test_block_telemetry.py"
run_test "effect sample rate (FR-DEV-52)" "test_sample_rate.py"
run_test "TCA9534 expander (FR-DEV-56)" "test_tca9534.py"
run_test "board version launch arg + Logger (FR-DEV-53/54)" "test_board_version.py"

echo ""
echo "Results: ${pass} passed, ${fail} failed."
[[ "${fail}" -eq 0 ]]
