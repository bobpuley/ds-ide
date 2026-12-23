# M109 — Tests: Clipping, Generators & Sample Rates

**Version:** 0.29.6
**Status:** in progress
**Source:** feature intake 2026-12-23 — owner request (move three more manual tests to unit + e2e tests)

## Goal

Automate three more cases of the manual checklist by splitting each one: e2e tests on the real emulator check the signal, and unit tests in a simulated DOM check what the Scope panel does with it. After this milestone, the clipping case and the generator waveform case are gone from the manual checklist, and the sample-rate case is reduced to what needs ears, a WAV file or a live device.

## Sprint Tasks

### [x] test: Cover the CLIP chip and the Scope settings in a simulated DOM (FR-TEST-9)

No unit test runs the Scope webview script today: the clip latch is tested only as a class, and the FR-GEN-5 test only reads the initial HTML. Start here, since it checks Bet B7.

**Affected files:** `package.json`, `package-lock.json`, `src/test/unit/webview/scope-webview.test.ts`, `src/test/unit/webview/scope-panel.test.ts`

**DoD:**
- `happy-dom` is a dev dependency used only by the test files that ask for it; it is not in the packaged VSIX
- The test runs the real `scope-webview.ts` on the HTML produced by `ScopePanel`, with only the VS Code API and the canvas context stubbed
- A `scope` message with a full-scale sample in Out L lights the CLIP chip of Out L only; it stays lit after a quiet message, and clears on click and on Reset peaks
- A `clip` event message shows CLIP in the events strip and adds an entry to the history
- With Time, Gain, Scale and Trigger at non-default values, selecting each of the seven generators leaves all four unchanged; this replaces the HTML-only FR-GEN-5 test
- Both checks are seen to fail when the behaviour is broken on purpose (chip class not toggled; Gain reset on input change)
- Bet B7 in `02_assumptions-and-risks.md` is marked confirmed or corrected
- `npm test` passes on macOS and Windows

---

### [ ] test: Cover clipping and the remaining generator signals on the real emulator (FR-TEST-10)

**Affected files:** `src/test/e2e/real-emulator/signal-path.test.ts`, `src/test/e2e/helpers/scope-analysis.ts`, `src/test/e2e/helpers/emulator.ts`, `src/test/e2e/fixtures/real-emulator-project/effect.cpp`, `src/test/manual/manual-tests.html`

**DoD:**
- A Program Change makes the fixture's output exceed ±1: the `clip` event arrives and is posted to the Scope panel, and scope frames contain output samples above 1; after the boost is switched off no more `clip` events arrive
- Sine: a full-rate capture matches an ideal sine of the set Freq and Amp within a stated tolerance
- White noise: octave-band levels, averaged over many spectrum frames, are flat within a stated tolerance; Pink: they fall by 3 dB per octave within a stated tolerance
- Log sweep: the measured frequency rises from From to To within one sweep
- Two-tone: spectrum peaks at 60 Hz and 7 kHz within one bin; amplitude ratio 4:1 within a stated tolerance, measured on full-rate samples
- The cases "Clipping is flagged, not just inaudible" and "Input generators: waveform and spectrum of each generator" are removed from the manual checklist, after checking that FR-TEST-7/9/10 cover every point of their expected results
- The new specs pass three times in a row with `npm run test:e2e`

---

### [ ] test: Cover the 8 kHz and 192 kHz effect rates on the real emulator (FR-TEST-11)

**Affected files:** `src/test/e2e/real-emulator/sample-rate.test.ts`, `src/test/e2e/helpers/emulator.ts`, `src/test/e2e/fixtures/real-emulator-project/effect.cpp`, `src/test/manual/manual-tests.html`

**DoD:**
- Program Changes switch the fixture to 8 kHz and to 192 kHz; the `status` message and the `PrintLine` output report each rate
- At 8, 48, 96 and 192 kHz a 1 kHz sine measures 1000 ± 5 Hz on the scope, and the spectrum peak is within one bin of 1 kHz
- The suite returns to 48 kHz afterwards, and the other real-emulator specs still pass
- The manual sample-rate case keeps only listening, WAV pitch, glitches/xruns and Live mode; its step that runs the native test scripts is removed only if CI runs the same scripts, including the thread-sanitizer run
