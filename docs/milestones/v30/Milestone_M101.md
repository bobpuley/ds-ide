# M101 — User-Facing Changelog

**Version:** 0.28.2
**Status:** planned
**Source:** feature intake 2026-12-07 — the changelog is full of requirement and milestone IDs that mean nothing to users

## Goal

Make `CHANGELOG.md` a release-notes file for end users: what each version adds or fixes, in plain language, with no requirement or milestone IDs and no team-only detail. After this milestone the whole history reads that way, a test keeps it that way, and the release-to-documentation link lives only in the dev-plan registries.

## Sprint Tasks

### [x] chore: Add the changelog rules and a guard test (FR-REL-1)

Nothing stops an internal ID from entering the changelog, and the release protocol does not say what an entry should contain.

**Affected files:** `src/test/unit/build/package-metadata.test.ts`, `CLAUDE.md`, `.github/pull_request_template.md`, `CONTRIBUTING.md`

**DoD:**
- A unit test fails when `CHANGELOG.md` contains a requirement ID (`FR-…`, `NFR-…`) or a milestone ID (`M<number>`); it is added disabled or scoped to the rewritten entries until the rewrite tasks finish, then enabled for the whole file
- The sprint-close protocol in `CLAUDE.md` says the changelog is for end users, with no internal IDs, and that the milestone link is the dev-plan registry
- The PR template's changelog line and `CONTRIBUTING.md` say the same in one sentence
- The existing "version matches the latest entry" test still passes

---

### [ ] docs: Rewrite changelog entries 0.28.0–0.25.1 for end users (FR-REL-1)

Entries cite IDs and mix in CI, test and file-path detail.

**Affected files:** `CHANGELOG.md`

**DoD:**
- Every entry from `0.28.0` down to `0.25.1` keeps its `## <version> — <date>` heading and every user-visible change, in plain language
- No `FR-`/`NFR-` ID, milestone ID or milestone name remains; team-only detail (test counts, CI jobs, internal refactors) is dropped unless it has a user-visible effect
- Reviewed by the user before the next batch

---

### [ ] docs: Rewrite changelog entries 0.25.0-win.8 – 0.17.0 for end users (FR-REL-1)

**Affected files:** `CHANGELOG.md`

**DoD:**
- Same rules and checks as the first rewrite task, for every entry from the `0.25.0-win.*` pre-releases down to `0.17.0`, including the `0.20.5` entry, whose IDs live only in git history
- Reviewed by the user before the next batch

---

### [ ] docs: Rewrite changelog entries 0.16.0 – 0.1.0 for end users (FR-REL-1)

**Affected files:** `CHANGELOG.md`

**DoD:**
- Same rules and checks as the first rewrite task, for every entry from `0.16.0` down to `0.1.0`, including the `0.8.1` entry
- The guard test covers the whole file and `npm test` passes
- `grep -nE "FR-|NFR-|\bM[0-9]+" CHANGELOG.md` returns nothing
