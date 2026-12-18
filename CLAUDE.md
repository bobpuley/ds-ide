# Daisy Seed IDE (ds-ide) — Project Context

## What this is

DS-IDE is an integrated development environment for developing, testing, and debugging Daisy Seed audio effects without requiring physical Daisy Seed hardware during the development cycle.

The core idea is to replace the slow hardware-dependent workflow (compile → deploy to Daisy Seed → connect instrument → test → modify code) with a much faster software-only workflow (compile → deploy to emulator → execute → debug → modify code).

The system consists of two primary components:

1. **IDE** — delivered as a **VS Code extension**

    * Source code editing & project management
    * Host build integration (CMake), kept separate from the project's hardware `Makefile`
    * Emulator lifecycle management
    * Debugging interface (lldb via DAP)

2. **Daisy Seed Emulator** — a **separate native process** the extension drives over IPC

    * Executes Daisy Seed applications as native desktop programs
    * Provides a host **libDaisy compatibility layer** (audio, ADC, system) — not emulated STM32 hardware
    * Simulates audio I/O: v1 = sine-generator in, scope out; v2 adds live host audio input + speaker output
    * Simulates physical controls — potentiometers (v1, shipped); buttons/GPIO (v2, planned)
    * Supports interactive testing and breakpoint debugging; v2 adds full stepping/variables

The emulator executes Daisy applications as native desktop programs through a compatibility layer that implements the Daisy APIs, rather than performing cycle-accurate STM32 hardware emulation. The goal is rapid development, easy debugging, and high developer productivity while preserving behavior that is relevant to audio-effect development.

Runtime: VS Code (Visual Studio Code). Primary OS: macOS / Apple Silicon.
Audience: developers.

Load the current progress state from [Project Progress Report](./.claude/memory/project-progress.md)

## Daisy API knowledge — query graphify first
The `daisy-seed-knowledge/` corpus (libDaisy docs + DaisyExamples) is indexed as a knowledge graph in `graphify-out/`. **Before answering any question about Daisy/libDaisy APIs, hardware behavior, or example patterns — and before reading raw files under `daisy-seed-knowledge/` — run `graphify query "<question>" --graph graphify-out/graph.json` (Bash) first.** It returns a budgeted answer and does not load the graph into context.

- **Use it when:** you need libDaisy API semantics (audio callback, ADC/`AdcChannelConfig`, GPIO, SAI/SPI, `System`), how an official example does something, or which header/class to use.
- **Don't use it for:** general C++/CMake/VS Code questions, or this project's own extension code (see below).
- Refresh after the corpus changes: `graphify ./daisy-seed-knowledge/ --update`.

## Extension code/docs knowledge — separate graph
This project's own code (`src/`, `emulator/`) and current docs (`docs/00`–`07`, `docs/milestones/`) are indexed as an **independent** knowledge graph in `graphify-out-extension/graph.json`, kept separate from the Daisy corpus graph above because the extension evolves constantly while the vendored Daisy corpus is stable. **Before answering broad architecture/cross-file questions about this project's own code, run `graphify query "<question>" --graph graphify-out-extension/graph.json` first**, rather than grepping/reading files cold.

