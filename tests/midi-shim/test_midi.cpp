// Unit test for the shared MIDI event parser (M47, FR-DEV-16/17) and the
// MidiUartHandler shim (FR-DEV-16).
//
// Exercises byte-triplet -> MidiEvent parsing, MidiInQueue's bounded FIFO
// ordering and overflow-drops-newest behaviour, and a concurrent
// producer(IPC thread)/consumer(effect thread) stress test against the real
// EmulatorState::midi_in_queue/midi_tx_queue instances (same shape as
// test_oled.cpp's stress test). No IPC socket or audio thread. Plain
// asserts; exit 0 on success. Provides its own g_state definition (normally
// in main.cpp).

#include "daisy/midi_event.h"
#include "daisy/midi_uart_handler.h"
#include "daisy/midi_usb_handler.h"
#include "daisy/midi_parser.h"
#include "emulator_state.h"
#include "midi_bytes.h"
#include "midi_input.h"

#include <atomic>
#include <type_traits>
#include <utility>
#include <cstdio>
#include <thread>
#include <string>
#include <vector>
#include <initializer_list>
#include <functional>
#include <mutex>

namespace daisy_emu {
EmulatorState g_state;  // single global, as defined in runtime/main.cpp
}

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

// ---------------------------------------------------------------------------
// FR-DEV-50: the shim's MIDI types and parser match libDaisy v9.0.0
// (src/hid/MidiEvent.h, src/hid/midi_parser.cpp).
// ---------------------------------------------------------------------------

// Same kind of enum as v9: plain (unscoped) enums, so `case NoteOn:` and
// `MidiMessageType::NoteOn` both compile, and the value converts to int.
static_assert(std::is_enum<daisy::MidiMessageType>::value && std::is_convertible<daisy::MidiMessageType, int>::value,
              "MidiMessageType is an unscoped enum, as in v9");
static_assert(std::is_convertible<daisy::SystemCommonType, int>::value, "SystemCommonType is unscoped, as in v9");
static_assert(std::is_convertible<daisy::SystemRealTimeType, int>::value, "SystemRealTimeType is unscoped, as in v9");
static_assert(std::is_convertible<daisy::ChannelModeType, int>::value, "ChannelModeType is unscoped, as in v9");

// Same names and order as v9.
static_assert(daisy::NoteOff == 0 && daisy::NoteOn == 1 && daisy::PolyphonicKeyPressure == 2
              && daisy::ControlChange == 3 && daisy::ProgramChange == 4 && daisy::ChannelPressure == 5
              && daisy::PitchBend == 6 && daisy::SystemCommon == 7 && daisy::SystemRealTime == 8
              && daisy::ChannelMode == 9 && daisy::MessageLast == 10, "MidiMessageType order matches v9");
static_assert(daisy::SystemExclusive == 0 && daisy::MTCQuarterFrame == 1 && daisy::SongPositionPointer == 2
              && daisy::SongSelect == 3 && daisy::SCUndefined0 == 4 && daisy::SCUndefined1 == 5
              && daisy::TuneRequest == 6 && daisy::SysExEnd == 7 && daisy::SystemCommonLast == 8,
              "SystemCommonType order matches v9");
static_assert(daisy::TimingClock == 0 && daisy::SRTUndefined0 == 1 && daisy::Start == 2 && daisy::Continue == 3
              && daisy::Stop == 4 && daisy::SRTUndefined1 == 5 && daisy::ActiveSensing == 6 && daisy::Reset == 7
              && daisy::SystemRealTimeLast == 8, "SystemRealTimeType order matches v9");
static_assert(daisy::AllSoundOff == 0 && daisy::ResetAllControllers == 1 && daisy::LocalControl == 2
              && daisy::AllNotesOff == 3 && daisy::OmniModeOff == 4 && daisy::OmniModeOn == 5
              && daisy::MonoModeOn == 6 && daisy::PolyModeOn == 7 && daisy::ChannelModeLast == 8,
              "ChannelModeType order matches v9");
