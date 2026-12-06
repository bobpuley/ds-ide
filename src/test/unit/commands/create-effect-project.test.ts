import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEffectProject } from '../../../commands/create-effect-project';
import { parseControllerConfig } from '../../../controllers/controller-config';
import { projectMakefile } from '../../../hardware/project-makefile';
import * as vscode from 'vscode';
import * as path from 'path';

// vscode is resolved via the alias in vitest.config.ts to src/__mocks__/vscode.ts.
// All exports there are vi.fn() — no vi.mock('vscode') call needed.

const showInputBox   = vscode.window.showInputBox as ReturnType<typeof vi.fn>;
const showOpenDialog = vscode.window.showOpenDialog as ReturnType<typeof vi.fn>;
const showErrorMsg   = vscode.window.showErrorMessage as ReturnType<typeof vi.fn>;
const execCmd        = vscode.commands.executeCommand as ReturnType<typeof vi.fn>;
const fsWriteFile    = vscode.workspace.fs.writeFile as ReturnType<typeof vi.fn>;
const fsCreateDir    = vscode.workspace.fs.createDirectory as ReturnType<typeof vi.fn>;
const fsStat         = vscode.workspace.fs.stat as ReturnType<typeof vi.fn>;
const fsCopy         = vscode.workspace.fs.copy as ReturnType<typeof vi.fn>;

const showQuickPick = vscode.window.showQuickPick as ReturnType<typeof vi.fn>;

const EXTENSION_PATH = '/ext';

beforeEach(() => {
  vi.clearAllMocks();
  showQuickPick.mockImplementation(async (items: { variant: string }[]) =>
    items.find((i) => i.variant === 'base'),
  );
  // Restore the default joinPath behaviour (clearAllMocks doesn't touch implementations,
  // but some tests call mockReturnValue which queues a one-shot value — reset those).
  (vscode.Uri.joinPath as ReturnType<typeof vi.fn>).mockReset();
  (vscode.Uri.joinPath as ReturnType<typeof vi.fn>).mockImplementation(
    (base: { fsPath: string }, ...parts: string[]) => {
      const joined = [base.fsPath, ...parts].join('/');
      return { fsPath: joined, toString: () => joined };
    },
  );
  // Default fs behaviour: stat throws (folder absent), write/createDir succeed.
  fsStat.mockReset();
  fsStat.mockRejectedValue(Object.assign(new Error('FileNotFound'), { code: 'FileNotFound' }));
  fsWriteFile.mockReset();
  fsWriteFile.mockResolvedValue(undefined);
  fsCreateDir.mockReset();
  fsCreateDir.mockResolvedValue(undefined);
  fsCopy.mockReset();
  fsCopy.mockResolvedValue(undefined);
  execCmd.mockReset();
  execCmd.mockResolvedValue(undefined);
});

const DEST_URI = { fsPath: '/dest', toString: () => '/dest' };

function setupHappyPath() {
  showInputBox.mockResolvedValue('myEffect');
  showOpenDialog.mockResolvedValue([DEST_URI]);
}

