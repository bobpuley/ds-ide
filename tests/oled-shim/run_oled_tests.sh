#!/usr/bin/env bash
# OLED shim unit test (M46, FR-DEV-14).
#
# Compiles the OledDisplay shim with an in-process harness (its own g_state)
# and runs it. Exercises the SSD1306 page-based framebuffer layout, pixel
# primitives, and Update()'s frame emission into the dedicated oled_queue —
# without IPC or the audio engine.
#
# Exit code: 0 = all pass, 1 = one or more failures.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME_DIR="${REPO_ROOT}/emulator/runtime"
SHIM_INCLUDE="${REPO_ROOT}/emulator/shim/include"
SHIM_SRC="${REPO_ROOT}/emulator/shim/src"
TEST_SRC="${REPO_ROOT}/tests/oled-shim/test_oled.cpp"
BUILD_DIR="$(mktemp -d)"

trap 'rm -rf "${BUILD_DIR}"' EXIT

CXX="${CXX:-clang++}"
CXXFLAGS=(-std=c++17 -O0 -g -Wall -Wextra -Wno-unused-parameter
          -I"${RUNTIME_DIR}" -I"${SHIM_INCLUDE}")

echo "=== OLED shim unit tests ==="
echo "Compiler : $(${CXX} --version | head -1)"
echo ""

BIN="${BUILD_DIR}/test_oled"
"${CXX}" "${CXXFLAGS[@]}" -pthread -o "${BIN}" \
    "${TEST_SRC}" "${SHIM_SRC}/oled_display.cpp" \
    "${RUNTIME_DIR}/session_recorder.cpp" "${RUNTIME_DIR}/platform_file.cpp" "${RUNTIME_DIR}/session_player.cpp" "${RUNTIME_DIR}/wav_reader.cpp"

"${BIN}"

# FR-DEV-49: as with real libDaisy, daisy_seed.h declares OledDisplay but not
# the SSD130x driver types — an OLED declared without
# #include "dev/oled_ssd130x.h" must not compile, and with it must.
echo ""
echo "=== OLED header parity (FR-DEV-49) ==="
cat > "${BUILD_DIR}/without_include.cpp" <<'EOF_CPP'
#include "daisy_seed.h"
using namespace daisy;
OledDisplay<SSD130xI2c128x64Driver> oled;
EOF_CPP
cat > "${BUILD_DIR}/with_include.cpp" <<'EOF_CPP'
#include "daisy_seed.h"
#include "dev/oled_ssd130x.h"
using namespace daisy;
OledDisplay<SSD130xI2c128x64Driver> oled_i2c;
OledDisplay<SSD130x4WireSpi128x64Driver> oled_spi;
EOF_CPP
parity_fail=0
if "${CXX}" "${CXXFLAGS[@]}" -fsyntax-only "${BUILD_DIR}/without_include.cpp" 2>/dev/null; then
  echo "  FAIL  an OLED compiles without dev/oled_ssd130x.h (libDaisy rejects it)"; parity_fail=1
else
  echo "  PASS  an OLED without dev/oled_ssd130x.h does not compile"
fi
if "${CXX}" "${CXXFLAGS[@]}" -fsyntax-only "${BUILD_DIR}/with_include.cpp"; then
  echo "  PASS  an OLED with dev/oled_ssd130x.h compiles on both buses"
else
  echo "  FAIL  an OLED with dev/oled_ssd130x.h does not compile"; parity_fail=1
fi
exit "${parity_fail}"
