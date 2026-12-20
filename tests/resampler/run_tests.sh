#!/usr/bin/env bash
# Resampler / RateAdapter unit tests (M104, FR-DEV-52): the effect runs at the
# rate it asked for while the host device runs at its own rate.
# Exit code: 0 = all pass, 1 = one or more failures.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${REPO_ROOT}/emulator/runtime"
BUILD_DIR="$(mktemp -d)"
trap 'rm -rf "${BUILD_DIR}"' EXIT

CXX="${CXX:-clang++}"
CXXFLAGS=(-std=c++17 -O2 -g -Wall -Wextra -Wshadow -I"${RUNTIME_DIR}")
# SANITIZE=address,undefined bash tests/resampler/run_tests.sh for an ASan run.
if [ -n "${SANITIZE:-}" ]; then CXXFLAGS+=(-fsanitize="${SANITIZE}" -fno-omit-frame-pointer); fi

echo "=== Resampler / RateAdapter unit tests ==="
echo "Compiler : $(${CXX} --version | head -1)"
echo ""

BIN="${BUILD_DIR}/test_resampler"
"${CXX}" "${CXXFLAGS[@]}" -o "${BIN}" "${REPO_ROOT}/tests/resampler/test_resampler.cpp"
"${BIN}"
