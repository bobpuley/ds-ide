"""Integration test - FR-DEV-56: a TCA9534 in the real effect_emu.

The fixture mirrors input P0 onto output P7 of an expander at 0x21. Expander
pins use the digital pin numbers after the board's 64 GPIO slots:
64 + slot * 8 + pin, so P0 is btn72 and P7 is led gpioPin 79.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "helpers"))
from build import cmake_build, REPO_ROOT
from runner import run_emulator

FIXTURE   = os.path.join(REPO_ROOT, "tests/runtime/fixtures/tca9534.cpp")
BUILD_DIR = os.path.join(REPO_ROOT, ".ds-ide/build/test-tca9534")
SOCKET    = "/tmp/daisy_emu_tca9534_test.sock"

P0, P7 = 72, 79


def wait_led(client, lit: bool, budget: int = 600) -> None:
    for _ in range(budget):
        msg = client.recv_one()
        if msg.get("type") == "led" and msg.get("gpioPin") == P7 and msg.get("lit") is lit:
            return
    raise AssertionError(f"no led message with gpioPin {P7}, lit {lit}")


def main() -> int:
    print("=== test_tca9534 (FR-DEV-56) ===")
    assert cmake_build(FIXTURE, BUILD_DIR), "tca9534 fixture build failed"
    exe = os.path.join(BUILD_DIR, "effect_emu")
    with run_emulator(exe, SOCKET) as client:
        wait_led(client, False)
        print("  PASS  released -> output low")
        client.send({"type": "controlValue", "id": f"btn{P0}", "value": 1})
        wait_led(client, True)
        print("  PASS  pressed -> output high")
        client.send({"type": "controlSnapshot", "values": {f"btn{P0}": 0}})
        wait_led(client, False)
        print("  PASS  released by a snapshot -> output low")
    return 0


if __name__ == "__main__":
    sys.exit(main())