describe('createEffectProject', () => {
  it('scaffolds the project files, the AI guide and AGENTS.md, and opens the folder on happy path', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    expect(fsCreateDir).toHaveBeenCalledTimes(2);
    expect(fsWriteFile).toHaveBeenCalledTimes(9);

    const paths = (fsWriteFile.mock.calls as [{ fsPath: string }, unknown][]).map(c => c[0].fsPath);
    expect(paths.some(p => p.endsWith('.cpp'))).toBe(true);
    expect(paths.some(p => p.endsWith('CMakeLists.txt'))).toBe(true);
    expect(paths.some(p => p.endsWith('controllers.yaml'))).toBe(true);
    expect(paths.some(p => p.endsWith('README.md'))).toBe(true);
    expect(paths.some(p => p.endsWith('.vscode/settings.json'))).toBe(true);
    expect(paths.some(p => p.endsWith('/DAISY_IDE_AI_GUIDE.md'))).toBe(true);
    expect(paths.some(p => p.endsWith('/AGENTS.md'))).toBe(true);
    expect(paths.some(p => p.endsWith('/Makefile'))).toBe(true);
    expect(paths.some(p => p.endsWith('/.gitignore'))).toBe(true);

    expect(execCmd).toHaveBeenCalledWith(
      'vscode.openFolder',
      expect.anything(),
      { forceNewWindow: false },
    );
  });

  it('cpp file contains controls block and AudioCallback', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const cppCall = calls.find(c => c[0].fsPath.endsWith('.cpp'));
    expect(cppCall).toBeDefined();
    const content = Buffer.from(cppCall![1]).toString('utf8');
    expect(content).toContain('// ds-ide:controls:begin');
    expect(content).toContain('// ds-ide:controls:end');
    expect(content).toContain('AudioCallback');
  });

  it('cmake file contains project name', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const cmakeCall = calls.find(c => c[0].fsPath.endsWith('CMakeLists.txt'));
    expect(cmakeCall).toBeDefined();
    const content = Buffer.from(cmakeCall![1]).toString('utf8');
    expect(content).toContain('project(myEffect)');
  });

  it('writes the libDaisy-style Makefile for the effect source and a .gitignore (FR-HW-8)', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const text = (suffix: string): string => Buffer.from(calls.find(c => c[0].fsPath.endsWith(suffix))![1]).toString('utf8');
    expect(text('/myEffect/Makefile')).toBe(projectMakefile({ target: 'myEffect', source: 'myEffect.cpp' }));
    expect(text('/myEffect/.gitignore').split('\n')).toEqual(expect.arrayContaining(['.ds-ide/', 'build/']));
  });

  it('controllers.yaml uses the `controllers:` key the parser reads (FR-QA-EXT-4)', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const yamlCall = calls.find(c => c[0].fsPath.endsWith('controllers.yaml'));
    expect(yamlCall).toBeDefined();
    const content = Buffer.from(yamlCall![1]).toString('utf8');
    expect(content).toContain('controllers:');

    const parsed = parseControllerConfig(content);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.pots).toHaveLength(0);
  });

  it('adds the AI guide and an AGENTS.md that names it to a new project (FR-AIG-3)', async () => {
    setupHappyPath();
    const guideText = '# the guide\n';
    (vscode.workspace.fs.readFile as ReturnType<typeof vi.fn>).mockResolvedValue(Buffer.from(guideText));
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const text = (suffix: string) => {
      const c = calls.find(x => x[0].fsPath.endsWith(suffix));
      return c ? Buffer.from(c[1]).toString('utf8') : undefined;
    };
    expect(text('/myEffect/DAISY_IDE_AI_GUIDE.md')).toBe(guideText);
    expect(text('/myEffect/AGENTS.md')).toContain('DAISY_IDE_AI_GUIDE.md');
    expect(fsCopy).toHaveBeenCalledTimes(1); // still only the DaisySP copy
  });

  it('still creates and opens the project when the AI guide cannot be added (FR-AIG-3)', async () => {
    setupHappyPath();
    (vscode.workspace.fs.readFile as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('missing'));
    await createEffectProject(EXTENSION_PATH);

    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining('AI guide'));
    expect(execCmd).toHaveBeenCalledWith('vscode.openFolder', expect.anything(), { forceNewWindow: false });
  });

  it('aborts silently when user cancels name input', async () => {
    showInputBox.mockResolvedValue(undefined);
    await createEffectProject(EXTENSION_PATH);
    expect(fsWriteFile).not.toHaveBeenCalled();
    expect(execCmd).not.toHaveBeenCalled();
  });

  it('aborts silently when user cancels folder picker', async () => {
    showInputBox.mockResolvedValue('myEffect');
    showOpenDialog.mockResolvedValue(undefined);
    await createEffectProject(EXTENSION_PATH);
    expect(fsWriteFile).not.toHaveBeenCalled();
  });

  it('shows error when target folder already exists', async () => {
    showInputBox.mockResolvedValue('myEffect');
    showOpenDialog.mockResolvedValue([DEST_URI]);
    fsStat.mockResolvedValue({ type: 2 });

    await createEffectProject(EXTENSION_PATH);

    expect(showErrorMsg).toHaveBeenCalledWith(expect.stringContaining('already exists'));
    expect(fsWriteFile).not.toHaveBeenCalled();
  });

  it('shows a specific error and does not proceed when stat fails for a reason other than not-found (FR-EXT-23)', async () => {
    showInputBox.mockResolvedValue('myEffect');
    showOpenDialog.mockResolvedValue([DEST_URI]);
    fsStat.mockRejectedValue(Object.assign(new Error('permission denied'), { code: 'NoPermissions' }));

    await createEffectProject(EXTENSION_PATH);

    expect(showErrorMsg).toHaveBeenCalledWith(expect.stringContaining('could not check destination folder'));
    expect(fsCreateDir).not.toHaveBeenCalled();
    expect(fsWriteFile).not.toHaveBeenCalled();
  });

  it('proceeds to scaffold when stat fails with ENOENT (Node fs equivalent of FileNotFound) (FR-EXT-23)', async () => {
    showInputBox.mockResolvedValue('myEffect');
    showOpenDialog.mockResolvedValue([DEST_URI]);
    fsStat.mockRejectedValue(Object.assign(new Error('no such file'), { code: 'ENOENT' }));

    await createEffectProject(EXTENSION_PATH);

    expect(fsCreateDir).toHaveBeenCalledTimes(2);
    expect(showErrorMsg).not.toHaveBeenCalled();
  });

  it('shows an error instead of an unhandled rejection when opening the new folder fails (FR-EXT-24)', async () => {
    setupHappyPath();
    execCmd.mockRejectedValue(new Error('window busy'));

    await expect(createEffectProject(EXTENSION_PATH)).resolves.toBeUndefined();

    expect(showErrorMsg).toHaveBeenCalledWith(expect.stringContaining('failed to open the new project folder'));
  });

  it('copies the vendored DaisySP into the new project via a real copy, not a symlink (FR-PKG-3)', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    expect(fsCopy).toHaveBeenCalledTimes(1);
    const [source, target] = fsCopy.mock.calls[0] as [{ fsPath: string }, { fsPath: string }];
    // Resolved from extensionPath (not a symlink into it) — vscode.workspace.fs
    // has no symlink API, so a real fs.copy call is the only way this happens.
    expect(source.fsPath).toBe(path.join('/ext/vendor/DaisySP/Source'));
    expect(target.fsPath).toBe('/dest/myEffect/DaisySP/Source');
  });

  it('README notes that the vendored DaisySP should be committed to version control (FR-PKG-3)', async () => {
    setupHappyPath();
    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const readmeCall = calls.find(c => c[0].fsPath.endsWith('README.md'));
    expect(readmeCall).toBeDefined();
    const content = Buffer.from(readmeCall![1]).toString('utf8');
    expect(content).toMatch(/DaisySP/);
    expect(content).toMatch(/commit/i);
  });

  it('prompts for hardware variant and writes it into .vscode/settings.json (FR-HW-5d)', async () => {
    setupHappyPath();
    showQuickPick.mockImplementation(async (items: { variant: string }[]) =>
      items.find((i) => i.variant === '65mb-sdram'),
    );

    await createEffectProject(EXTENSION_PATH);

    expect(showQuickPick).toHaveBeenCalledOnce();
    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const settingsCall = calls.find(c => c[0].fsPath.endsWith('.vscode/settings.json'));
    expect(settingsCall).toBeDefined();
    const content = JSON.parse(Buffer.from(settingsCall![1]).toString('utf8')) as Record<string, unknown>;
    expect(content['ds-ide.hardwareVariant']).toBe('65mb-sdram');
  });

  it('defaults hardwareVariant to base when the prompt is dismissed (FR-HW-5d)', async () => {
    setupHappyPath();
    showQuickPick.mockResolvedValue(undefined);

    await createEffectProject(EXTENSION_PATH);

    const calls = fsWriteFile.mock.calls as [{ fsPath: string }, Uint8Array][];
    const settingsCall = calls.find(c => c[0].fsPath.endsWith('.vscode/settings.json'));
    expect(settingsCall).toBeDefined();
    const content = JSON.parse(Buffer.from(settingsCall![1]).toString('utf8')) as Record<string, unknown>;
    expect(content['ds-ide.hardwareVariant']).toBe('base');
  });

  it('shows error and does not open the folder when the DaisySP copy fails', async () => {
    setupHappyPath();
    fsCopy.mockRejectedValue(new Error('disk full'));

    await createEffectProject(EXTENSION_PATH);

    expect(showErrorMsg).toHaveBeenCalledWith(expect.stringContaining('failed to scaffold'));
    expect(execCmd).not.toHaveBeenCalled();
  });

  it('shows error when file write fails', async () => {
    showInputBox.mockResolvedValue('myEffect');
    showOpenDialog.mockResolvedValue([DEST_URI]);
    fsWriteFile.mockRejectedValue(new Error('disk full'));

    await createEffectProject(EXTENSION_PATH);

    expect(showErrorMsg).toHaveBeenCalledWith(expect.stringContaining('failed to scaffold'));
    expect(execCmd).not.toHaveBeenCalled();
  });

  describe('validateInput (inspected via showInputBox call options)', () => {
    async function getValidate(): Promise<(v: string) => string | undefined> {
      showInputBox.mockResolvedValue(undefined);
      await createEffectProject(EXTENSION_PATH);
      const opts = showInputBox.mock.calls[0]![0] as { validateInput: (v: string) => string | undefined };
      return opts.validateInput;
    }

    it('rejects empty string', async () => {
      expect(await getValidate()).toSatisfy((fn: (v: string) => unknown) => !!fn(''));
    });

    it('rejects name starting with digit', async () => {
      expect(await getValidate()).toSatisfy((fn: (v: string) => unknown) => !!fn('1bad'));
    });

    it('rejects name with spaces', async () => {
      expect(await getValidate()).toSatisfy((fn: (v: string) => unknown) => !!fn('my effect'));
    });

    it('accepts valid C++ identifier', async () => {
      expect(await getValidate()).toSatisfy((fn: (v: string) => unknown) => fn('my_Effect1') === undefined);
    });
  });
});
