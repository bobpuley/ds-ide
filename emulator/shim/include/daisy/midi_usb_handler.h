#pragma once
#include <cstddef>
#include <functional>
#include "daisy/midi_parser.h"  // v9's midi.h makes MidiParser visible too

// MidiUsbHandler host shim (MIDI USB, M47/FR-DEV-17). Confirmed against the
// one corpus example (daisy-seed-knowledge/examples/USB_MIDI/USB_MIDI.cpp):
// `MidiUsbHandler::Config` carries a `transport_config.periph` selecting
// `MidiUsbTransport::Config::INTERNAL` (the built-in micro USB connector,
// the corpus default) or `EXTERNAL` (USB HS pins, D29-D30 on Daisy Seed).
// The emulator doesn't simulate real USB transport, so `periph` has no
// behavioral effect on the shim itself (both modes drain the same shared
// EmulatorState::midi_in_queue as MidiUartHandler) — it exists so generated
// code's declared Config/Init() call matches real libDaisy's shape, and so
// codegen/midi-usb.ts's busOfDeclLine can read the selected mode back from
// source text.
namespace daisy {

struct MidiUsbTransport {
    struct Config {
        enum Periph { INTERNAL, EXTERNAL };
        Periph periph{INTERNAL};
    };
};

class MidiUsbHandler {
public:
    struct Config {
        MidiUsbTransport::Config transport_config;
    };

    void Init(const Config& config = Config()) { (void)config; }

    // FR-DEV-51: v9's MidiHandler<Transport>::MidiEventCallback.
    using MidiEventCallback = std::function<void(MidiEvent&)>;

    MidiUsbHandler() = default;
    MidiUsbHandler(const MidiUsbHandler&) = default;
    MidiUsbHandler& operator=(const MidiUsbHandler&) = default;
    // Unregisters the StartReceiveRt callback, if any.
    ~MidiUsbHandler();

    // Input is always running in the emulator, so this has nothing to start.
    // As in v9, it leaves a StartReceiveRt callback in place.
    void StartReceive() {}

    // FR-DEV-51: System Real-Time events go to `callback_for_rt_messages` as
    // they arrive, on the emulator's MIDI input thread (never the audio
    // thread), and are not queued for PopEvent(). An empty callback queues
    // them again, as in v9. Every MIDI input is shared by both transports.
    void StartReceiveRt(MidiEventCallback callback_for_rt_messages);

    bool RxActive() { return true; }

    // No-op: parsing already happened at IPC-receipt time (see runtime/midi_bytes.h),
    // shared with MidiUartHandler's midi_in_queue.
    void Listen() {}

    bool HasEvents() const;
    MidiEvent PopEvent();

    // FR-MIDI-1: outbound path — an effect calling this enqueues a `midiTx`
    // message onto EmulatorState::midi_tx_queue (see midi_usb_handler.cpp).
    // The inbound `midiRx` telemetry uses its own separate midi_rx_queue
    // (FR-EMU-9: the two are produced by different threads), but both are
    // drained to the same IPC socket, so the monitor still sees both
    // directions on one channel. `buff` is read as a status byte plus up
    // to two data bytes (status[, data1[, data2]]) — the same triplet shape
    // ipc_server.cpp's `midiEvent` handler parses inbound, tolerating a
    // shorter 2-byte message (e.g. Program Change) by treating a missing
    // data2 as 0 rather than reading past `size`.
    void SendMessage(uint8_t* buff, size_t size);
};

}  // namespace daisy
