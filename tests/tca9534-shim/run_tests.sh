#!/usr/bin/env bash
# Tca9534 + I2CHandle shim unit tests (M106 / FR-DEV-56).
#
# Exit code: 0 = all pass, 1 = one or more failures.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${REPO_ROOT}/emulator/runtime"
SHIM_INCLUDE="${REPO_ROOT}/emulator/shim/include"
SHIM_SRC="${REPO_ROOT}/emulator/shim/src"
BUILD_DIR="$(mktemp -d)"

trap 'rm -rf "${BUILD_DIR}"' EXIT

CXX="${CXX:-clang++}"
CXXFLAGS=(-std=c++17 -O0 -g -Wall -Wextra -Wshadow -Wno-unused-parameter
          -fsanitize=address,undefined -fno-omit-frame-pointer
          -I"${RUNTIME_DIR}" -I"${SHIM_INCLUDE}" -pthread)

echo "=== TCA9534 shim unit tests ==="
echo "Compiler : $(${CXX} --version | head -1)"
echo ""

BIN="${BUILD_DIR}/test_tca9534"
"${CXX}" "${CXXFLAGS[@]}" -o "${BIN}" \
    "${REPO_ROOT}/tests/tca9534-shim/test_tca9534.cpp" "${SHIM_SRC}/tca9534.cpp" \
    "${RUNTIME_DIR}/session_recorder.cpp" "${RUNTIME_DIR}/platform_file.cpp" "${RUNTIME_DIR}/session_player.cpp" "${RUNTIME_DIR}/wav_reader.cpp"

"${BIN}"
