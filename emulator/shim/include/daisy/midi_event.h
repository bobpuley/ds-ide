#pragma once
#include <cstdint>

// MIDI message model — FR-DEV-50: same enums, structs, fields and accessors as
// libDaisy v9.0.0's src/hid/MidiEvent.h (MIT licence, Electrosmith), so MIDI
// code that compiles against the shim compiles against v9 and vice versa.
//
// Kept as in v9:
//   - the enums are plain (unscoped) enums in namespace daisy, so both
//     `case NoteOn:` and `case MidiMessageType::NoteOn:` compile;
//   - the event structs carry `channel` as int;
//   - the As*() accessors are non-const (FR-DEV-49: calling them on a const
//     MidiEvent fails on hardware, so it fails here too).
// Only difference: the MidiEvent fields have default initializers, so a
// default-constructed event is never read uninitialized (v9 leaves them
// indeterminate). `type` defaults to MessageLast, v9's "no message" value
// (MidiParser::Reset() sets it), which replaces the shim's old `Unknown`.
//
// Bytes are parsed into events by daisy::MidiParser (midi_parser.h), the same
// state machine as v9.

// TODO (v9): make this adjustable
#define SYSEX_BUFFER_LEN 128

namespace daisy {

/** Parsed from the status byte (v9 order). */
enum MidiMessageType
{
    NoteOff,
    NoteOn,
    PolyphonicKeyPressure,
    ControlChange,
    ProgramChange,
    ChannelPressure,
    PitchBend,
    SystemCommon,
    SystemRealTime,
    ChannelMode,
    MessageLast,
};

enum SystemCommonType
{
    SystemExclusive,
    MTCQuarterFrame,
    SongPositionPointer,
    SongSelect,
    SCUndefined0,
    SCUndefined1,
    TuneRequest,
    SysExEnd,
    SystemCommonLast,
};

enum SystemRealTimeType
{
    TimingClock,
    SRTUndefined0,
    Start,
    Continue,
    Stop,
    SRTUndefined1,
    ActiveSensing,
    Reset,
    SystemRealTimeLast,
};

enum ChannelModeType
{
    AllSoundOff,
    ResetAllControllers,
    LocalControl,
    AllNotesOff,
    OmniModeOff,
    OmniModeOn,
    MonoModeOn,
    PolyModeOn,
    ChannelModeLast,
};

struct NoteOffEvent
{
    int     channel;
    uint8_t note;
    uint8_t velocity;
};

struct NoteOnEvent
{
    int     channel;
    uint8_t note;
    uint8_t velocity;
};

struct PolyphonicKeyPressureEvent
{
    int     channel;
    uint8_t note;
    uint8_t pressure;
};

struct ControlChangeEvent
{
    int     channel;
    uint8_t control_number;
    uint8_t value;
};

struct ProgramChangeEvent
{
    int     channel;
    uint8_t program;
};

struct ChannelPressureEvent
{
    int     channel;
    uint8_t pressure;
};

struct PitchBendEvent
{
    int     channel;
    int16_t value;
};

struct ChannelModeEvent
{
    int             channel;
    ChannelModeType event_type;
    int16_t         value;
};

struct SystemExclusiveEvent
{
    int     length;
    uint8_t data[SYSEX_BUFFER_LEN];
};

struct MTCQuarterFrameEvent
{
    uint8_t message_type;
    uint8_t value;
};

struct SongPositionPointerEvent
{
    uint16_t position;
};

struct SongSelectEvent
{
    uint8_t song;
};

struct AllSoundOffEvent
{
    int channel;
};

struct ResetAllControllersEvent
{
    int     channel;
    uint8_t value;
};

struct LocalControlEvent
{
    int  channel;
    bool local_control_off;
    bool local_control_on;
};

struct AllNotesOffEvent
{
    int channel;
};

struct OmniModeOffEvent
{
    int channel;
};

struct OmniModeOnEvent
{
    int channel;
};

struct MonoModeOnEvent
{
    int     channel;
    uint8_t num_channels;
};

struct PolyModeOnEvent
{
    int channel;
};

/** MidiEvent with message type, channel, data[2] and the v9 sub-type fields. */
struct MidiEvent
{
    MidiMessageType    type{MessageLast};
    int                channel{0};
    uint8_t            data[2]{0, 0};
    uint8_t            sysex_data[SYSEX_BUFFER_LEN]{};
    uint8_t            sysex_message_len{0};
    SystemCommonType   sc_type{SystemExclusive};
    SystemRealTimeType srt_type{TimingClock};
    ChannelModeType    cm_type{AllSoundOff};