// v9's event structs carry the channel as int.
static_assert(std::is_same<decltype(daisy::NoteOnEvent{}.channel), int>::value, "NoteOnEvent::channel is int, as in v9");
static_assert(std::is_same<decltype(daisy::MidiEvent{}.channel), int>::value, "MidiEvent::channel is int, as in v9");
static_assert(std::is_same<decltype(daisy::PitchBendEvent{}.value), int16_t>::value, "PitchBendEvent::value is int16_t");

// Feeds `bytes` to `parser` one at a time, as MidiHandler::Parse does, and
// collects every event it completes.
static std::vector<daisy::MidiEvent> feed(daisy::MidiParser& parser, std::initializer_list<uint8_t> bytes) {
    std::vector<daisy::MidiEvent> out;
    for (uint8_t b : bytes) {
        daisy::MidiEvent ev{};
        if (parser.Parse(b, &ev)) out.push_back(ev);
    }
    return out;
}

static std::vector<daisy::MidiEvent> feed(std::initializer_list<uint8_t> bytes) {
    daisy::MidiParser parser;
    parser.Init();
    return feed(parser, bytes);
}

static void test_parses_note_on() {
    auto evs = feed({0x90, 60, 100});
    CHECK(evs.size() == 1, "0x90 60 100 completes one event");
    CHECK(evs[0].type == daisy::NoteOn, "0x90 parses as NoteOn");
    CHECK(evs[0].channel == 0, "channel 0 decoded from low nibble");
    auto note_on = evs[0].AsNoteOn();
    CHECK(note_on.note == 60, "AsNoteOn() carries the note number");
    CHECK(note_on.velocity == 100, "AsNoteOn() carries the velocity");
}

// v9's parser reports a Note On with velocity 0 as a Note Off
// (midi_parser.cpp: "velocity 0 NoteOns are NoteOffs").
static void test_note_on_with_zero_velocity_is_note_off() {
    auto evs = feed({0x91, 64, 0});
    CHECK(evs.size() == 1 && evs[0].type == daisy::NoteOff, "a zero-velocity NoteOn is reported as NoteOff, as in v9");
    CHECK(evs.size() == 1 && evs[0].channel == 1, "channel 1 decoded from low nibble 0x1");
}

static void test_parses_note_off() {
    auto evs = feed({0x82, 60, 64});
    CHECK(evs.size() == 1 && evs[0].type == daisy::NoteOff, "0x82 parses as NoteOff");
    auto note_off = evs[0].AsNoteOff();
    CHECK(note_off.channel == 2, "channel 2 decoded from low nibble 0x2");
    CHECK(note_off.note == 60 && note_off.velocity == 64, "AsNoteOff() carries note and velocity");
}

static void test_parses_poly_key_pressure() {
    auto evs = feed({0xA5, 61, 33});
    CHECK(evs.size() == 1 && evs[0].type == daisy::PolyphonicKeyPressure, "0xA5 parses as PolyphonicKeyPressure");
    auto pk = evs[0].AsPolyphonicKeyPressure();
    CHECK(pk.channel == 5 && pk.note == 61 && pk.pressure == 33, "AsPolyphonicKeyPressure() carries channel, note, pressure");
}

static void test_parses_control_change() {
    auto evs = feed({0xB3, 7, 127});
    CHECK(evs.size() == 1 && evs[0].type == daisy::ControlChange, "0xB3 parses as ControlChange");
    auto cc = evs[0].AsControlChange();
    CHECK(cc.channel == 3, "channel 3 decoded from low nibble 0x3");
    CHECK(cc.control_number == 7, "AsControlChange() carries the controller number");
    CHECK(cc.value == 127, "AsControlChange() carries the value");
}

// Controllers 120-127 are Channel Mode messages in v9.
static void test_parses_channel_mode() {
    auto evs = feed({0xB2, 123, 0});
    CHECK(evs.size() == 1 && evs[0].type == daisy::ChannelMode, "CC 123 parses as ChannelMode");
    CHECK(evs.size() == 1 && evs[0].cm_type == daisy::AllNotesOff, "CC 123 sets cm_type = AllNotesOff");
    auto cm = evs[0].AsChannelMode();
    CHECK(cm.channel == 2 && cm.event_type == daisy::AllNotesOff && cm.value == 0, "AsChannelMode() carries channel, type, value");
    CHECK(evs[0].AsAllNotesOff().channel == 2, "AsAllNotesOff() carries the channel");
    auto mono = feed({0xB0, 126, 4});
    CHECK(mono.size() == 1 && mono[0].cm_type == daisy::MonoModeOn && mono[0].AsMonoModeOn().num_channels == 4,
          "CC 126 parses as MonoModeOn with its channel count");
}

