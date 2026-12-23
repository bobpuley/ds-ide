> **v30 complete** — archived to `docs/archived/v30/` on 2026-12-19. This file now seeds v31 planning.

> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 05 — Development Plan (v31)

> **v1 complete** — M0–M7 released (0.1.0–0.1.7), all ACs green.
> Archived: [`docs/archived/v1/`](archived/v1/).
>
> **v2 complete** — M8–M15 released (0.2.0–0.2.9), all ACs green.
> Archived: [`docs/archived/v2/`](archived/v2/).
>
> **v3 complete** — M16–M18 released (0.3.0–0.3.3), all ACs green.
> Archived: [`docs/archived/v3/`](archived/v3/).
>
> **v4 complete** — M19–M22 released (0.4.0–0.4.3), all ACs green.
> Archived: [`docs/archived/v4/`](archived/v4/).
>
> **v5 complete** — M23–M24 released (0.5.0–0.5.1), all ACs green.
> Archived: [`docs/archived/v5/`](archived/v5/).
>
> **v6 complete** — M25 released (0.6.0), all ACs green.
> Archived: [`docs/archived/v6/`](archived/v6/).
>
> **v7 complete** — M26–M27 released (0.7.0–0.8.0), all ACs green.
> Archived: [`docs/archived/v7/`](archived/v7/).
>
> **v8 complete** — M28–M30 released (0.8.2–0.8.4), all ACs green.
> Archived: [`docs/archived/v8/`](archived/v8/).
>
> **v9 complete** — M31–M33 released (0.9.0–0.9.2), all ACs green.
> Archived: [`docs/archived/v9/`](archived/v9/).
>
> **v10 complete** — M34–M35 released (0.10.0–0.11.0), all ACs green.
> Archived: [`docs/archived/v10/`](archived/v10/).
>
> **v11 complete** — M36–M37 released (0.12.0–0.12.1), all ACs green.
> Archived: [`docs/archived/v11/`](archived/v11/).
>
> **v12 complete** — M38–M40 released (0.13.0–0.13.2), all ACs green.
> Archived: [`docs/archived/v12/`](archived/v12/).
>
> **v13 complete** — M41–M42 released (0.13.3–0.13.4), all ACs green.
> Archived: [`docs/archived/v13/`](archived/v13/).
>
> **v14 complete** — M43–M47 released (0.14.0–0.14.4), all ACs green.
> Archived: [`docs/archived/v14/`](archived/v14/).
>
> **v15 complete** — M48–M50 released (0.15.0–0.15.2), all ACs green.
> Archived: [`docs/archived/v15/`](archived/v15/).
>
> **v16 complete** — M51 released (0.16.0), all ACs green.
> Archived: [`docs/archived/v16/`](archived/v16/).
>
> **v17 complete** — M52 released (0.17.0), all ACs green.
> Archived: [`docs/archived/v17/`](archived/v17/).
>
> **v18 complete** — M53–M57 released (0.17.1–0.17.5), all ACs green.
> Archived: [`docs/archived/v18/`](archived/v18/).
>
> **v19 complete** — M58–M59 released (0.17.6–0.17.7), all ACs green.
> Archived: [`docs/archived/v19/`](archived/v19/).
>
> **v20 complete** — M60–M61 released (0.18.0–0.18.1), all ACs green.
> Archived: [`docs/archived/v20/`](archived/v20/).
>
> **v21 complete** — M62–M64 released (0.19.0–0.19.2), all ACs green.
> Archived: [`docs/archived/v21/`](archived/v21/).
>
> **v22 complete** — M65–M69 released (0.20.0–0.20.4), all ACs green.
> Archived: [`docs/archived/v22/`](archived/v22/).
>
> **v23 complete** — M70–M72 released (0.21.0–0.23.0), all ACs green.
> Archived: [`docs/archived/v23/`](archived/v23/).
>
> **v24 complete** — M73–M76 released (0.24.0–0.24.3), all ACs green.
> Archived: [`docs/archived/v24/`](archived/v24/).
>
> **v25 complete** — M77–M84 released (0.25.0-win.1–0.25.0-win.8), all ACs green.
> Archived: [`docs/archived/v25/`](archived/v25/).
>
> **v26 complete** — M85–M91 released (0.24.4–0.25.0), all ACs green.
> Archived: [`docs/archived/v26/`](archived/v26/).
>
> **v27 complete** — M92 released (0.25.1), all ACs green.
> Archived: [`docs/archived/v27/`](archived/v27/).
>
> **v28 complete** — M93–M95 released (0.27.2–0.27.4), all ACs green.
> Archived: [`docs/archived/v28/`](archived/v28/).
>
> **v29 complete** — M96–M98 released (0.27.5–0.27.7), all ACs green.
> Archived: [`docs/archived/v29/`](archived/v29/).
>
> **v30 complete** — M99–M101 released (0.28.0–0.28.2), all ACs green.
> Archived: [`docs/archived/v30/`](archived/v30/).

