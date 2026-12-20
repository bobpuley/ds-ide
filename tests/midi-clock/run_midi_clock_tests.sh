#!/usr/bin/env bash
# MIDI clock unit test (M103, FR-MIDI-2): the emulator-side clock generator,
# its timing (10 s at 120 BPM) and its path into StartReceiveRt callbacks.
# Exit code: 0 = all pass, 1 = one or more failures.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${REPO_ROOT}/emulator/runtime"
SHIM_INCLUDE="${REPO_ROOT}/emulator/shim/include"
SHIM_SRC="${REPO_ROOT}/emulator/shim/src"
BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "${BUILD_DIR}"' EXIT

CXX="${CXX:-clang++}"
CXXFLAGS=(-std=c++17 -O2 -g -Wall -Wextra -Wno-unused-parameter
          -I"${RUNTIME_DIR}" -I"${SHIM_INCLUDE}")
# SANITIZE=thread bash tests/midi-clock/run_midi_clock_tests.sh for a TSan run.
if [ -n "${SANITIZE:-}" ]; then CXXFLAGS+=(-fsanitize="${SANITIZE}"); fi

echo "=== MIDI clock unit tests ==="
echo "Compiler : $(${CXX} --version | head -1)"
echo ""

BIN="${BUILD_DIR}/test_midi_clock"
"${CXX}" "${CXXFLAGS[@]}" -pthread -o "${BIN}" \
    "${REPO_ROOT}/tests/midi-clock/test_midi_clock.cpp" \
    "${RUNTIME_DIR}/midi_clock.cpp" "${RUNTIME_DIR}/midi_input.cpp" \
    "${SHIM_SRC}/midi_parser.cpp" "${SHIM_SRC}/midi_uart_handler.cpp" \
    "${RUNTIME_DIR}/session_recorder.cpp" "${RUNTIME_DIR}/platform_file.cpp" \
    "${RUNTIME_DIR}/session_player.cpp" "${RUNTIME_DIR}/wav_reader.cpp"

"${BIN}"
