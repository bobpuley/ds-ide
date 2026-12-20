// MIDI API probe (FR-DEV-50, FR-DEV-51). Uses every libDaisy v9 MIDI type, enum value,
// field and MidiEvent accessor. It is compiled against the emulator shim
// (tests/shim-compile/run_compile_tests.sh) and built and linked against real
// libDaisy v9 (scripts/hardware-build-examples.sh), so a shim name that v9
// lacks, or a v9 name the shim lacks, fails one of the two builds.
// Never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed      hardware;
MidiUartHandler midi_uart;
MidiUsbHandler  midi_usb;

volatile int sink;

static void UseEvent(MidiEvent ev)
{
    // Unscoped enums, as in v9: both spellings compile.
    switch(ev.type)
    {
        case NoteOff: sink = ev.AsNoteOff().channel + ev.AsNoteOff().note + ev.AsNoteOff().velocity; break;
        case MidiMessageType::NoteOn: sink = ev.AsNoteOn().note + ev.AsNoteOn().velocity; break;
        case PolyphonicKeyPressure:
            sink = ev.AsPolyphonicKeyPressure().note + ev.AsPolyphonicKeyPressure().pressure;
            break;
        case ControlChange: sink = ev.AsControlChange().control_number + ev.AsControlChange().value; break;
        case ProgramChange: sink = ev.AsProgramChange().program; break;
        case ChannelPressure: sink = ev.AsChannelPressure().pressure; break;
        case PitchBend: sink = ev.AsPitchBend().value; break;
        case SystemCommon:
            switch(ev.sc_type)
            {
                case SystemExclusive: sink = ev.AsSystemExclusive().length + ev.AsSystemExclusive().data[0]; break;
                case MTCQuarterFrame:
                    sink = ev.AsMTCQuarterFrame().message_type + ev.AsMTCQuarterFrame().value;
                    break;
                case SongPositionPointer: sink = ev.AsSongPositionPointer().position; break;
                case SongSelect: sink = ev.AsSongSelect().song; break;
                case SCUndefined0:
                case SCUndefined1:
                case TuneRequest:
                case SysExEnd:
                case SystemCommonLast: sink = ev.sysex_message_len + ev.sysex_data[0]; break;
            }
            break;
        case SystemRealTime:
            switch(ev.srt_type)
            {
                case TimingClock:
                case SRTUndefined0:
                case Start:
                case Continue:
                case Stop:
                case SRTUndefined1:
                case ActiveSensing:
                case Reset:
                case SystemRealTimeLast: sink = static_cast<int>(ev.srt_type); break;
            }
            break;
        case ChannelMode:
        {
            ChannelModeEvent cm = ev.AsChannelMode();
            sink                = cm.channel + cm.value + static_cast<int>(cm.event_type);
            switch(ev.cm_type)
            {
                case AllSoundOff: sink = ev.AsAllSoundOff().channel; break;
                case ResetAllControllers: sink = ev.AsResetAllControllers().value; break;
                case LocalControl:
                    sink = ev.AsLocalControl().local_control_on + ev.AsLocalControl().local_control_off;
                    break;
                case AllNotesOff: sink = ev.AsAllNotesOff().channel; break;
                case OmniModeOff: sink = ev.AsOmniModeOff().channel; break;
                case OmniModeOn: sink = ev.AsOmniModeOn().channel; break;
                case MonoModeOn: sink = ev.AsMonoModeOn().num_channels; break;
                case PolyModeOn: sink = ev.AsPolyModeOn().channel; break;
                case ChannelModeLast: break;
            }
            break;
        }
        case MessageLast: break;
    }
    sink = MidiEvent::GetTypeAsString(ev)[0];
}

static void AudioCallback(AudioHandle::InterleavingInputBuffer  in,
                          AudioHandle::InterleavingOutputBuffer out,
                          size_t                                size)
{
    for(size_t i = 0; i < size; i++)
        out[i] = in[i];
}

int main(void)
{
    hardware.Init();

    MidiUartHandler::Config uart_cfg;
    midi_uart.Init(uart_cfg);
    MidiUsbHandler::Config usb_cfg;
    usb_cfg.transport_config.periph = MidiUsbTransport::Config::INTERNAL;
    midi_usb.Init(usb_cfg);

    // FR-DEV-51: real-time messages to a callback on one handler, queued on
    // the other.
    midi_uart.StartReceiveRt([](MidiEvent& ev) { sink = static_cast<int>(ev.srt_type); });
    MidiUsbHandler::MidiEventCallback none;
    midi_usb.StartReceiveRt(none);
    midi_usb.StartReceive();
    sink = midi_uart.RxActive() + midi_usb.RxActive();

    MidiParser parser;
    parser.Init();
    MidiEvent parsed;
    if(parser.Parse(0xF8, &parsed))
        UseEvent(parsed);
    parser.Reset();

    hardware.StartAudio(AudioCallback);
    for(;;)
    {
        midi_uart.Listen();
        while(midi_uart.HasEvents())
            UseEvent(midi_uart.PopEvent());
        midi_usb.Listen();
        while(midi_usb.HasEvents())
            UseEvent(midi_usb.PopEvent());
        System::Delay(1);
    }
}