*v31: libDaisy v9.0.0 — hardware-build bundle (M102), then emulator shim parity with v9 (M103–M106), then automated tests for the manual checklist (M107–M109). Devkit board support packages deferred.*

---

## 0. Milestone Registry

### v1 (0.1.0–0.1.7) — archived in [`docs/archived/v1/`](archived/v1/)

M0 Foundations · M1 Headless runtime · M2 Extension run loop + scope · M3 Controllers (pots) ·
M4 Diagnostics · M5 Debug (breakpoints) · M6 v1 polish · M7 Block-form callback.
Full registry in [`docs/archived/v1/05_dev-plan.md`](archived/v1/05_dev-plan.md).

### v2 (0.2.0–0.2.9) — archived in [`docs/archived/v2/`](archived/v2/)

M8 Real-time audio I/O · M9 WAV file input · M10 Virtual buttons/GPIO/LEDs · M10b Visual
controller editor · M11 Full debug · M12 Hardware build & flash · M13 Spectrum & FFT ·
M14 Session recording · M15 Scope UI refresh.
Full registry in [`docs/archived/v2/05_dev-plan.md`](archived/v2/05_dev-plan.md).

### v3 (0.3.0–0.3.3) — archived in `docs/archived/v3/`

M16 v3 polish & bug fixes · M16b Speaker output in simulated mode · M17 Controls Editor v3
(two-mode) · M18 Wiring Editor.
Full registry in [`docs/archived/v3/05_dev-plan.md`](archived/v3/05_dev-plan.md).

### v4 (0.4.0–0.4.3) — archived in `docs/archived/v4/`

M19 UX polish & command improvements · M20 Controls Editor single-mode handle UX · M21 VS Code
Run command integration · M22 Secondary sidebar panels.
Full registry in [`docs/archived/v4/05_dev-plan.md`](archived/v4/05_dev-plan.md).

### v5 (0.5.0–0.5.1) — archived in `docs/archived/v5/`

M23 Effect Project Wizard · M24 Init block code generation.
Full registry in [`docs/archived/v5/05_dev-plan.md`](archived/v5/05_dev-plan.md).

### v6 (0.6.0) — archived in `docs/archived/v6/`

M25 Emulator Runtime Safety & Code Quality — RT-thread heap/mutex/scope fixes, malloc null-check,
WAV div-by-zero guard, IPC reliability hardening, session TOCTOU fix, GPIO alias correction,
sanitizer CMake options, and low-severity quality improvements (AC-38–AC-54).
Full registry in [`docs/archived/v6/05_dev-plan.md`](archived/v6/05_dev-plan.md).

### v7 (0.7.0–0.8.0) — archived in `docs/archived/v7/`

M26 View State Initialization & Pinout Accuracy · M27 Controls Editor UI Polish & View Exclusivity.
Full registry in [`docs/archived/v7/05_dev-plan.md`](archived/v7/05_dev-plan.md).

### v8 (0.8.2–0.8.4) — archived in `docs/archived/v8/`

M28 Webview Security Hardening · M29 Extension Runtime Reliability · M30 Extension Quality Polish.
Full registry in [`docs/archived/v8/05_dev-plan.md`](archived/v8/05_dev-plan.md).

### v9 (0.9.0–0.9.2) — archived in `docs/archived/v9/`

M31 Emulator RT-thread Safety · M32 Extension & Emulator Correctness · M33 Quality Polish.
Full registry in [`docs/archived/v9/05_dev-plan.md`](archived/v9/05_dev-plan.md).

