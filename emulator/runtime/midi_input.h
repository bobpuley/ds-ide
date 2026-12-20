#pragma once
#include <cstdint>

// The emulator's MIDI input path (FR-DEV-50/51). Called by a MIDI input thread
// (the IPC-dispatch thread for the on-screen keyboard and the host bridge),
// never by the RT audio thread.
namespace daisy_emu {

/** Feeds one status/data1/data2 message through the shared v9 parser. Each
 *  parsed event goes to the StartReceiveRt() callbacks, on this thread, if it
 *  is System Real-Time and a callback is registered; otherwise it is queued
 *  for PopEvent(). Also emits `midiRx` telemetry for the monitor. */
void deliver_midi_input(uint8_t status, uint8_t data1, uint8_t data2);

}  // namespace daisy_emu
