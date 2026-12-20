#include "daisy/midi_parser.h"

// FR-DEV-50: a line-for-line port of libDaisy v9.0.0's MidiParser::Parse
// (src/hid/midi_parser.cpp). Keep the logic identical, quirks included, so the
// emulator classifies every byte the way the real board does; only casts and
// formatting differ.
namespace daisy {

bool MidiParser::Parse(uint8_t byte, MidiEvent* event_out)
{
    // System Real-Time (F8-FF) is handled at once, whatever the parser state:
    // these single-byte messages may arrive between the data bytes of another
    // message and must not affect running status or parser state.
    if (byte >= 0xF8)
    {
        if (event_out != nullptr)
        {
            MidiEvent rt_event{};
            rt_event.type     = SystemRealTime;
            rt_event.channel  = 0;
            rt_event.srt_type = static_cast<SystemRealTimeType>(byte & kSystemRealTimeMask);
            *event_out        = rt_event;
        }
        return true;
    }

    bool did_parse = false;

    // A status byte resets the parser (except inside SysEx).
    if ((byte & kStatusByteMask) && pstate_ != ParserSysEx)
        pstate_ = ParserEmpty;

    switch (pstate_)
    {
        case ParserEmpty:
            if (byte & kStatusByteMask)
            {
                incoming_message_.channel = byte & kChannelMask;
                incoming_message_.type    = static_cast<MidiMessageType>((byte & kMessageMask) >> 4);

                if (incoming_message_.type < MessageLast)
                {
                    pstate_ = ParserHasStatus;

                    if (incoming_message_.type == SystemCommon)
                    {
                        incoming_message_.channel = 0;
                        incoming_message_.sc_type = static_cast<SystemCommonType>(byte & 0x07);
                        if (incoming_message_.sc_type == SystemExclusive)
                        {
                            pstate_                             = ParserSysEx;
                            incoming_message_.sysex_message_len = 0;
                        }
                        else if (incoming_message_.sc_type > SongSelect)
                        {
                            // No data bytes: complete at once.
                            pstate_ = ParserEmpty;
                            if (event_out != nullptr)
                                *event_out = incoming_message_;
                            did_parse = true;
                        }
                    }
                    else  // Channel Voice or Channel Mode
                    {
                        running_status_ = incoming_message_.type;
                    }
                }
            }
            else
            {
                // Running status.
                incoming_message_.type    = running_status_;
                incoming_message_.data[0] = byte & kDataByteMask;
                if (running_status_ == ChannelPressure || running_status_ == ProgramChange
                    || incoming_message_.sc_type == MTCQuarterFrame
                    || incoming_message_.sc_type == SongSelect)
                {
                    pstate_ = ParserEmpty;
                    if (event_out != nullptr)
                        *event_out = incoming_message_;
                    did_parse = true;
                }
                else
                {
                    pstate_ = ParserHasData0;
                }
            }
            break;

        case ParserHasStatus:
            if ((byte & kStatusByteMask) == 0)
            {
                incoming_message_.data[0] = byte & kDataByteMask;
                if (running_status_ == ChannelPressure || running_status_ == ProgramChange
                    || incoming_message_.sc_type == MTCQuarterFrame
                    || incoming_message_.sc_type == SongSelect)
                {
                    // One data byte only.
                    pstate_ = ParserEmpty;
                    if (event_out != nullptr)
                        *event_out = incoming_message_;
                    did_parse = true;
                }
                else
                {
                    pstate_ = ParserHasData0;
                }

                // Channel Mode messages (reserved controllers 120-127).
                if (running_status_ == ControlChange && incoming_message_.data[0] > 119)
                {
                    incoming_message_.type    = ChannelMode;
                    running_status_           = ChannelMode;
                    incoming_message_.cm_type = static_cast<ChannelModeType>(incoming_message_.data[0] - 120);
                }
            }
            else
            {
                pstate_ = ParserEmpty;
            }
            break;

        case ParserHasData0:
            if ((byte & kStatusByteMask) == 0)
            {
                incoming_message_.data[1] = byte & kDataByteMask;

                // Velocity 0 Note Ons are Note Offs.
                if (running_status_ == NoteOn && incoming_message_.data[1] == 0)
                    incoming_message_.type = NoteOff;

                if (event_out != nullptr)
                    *event_out = incoming_message_;
                did_parse = true;
            }
            // Valid or not, the message is over.
            pstate_ = ParserEmpty;
            break;

        case ParserSysEx:
            if (byte == 0xF7)
            {
                pstate_ = ParserEmpty;
                if (event_out != nullptr)
                    *event_out = incoming_message_;
                did_parse = true;
            }
            else if (incoming_message_.sysex_message_len < SYSEX_BUFFER_LEN)
            {
                incoming_message_.sysex_data[incoming_message_.sysex_message_len] = byte;
                incoming_message_.sysex_message_len++;
            }
            break;

        default: break;
    }

    return did_parse;
}

void MidiParser::Reset()
{
    pstate_                = ParserEmpty;
    incoming_message_.type = MessageLast;
}

}  // namespace daisy