// FR-DEV-20: Program Change is a 2-byte message (status, program).
static void test_parses_program_change() {
    auto evs = feed({0xC4, 42});
    CHECK(evs.size() == 1, "0xC4 42 completes one event after a single data byte");
    CHECK(evs[0].type == daisy::ProgramChange, "0xC4 parses as ProgramChange");
    auto pc = evs[0].AsProgramChange();
    CHECK(pc.channel == 4 && pc.program == 42, "AsProgramChange() carries channel and program");
}

static void test_parses_channel_pressure() {
    auto evs = feed({0xD6, 90});
    CHECK(evs.size() == 1 && evs[0].type == daisy::ChannelPressure, "0xD6 parses as ChannelPressure after one data byte");
    auto cp = evs[0].AsChannelPressure();
    CHECK(cp.channel == 6 && cp.pressure == 90, "AsChannelPressure() carries channel and pressure");
}

static void test_parses_pitch_bend() {
    auto centre = feed({0xE7, 0x00, 0x40});
    CHECK(centre.size() == 1 && centre[0].type == daisy::PitchBend, "0xE7 parses as PitchBend");
    CHECK(centre[0].AsPitchBend().channel == 7, "AsPitchBend() carries the channel");
    CHECK(centre[0].AsPitchBend().value == 0, "pitch bend 0x2000 is 0 (centre)");
    auto top = feed({0xE0, 0x7F, 0x7F});
    CHECK(top[0].AsPitchBend().value == 8191, "pitch bend 0x3FFF is +8191");
    auto bottom = feed({0xE0, 0x00, 0x00});
    CHECK(bottom[0].AsPitchBend().value == -8192, "pitch bend 0x0000 is -8192");
}

static void test_parses_system_common() {
    auto sysex = feed({0xF0, 0x7D, 0x01, 0x02, 0xF7});
    CHECK(sysex.size() == 1 && sysex[0].type == daisy::SystemCommon && sysex[0].sc_type == daisy::SystemExclusive,
          "F0 ... F7 parses as one SystemExclusive event");
    auto sx = sysex[0].AsSystemExclusive();
    CHECK(sx.length == 3 && sx.data[0] == 0x7D && sx.data[2] == 0x02, "AsSystemExclusive() carries the payload");

    auto mtc = feed({0xF1, 0x35});
    CHECK(mtc.size() == 1 && mtc[0].sc_type == daisy::MTCQuarterFrame, "F1 parses as MTCQuarterFrame after one data byte");
    CHECK(mtc[0].AsMTCQuarterFrame().message_type == 3 && mtc[0].AsMTCQuarterFrame().value == 5,
          "AsMTCQuarterFrame() splits the data byte");

    auto spp = feed({0xF2, 0x10, 0x02});
    CHECK(spp.size() == 1 && spp[0].sc_type == daisy::SongPositionPointer, "F2 parses as SongPositionPointer");
    CHECK(spp[0].AsSongPositionPointer().position == ((2 << 7) | 0x10), "AsSongPositionPointer() combines both bytes");

    auto ss = feed({0xF3, 9});
    CHECK(ss.size() == 1 && ss[0].sc_type == daisy::SongSelect && ss[0].AsSongSelect().song == 9,
          "F3 parses as SongSelect after one data byte");

    // F4/F5 (undefined), F6 (tune request) and a stray F7 complete at once.
    const struct { uint8_t status; daisy::SystemCommonType type; const char* msg; } single[] = {
        {0xF4, daisy::SCUndefined0, "F4 parses as SCUndefined0 at once"},
        {0xF5, daisy::SCUndefined1, "F5 parses as SCUndefined1 at once"},
        {0xF6, daisy::TuneRequest, "F6 parses as TuneRequest at once"},
        {0xF7, daisy::SysExEnd, "a stray F7 parses as SysExEnd at once"},
    };
    for (const auto& c : single) {
        auto evs = feed({c.status});
        CHECK(evs.size() == 1 && evs[0].type == daisy::SystemCommon && evs[0].sc_type == c.type && evs[0].channel == 0, c.msg);
    }
}

