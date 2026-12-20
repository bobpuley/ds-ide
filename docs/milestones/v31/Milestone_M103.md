# M103 — MIDI Real-Time & Message Parity

**Version:** 0.29.0
**Status:** in progress
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Make the shim's MIDI model the same as libDaisy v9: every message type, the v9 enum order, `StartReceiveRt` for synchronous real-time delivery, and real-time bytes from the host bridge and from a new on-screen clock source. After this milestone, MIDI code written for v9 (clock-synced effects, pitch bend, aftertouch) builds and runs in the emulator, and the monitor labels every message correctly.

## Sprint Tasks

### [x] feat: Align shim MIDI types and parser with libDaisy v9 (FR-DEV-50)

The shim's `MidiMessageType` has only NoteOff, NoteOn, ControlChange, ProgramChange and a shim-only Unknown, in a different order from v9.

**Affected files:** `emulator/shim/include/daisy/midi_event.h`, `emulator/shim/src/midi_event.cpp`, `src/webview/midi-webview.ts`, `src/webview/midi-monitor.ts`, `tests/midi-shim/`

**DoD:**
- `MidiMessageType`, `SystemCommonType`, `SystemRealTimeType`, `ChannelModeType` match v9 in names, order and kind of enum; `MidiEvent` has v9's accessors and fields
- Parser tests cover every status byte, running status, and a real-time byte in the middle of a message
- A hardware-build probe using every type and accessor compiles against v9
- No shipped example or the wizard template uses a shim-only name
- A unit test pins the webview type-name table to the C++ enum order (Risk R4)

---

### [x] feat: Add StartReceiveRt to the UART and USB MIDI shims (FR-DEV-51)

**Affected files:** `emulator/shim/include/daisy/midi_uart_handler.h`, `emulator/shim/include/daisy/midi_usb_handler.h`, `emulator/shim/src/midi_uart_handler.cpp`, `emulator/shim/src/midi_usb_handler.cpp`, `tests/midi-shim/`

**DoD:**
- `StartReceiveRt(MidiEventCallback)` has v9's signature on both handlers
- With `StartReceiveRt`, SystemRealTime events reach the callback on the MIDI input thread and never appear in `PopEvent()`; with `StartReceive`, they are queued
- The callback never runs on the RT audio thread (test asserts the thread)

---

### [x] feat: Pass real-time bytes through the host MIDI bridge (FR-MIDI-2)

**Affected files:** `src/midi/host-bridge.ts`, `src/test/unit/`

**DoD:**
- Timing Clock, Start, Continue, Stop, Active Sensing and Reset from a host device reach the emulator
- A unit test feeds real-time bytes through the bridge and checks they are forwarded

---

### [x] feat: Add an emulator-side MIDI clock and its panel controls (FR-MIDI-2)

Generated in the emulator for steady timing (architecture decision 2026-12-19).

**Affected files:** `emulator/runtime/ipc_server.cpp`, `emulator/runtime/main.cpp`, `src/ipc/narrow.ts`, `src/webview/midi-panel.ts`, `src/webview/midi-webview.ts`, `src/webview/messages.ts`

**DoD:**
- New `midiClock { bpm, action, target }` IPC message with a narrower and tests
- The keyboard panel has a BPM field and Start, Stop, Continue; running sends Timing Clock at 24 PPQN to the chosen UART/USB input
- Clock period stays within ±1 % of the target over 10 s at 120 BPM (drift-free deadline)
- The monitor shows real-time messages and has a filter to hide Timing Clock and Active Sensing
- Mockup of the panel controls evaluated before the UI is finalised

**Implementation notes (2026-12-20):**
- Layout: mockup `docs/mockups/m103-midi-clock.html`, Variant B (own Clock box with beat LED and status) chosen by the owner.
- No UART/USB selector in the panel (owner decision): both transports share one MIDI input in the emulator, so the choice would have no effect. The panel always sends `target: 'uart'`; the emulator validates `target` and ignores it. A per-transport input would be needed for the selector to mean anything.
- The panel re-sends `start` when a new emulator connects while its clock runs (redeploy), and sends `stop` when the panel is closed.
- Measured: 480 clocks in 10 s at 120 BPM, mean period +0.04 % from target (`tests/midi-clock/`).
