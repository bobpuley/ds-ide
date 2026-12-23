// Fixture effect of the real-emulator e2e specs (FR-TEST-6/7/8), built and run
// through the extension. Passthrough scaled by the pot, plus, for the specs:
//
//   button D28          held: the output is NaN
//   MIDI in             every note, CC, program change and real-time message is
//                       echoed through both MIDI outputs
//   Program Change 1/2  switch the sample rate to 48 / 96 kHz and print it
//   Program Change 3    writes e2e.txt to the SD card
//   Program Change 4/5  switch a x3 output boost on / off, to go above full scale
//   Program Change 6/7  switch the sample rate to 8 / 192 kHz and print it
//   OLED                a fixed drawing (oled-sd.test.ts draws the same one)
#include "daisy_seed.h"
#include "dev/oled_ssd130x.h"
#include <atomic>
#include <limits>

using namespace daisy;

DaisySeed hardware;

// ds-ide:controls:begin
  AdcChannelConfig ds_ide_adc_cfg[1];
// ds-ide: id=gainPot, kind=pot, pin=15
Switch nanBtn; // ds-ide: id=nanBtn, kind=button, pin=28
// ds-ide:controls:end

// ds-ide:peripherals:begin
  SdmmcHandler ds_ide_sd; FatFSInterface ds_ide_fatfs;
  MidiUartHandler ds_ide_midi_trs;
  MidiUsbHandler ds_ide_midi_usb;
  OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;
// ds-ide:peripherals:end

// inner-loop.test.ts edits this line.
static constexpr float kTrim = 1.0f;

// Written by the main loop, read by the audio callback.
static std::atomic<float> outputBoost{1.0f};

static void AudioCallback(AudioHandle::InterleavingInputBuffer  in,
                          AudioHandle::InterleavingOutputBuffer out,
                          size_t                                size)
{
    nanBtn.Debounce();
    const float gain = nanBtn.Pressed() ? std::numeric_limits<float>::quiet_NaN()
                                        : hardware.adc.GetFloat(0) * kTrim * outputBoost.load(std::memory_order_relaxed);
    for (size_t i = 0; i < size; i++) out[i] = in[i] * gain;
}

static void WriteFileToCard()
{
    static const char kText[] = "written by the effect\n";
    FIL      file;
    unsigned written = 0;
    if (f_open(&file, "e2e.txt", FA_WRITE | FA_CREATE_ALWAYS) != FR_OK) return;
    f_write(&file, kText, sizeof(kText) - 1, &written);
    f_close(&file);
}

static void PrintRates()
{
    hardware.PrintLine("rate %d / %d",
                       static_cast<int>(hardware.AudioSampleRate()),
                       static_cast<int>(hardware.AudioCallbackRate()));
}

static void SwitchRate(SaiHandle::Config::SampleRate rate)
{
    hardware.SetAudioSampleRate(rate);
    PrintRates();
}

static void RunProgram(uint8_t program)
{
    using SampleRate = SaiHandle::Config::SampleRate;
    switch (program)
    {
        case 1: SwitchRate(SampleRate::SAI_48KHZ); break;
        case 2: SwitchRate(SampleRate::SAI_96KHZ); break;
        case 3: WriteFileToCard(); break;
        case 4: outputBoost.store(3.0f, std::memory_order_relaxed); break;
        case 5: outputBoost.store(1.0f, std::memory_order_relaxed); break;
        case 6: SwitchRate(SampleRate::SAI_8KHZ); break;
        case 7: SwitchRate(SampleRate::SAI_192KHZ); break;
        default: break;
    }
}

static void DrawFixedPicture()
{
    for (int y = 0; y < 64; y++)
        for (int x = 0; x < 128; x++)
        {
            const bool border   = x == 0 || x == 127 || y == 0 || y == 63;
            const bool diagonal = x == y;
            const bool block    = x >= 100 && x < 110 && y >= 10 && y < 15;
            ds_ide_oled.DrawPixel(x, y, border || diagonal || block);
        }
    ds_ide_oled.Update();
}

static void Echo(uint8_t* bytes, size_t size)
{
    ds_ide_midi_trs.SendMessage(bytes, size);
    ds_ide_midi_usb.SendMessage(bytes, size);
}

static void HandleMidi(MidiEvent ev)
{
    const uint8_t channel = static_cast<uint8_t>(ev.channel);
    switch (ev.type)
    {
        case NoteOff:
        case NoteOn:
        case ControlChange:
        {
            const uint8_t kind     = ev.type == NoteOff ? 0x80 : ev.type == NoteOn ? 0x90 : 0xB0;
            uint8_t       bytes[3] = {static_cast<uint8_t>(kind | channel), ev.data[0], ev.data[1]};
            Echo(bytes, 3);
            break;
        }
        case ProgramChange:
        {
            uint8_t bytes[2] = {static_cast<uint8_t>(0xC0 | channel), ev.data[0]};
            Echo(bytes, 2);
            RunProgram(ev.data[0]);
            break;
        }
        case SystemRealTime:
        {
            uint8_t status = static_cast<uint8_t>(0xF8 + ev.srt_type);
            Echo(&status, 1);
            break;
        }
        default: break;
    }
}

int main(void)
{
    hardware.Init();
    hardware.SetAudioBlockSize(48);

// ds-ide:controls:init:begin
  nanBtn.Init(daisy::seed::D28, hardware.AudioCallbackRate());
  ds_ide_adc_cfg[0].InitSingle(daisy::seed::A0);
  hardware.adc.Init(ds_ide_adc_cfg, 1);
// ds-ide:controls:init:end

// ds-ide:peripherals:init:begin
  SdmmcHandler::Config ds_ide_sd_cfg;
  ds_ide_sd_cfg.Defaults();
  ds_ide_sd.Init(ds_ide_sd_cfg);
  ds_ide_fatfs.Init(FatFSInterface::Config::MEDIA_SD);
  ds_ide_midi_trs.Init(MidiUartHandler::Config());
  MidiUsbHandler::Config ds_ide_midi_usb_cfg;
  ds_ide_midi_usb_cfg.transport_config.periph = MidiUsbTransport::Config::INTERNAL;
  ds_ide_midi_usb.Init(ds_ide_midi_usb_cfg);
  ds_ide_oled.Init(decltype(ds_ide_oled)::Config());
// ds-ide:peripherals:init:end

    f_mount(&ds_ide_fatfs.GetSDFileSystem(), "/", 1);
    ds_ide_midi_trs.StartReceive();
    ds_ide_midi_usb.StartReceive();
    hardware.adc.Start();
    hardware.StartAudio(AudioCallback);
    PrintRates();

    for (uint32_t tick = 0;; tick++)
    {
        ds_ide_midi_trs.Listen();
        while (ds_ide_midi_trs.HasEvents()) HandleMidi(ds_ide_midi_trs.PopEvent());
        ds_ide_midi_usb.Listen();
        while (ds_ide_midi_usb.HasEvents()) HandleMidi(ds_ide_midi_usb.PopEvent());
        // Again and again, since the extension connects after the first frame.
        if (tick % 100 == 0) DrawFixedPicture();
        System::Delay(1);
    }
}