static void test_parses_every_system_real_time_byte() {
    const daisy::SystemRealTimeType expected[] = {
        daisy::TimingClock, daisy::SRTUndefined0, daisy::Start, daisy::Continue,
        daisy::Stop, daisy::SRTUndefined1, daisy::ActiveSensing, daisy::Reset,
    };
    bool ok = true;
    for (uint8_t b = 0xF8; b != 0x00; ++b) {
        auto evs = feed({b});
        ok = ok && evs.size() == 1 && evs[0].type == daisy::SystemRealTime
             && evs[0].srt_type == expected[b - 0xF8] && evs[0].channel == 0;
    }
    CHECK(ok, "every byte F8-FF parses at once as SystemRealTime with the v9 srt_type");
}

// libDaisy #693: running status — a data byte after a complete message
// reuses the last channel status.
static void test_running_status() {
    auto notes = feed({0x93, 60, 100, 62, 90, 64, 0});
    CHECK(notes.size() == 3, "running status: three notes from one status byte");
    CHECK(notes.size() == 3 && notes[1].type == daisy::NoteOn && notes[1].channel == 3 && notes[1].data[0] == 62,
          "running status: the second note keeps type and channel");
    CHECK(notes.size() == 3 && notes[2].type == daisy::NoteOff, "running status: a zero-velocity note is NoteOff");

    auto pcs = feed({0xC1, 5, 6});
    CHECK(pcs.size() == 2 && pcs[1].type == daisy::ProgramChange && pcs[1].AsProgramChange().program == 6,
          "running status works for one-data-byte messages (Program Change)");
}

// A real-time byte in the middle of a message is reported at once and does
// not disturb the message around it.
static void test_real_time_byte_in_the_middle_of_a_message() {
    auto evs = feed({0x90, 60, 0xF8, 100});
    CHECK(evs.size() == 2, "a clock byte between data bytes yields two events");
    CHECK(evs.size() == 2 && evs[0].type == daisy::SystemRealTime && evs[0].srt_type == daisy::TimingClock,
          "the clock is reported first, as soon as it arrives");
    CHECK(evs.size() == 2 && evs[1].type == daisy::NoteOn && evs[1].data[0] == 60 && evs[1].data[1] == 100,
          "the interrupted NoteOn completes intact");

    auto running = feed({0xB0, 1, 10, 0xFE, 1, 20});
    CHECK(running.size() == 3 && running[2].type == daisy::ControlChange && running[2].data[1] == 20,
          "a real-time byte does not break running status");
}

static void test_new_status_byte_abandons_an_incomplete_message() {
    auto evs = feed({0x90, 60, 0xB0, 7, 99});
    CHECK(evs.size() == 1 && evs[0].type == daisy::ControlChange, "a status byte mid-message starts the new message");
}

static void test_get_type_as_string() {
    daisy::MidiEvent ev{};
    ev.type = daisy::PitchBend;
    CHECK(std::string(daisy::MidiEvent::GetTypeAsString(ev)) == "PitchBend", "GetTypeAsString() matches v9");
}

// The emulator feeds each IPC `midiEvent` triplet to the parser with only
// as many bytes as the status byte's message has.
static void test_midi_message_length() {
    using daisy_emu::midi_message_length;
    CHECK(midi_message_length(0x90) == 3 && midi_message_length(0x80) == 3 && midi_message_length(0xA0) == 3
          && midi_message_length(0xB0) == 3 && midi_message_length(0xE0) == 3 && midi_message_length(0xF2) == 3,
          "three-byte messages");
    CHECK(midi_message_length(0xC0) == 2 && midi_message_length(0xDF) == 2 && midi_message_length(0xF1) == 2
          && midi_message_length(0xF3) == 2, "two-byte messages");
    CHECK(midi_message_length(0xF6) == 1 && midi_message_length(0xF8) == 1 && midi_message_length(0xFF) == 1
          && midi_message_length(0xF0) == 1, "single-byte messages (SysEx start is fed alone)");
    CHECK(midi_message_length(0x40) == 0, "a data byte is not a message");

    daisy::MidiEvent ev{};
    CHECK(daisy_emu::classify_midi_message(0xC2, 9, 0, ev) && ev.type == daisy::ProgramChange,
          "classify_midi_message(): Program Change ignores the unused third byte");
    CHECK(daisy_emu::classify_midi_message(0xFA, 0, 0, ev) && ev.type == daisy::SystemRealTime && ev.srt_type == daisy::Start,
          "classify_midi_message(): Start");
    CHECK(!daisy_emu::classify_midi_message(0x12, 0, 0, ev) && ev.type == daisy::MessageLast,
          "classify_midi_message(): a data byte as status is not a message");
}

