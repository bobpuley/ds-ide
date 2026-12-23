"""Integration test — FR-DEV-53/54: the real effect_emu takes
`--board-version <NAME>` after the transport argument and the effect's
CheckBoardVersion() returns it; DaisySeed::PrintLine and Logger<LOGGER_UART>
print to the effect's stdout and Logger<LOGGER_NONE> prints nothing.

The effect's stdout is read after a SIGTERM (the shutdown path flushes stdio), and
once after a hard kill (no flush at exit): each line has to be written when it is
printed, or the extension shows it late.
"""
import os
import signal
import subprocess
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "helpers"))
from build import cmake_build, REPO_ROOT

BUILD_DIR = os.path.join(REPO_ROOT, ".ds-ide/build/test-board-version")
FIXTURE   = os.path.join(REPO_ROOT, "tests/runtime/fixtures/board_version.cpp")
SOCKET    = "/tmp/daisy_emu_board_version_test.sock"

CASES = [
    (None, 1),                 # no argument: DAISY_SEED_1_1
    ("DAISY_SEED", 0),
    ("DAISY_SEED_1_1", 1),
    ("DAISY_SEED_2_DFM", 2),
    ("DAISY_SEED_1_2", 3),
    ("DAISY_SEED_3", 4),
    ("NOT_A_BOARD", 1),        # unknown: keeps the default
]


def run_and_collect(exe: str, board, hard_kill: bool = False):
    if os.path.exists(SOCKET):
        os.unlink(SOCKET)
    args = [exe, SOCKET] + (["--board-version", board] if board else [])
    proc = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        deadline = time.time() + 5.0
        while not os.path.exists(SOCKET) and time.time() < deadline and proc.poll() is None:
            time.sleep(0.05)
        time.sleep(0.5)
        if hard_kill:
            proc.kill()
        else:
            proc.send_signal(signal.SIGTERM)
        out, err = proc.communicate(timeout=5)
    finally:
        if proc.poll() is None:
            proc.kill()
        if os.path.exists(SOCKET):
            os.unlink(SOCKET)
    return out.decode(errors="replace"), err.decode(errors="replace")


def main() -> int:
    print("=== test_board_version (FR-DEV-53/54) ===")
    assert cmake_build(FIXTURE, BUILD_DIR), "board-version test fixture build failed"
    exe = os.path.join(BUILD_DIR, "effect_emu")
    assert os.path.isfile(exe), f"effect_emu not found at {exe}"
    for board, want in CASES:
        out, err = run_and_collect(exe, board)
        label = board or "(no --board-version)"
        assert f"BOARD={want}\r\n" in out, f"{label}: expected BOARD={want}, stdout {out!r}"
        assert f"UART_BOARD={want}\r\n" in out, f"{label}: Logger<LOGGER_UART> line missing, stdout {out!r}"
        assert "MUTED" not in out, f"{label}: LOGGER_NONE printed"
        if board == "NOT_A_BOARD":
            assert "unknown --board-version" in err, f"no stderr note for an unknown board: {err!r}"
        print(f"  PASS  {label}: CheckBoardVersion() = {want}, PrintLine and Logger<LOGGER_UART> printed")
    out, _ = run_and_collect(exe, None, hard_kill=True)
    assert "BOARD=1\r\n" in out and "UART_BOARD=1\r\n" in out, f"output held back until exit, stdout {out!r}"
    print("  PASS  PrintLine and Logger output is written as it is printed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
