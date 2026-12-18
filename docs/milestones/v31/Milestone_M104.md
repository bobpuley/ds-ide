# M104 — Selectable Sample Rate

**Version:** 0.29.1
**Status:** planned
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Honour `SetAudioSampleRate` in the emulator, including v9's new `SAI_192KHZ`. The effect runs at the rate it asks for, and host audio is resampled at the edge. After this milestone an effect that sets 96 or 192 kHz (or 8–32 kHz) hears and reports that rate, and the scope, spectrum, generators, WAV input and recording all stay correct.

## Sprint Tasks

### [ ] feat: Add SaiHandle sample rates and SetAudioSampleRate to the shim (FR-DEV-52)

**Affected files:** `emulator/shim/include/daisy/daisy_seed_class.h`, `emulator/shim/include/daisy/audio_handle.h`, `emulator/shim/src/daisy_seed.cpp`, `emulator/runtime/emulator_state.h`, `tests/start-audio/`

**DoD:**
- `SaiHandle::Config::SampleRate` matches v9 (`SAI_8KHZ` … `SAI_192KHZ`); `DaisySeed::SetAudioSampleRate()` has v9's signature
- `AudioSampleRate()` and `AudioCallbackRate()` report values consistent with the requested rate and block size
- Calling it after `StartAudio()` behaves the way v9 does (documented)
- A hardware-build probe using it compiles against v9

---

### [ ] feat: Resample host audio between device rate and effect rate (FR-DEV-52)

The emulator assumes one 48 kHz rate everywhere.

**Affected files:** `emulator/runtime/audio_engine.cpp`, `emulator/runtime/audio_engine.h`, `emulator/runtime/block_adapter.h`, `emulator/runtime/core_audio_device.cpp`, `emulator/runtime/audio_device_rtaudio.cpp`, `tests/audio-engine/`

**DoD:**
- The effect callback runs at the requested rate while the host device runs at its own rate
- The resampler is preallocated, does no allocation, locking or blocking I/O on the RT thread, and is bypassed when the rates are equal
- A sine through a passthrough effect at each rate comes out at the same frequency, with no xruns in the test run
- TSAN/ASAN suites pass

---

### [ ] feat: Make generators, WAV, recording, scope and spectrum use the effect rate (FR-DEV-52)

**Affected files:** `emulator/runtime/input_generators.cpp`, `emulator/runtime/wav_reader.cpp`, `emulator/runtime/session_recorder.cpp`, `emulator/runtime/scope_capture.h`, `src/webview/scope/`, `src/webview/scope-webview.ts`

**DoD:**
- A 1 kHz generator reads 1 kHz on the scope time base and on the spectrum axis at 8, 48 and 192 kHz
- WAV input plays at the correct pitch whatever the effect rate; recordings store the effect rate
- The effect rate reaches the extension in existing metadata (no new message type)