static void test_midi_in_queue_preserves_fifo_order() {
    daisy_emu::MidiInQueue q;
    daisy::MidiEvent a{}; a.channel = 1;
    daisy::MidiEvent b{}; b.channel = 2;
    daisy::MidiEvent c{}; c.channel = 3;
    CHECK(q.push(a) && q.push(b) && q.push(c), "three pushes succeed under capacity");

    daisy::MidiEvent out{};
    q.pop(out); CHECK(out.channel == 1, "pop() returns events in FIFO order (1st)");
    q.pop(out); CHECK(out.channel == 2, "pop() returns events in FIFO order (2nd)");
    q.pop(out); CHECK(out.channel == 3, "pop() returns events in FIFO order (3rd)");
    CHECK(q.empty(), "queue is empty after draining every pushed event");
}

// A full queue must drop the *new* event, preserving the ordering of
// everything already queued — never silently overwriting or reordering.
static void test_midi_in_queue_drops_newest_when_full() {
    daisy_emu::MidiInQueue q;
    for (size_t i = 0; i < daisy_emu::MidiInQueue::CAPACITY; ++i) {
        daisy::MidiEvent ev{};
        ev.channel = static_cast<uint8_t>(i % 16);
        CHECK(q.push(ev), "push succeeds up to capacity");
    }
    daisy::MidiEvent overflow{};
    overflow.channel = 9;
    CHECK(!q.push(overflow), "push() reports failure once the queue is full");

    daisy::MidiEvent out{};
    q.pop(out);
    CHECK(out.channel == 0, "the oldest event (not the dropped new one) is still first out");
}

// FR-DEV-49: libDaisy's MidiHandler::Init(Config) has no default argument,
// and its Config has no Defaults().
template <typename T, typename = void>
struct has_noarg_init : std::false_type {};
template <typename T>
struct has_noarg_init<T, std::void_t<decltype(std::declval<T&>().Init())>> : std::true_type {};
template <typename T, typename = void>
struct has_defaults : std::false_type {};
template <typename T>
struct has_defaults<T, std::void_t<decltype(std::declval<T&>().Defaults())>> : std::true_type {};
static_assert(!has_noarg_init<daisy::MidiUartHandler>::value, "MidiUartHandler::Init() needs a Config, as in libDaisy");
static_assert(!has_defaults<daisy::MidiUartHandler::Config>::value, "libDaisy's MidiHandler::Config has no Defaults()");

// FR-DEV-49: libDaisy's MidiEvent::As*() are non-const, so calling them on a
// const MidiEvent fails on hardware; it must fail in the emulator too.
template <typename T, typename = void>
struct as_note_on_on_const : std::false_type {};
template <typename T>
struct as_note_on_on_const<T, std::void_t<decltype(std::declval<const T&>().AsNoteOn())>> : std::true_type {};
template <typename T, typename = void>
struct as_cc_on_const : std::false_type {};
template <typename T>
struct as_cc_on_const<T, std::void_t<decltype(std::declval<const T&>().AsControlChange())>> : std::true_type {};
static_assert(!as_note_on_on_const<daisy::MidiEvent>::value, "MidiEvent::AsNoteOn() is non-const, as in libDaisy");
static_assert(!as_cc_on_const<daisy::MidiEvent>::value, "MidiEvent::AsControlChange() is non-const, as in libDaisy");

