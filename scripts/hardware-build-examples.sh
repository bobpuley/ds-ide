#!/usr/bin/env bash
# Builds every bundled example and every hardware probe for the real Daisy
# Seed (FR-HW-6): arm-none-eabi-gcc against a built libDaisy and DaisySP.
#
# Needs LIBDAISY_DIR (with build/libdaisy.a) and DAISYSP_DIR (with
# build/libdaisysp.a), both absolute. Each project is copied into a scratch
# directory with a generated libDaisy-style Makefile, so the checkout stays
# clean. Every project is built even after a failure; the script exits
# non-zero if any compile or link failed.
#
#   LIBDAISY_DIR=… DAISYSP_DIR=… scripts/hardware-build-examples.sh [work-dir]
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

: "${LIBDAISY_DIR:?set LIBDAISY_DIR to a built libDaisy checkout}"
: "${DAISYSP_DIR:?set DAISYSP_DIR to a built DaisySP checkout}"
for f in "$LIBDAISY_DIR/core/Makefile" "$LIBDAISY_DIR/build/libdaisy.a" "$DAISYSP_DIR/build/libdaisysp.a"; do
  [ -f "$f" ] || { echo "error: $f not found (build libDaisy and DaisySP first)" >&2; exit 2; }
done
command -v arm-none-eabi-gcc >/dev/null || { echo "error: arm-none-eabi-gcc not on PATH" >&2; exit 2; }

WORK="${1:-$(mktemp -d)}"
mkdir -p "$WORK/examples" "$WORK/probes"

# A libDaisy-style Makefile for one project (TARGET = folder name).
write_makefile() { # <dir> <source.cpp>
  local dir="$1" src="$2"
  cat > "$dir/Makefile" <<EOF
TARGET = $(basename "$dir")
CPP_SOURCES = $src
LIBDAISY_DIR = $LIBDAISY_DIR
DAISYSP_DIR = $DAISYSP_DIR
USE_FATFS = 1
C_INCLUDES += -I\$(DAISYSP_DIR)/Source
LIBS += -ldaisysp
LIBDIR += -L\$(DAISYSP_DIR)/build
SYSTEM_FILES_DIR = \$(LIBDAISY_DIR)/core
include \$(SYSTEM_FILES_DIR)/Makefile
EOF
}

failed=()
passed=()

build_project() { # <dir>
  local dir="$1" name src
  name="$(basename "$dir")"
  src="$(cd "$dir" && ls ./*.cpp 2>/dev/null | head -n 1)"
  if [ -z "$src" ]; then
    echo "error: $name has no .cpp source" >&2
    failed+=("$name"); return
  fi
  write_makefile "$dir" "${src#./}"
  echo "::group::$name"
  if make -C "$dir" -j4; then passed+=("$name"); else failed+=("$name"); fi
  echo "::endgroup::"
}

for ex in "$ROOT"/examples/*/; do
  name="$(basename "$ex")"
  rm -rf "${WORK:?}/examples/$name"
  cp -R "$ex" "$WORK/examples/$name"
  rm -rf "$WORK/examples/$name/.ds-ide" "$WORK/examples/$name/build"
  build_project "$WORK/examples/$name"
done

rm -rf "${WORK:?}/probes"
mkdir -p "$WORK/probes"
probes="$(cd "$ROOT" && npx --no-install tsx scripts/gen-hardware-probe.ts "$WORK/probes")" \
  || { echo "error: probe generation failed" >&2; exit 1; }
while IFS= read -r dir; do
  [ -n "$dir" ] && build_project "$dir"
done <<< "$probes"

echo
echo "hardware-build: ${#passed[@]} built, ${#failed[@]} failed"
for n in "${passed[@]+"${passed[@]}"}"; do echo "  ok    $n"; done
for n in "${failed[@]+"${failed[@]}"}"; do echo "  FAIL  $n"; done
[ "${#failed[@]}" -eq 0 ]