- Built from three per-folder graphs merged together: `src/graphify-out/graph.json`, `docs/graphify-out/graph.json`, `emulator/graphify-out/graph.json` → merged via `graphify merge-graphs ... --out graphify-out-extension/graph.json`. All four are gitignored/regenerable.
- `docs/` scope excludes `docs/archived/` and `docs/raw/` (archived doc snapshots and the raw-input inbox, see Archived docs protocol below) via `docs/.graphifyignore`; `docs/milestones/v*/` IS included (it's the current milestone registry, not an archive).
- To refresh after a code/doc change: re-run the per-folder extraction for the changed folder(s) (`graphify update <folder>` for AST-only code changes, or re-run semantic extraction via subagents for doc changes) and re-run `graphify merge-graphs` to rebuild `graphify-out-extension/graph.json`.
- Community labels in this merged graph are placeholders (`Community N`) — the merge step re-clusters across all three sources and the per-folder human labels don't carry over. Use `graphify explain "<node>"` or read `GRAPH_REPORT.md`'s community node lists if a label isn't self-explanatory.

## Working rules
1. Never make implicit assumptions — ask when something is ambiguous or incomplete
2. One question at a time — never bundle more than 2 questions in a single turn
3. Simplicity first, complexity only when strictly justified
4. These are living documents — update earlier docs when later ones reveal conflicts
5. Mark uncertain content with `> ⚠️ ASSUMPTION:` blockquotes
6. When a document is updated, state explicitly what changed and why
7. Sprint-close protocol: after all sprint tasks pass automated tests, collect human-driven test feedback before merging. 
   `main` is protected by a GitHub ruleset (no direct push, no force push, no deletion, no bypass): every change reaches `main` through a pull request whose required checks are green (`unit (macos)`, `unit (windows)`, `emulator (macos)`, `emulator (windows)`, `hardware-build (macos)`).
   If green: inspect existing tags → propose next semver tag → on a `release/<semver>` branch (from the feature branch or `main`), update CHANGELOG.md (written for end users: plain language, user-visible changes only, **no `FR-`/`NFR-`/milestone IDs** — the release↔milestone link is the `Version` column of the registry in `docs/05_dev-plan.md`) **and bump `package.json` `version` to the new tag** + commit (`package-metadata.test.ts` requires `package.json` to match the top CHANGELOG entry) → run `npm test` locally → push the branch and open a PR to `main` → merge the PR once the required checks are green → pull `main` → create the annotated tag **on the merge commit** → push the tag (tags are not covered by the ruleset). Never tag before the PR is merged and green: moving a pushed tag needs a force-push. Never push to `main` directly; the push is rejected.

## Archived docs protocol
`docs/archived/v[n]/` and `docs/archived/raw/v[n]/` directories are read-only archives. All current project knowledge should be in `docs/00_`–`docs/05_`.

- **Do not read archived docs** unless the root docs genuinely lack the information needed.
- **If you do read an archived doc**, append an entry to `docs/archived-doc-access-log.md` immediately: date, what was needed, which file was consulted, which root doc should have had it, status = open.
- **At the start of every new session**, check `docs/archived-doc-access-log.md` for open entries before doing anything else. For each open entry: if it was exceptional (the root docs are fine), mark resolved: exceptional. If info was missing, backport it to the correct root doc and mark resolved: backported to \<file\>.

## Document map
| File                             | Purpose                                        | Status                                         |
|----------------------------------|------------------------------------------------|------------------------------------------------|
| docs/00_north-star.md            | Core idea, target UX, MVP definition of done   | stable across versions                         |
| docs/01_input-ideas.md           | Current version's planning input               | see the file's banner/H1 for the version       |
| docs/02_assumptions-and-risks.md | Current version's bets and risks               | see the file's banner/H1 for the version       |
| docs/03_requirements.md          | Current version's requirements                 | see the file's banner/H1 for the version       |
| docs/04_architecture.md          | Current version's architecture                 | see the file's banner/H1 for the version       |
| docs/05_dev-plan.md              | Sprint plan + Milestone Registry               | registry is the source of truth for status     |
| docs/milestones/v<N>/            | Milestone files per version                    | linked from the registry in 05                 |
| docs/archived/v[n]/              | archived docs per version (01–05, read-only)   | complete; do not edit                          |
| docs/archived/raw/v[n]/          | raw contributions per version (read-only)      | complete; do not edit                          |
| docs/06_emulator_review.md       | C/C++ emulator code review report              | generated by `/doc-creator-driver:cpp-emulator-review`   |
| docs/07_review.md                | doc audit report (ephemeral)                   | generated by `/doc-creator-driver:review`                |

## Interaction model
Claude drives. The user responds.
- Ask focused questions to extract information
- After each answer, update the relevant document silently, then continue
- Periodically summarize what has been captured and what remains open
- Never present a full document draft unprompted — build it incrementally