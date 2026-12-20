#pragma once
#include <cstdint>
#include <cstdlib>
#include "daisy/midi_event.h"

// FR-DEV-50: libDaisy v9.0.0's MidiParser (src/hid/midi_parser.h/.cpp, MIT
// licence, Electrosmith) — a state machine that parses one byte at a time.
// Same public API and the same classification, including running status
// (libDaisy #693), System Real-Time bytes (F8-FF) reported at once from any
// state without disturbing the message around them, Note On velocity 0
// reported as Note Off, and controllers 120-127 reported as ChannelMode.
//
// Only difference: every member is initialized (v9 leaves running status
// indeterminate until the first status byte).
namespace daisy {

class MidiParser
{
public:
    MidiParser() {}
    ~MidiParser() {}

    inline void Init() { Reset(); }

    /** Parses one MIDI byte. Returns true, and writes *event_out when it is
     *  not null, if the byte completes an event. */
    bool Parse(uint8_t byte, MidiEvent* event_out);

    /** Resets the parser to its default state. */
    void Reset();

private:
    enum ParserState
    {
        ParserEmpty,
        ParserHasStatus,
        ParserHasData0,
        ParserSysEx,
    };

    ParserState     pstate_{ParserEmpty};
    MidiEvent       incoming_message_{};
    MidiMessageType running_status_{MessageLast};

    static constexpr uint8_t kStatusByteMask     = 0x80;
    static constexpr uint8_t kMessageMask        = 0x70;
    static constexpr uint8_t kDataByteMask       = 0x7F;
    static constexpr uint8_t kChannelMask        = 0x0F;
    static constexpr uint8_t kSystemRealTimeMask = 0x07;
};

}  // namespace daisy