### v10 (0.10.0–0.11.0) — archived in `docs/archived/v10/`

M34 UI Polish: Independent Editors, Always-Visible Audio Settings, Panel Icons · M35 Activity Bar Split: Controls and Wiring as Independent Sidebar Views.
Full registry in [`docs/archived/v10/05_dev-plan.md`](archived/v10/05_dev-plan.md).

### v11 (0.12.0–0.12.1) — archived in `docs/archived/v11/`

M36 Emulator RT & Memory Safety Critical Fixes · M37 Extension/IPC Critical Reliability & Packaging.
Full registry in [`docs/archived/v11/05_dev-plan.md`](archived/v11/05_dev-plan.md).

### v12 (0.13.0–0.13.2) — archived in `docs/archived/v12/`

M38 Emulator Correctness & Robustness · M39 IPC & Data Validation Hardening · M40 Extension UX & Workspace Safety.
Full registry in [`docs/archived/v12/05_dev-plan.md`](archived/v12/05_dev-plan.md).

### v13 (0.13.3–0.13.4) — archived in `docs/archived/v13/`

M41 Emulator Code Quality & Hygiene · M42 Extension/Tooling Polish.
Full registry in [`docs/archived/v13/05_dev-plan.md`](archived/v13/05_dev-plan.md).

### v14 (0.14.0–0.14.4) — archived in `docs/archived/v14/`

M43 Device Registry & Protocol Foundation · M44 Cheap Trio — Toggle, RGB LED, Encoder ·
M45 MicroSD & Bus-Peripheral UI · M46 OLED Display · M47 MIDI — TRS & USB.
Full registry in [`docs/archived/v14/05_dev-plan.md`](archived/v14/05_dev-plan.md).

### v15 (0.15.0–0.15.2) — archived in `docs/archived/v15/`

M48 Controls Editor Fix & I/O Monitor UIs · M49 Controls Editor as Preview Surface (OLED Embedding) ·
M50 Persist Editor Positions for Encoder, Toggle, and RGB LED.
Full registry in [`docs/archived/v15/05_dev-plan.md`](archived/v15/05_dev-plan.md).

### v16 (0.16.0) — archived in `docs/archived/v16/`

M51 Host MIDI Bridge Native-Addon ABI Fix.
Full registry in [`docs/archived/v16/05_dev-plan.md`](archived/v16/05_dev-plan.md).

### v17 (0.17.0) — archived in `docs/archived/v17/`

M52 MIDI Program Change Typed Support.
Full registry in [`docs/archived/v17/05_dev-plan.md`](archived/v17/05_dev-plan.md).

### v18 (0.17.1–0.17.5) — archived in `docs/archived/v18/`

M53 Multi-Root Debug-Attach Fix · M54 Emulator RT & Concurrency Safety · M55 Extension Critical Fixes ·
M56 Extension Reliability & Validation Hardening · M57 Extension API, Type & Maintainability Polish.
Full registry in [`docs/archived/v18/05_dev-plan.md`](archived/v18/05_dev-plan.md).

### v19 (0.17.6–0.17.7) — archived in `docs/archived/v19/`

M58 Debug-Attach Detach Noise Fix · M59 Stale Build-Cache Self-Heal.
Full registry in [`docs/archived/v19/05_dev-plan.md`](archived/v19/05_dev-plan.md).

### v20 (0.18.0–0.18.1) — archived in `docs/archived/v20/`

M60 Wizard-Time DaisySP Provisioning · M61 Hardware Memory-Budget Alerting.
Full registry in [`docs/archived/v20/05_dev-plan.md`](archived/v20/05_dev-plan.md).

### v21 (0.19.0–0.19.2) — archived in `docs/archived/v21/`

M62 MIDI Monitor IPC Schema Fix · M63 Manual Test Tracker · M64 Functional/E2E Test Layer (Foundation).
Full registry in [`docs/archived/v21/05_dev-plan.md`](archived/v21/05_dev-plan.md).

### v22 (0.20.0–0.20.4) — archived in `docs/archived/v22/`

M65 Unified Device Model (Foundation) · M66 Unified Device Model (Drag & Drop) · M67 Stateful Transport on Native Surfaces · M68 Extension Views Follow the IDE Theme · M69 Controls Editor Devices in the Wiring-Palette Style.
Full registry in [`docs/archived/v22/05_dev-plan.md`](archived/v22/05_dev-plan.md).

