# Archived Doc Access Log

Track every instance where an agent consulted `docs/archived/v1/` or `docs/archived/raw/v1/`. Open entries are reviewed at the start of each new session and either closed as exceptional or backported to the appropriate root doc.

## Format

| Date | What was needed | Archived file consulted | Should have been in | Status |
|------|----------------|------------------------|---------------------|--------|
| YYYY-MM-DD | brief description | docs/archived/v1/... | docs/0X_... | open / resolved: \<outcome\> |

## Log

| 2026-06-21 | Existing FR-CE-* and FR-WE-* IDs for Controls Editor and Wiring Editor bug triage (v7 first intake after version reset) | `docs/archived/v3/03_requirements.md`, `docs/archived/v4/03_requirements.md` | `docs/03_requirements.md` | resolved: backported to docs/03_requirements.md (FR-CE-9, FR-WE-11, FR-WE-12 added) |
| 2026-08-30 | Original wording of the MIDI I/O surface requirement, for a v21 bug intake against the MIDI monitor panel (dropped `midiRx`/`midiTx` IPC messages) — v21's `03_requirements.md` is empty since v21 planning had not started | `docs/archived/v14/03_requirements.md` (FR-DEV-18) | `docs/03_requirements.md` | resolved: backported to docs/03_requirements.md (FR-DEV-18 re-added, noted as violated) |
| 2026-08-31 | Rationale for `src/midi/host-bridge.ts`'s macOS-only gate, for a user question during a Windows-portability survey — current `docs/02_assumptions-and-risks.md` is an empty v22 seed | `docs/archived/v14/02_assumptions-and-risks.md` (macOS-first MIDI bridging bet), `docs/archived/v16/02_assumptions-and-risks.md` (native addon ABI-stability gap, M51/FR-DEV-19) | `docs/02_assumptions-and-risks.md` | resolved: exceptional — per-version assumptions docs are intentionally archived on version reset; this was reading historical rationale, not filling a gap in current planning |
| 2026-11-23 | Highest used number per FR-ID family (`FR-IPC`, `FR-EMU`, `FR-RTS`, `FR-WE`, `FR-UX`, `FR-TRN`), to number v28 review-fix requirements without collisions — root `docs/03_requirements.md` is an empty v28 seed | `docs/v*/03_requirements.md` (grep of ID tokens only) | `docs/03_requirements.md` | resolved: exceptional — the ID numbering is historical; root docs are intentionally reset per version |
| 2026-12-05 | example of the requirement entry format (bold `FR-ID — title`, bracketed gap reference) for the first v29 requirement, since 03 was an empty seed | docs/archived/v28/03_requirements.md | docs/03_requirements.md | resolved: exceptional (03 now holds v29 entries in that format) |
| 2026-12-06 | Highest used FR-HW / FR-PRE number, to number the managed-libDaisy requirements without collisions | `docs/v*/03_requirements.md` (grep of ID tokens only) | `docs/03_requirements.md` | resolved: exceptional — ID numbering is historical; root docs are intentionally reset per version |
| 2026-12-19 | The intake input `libdaisy-v9-upgrade.md` itself (feature intake), which the v30 archive step had moved out of `docs/raw/` before it was intaked | `docs/archived/raw/v30/libdaisy-v9-upgrade.md` | `docs/01_input-ideas.md` | resolved: backported to docs/01_input-ideas.md (v31 intake) |
| 2026-12-19 | Highest used FR-HW / FR-DEV / FR-MIDI number, to number the v31 libDaisy v9 requirements without collisions | `docs/archived/v*/03_requirements.md` (grep of ID tokens only) | `docs/03_requirements.md` | resolved: exceptional — ID numbering is historical; root docs are intentionally reset per version |
| 2026-12-21 | Highest used FR-TEST number, to number the e2e-improvement requirements without collisions | `docs/archived/v*/03_requirements.md` (grep of ID tokens only) | `docs/03_requirements.md` | resolved: exceptional — ID numbering is historical; root docs are intentionally reset per version |
