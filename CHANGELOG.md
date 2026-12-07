# Changelog

All notable changes to ds-ide are documented here.
Versions follow [Semantic Versioning](https://semver.org/). Entries describe what a user can notice in each release, in plain language.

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

**M51 — Host MIDI Bridge Native-Addon ABI Fix** *(FR-DEV-19 — DoD green)*

- **FR-DEV-19** — Fixes a bug where an ordinary VS Code update (bumping its bundled Electron/Node.js version) silently broke the host MIDI bridge with a `NODE_MODULE_VERSION` mismatch, since `midi`'s native addon (`node_modules/midi/build/Release/midi.node`) was compiled against whatever plain Node.js ran `npm install`, never against Electron's actual ABI. `midi` uses NAN, not N-API, so this can't be fixed by a dependency swap — it needs rebuilding per Electron ABI. Adds `@electron/rebuild` as a devDependency, a `postinstall` step (`scripts/rebuild-midi-native.sh`, macOS-only, never blocks `npm install` on failure) that rebuilds the addon against a pinned target Electron version (`scripts/electron-target-version.txt`, currently `42.0.0` — the version needed for the reported `NODE_MODULE_VERSION 146`), and the same rebuild wired into `npm run package` (hard-fails on a bad rebuild, unlike the lenient postinstall path). `scripts/verify-vsix.sh`'s packaged-addon check is upgraded from "loads under system Node" (a misleading pass — the addon can load fine under system Node while still being wrong for Electron) to `scripts/check-native-abi.js`, which parses the exact `NODE_MODULE_VERSION` a mismatched addon reports and asserts it matches the pinned target's expected ABI. **Known limitation, not fully fixed here:** there is no supported way to auto-detect VS Code's exact bundled Electron version at install time (confirmed via `microsoft/vscode-discussions#768`) — the pinned target version must be bumped manually whenever VS Code's bundled Electron major version changes; `host-bridge.ts`'s existing try/catch degradation (no crash, just "bridge unavailable") remains the fallback if a rebuild is ever skipped, fails, or the pin goes stale.

---

## 0.15.2 — 2026-07-25

**M50 — Persist Editor Positions for Encoder, Toggle, and RGB LED** *(FR-CE-3 — DoD green)*

- **FR-CE-3** — `controllers.yaml` gains three new position-only sections — `encoders:`, `toggles:`, `rgbleds:` — each entry carrying just `id` + an optional `editor_pos`, mirroring the `editor_pos` field/round-trip convention `ControllerDef`/`ButtonDef`/`LedDef` already use for pot/button/led (these three device kinds have no other YAML-configurable fields; their pin/behavior comes entirely from the code annotation convention). `buildControlsConfig()`'s `placements` array now includes all three kinds, and the webview's convention-mode Save handler gained parallel `updatedEncoders`/`updatedToggles`/`updatedRgbLeds` branches. Dragging an encoder, toggle, or RGB LED in the Controls Editor now sticks across saves and panel-visibility round-trips, closing the gap discovered during M48/FR-CE-1 manual testing.

---

## 0.15.1 — 2026-07-25

**M49 — Controls Editor as Preview Surface (OLED Embedding)** *(FR-CE-2 — DoD green)*

- **FR-CE-2** — The Controls Editor now docks the OLED live view directly above the layout canvas when the `oled` peripheral is enabled, rather than requiring the separate standalone OLED panel to be opened first — both stay visible at once (mockup Variant B, `docs/mockups/m49-oled-embed.html`), instead of a tabbed Layout/Preview split that would hide one behind the other. `EmulatorManager`'s `oledFrame` message is now dual-subscribed: `OledPanel`'s own listener is unchanged, and a second forward in `extension.ts`'s central dispatcher feeds `ControlsViewProvider`. A "↗ Pop out" action in the strip opens today's unchanged standalone `OledPanel` via a shared `showOledPanel()` helper, now also reused by the Wiring Editor's existing View button. Disabling `oled` collapses the strip back to today's exact full-height layout — no command IDs, contribution labels, or panel naming changed.

---

## 0.15.0 — 2026-07-25

**M48 — Controls Editor Fix & I/O Monitor UIs** *(FR-CE-1, FR-SD-1, FR-MIDI-1 — all DoD green)*

- **FR-CE-1** — Fixed the Controls Editor's layout-persistence bug: `onEditorSave` wrote `controllers.yaml` straight to disk via `fs.promises.writeFile`, bypassing VS Code's document model, so `ControlsViewProvider`'s cached `lastEditorCfg`/`lastControlsConfig` never refreshed — the next panel-visibility flush re-sent the stale pre-save snapshot and clobbered the just-saved positions. Manual testing surfaced two further, deeper issues past the original cache-sync fix: `editorLoad()` unconditionally re-rendered via the legacy YAML-editor path even in convention mode, momentarily (and, once the cache-sync fix started firing it right after every save, visibly) stomping the correctly-rendered canvas — canvas rendering now belongs solely to `applyControlsConfig()`, which knows the authoritative `missingBlock` state. And `buildControlsConfig()` was independently called and pushed from six separate, unsequenced triggers (activation, layout save, wirePin/unwirePin, any yaml/cpp save, deploy), so a slower-but-earlier-started refresh could resolve after a faster-but-later one and silently revert a just-saved layout — consolidated into one `computeControlsConfig()`/`refreshControlsView()` path guarded by a monotonic request id.
- **FR-SD-1** — Adds a read-only SD card content viewer to the Controls Editor: an inline-accordion section below the canvas (mirroring the Wiring Editor's Peripherals section) showing `./sdcard/`'s root-level entries (name, size) when the `sdcard` peripheral is enabled. Refreshes on webview focus and an explicit Refresh action; clicking a `.txt` row lazily requests a size-capped, host-read preview (non-UTF-8 or non-`.txt` files show "preview not available"). Host-side filesystem access stays in `extension.ts`, matching the existing convention that `ControlsViewProvider` only routes messages and never touches the filesystem itself.
- **FR-MIDI-1** — Adds `MidiUsbHandler::SendMessage()`/`MidiUartHandler::SendMessage()` to the emulator shim: an effect calling either now enqueues a `midiTx` message onto the existing `midi_queue` (M47) alongside inbound `midiRx` telemetry, rather than a second queue. Extends `MidiPanel` with a Program Change selector and Control Change sender alongside the existing virtual keyboard, and unifies the monitor into one bounded-history list showing both Rx and Tx traffic with a direction label/color.
- Discovered a gap during FR-CE-1's manual testing, deliberately deferred rather than folded in: encoder/toggle/rgbled canvas positions have no persistence mechanism at all (no `editor_pos`-equivalent field anywhere), so they always auto-layout fresh on every render independent of dragging or saving — pot/button/led positions round-trip correctly. Filed as M50.
- Fixed a pre-existing, unrelated gap surfaced while adding FR-MIDI-1's shim tests: `tests/emulator-safety/run_tests.sh` was missing `midi_event.cpp` from its link sources since M47, so the harness failed to build at all — now also compiles the MIDI shim sources.

---

## 0.14.4 — 2026-07-22

**M47 — MIDI: TRS & USB** *(FR-DEV-16, FR-DEV-17, FR-DEV-18 — all DoD green)*

- **FR-DEV-16** — `MidiUartHandler` (MIDI TRS) lands as the first peripheral whose runtime data is an *inbound* event stream rather than outbound telemetry — a note played on the virtual keyboard or a host controller must travel extension → emulator → effect. Fixed to USART1 (D13–D14). Introduces the shared MIDI plumbing: a byte-triplet `midiEvent` wire message, a shared `MidiEvent` parser (NoteOn/NoteOff/ControlChange), a mutex-guarded `midi_in_queue` FIFO, and a dedicated `midi_queue` emitting `midiRx` telemetry for the monitor. Also fixed a latent gap this surfaced: `daisy_seed.h` never included `switch3.h`/`rgb_led.h`/`encoder.h`/`fatfs_host.h`/`oled_display.h`, so a real generated project using any of those M44–M46 devices failed to compile despite each shim's own isolated unit tests passing — fixed for all five.
- **FR-DEV-17** — `MidiUsbHandler` (MIDI USB) lands with mode-dependent footprint resolution: `INTERNAL` (the micro USB connector, modeled as a zero-pin pseudo-bus) and `USB_HS_D` (D29–D30, a real bus — `canonicalBusSignal` extended to recognize the `USB_HS_D_-`/`USB_HS_D_+` schematic names, carefully excluding the unrelated `USB_HS_ID` signal on D0). Unlike OLED, the declared C++ type is mode-invariant; the mode selection lives in the init line instead, so `PeripheralCodegenStrategy.initLines` gained an optional bus/mode parameter.
- **FR-DEV-18** — A new `MidiPanel` combines an on-screen keyboard (sends notes into the emulator) and a message monitor (renders every `midiRx` event the shim confirms it parsed). `HostMidiBridge` forwards a real controller's messages into the same pipeline, macOS-only, with the native `midi` binding loaded lazily and defensively — a missing/broken addon degrades to inert rather than crashing activation. Generalized the OLED-only "View" button/auto-open trigger into a registry-driven `hasLiveView` flag now that three peripherals use it.
- Fixed a packaging gap FR-DEV-18's own dependency exposed: `midi` is a native addon esbuild can't inline, but the package script used `vsce package --no-dependencies` and `.vscodeignore` blanket-excluded `node_modules` — together these would have shipped a `.vsix` where the host bridge silently failed to load. Fixed by carving the specific runtime files `midi` needs back into `.vscodeignore` and extending `verify-vsix.sh` to actually `require()` the module from the packaged layout.
- Fixed two gaps found in manual testing: the Peripherals section rendered a blank pins column for `midiUsb`'s `INTERNAL` mode (zero pins is correct, but indistinguishable from "not connected"), and the board/schematic SVG showed nothing near the micro USB connector at all. Both fixed — the list row falls back to the bus/mode label, and the board's USB port graphic now highlights (with a hover tooltip) whenever a peripheral is enabled with `bus === 'INTERNAL'`.

---

## 0.14.3 — 2026-07-22

**M46 — OLED Display** *(FR-DEV-14, FR-DEV-15 — all DoD green)*

- **FR-DEV-14** — `OledDisplay` (SSD1306) lands as the first bus-attached peripheral with more than one candidate bus (SPI1 or I2C1) and the first whose runtime data is a framebuffer rather than a scalar. The registry's single-bus `bus?: string` field gains a `busChoices?: string[]` sibling; the currently-selected bus is read back from which `declLine()` variant is present in source, the same "source is the source of truth" convention every other peripheral uses. The shim implements pixel primitives only (`Fill`/`DrawPixel`/`Update`) — no `WriteString`/font support, a confirmed scope decision. `Update()` runs on the effect's own thread (not the audio engine's RT callback), so the framebuffer rides a second, dedicated `SpscIpcQueue` rather than the existing one — a 10,000-frame concurrent producer/consumer stress test (plain build + ThreadSanitizer) confirms this ships without perturbing the RT thread.
- **FR-DEV-15** — A new OLED viewer webview panel renders the captured framebuffer at native 128×64, reporting live frame rate and the peripheral's current bus. Auto-opens on deploy only when OLED is actually enabled (unlike the always-shown Scope panel). The Peripherals section gained a "View" action. Bus-choice *switching* from the UI is deliberately deferred to a follow-up — the underlying capability is built and tested, but the switch action itself is a distinct piece of work.
- Fixed a latent bug this surfaced: `resolveBusFootprint` scanned every alternate-function mux option a pin's CSV column lists, not just its canonical board-dedicated signal, so a bus's resolved footprint could silently include pins nothing has actually wired to it (I2C1 would have falsely included D13/D14, MIDI TRS's pins per M47).
- Fixed a gap found in manual testing: wiring a control (e.g. a button) onto a pin an enabled bus peripheral occupies silently succeeded with no warning — FR-DEV-13's reject-with-remedy check only ever ran on the "enable a peripheral" path. `onWirePin` now runs the same conflict check.

---

## 0.14.2 — 2026-07-22

**M45 — MicroSD & Bus-Peripheral UI** *(FR-DEV-10, FR-DEV-11, FR-DEV-12, FR-DEV-13 — all DoD green)*

- **FR-DEV-10** — `sdcard` lands as the first bus-attached, non-instanced device: a registry entry with a `peripheralCodegen` strategy (enabled/disabled, not N-instance like pot's shared array) and an emulator-side FatFS shim (`emulator/shim/src/fatfs_host.cpp`) mapping `f_mount`/`f_open`/`f_read`/`f_write`/`f_lseek`/`f_close` onto a workspace-relative host directory instead of real SD hardware, with path-escape rejection.
- **FR-DEV-11** — The Wiring Editor gained a dedicated Peripherals section: bus peripherals are enabled/disabled from a checkbox list rather than by clicking a pin. Enabled state persists the same way wired-control topology already does — presence of the peripheral's declaration in the effect source — via a new `peripheral-state.ts`/`peripheral-config.ts` pair living in their own `ds-ide:peripherals:*` marker block, independent of the existing controls block.
- **FR-DEV-12** — Enabled bus peripherals draw as one collapsed bracket spanning their resolved pins, via a new pure `bus-bracket.ts` reducer — never one label per pin. Hovering a bracket's pin shows a tooltip (pin · signal · owner); clicking the bracket opens a structured popover with the full pin map and a disable action.
- **FR-DEV-13** — Enabling a peripheral is now checked against every existing occupant (wired controls and other enabled peripherals) before any source edit is made — a colliding action is refused outright, never applied-and-flagged, naming every blocking pin/signal/owner. A colliding peripheral occupant gets a one-click "move to bus X" remedy when a collision-free alternative exists; a hand-wired control blocker never does.
- Fixed a regression (found in manual testing) where disabling a peripheral left its pins permanently marked as occupied — the DOM class-toggling logic only ever added the "connected" style and never restored the default, replaced with a pure `pin-overlay-state.ts` that recomputes each pin's full desired state from scratch on every update.

---

## 0.14.1 — 2026-07-21

**M44 — Cheap Trio: Toggle, RGB LED, Encoder** *(FR-DEV-7, FR-DEV-8, FR-DEV-9 — all DoD green)*

- **FR-DEV-7** — `Switch3` toggle switch: a single-pin, multi-position (0/1/2) digital input — the first device to exercise the registry's `multi-position` primitive. Reports position over the generalised `controlValue` (`tgl<pin>` ids); `ToggleStore` persists it across redeploys like `ButtonStore`.
- **FR-DEV-8** — `RgbLed`: three PWM channels addressed as one named instance — the first registry entry owning multiple pins. The annotation convention gained an optional `pins=p0,p1,p2` field alongside the always-present primary `pin=`; the Wiring Editor auto-claims the two additional free pins after the one clicked, refusing the action if not enough remain. Colour renders in the Controls Editor as a live colored-dot indicator via a new `rgbLed` IPC message.
- **FR-DEV-9** — `Encoder`: A/B quadrature pins plus a click pin (click reuses the existing virtual button state directly). Confirms the M43 assumption that delta semantics fit `controlValue {id, value}` without a new message kind — the wire carries an accumulated, wrapped position, and the shim derives each callback's delta by diffing, including across the wraparound boundary. The Controls Editor gained a rotary drag affordance with detents.
- Fixed a hardcoded `pot|button|led` device-kind whitelist in `wiring-editor-panel.ts` (predating the registry) that silently dropped every new device kind's wiring message; fixed a related bug where a multi-pin device's Wiring Editor display collapsed back to one highlighted pin immediately after being wired, by unifying three drifted inline pin-mapping copies in `extension.ts` into one shared `expandToWiredPins()`.

---

## 0.14.0 — 2026-07-21

**M43 — Device Registry & Protocol Foundation** *(FR-DEV-1, FR-DEV-2, FR-DEV-3, FR-DEV-4, FR-DEV-5, FR-DEV-6 — all DoD green)*

- **FR-DEV-3** — `src/devices/pin-table.gen.ts` is generated by `scripts/gen-pin-table.ts` from a tracked copy of the Rev4 pinout CSV (`resources/Daisy_Seed_Rev4_Pinout.csv`), replacing the hand-maintained `PIN_DEFS` literal in `wiring-panel.ts` that had drifted twice before. Pin number, ADC capability and I2C/UART/SPI/SDMMC signal names are all derived from the CSV.
- **FR-DEV-1** — `pot`/`potSnapshot`/`button`/`buttonSnapshot` collapse into `controlValue {id, value}` and `controlSnapshot {values}` on the emulator IPC wire; device identity now lives in the `id` field rather than the message kind, so a future device adds no new message kind. Outbound validation (`src/ipc/control-values.ts`) rejects an unknown id or non-finite value before anything is sent.
- **FR-DEV-6** — Extension and emulator exchange a protocol version as the emulator's very first message on connect; a mismatch (or a stale, pre-handshake emulator) rejects deploy with an explicit, actionable error naming both versions and the remedy, before any control message is exchanged.
- **FR-DEV-2** — `src/devices/registry.ts` is the single source of truth for pot/button/led, replacing three separately-declared `pot|button|led` unions (`controls-convention-parser.ts`, `controls-writer.ts`, `wiring-panel.ts`) and the hardcoded Wiring Editor/Controls Editor palette, popup buttons and per-device CSS, all now generated by enumerating the registry.
- **FR-DEV-3** — `src/devices/attachment.ts` models `pin`, `pins[]`, `bus` and `connector` attachment kinds; a bus attachment's footprint is derived from the generated pin table on every read rather than cached, and `findConflicts()` reports every pin (or connector) claimed by more than one device, naming each owner.
- **FR-DEV-4** — Pot's shared contiguous `AdcChannelConfig` array codegen (FR-CODEGEN-1) moves into `src/devices/codegen/pot.ts` as a registry-driven strategy object, preserved exactly; button/led's per-instance `Init()` call is now driven by registry data (`initArgs`) instead of a literal kind check.
- **FR-DEV-5** — `src/devices/board-bundle.ts` verifies the registry and attachment model can express a board as a named bundle of fixed-pin device instances plus a faceplate graphic — dormant, not exposed in any UI, proven only by its own test.

---

## 0.13.4 — 2026-07-05

**M42 — Extension/Tooling Polish** *(FR-QA-EXT-1 through FR-QA-EXT-9 — all DoD green)*

- **FR-QA-EXT-1** — `esbuild.js` splits into two build configs — extension (`platform: 'node'`, `format: 'cjs'`, `external: ['vscode']`) and webviews (`platform: 'browser'`, `format: 'iife'`) — so the first import added to a webview script no longer risks a Node-platform bundle misresolving it.
- **FR-QA-EXT-2** — `IpcClient` emits a counted `warning` event on dropped sends and malformed/schema-invalid lines instead of silently no-op'ing; receive-buffer overflow now resynchronizes to the next newline instead of discarding a trailing valid message.
- **FR-QA-EXT-3** — `runDfuUtil`'s non-zero-exit success path now only fires for dfu-util's known exit-74-after-`:leave` quirk, and only when the success string also confirms it — an arbitrary non-zero exit no longer masquerades as success.
- **FR-QA-EXT-4** — Unrecognized top-level YAML keys and other unparseable lines now produce a parse error instead of being silently skipped; the scaffolded `controllers.yaml` uses the `controllers:` key the parser actually reads (was `controls: []`).
- **FR-QA-EXT-5** — `@types/node` pinned to `^18` to match esbuild's `node18` target; `which`/`xcrun` detection switched from `cp.exec` to `cp.execFile`; the knob SVG size/center constants are shared between `knob-math.ts` and `controls-webview.ts` instead of duplicated as literals.
- **FR-QA-EXT-6** — `package.json` version synced to the CHANGELOG; a marketplace icon asset was added; the unused controls/wiring editor `-light.svg` icon variants (dead — `viewsContainers` only supports one themed icon) were deleted; `ds-ide.*` keybindings are gated behind a new `ds-ide.isDaisyProject` context key.
- **FR-QA-EXT-7** — `EmulatorManager.build()`/`deploy()` use `fs.promises.mkdir` instead of `mkdirSync`; `dfu-flash`'s `findHardwareBin()` uses `fs.promises.readdir`/`stat`; `ScopePanel.show()` on an already-open panel no longer reassigns `webview.html` (which wiped scope/spectrum trace history) — it reveals the panel and posts the last known status instead.
- **FR-QA-EXT-8** — `armToolchainPath` is now `"scope": "machine-overridable"` so Settings Sync can't carry one machine's toolchain path onto another; both `armToolchainPath` and `effectSource` gain a `markdownDescription`.
- **FR-QA-EXT-9** — `daisy-debug`'s label now reads as internal/attach-only; `resolveDebugConfiguration()`'s build+deploy step reports progress via `vscode.window.withProgress`; lldb-dap discovery extends to `which lldb-dap` and versioned Debian/Ubuntu binary names on PATH.

---

## 0.13.3 — 2026-07-05

**M41 — Emulator Code Quality & Hygiene** *(FR-QA-EMU-1 through FR-QA-EMU-8 — all DoD green)*

- **FR-QA-EMU-1** — `lastLatencyMs()`'s IPC field is renamed from `measuredMs` to `estimatedMs` (extension host, webview, and narrowing table updated to match) since the reported value is `budget_ms * 2.0`, a synthetic estimate rather than an actual measurement.
- **FR-QA-EMU-2** — `CoreAudioDevice::Impl` is now owned via `std::unique_ptr<Impl>` instead of a raw `Impl*`; copy constructor/assignment are explicitly deleted, closing a latent double-free-on-copy risk.
- **FR-QA-EMU-3** — Each `DaisySeed::StartAudio()` overload now nulls the other overload's callback pointer; both pointers are `std::atomic` and re-read once per audio block instead of latching a single overload for the process lifetime; a repeated `StartAudio()` call emits a `start_audio_repeated` warning event.
- **FR-QA-EMU-4** — `System::Delay(ms)` now computes an absolute deadline up front and sleeps to `min(deadline, now + 1ms)` per iteration, instead of a fixed 1ms-per-iteration loop whose per-call scheduler overshoot compounded once per iteration (measured ~25% drift over a 200ms delay on this machine).
- **FR-QA-EMU-5** — The `pot`/`potSnapshot` IPC handlers now clamp to `[0, 1]` and reject non-finite (`NaN`/`Inf`) values via a shared `clamp_pot_value()` helper, matching `outputVolume`'s existing clamp behavior.
- **FR-QA-EMU-6** — `json_get()`'s string-value scanner now translates the standard JSON escape set (`\n \t \r \b \f \" \\ \/`) and decodes `\uXXXX` to UTF-8 (rejecting a malformed escape), instead of dropping the backslash and keeping the literal character that followed it.
- **FR-QA-EMU-7** — `DaisySeed::PrintLine`'s declaration gains `__attribute__((format(printf, 2, 3)))` so a mismatched format/argument pair is caught at compile time; output now emits `\r\n` to match hardware's UART/USB-CDC logger.
- **FR-QA-EMU-8** — Shim + runtime sources moved into their own `runtime_shim_obj` CMake object library built at `-O2 -g` (the effect object stays at `-O0 -g` for fast iteration); `-Wextra -Wshadow` added to both targets, with no warnings surfacing across the example effect corpus.

---

## 0.13.2 — 2026-07-05

**M40 — Extension UX & Workspace Safety** *(FR-UX-1 through FR-UX-5 — all DoD green)*

- **FR-UX-1** — `flashToHardware` and `buildForHardware` now require an `OutputChannel` created once in `activate()` and registered in `context.subscriptions`, instead of `flashToHardware` creating a new `"Daisy IDE Flash"` channel (and never disposing it) on every invocation.
- **FR-UX-2** — `controllers.yaml` validation errors are aggregated into a single warning and deduplicated across saves with an unchanged error set, instead of one toast per error from six-plus call sites. `EmulatorManager.isConnected` (backed by a new `IpcClient.connected` getter that reflects the live socket, not just a retained reference) lets transport commands warn instead of showing a false "started"/"stopped" toast when no emulator is connected. Routine build/deploy success now relies on the status bar (`setStatusBarMessage` for build) instead of an additional toast.
- **FR-UX-3** — `findEffectSource` rejects a configured `ds-ide.effectSource` path that resolves outside the workspace folder (`EffectSourceOutsideWorkspaceError`), surfaced as an actionable error instead of silently redirecting wiring edits. `makeBlockEdit` now edits each marker pair independently — an already-established block's range is never touched just because a different block is missing — and appending marker blocks to a file that has none now requires a one-time modal confirmation instead of a silent full-file replace.
- **FR-UX-4** — Every workspace-dependent operation previously hardcoded `workspaceFolders[0]`; a new `src/workspace/active-folder.ts` centralizes project-root resolution (`resolveActiveFolder`, `promptSelectActiveFolder`), and a new `ds-ide.selectActiveFolder` command lets the user choose which folder ds-ide operates on in a multi-root workspace, persisted in `workspaceState`. The save-listener's "in workspace" check now uses `vscode.workspace.getWorkspaceFolder(doc.uri)` instead of a raw `startsWith`, so a sibling directory sharing a path prefix with the active folder no longer false-positives.
- **FR-UX-5** — Dragging a Controls-webview knob posted a `pot` message per mousemove (~60–120Hz), each one triggering a full `workspaceState` read-modify-write. `PotStore` now keeps a live in-memory cache (so `getSnapshot()` replay always sees the latest value) and debounces the persisted write to ~250ms after the last drag update. A new `src/webview/raf-coalesce.ts` helper coalesces the webview's mousemove handling to at most one DOM update + IPC send per animation frame.

---

## 0.13.1 — 2026-07-04

**M39 — IPC & Data Validation Hardening** *(FR-IPC-1 through FR-IPC-7 — all DoD green)*

- **FR-IPC-1** — `IpcClient.connect()` now carries its own 5s timeout via a guarded `setTimeout`/`clearTimeout`, so an emulator that announces its socket but never accepts the connection causes `deploy()` to reject within a bounded time instead of hanging forever and wedging the deploy lock for the rest of the session.
- **FR-IPC-2** — IPC messages are now validated against a per-type narrowing table (`src/ipc/narrow.ts`'s `parseIpcMessage`) at the point they're parsed off the socket; malformed or unrecognized messages are logged and dropped rather than forwarded. `scope-panel.ts` and `controls-editor-panel.ts` no longer spread the raw emulator message into webview `postMessage` calls — only whitelisted, type-checked fields are forwarded. The scope webview's status line is now built via DOM APIs (`textContent`/`createElement`) instead of `innerHTML`, and `.toUpperCase()` on an event `kind` is guarded with a `typeof` check.
- **FR-IPC-3** — `editorSave`'s webview payload is now processed inside a try/catch so a grossly malformed `cfg` (e.g. `{ pots: [{}] }`) surfaces a warning instead of throwing inside the extension host's message handler; serialized `id` fields for pots/buttons/LEDs now pass through `yamlQuote` (previously only labels were quoted), so an id containing `:` or `#` round-trips intact instead of corrupting the YAML.
- **FR-IPC-4** — `loadControllerConfig()` now distinguishes `ENOENT` (legitimately no config yet) from any other read error (`EACCES`, `EMFILE`, encoding failures): the latter surfaces a warning and marks the session `controllerConfigUnreadable`, and the Controls Editor's save path refuses to write while that flag is set — a transient read glitch can no longer result in silently overwriting the user's real `controllers.yaml` with an empty one.
- **FR-IPC-5** — The Wiring Editor's wire/unwire handlers now check `vscode.workspace.applyEdit`'s boolean result and surface a visible error without touching either view when it's `false`; a successful edit is followed by `doc.save()` so the Controls view's disk read reflects the same content the Wiring view already shows, instead of disagreeing until a manual save. `makeBlockEdit`'s marker search now treats a duplicated `begin`/`end` marker line as "not found" (falling back to a full-file replacement) instead of silently pairing the wrong range.
- **FR-IPC-6** — `@ts-nocheck` removed from all three webview scripts; they type-check under a new `tsconfig.webview.json` (`lib: ["ES2022", "DOM"]`) without leaking DOM globals into the Node-side extension host compilation. Knob geometry (`webview/knob-math.ts`), wiring id allocation/validation (`wiring/id-validation.ts`), and wired-pin display-state (`wiring/wired-pin-state.ts`) are now pure, unit-tested modules instead of inline webview logic. Added a shared discriminated-union message protocol (`webview/messages.ts`) imported by both the extension host and webview bundles. `tsc --noEmit` now covers `src/test` (previously excluded), and the ~95 pre-existing type errors that surfaced across unrelated test files were fixed.
- **FR-IPC-7** — Extracted a `DeployCoordinator` (owning `performDeploy`, `sendPostDeployState`, and status-bar transitions) and a `SessionState` object (owning `sineState`/`audioSourceState`/`activeRecordPath` persistence) out of `activate()`. `ds-ide.buildAndDeploy`, `ds-ide.deploy`, and `ds-ide.debug` now all call `performDeploy({ build, debug })` on the same coordinator instead of each re-implementing the post-deploy state replay sequence, closing the divergence risk between them.

---

## 0.13.0 — 2026-07-04

**M38 — Emulator Correctness & Robustness** *(FR-EMU-1 through FR-EMU-8 — all DoD green)*

- **FR-EMU-1** — `SessionPlayer::popBlock()` zero-fills the unread tail when a recorded block is shorter than the requested frame count, instead of leaving stale samples from a previous call in the buffer; `replayStart` now emits a `replay_rate_mismatch` event when the header's `sample_rate`/`block_size` diverge from the engine's current config. Replay of the same `.dsrec` is now bit-for-bit deterministic across runs.
- **FR-EMU-2** — The scope/spectrum sample budget (`ScopeState::SCOPE_SAMPLES_MAX`) is now derived from `SpscIpcQueue::MAX_MSG` instead of a fixed constant sized for one `rt_buffer_size`; the decimation step scales up with the hardware frame count so message size stays bounded regardless of buffer size. `SpscIpcQueue::push()` truncates (rather than reallocates) any message that still exceeds `MAX_MSG`, counting it via a new `oversize_drops` counter, with a debug assert catching any future regression at the source.
- **FR-EMU-3** — Every CoreAudio setup `OSStatus` (`EnableIO`, stream format, device selection, buffer-size set) is now checked, failing `start()`/`start_output_only()` cleanly instead of continuing with a half-configured `AudioUnit`. `AudioUnitRender` failures increment an atomic counter surfaced as a `render_error` IPC event alongside xrun reporting; the input hardware's queried sample rate is compared against the engine's configured rate, emitting `sample_rate_mismatch` on divergence.
- **FR-EMU-4** — `SessionRecorder` write failures (ENOSPC, EIO, ...) now set a `write_error_` flag, stop draining, and are reported via a `record_error` IPC event and `recordStop`'s `record_stopped` status reply, instead of silently producing a truncated `.dsrec` that looks complete.
- **FR-EMU-5** — `load_wav_file` validates the RIFF/WAVE magic from just the first 12 bytes and enforces a 256 MB size ceiling (via a checked `fstat`) before buffering the rest of the file, so a non-WAV multi-GB file fails immediately with bounded memory use instead of a multi-GB transient allocation.
- **FR-EMU-6** — `json_get()` now walks the JSON structure instead of substring-searching for `"key":`, so a key literal appearing inside an unrelated field's string value (e.g. a `path` containing `"type":`) can no longer be mistaken for the real key; a new `json_escape()` helper is applied to interpolated output (e.g. exception text) so quotes/backslashes in dynamic content never produce malformed outbound JSON.
- **FR-EMU-7** — `sample_rate`/`block_size` are now re-read from `g_state` at the top of each outer engine loop iteration; the `config` IPC handler bumps a `config_generation` counter and notifies `mode_cv` (matching `audioDevice`'s existing pattern) so the active mode loop restarts with fresh values — a mid-session `config` update now changes WAV playback rate and FFT bin labeling without requiring a mode toggle.
- **FR-EMU-8** — `SessionRecorder` gains a destructor that calls `stop()` (so a joinable `drain_thread_` is always joined, never `std::terminate()`s); `main.cpp` installs SIGTERM/SIGINT handlers (an async-signal-safe atomic store) and a dedicated shutdown-watcher thread that flushes/closes any active recording before exiting the process — since the effect's `while(1)` loop is not expected to ever return on its own, this is the only reliable point an IDE-initiated stop (SIGTERM, escalating to SIGKILL) has to finalize an in-progress recording with a clean `END` marker.

---

## 0.12.1 — 2026-07-03

**M37 — Extension/IPC Critical Reliability & Packaging** *(FR-EXT-1, FR-EXT-2, FR-PKG-1, FR-CODEGEN-1 — all DoD green)*

- **FR-EXT-1** — `EmulatorManager.deploy()`'s lock-cleanup promise rejection is now observed, so a failed deploy (missing build, emulator crash, socket timeout) never leaks an `unhandledRejection`; added a project-wide vitest `unhandledRejection` guard (`src/test/setup.ts`).
- **FR-EXT-2** — `killStalePid` verifies the target PID is actually an `effect_emu` process (via `ps -p <pid> -o comm=`) before signaling, and sends SIGTERM with a short escalation to SIGKILL instead of an immediate SIGKILL; sockets and the pid file live under a per-workspace directory (`os.tmpdir()/ds-ide-<hash>`, keyed by buildDir, with a randomized filename) instead of predictable global `/tmp`; activation cleanup is scoped to that directory only, never a global `/tmp` sweep.
- **FR-PKG-1** — `emulator/**` sources are now included in the packaged `.vsix` (only `emulator/**/build/**` output is excluded); removed the `images/icon.png` reference from `package.json` since no marketplace icon asset exists yet. Also fixed a packaging-hygiene bug found while verifying this milestone: `vsce` wasn't honoring `.gitignore`, so gitignored directories (`.ds-ide/` build cache, `.idea/`, `mockup/`, etc.) were being bundled into the `.vsix` — added the missing `.vscodeignore` exclusions and `scripts/verify-vsix.sh` as a repeatable packaging smoke test.
- **FR-CODEGEN-1** — The Wiring Editor now generates the canonical libDaisy pattern (`AdcChannelConfig ds_ide_adc_cfg[N]`, indexed `.InitSingle()` calls, `hardware.adc.Init(ds_ide_adc_cfg, N)`) instead of the non-portable variadic call shape; removed the emulator shim's variadic `Init(Args...)` overload that only existed to make the old generated code compile.

---

## 0.12.0 — 2026-07-03

**M36 — Emulator RT & Memory Safety Critical Fixes** *(FR-RTS-1 through FR-RTS-5 — all DoD green)*

- **FR-RTS-1** — `inputBufList` is now sized from the hardware's queried maximum deliverable frame count (`kAudioDevicePropertyBufferFrameSizeRange`), not the requested `bufferSize`; the render callback clamps writes to the allocated capacity as a defense-in-depth backstop.
- **FR-RTS-2** — RT-callback-visible buffers (`in_interleaved`, `out_interleaved`, `silentInput`, `workOut`) are sized before `AudioOutputUnitStart()` is called instead of being resized afterward while the render callback may already be running.
- **FR-RTS-3** — Replay audio moved off the RT thread: a dedicated reader thread performs all `.dsrec` file I/O and event parsing into a lock-free SPSC ring; the RT thread only pops pre-decoded blocks via `SessionPlayer::popBlock()` (no syscalls, no mutex, no allocation). WAV playback's `wav_mutex` + `shared_ptr` copy replaced with an atomic pointer swap (`wav_data_ptr` / `wav_data_in_use`), retired only after the engine confirms it has moved on.
- **FR-RTS-4** — `SessionRecorder::enqueueBlock()` now loads `active_` with `memory_order_acquire`, correctly pairing with `start()`'s release store; ring-buffer slots are pre-allocated once in the constructor instead of being resized in `start()`; an `in_flight_` counter closes the stop/start overlap window so no in-flight block can be silently dropped or misfiled at a session boundary.
- **FR-RTS-5** — `SessionRecorder::start()` rejects re-entrant calls while already active instead of crashing via a joinable-`std::thread` reassignment; the IPC `recordStart` handler now replies with a `record_error` event on rejection.

---

## 0.11.0 — 2026-06-30

**M35 — Activity Bar Split: Controls and Wiring as Independent Sidebar Views** *(FR-TWE-1 through FR-TWE-6, FR-ICON-1 through FR-ICON-2 — all DoD green)*

- Two dedicated Activity Bar icons replace the single DS-IDE launcher: knob SVG (`ds-ide-controls`) for the Controls Editor, DIP chip SVG (`ds-ide-wiring`) for the Wiring Editor.
- Both editors render as `WebviewView` panels in the Primary Sidebar; no editor-area tabs are created.
- `ControlsViewProvider` and `WiringViewProvider` implement `vscode.WebviewViewProvider`; registered via `registerWebviewViewProvider` with `retainContextWhenHidden: true`.
- Controls Editor auto-reveals on Build & Deploy via `executeCommand('workbench.view.extension.ds-ide-controls')`.
- `onDidChangeVisibility → true` flushes last-known state (pot config, wired pins) to the webview, preserving state across sidebar hide/show and window reload.
- Removed: `ds-ide-sidebar` view container, `ds-ide.launchView` welcome view, `ds-ide.openControlsEditor` and `ds-ide.openWiringEditor` commands.
- No mutual-exclusion logic; each editor has its own sidebar slot.

---

## 0.10.0 — 2026-06-29

**M34 — UI Polish: Independent Editors, Always-Visible Audio Settings, Panel Icons** *(FR-SCOPE-1, FR-TWE-1 through FR-TWE-6, FR-ICON-1 through FR-ICON-2 — all DoD green)*

- **FR-SCOPE-1** — Scope panel Audio Settings section is now always visible; removed collapsible toggle, arrow, and JS collapse logic.
- **FR-TWE-1/2** — Controls Editor and Wiring Editor promoted from sidebar `WebviewView` panels to independent `WebviewPanel` tool windows (`createWebviewPanel`); users can freely reposition, split, and close them.
- **FR-TWE-3** — Controls Editor auto-opens (or reveals) when deploying to the emulator (Play / Build & Deploy).
- **FR-TWE-4** — DS-IDE sidebar now shows a minimal welcome view with "Open Controls Editor" and "Open Wiring Editor" buttons (`ds-ide.openControlsEditor` / `ds-ide.openWiringEditor` commands).
- **FR-TWE-5** — Deleted `collapseSibling` mutual-exclusion hack, `onDidChangeVisibility` subscriptions, `registerWebviewViewProvider` calls, and `CONTROLS_VIEW_ID` / `WIRING_VIEW_ID` constants.
- **FR-TWE-6** — Panel state (pot positions, wired pins) is retained by the extension host and pushed to a freshly opened panel on reopen, without requiring a redeploy.
- **FR-ICON-1** — Controls Editor tab shows a circular knob SVG icon (dark + light variants).
- **FR-ICON-2** — Wiring Editor tab shows a DIP IC package SVG icon (dark + light variants).

---

## 0.9.2 — 2026-06-29

**M33 — Quality Polish** *(FR-QA-1 through FR-QA-20 — all DoD green)*

- **FR-RTS-2** — Pre-size RT working buffers to hardware-clamped frame count after `AudioOutputUnitStart`; first callback on USB devices with 512-frame minimum no longer produces xruns
- **FR-QA-1** — SPSC queue capacity raised from 32 to 64; `ipc_send` increments `g_state.ipc_queue_drops` on overflow
- **FR-QA-2** — Shared `src/ipc/narrow.ts` provides `getString`, `getBoolean`, `getNumber` guards; all `as T` casts on `IpcMessage` field accesses eliminated
- **FR-QA-3** — `sendPostDeployState()` helper consolidates duplicate post-deploy state blocks in `extension.ts`
- **FR-QA-4** — `SessionPlayer::countBlocks` checks `lseek` return values; corrupted `.dsrec` files produce partial block count with no crash
- **FR-QA-5** — IPC receive buffer capped at 1 MB; oversized clients are disconnected with a stderr diagnostic
- **FR-QA-6** — `ipc_server` validates socket path length before `strncpy`; paths ≥ 104 chars log and return early
- **FR-QA-7** — `decode_pcm32` uses `std::memcpy` for bit reinterpretation (defined behaviour in C++17)
- **FR-QA-8** — `truncId` injected via constant into the webview JS; no longer re-implemented as a duplicate string
- **FR-QA-9** — `detectNonPortableSymbol` returns all undefined symbols (was early-exit on first)
- **FR-QA-10** — Magic numbers replaced with named constants: `SOCKET_TIMEOUT_MS`, `IPC_MAX_BUFFER`, `DAP_TERMINATE_DELAY_MS`, CPU-count parallel jobs
- **FR-QA-11** — `DsIdeTerminatingAdapter.dispose()` clears the 50 ms terminate timer before disposing the emitter
- **FR-QA-12** — Pot channel/value, output volume, and audio-source enum validated before `manager.send*` calls
- **FR-QA-13** — `outputChannel` made required in `debugDeploy`; fallback `createOutputChannel` path removed
- **FR-QA-14** — Redundant `activationEvents` removed from `package.json`; VS Code ≥ 1.74 infers them from `contributes`
- **FR-QA-15** — CSP nonce regenerated on each `ScopePanel.show()` call instead of reusing the constructor value
- **FR-QA-16** — Wire/unwire `WorkspaceEdit` targets only the modified line ranges instead of replacing the entire file
- **FR-QA-17** — Info message shown once per session when operating on first folder of a multi-root workspace
- **FR-QA-18** — Single async `findEffectSource()` in `src/commands/find-effect-source.ts` replaces dual sync/async implementations
- **FR-QA-19** — `s_mach_ns_per_tick` stored in `Impl` struct and set before `AudioOutputUnitStart` (natural publication barrier)
- **FR-QA-20** — Webview JS extracted to typed TypeScript entry points (`controls-webview.ts`, `scope-webview.ts`, `wiring-webview.ts`); esbuild compiles them as separate bundles; extension injects URIs via `asWebviewUri`

---

## 0.9.1 — 2026-06-29

**M32 — Extension & Emulator Correctness** *(FR-PIN-1, FR-EXT-1/2/3/4/5, FR-PKG-1, FR-EMU-1/2/3 — all DoD green)*

- **FR-PIN-1** — Fixed `analogIndex` for D28: now correctly returns 11 (`daisy::seed::A11`); extracted `pinToAdcChannel()` as single source of truth in `controls-writer.ts` and the webview JS
- **FR-EXT-1** — Replaced all synchronous `fs.*Sync` / `cp.execSync` extension-host calls with `fs.promises.*` / promisified `cp.exec` equivalents across `toolchain.ts`, `debug-adapter.ts`, `build.ts`, `manager.ts`, and `extension.ts`
- **FR-EXT-2** — `deploy()` now returns the in-flight promise on concurrent calls instead of bare `undefined`, preventing false-success races on rapid redeploy
- **FR-EXT-3** — Added `contributes.configuration` to `package.json` so `ds-ide.effectSource` and `ds-ide.armToolchainPath` appear in the VS Code Settings UI
- **FR-EXT-4** — Webview `onDidReceiveMessage` and `onDidChangeVisibility` disposables are now stored and disposed in `onDidDispose` handlers in `ControlsViewProvider` and `WiringViewProvider`
- **FR-EXT-5** — Removed accumulating `mousemove`/`mouseup` document listeners in the controls webview; `clearDocListeners()` is called at the start of each render cycle
- **FR-PKG-1** — Added `@vscode/vsce` to `devDependencies`; `npm ci && npm run package` succeeds without a globally installed `vsce`
- **FR-EMU-1** — `parse_wav` validates `total_samples ≤ MAX_WAV_SAMPLES` before `resize`; a `try/catch` in `dispatch` converts unexpected exceptions to error IPC events instead of crashing the emulator
- **FR-EMU-2** — Removed the redundant `::close(client_fd)` from inside the `send_ipc` lambda; the cleanup block is now the single authoritative close site
- **FR-EMU-3** — `killStalePid` now polls `process.kill(pid, 0)` (up to 200 ms) after `SIGKILL` before spawning a replacement emulator, eliminating socket/audio-device acquisition races on rapid redeploy

---

## 0.9.0 — 2026-06-29

**M31 — Emulator RT-thread Safety** *(FR-RTS-1, FR-RTS-2, FR-RTS-3 — all DoD green)*

- **FR-RTS-1** — Session recorder writes moved off the CoreAudio RT thread. `enqueueBlock()` is a lock-free SPSC push; a dedicated drain thread handles all `::write()`, `flushPending()`, END-marker, and `::close()` calls. The RT callback no longer acquires `recorder_mutex`.
- **FR-RTS-2** — Heap allocation eliminated from the RT audio callback path. `SpscIpcQueue::MAX_MSG` raised from 16 kB to 81920 bytes (≥ maximum scope message size). `push(const char*)` overload avoids constructing temporary `std::string` for string-literal IPC sends. `build_scope_json` and `build_spectrum_json` write into pre-allocated `std::string&` buffers. FFT working buffers (`fft_work`, `mag_in_buf`, `mag_out_buf`) are pre-allocated in `FftState`; `magnitude_spectrum` is refactored to fill caller-owned buffers.
- **FR-RTS-3** — `emit_led_change` routes LED messages through `ipc_queue.push()` (SPSC, lock-free) instead of acquiring `send_mutex` and calling `send_ipc` directly, eliminating priority-inversion risk when `Led::Update` / `DaisySeed::SetLed` is called from the audio callback.
- 57 unit-test assertions across `emulator-safety` and `led-shim` suites, all green.

---

## 0.8.4 — 2026-06-21

**M30 — Extension Quality Polish** *(AC-70–AC-81 green)*

- **AC-70** — `safeJson` now escapes `&`, `<`, `>` in JSON-in-HTML data islands (XSS hardening)
- **AC-71** — Build diagnostics regex handles Windows `C:\...` drive-letter paths
- **AC-72** — `detectEffectSrc` falls back to `src/` and `source/` subdirectories
- **AC-73** — Removed dead `WiringPanel` class from `wiring-panel.ts`
- **AC-74/77** — Module-level singletons moved into `activate()`; `!` assertions eliminated; `deactivate()` is now a no-op (VS Code disposes subscriptions automatically)
- **AC-75** — Added `icon`, `repository`, `keywords`, `homepage`, and `"Debuggers"` category to `package.json`
- **AC-76** — Removed `retainContextWhenHidden: true` from both sidebar webview view providers
- **AC-78** — `extension.test.ts` uses dynamic imports for isolation; brittle `toBe(26)` subscription count replaced with targeted per-registration assertions
- **AC-79** — Confirmed `localResourceRoots: []` on all three webviews; covered by existing tests
- **AC-80** — Numeric HTML attributes (`freq`, `amplitude`, `bufferSize`, `wavLoop`) coerced before interpolation in `scope-panel.ts`; corrupted workspace state values fall back to defaults
- **AC-81** — Added prefix-collision test: `removeInitFromSource('vol')` does not delete `volume.Init(...)` line

---

## 0.8.3 — 2026-06-21

**M29 — Extension Runtime Reliability** *(AC-62–AC-69 green)*

- **IPC buffer overflow protection (FR-EQ-1)** — `IpcClient.onData` now caps `this.partial` at 1 MB; if exceeded, the buffer is cleared and an `'error'` event is emitted, preventing unbounded memory growth from a misbehaving emulator.
- **Deploy concurrency guard (FR-EQ-2)** — `EmulatorManager.deploy()` holds a `deployLock` promise; a second concurrent call returns early without spawning a second process.
- **Fail-fast deploy return value (FR-EQ-3)** — `deployToEmulator` returns `Promise<boolean>`; callers skip all post-deploy IPC calls and reset the status bar to "stopped" on failure.
- **Output channels created once (FR-EQ-4)** — Three named channels (`'Daisy IDE Build'`, `'Daisy IDE Emulator'`, `'Daisy IDE Hardware Build'`) are created during `activate()`, added to `context.subscriptions`, and passed to all command handlers — no more per-invocation channel creation.
- **Async activation path (FR-EQ-5)** — `findEffectSource`, `loadControllerConfig`, and `buildControlsConfig` now use `fs.promises.*`; `initViewsFromProject` is called fire-and-forget so `activate()` returns synchronously; `onDidSaveTextDocument` performs a synchronous path check before any I/O.
- **Debug session listener cleanup (FR-EQ-6)** — Disposables from `vscode.debug.onDidStartDebugSession` and `vscode.debug.onDidTerminateDebugSession` are now pushed to `context.subscriptions`.
- **ScopePanel listener leak fixed (FR-EQ-7)** — Manager `'message'` handler stored as `_onManagerMessage` private field; `dispose()` calls `manager.off('message', this._onManagerMessage)` to prevent listener accumulation.
- **Controls-writer edge-case tests (FR-EQ-8)** — Four new tests: init-block insertion position when decl block is present but init block absent; multi-control line preservation on remove; 3→2 pot adc.Init regeneration; duplicate-ID annotation cleanup.
- 22 new unit tests across ipc-client, manager, extension, scope-panel, and controls-writer.

---

## 0.8.2 — 2026-06-21

**M28 — Webview Security Hardening** *(AC-60, AC-61 green)*

- **CSP nonce on all three webviews (FR-ES-1)** — `ScopePanel`, `ControlsViewProvider`, and `WiringViewProvider`/`WiringPanel` now generate a per-instance `crypto.randomBytes(16)` nonce; each webview HTML carries a `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-{nonce}'; style-src 'unsafe-inline';">` tag and every `<script>` block bears a matching `nonce` attribute. `localResourceRoots: []` is set on all `WebviewPanel`/`WebviewView` options that load no file-system resources.
- **Host-side message validation (FR-ES-2)** — Incoming webview messages are validated before any side-effecting operation: `wirePin`/`unwirePin` check `pinNumber` (finite integer 0–31), `deviceType` (`'pot' | 'button' | 'led'`), and `id` (regex `^[a-zA-Z_][a-zA-Z0-9_]*$`); `editorSave` round-trips the received `cfg` through `serializeControllerConfig` → `parseControllerConfig` before calling `onEditorSave`; `audioSource` validates `sampleRate` ∈ `[8000, 22050, 44100, 48000]` and `bufferSize` ∈ `[64, 128, 256, 512]`. Invalid messages are dropped silently.
- 23 new unit tests (FR-ES-1 CSP/nonce/localResourceRoots assertions across all three providers; FR-ES-2 boundary and rejection scenarios)

---

## 0.8.1 — 2026-06-21

**Showcase + bug fixes**

- **Tremolo-filter showcase** (`examples/showcases/tremolo-filter/`): new end-to-end showcase effect — sine LFO tremolo + DaisySP `Svf` resonant filter, 4 pots (Rate/Depth/Cutoff/Resonance), toggle bypass button, beat LED that blinks in sync with the LFO; designed to demonstrate the full ds-ide workflow to evaluators
- **Fix: LED updates not reaching the Controls Editor** — `type: 'led'` IPC messages from the emulator were routed only to the Scope Panel webview; the Controls Editor webview had `applyLed()` wired up but no path to call it; added `postLed()` to `ControlsViewProvider` and wired it in `extension.ts`
- **Fix: Controls Editor stuck in design mode after stop + start** — `lastKnownRunning` in `EmulatorManager` was a closure-local variable; `sendTransport('stop')` never reset it, so the synthesised `running:true` event was suppressed on the next start; promoted to a class field and reset on `sendTransport('stop')`

---

## 0.8.0 — 2026-06-21

**M27 — Controls Editor UI Polish & View Exclusivity** *(AC-58 green; AC-59 best-effort)*

- **Compact convention-mode cards (AC-58/FR-CE-10):** `buildConventionCard()` redesigned — kind badge and pin label removed from handle; handle now shows `title` tooltip with `"Kind · pin N"`; IDs > 15 chars truncated with `…` (full ID in span title); `.ctrl-body` vertically centered; button body is a square raised pad with `box-shadow: 0 3px 0 #111` (pressed state collapses shadow + `translateY(3px)`); LED body reduced to dot only; toggle-mode buttons latch visually after mouseup; convention cards have `minWidth: 90px`
- **View exclusivity (FR-VW-1):** `onDidChangeVisibility` wired in both providers; when Controls Editor expands and Wiring Editor is open, a three-step command sequence (focus sibling → `workbench.action.collapseSection` → refocus self) attempts to collapse the sibling; symmetric for Wiring Editor; re-entry guard prevents infinite loops. **Known limitation:** VS Code exposes no public API to programmatically collapse a `WebviewView` section — the workaround is best-effort and may not fire reliably in all VS Code builds.

---

## 0.7.0 — 2026-06-21

**M26 — View State Initialization & Pinout Accuracy** *(AC-55–AC-57 green)*

- **Controls Editor init on project open (AC-55/FR-CE-9):** `activate()` now calls `initViewsFromProject()` immediately — parses `ds-ide:controls` block and `controllers.yaml`, pushes `controlsConfig` to the Controls Editor webview without requiring deployment
- **Wiring Editor init on project open (AC-56/FR-WE-11):** Same `initViewsFromProject()` call parses the `ds-ide:controls` block and pushes `wiredPins` to the Wiring Editor SVG on extension activation
- **File-save refresh (AC-55/AC-56):** `onDidSaveTextDocument` watcher registered at activation; saving the effect C++ source or `controllers.yaml` re-parses and pushes updated state to both views within ~1 second
- **Pinout accuracy (AC-57/FR-WE-12):** `PIN_DEFS` rebuilt to match `Seed_pinout.csv` exactly — left side rows 0–14 = D0→D14 (USB at top), rows 15–19 = NC audio/AGND; right side rows 0–19 = GND, VIN, 3V3D, D30, D29, A11/D28, D27, D26, A10/D25…A0/D15, +3V3A; D28 correctly carries A11/ADC, D26 is non-ADC; `adcChannelFromPin` updated (D15–D25 → ch0–10, D28 → ch11)

---

## 0.6.0 — 2026-06-21

**M25 — Emulator Runtime Safety & Code Quality** *(AC-38–AC-54 green)*

- **RT thread safety (AC-38/39/40):** `in_interleaved`/`out_interleaved` promoted to pre-allocated `Impl` members; all audio-engine IPC sends routed through a lock-free SPSC queue drained by a dedicated non-RT thread; `ScopeState::accumulate` hard-capped at 65536 samples to prevent RT heap reallocation
- **Allocation safety (AC-41):** `CoreAudioDevice::start()` checks each `malloc` return; on null calls `stop()` and returns false before any `AudioUnitRender`
- **WAV parsing (AC-42/52):** `parse_wav` rejects `bits == 0` before `total_samples` division; `rd_u16`, `decode_pcm24` cast bytes to `uint32_t` before shifting to eliminate integer-promotion UB
- **IPC reliability (AC-43/44/45):** `sampleRate` validated in `[100, 384000]`, `blockSize` in `[1, 65536]` with IPC error events on rejection; `json_get` adds nesting-depth limit (8) and escaped-quote handling; all `stof`/`stoi` calls wrapped in try/catch with stderr warnings; `::send()` return checked — client fd closed and flagged on error
- **Session correctness (AC-46/47):** `recorder_mutex` held across `active()` + `enqueuePot/enqueueButton` in `dispatch()` eliminating TOCTOU; `lseek` return checked in `nextBlock` and `open()`; `block_size > 65536` rejected in `open()`
- **GPIO aliasing (AC-48):** `canonical_gpio_index(port*32+pin)` replaces bare `pin.pin`; `Switch`/`Led` shims updated; `kNumGpioPins` expanded to 64 — A6–A11 no longer alias D0–D5
- **Build quality (AC-49):** `ASAN` and `TSAN` opt-in CMake options with mutual-exclusivity guard and `message(FATAL_ERROR)` on conflict
- **Low-severity quality (AC-50–54):** Redundant `delete impl_` removed from destructor; `AudioOutputUnitStop` drain guarantee documented; `mach_timebase_info` return checked with 1.0 fallback; `run_simulated` silent loop subtracts elapsed execution time from sleep
- **New:** `tests/emulator-safety/` — 50 unit assertions covering all testable ACs (all green)

---

## 0.5.1 — 2026-06-20

**M24 — Init Block Code Generation** *(AC-37 green)*

- Wiring Editor now writes and maintains a `// ds-ide:controls:init:begin` … `// ds-ide:controls:init:end` block alongside the declaration block in the effect source
- Adding a pot inserts `<varname>.InitSingle(daisy::seed::A<n>)` and regenerates the aggregate `hardware.adc.Init(<cfgs>, <count>)` call; pot configs are listed in insertion order to preserve ADC channel mapping
- Adding a button inserts `<varname>.Init(daisy::seed::D<pin>, hardware.AudioCallbackRate())`
- Adding an LED inserts `<varname>.Init(daisy::seed::D<pin>, false)`
- Removing any device deletes its init line; removing a pot regenerates `hardware.adc.Init()` or removes it when no pots remain
- Init block is created if absent (inserted after `// ds-ide:controls:end`); existing block is never duplicated
- All writes are VS Code `WorkspaceEdit` (fully undoable)
- Wiring Editor SVG updates live via `postMessage` after each pin assignment/removal (fix for sidebar `WebviewView` visibility timing)
- Emulator shim extended: `daisy::seed::D0`–`D30` pin constants added; `DaisySeed::AudioCallbackRate()` added; `AdcHandle::Init` variadic overload added for generated `hardware.adc.Init(cfg1, cfg2, n)` pattern

---

## 0.5.0 — 2026-06-20

**M23 — Effect Project Wizard** *(AC-36 green)*

- New command `ds-ide: Create New Effect Project` scaffolds a ready-to-use ds-ide effect project from scratch
- Prompts for a project name (validated as a valid C++ identifier) and a destination folder
- Writes four files: `<name>.cpp` (with `// ds-ide:controls:begin/end` block and `AudioCallback` skeleton), `CMakeLists.txt` (emulator build placeholder), `controllers.yaml` (empty controls list), and `README.md` (getting-started instructions)
- Opens the newly created folder in VS Code automatically
- Invalid names (empty, starting with a digit, containing spaces) are rejected inline before any files are written

---

## 0.4.3 — 2026-06-20

**M22 — Secondary Sidebar Panels** *(AC-34, AC-35 green)*

- Controls Editor moved from the floating Daisy Scope `WebviewPanel` into a persistent `WebviewView` in the new **DS-IDE** Activity Bar sidebar (always visible, no command needed)
- Wiring Editor converted from a floating `WebviewPanel` to a persistent `WebviewView` in the same sidebar; `ds-ide: Open Wiring Editor` now reveals/focuses the view rather than creating a new floating panel
- Both views use `retainContextWhenHidden: true` so state is preserved across sidebar hide/show cycles
- Fixed running-state inference: the manager now synthesises a `status:{running:true}` event from the first scope/spectrum message after `running:false`, so the Controls Editor bodies and Scope panel header correctly update to "▶ Running" (the emulator protocol sends audio data without an explicit acknowledgment)
- Fixed convention-mode save: "Save controllers.yaml" now synthesises yaml entries from the detected source-code controls when `controllers.yaml` is absent or empty, rather than writing empty arrays

---

## 0.4.2 — 2026-06-20

**M21 — VS Code Run Command Integration** *(AC-32, AC-33 green)*

- Pressing **F5** with a `ds-ide` launch configuration now triggers the full build→deploy→attach flow: the emulator is stopped (if running), the effect is built, deployed, and `lldb-dap` attaches — Debug toolbar appears
- Pressing **Ctrl+F5** (Start Without Debugging) triggers build→deploy without attaching lldb; emulator runs freely, no Debug toolbar
- Build failure surfaces in the Output panel and aborts deploy/attach (no broken session)
- Default `launch.json` snippet (`DS-IDE: Build, Deploy & Debug`) is offered automatically when adding a debug configuration for the `ds-ide` type
- Implemented via `DaisyRunConfigurationProvider` (new `src/debug/run-config-provider.ts`) + `DsIdeDebugAdapterDescriptorFactory` providing an inline terminating adapter so VS Code's descriptor pre-check passes
- Added explicit `onDebugResolve:ds-ide` activation event to ensure the extension is active before VS Code attempts the descriptor check on first F5 press

---

## 0.4.1 — 2026-06-20

**M20 — Controls Editor single-mode handle UX** *(AC-24, AC-25 green; AC-18 retired)*

- Controls Editor redesigned from two-mode (Design / Run toggle) to single-mode handle UX (D19): each control card has a **drag handle ⠿** always available for rearrangement, and a **live body** (pot knob, button, LED) gated on emulator audio state (AC-24)
- Control bodies are grayed-out (`opacity: 0.35`, `pointer-events: none`) when audio is stopped, and become fully interactive when audio is running — no explicit mode switch required
- CE body state activates optimistically on **Start Audio** click and deactivates on **Stop Audio** click (mirrors T19-2 button behaviour); corrected by emulator `status` message
- Pot controls rendered as **rotary SVG knobs** (52×52 px, 270° range, teal `#4ec9b0` arc + dot indicator) replacing the previous slider; **vertical drag** (up = increase, down = decrease) at 100 px per unit (AC-25)
- Knob L&F matches Wiring Editor palette (dark background, teal accent, monospace value readout)
- `switchTab('editor')` re-applies current emulator state when the Controls Editor tab is opened
- AC-18 (D18 two-mode panel) explicitly retired; replaced by AC-24

---

## 0.4.0 — 2026-06-20

**M19 — UX polish & command improvements** *(AC-26…AC-31 green)*

- New `ds-ide.buildAndDeploy` command executes build-for-emulator then deploy sequentially; deploy is skipped on build failure (AC-26)
- Scope view header now has **Start Audio ▶** and **Stop Audio ■** toolbar buttons; state reflects emulator running/stopped; buttons update optimistically on click (AC-27)
- Session recording button labels simplified to glyph-only `●` / `■` (removed "Record" / "Stop" text) (AC-28)
- Wiring Editor assigned-pin ID labels repositioned to the connector-zone midpoint (x=126 left, x=434 right, y=cy−7) — no longer overlapping the pin circle (AC-29)
- Micro USB port trapezoid indicator added to the top of the Daisy Seed SVG diagram for board-orientation reference (AC-30)
- Duplicate xrun-display elements removed from the Emulator section body; xruns counter shown only in the Scope header status line (AC-31)
- `buildForEmulator` now returns `Promise<boolean>` for correct chaining
- TypeScript: early-return paths in `build.ts` now return `false` instead of `undefined`

---

## 0.3.3 — 2026-06-19

**M18 — Wiring Editor: Daisy Seed pinout SVG with click-to-assign** *(AC-19, AC-23 green)*

- New `ds-ide.openWiringEditor` command opens a VS Code webview panel showing the full Daisy Seed 40-pin layout
- Click any unassigned pin to open a device-selection popup (Pot / Button / LED) with a non-ADC warning badge when appropriate
- Click an assigned pin to view its device type and id, with a Remove button
- Wiring writes / removes C++ declarations in the `// ds-ide:controls` block via undoable `WorkspaceEdit`
- Wiring Editor and Controls Editor stay in sync: assigning or removing a pin updates both panels
- New module `controls-writer.ts` (pure, no VS Code deps) — `insertIntoSource` / `removeFromSource`

---

## 0.3.2 — 2026-06-19

**M17 — Controls Editor v3: two-mode panel with ds-ide:controls convention** *(AC-18, AC-22 green)*

- **T17-1 — C9 convention parser** (`src/controllers/controls-convention-parser.ts`): pure TS function that locates the `// ds-ide:controls:begin … // ds-ide:controls:end` block in C++ source and extracts `{id, kind, pin}` annotations; returns `missingBlock: true` when absent. 14 unit tests.
- **T17-2 — Wire C9 into extension host:** on `deploy` and `openControllerEditor` the effect source is parsed and a `controlsConfig` message (controls + YAML placements + missingBlock flag) is sent to the Controls Editor webview. `webviewReady` handshake + `lastStatusMsg` replay ensure the message arrives after HTML regeneration.
- **T17-3 — Controls Editor two-mode panel:** renamed from "Controller Editor"; Design mode shows draggable convention-card canvas; Run mode shows interactive sliders, buttons, and LED indicators wired to existing IPC channels; amber banner when convention block is absent. Effect-section collapsible removed (superseded by Run mode).
- **`examples/m17-demo/`:** reference project demonstrating the full convention block workflow.
- **Known issue (deferred):** Controls Editor auto-switch to Run mode on audio start is unreliable; manual mode toggle works correctly. Logged in `docs/01_input-ideas.md` for a dedicated fix round.

---

## 0.3.1 — 2026-06-19

**M16b — Speaker output in simulated mode** *(AC-22, AC-23, AC-24 green)*

- **T16b-1 — Output-only CoreAudio device:** `CoreAudioDevice::start_output_only()` opens the AUHAL output bus without enabling the input bus, so no microphone permission is required.
- **T16b-2 — CoreAudio-driven simulated loop:** `run_simulated()` now opens an output-only CoreAudio device and processes audio from the render callback; sine and WAV modes are now audible from the system speakers. Silent fallback retained for headless/CI environments.
- **`examples/m16b-demo/`:** passthrough demo effect for verifying audio output end-to-end.
- `.gitignore`: tightened `examples/` rule to only ignore build dirs and screenshots.

---

## 0.3.0 — 2026-06-19

**M16 — v3 Polish & Bug Fixes** *(AC-20, AC-21 green — FR-VZ-4, FR-UI-1)*

- **T16-1 — Spectrum axis layout:** introduced LEFT (36 px), BOTTOM (16 px), and TOP (4 px) margins in `drawSpectrum`; dB labels now sit to the left of the plot area (right-aligned in the margin) and freq labels sit below an explicit x-axis baseline; the spectrum curve no longer extends past the baseline (AC-20).
- **T16-2 — Scope panel border:** added `border: 1px solid #3c3c3c` to the webview `body` so the Scope panel has a visible border on all sides without clipping scope content (AC-21).
- Added `mockup/scope.html` — standalone browser-renderable mockup for iterating visuals without the VS Code extension.

---

## 0.2.9 — 2026-06-19

**M15 — Scope UI refresh** *(AC-17 green — FR-AU-7, FR-AU-9, FR-AU-10)*

- **T15.1 — Input source dropdown:** replaced the three radio buttons with a `<select>` dropdown (Sine / Live (mic) / WAV); state preserved across source switches.
- **T15.2 — Collapsible footer sections:** footer split into *Effect controls* (expanded by default) and *Emulator* (collapsed by default); each header toggles its body and calls `resize()` so the canvas fills available space.
- **T15.3 — Context-sensitive emulator bar:** all emulator controls merged into a single inline `#emulator-bar`; sine/wav/live/buffer/latency/xrun groups shown only when relevant to the active source; recording controls always visible with a stronger visual divider.
- **T15.4 — Master output volume:** `Vol` slider in the scope header sends `outputVolume` IPC; emulator applies the scaling factor to `out_buf` in both `run_simulated()` and `run_realtime()` before the CoreAudio write.
- No regression to AC-1…AC-16. 257/257 tests green.

---

## 0.2.8 — 2026-06-19

**M12 — Hardware build & flash** *(AC-13 green — FR-HW-1…FR-HW-4)*

- **T12.4 validated on real hardware:** end-to-end build + DFU flash confirmed on macOS Apple Silicon with a physical Daisy Seed. `arm-none-eabi` toolchain detection, `make` invocation, and `dfu-util` flash all work as expected.
- **dfu-util exit code fix:** `dfu-util` exits with code 74 after a successful flash because the Daisy Seed resets before the post-leave `get_status` poll completes. `runDfuUtil` now treats any flash where `"File downloaded successfully"` was emitted as a success, regardless of exit code.
- No regression to AC-1…AC-15. 249/249 tests green.

---

## 0.2.7 — 2026-06-18

**M14 — Session recording** *(AC-16 green — FR-REC-1…FR-REC-3)*

- **Binary .dsrec format (T14.1):** 16-byte header (`DSREC\0` magic + version + sample rate + block size) followed by typed records: `AUDIO_BLOCK` (0x01), `POT_EVENT` (0x02), `BUTTON_EVENT` (0x03), `END` (0xFF). Only input is stored; output is re-generated on replay.
- **Record mode (T14.2):** `SessionRecorder` in `emulator/runtime/`. IPC thread enqueues pot/button events via `enqueuePot()`/`enqueueButton()`; audio engine flushes the queue before each block with `writeBlock()`. IPC commands: `recordStart` (with file path) / `recordStop`.
- **Replay mode (T14.3):** `SessionPlayer` pre-scans block count on open for progress reporting; `nextBlock()` feeds the stored audio buffer as input and fires stored pot/button events back into emulator state. Wired into `run_simulated` as the replay input source; emits `replayDone` when exhausted. IPC commands: `replayStart` / `replayStop`. Verified by `tests/runtime/test_recording.py`: 0.00% output difference live vs replay (AC-16 green).
- **Recording bar UI (T14.4):** a row of controls below the audio-source bar — **Record** (opens Save dialog, lights red when active), **Stop**, **Replay file…** (opens Open dialog). `notifyRecordingState()` + `replayDone` IPC message update button states. Extension wired via `showSaveDialog`/`showOpenDialog` → `EmulatorManager.sendRecord*/sendReplay*`.
- **Tests:** 6 new TS unit tests (recording bar elements; `recordStart/Stop/replayStart` callbacks; `replayDone` forwarding; `notifyRecordingState`). 249 total, all green. 1 new Python integration test (AC-16 passthrough passthrough fixture). No regression to AC-1…AC-15.

---

## 0.2.6 — 2026-06-18

**M13 — Spectrum & FFT** *(AC-14 green — FR-VZ-1)*

- **Inline radix-2 FFT (T13.1):** Cooley-Tukey radix-2 FFT implemented directly in `audio_engine.cpp` — no third-party dependency or CMake changes required.
- **FFT compute & IPC (T13.2):** a 1024-sample Hann-windowed magnitude spectrum is computed per audio block for both the input and output channels. Emitted as a `spectrum` IPC message (`in_fft[]`, `out_fft[]`, `binHz`). Sent from both simulated and real-time clock modes. Verified by `test_spectrum.py`: sine at 440 Hz produces a peak at the correct FFT bin with SNR ≈ 220×, confirming AC-14.
- **Spectrum view (T13.3):** a second canvas below the waveform scope draws the input (teal) and output (orange) magnitude spectra with a linear frequency axis up to 20 kHz, dB amplitude grid, and labeled frequency landmarks (1k, 2k, 5k, 10k, 20k Hz).
- **Tests:** 4 new TS unit tests (`spectrum` canvas present; `spectrum` IPC forwarded; no crash if panel closed; `drawSpectrum` / `lastSpecIn` present in HTML). 243 total, all green. 1 new Python integration test (AC-14 FFT spike). No regression to AC-1…AC-13.

**M12 — Hardware build & flash** *(T12.1–T12.3 — see 0.2.8 for full AC-13 closure)*

- **Hardware build (T12.1):** `HardwareBuildDriver` (C7) detects the `arm-none-eabi-g++` toolchain via user setting, `PATH`, and known Homebrew paths; spawns `make` in the project root; parses GCC diagnostics into VS Code Problems panel. `Daisy IDE: Build for Hardware` command registered.
- **Toolchain detection (T12.2):** ordered probe with a clear install-hint notification if no toolchain is found. Covers FR-HW-2 / R16.
- **DFU flash (T12.3):** `DfuFlashDriver` (C8) detects `dfu-util`; spawns `dfu-util -D <bin>` against a Daisy in bootloader mode; streams progress output to the terminal. `Daisy IDE: Flash to Hardware (DFU)` command registered. Covers FR-HW-3 / R17.

---

## 0.2.4 — 2026-06-18

**M11 — Full debug** *(AC-12 green — FR-DB-7…FR-DB-10)*

- **DAP stepping (T11.1):** step over, step into, and step out work natively in the VS Code debug toolbar via the existing lldb-dap attach session — no additional extension code required.
- **Variables / watch / call stack (T11.2):** VS Code Variables, Watch, and Call Stack panels populate automatically from lldb-dap responses when paused at a breakpoint.
- **Mute-on-breakpoint (T11.3, R15 mitigation):** `MuteOnBreakpointTracker` (a `DebugAdapterTracker`) intercepts DAP `stopped` events and sends `audioMode: simulated` to the emulator, preventing xruns while lldb holds the audio thread. Resumes `audioMode: realtime` on `continued`, `exited`, or `terminated` events. `DaisyDebugAdapterTrackerFactory` registered in the extension for `daisy-debug` sessions.
- **Tests:** 10 new unit tests for `MuteOnBreakpointTracker` and `DaisyDebugAdapterTrackerFactory`; extension subscription count and mock updated. 209/209 pass. AC-12 green; no regression to AC-1…AC-11.

---

## 0.2.3 — 2026-06-18

**M10b — Visual controller editor** *(AC-15 green — FR-VE-1…FR-VE-4)*

- **Tab bar (C2):** the Scope panel gains a `Scope | Controller Editor` tab bar; both tabs share the same VS Code webview panel — no second window needed.
- **Palette sidebar (FR-VE-4):** three draggable chips — Pot, Button, LED — dropped onto the canvas instantiate a new control with a default id, label, and first available pin.
- **Free-form canvas (FR-VE-1):** placed controls are absolutely-positioned, draggable cards. Drag by the card header; position updates live.
- **Pin wiring UI (FR-VE-2):** each card exposes inline editing for label, ID, and pin assignment (ADC channel 0–11 for pots; GPIO pin 0–31 for buttons/LEDs), plus taper and mode selectors where applicable. A delete button removes the control from the canvas.
- **YAML round-trip (FR-VE-3):** `editor_pos: [x, y]` added as an optional field to all three controller sections; the runtime parser ignores it (backward-compatible). `serializeControllerConfig()` writes a deterministic YAML including positions. Clicking **Save controllers.yaml** sends the canvas state to C1, which writes the file.
- **Command:** `Daisy IDE: Open Controller Editor` reads `controllers.yaml`, parses it, and loads the canvas — existing controls appear at their saved positions.
- **Tests:** 10 new unit tests for `editor_pos` parsing and round-trip serialization (including label quoting and fractional position rounding); extension subscription count updated. 199/199 pass. AC-15 green; no regression to AC-1…AC-11.

---

## 0.2.2 — 2026-06-18

**M10 — Virtual buttons, GPIO & LEDs** *(AC-11 green — FR-CT-7…FR-CT-14)*

- **YAML schema (C1):** `controllers.yaml` gains two new top-level sections: `buttons:` (fields `id`, `label`, `gpio_pin`, `mode` `momentary`|`toggle`, `active_level` `high`|`low`; defaults applied) and `leds:` (fields `id`, `label`, `gpio_pin`). The existing `controllers:` (pots) section is unchanged — v1 files load without modification (CR-6). YAML inline comments are now correctly stripped from unquoted scalar values.
- **Switch shim (C5/C4):** real `Switch::Init/Debounce/Pressed/RisingEdge/FallingEdge` backed by `EmulatorState::button_states[32]`. `Debounce()` samples the IPC-backed atomic button state at call time (no debounce thread); edge detection follows the effect's own call rate — matching the hardware contract.
- **Led shim (C5/C4):** `Led::Init/Set/Update` emits change-deduped `led{gpioPin,lit}` IPC on `Update()` (`lit = brightness>0 XOR invert`). `DaisySeed::SetLed(bool)` routes to the declared onboard LED (pin 23).
- **IPC protocol (C4):** inbound `button{gpioPin,pressed}` and `buttonSnapshot{array}` drive the button state table; outbound `led{gpioPin,lit}` reports LED state changes.
- **Scope panel (C2):** a `Buttons:` row renders one control per declared button — momentary (held) posts press/release on mousedown/mouseup; toggle latches on click. A `LEDs:` row shows a lit/unlit dot indicator per declared LED, driven by incoming `led` IPC.
- **ButtonStore (C1):** toggle button state persists across re-deploys via `workspaceState`; momentary buttons reset to released on re-deploy (FR-CT-11).
- **Extension wiring (C1):** `loadControllerConfig()` passes buttons + LEDs to `show()`; `buttonSnapshot` is sent after deploy and debug-attach alongside the existing `potSnapshot`.
- **Example:** `examples/m10-demo/` — `button_bypass.cpp` effect (toggle mute / boost) with matching `controllers.yaml`.
- **Tests:** C++ unit suites `tests/switch-shim/` and `tests/led-shim/`; Python runtime integration `tests/runtime/test_buttons.py` (AC-11a: button press flips muted→pass-through; AC-11b: `SetLed` drives `led{pin:23}` on/off; 6/6 pass). 189 TypeScript unit tests across 13 files; all pass. AC-1…AC-10 no regression.

---

## 0.2.1 — 2026-06-18

**M9 — WAV file input** *(AC-10 green — FR-AU-6, FR-AU-7)*

- **WAV reader (C4):** new self-contained `wav_reader.h/cpp` — a RIFF/WAVE parser decoding 8/16/24/32-bit integer PCM and 32-bit IEEE float, mono or multi-channel, normalized to float. No new dependency (per 04 §2.3 / CR-7).
- **WAV playback into the simulated clock (C4):** `wav_fill_stereo_block()` renders interleaved-stereo blocks from the loaded file — linear resampling to the engine rate, mono→stereo duplication, and loop / one-shot handling (silence past end). The simulated loop feeds WAV into the input buffer when WAV input is active, otherwise the sine generator (unchanged).
- **IPC `wavFile` message:** `{path, loop}` dispatch in `ipc_server` loads and activates WAV input; an empty path deactivates it (runtime reverts to sine); a load failure emits a `wav_error` event. `EmulatorManager.sendWavFile()` added on the extension side.
- **Scope panel (C2):** WAV input radio enabled; `Choose WAV…` button (native open dialog driven by the extension), chosen-file label, and a loop toggle. The selection persists across re-deploys; `wav_error` surfaces a clear message in the panel.
- **Audio source mode:** sine/WAV run in simulated-clock mode (scope/regression source — no host-speaker output by design; speakers remain the realtime/live-input path from M8).
- **Tests:** new `tests/wav-reader/` C++ unit suite (parser + playback: resampling, loop-wrap, one-shot silence, mono dup); `tests/runtime/test_wav.py` integration test (AC-10 — WAV → bypass → output scope matches, with stereo L/R mapping, then reverts to sine). 155 unit tests across 12 files (9 new); all pass. 5 Python runtime integration tests pass (AC-1…AC-9 no regression). AC-10 green.

---

## 0.2.0 — 2026-06-18

**M8 — Real-time audio I/O** *(AC-9 green — FR-AU-5, FR-AU-7, FR-AU-8, FR-AU-9, NFR-11, NFR-12)*

- **CoreAudio duplex I/O (C4, macOS):** new `core_audio_device.h/cpp` wraps a AUHAL AudioUnit with explicit default-input-device selection and hardware channel count query (handles mono microphones correctly). Output render callback pulls live mic input via `AudioUnitRender`, runs the effect, and writes to host speakers.
- **Two-mode audio clock (C4):** `run_audio_engine()` now dispatches to a simulated path (v1 sleep-paced loop, unchanged) or a realtime path (CoreAudio OS-callback driven) based on `g_state.audio_mode`. Mode switches atomically without stopping the engine thread. Simulated mode (sine/WAV) and all AC-1…AC-8 tests are unaffected.
- **Mute-on-breakpoint stub (C4):** `audioMode: simulated` IPC message switches the engine to simulated mode; `audioMode: realtime` resumes. M11 will wire the DAP `stopped` event to trigger this.
- **IPC additions:** `audioMode` (simulated|realtime) and `audioDevice` (sampleRate, bufferSize) inbound messages; `xrun` and `latency` outbound messages emitted by the realtime engine.
- **CMake:** CoreAudio and AudioToolbox frameworks linked on Apple platforms; `core_audio_device.cpp` added to `RUNTIME_SRC`.
- **Extension (C1):** `EmulatorManager.sendAudioMode()` and `sendAudioDevice()` added; audio source state (`audioSource`) persisted to `workspaceState` and sent after every deploy alongside sine and potSnapshot.
- **Scope panel (C2):** audio source selector row (sine / live / WAV-stub for M9); buffer size picker (64/128/256/512 samples); live xrun counter and round-trip latency display; canvas `resize()` now called on first show (fixes blank scope regression).
- 146 unit tests across 12 test files (14 new); all pass. 4 Python runtime integration tests pass (AC-1…AC-8 no regression). AC-9 green (live mic through effect to speaker, verified manually).

---

## 0.1.7 — 2026-06-17

**M7 — Block-form callback (v1.1)** *(AC-8 green — FR-RU-2 / FR-SH-2 complete)*

- Added `block_cb` field to `EmulatorState`; implemented `DaisySeed::StartAudio(AudioHandle::AudioCallback cb)` shim overload (C5) — previously a no-op stub. Covers FR-SH-2 (block part).
- Extended `audio_engine.cpp` (C4): detects which callback type was registered, deinterleaves the canonical input buffer into per-channel arrays, dispatches the block-form callback with `const float* const*` / `float* const*` views, then re-interleaves the output back into the canonical buffer. NaN/clip scan, scope tap, soft-paced clock, and sine generator are unchanged (validates the 04 §4.1 one-canonical-buffer assumption). Covers FR-RU-2 (block part).
- Scope IPC JSON extended with `out_r` (right-channel output) — additive, backward-compatible. Enables block-form effects that write to channel 1 (e.g. `inout`) to be verified via the IPC stream.
- Added `tests/runtime/test_inout.py`: builds `inout` (block-form example), verifies block callback dispatches, left-channel output is silent, right-channel output (`out_r`) tracks ADC0 (volume pot). AC-8 green.
- Updated `tests/runtime/build_and_test.sh`: adds inout to the test suite (4/4 pass including bypass, determinism, Osc). No regression to the interleaved corpus.

---

## 0.1.6 — 2026-06-17

**M6 — v1 polish & release** *(AC-1…AC-7 all green — v1.0 complete)*

- Added `LICENSES.md`: tracks libDaisy (MIT), DaisySP (MIT), and lldb-dap (Apache 2.0 with LLVM exceptions); notes that neither libDaisy/DaisySP nor lldb-dap are bundled in the extension. Covers NFR-10.
- Updated `src/webview/scope-panel.ts`: added sine frequency (20–20 000 Hz, default 440 Hz) and amplitude (0–1, default 0.50 ≈ −6 dBFS) controls to the scope panel; wired webview `sine` messages to `manager.sendSine()`; added `SineChangeHandler` callback; added "xruns: n/a" to the runtime status text; added a getting-started state (workflow steps shown before first deploy) and replaced the canvas with instructions until the first `status` IPC message arrives. Covers FR-AU-2, FR-RU-5, NFR-9.
- Updated `src/extension.ts`: loads and persists sine state (`ds-ide.sine`) via `workspaceState`; passes initial sine params to `scopePanel.show()` on deploy; sends `sendSine()` after every deploy (including debug deploy). Covers FR-AU-2, FR-CF-1.
- Updated `src/commands/debug-deploy.ts`: accepts an optional `sendSine` callback invoked after deploy, keeping sine replay consistent across Run and Debug modes.
- Updated `package.json`: added `keybindings` for build (⌘⇧⌥B), deploy (⌘⇧⌥D), start (⌘⇧⌥R), stop (⌘⇧⌥S). Covers NFR-9.
- 132 unit tests across 12 test files; all pass. Full v1.0 AC sweep (AC-1…AC-7) confirmed green.

---

## 0.1.5 — 2026-06-17

**M5 — Debug (breakpoints)**

- Added `src/debug/debug-adapter.ts`: `DaisyDebugAdapterFactory` — locates `lldb-dap` via `xcrun` first, then known Xcode/CLT candidate paths, and returns a `vscode.DebugAdapterExecutable` so VS Code can talk DAP directly to lldb. Covers C6 / FR-DB-6.
- Added `src/commands/debug-deploy.ts`: `debugDeploy()` — deploys the emulator (same flow as Run mode), replays pot snapshot, reads `childPid`, then calls `vscode.debug.startDebugging()` with a `daisy-debug / attach` config targeting the running process PID. Covers FR-DB-2.
- Updated `src/emulator/manager.ts`: added `childPid` getter exposing the running emulator's PID. Fixed a race condition where the old process's async `close` event was wiping out `this.childProcess` after a redeploy had already assigned a new child — guard now checks `this.childProcess === child` before nulling. Covers FR-DE-1/FR-DB integrity.
- Updated `src/extension.ts`: registers `DaisyDebugAdapterFactory` for the `daisy-debug` type; adds `ds-ide.debug` command (Deploy and Debug); listens to `onDidStartDebugSession` / `onDidTerminateDebugSession` to update the status bar. Covers FR-DB-1/3/4/5.
- Updated `package.json`: added `ds-ide.debug` command and `debuggers` contribution (`type: daisy-debug`, `languages: [c, cpp]`) so gutter breakpoints appear in C/C++ files. Covers FR-DB-1.
- 125 unit tests across 12 test files; all pass. AC-4 (breakpoint in callback hit; line shown; time frozen; continue/stop) closed.

---

## 0.1.4 — 2026-06-17

**M4 — Diagnostics & robustness**

- Added `src/diagnostics/build-diagnostics.ts`: `parseBuildLine()` and `applyDiagnostics()` — parse clang/gcc error/warning lines (`file:line:col: severity: message`) into `vscode.Diagnostic` entries and populate the VS Code Problems panel with clickable file:line links. Covers FR-ED-3.
- Added `src/diagnostics/non-portable.ts`: `detectNonPortableSymbol()` — scans build output for undefined-symbol linker errors (clang ld64 and GNU ld styles) and extracts the unresolved symbol name, enabling an actionable "symbol not emulated" message. Covers FR-BU-5.
- Updated `src/commands/build.ts`: `buildForEmulator()` now accepts a `DiagnosticCollection`, collects parsed diagnostics during build, applies them on success or failure, and shows the non-portable symbol message when a linker undefined-reference is detected.
- Updated `src/emulator/manager.ts`: `killExisting()` sets an `intentionalDisconnect` flag so IPC disconnect events during redeploy or dispose are suppressed; `connectIpc()` resets the flag so unexpected emulator crashes (flag is false) still propagate the `disconnect` event. Covers NFR-8 / FR-DE-2.
- Updated `src/extension.ts`: creates a `DiagnosticCollection` (passed to build) and a VS Code status bar item showing emulator state with the fidelity caveat in its tooltip; listens for `message{type:event,kind:nan|inf}` → VS Code warning notification; listens for `disconnect` → error notification without crashing the extension. Covers FR-RU-4, NFR-7, NFR-8.
- Updated `src/webview/scope-panel.ts`: audio-health events now accumulate in a `Set` and remain visible until transport stops (sticky); fidelity caveat notice ("ℹ Approx. Seed") added to the scope panel header. Covers FR-RU-4, NFR-7.
- Updated `src/__mocks__/vscode.ts`: added `DiagnosticSeverity`, `Range`, `Diagnostic`, `StatusBarAlignment`, `languages.createDiagnosticCollection`, and `window.createStatusBarItem` to the test mock.
- 107 unit tests across 10 test files; all pass. AC-5 (NaN/clip flagged), AC-6 (hardware build untouched), AC-7 (<30 s loop) closed.

---

## 0.1.3 — 2026-06-17

**M3 — Controllers (pots)**

- Added `src/controllers/controller-config.ts`: `parseControllerYaml()` — parses the project's `controllers.yaml` (id, label, adc_channel, range, taper, default); validates duplicate channels, out-of-range channel numbers, missing fields, and invalid taper values; returns valid `ControllerDef[]` plus collected error strings. Covers FR-CT-1/5.
- Added `src/controllers/pot-store.ts`: `PotStore` — persists pot channel values in `vscode.workspaceState`; `setDefaults()` seeds channels not yet stored; `getSnapshot()` returns a full channel→value map for IPC replay. Covers FR-CT-4, FR-CF.
- Updated `src/webview/scope-panel.ts`: `ScopePanel.show(defs, initialValues)` now renders a pot-slider row per `ControllerDef`; webview `pot` messages are forwarded to `manager.sendPot()` and an optional `onPotChange` callback; slider initial values come from `PotStore`. Covers FR-CT-2/3, NFR-3 ≤50 ms.
- Updated `src/emulator/manager.ts`: added `sendPotSnapshot(values)` — sends an IPC `potSnapshot` message to replay all pot values on (re-)deploy. Covers FR-DE-2.
- Updated `src/extension.ts`: `PotStore` created on activation; deploy command loads `controllers.yaml`, calls `potStore.setDefaults()`, passes defs + initial values to `scopePanel.show()`, and sends `potSnapshot` after IPC connect.
- 81 unit tests across 8 test files; all pass; TypeScript typecheck clean. AC-2 closed.

---

## 0.1.2 — 2026-06-17

**M2 — Extension run loop + scope**

- Added `src/emulator/ipc-client.ts`: `IpcClient` — EventEmitter wrapping a Node `net.Socket` UNIX-domain connection; sends JSON lines, buffers and parses incoming lines, emits typed `message`/`error`/`disconnect` events.
- Added `src/emulator/manager.ts`: `EmulatorManager` — orchestrates the full lifecycle: CMake configure + build (auto-detects effect `.cpp` and DaisySP at project root), child-process spawn/kill with socket-path parsing from stdout, IPC client connect, relay of IPC messages as EventEmitter events. Supports injectable factories for testability.
- Added `src/webview/scope-panel.ts`: `ScopePanel` — VS Code `WebviewPanel` with an inline HTML canvas that draws input (teal) and output (orange) waveforms in real time; relays `scope`, `status`, and `event` frames from the manager into the webview via `postMessage`.
- Updated `src/commands/build.ts`: `buildForEmulator` now invokes `EmulatorManager.build()` with auto-detected sources and streams output to a dedicated Output Channel.
- Updated `src/commands/deploy.ts`: `deployToEmulator` opens the scope panel and calls `EmulatorManager.deploy()`, which kills any running emulator, launches the new executable, and connects IPC.
- Updated `src/commands/transport.ts`: `startAudio`/`stopAudio` call `manager.sendTransport('start'/'stop')`.
- Updated `src/extension.ts`: creates `EmulatorManager` + `ScopePanel` on activation; wires all four commands; disposes cleanly on deactivate.
- 35 unit tests across 5 test files (ipc-client, manager, build helpers, transport commands, extension scaffold); all pass; TypeScript strict-mode typecheck clean.

---

## 0.1.1 — 2026-06-17

**M1 — Headless emulator runtime**

- Added `emulator/CMakeLists.txt`: host CMake build that compiles an effect `.cpp` + the host libDaisy shim + DaisySP + the runtime `main()` into a single native executable (`effect_emu`); `-O0 -g`; effect `main()` renamed via `-Dmain=effect_main` so the runtime controls startup; DaisySP sub-directory include paths handled automatically.
- Added shim implementations (`emulator/shim/src/`): `DaisySeed` Configure/Init/SetAudioBlockSize/AudioSampleRate/GetPin/StartAudio/PrintLine; `AdcHandle` GetFloat backed by atomic `pot_values[]` array; `System::Delay` with shutdown-flag check.
- Added emulator runtime (`emulator/runtime/`): shared `EmulatorState` (atomic pot values, transport flag, sine params, IPC send hook); audio engine thread (soft-paced interleaved block loop, sine generator, scope tap at ≈30 fps, NaN/Inf/denormal/clip scan); UNIX-domain-socket IPC server (line-delimited JSON: `config`/`transport`/`sine`/`pot`/`potSnapshot` in → `scope`/`status`/`event` out).
- Added integration tests (`tests/runtime/`): Python IPC client helper; `test_bypass` (verifies `out == in` across ≥3 scope frames); `test_osc` (verifies Osc oscillator produces non-silent output that changes with pot position); `test_determinism` (same inputs → bit-identical scope output, NFR-6). All 3 pass; M0 shim compile-tests unaffected.
- `bypass` builds, runs headless, and passes the out==in scope check. `Osc` with hardcoded pot value shows the oscillator tracking it. Determinism verified.

---

## 0.1.0 — 2026-06-17

**M0 — Foundations**

- Added VS Code extension scaffold: `package.json` manifest, TypeScript project, esbuild bundler, `activate()`/`deactivate()`, four command stubs (`ds-ide.build`, `ds-ide.deploy`, `ds-ide.start`, `ds-ide.stop`). Extension loads and commands appear in the Command Palette.
- Added host libDaisy shim API headers (`emulator/shim/include/`): `daisy_seed.h` umbrella, `AudioHandle` (interleaved v1.0 + block v1.1 callback typedefs), `DaisySeed`, `AdcChannelConfig`/`AdcHandle`, `System::Delay`, pin constants (`seed::A0`–`A11`), `Led`/`Switch` no-op stubs.
- Added compile-test script (`tests/shim-compile/run_compile_tests.sh`): verifies all four v1 examples (`bypass`, `Knob`, `Osc`, `inout`) compile cleanly against the shim headers with host clang. All 4 PASS.
- Added Milestone Registry to `docs/05_dev-plan.md` and `docs/milestones/M0.md`.
- Added `.vscode/launch.json` + `tasks.json` for F5 Extension Development Host.
- 4 vitest unit tests for extension activation pass; TypeScript strict-mode typecheck clean.
