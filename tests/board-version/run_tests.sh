#!/usr/bin/env bash
# DaisySeed::CheckBoardVersion + --board-version launch argument (M105 / FR-DEV-53).
#
# Exit code: 0 = all pass, 1 = one or more failures.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${REPO_ROOT}/emulator/runtime"
SHIM_SRC_DIR="${REPO_ROOT}/emulator/shim/src"
SHIM_INCLUDE="${REPO_ROOT}/emulator/shim/include"
TESTS_DIR="${REPO_ROOT}/tests/board-version"
BUILD_DIR="$(mktemp -d)"

trap 'rm -rf "${BUILD_DIR}"' EXIT

CXX="${CXX:-clang++}"
CXXFLAGS=(-std=c++17 -O0 -g -Wall -Wextra -Wno-unused-parameter -I"${SHIM_INCLUDE}" -I"${RUNTIME_DIR}" -pthread)

echo "=== Board version unit tests ==="
echo "Compiler: $(${CXX} --version | head -1)"
echo ""

BIN="${BUILD_DIR}/test_board_version"
"${CXX}" "${CXXFLAGS[@]}" -o "${BIN}" \
    "${TESTS_DIR}/test_board_version.cpp" "${SHIM_SRC_DIR}/daisy_seed.cpp" "${SHIM_SRC_DIR}/led.cpp" \
    "${RUNTIME_DIR}/session_recorder.cpp" "${RUNTIME_DIR}/platform_file.cpp" "${RUNTIME_DIR}/session_player.cpp"

"${BIN}"