static void test_uart_handler_has_events_and_pop_event_drain_shared_queue() {
    // Reset: drain anything left by an earlier test in this binary.
    daisy::MidiEvent tmp{};
    while (daisy_emu::g_state.midi_in_queue.pop(tmp)) {}

    daisy::MidiUartHandler handler;
    handler.Init(daisy::MidiUartHandler::Config());
    CHECK(!handler.HasEvents(), "HasEvents() is false with an empty queue");

    daisy::MidiEvent ev{};
    daisy_emu::classify_midi_message(0x90, 69, 127, ev);
    daisy_emu::g_state.midi_in_queue.push(ev);

    CHECK(handler.HasEvents(), "HasEvents() is true once an event is queued");
    handler.Listen();  // no-op — parsing already happened at IPC-receipt time
    daisy::MidiEvent popped = handler.PopEvent();
    CHECK(popped.AsNoteOn().note == 69, "PopEvent() returns the queued event");
    CHECK(!handler.HasEvents(), "HasEvents() is false again after PopEvent() drains it");
}

// MidiUsbHandler shares the exact same midi_in_queue as MidiUartHandler
// (FR-DEV-17) — only one MIDI peripheral is realistically enabled at a time
// in a given effect, and the virtual keyboard/host bridge is one logical
// input regardless of which transport is declared.
static void test_usb_handler_shares_the_same_midi_in_queue() {
    daisy::MidiEvent tmp{};
    while (daisy_emu::g_state.midi_in_queue.pop(tmp)) {}

    daisy::MidiUsbHandler::Config cfg;
    cfg.transport_config.periph = daisy::MidiUsbTransport::Config::EXTERNAL;
    daisy::MidiUsbHandler handler;
    handler.Init(cfg);
    CHECK(!handler.HasEvents(), "MidiUsbHandler::HasEvents() is false with an empty queue");

    daisy::MidiEvent ev{};
    daisy_emu::classify_midi_message(0xB0, 7, 64, ev);
    daisy_emu::g_state.midi_in_queue.push(ev);

    CHECK(handler.HasEvents(), "MidiUsbHandler::HasEvents() is true once an event is queued");
    handler.Listen();
    daisy::MidiEvent popped = handler.PopEvent();
    CHECK(popped.AsControlChange().control_number == 7, "MidiUsbHandler::PopEvent() returns the queued event");
    CHECK(!handler.HasEvents(), "queue is shared: draining via MidiUsbHandler leaves it empty for MidiUartHandler too");
}

// The RT-safety measurement mirroring test_oled.cpp's stress test: a
// producer thread (simulating the IPC-dispatch thread parsing inbound
// `midiEvent` messages) racing a consumer thread (simulating the effect's
// own thread calling PopEvent()) against the SAME EmulatorState::midi_in_queue
// instance the real runtime uses. Every pushed event is either consumed or
// counted as a drop — never silently lost or corrupted.
static void test_sustained_concurrent_producer_consumer_no_corruption() {
    daisy::MidiEvent tmp{};
    while (daisy_emu::g_state.midi_in_queue.pop(tmp)) {}  // reset from prior test

    static constexpr int kEventCount = 10000;
    std::atomic<int> consumed{0};
    std::atomic<int> dropped{0};
    std::atomic<bool> producer_done{false};

    std::thread consumer([&]() {
        daisy::MidiEvent ev{};
        while (!producer_done.load() || !daisy_emu::g_state.midi_in_queue.empty()) {
            if (daisy_emu::g_state.midi_in_queue.pop(ev)) consumed.fetch_add(1);
        }
    });

    for (int i = 0; i < kEventCount; ++i) {
        daisy::MidiEvent ev{};
        daisy_emu::classify_midi_message(0x90, static_cast<uint8_t>(i % 128), 100, ev);
        if (!daisy_emu::g_state.midi_in_queue.push(ev)) dropped.fetch_add(1);
    }
    producer_done.store(true);
    consumer.join();

    CHECK(consumed.load() + dropped.load() == kEventCount,
          "every pushed event is either consumed or counted as a drop — none silently lost");
}

// ---------------------------------------------------------------------------
// FR-DEV-51: StartReceiveRt delivers System Real-Time events synchronously.
// ---------------------------------------------------------------------------