    NoteOffEvent AsNoteOff() { return {channel, data[0], data[1]}; }
    NoteOnEvent AsNoteOn() { return {channel, data[0], data[1]}; }
    PolyphonicKeyPressureEvent AsPolyphonicKeyPressure() { return {channel, data[0], data[1]}; }
    ControlChangeEvent AsControlChange() { return {channel, data[0], data[1]}; }
    ProgramChangeEvent AsProgramChange() { return {channel, data[0]}; }
    ChannelPressureEvent AsChannelPressure() { return {channel, data[0]}; }

    // Same arithmetic as v9: 14-bit value centred on 0 (-8192 .. 8191).
    PitchBendEvent AsPitchBend()
    {
        PitchBendEvent m;
        m.channel = channel;
        m.value   = static_cast<int16_t>((static_cast<uint16_t>(data[1]) << 7) + (data[0] - 8192));
        return m;
    }

    ChannelModeEvent AsChannelMode()
    {
        ChannelModeEvent m;
        m.channel    = channel;
        m.event_type = static_cast<ChannelModeType>(data[0] - 120);
        m.value      = data[1];
        return m;
    }

    SystemExclusiveEvent AsSystemExclusive()
    {
        SystemExclusiveEvent m;
        m.length = sysex_message_len;
        for (int i = 0; i < SYSEX_BUFFER_LEN; i++)
            m.data[i] = i < m.length ? sysex_data[i] : 0;
        return m;
    }

    MTCQuarterFrameEvent AsMTCQuarterFrame()
    {
        MTCQuarterFrameEvent m;
        m.message_type = static_cast<uint8_t>((data[0] & 0x70) >> 4);
        m.value        = static_cast<uint8_t>(data[0] & 0x0f);
        return m;
    }

    SongPositionPointerEvent AsSongPositionPointer()
    {
        SongPositionPointerEvent m;
        m.position = static_cast<uint16_t>((static_cast<uint16_t>(data[1]) << 7) | data[0]);
        return m;
    }

    SongSelectEvent AsSongSelect() { return {data[0]}; }
    AllSoundOffEvent AsAllSoundOff() { return {channel}; }
    ResetAllControllersEvent AsResetAllControllers() { return {channel, data[1]}; }
    LocalControlEvent AsLocalControl() { return {channel, data[1] == 0, data[1] == 127}; }
    AllNotesOffEvent AsAllNotesOff() { return {channel}; }
    OmniModeOffEvent AsOmniModeOff() { return {channel}; }
    OmniModeOnEvent AsOmniModeOn() { return {channel}; }
    MonoModeOnEvent AsMonoModeOn() { return {channel, data[1]}; }
    PolyModeOnEvent AsPolyModeOn() { return {channel}; }

    static const char* GetTypeAsString(MidiEvent& msg)
    {
        switch (msg.type)
        {
            case NoteOff: return "NoteOff";
            case NoteOn: return "NoteOn";
            case PolyphonicKeyPressure: return "PolyKeyPres.";
            case ControlChange: return "CC";
            case ProgramChange: return "Prog. Change";
            case ChannelPressure: return "Chn. Pressure";
            case PitchBend: return "PitchBend";
            case SystemCommon: return "Sys. Common";
            case SystemRealTime: return "Sys. Realtime";
            case ChannelMode: return "Chn. Mode";
            default: return "Unknown";
        }
    }
};

}  // namespace daisy
