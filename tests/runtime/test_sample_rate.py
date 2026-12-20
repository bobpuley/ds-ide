"""Integration test — FR-DEV-52: an effect's SetAudioSampleRate() reaches the
extension through the existing metadata.

The fixture sets 8 kHz before StartAudio(), then 96 kHz while running. The
spectrum's binHz and the peak of a 997 Hz generator follow the effect rate,
and the change while running sends a sample_rate_after_start warning and a
status message carrying the new rate.
"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "helpers"))
from build import cmake_build, REPO_ROOT
from runner import run_emulator

BUILD_DIR = os.path.join(REPO_ROOT, ".ds-ide/build/test-sample-rate")
FIXTURE   = os.path.join(REPO_ROOT, "tests/runtime/fixtures/sample_rate.cpp")
SOCKET    = "/tmp/daisy_emu_sample_rate_test.sock"

N_FFT = 1024
FREQ  = 997.0


def spectrum_peak_hz(msg: dict) -> float:
    mags = msg["in_fft"]
    peak = max(range(len(mags)), key=lambda i: mags[i])
    return peak * msg["binHz"]


def test_effect_rate_reaches_extension(exe: str) -> None:
    with run_emulator(exe, SOCKET) as client:
        client.send({"type": "generator", "kind": "sine", "freq": FREQ, "amp": 0.5})
        client.send({"type": "transport", "action": "start"})

        # Phase 1: 8 kHz, set before StartAudio().
        spec = client.recv_type("spectrum", max_msgs=3000)
        assert abs(spec["binHz"] - 8000 / N_FFT) < 0.01, f"binHz {spec['binHz']} at 8 kHz"
        assert abs(spectrum_peak_hz(spec) - FREQ) <= spec["binHz"], (
            f"8 kHz: peak at {spectrum_peak_hz(spec):.1f} Hz")
        print(f"  PASS  8 kHz effect: binHz {spec['binHz']:.3f}, peak {spectrum_peak_hz(spec):.1f} Hz")

        # Phase 2: the fixture switches to 96 kHz while running.
        warned, status_rate, spec96 = False, None, None
        deadline = time.time() + 12.0
        while time.time() < deadline and not (warned and status_rate and spec96):
            msg = client.recv_one()
            t = msg.get("type")
            if t == "event" and msg.get("kind") == "sample_rate_after_start":
                assert msg.get("engineSampleRate") == 96000, msg
                warned = True
            elif t == "status" and msg.get("sampleRate") == 96000:
                status_rate = msg["sampleRate"]
            elif t == "spectrum" and status_rate and abs(msg["binHz"] - 96000 / N_FFT) < 0.01:
                spec96 = msg
        assert warned, "no sample_rate_after_start warning for a change while running"
        assert status_rate == 96000, "no status message with the new effect rate"
        assert spec96 is not None, "no spectrum at 96 kHz after the change"
        assert abs(spectrum_peak_hz(spec96) - FREQ) <= spec96["binHz"], (
            f"96 kHz: peak at {spectrum_peak_hz(spec96):.1f} Hz")
        print(f"  PASS  96 kHz after StartAudio(): warning + status {status_rate}, "
              f"binHz {spec96['binHz']:.3f}, peak {spectrum_peak_hz(spec96):.1f} Hz")


def main() -> int:
    print("=== test_sample_rate (FR-DEV-52 effect rate) ===")
    assert cmake_build(FIXTURE, BUILD_DIR), "sample-rate test fixture build failed"
    exe = os.path.join(BUILD_DIR, "effect_emu")
    assert os.path.isfile(exe), f"effect_emu not found at {exe}"
    test_effect_rate_reaches_extension(exe)
    return 0


if __name__ == "__main__":
    sys.exit(main())
