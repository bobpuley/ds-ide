# M104 — Selectable Sample Rate

**Version:** 0.29.1
**Status:** in progress
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Honour `SetAudioSampleRate` in the emulator, including v9's new `SAI_192KHZ`. The effect runs at the rate it asks for, and host audio is resampled at the edge. After this milestone an effect that sets 96 or 192 kHz (or 8–32 kHz) hears and reports that rate, and the scope, spectrum, generators, WAV input and recording all stay correct.

## Sprint Tasks

### [x] feat: Add SaiHandle sample rates and SetAudioSampleRate to the shim (FR-DEV-52)

**Affected files:** `emulator/shim/include/daisy/daisy_seed_class.h`, `emulator/shim/include/daisy/audio_handle.h`, `emulator/shim/src/daisy_seed.cpp`, `emulator/runtime/emulator_state.h`, `tests/start-audio/`

**DoD:**
- `SaiHandle::Config::SampleRate` matches v9 (`SAI_8KHZ` … `SAI_192KHZ`); `DaisySeed::SetAudioSampleRate()` has v9's signature
- `AudioSampleRate()` and `AudioCallbackRate()` report values consistent with the requested rate and block size
- Calling it after `StartAudio()` behaves the way v9 does (documented)
- A hardware-build probe using it compiles against v9

---

### [x] feat: Resample host audio between device rate and effect rate (FR-DEV-52)

The emulator assumes one 48 kHz rate everywhere.

**Affected files:** `emulator/runtime/audio_engine.cpp`, `emulator/runtime/audio_engine.h`, `emulator/runtime/block_adapter.h`, `emulator/runtime/core_audio_device.cpp`, `emulator/runtime/audio_device_rtaudio.cpp`, `tests/audio-engine/`

**DoD:**
- The effect callback runs at the requested rate while the host device runs at its own rate
- The resampler is preallocated, does no allocation, locking or blocking I/O on the RT thread, and is bypassed when the rates are equal
- A sine through a passthrough effect at each rate comes out at the same frequency, with no xruns in the test run
- TSAN/ASAN suites pass

---

### [x] feat: Make generators, WAV, recording, scope and spectrum use the effect rate (FR-DEV-52)

**Affected files:** `emulator/runtime/input_generators.cpp`, `emulator/runtime/wav_reader.cpp`, `emulator/runtime/session_recorder.cpp`, `emulator/runtime/scope_capture.h`, `src/webview/scope/`, `src/webview/scope-webview.ts`

**DoD:**
- A 1 kHz generator reads 1 kHz on the scope time base and on the spectrum axis at 8, 48 and 192 kHz
- WAV input plays at the correct pitch whatever the effect rate; recordings store the effect rate
- The effect rate reaches the extension in existing metadata (no new message type)

## Implementation notes

- **Rate set after `StartAudio()`** (owner decision 2026-12-20): v9 documents "audio must be stopped for this to work"; on the board the SAI is re-initialised without restarting DMA. The emulator applies the new rate on the next block and emits a `sample_rate_after_start` warning event (shown in the scope's event log with the effect and device rates).
- The `config` IPC message's `sampleRate` sets the effect rate (as `SetAudioSampleRate` does); the `audioDevice` message's `sampleRate` sets the host device rate.
- A rate change sends a `status` message with the new effect rate (existing message type).
- **Resampler** (architecture ⚠️ assumption resolved): in-tree windowed-sinc (`emulator/runtime/resampler.h`) — Blackman window, 8 zero crossings per side, 256-phase table with linear interpolation, cutoff at 90 % of the lower Nyquist, exact rational stepping (no drift). `RateAdapter` (`block_adapter.h`) puts it on both sides of the existing `BlockAdapter` and bypasses it when the rates are equal. Measured (tests/resampler): 1 kHz in = 1 kHz out at every rate, level within 0.1 %, 30 kHz in a 192 kHz effect attenuated to −78 dB at 48 kHz, no underrun over 60 s with 1–2048-frame callbacks, no heap allocation.
- `sample_rate_mismatch` now compares the device's actual rate with the device rate it was opened at (an effect rate different from the device rate is expected and resampled).
- **Effect-rate plumbing:** generators, the WAV playhead, the recorder header, the FFT `binHz` and the full-rate capture `rate` already took the engine rate as a parameter, so they follow the effect rate without code changes (now covered by tests at 8–192 kHz). The extension reads the rate from `status` (existing message), so no extension code changed.
- **Scope decimation scales with the effect rate:** the streaming scope's `step` was fixed in samples, which left an 8 kHz effect's 1 kHz tone with 2 points per cycle and sent 4× the data at 192 kHz. It is now scaled by rate/48 kHz (1 at 8–16 kHz, 16 at 192 kHz with 48-frame blocks). A scope message is also sent early when the next block would not fit under the per-message sample cap or changes the step. This fixes a gap that already existed at 48 kHz (about 28 % of samples were dropped per message) and stops the first message after a rate change from mixing two steps.
