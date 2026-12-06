import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// FR-HW-7: GNU make cannot take a path with spaces in `include` or `-L`, and
// VS Code's global storage on macOS is under "Application Support". So the
// libraries' real locations never reach `make`: the project gets
//
//   <project>/.ds-ide/libs/libDaisy -> managed copy, or ds-ide.libDaisyPath
//   <project>/.ds-ide/libs/DaisySP  -> managed copy
//
// (symlinks on macOS/Linux, directory junctions on Windows, which need no admin
// rights), and `make` gets the fixed relative paths in MAKE_LIB_ARGS.

export const LIBS_LINK_DIR = '.ds-ide/libs';
export const MAKE_LIB_ARGS: readonly string[] = [
  `LIBDAISY_DIR=${LIBS_LINK_DIR}/libDaisy`,
  `DAISYSP_DIR=${LIBS_LINK_DIR}/DaisySP`,
];

export interface LinkTargets {
  libDaisy: string;
  daisySp: string;
}

export interface LinkDeps {
  symlink?: (target: string, linkPath: string, type?: 'dir' | 'junction') => Promise<void>;
  platform?: NodeJS.Platform;
}

const errCode = (err: unknown): string | undefined => (err as NodeJS.ErrnoException | undefined)?.code;

// Windows reports junction targets with a \\?\ prefix and a trailing separator,
// and its paths are case-insensitive.
const normalise = (p: string, platform: NodeJS.Platform): string => {
  const n = path.resolve(p.replace(/^\\\\\?\\/, '')).replace(/[\\/]+$/, '');
  return platform === 'win32' ? n.toLowerCase() : n;
};

async function ensureLink(linkPath: string, target: string, deps: Required<LinkDeps>): Promise<void> {
  let stat: fs.Stats | undefined;
  try { stat = await fs.promises.lstat(linkPath); } catch (err) { if (errCode(err) !== 'ENOENT') throw err; }
  if (stat) {
    if (!stat.isSymbolicLink()) {
      throw new Error(`${linkPath} exists and is not a link; Daisy IDE manages that path. Move it away and build again.`);
    }
    const current = await fs.promises.readlink(linkPath);
    if (normalise(path.resolve(path.dirname(linkPath), current), deps.platform) === normalise(target, deps.platform)) return;
    await fs.promises.unlink(linkPath);
  }
  try {
    await deps.symlink(target, linkPath, deps.platform === 'win32' ? 'junction' : 'dir');
  } catch (err) {
    throw new Error(
      `Could not create the link ${linkPath} (${errCode(err) ?? (err instanceof Error ? err.message : String(err))}). ` +
      'Build for Hardware links the project to libDaisy and DaisySP; this folder\'s file system refused the link. ' +
      'Move the project to a local disk, or set ds-ide.libDaisyPath to your own libDaisy checkout.',
    );
  }
}

/** Creates or corrects `.ds-ide/libs/{libDaisy,DaisySP}`; a link already pointing at the target is kept. */
export async function ensureProjectLibsLink(projectRoot: string, targets: LinkTargets, deps: LinkDeps = {}): Promise<void> {
  const full: Required<LinkDeps> = {
    symlink: deps.symlink ?? ((t, p, type) => fs.promises.symlink(t, p, type)),
    platform: deps.platform ?? process.platform,
  };
  const dir = path.join(projectRoot, ...LIBS_LINK_DIR.split('/'));
  await fs.promises.mkdir(dir, { recursive: true });
  await ensureLink(path.join(dir, 'libDaisy'), targets.libDaisy, full);
  await ensureLink(path.join(dir, 'DaisySP'), targets.daisySp, full);
}

export type LibDaisyPathCheck = { ok: true; dir: string } | { ok: false; message: string };

/** Checks ds-ide.libDaisyPath: `~` and paths relative to the project are resolved; it must be a built checkout. */
export async function validateLibDaisyPath(setting: string, projectRoot: string): Promise<LibDaisyPathCheck> {
  const expanded = setting === '~' || setting.startsWith('~/') || setting.startsWith('~\\')
    ? path.join(os.homedir(), setting.slice(1))
    : setting;
  const dir = path.resolve(projectRoot, expanded);
  for (const rel of ['core/Makefile', 'build/libdaisy.a']) {
    try {
      await fs.promises.access(path.join(dir, ...rel.split('/')));
    } catch {
      const what = rel === 'core/Makefile' ? 'is not a libDaisy checkout' : 'is a libDaisy checkout that has not been built (run make there)';
      return {
        ok: false,
        message: `ds-ide.libDaisyPath (${dir}) ${what}: ${rel} not found. ` +
          'Fix the setting, or clear it to use Daisy IDE\'s own libDaisy.',
      };
    }
  }
  return { ok: true, dir };
}