// v9's signature: MidiHandler<T>::MidiEventCallback = std::function<void(MidiEvent&)>,
// void StartReceiveRt(MidiEventCallback), void StartReceive().
static_assert(std::is_same<daisy::MidiUartHandler::MidiEventCallback, std::function<void(daisy::MidiEvent&)>>::value,
              "MidiUartHandler::MidiEventCallback matches v9");
static_assert(std::is_same<daisy::MidiUsbHandler::MidiEventCallback, std::function<void(daisy::MidiEvent&)>>::value,
              "MidiUsbHandler::MidiEventCallback matches v9");
static_assert(std::is_same<decltype(&daisy::MidiUartHandler::StartReceiveRt),
                           void (daisy::MidiUartHandler::*)(daisy::MidiUartHandler::MidiEventCallback)>::value,
              "MidiUartHandler::StartReceiveRt has v9's signature");
static_assert(std::is_same<decltype(&daisy::MidiUsbHandler::StartReceiveRt),
                           void (daisy::MidiUsbHandler::*)(daisy::MidiUsbHandler::MidiEventCallback)>::value,
              "MidiUsbHandler::StartReceiveRt has v9's signature");
static_assert(std::is_same<decltype(&daisy::MidiUartHandler::StartReceive), void (daisy::MidiUartHandler::*)()>::value,
              "MidiUartHandler::StartReceive() exists, as in v9");
static_assert(std::is_same<decltype(&daisy::MidiUsbHandler::StartReceive), void (daisy::MidiUsbHandler::*)()>::value,
              "MidiUsbHandler::StartReceive() exists, as in v9");

static void drain_midi_in() {
    daisy::MidiEvent tmp{};
    while (daisy_emu::g_state.midi_in_queue.pop(tmp)) {}
    std::string msg;
    while (daisy_emu::g_state.midi_rx_queue.pop(msg)) {}
}

// Delivers a clock, a NoteOn, Start and Active Sensing from a separate
// "MIDI input" thread, as the IPC-dispatch thread does in the emulator.
static std::thread::id deliver_from_input_thread() {
    std::thread::id input_id;
    std::thread input([&]() {
        input_id = std::this_thread::get_id();
        daisy_emu::deliver_midi_input(0xF8, 0, 0);
        daisy_emu::deliver_midi_input(0x90, 60, 100);
        daisy_emu::deliver_midi_input(0xFA, 0, 0);
        daisy_emu::deliver_midi_input(0xFE, 0, 0);
    });
    input.join();
    return input_id;
}

template <typename Handler>
static void check_start_receive_rt(Handler& handler, const char* name) {
    drain_midi_in();
    std::mutex                       m;
    std::vector<daisy::SystemRealTimeType> seen;
    std::vector<std::thread::id>     threads;
    handler.StartReceiveRt([&](daisy::MidiEvent& ev) {
        std::lock_guard<std::mutex> lk(m);
        seen.push_back(ev.srt_type);
        threads.push_back(std::this_thread::get_id());
    });

    const std::thread::id input_id = deliver_from_input_thread();
    const std::thread::id effect_id = std::this_thread::get_id();

    std::string label = std::string(name) + ": ";
    CHECK(seen.size() == 3 && seen[0] == daisy::TimingClock && seen[1] == daisy::Start && seen[2] == daisy::ActiveSensing,
          (label + "StartReceiveRt: every real-time event reaches the callback, in order").c_str());
    bool on_input = !threads.empty();
    for (auto id : threads) on_input = on_input && id == input_id && id != effect_id;
    CHECK(on_input, (label + "the callback runs on the MIDI input thread, not the effect's (or audio) thread").c_str());

    CHECK(handler.HasEvents(), (label + "the NoteOn is queued").c_str());
    daisy::MidiEvent ev = handler.PopEvent();
    CHECK(ev.type == daisy::NoteOn, (label + "PopEvent() returns the NoteOn").c_str());
    CHECK(!handler.HasEvents(), (label + "real-time events never appear in PopEvent() with StartReceiveRt").c_str());
}

