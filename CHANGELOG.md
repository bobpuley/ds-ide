# Changelog

All notable changes to ds-ide are documented here.
Versions follow [Semantic Versioning](https://semver.org/). Entries describe what a user can notice in each release, in plain language.

## 0.29.6 — 2026-12-23

- No changes to how Daisy IDE works. This release extends the automated tests behind the scenes: the clipping warning in the Scope, the signal of every input generator, and effects running at 8 kHz and 192 kHz are now checked automatically.

## 0.29.5 — 2026-12-22

- Fixed: text your effect prints with `PrintLine` or `Logger` now appears in the output as soon as it is printed. Before, it could stay hidden until a lot of text had piled up or the emulator stopped.
- Behind the scenes, the emulator is now tested automatically from build to sound: controls, input generators, sample rates, MIDI, OLED, SD card, and recording and replay.

## 0.29.4 — 2026-12-22

- No changes to how Daisy IDE works. This release extends the automated tests behind the scenes: the board-variant question, the memory-usage warnings and the start of a board flash are now checked automatically.

## 0.29.3 — 2026-12-22

- **TCA9534 I/O expander**: drag it from the Wiring Editor's palette onto the I2C1 bus to add eight digital pins. Choose its address (0x20–0x27) and make each pin an input or an output in its popover; the setup code is written for you and builds for the real board. It needs libDaisy 9.
- In the Controls Editor the expander is one card: inputs are buttons you can press, outputs are LEDs that light up when your effect sets them high.
- An I2C OLED and the expander can now share the same two pins, each at its own address. If two devices would use the same address, the message suggests a free one.
- Effects that use libDaisy's `I2CHandle` now compile in the emulator. Transfers do nothing there: sends succeed and receives read zeros.
- Fixed: LEDs that your effect set before the editor had connected could stay dark; they now show their real state.

## 0.29.2 — 2026-12-21

**More of libDaisy 9 works in the emulator.** Code that checks the board revision, logs through libDaisy's `Logger`, or debounces inputs with `DigitalControl` now builds and runs in the emulator as well as on the board.

- `CheckBoardVersion()` works. The board detects its revision itself; in the emulator you choose it with the new **Board Version** setting (`ds-ide.boardVersion`, default Daisy Seed 1.1), which you can set per project. Changing it applies the next time the effect starts.
- `Logger` works with every destination: internal USB, external USB, semihosting and UART (including `Configure()` for UART). Everything it prints appears in the same output as `PrintLine`; `LOGGER_NONE` stays silent. The `FLT_FMT`/`FLT_VAR` float helpers work too.
- `DigitalControl` debounces inputs that don't come straight from a pin (an expander, a shift register, a value you compute), exactly as on the board, including `TimeHeldMs()`. `System::GetNow()` is available as well.

## 0.29.1 — 2026-12-20

**Effects can choose their sample rate.** `SetAudioSampleRate()` from libDaisy 9 now works in the emulator, at every rate the board supports: 8, 16, 32, 48, 96 and 192 kHz. Your effect runs at the rate it asks for, and `AudioSampleRate()` and `AudioCallbackRate()` report it.

- Your computer's speakers and audio input keep running at their own rate; the emulator converts the sound to and from your effect's rate, so it sounds the same at any rate.
- The scope, the spectrum, the input generators, WAV files and session recordings all follow the effect's rate: a 1 kHz tone reads 1 kHz on the scope and the spectrum at 8 kHz as well as at 192 kHz, and a WAV file keeps its pitch.
- The scope no longer leaves small gaps between updates, and stays smooth at low rates.
- On the board, libDaisy 9 needs audio stopped before the rate changes. If your effect changes the rate after `StartAudio()`, the emulator applies it anyway and shows a warning in the scope's event log, so you know to fix it before flashing.

## 0.29.0 — 2026-12-20

**MIDI in the emulator now matches libDaisy 9.** Every MIDI message type that libDaisy 9 knows is now understood by the emulator, with the same names, so MIDI code written for the real board builds and runs in the emulator unchanged.

- Pitch bend, channel pressure (aftertouch), polyphonic key pressure, channel mode messages (All Notes Off, ...), system common messages and real-time messages now reach your effect. Previously only notes, Control Change and Program Change did.
- MIDI bytes are now read the way libDaisy 9 reads them on the board: running status works, a clock byte in the middle of a message no longer breaks it, and a Note On with velocity 0 arrives as a Note Off.
- `StartReceiveRt()` is supported on MIDI TRS and MIDI USB: clock, start, stop and other real-time messages go straight to your callback instead of the event queue, as on the board.
- Clock, Start, Stop, Continue, Active Sensing and Reset from a connected MIDI device or DAW now reach the emulator. Before, MIDI clock and active sensing from a host device were dropped.
- The MIDI panel has a new **Clock** box: set a tempo and press Start, Stop or Continue to send MIDI clock (24 pulses per quarter note) to your effect. The clock keeps running when you redeploy, and stops when you close the panel.
- The MIDI monitor shows every message type by name, including real-time messages. A "Hide Clock & Active Sensing" option (on by default) keeps those frequent messages out of the list.

## 0.28.4 — 2026-12-20

**Build for Hardware now uses libDaisy 9.** The libDaisy copy that Daisy IDE downloads for hardware builds moves from v8.1.0 to v9.0.0 (DaisySP is unchanged). On your next hardware build, Daisy IDE downloads and builds the new copy once (about 9 MB) and removes the old one.

- Pots now reach full scale on the real board. With libDaisy 8.1.0 a pot at full rotation read about 0.97 instead of 1.0, while the emulator already went to 1.0. Hardware and emulator now agree.
- The board now detects Daisy Seed 1.2 and Seed3.
- If you tuned an effect around the old, slightly reduced pot range, it may behave a little differently on hardware.

## 0.28.3 — 2026-12-18

Maintenance release with no visible changes: development tools updated and the Windows package check fixed.

## 0.28.2 — 2026-12-07

The release notes in this file are rewritten for end users: every version now describes what you can notice, in plain language, without internal requirement or milestone codes.

## 0.28.1 — 2026-12-07

Hovering a pin on the Wiring Editor board now describes every wired item the same way. A pot on D15 shows `ADC0 · Pot` with the ADC0 function highlighted, and buttons, LEDs, toggles, RGB LEDs and encoders show `GPIO · <device type>` with the GPIO function highlighted. OLED pins are unchanged.

## 0.28.0 — 2026-12-06

**Wiring Editor board view polish** — the board drawing matches the official Daisy pinout image, every pin explains itself on hover, and the board sits on the editor background in every theme.

- **Board rotated 180°:** the micro-USB connector is now at the bottom, pin 1 (D0) bottom-right and pin 21 top-left, as in the Daisy documentation. Bus brackets, drop lanes, drag and drop and the USB-connector highlight work as before.
- **Pin-function popover:** hovering any pin shows its number and names, its STM32 pin, the owning peripheral's "signal · owner" line when there is one, and its functions grouped by peripheral (GPIO, UART, SPI / I2S, I2C, SDMMC, TIM, …) with the function in use highlighted. Power, ground and audio pins show their fixed function. It replaces the old text tooltip on pins; the popover that opens when you click a wired pin is unchanged, and the hover popover stays hidden while it is open or while you drag.
- **Accurate pin data:** the functions come from the official Daisy pinout and are cross-checked against the board schematic.
- **Transparent, borderless board frame:** the drawing no longer sits in a mismatched box in dark themes; high-contrast themes keep their contrast border.

## 0.27.7 — 2026-12-06

**Hardware build out of the box** — every bundled example and every new project builds for the real Daisy Seed straight from the IDE, with nothing to install beyond the ARM toolchain.

- **libDaisy and DaisySP come with Daisy IDE:** the first **Build for Hardware** downloads a pinned bundle (libDaisy v8.1.0, the version the emulator matches, plus DaisySP; about 9 MB), verifies it and builds both libraries once in the extension's storage, under a progress notification you can cancel. Every project and every later build reuses them; uninstalling the extension removes them. A cancelled, failed or offline attempt leaves nothing behind and says what to do: **Retry**, or **Set ds-ide.libDaisyPath…**. A missing ARM toolchain or `make` is reported before anything is downloaded.
- **Project link:** a project reaches the libraries through `.ds-ide/libs/libDaisy` and `.ds-ide/libs/DaisySP` (symlinks on macOS, directory junctions on Windows), created or corrected before each build. Projects and storage paths with spaces build.
- **Your own libDaisy:** the new setting `ds-ide.libDaisyPath` points the build at your own built libDaisy checkout; DaisySP still comes from Daisy IDE. A path that doesn't contain a built libDaisy is reported, with an **Open Setting** button.
- **Makefiles everywhere:** every example and every project made with **Create New Effect Project** has a libDaisy-style `Makefile`, so the folder also builds outside the IDE. New projects also get a `.gitignore` for `.ds-ide/` and `build/`. The README no longer lists hardware builds of examples and new projects as a limitation.
- **Add Makefile:** when Build for Hardware finds no Makefile, the error offers **Add Makefile**, which writes one for the project's effect source (never overwriting an existing file) and builds.

## 0.27.6 — 2026-12-06

**Hardware build parity** — everything the extension generates, and every bundled example, now builds unchanged for the real Daisy Seed, and the emulator rejects the same code libDaisy rejects.

- **Toggle:** the toggle is now an on-off-on switch on two pins, A and B, as libDaisy's `Switch3::Init(pina, pinb)` needs; its middle terminal goes to GND. Placing one claims two pins and writes `Init(D<a>, D<b>)`. The Wiring Editor labels the pins `A=… B=…` and says where the middle terminal goes. A toggle written by an earlier version, with one pin, is flagged as needing a second pin; moving it re-places it with both. The emulator's `Switch3` has libDaisy's API: `Read()` returns `POS_CENTER`, `POS_UP` or `POS_DOWN`, and there is no `Debounce()`.
- **RGB LED polarity:** click a placed RGB LED to choose **Common cathode** (common leg to GND, the default) or **Common anode** (common leg to 3V3). The choice is the fourth argument of its `Init` call, which libDaisy requires; it is read back from the source, and an older three-argument line gets it on the next change. Moving an RGB LED keeps its polarity. Both polarities look the same in the emulator.
- **SD card and MIDI TRS:** the generated setup now uses libDaisy's calls: `SdmmcHandler::Config` with `Defaults()`, `ds_ide_sd.Init(cfg)` and `ds_ide_fatfs.Init(FatFSInterface::Config::MEDIA_SD)`, and `ds_ide_midi_trs.Init(MidiUartHandler::Config())`. Turning the peripheral off and on replaces the old argument-less lines.
- **OLED header:** enabling the OLED adds `#include "dev/oled_ssd130x.h"` after your last `#include` if it is missing, and leaves it when the OLED is turned off. As on hardware, the emulator's `daisy_seed.h` no longer declares the OLED driver types.
- **Stricter emulator:** `RgbLed::Init`, `SdmmcHandler::Init`, `FatFSInterface::Init` and `MidiUartHandler::Init` no longer have default arguments, and `MidiEvent::As*()` are no longer `const`, matching libDaisy v8.1.0. A project that relied on the old shortcuts now gets the same compile error in the emulator that it would get for the board.
- **Examples and AI agent guide:** `controls-tour`, `controls-sd-logger` and `midi-synth` now use the libDaisy API (the mode toggle is on D27 and D29). All six examples build for the board. The AI agent guide shows the two-pin toggle, the RGB LED polarity, and the SD card and MIDI TRS setup.

## 0.27.5 — 2026-12-06

**OLED wiring fix** — the OLED is wired and initialised like real libDaisy on both buses.

- **SPI1 pins:** an OLED on SPI1 now occupies the pins of libDaisy's 4-wire SPI driver: D7 CS, D8 SCK, D9 DC, D10 MOSI and D30 RESET. D9 was shown as MISO, which the display does not use, and D30 was missing, so its conflicts went undetected. An SPI OLED and MIDI USB on the external USB pins now conflict on D30, as on hardware. In the Wiring Editor, the OLED's bracket and drop lane cover both sides of the board.
- **I2C1 by default:** a newly placed OLED goes on I2C1 (D11 SCL, D12 SDA), which suits most 4-pin SSD1306 modules. An OLED already declared with the SPI driver keeps SPI1.
- **Hardware-compatible setup:** the generated init is now `ds_ide_oled.Init(decltype(ds_ide_oled)::Config());`, which compiles against real libDaisy. The emulator's `OledDisplay::Init` no longer accepts a call without a config, so code that would fail on hardware fails in the emulator too. Projects written by an earlier version keep building once the OLED is toggled or its bus is switched, which replaces the old `Init();` line. A `dev/oled_ssd130x.h` header is now available in the emulator, so effect code can include it as on hardware.
- **Examples:** `midi-synth-oled` is now two examples, `midi-synth-oled-i2c` and `midi-synth-oled-spi`, identical apart from the display bus. Their source compiles for the real board. The AI agent guide shows the I2C default and lists the OLED pins for both buses.

## 0.27.4 — 2026-11-23

**Real-time concurrency fixes** — the last batch of high-priority fixes from the code review.

- **WAV input:** loading a different WAV file, or switching away from WAV input, while a WAV is playing can no longer free the audio data while the audio thread is still reading it, which could crash the emulator or play garbage.
- **Replay restart:** pressing Replay while a replay is running, or stopping it, now waits for the audio thread to finish the current block before the recording is closed and reopened. The restarted replay plays from the beginning, with nothing left over from the previous one.
- **Audio settings and stopping:** a change of sample rate or buffer size now always takes effect, including while live audio is running and when it arrives together with an input-mode change; previously it depended on timing, and the effect could compute for a different rate than the device used. Stopping the emulator can no longer hang waiting for the audio thread.

## 0.27.3 — 2026-11-23

**Daily-use correctness fixes** — second batch of fixes from the code review.

- **Wiring Editor edits:** wiring, unwiring, moving controls and enabling peripherals now run one at a time and always apply to the effect source as it is now. Quick successive actions, or a change made meanwhile by you, git or a coding agent, can no longer corrupt the source; if the file keeps changing, the edit is refused with a message. The file is saved after an edit only if it had no unsaved changes, so your own pending edits are no longer saved for you.
- **Audio block size:** the effect's audio callback now always receives exactly the block size set with `SetAudioBlockSize()` (48 by default, 4 in the bundled examples), as on the Daisy Seed, whatever buffer size the computer's audio device uses. Anything timed per callback (LFOs, envelopes, `Metro`, debounce) now runs at the hardware rate, and buffers sized from the block size can no longer overflow. Output is delayed by at most one block (under 1 ms at 48 frames).
- **LEDs and MIDI out from the audio callback:** `SetLed`, `Led::Update`, `RgbLed::Update` and MIDI `SendMessage` are now safe to call from the audio callback and the main loop at the same time. LEDs always show the latest value; MIDI messages arrive intact and in order, and any dropped because the queue was full are counted.

## 0.27.2 — 2026-11-23

**Robustness fixes** — first batch of fixes from the code review.

- **Malformed emulator messages:** a message from the emulator whose type names a built-in object key (`constructor`, `__proto__`, `toString`, …) is now rejected instead of passing as valid or throwing. If handling one line fails, that line is counted as malformed and the rest of the data is still processed.
- **Debugger crash:** if `lldb-dap` crashes or is killed during F5 debugging, the session now ends cleanly: the emulator stops, the debug toolbar goes away, and the Debug Console says why. Previously this could raise an error in the Extension Host and leave the toolbar running. Stop and Restart behave as before.
- **Failed debug launch:** if the rebuild on Restart, or attaching the debugger, fails, the session now ends with an error instead of staying in "launching".

## 0.27.1 — 2026-11-21

**Documentation for Windows** *(no change to the extension's behaviour)*

- **README:** no longer says the extension is macOS-only. Requirements, installation (one package per platform, `Ctrl+Shift+P` on Windows), the Debugging and Limitations sections, and the feedback checklist now cover Windows, and a new **Windows** section explains the audio and debugging setup, the toolchain download (what it fetches, its size, where it goes, how to install it later or from local archives), hardware tools and the WinUSB driver (Zadig) for flashing, and what is not verified yet on Windows.
- **Third-party notices (`LICENSES.md`):** RtAudio, which ships inside the package, is now listed with its licence; the managed Windows toolchain (llvm-mingw, CMake, Ninja) is described as downloaded, not bundled; the `lldb-dap` entry now covers Windows.
- The bug report form asks for the operating system instead of the macOS version and gives the Windows log location; the examples README and `CONTRIBUTING.md` explain the Windows setup (including building the native `midi` addon, or skipping it with `--ignore-scripts`).

## 0.27.0 — 2026-11-20

**Windows support** *(developed as the pre-releases `0.25.0-win.1` … `0.25.0-win.8`, whose entries are kept below)*

- **Windows 10/11 x64** is now supported: the emulator builds with clang/MinGW, talks to the extension over TCP loopback, and plays audio through WASAPI (RtAudio). Measured on Windows: 0 xruns, shared-mode latency about 12–16 ms.
- **Managed toolchain:** on first use the extension can download llvm-mingw (with `lldb-dap`), CMake and Ninja, verified by SHA-256, with consent, progress and recovery; a toolchain you installed yourself always wins.
- **Debugging on Windows:** F5 attaches `lldb-dap` to the emulator; DWARF breakpoints and variables work; audio switches to the simulated clock while stopped.
- **Host MIDI bridge** works on Windows (WinMM); the native rebuild is a Node script (`scripts/rebuild-midi-native.mjs`), and the extension is packaged as one VSIX per platform: `darwin-arm64` and `win32-x64`.
- Fixes: the run session no longer causes an unhandled `forEach` error in VS Code on every F5; LF line endings are enforced on every checkout.
- Not verified on hardware: Build & Flash with `dfu-util`/WinUSB on Windows, the MIDI bridge with a physical controller, and ASIO.
- macOS behaviour is unchanged.

## 0.25.1 — 2026-11-17

**AI agent guide**

- New `DAISY_IDE_AI_GUIDE.md`, shipped with the extension and written for coding agents (Claude Code, Copilot, Codex, Cursor and others): the `ds-ide:` code conventions, `controllers.yaml`, what the emulator supports, and a checklist for adapting an existing effect.
- **Create New Effect Project** now adds the guide and an `AGENTS.md` that points to it.
- New command **Daisy IDE: Add AI Guide to Project**: copies the guide into the current project and, for the agent files it finds (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules`), appends a one-line pointer to the ones you choose. It never rewrites existing content and a second run changes nothing.
- Fix: the Controls and Wiring editors now refresh when the effect source or `controllers.yaml` changes on disk outside the VS Code editor (a coding agent, git, a terminal), instead of keeping the old state until a window reload.

## 0.25.0 — 2026-11-14

**First public preview**

Daisy IDE lets you write, run and debug Daisy Seed audio effects in VS Code without a board: your effect is compiled for your Mac and runs in an emulator with a scope, virtual pots, buttons, toggles, LEDs and encoders, a MIDI keyboard and monitor, an OLED viewer and a virtual SD card. Building for the real Daisy Seed and flashing it over DFU is there too.

This is a **preview**: it is published as a Marketplace pre-release, runs on **macOS with Apple Silicon only**, and has [known issues and limitations](README.md#known-issues) listed in the README. Windows support is planned for a later release.

- Five examples (controls, MIDI, OLED, SD card, a tremolo-filter effect) that open and run with one click on **Run Daisy Effect**.
- A rewritten README, clear messages when CMake, the Xcode Command Line Tools, the Arm toolchain or `dfu-util` are missing, and a Deploy that works after a restart.
- Licensed under the PolyForm Shield License 1.0.0: free to use, including for your own effects; competing products need a commercial agreement.
- **Feedback:** please open an issue at https://github.com/bobpuley/ds-ide/issues (bug report, feature request) using the forms provided.

## 0.24.9 — 2026-11-14

**Marketplace readiness**

- The package is flagged as a preview, with a one-sentence description, categories, Daisy-specific keywords (Electro-Smith, libDaisy, DaisySP, MIDI and more) and a dark gallery banner.
- Issue forms for bug reports (versions, steps, output, the `crashed with code` lines) and feature requests; questions are pointed to the README.
- The repository is public; its history was scanned and no secrets were found, and every link in the published README resolves.

## 0.24.8 — 2026-11-14

**First-run polish II**

- Without the Xcode Command Line Tools the emulator build stops with "Xcode Command Line Tools not found. Run `xcode-select --install` and try again." (notification and output channel, no empty Show Problems button). The `lldb-dap` message names the same command.
- The missing Arm toolchain and missing `dfu-util` hints now also appear in the output channel, not only in a notification.
- **Build for Hardware** checks for a `Makefile` first and says "No Makefile in this project. Build for Hardware needs a libDaisy-style project; see Limitations in the README." instead of letting `make` fail.
- **Deploy to Emulator** in a fresh window uses the project's existing build, or says "Nothing built yet. Run Daisy IDE: Run Daisy Effect, or Build for Emulator first." The Scope and Controls Editor now open only after a successful deploy.
- The extension now requires VS Code 1.140 or later (the version the native MIDI addon was built and tested for), matching the README. With the addon unable to load, the on-screen MIDI keyboard keeps working.

## 0.24.7 — 2026-11-14

**Licensing**

- Daisy IDE is now licensed under the PolyForm Shield License 1.0.0 everywhere: the `LICENSE` file, the package metadata and `LICENSES.md`. Before, `LICENSE` said GPL-3.0 while the metadata said MIT.
- The README's License section says in plain words: use it for anything, what you build is yours, competing with the IDE needs a commercial agreement.
- A "Commercial licence enquiry" issue template is the route for such agreements.
- `CONTRIBUTING.md` sets the terms for contributions.

## 0.24.6 — 2026-11-13

**README polish**

- The README opens with what Daisy IDE is, a visible preview notice and the platform scope (macOS, Apple Silicon only).
- Real requirements, split into what the emulator needs (CMake 3.20 or later, Xcode Command Line Tools) and what only hardware needs (Arm toolchain, dfu-util, a board); installation shows the Marketplace pre-release route first. The README said CMake 3.19 while the build needs 3.20.
- The quick start is built on the examples and **Run Daisy Effect**, with a second path through **Create New Effect Project**.
- Features and editor sections describe what shipped: Scope and spectrum, input generators, record and replay, the full device set, MIDI, OLED and SD card panels, debugging with **Debug Daisy Effect**, hardware build and flash, and the three settings. A new Examples section links the five examples.
- Known issues (the intermittent window close after opening a folder, with what to send; Deploy needing a build from the same session) and Limitations (Apple Silicon only, not cycle-accurate, hardware build needs a `Makefile`, OLED pixels only, encoder click).
- Developer content moved to a new `CONTRIBUTING.md`; the README has a Feedback section pointing at the GitHub issues page and saying what to include. The three README screenshots are refreshed.
- An example's emulated SD card (`examples/**/sdcard/`) is ignored by git and left out of the package.

## 0.24.5 — 2026-11-13

**Example curation**

- A project with no DaisySP of its own now builds against the extension's bundled DaisySP; a project's own copy still wins. A plain copy of a DaisySP example no longer fails with `'daisysp.h' file not found`.
- The milestone-named demos are gone. `examples/` holds five meaningfully named, standalone examples, each with a README (what it shows, how to run it, what to try, what you learn): `tremolo-filter` (now also documents breakpoint debugging), `controls-tour`, `midi-synth`, `midi-synth-oled`, `controls-sd-logger`. An index in `examples/README.md` lists them in learning order.
- `controls-tour`: pot, button, toggle, LED, RGB LED and encoder in plain libDaisy, each wired to something you can hear or see.
- `midi-synth` plays a DaisySP oscillator from the MIDI panel's keyboard with Control Change #1 selecting the waveform; `midi-synth-oled` adds an OLED that draws the selected waveform as a pixel shape.
- `controls-sd-logger` logs every control action to `actions.txt` on the SD card, through a lock-free queue so the audio callback never touches the card. The FatFs host shim gains `f_sync`.
- Fix: the emulator now starts in the project folder, so its virtual SD card is `<project>/sdcard/` whichever way VS Code was launched. Before, the card landed in VS Code's working directory (or failed to mount when that was `/`), and the SD viewer, which reads `<project>/sdcard/`, never saw it.
- Fix: the SD viewer follows the card: it refreshes about once a second while the card is enabled, re-reads an expanded file whose size changed, always re-reads on Refresh, and a long preview scrolls. Before, a preview was cached on first open and never updated.

## 0.24.4 — 2026-11-12

**First-run experience fixes**

- The extension declares that it does not support untrusted workspaces, with an explanation, so Restricted Mode shows why Daisy IDE is disabled instead of silently hiding the Controls/Wiring icons. The README quick start tells users to trust the folder.
- A missing CMake is detected and reported as "CMake not found. Install it (brew install cmake) and try again." in the notification and the build output, instead of a bare "Build failed" with an empty Problems list.
- The extension activates when a folder containing a Daisy project (`*.cpp`, `src/*.cpp`, `source/*.cpp`) is opened, so Run Daisy Effect and the editor play button are available without first using another Daisy command.
- Packaging: `darwin-arm64` target, trimmed package contents, third-party notices for node-midi/RtMidi, repository and bugs URLs.

## 0.25.0-win.8 — 2026-11-20

**Windows verification** *(pre-release)*

- Windows was tested end to end: build, run, scope, FFT and controls; WASAPI audio in shared mode, output-only and duplex (about 12–16 ms latency, 0 xruns); F5 debugging with breakpoints and variables; and a fresh install with the managed toolchain download. Not yet verified: Build & Flash with `dfu-util`, the MIDI bridge with a physical controller, ASIO.
- Fix: F5 on Windows no longer makes VS Code log an unhandled `forEach` error.
- Fix: line endings are LF on every checkout.

## 0.25.0-win.7 — 2026-11-19

**Windows MIDI and packaging** *(pre-release)*

- The host MIDI bridge now opens every input port on Windows too. A missing or unloadable `midi` addon still only logs a warning, and the on-screen keyboard keeps working.
- The native MIDI addon is rebuilt by a Node script (`scripts/rebuild-midi-native.mjs`) for the current OS. On Windows this needs the Visual Studio Build Tools (C++ workload); without them the addon stays unbuilt.
- The extension is packaged as one VSIX per platform: `darwin-arm64` and `win32-x64`.

## 0.25.0-win.6 — 2026-11-19

**Managed Windows toolchain** *(pre-release)*

- On Windows the extension can download the tools it needs on first use: llvm-mingw (with `lldb-dap`), CMake and Ninja, each verified by SHA-256, with a mirror as fallback. A modal prompt states the download size (about 248 MB) and disk space needed (up to 902 MB); progress is a cancellable notification. A failed download (offline or proxy, HTTP error, hash mismatch, disk full, unpack failure) gives a clear message with **Retry** and, where it helps, **Install from local archives…**.
- New commands **Install Windows Toolchain** and **Install Windows Toolchain from Local Archives** (for air-gapped machines), shown only on Windows. The emulator build and the debugger offer the download when a tool is missing.
- A partial download or extraction is never taken for an install. A tool you installed yourself always wins over the managed one. The managed set does not include the ARM compiler, `make` or `dfu-util`, so Build for Hardware offers no download.
- The emulator builds, starts and connects even when the tools are not on PATH.

## 0.25.0-win.5 — 2026-11-18

**Windows toolchain, debug and flash discovery** *(pre-release)*

- Windows discovery of `arm-none-eabi-gcc`, `dfu-util`, `make`, CMake and the C++ compiler in the usual install locations (Arm GNU Toolchain, xPack, MSYS2, LLVM, Chocolatey, Scoop, WinGet). Install hints and "not found" messages are per platform, and the emulator build no longer asks `xcode-select` on Windows. macOS and Linux lookups are unchanged.
- Build for Hardware on Windows locates and runs `make` by full path and says how to get one if it is missing. The standard DaisyExamples Makefile builds unmodified with xPack gcc and MSYS2 make.
- A board that shows up without a WinUSB driver is now explained, with the Zadig steps, in the Daisy view and when flashing, instead of reading as "no board" or a bare exit code.
- Debug Daisy Effect finds `lldb-dap` on macOS, Linux and Windows and gives the right remedy when it is missing. A breakpoint was verified on Windows.
- Fix: the emulator now builds with MinGW's libc++ headers (found by building `examples/tremolo-filter` on Windows).
- Fix: the Windows install hint for `arm-none-eabi-gcc` no longer names an MSYS2 package that does not exist.

## 0.25.0-win.4 — 2026-11-08

**Windows audio** *(pre-release)*

- Live audio on Windows through WASAPI (RtAudio): output-only first, then duplex input and output, adapting mono and multichannel devices to stereo. If a device cannot be opened the emulator falls back to silent software audio, as on macOS.
- The Scope history now shows the actual buffer size and latency, and a notice when the device runs at a different buffer size or sample rate than requested.
- Measurements show WASAPI shared mode is sufficient (about 10.7 ms period), so no native WASAPI backend is needed.
- The bundled `midi` addon matches the VS Code host again (Electron 43.7.3, VS Code 1.140.0).

## 0.25.0-win.3 — 2026-10-05

**Audio backend rework** *(pre-release; no change in behaviour on macOS)*

- The emulator's audio engine now sits behind a platform-neutral audio device, with CoreAudio as the macOS implementation, to prepare for Windows.
- The audio callback no longer allocates memory, and xrun timing uses a portable clock.

## 0.25.0-win.2 — 2026-10-04

**Windows communication and process lifecycle** *(pre-release)*

- The extension and emulator talk over a Unix socket on macOS (unchanged) and over TCP on `127.0.0.1` on Windows. On TCP, the extension generates a per-session token and the emulator closes any connection that does not present it within 2 seconds.
- Stopping the emulator now asks it to shut down first: it stops audio, finishes an active recording and exits cleanly, and is force-killed only after 2 seconds. A late-exiting emulator no longer clears a newer emulator's PID file.
- The check for a leftover emulator uses `ps` on macOS and `tasklist` on Windows and rejects garbled PID files.
- Fix: the OLED frame stream no longer drops an uncounted frame under load.

## 0.25.0-win.1 — 2026-10-04

**Windows build foundations** *(pre-release)*

- The emulator source builds on Windows (clang/MinGW with Ninja): POSIX-only file and signal code is isolated, and CMake picks the right libraries per platform.
- The extension builds with `cmake --build -j <N>`, uses the Ninja generator on Windows and runs `effect_emu.exe` there.
- Fix: the emulator's safety tests link again after the input-generator change.

## 0.24.3 — 2026-10-03

**Input generators**

- The Scope's Input select is grouped into *Generators* (Sine, Noise, Log sweep, Impulse, Step, Silence, Two-tone) and *External* (Live mic, WAV). Sine stays the default.
- Each generator has its own parameter row, shown only while it is selected, with a hint on Silence, Impulse, Step and Two-tone.
- Generators are deterministic (fixed-seed noise, phase-continuous sweep, sample-exact Impulse and Step periods), work in simulated and real-time modes, and never block the audio thread. Replay and WAV keep priority.
- The host remembers each generator's parameters for the session and re-applies them after a redeploy. Selecting a generator leaves Time, Gain, Scale and Trigger as they are.

## 0.24.2 — 2026-10-03

**Scope toolbar popovers**

- Gain, Scale, Trigger, frequency axis and level mode are now one chip each showing only the current value, replacing thirteen segmented buttons.
- Clicking a chip opens a popover that flips above when it would leave the view. The active entry shows ✓; Trigger has Edge and Source groups, with Source disabled while Free. Esc, click outside and picking close it; ↑/↓/Enter work and the menu is announced to screen readers.
- A chip that is not at its default shows its value in the warning colour with a ●.

## 0.24.1 — 2026-10-02

**Editor polish**

- The Wiring Editor has a collapsible legend under the hint line: free pin, free ADC input (with its A-label), one entry per wired device colour, bus peripheral pin, and power / non-assignable.
- The play/stop marker is gone from the Controls Editor header; cards still dim while the emulator is stopped.
- Three icon buttons in the Controls Editor header: **Align to grid**, **Auto-arrange** (rows in controls-block order, wrapping at the panel width) and **Reset positions**. They save automatically and are disabled in the legacy yaml-only mode.
- Scope toolbar: the cursor read-out is an overlay on the plot, so hovering no longer wraps the toolbar onto a second row; buttons share one height and font, and unselected buttons have a more visible border.
- New 20 ms/div time base; the scope capture window grows from 150 ms to 300 ms to match.

## 0.24.0 — 2026-10-01

**Reachability**

- New commands **Show Scope**, **Show OLED Display**, **Show MIDI Panel**, **Focus Controls Editor** and **Focus Wiring Editor** reopen any panel without a build or deploy. Show Scope with no emulator running opens the idle panel.
- The Daisy view is visible in every workspace; outside a Daisy project it shows a **Create New Effect Project** button. The Controls Editor's empty canvas has an **Open Wiring Editor** button.
- A "Get started with Daisy Seed" walkthrough: create a project, wire a pin, run it, watch and tune.
- The README no longer names commands that don't exist, and its outdated "Open Wiring Editor" and click-a-pin text is corrected.
- The Controls Editor saves its layout about 500 ms after a drag ends or a field is committed; the 💾 button is removed.

## 0.23.0 — 2026-09-30

**Scope: single-shot capture at full rate**

- With a Rising or Falling trigger, **1× Single** now captures a window at full rate and freezes on its trigger point, so short transients are caught. A time base too fine for the normal display stream draws full-rate windows (about 5 requests per second). Free-run single-shot stays best effort.
- Toolbar: the snapshot and CSV buttons are grouped, the 1× Single label no longer changes while armed, and Freeze / 1× Single are disabled and reset while audio is stopped.

## 0.22.0 — 2026-09-30

**Scope: analysis tools**

- **Edge trigger:** Free / rising / falling on In or Out L, with a draggable level marker. A periodic wave is drawn from the same phase every frame and stands still. When nothing crosses the level the plot shows "no trigger — waiting…" and keeps the last triggered frame.
- **1× Single** arms the trigger and freezes the display on the next triggered capture; press it again to resume and re-arm, or press Freeze / Space to cancel.
- **Spectrum:** Lin / Log frequency and Relative / Absolute dBFS, with labelled Hz and dB axes (Log and Absolute by default). Absolute mode no longer renormalises to the running peak, and a full-scale sine reads 0 dBFS.
- **Snapshot** saves a PNG of the scope and spectrum; **CSV** saves the visible samples (time in ms, one column per visible channel), both through a save dialog.
- The events strip keeps a log of up to 200 events (CLIP, DENORMAL, xruns, other emulator events); repeats within a second fold into one entry with a count. Click "history" to expand it; it survives a stop.
- Freeze / 1× Single use the compact toolbar style, Freeze reads "Resume" while frozen, and FROZEN is drawn on the plot next to the gain label.

## 0.21.0 — 2026-09-30

**Scope instrument: display**

- The Scope stitches consecutive snapshots into a capture of about 150 ms, so the usable window no longer depends on the block size. The capture clears on a stop or a sample-rate, block-size or decimation change.
- Labelled axes: time in ms and amplitude values, with a 0.5 / 1 / 2 / 5 / 10 ms-per-division selector. The effective sample rate is shown, and a time base with fewer than 20 points per division is flagged as low resolution.
- Gain ×1 / ×2 / ×4 / Auto (Auto fits the visible peak, capped at ×64) and a Linear / dBFS amplitude scale, so a quiet signal is no longer a flat line.
- The right output channel is now shown. In, Out L and Out R use solid, dashed and dotted lines, so colour is not the only cue; the legend toggles each trace.
- Freeze / Resume (button or Space) holds the display while the capture keeps collecting. Hovering shows a cursor with the time and each visible channel's value.
- A meters column shows peak, RMS, peak hold, a latching CLIP indicator per channel, headroom, and **Reset peaks**.
- The spectrum sits below the scope, and the meters are a right-hand column.

## 0.20.5 — 2026-09-30

**Emulator shutdown and record / replay fixes**

- Fix: stopping the emulator no longer aborts with `libc++abi: terminating due to uncaught exception of type std::system_error: mutex lock failed: Invalid argument`. This happened when the effect was still running (for example, polling MIDI) as the emulator exited.
- Fix: replay is no longer cancelled by a config change. With a real audio output device, the settings a client sends just before a replay starts used to cancel it and let the sine generator take over.
- Fix: replay of recordings made with a different or varying audio callback size. Recordings now store each block's own length, so replay is no longer misaligned; old recordings still play. A slow reader no longer inserts silence.
- Record, replay and compare now match within 0.01% of live on machines with an audio device.

## 0.20.4 — 2026-09-29

**Controls Editor devices in the Wiring palette style**

- Controls Editor cards now show the same device art as the Wiring Editor palette, as live widgets: pot and encoder pointers turn, the button cap presses, the toggle lever moves and the LED glows in the colour it is driven with. The older arc knob is gone.
- Cards use the palette tile frame: themed border and background, rounded corners and an accent underline, with a contrast border in high-contrast themes.
- The Wiring Editor palette looks exactly as before.

## 0.20.3 — 2026-09-29

**Extension views follow the IDE theme**

- All five views (Scope, OLED, MIDI, Controls Editor, Wiring Editor) now take their colours from the VS Code theme, so Light+, Dark+ and both high-contrast themes render correctly. Editor panels use the editor background and sidebar views the sidebar's; high-contrast themes get a contrast border and visible focus.
- Scope and spectrum traces, grid, axis labels, the running / stopped indicator and the MIDI monitor and keyboard highlights follow the theme and repaint immediately when you switch it, even while stopped.
- Device accent colours have a light and a dark variant, each readable against its background.
- The board drawing, device icons and OLED glass keep their colours inside themed frames.
- Fix: the virtual button, toggle and LED widgets in the Controls Editor were invisible on the card; they now have solid accent outlines.

## 0.20.2 — 2026-09-29

**Stateful transport on native surfaces**

- **Run Without Debugging (Ctrl+F5)** is now a real session: it builds, deploys and stays alive while the emulator runs, so VS Code's toolbar gives Restart and Stop, and ■ / ⇧F5 stop the emulator. The session and emulator end together on a stop, a crash, a window reload or a second launch. It works without a `launch.json`.
- **Restart (↻ / ⇧⌘F5)** rebuilds and redeploys in the same mode; a Stop mid-rebuild cancels it. F5 also keeps the session live and attaches the debugger as its child, so the debug toolbar's ↻ and ■ reach it. Stopping a debug session kills the emulator so the debugger no longer pauses it.
- An editor-title ▶ on the project's effect source offers **Run Daisy Effect** (⌃F5), **Debug Daisy Effect** (F5) and, in the dropdown, **Build & Flash to Daisy Seed**. Build & Flash now stops after a failed build.
- A **Daisy** view in the Run and Debug container shows Emulator state, a "Source changed — restart to apply" row and the Board, with title actions that switch between Run / Debug, Stop and Cancel, plus ⚡ Build & Flash, Refresh, Show Emulator Output and Build for Hardware. Build, deploy and hardware work shows progress on the view as well as in the notification.
- The status bar has two items. `Daisy: <state>` is red with Problems on click after a failed build, amber with the emulator output after a crash, and otherwise reveals the Daisy view; it says "restart to apply" when the source is stale. ⚡ Flash shows "no board" when none is detected. Both are hidden outside Daisy projects.
- A failed build on the run, debug or restart path shows one notification, "Build failed with N problems. Nothing was deployed.", with **Show Problems**. A crash shows one notification with **Show Output** / **Debug**.
- The board is detected on demand (when the Daisy view becomes visible, on Refresh and before flashing), not by polling. **Build & Flash** asks for a confirmation naming the project and board, then builds and flashes with cancellable progress. With no board it shows a BOOT + RESET warning with **Retry**, and no hardware build starts.

## 0.20.1 — 2026-09-28

**Drag-and-drop wiring**

- The Wiring Editor has one device palette, grouped *Controls* and *Peripherals · one each*. Each device is an icon tile showing its name, what it needs (for example "ADC pin", "3 pins (R·G·B)", "SPI1 / I2C1") and its accent colour. The palette collapses to a rail of small icons that can still be dragged; the collapsed state is remembered. A placed peripheral is faded with a ✓.
- Picking up a device repaints the board: free targets pulse in the device colour, occupied targets are amber-hatched with ⚠, and everything else dims. Bus devices get dashed drop lanes. Hovering a target previews the exact footprint with slot labels (R/G/B, A/B/SW), a label follows the cursor, and Esc or releasing off a target cancels.
- Dropping on a free target opens a placement popover: the pins or the bus, an id field for controls (pre-filled and validated), and **Add** / **Cancel**. The lane you drop a bus device on is the bus choice. The generated code matches what the old click-a-pin and checkbox paths wrote.
- Dropping on an occupied target opens the popover in conflict mode, naming every device that would be removed, with **Replace** / **Cancel**. The removal and the new device are one edit, so one undo reverts both.
- Dragging a placed control off one of its pins moves it, keeping its id and kind. Dragging a placed peripheral's tile moves it to another candidate bus. Cancelling a move leaves the device where it was.
- Free pins are grey and inert (ADC pins keep their A-labels). The click-a-free-pin popup and the Peripherals checkbox list are removed. Bus brackets, pin tooltips and the micro-USB indicator are unchanged.

## 0.20.0 — 2026-09-28

**Unified device model**

- The Wiring Editor's pin warning is now generic and driven by what each device requires of a pin (for example, a pot needs an ADC pin), replacing the pot-only badge.
- The Controls Editor palette is removed; it silently ignored Toggle, RGB LED and Encoder drops. The empty-canvas hint now points to the Wiring Editor. Control layout and positions are unchanged.
- One popover for every placed device (a control's pin, a peripheral's bracket or pin, or the micro-USB port for MIDI USB on INTERNAL). It shows the accent dot, label, id, and the pins with slot names (for example `R=D20 G=D21 B=D22`) or the bus and its pins, plus **Show panel** (for devices with a live view), **Reveal in code** and **Remove**.
- **Reveal in code** opens the effect source and selects the device's declaration. If the marker block is missing or corrupted, it shows a warning naming the device instead of selecting a wrong range.

## 0.19.2 — 2026-08-30

**Internal test infrastructure** *(no change to the extension's behaviour)*

- Added an integration test suite that runs in a real VS Code extension host (opt-in, `npm run test:e2e`) and is documented in the README.

## 0.19.1 — 2026-08-30

**Manual test tracker**

- Added `src/test/manual/manual-tests.html`, a standalone page listing 16 manual test cases for areas that are hard to unit-test: emulator run loop timing, on-screen pot → ADC → scope, breakpoint time-freeze, NaN/clipping flagging, live audio I/O, hardware build parity, DFU flash, hardware variant prompt, memory-budget alerting, Controls/Wiring editor round-trips, MIDI, OLED, session recording, SD card viewer, and scope/spectrum tracking. Each case has steps, an expected result and a pending / success / fail selector that recolors it, with a live tally at the top.

## 0.19.0 — 2026-08-30

**MIDI monitor fix**

- Fix: the MIDI message monitor never showed any MIDI traffic. The emulator sent the messages but the extension silently dropped every one. Sending MIDI events to an effect (for example the `tremolo-filter-midi` example) now shows them live in the monitor panel.

## 0.18.1 — 2026-08-29

**Hardware memory-budget alerting**

- A hardware build now reads the linker's memory report. A linker region overflow names the region and the number of bytes over, instead of the generic "make exited with code N". On success it prints the usage table and warns when any region is 75% used or more.
- New setting `ds-ide.hardwareVariant` (`base` or `65mb-sdram`, default `base`). With `base`, any use of SDRAM is an error, because the linker's 64 MB SDRAM size cannot tell whether your board has that chip.
- **Create New Effect Project** asks for the hardware variant and writes it into the project's `.vscode/settings.json`. For an existing project where the setting was never set, Build for Hardware asks once and remembers the answer; declining uses `base` for that build only and asks again next time.

## 0.18.0 — 2026-08-28

**DaisySP included in new projects**

- New effect projects used to fail to build until you made a symlink to a DaisySP checkout elsewhere on disk. Daisy IDE now bundles a pinned copy of DaisySP (V1.0.0) and **Create New Effect Project** copies it into the project at `DaisySP/Source`, so **Build for Emulator** works with no setup. Only DaisySP's MIT-licensed source and licence are bundled; its separately licensed LGPL companion is not.
- The generated README suggests committing `DaisySP/` to your project's version control so collaborators and CI build against the same copy. `LICENSES.md` is updated.

## 0.17.7 — 2026-08-27

**Stale build-cache self-heal**

- Fix: building after switching between a development checkout and the installed extension, or after an extension upgrade that changed the emulator build, failed with a raw CMake "source ... does not match the source ... used to generate cache" error and you had to delete `<project>/.ds-ide/build/` by hand. The build now detects the stale cache and wipes and reconfigures it automatically. A cache that still matches is left alone, so incremental builds stay fast.

## 0.17.6 — 2026-08-26

**Debug-attach detach noise fix**

- Fix: stopping a debugger attach session no longer prints `Exception has occurred: signal SIGSTOP` in the Debug Console. It was a harmless side effect of how `lldb-dap` detaches, but looked like a crash. Real exceptions and breakpoint stops are still shown.

## 0.17.5 — 2026-08-25

**Reliability polish**

- A malformed data block embedded in the Controls or Wiring Editor now shows a visible error banner instead of crashing the view.
- The Scope and the MIDI monitor redraw at most once per animation frame, so heavy traffic no longer slows the UI.
- Code generation for hardware devices now follows one rule for bad input: it fails for input that can never be valid, and only clamps values that have a sensible default.
- The `midi` dependency is pinned to an exact version, since this native package can break across minor releases.
- Internal clean-up of the Controls Editor, the webview message handling and the peripheral code generators, with no change in behaviour.

## 0.17.4 — 2026-08-25

**Reliability and validation hardening**

- Fix: a diagnostic line or the `dfu-util` success message that arrived split across two chunks of output is no longer dropped or misreported in hardware builds and flashing.
- Fix: stopping the emulator now force-kills a process that ignores the first termination request (for example, one blocked in the native audio callback).
- Fix: one MIDI input port that fails to open can no longer stop the others or crash activation, and the probe port used to count devices is closed instead of leaked.
- Builds, hardware builds, flashing, deploys and debug launches can now be cancelled from their progress notification; a hung process no longer leaves the command waiting forever.
- Fix: a corrupted OLED frame now shows "frame decode error" instead of breaking the OLED preview for the rest of the session.
- Fix: stopping the extension while an emulator is just starting could orphan the emulator process.
- Fix: a failed save of a button, toggle or pot value no longer causes an unhandled error.
- Fix: a label with a line break typed in the Controls Editor no longer corrupts `controllers.yaml`; escaped characters are now also read back correctly.
- Fix: `gpio_pin` validation accepted pin 31, which does not exist; the limit now comes from the pin table.
- Fix: an unrecognised message to a view is ignored instead of acted on.
- Fix: **Create New Effect Project** now stops on a permission error or unavailable drive instead of continuing, and reports a failure to open the new folder.
- Dropped or malformed messages from the emulator now appear in the **Daisy IDE Emulator** output channel.

## 0.17.3 — 2026-08-25

**Critical fixes**

- Fix: a raw socket error from the emulator could crash the whole Extension Host window; it is now shown as an error message and in the output channel.
- Fix: a failed connection or handshake with the emulator left the emulator process running until the next stale-process cleanup; it is now stopped immediately.
- Fix: a failed wire, unwire or enable-peripheral action in the Wiring Editor (for example, a permission error) now shows an error message instead of failing silently.
- Fix: the build now uses the `ds-ide.effectSource` setting when it is set. Before, the error message told you to set it but the setting was ignored.
- Fix: a control id such as `x; SystemInit(); //` could be written into the generated C++. Ids must now be valid C++ identifiers and not reserved keywords.
- Internal clean-up of the extension's start-up code, with no change in behaviour.

## 0.17.2 — 2026-08-25

**Emulator real-time and concurrency safety**

- Fix: LED and RGB LED updates, and MIDI traffic in both directions, could race between threads under ordinary use. Each queue now has a single writer.
- Fix: the scope and spectrum are no longer computed on the audio thread, so heavy scope and FFT work can no longer cause audio glitches. A sample-rate change mid-session can no longer show stale-rate data.
- Fix: stopping the emulator now waits for the final telemetry to be flushed before exiting, so it is no longer cut off, and a shutdown can no longer leave the audio thread waiting forever.

## 0.17.1 — 2026-08-25

**Multi-root debug-attach fix**

- Fix: in a multi-root workspace, the debugger attached to the first workspace folder instead of the active one, even though build and deploy used the right folder. Both Debug Daisy Effect and F5 now use the active folder; single-root workspaces are unchanged.
- Known issue: stopping a debugger attach session shows `Exception has occurred: signal SIGSTOP` in the Debug Console. It is harmless and is fixed in 0.17.6.

## 0.17.0 — 2026-08-23

**MIDI Program Change**

- Program Change (status byte `0xC0`) is now a first-class message type in the emulator: effect code reads it with `AsProgramChange()`, as in libDaisy, instead of recovering the program number from the raw data of an "Unknown" event. The MIDI monitor labels these messages correctly. Pitch bend, channel pressure, polyphonic key pressure and system messages are still not modelled.

## 0.16.0 — 2026-07-25

**MIDI addon fix for VS Code updates**

- Fix: an ordinary VS Code update (which bumps its bundled Electron) silently broke the host MIDI bridge with a `NODE_MODULE_VERSION` mismatch. The native `midi` addon is now rebuilt against a pinned Electron version at install and when packaging, and the packaged addon is checked for the right ABI.
- Known limitation: there is no supported way to detect VS Code's exact Electron version at install time, so the pinned version has to be bumped when VS Code moves to a new Electron major version. If the addon cannot load, the bridge is reported as unavailable instead of crashing.

## 0.15.2 — 2026-07-25

**Controls Editor remembers encoder, toggle and RGB LED positions**

- Dragging an encoder, toggle or RGB LED in the Controls Editor now sticks across saves and panel hide/show. Their positions are stored in `controllers.yaml` as `encoders:`, `toggles:` and `rgbleds:` sections, next to the existing pot, button and LED entries. Before, they re-arranged themselves on every render.

## 0.15.1 — 2026-07-25

**OLED preview inside the Controls Editor**

- When the OLED peripheral is enabled, the Controls Editor shows its live view directly above the layout canvas, so both are visible at once. A **↗ Pop out** action opens the standalone OLED panel as before, and the Wiring Editor's View button uses the same panel. Disabling the OLED collapses the strip and the editor returns to its full-height layout.

## 0.15.0 — 2026-07-25

**Controls Editor fix, SD card viewer and MIDI send**

- Fix: Controls Editor layout changes were lost. A save was followed by a refresh from stale data that overwrote the just-saved positions; the editor also briefly redrew itself from the legacy YAML path after each save. Layout refreshes now run through one ordered path, so the latest save always wins.
- **SD card viewer:** the Controls Editor has a read-only accordion section below the canvas that lists the root of `./sdcard/` (name and size) when the SD card peripheral is enabled. It refreshes when the view gains focus and on **Refresh**. Clicking a `.txt` file shows a size-capped preview; other files show "preview not available".
- **MIDI out:** an effect calling `MidiUsbHandler::SendMessage()` or `MidiUartHandler::SendMessage()` now sends messages that appear in the MIDI panel. The panel has a Program Change selector and a Control Change sender next to the virtual keyboard, and one monitor lists both received and sent messages with a direction label and colour.

## 0.14.4 — 2026-07-22

**MIDI over TRS and USB**

- **MIDI TRS** (`MidiUartHandler`, fixed to USART1 on D13–D14): notes played on the on-screen keyboard or a host controller reach your effect as NoteOn, NoteOff and ControlChange events, and the MIDI monitor shows every message.
- **MIDI USB** (`MidiUsbHandler`): choose `INTERNAL` (the micro USB connector, which uses no pins) or `USB_HS_D` (D29–D30).
- **MIDI panel:** an on-screen keyboard that sends notes into the emulator, and a monitor of every message the emulator parsed. A real MIDI controller connected to your Mac is forwarded the same way (macOS only). If the native MIDI addon is missing or broken, the bridge turns itself off instead of crashing, and the on-screen keyboard still works.
- Fix: a generated project using the toggle, RGB LED, encoder, SD card or OLED failed to compile because `daisy_seed.h` did not include their headers.
- Fix: the packaged extension would have shipped without the native `midi` addon, so the host bridge would silently fail to load. The addon's runtime files are now included and the package check loads it.
- Fix: the Peripherals section showed a blank pins column for MIDI USB on `INTERNAL` (it now shows the bus/mode label), and the board drawing showed nothing near the micro USB connector (it is now highlighted with a hover tooltip when a peripheral uses it).

## 0.14.3 — 2026-07-22

**OLED display**

- The OLED (SSD1306) is the first peripheral that can sit on more than one bus (SPI1 or I2C1); the bus in use is read back from your source. The emulator supports pixel drawing (`Fill`, `DrawPixel`, `Update`); fonts and `WriteString` are not supported.
- A new OLED viewer panel shows the framebuffer at native 128×64 with the live frame rate and the current bus. It opens on deploy only when the OLED is enabled, and the Peripherals section has a **View** action. Switching the bus from the UI is not available yet.
- Fix: a bus's pin footprint could include pins nothing is actually wired to it (I2C1 falsely included D13 and D14, the MIDI TRS pins).
- Fix: wiring a control (for example a button) onto a pin an enabled peripheral occupies used to succeed silently. It is now checked and refused, as when enabling a peripheral.

## 0.14.2 — 2026-07-22

**microSD and bus-peripheral UI**

- **SD card:** an enabled/disabled peripheral with an emulated FatFS (`f_mount`, `f_open`, `f_read`, `f_write`, `f_lseek`, `f_close`) that maps onto a folder in your workspace instead of real hardware. Paths that try to escape that folder are rejected.
- The Wiring Editor has a **Peripherals** section: enable or disable bus peripherals from a checkbox list instead of clicking a pin. The state is stored in the effect source, in its own peripherals marker block.
- An enabled peripheral draws as one bracket over its pins instead of a label per pin. Hover a pin for "pin · signal · owner"; click the bracket for the full pin map and a disable action.
- Enabling a peripheral is checked against every existing occupant (wired controls and other peripherals) before anything is edited. A collision is refused, naming every blocking pin, signal and owner. A colliding peripheral gets a one-click "move to bus X" remedy when a free alternative exists; a hand-wired control blocker never does.
- Fix: disabling a peripheral left its pins marked as occupied forever.

## 0.14.1 — 2026-07-21

**Toggle, RGB LED and Encoder**

- **Toggle:** a three-position switch (0/1/2) on one pin. Its position survives redeploys.
- **RGB LED:** three PWM channels addressed as one named instance. The Wiring Editor claims the two extra free pins after the one you clicked, and refuses the action if not enough remain. Its colour shows as a live dot in the Controls Editor.
- **Encoder:** A/B quadrature pins plus a click pin (the click behaves like a virtual button). The Controls Editor has a rotary drag control with detents; your effect gets the change in position per callback, including across wraparound.
- Fix: the Wiring Editor silently dropped the wiring of any new device kind because of an old pot/button/LED-only filter.
- Fix: a multi-pin device collapsed back to one highlighted pin right after being wired.

## 0.14.0 — 2026-07-21

**Device registry and pin table**

- Pin data (number, ADC capability, I2C/UART/SPI/SDMMC signals) is generated from the official Daisy Seed Rev4 pinout CSV, replacing a hand-maintained table that had drifted twice before.
- Device definitions live in one registry, so the Wiring Editor, the Controls Editor, the annotation parser and the code writer all agree on which devices exist. Adding a device no longer needs separate edits in each place.
- Control values travel between the extension and the emulator as one generic message keyed by control id, so new devices need no new message kinds. A value for an unknown id, or a non-finite number, is rejected before it is sent.
- The emulator announces a protocol version first thing on connect. A mismatch, or a stale emulator from before the handshake, makes deploy fail with a clear message naming both versions and the remedy.
- The model can describe single pins, pin groups, buses and connectors, and reports every pin or connector claimed by more than one device, naming each owner.
- Pot code generation (one contiguous `AdcChannelConfig` array) is unchanged.

## 0.13.4 — 2026-07-05

**Extension and tooling polish**

- Webview scripts and extension code now build separately, so a new import in a webview can no longer be resolved for the wrong platform.
- Dropped sends and malformed or invalid emulator messages are counted and reported instead of ignored. An overflowing receive buffer resynchronises at the next newline instead of discarding a trailing valid message.
- Fix: any non-zero exit of `dfu-util` used to look like a successful flash. Only the known exit-74-after-`:leave` case counts, and only when the success text also appears.
- Fix: unrecognised top-level keys and unparseable lines in `controllers.yaml` now give an error instead of being skipped. New projects use the `controllers:` key the parser reads (the template had `controls: []`).
- Fix: re-showing an open Scope panel no longer wipes the scope and spectrum history.
- Marketplace basics: package version in step with the changelog, an icon, keybindings only inside Daisy projects, and unused icon variants removed.
- `armToolchainPath` is machine-overridable so Settings Sync cannot carry one machine's path onto another, and both `armToolchainPath` and `effectSource` have descriptions in Settings.
- The debug configuration is labelled as internal, F5 shows build and deploy progress, and `lldb-dap` is also found via `which` and versioned Debian/Ubuntu names.
- Build and flash helpers no longer block the extension host on file-system calls.

## 0.13.3 — 2026-07-05

**Emulator code quality**

- The audio latency value is now reported as an estimate (it is the buffer time doubled), not as a measurement.
- Fix: copying the CoreAudio device wrapper could free its state twice.
- Fix: `StartAudio()` with the other callback form, or called more than once, now behaves sensibly: the previous callback is cleared and a repeated call raises a `start_audio_repeated` warning.
- Fix: `System::Delay(ms)` drifted long (about 25% over a 200 ms delay); it now sleeps to an absolute deadline.
- Fix: pot values are clamped to [0, 1] and NaN/Inf are rejected, like the output volume.
- Fix: the emulator's JSON reader now decodes standard escapes and `\uXXXX` instead of dropping the backslash.
- `PrintLine` format strings are checked at compile time and output ends in `\r\n`, like the hardware logger.
- The runtime is built at `-O2 -g` while your effect stays at `-O0 -g` for fast iteration; compiler warnings (`-Wextra -Wshadow`) are on with none in the examples.

## 0.13.2 — 2026-07-05

**Extension UX and workspace safety**

- Flashing no longer creates a new, never-disposed output channel on every run.
- `controllers.yaml` errors are shown as one warning and not repeated while unchanged, instead of one toast per error. Transport commands warn when no emulator is connected instead of showing a false "started" or "stopped". Routine build and deploy success uses the status bar instead of an extra toast.
- A `ds-ide.effectSource` path that resolves outside the workspace is rejected with an actionable error instead of silently redirecting wiring edits. Each marker block is edited independently, and appending marker blocks to a file that has none now asks for a one-time confirmation instead of replacing the whole file.
- **Multi-root workspaces:** new command **Select Active Folder** (`ds-ide.selectActiveFolder`) chooses which folder Daisy IDE operates on; the choice is remembered. The save listener's "is this file in the workspace" check no longer matches a sibling folder that shares a path prefix.
- Dragging a knob no longer writes workspace state on every mouse move (about 60–120 times a second): writes are debounced to about 250 ms after the last update, the live value is always current, and the view updates at most once per animation frame.

## 0.13.1 — 2026-07-04

**IPC and data validation hardening**

- Fix: an emulator that announced its socket but never accepted the connection could hang the deploy forever and block later deploys. Connecting now times out after 5 seconds.
- Messages from the emulator are checked against a per-type schema; malformed or unknown ones are logged and dropped, and only whitelisted fields reach the webviews. The scope status line is built with DOM APIs instead of `innerHTML`.
- Fix: a grossly malformed save from the Controls Editor now shows a warning instead of throwing. Ids containing `:` or `#` are now quoted and round-trip through `controllers.yaml` intact.
- Fix: a read error on `controllers.yaml` other than "no file yet" now warns and blocks saving, so a transient glitch can no longer overwrite your real file with an empty one.
- Fix: a failed Wiring Editor edit now shows an error and leaves both views untouched, and a successful edit is saved so the Controls Editor sees the same content. A duplicated marker line is treated as "not found" instead of pairing the wrong range.
- The webview scripts are now type-checked, with shared message types between the extension and the webviews, and geometry, id and pin-state logic moved into tested modules.
- `ds-ide.buildAndDeploy`, `ds-ide.deploy` and `ds-ide.debug` all share one deploy path, so the post-deploy state replay can no longer diverge between them.

## 0.13.0 — 2026-07-04

**Emulator correctness and robustness**

- Fix: replay of a recording is bit-for-bit deterministic across runs. A short recorded block no longer leaves stale samples, and a `replay_rate_mismatch` event is raised when the recording's sample rate or block size differ from the engine's.
- Fix: scope and spectrum messages stay within the queue's size limit whatever the buffer size, by scaling the decimation; an oversized message is truncated and counted rather than reallocated.
- Fix: every CoreAudio setup step is checked, so a failure stops audio cleanly instead of continuing with a half-configured device. Render failures are reported as a `render_error` event, and a mismatch between the hardware and configured sample rate as `sample_rate_mismatch`.
- Fix: a recording that fails to write (disk full, I/O error) is reported with a `record_error` event and the `record_stopped` status, instead of leaving a truncated file that looks complete.
- Fix: loading a non-WAV or huge file fails immediately with bounded memory (the header is checked first and there is a 256 MB limit).
- Fix: the emulator's JSON reader no longer mistakes a key name inside another field's text for the real key, and outgoing messages escape quotes and backslashes in dynamic text.
- Fix: a mid-session sample-rate or block-size change now takes effect for WAV playback and spectrum labels without toggling the mode.
- Fix: stopping the emulator (SIGTERM or Ctrl+C) now finalizes an in-progress recording with a proper end marker, and the recorder no longer terminates the process on destruction.

## 0.12.1 — 2026-07-03

**Reliability and packaging**

- Fix: a failed deploy (missing build, emulator crash, socket timeout) could leak an unhandled promise rejection.
- Fix: stale-emulator cleanup now checks that the target process really is `effect_emu` before signalling it, and asks it to terminate before force-killing. Sockets and the PID file live in a per-workspace folder with a randomized name instead of predictable global `/tmp` paths, and cleanup only touches that folder.
- Fix: the packaged extension includes the emulator sources, and build output and local folders (`.ds-ide/`, `.idea/`, `mockup/`) are no longer bundled. A packaging smoke test checks this. The `package.json` no longer points at an icon file that did not exist.
- The Wiring Editor now generates the canonical libDaisy pattern (`AdcChannelConfig ds_ide_adc_cfg[N]`, indexed `.InitSingle()` calls, `hardware.adc.Init(ds_ide_adc_cfg, N)`) instead of a variadic call that only compiled in the emulator.

## 0.12.0 — 2026-07-03

**Emulator real-time and memory safety**

- Fix: the CoreAudio input buffer is sized from the hardware's real maximum frame count (not the requested buffer size), and the render callback clamps writes to it as a backstop.
- Fix: audio work buffers are sized before audio starts instead of after, while the callback may already be running.
- Replay audio no longer does file I/O on the real-time thread: a reader thread decodes recordings ahead of time and the audio thread only takes ready blocks. WAV playback swaps its data without a lock.
- Fix: the session recorder's start/stop and ring-buffer handling no longer race, so no block is dropped or misfiled at a session boundary.
- Fix: starting a recording while one is already active is rejected, with a `record_error` event, instead of crashing.

## 0.11.0 — 2026-06-30

**Controls and Wiring editors as independent sidebar views**

- Two Activity Bar icons replace the single DS-IDE launcher: a knob for the Controls Editor and a DIP chip for the Wiring Editor. Each opens in the Primary Sidebar; no editor-area tabs are created.
- The Controls Editor reveals itself on Build & Deploy. Pot configuration and wired pins survive hiding and showing the sidebar, and a window reload.
- Removed the old DS-IDE sidebar container, its welcome view and the commands to open the two editors.

## 0.10.0 — 2026-06-29

**UI polish: independent editors, always-visible audio settings, panel icons**

- The Scope panel's Audio Settings section is always visible; the collapse toggle is gone.
- The Controls and Wiring editors became independent editor-area panels you can move, split and close, and the Controls Editor opens on Play / Build & Deploy. The sidebar shows a minimal welcome view with **Open Controls Editor** and **Open Wiring Editor**. Panel state is kept and restored when you reopen a panel, without a redeploy. (0.11.0 later moved these into the sidebar.)
- The Controls Editor tab shows a knob icon and the Wiring Editor tab a DIP IC package icon, each in dark and light variants.

## 0.9.2 — 2026-06-29

**Quality polish**

- Fix: on USB audio devices with a 512-frame minimum, the first callback no longer produces xruns.
- The queue between the audio thread and the extension is larger (32 → 64) and counts what it drops on overflow.
- Fix: a corrupted `.dsrec` recording yields a partial block count instead of crashing; an IPC client that sends more than 1 MB without a newline is disconnected with a diagnostic; a socket path that is too long is logged instead of overflowing a buffer.
- Fix: WAV decoding of 32-bit PCM is well-defined behaviour in C++17.
- A build now reports all undefined symbols, not just the first.
- Pot channel and value, output volume and audio source are validated before being sent to the emulator.
- Fix: the Scope panel regenerates its security nonce each time it is shown.
- Wire and unwire now edit only the affected lines, not the whole file.
- When you work on the first folder of a multi-root workspace, an info message says so once per session.
- Webview scripts are now typed TypeScript bundles instead of inline code.
- Fix: a timing value used by the xrun counter is set before audio starts.
- `activationEvents` that VS Code infers anyway were removed from the manifest.
- Debug-session helpers no longer need a fallback output channel.
- A shutdown timer is cleared before its emitter is disposed.

## 0.9.1 — 2026-06-29

**Extension and emulator correctness**

- Fix: ADC channel for D28 is now 11 (A11); the mapping lives in one place for the code writer and the webview.
- The extension no longer blocks on synchronous file-system and shell calls in the toolchain, debug, build and emulator code.
- Fix: a second deploy while one is running now returns the in-flight deploy instead of "success", avoiding false-success races on rapid redeploy.
- `ds-ide.effectSource` and `ds-ide.armToolchainPath` now appear in the VS Code Settings UI.
- Fix: listeners in the Controls and Wiring views are disposed when the view closes, and the Controls view no longer accumulates mouse listeners on every render.
- `@vscode/vsce` is a dev dependency, so `npm ci && npm run package` works without a globally installed `vsce`.
- Fix: a WAV with an absurd sample count is rejected before allocating, and an unexpected exception while handling an IPC message becomes an error event instead of crashing the emulator.
- Fix: the emulator's connection close happened in two places; there is now one.
- Fix: before starting a replacement emulator, the old process is waited for (up to 200 ms) after SIGKILL, removing races over the socket and audio device on rapid redeploy.

## 0.9.0 — 2026-06-29

**Real-time safety in the emulator**

- Session recording no longer writes to disk from the audio thread: a lock-free queue hands blocks to a dedicated drain thread, so the callback never takes the recorder lock.
- The audio callback no longer allocates memory. IPC messages up to 80 kB are held in the queue without temporaries, and the scope and spectrum JSON and the FFT use buffers allocated up front.
- LED updates from the audio callback go through the same lock-free queue instead of a mutex, removing a priority-inversion risk when `Led::Update` or `DaisySeed::SetLed` is called there.

## 0.8.4 — 2026-06-21

**Extension quality polish**

- Hardened the data embedded in webview pages against HTML injection (`&`, `<`, `>` are escaped).
- Build diagnostics handle Windows `C:\...` drive-letter paths.
- The effect source is also found in `src/` and `source/` subdirectories.
- Removed the unused `WiringPanel` class and moved module-level singletons into `activate()`; `deactivate()` does nothing because VS Code disposes subscriptions itself.
- Marketplace metadata: icon, repository, keywords, homepage and the "Debuggers" category.
- The sidebar views no longer retain their context when hidden.
- Numeric values in the scope panel's HTML (frequency, amplitude, buffer size, WAV loop) are coerced before use, and corrupted saved state falls back to defaults.
- Fix: removing an init line for `vol` no longer deletes the line for `volume`.

## 0.8.3 — 2026-06-21

**Extension runtime reliability**

- A receive buffer over 1 MB from the emulator is cleared with an error event instead of growing without bound.
- A second deploy while one is running returns early instead of starting another emulator.
- A failed deploy skips all post-deploy messages and resets the status bar to "stopped".
- The three output channels (Build, Emulator, Hardware Build) are created once at activation instead of per command.
- Activation no longer blocks on file reads; the views are initialised in the background, and saves are filtered by path before any I/O.
- Debug-session listeners are disposed with the extension, and the Scope panel stops listening to the emulator when it closes.

## 0.8.2 — 2026-06-21

**Webview security hardening**

- All three webviews (Scope, Controls, Wiring) use a Content-Security-Policy with a per-instance nonce, and load no local file-system resources.
- The extension validates messages from the webviews before acting on them: pin number (integer 0–31), device type (pot / button / LED) and id (a C++ identifier) for wire and unwire; the saved Controls config is re-parsed before it is written; audio source sample rate (8000, 22050, 44100, 48000) and buffer size (64, 128, 256, 512). Invalid messages are dropped silently.

## 0.8.1 — 2026-06-21

**Showcase and bug fixes**

- New showcase effect `tremolo-filter`: a sine LFO tremolo plus a DaisySP `Svf` resonant filter, with four pots (Rate, Depth, Cutoff, Resonance), a bypass toggle button and a beat LED that blinks with the LFO.
- Fix: LED updates did not reach the Controls Editor; they were only sent to the Scope panel.
- Fix: after Stop and Start, the Controls Editor stayed greyed out because the "running" event was suppressed. It now resets when you stop.

## 0.8.0 — 2026-06-21

**Controls Editor polish**

- Compact Controls cards: no kind badge or pin label (the handle's tooltip shows "Kind · pin N"), ids over 15 characters are truncated with … (full id on hover), bodies are vertically centred, the button is a square raised pad that presses down, and the LED is just a dot. A toggle-mode button stays visually latched after you release the mouse, and cards have a minimum width of 90 px.
- When one of the Controls and Wiring views is expanded, the other is asked to collapse. Known limitation: VS Code has no public API to collapse a sidebar section, so this is best-effort and may not fire reliably in every build.

## 0.7.0 — 2026-06-21

**View initialisation and pinout accuracy**

- The Controls and Wiring editors fill in as soon as you open a project, without deploying. Saving the effect source or `controllers.yaml` refreshes both within about a second.
- The pinout now matches `Seed_pinout.csv` exactly: D0–D14 down the left (USB at top), D30…D15 and the power pins down the right. D28 correctly carries A11 / ADC and D26 has no ADC; ADC channels follow (D15–D25 → ch0–10, D28 → ch11).

## 0.6.0 — 2026-06-21

**Emulator runtime safety and code quality**

- Audio thread: buffers are allocated up front, and everything the engine sends goes through a lock-free queue drained by a separate thread, so the audio callback can no longer allocate or block on the socket. The scope accumulator is capped at 65536 samples to prevent reallocation on the audio thread.
- A failed allocation in CoreAudio start stops cleanly before any render call.
- WAV parsing rejects zero bit depth and no longer relies on integer-promotion behaviour.
- IPC: sample rate must be within 100–384000 and block size within 1–65536 (errors are sent back); nested JSON is limited to depth 8 and escaped quotes are handled; every number parse is guarded and logged; a failed send closes the client.
- Recording and replay: no race between checking whether a recording is active and enqueueing pot or button events, `lseek` results are checked, and block sizes above 65536 are rejected.
- GPIO: A6–A11 no longer alias D0–D5 (the emulator tracks 64 pins).
- ASan and TSan are opt-in CMake options and cannot be combined.
- Smaller items: a redundant `delete` removed from the destructor, the drain guarantee of `AudioOutputUnitStop` documented, `mach_timebase_info` checked with a 1.0 fallback, and the silent simulated loop subtracts its own execution time from its sleep.
- New emulator safety test suite (50 assertions, all green).

## 0.5.1 — 2026-06-20

**Init-block code generation**

- The Wiring Editor now also writes and maintains a `// ds-ide:controls:init:begin` … `// ds-ide:controls:init:end` block next to the declaration block in your effect source.
- Adding a pot inserts `<name>.InitSingle(daisy::seed::A<n>)` and rewrites the aggregate `hardware.adc.Init(<cfgs>, <count>)` call; configs are listed in insertion order so ADC channel mapping is preserved. Adding a button inserts `<name>.Init(daisy::seed::D<pin>, hardware.AudioCallbackRate())` and an LED `<name>.Init(daisy::seed::D<pin>, false)`.
- Removing a device removes its init line; removing a pot regenerates `hardware.adc.Init()`, or removes it when no pots remain. The block is created after `// ds-ide:controls:end` if absent and is never duplicated.
- All writes are VS Code edits, so they can be undone. The Wiring Editor updates live after every assignment or removal.
- The emulator gains the `daisy::seed::D0`–`D30` pin constants, `DaisySeed::AudioCallbackRate()` and a variadic `AdcHandle::Init` for the generated pattern.

## 0.5.0 — 2026-06-20

**Effect project wizard**

- New command **Create New Effect Project** scaffolds a ready-to-use project: it asks for a name (validated as a C++ identifier; empty names, names starting with a digit and names with spaces are rejected before anything is written) and a destination folder.
- It writes `<name>.cpp` (with a `// ds-ide:controls:begin/end` block and an `AudioCallback` skeleton), `CMakeLists.txt`, `controllers.yaml` (empty controls list) and a getting-started `README.md`, then opens the folder in VS Code.

## 0.4.3 — 2026-06-20

**Controls and Wiring editors in the sidebar**

- The Controls Editor moved out of the Daisy Scope panel into a persistent view in a new **DS-IDE** Activity Bar sidebar, always visible with no command needed. The Wiring Editor became a persistent view in the same sidebar; **Open Wiring Editor** now reveals and focuses it instead of creating a floating panel. Both keep their state when the sidebar is hidden and shown.
- Fix: the Controls Editor and the Scope header now switch to "▶ Running" correctly, by inferring the running state from the first scope or spectrum message after the emulator was stopped.
- Fix: **Save controllers.yaml** in convention mode now writes entries derived from the controls found in your source when `controllers.yaml` is missing or empty, instead of writing empty lists.

## 0.4.2 — 2026-06-20

**F5 / Ctrl+F5 run commands**

- **F5** with a `ds-ide` launch configuration builds, deploys and attaches `lldb-dap` (the Debug toolbar appears), stopping a running emulator first. **Ctrl+F5** builds and deploys without attaching. A failed build shows in the Output panel and aborts the deploy and attach.
- A default `launch.json` snippet (**DS-IDE: Build, Deploy & Debug**) is offered when you add a configuration for the `ds-ide` type, and the extension activates on the first F5.

## 0.4.1 — 2026-06-20

**Controls Editor single-mode handle UX**

- The two-mode Design / Run toggle is gone. Each control card has a drag handle ⠿ for rearranging, always available, and a live body (pot knob, button or LED) that is greyed out and inert while audio is stopped, and active while it runs. State changes on Start Audio / Stop Audio and is corrected by the emulator's status.
- Pots are rotary SVG knobs (270° range, teal arc and dot) replacing the slider, dragged vertically (up increases), at 100 px per unit. The look matches the Wiring Editor palette.
- Opening the Controls Editor tab re-applies the current emulator state.

## 0.4.0 — 2026-06-20

**UX polish and command improvements**

- New command **Build & Deploy** builds for the emulator and then deploys; deploy is skipped when the build fails.
- The Scope header has **Start Audio ▶** and **Stop Audio ■** buttons that follow the emulator's running state and update immediately on click.
- Recording buttons are glyph-only (● / ■).
- Wiring Editor: assigned-pin id labels moved to the middle of the connector zone so they no longer overlap the pin circle, and a micro-USB trapezoid at the top of the board shows its orientation.
- The duplicate xrun display was removed from the Emulator section; the counter shows only in the Scope header.

## 0.3.3 — 2026-06-19

**Wiring Editor**

- New command **Open Wiring Editor** shows the full Daisy Seed 40-pin layout in a webview panel. Click a free pin to choose Pot, Button or LED (with a warning badge when a pot is put on a non-ADC pin); click an assigned pin to see its device type and id, with a **Remove** button.
- Wiring writes and removes C++ declarations in the `// ds-ide:controls` block through undoable edits. The Wiring and Controls editors stay in sync.

## 0.3.2 — 2026-06-19

**Controls Editor with the `ds-ide:controls` convention**

- The effect source is parsed for the `// ds-ide:controls:begin … // ds-ide:controls:end` block (id, kind and pin annotations); an amber banner appears when the block is absent. The Controller Editor became the **Controls Editor**, with a draggable card canvas for design and interactive sliders, buttons and LED indicators for running.
- New example `examples/m17-demo/` shows the full convention workflow.
- Known issue: the Controls Editor does not reliably switch to run mode when audio starts; the manual toggle works.

## 0.3.1 — 2026-06-19

**Speaker output for sine and WAV input**

- Sine and WAV input are now audible on the system speakers: the simulated loop opens an output-only CoreAudio device, which needs no microphone permission. Headless and CI environments keep a silent fallback.
- New example `examples/m16b-demo/`, a passthrough effect for checking audio output.

## 0.3.0 — 2026-06-19

**Polish and bug fixes**

- Spectrum axes: dB labels sit to the left of the plot, frequency labels below an explicit baseline, and the curve no longer extends past the baseline.
- The Scope panel has a visible border on all sides without clipping its content.
- A standalone `mockup/scope.html` lets you iterate on the visuals in a browser.

## 0.2.9 — 2026-06-19

**Scope UI refresh**

- The Input source is a dropdown (Sine / Live (mic) / WAV) instead of three radio buttons, and each source keeps its state when you switch.
- The footer is split into collapsible *Effect controls* (expanded) and *Emulator* (collapsed) sections, and the canvas resizes to fill the space.
- One inline emulator bar shows only the groups relevant to the active source (sine / WAV / live / buffer / latency / xruns); recording controls are always visible with a stronger divider.
- New master **Vol** slider in the scope header; the emulator scales the output in both simulated and real-time modes.

## 0.2.8 — 2026-06-19

**Hardware build and flash**

- Build and DFU flash were validated end to end on macOS (Apple Silicon) with a physical Daisy Seed: `arm-none-eabi` toolchain detection, `make`, and `dfu-util`.
- Fix: `dfu-util` exits with code 74 after a successful flash because the Seed resets before the final status poll. A flash that printed "File downloaded successfully" now counts as success whatever the exit code.

## 0.2.7 — 2026-06-18

**Session recording**

- Record the input of a session to a binary `.dsrec` file (audio blocks, pot and button events) and replay it later; output is regenerated on replay. Replay matches live output exactly (0.00% difference).
- A recording bar below the audio-source bar has **●** (opens a Save dialog, lights red while recording), **■** and **Replay file…** (opens an Open dialog). A `replayDone` message resets the buttons.

## 0.2.6 — 2026-06-18

**Spectrum, and hardware build and flash**

- **Spectrum:** a second canvas below the scope draws the input (teal) and output (orange) magnitude spectra from a 1024-sample Hann-windowed FFT per block, with a linear frequency axis to 20 kHz, a dB grid, and labels at 1k, 2k, 5k, 10k and 20k Hz. A 440 Hz sine peaks at the right bin.
- **Hardware build:** **Daisy IDE: Build for Hardware** detects the `arm-none-eabi-g++` toolchain (user setting, `PATH`, known Homebrew paths), runs `make` in the project root and shows GCC diagnostics in the Problems panel, with an install hint when no toolchain is found.
- **Flash:** **Daisy IDE: Flash to Hardware (DFU)** detects `dfu-util`, runs it against a Daisy in bootloader mode and streams progress to the terminal.

## 0.2.4 — 2026-06-18

**Full debugging**

- Step over, step into, step out, Variables, Watch and Call Stack work in the VS Code debug toolbar over `lldb-dap`.
- Mute-on-breakpoint: when the debugger stops, the emulator switches to simulated audio so a held audio thread cannot cause xruns, and switches back to real-time on continue, exit or termination.

## 0.2.3 — 2026-06-18

**Visual controller editor**

- The Scope panel gains a `Scope | Controller Editor` tab bar in the same panel.
- Drag a Pot, Button or LED chip from the palette onto the canvas to create a control with a default id, label and first free pin. Cards are draggable by their header; each has inline editing for label, id, pin (ADC channel 0–11 for pots, GPIO 0–31 for buttons and LEDs), taper and mode, and a delete button.
- Positions are saved as an optional `editor_pos: [x, y]` in `controllers.yaml` (ignored by the runtime, so older files still load). **Save controllers.yaml** writes the canvas state, and **Daisy IDE: Open Controller Editor** loads it with controls at their saved positions.

## 0.2.2 — 2026-06-18

**Virtual buttons, GPIO and LEDs**

- `controllers.yaml` gains `buttons:` (`id`, `label`, `gpio_pin`, `mode` momentary or toggle, `active_level` high or low) and `leds:` (`id`, `label`, `gpio_pin`). The `controllers:` section for pots is unchanged, so older files load without changes. Inline comments in unquoted values are now stripped correctly.
- `Switch` works: `Init`, `Debounce`, `Pressed`, `RisingEdge` and `FallingEdge` read the virtual button state at call time, and edges follow your effect's own call rate as on hardware.
- `Led` works: `Init`, `Set` and `Update` report changes to the panel, and `DaisySeed::SetLed(bool)` drives the onboard LED (pin 23).
- The Scope panel has a **Buttons:** row (momentary buttons are held while pressed; toggle buttons latch on click) and an **LEDs:** row of lit/unlit dots. Toggle state persists across redeploys; momentary buttons reset.
- New example `examples/m10-demo/`: a toggle mute/boost effect with its `controllers.yaml`.

## 0.2.1 — 2026-06-18

**WAV file input**

- The emulator reads WAV files (8/16/24/32-bit integer PCM and 32-bit float, mono or multi-channel) with no new dependency, resamples to the engine rate, duplicates mono to stereo and loops or plays once (silence after the end).
- The Scope panel's WAV input is enabled, with a **Choose WAV…** button, the chosen file's name and a loop toggle. The choice persists across redeploys, and a bad file shows a clear message.
- Sine and WAV run in the simulated clock, so they feed the scope without playing through the speakers; live input remains the real-time path.

## 0.2.0 — 2026-06-18

**Real-time audio I/O**

- Live microphone input through your effect to the speakers via CoreAudio, with the default input device and its channel count detected (mono microphones work).
- Two audio clocks: the original simulated, sleep-paced path (sine, WAV) and a real-time path driven by the operating system, switchable without stopping the engine.
- The scope panel has an audio source selector (sine / live / WAV), a buffer size picker (64 / 128 / 256 / 512), a live xrun counter and a latency display. The scope canvas is sized correctly on first show (fixing a blank-scope regression), and the audio source is remembered across deploys.

## 0.1.7 — 2026-06-17

**Block-form audio callback**

- Effects that register the block-form callback (`const float* const*` / `float* const*`) are supported, in addition to the interleaved callback. The right output channel is now included in the scope messages so effects that write to channel 1 (such as `inout`) can be verified.

## 0.1.6 — 2026-06-17

**Version 1 polish and release**

- A `LICENSES.md` lists libDaisy (MIT), DaisySP (MIT) and `lldb-dap` (Apache 2.0 with LLVM exceptions); none are bundled in the extension.
- The Scope panel gains sine frequency (20–20 000 Hz, default 440 Hz) and amplitude (0–1, default 0.50 ≈ −6 dBFS) controls, a getting-started view with the workflow steps before the first deploy, and "xruns: n/a" in the status text. Sine settings are remembered and re-sent after every deploy, including debug deploys.
- Keybindings: build (⌘⇧⌥B), deploy (⌘⇧⌥D), start (⌘⇧⌥R), stop (⌘⇧⌥S).

## 0.1.5 — 2026-06-17

**Debug with breakpoints**

- **Deploy and Debug** deploys the emulator, restores the pot values and attaches `lldb-dap` (found via `xcrun`, then the known Xcode and Command Line Tools paths) to the running process. Gutter breakpoints work in C/C++ files; hitting one shows the line and freezes time.
- The status bar follows debug sessions.
- Fix: after a redeploy, the old emulator's late `close` event could clear the new process's handle.

## 0.1.4 — 2026-06-17

**Diagnostics and robustness**

- Compiler errors and warnings from clang and gcc appear in the Problems panel with clickable file and line links.
- A linker "undefined symbol" error (clang ld64 and GNU ld) shows an actionable "symbol not emulated" message.
- The status bar shows the emulator state, with the fidelity caveat in its tooltip, and the scope panel shows an "Approx. Seed" notice. NaN, Inf, denormal and clipping events show a warning and stay visible in the panel until you stop audio.
- An emulator crash shows an error without crashing the extension; an intentional stop during redeploy does not.

## 0.1.3 — 2026-06-17

**Pots**

- Pots are defined in the project's `controllers.yaml` (id, label, ADC channel, range, taper, default). Duplicate channels, out-of-range channels, missing fields and invalid tapers are reported.
- The Scope panel shows one slider per pot, with values updating the emulator within 50 ms. Values persist in the workspace and are replayed after every redeploy.

## 0.1.2 — 2026-06-17

**Extension run loop and scope**

- **Build for Emulator** configures and builds with CMake (finding your effect `.cpp` and DaisySP at the project root) and streams output to an Output channel. **Deploy** kills any running emulator, starts the new one and connects. **Start** and **Stop** control audio.
- A Scope panel draws the input (teal) and output (orange) waveforms in real time, with status and event frames.

## 0.1.1 — 2026-06-17

**Headless emulator runtime**

- A host CMake build compiles your effect with the libDaisy shim, DaisySP and the runtime into one native executable (`effect_emu`, `-O0 -g`).
- The shim covers `DaisySeed` (Configure, Init, block size, sample rate, pins, `StartAudio`, `PrintLine`), `AdcHandle::GetFloat` backed by pot values and `System::Delay`.
- The runtime has an audio engine thread (a sine generator, a scope tap at about 30 frames per second and NaN/Inf/denormal/clip scanning) and a UNIX-socket IPC server.
- Runtime tests confirm a bypass effect outputs its input, an oscillator follows its pot, and identical input gives bit-identical output.

## 0.1.0 — 2026-06-17

**Foundations**

- The VS Code extension scaffold with four commands in the Command Palette: build, deploy, start and stop.
- The libDaisy shim API headers: `AudioHandle` (interleaved and block callbacks), `DaisySeed`, `AdcChannelConfig` / `AdcHandle`, `System::Delay`, pin constants `A0`–`A11` and no-op `Led` / `Switch` stubs. The four v1 examples (`bypass`, `Knob`, `Osc`, `inout`) compile cleanly against them.
- F5 launches an Extension Development Host.