### v23 (0.21.0–0.23.0) — archived in `docs/archived/v23/`

M70 Scope Instrument — Display · M71 Scope Instrument — Analysis · M72 Scope Instrument — Emulator Capture.
Full registry in [`docs/archived/v23/05_dev-plan.md`](archived/v23/05_dev-plan.md).

### v24 (0.24.0–0.24.3) — archived in `docs/archived/v24/`

M73 Reachability · M74 Editor Polish · M75 Scope Toolbar Popovers · M76 Input Generators.
Full registry in [`docs/archived/v24/05_dev-plan.md`](archived/v24/05_dev-plan.md).

### v25 (0.25.0-win.1–0.25.0-win.8) — archived in `docs/archived/v25/`

M77 Windows Build Foundations · M78 IPC Transport & Process Lifecycle · M79 Audio Backend Abstraction · M80 Windows Audio Backend & Measurement Gate · M81 Windows Toolchain, Debug & Flash Discovery · M82 Managed Windows Toolchain Download · M83 Cross-Platform MIDI Bridge & Per-Platform VSIX · M84 Windows Verification & Merge Readiness.
Full registry in [`docs/archived/v25/05_dev-plan.md`](archived/v25/05_dev-plan.md).

### v26 (0.24.4–0.25.0) — archived in `docs/archived/v26/`

M85 First-Run Experience Fixes · M86 Example Curation · M87 README Polish · M88 Licensing · M89 First-Run Polish II · M90 Marketplace Readiness · M91 First Public Preview Release.
Full registry in [`docs/archived/v26/05_dev-plan.md`](archived/v26/05_dev-plan.md).

### v27 (0.25.1) — archived in `docs/archived/v27/`

M92 AI Agent Guide.
Full registry in [`docs/archived/v27/05_dev-plan.md`](archived/v27/05_dev-plan.md).

### v28 (0.27.2–0.27.4) — archived in `docs/archived/v28/`

M93 Extension Robustness Quick Fixes · M94 Daily-Use Correctness Fixes · M95 Real-Time Concurrency Fixes.
Full registry in [`docs/archived/v28/05_dev-plan.md`](archived/v28/05_dev-plan.md).

### v29 (0.27.5–0.27.7) — archived in `docs/archived/v29/`

M96 OLED Wiring Fix · M97 Hardware Build Parity · M98 Hardware Build Out of the Box.
Full registry in [`docs/archived/v29/05_dev-plan.md`](archived/v29/05_dev-plan.md).

### v30 (0.28.0–0.28.2) — archived in `docs/archived/v30/`

M99 Wiring Editor Board View Polish · M100 Pin Popover Owner Line · M101 User-Facing Changelog.
Full registry in [`docs/archived/v30/05_dev-plan.md`](archived/v30/05_dev-plan.md).

### v31 (0.28.4–0.29.6) — planned

| ID  | Name | Status | Version | File |
|-----|------|--------|---------|------|
| M102 | libDaisy 9 Hardware Build | **released** | 0.28.4 | [Milestone_M102.md](milestones/v31/Milestone_M102.md) |
| M103 | MIDI Real-Time & Message Parity | **released** | 0.29.0 | [Milestone_M103.md](milestones/v31/Milestone_M103.md) |
| M104 | Selectable Sample Rate | **released** | 0.29.1 | [Milestone_M104.md](milestones/v31/Milestone_M104.md) |
| M105 | Board Version, Logger & DigitalControl | **released** | 0.29.2 | [Milestone_M105.md](milestones/v31/Milestone_M105.md) |
| M106 | TCA9534 I/O Expander | **released** | 0.29.3 | [Milestone_M106.md](milestones/v31/Milestone_M106.md) |
| M107 | E2E: Hardware Commands | **released** | 0.29.4 | [Milestone_M107.md](milestones/v31/Milestone_M107.md) |
| M108 | E2E: Real Emulator | **released** | 0.29.5 | [Milestone_M108.md](milestones/v31/Milestone_M108.md) |
| M109 | Tests: Clipping, Generators & Sample Rates | **in progress** | 0.29.6 | [Milestone_M109.md](milestones/v31/Milestone_M109.md) |