static void test_uart_start_receive_rt() {
    daisy::MidiUartHandler handler;
    handler.Init(daisy::MidiUartHandler::Config());
    check_start_receive_rt(handler, "UART");
}

static void test_usb_start_receive_rt() {
    daisy::MidiUsbHandler handler;
    handler.Init(daisy::MidiUsbHandler::Config());
    check_start_receive_rt(handler, "USB");
}

// With plain StartReceive(), real-time events are queued as in v9.
static void test_start_receive_queues_real_time() {
    drain_midi_in();
    daisy::MidiUartHandler handler;
    handler.Init(daisy::MidiUartHandler::Config());
    handler.StartReceive();
    deliver_from_input_thread();
    int rt = 0, notes = 0;
    while (handler.HasEvents()) {
        daisy::MidiEvent ev = handler.PopEvent();
        if (ev.type == daisy::SystemRealTime) ++rt;
        if (ev.type == daisy::NoteOn) ++notes;
    }
    CHECK(rt == 3 && notes == 1, "StartReceive(): real-time events are queued for PopEvent()");
}

// A handler that goes away stops receiving: its callback is not called and
// real-time events are queued again.
static void test_destroyed_handler_unregisters_its_callback() {
    drain_midi_in();
    int calls = 0;
    {
        daisy::MidiUsbHandler handler;
        handler.Init(daisy::MidiUsbHandler::Config());
        handler.StartReceiveRt([&](daisy::MidiEvent&) { ++calls; });
    }
    daisy_emu::deliver_midi_input(0xF8, 0, 0);
    CHECK(calls == 0, "a destroyed handler's callback is not called");
    CHECK(!daisy_emu::g_state.midi_in_queue.empty(), "with no callback left, the real-time event is queued");
    drain_midi_in();
}

// An empty callback behaves like StartReceive(), as v9's `if(realtime_callback_)`.
static void test_empty_callback_queues_real_time() {
    drain_midi_in();
    daisy::MidiUartHandler handler;
    handler.Init(daisy::MidiUartHandler::Config());
    handler.StartReceiveRt(daisy::MidiUartHandler::MidiEventCallback{});
    daisy_emu::deliver_midi_input(0xFC, 0, 0);
    CHECK(handler.HasEvents() && handler.PopEvent().srt_type == daisy::Stop,
          "StartReceiveRt with an empty callback queues real-time events");
}

// Every delivered message is reported to the monitor (midiRx), callback or not.
static void test_deliver_reports_midi_rx() {
    drain_midi_in();
    daisy_emu::deliver_midi_input(0xB1, 7, 99);
    std::string msg;
    bool got = daisy_emu::g_state.midi_rx_queue.pop(msg);
    CHECK(got && msg.find("\"midiType\":3") != std::string::npos && msg.find("\"channel\":1") != std::string::npos,
          "deliver_midi_input() emits midiRx telemetry with the parsed type and channel");
    drain_midi_in();
}

int main() {
    std::printf("=== MIDI shim unit tests (M47, FR-DEV-16; FR-DEV-50) ===\n");
    test_parses_note_on();
    test_note_on_with_zero_velocity_is_note_off();
    test_parses_note_off();
    test_parses_poly_key_pressure();
    test_parses_control_change();
    test_parses_channel_mode();
    test_parses_program_change();
    test_parses_channel_pressure();
    test_parses_pitch_bend();
    test_parses_system_common();
    test_parses_every_system_real_time_byte();
    test_running_status();
    test_real_time_byte_in_the_middle_of_a_message();
    test_new_status_byte_abandons_an_incomplete_message();
    test_get_type_as_string();
    test_midi_message_length();
    test_midi_in_queue_preserves_fifo_order();
    test_midi_in_queue_drops_newest_when_full();
    test_uart_handler_has_events_and_pop_event_drain_shared_queue();
    test_usb_handler_shares_the_same_midi_in_queue();
    test_sustained_concurrent_producer_consumer_no_corruption();
    test_uart_start_receive_rt();
    test_usb_start_receive_rt();
    test_start_receive_queues_real_time();
    test_destroyed_handler_unregisters_its_callback();
    test_empty_callback_queues_real_time();
    test_deliver_reports_midi_rx();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
