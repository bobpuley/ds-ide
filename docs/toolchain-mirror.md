# Pinned downloads: Windows toolchain and libDaisy bundle

ds-ide downloads two kinds of pinned archives on first use, both described by a
manifest in `resources/` and installed by the same verifier
(`src/toolchain/managed-toolchain.ts`): the Windows toolchain (below) and the
[libDaisy + DaisySP bundle](#libdaisy--daisysp-bundle-for-hardware-builds) for
hardware builds.

## Windows toolchain

On Windows the extension can download the toolchain it needs (clang/MinGW, CMake,
Ninja) on first use (FR-WIN-TCH-4). What it downloads is described by
[`resources/windows-toolchain.json`](../resources/windows-toolchain.json), which is
shipped in the VSIX and read at run time.

## What is pinned

| Component | Pinned | Source |
|---|---|---|
| llvm-mingw (clang, lld, lldb, `lldb-dap`) | `20261117`, LLVM 23.1.6, `ucrt-x86_64` zip | GitHub Releases of `mstorsjo/llvm-mingw` |
| CMake | `4.5.0`, `windows-x86_64` zip | GitHub Releases of `Kitware/CMake` |
| Ninja | `1.13.2`, `ninja-win.zip` | GitHub Releases of `ninja-build/ninja` |

Each entry carries the version, the upstream URL, a **mirror URL**, our own
**SHA-256** and size, the size once extracted (for the free-disk-space check), the
directory the archive extracts into (`archiveRoot`, `{version}` is substituted),
the directories to put on `PATH` (`binDirs`), the files that must exist after
extraction (`requiredFiles`), and, for llvm-mingw, the target sysroots that are
deleted after extraction (`prune`: `i686`, `aarch64`, `armv7`; the `x86_64` one is
the only one the emulator needs).

The hashes are ours, computed from the archives that were actually downloaded, not
copied from upstream: Ninja publishes no hash file, and a release asset can change
or be deleted. Upstream digests (GitHub's `digest` field, CMake's `SHA-256.txt`)
are a cross-check; at adoption time all three matched.

### What the pinned llvm-mingw archive was checked for

`llvm-mingw-20261117-ucrt-x86_64.zip` (191,082,415 bytes, 9,315 entries, one
top-level directory) was downloaded and its contents listed: it contains
`bin/clang++.exe`, `bin/clang.exe`, `bin/ld.lld.exe`, **`bin/lldb-dap.exe`** and
`bin/liblldb.dll`, plus the four target sysroots (752,994,883 bytes extracted;
536 MB after pruning three of them; longest relative path 85 characters). A
separate `lldb-dap` source is therefore not needed.

> ⚠️ ASSUMPTION: that this `lldb-dap.exe` runs standalone and reads MinGW DWARF
> correctly is not established by the listing. Debugging with the MSYS2 CLANG64
> build of the same LLVM series was verified in M81; the managed build is exercised
> in M84.

## The mirror

Upstream release assets can be deleted by their maintainers, so the downloader falls
back to a copy of each archive kept as an asset of a ds-ide GitHub release.

- Release tag: `toolchain-<toolchainVersion>` (currently `toolchain-1`) on
  `github.com/bobpuley/ds-ide`.
- Asset names are exactly the upstream file names
  (`llvm-mingw-20261117-ucrt-x86_64.zip`, `cmake-4.5.0-windows-x86_64.zip`,
  `ninja-win.zip`); the manifest's `mirrorUrl` is derived from them.
- **The assets are uploaded by hand**, by someone with write access to the
  repository; the extension never uploads anything. Until they are uploaded the
  mirror URL answers 404 and the downloader simply reports the primary failure.

## Maintaining the manifest

```bash
node scripts/update-toolchain-manifest.mjs check                  # validate the manifest
node scripts/update-toolchain-manifest.mjs hash <file>...         # SHA-256 and size of a file
node scripts/update-toolchain-manifest.mjs verify <dir>           # archives in <dir> vs the manifest
node scripts/update-toolchain-manifest.mjs adopt <name> <version> <url> <file>
```

To adopt a new version of a component:

1. Download the archive from the official source and inspect it (it must still
   contain the `requiredFiles`).
2. `adopt <name> <version> <url> <archive>` records its version, URL, SHA-256 and
   size, **bumps `toolchainVersion`** (the storage directory and the mirror release
   tag follow it) and re-derives every mirror URL.
3. Update `extractedSize` (and `archiveRoot` / `prune` if the layout changed) by
   hand, then `check`.
4. Create the `toolchain-<new version>` release and upload all three archives.
5. Run `verify <dir>` against the uploaded files.

## Licences

llvm-mingw, CMake and Ninja are downloaded by the user's machine from their own
release pages (or the ds-ide mirror), not redistributed inside the VSIX. The mirror
does redistribute them as release assets; their licences (Apache-2.0 with LLVM
exceptions, BSD-3-Clause, Apache-2.0) permit it, but the licence texts shipped
inside the archives are kept intact because the archives are mirrored unmodified.

> ⚠️ ASSUMPTION: the licence terms for redistributing the mirrored archives have not
> been reviewed beyond the above; review them before the first public release that
> ships this feature.

## libDaisy + DaisySP bundle for hardware builds

When **Build for Hardware** runs and `ds-ide.libDaisyPath` is empty, the extension
downloads one prepared archive, builds `libdaisy.a` and `libdaisysp.a` in its
global storage, and links projects to it (FR-HW-7). It is described by
[`resources/daisy-libs.json`](../resources/daisy-libs.json), in the same shape as
the Windows toolchain manifest (one component, `daisy-libs`).

### What is pinned

| Part | Pinned | Source |
|---|---|---|
| libDaisy | tag `v9.0.0` (the emulator shim's reference version), with its submodules | `electro-smith/libDaisy` |
| DaisySP | the commit of the `vendor/DaisySP` submodule | `electro-smith/DaisySP` |

The manifest's `version` names both (`libDaisy-v9.0.0+DaisySP-<commit>`), and
`toolchainVersion` is the bundle number `<n>`: it names the release tag
`daisy-libs-<n>`, the archive `daisy-libs-<n>.tar.gz` and its root directory, and
the install directory `<globalStorage>/daisy-libs/<n>/`. There is no upstream copy
of this archive, so `url` and `mirrorUrl` are the same release asset.
`extractedSize` includes both built libraries (it drives the free-space check).

### Why a prepared archive

libDaisy's GitHub tag archive does not contain its five submodules (CMSIS,
CMSIS-DSP, the STM32H7 device headers and HAL, the ST USB device library), and a
full recursive checkout is about 800 MB. The bundle keeps only what the libraries'
Makefiles use:

- libDaisy's own tracked files under `core/`, `src/`, `Drivers/`, `Middlewares/`,
  plus `Makefile`, `LICENSE`, `README.md`, `CHANGELOG.md`;
- from each submodule (googletest excluded): its licence file, every file under an
  include directory named in `Makefile` or `core/Makefile` (so user projects can
  include any HAL / CMSIS header), and every file a full libDaisy build reads
  (taken from the compiler's `.dep` files);
- DaisySP's `Makefile`, `LICENSE` and `Source/`.

Bundle 2 (libDaisy v9.0.0): 9.0 MB compressed, 68 MB extracted, 88 MB with both libraries built.

### Rebuilding and republishing

Needs git, make, tar, `arm-none-eabi-gcc` and the `vendor/DaisySP` submodule.

```bash
node scripts/make-daisy-libs-bundle.mjs --version <n> --write-manifest [--work <dir>]
```

The script clones libDaisy at the pinned tag, takes DaisySP from `vendor/DaisySP`,
prunes, writes `daisy-libs-<n>.tar.gz` into the work directory, extracts it into a
fresh directory and builds both libraries **from the archive**; it fails unless
`build/libdaisy.a` and `build/libdaisysp.a` appear. It then builds every example
and device probe against the extracted tree (`scripts/hardware-build-examples.sh`;
skip with `--skip-examples`), and records the SHA-256 and sizes in
`resources/daisy-libs.json`.

Bump `<n>` whenever the content changes (a new libDaisy tag, a new `vendor/DaisySP`
commit, a different prune rule): an installed bundle is identified by its number
and SHA-256, so a new number makes every user's next hardware build fetch the new
one, and the old directory is removed after the new install succeeds.

Publish by hand (the extension never uploads anything):

```bash
gh release create daisy-libs-<n> --prerelease --title "daisy-libs-<n>" \
  --notes "libDaisy v9.0.0 + DaisySP <commit>, pruned (docs/toolchain-mirror.md)" \
  <work>/daisy-libs-<n>.tar.gz
```

Then check the asset: download it and run
`node scripts/update-toolchain-manifest.mjs hash daisy-libs-<n>.tar.gz`; the hash
must match the manifest. Never replace the asset of a published number: users
whose download is in flight would get a checksum mismatch.

### Upstream watch

Dependabot cannot track these pins (libDaisy is a tag inside the manifest, and a
bump needs a new bundle), so `.github/workflows/daisy-libs-watch.yml` runs
`scripts/check-daisy-libs-updates.js` every Monday and on demand. It compares the
manifest's `version` with electro-smith's latest libDaisy release and latest
DaisySP release, and keeps one open issue labelled `daisy-libs-update`: it opens
it when upstream is newer, rewrites it when upstream moves again, and closes it
once the pins catch up. Commits on DaisySP's default branch that are not in a
release are listed in the issue but do not open one. Run it locally with
`node scripts/check-daisy-libs-updates.js --dry-run` (needs `gh`).

### Licences

libDaisy and DaisySP are MIT; CMSIS, CMSIS-DSP and the STM32 device headers are
Apache-2.0; the STM32H7 HAL is BSD-3-Clause; the ST USB device library is under ST's
SLA0044 (Ultimate Liberty) licence, which allows redistribution in source form for
use on ST devices. The
bundle keeps each submodule's licence file next to its sources.

> ⚠️ ASSUMPTION: the licence list above was taken from the submodules' licence
> files at adoption time (2026-12-06) and has not been reviewed beyond that,
> SLA0044's redistribution terms in particular. libDaisy itself redistributes the
> same files through its submodules.
