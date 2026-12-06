import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { wiredControlIds, registryIds } from '../../../devices/registry';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import { parseControlsConvention } from '../../../controllers/controls-convention-parser';
import { parseControllerConfig } from '../../../controllers/controller-config';
import { sdcardCodegen } from '../../../devices/codegen/sdcard';
import { midiTrsCodegen } from '../../../devices/codegen/midi-trs';

const root = path.join(__dirname, '../../../..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const GUIDE_PATH = 'ai/DAISY_IDE_AI_GUIDE.md';
const guide = read(GUIDE_PATH);
const pkg = JSON.parse(read('package.json'));

/** The code blocks of the guide, in order. */
function codeBlocks(text: string, lang: string): string[] {
  const out: string[] = [];
  const re = new RegExp('```' + lang + '\\n([\\s\\S]*?)```', 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) out.push(m[1]!);
  return out;
}

/** The README section "Working with an AI coding agent", up to the next "## " heading. */
function readmeAgentSection(readme: string): string {
  return readme.match(/^## Working with an AI coding agent[\s\S]*?(?=^## |(?![\s\S]))/m)?.[0] ?? '';
}

// FR-AIG-2: the guide states rules the code enforces elsewhere. Each test ties
// one of those statements to the code, so a change on either side fails here.
describe('AI agent guide stays true to the product (FR-AIG-2)', () => {
  it('has a line budget so an agent reads all of it', () => {
    expect(guide.split('\n').length).toBeLessThanOrEqual(250);
  });

  it('states the Daisy IDE release line and a verification date', () => {
    const [major, minor] = pkg.version.split('.');
    expect(guide).toContain(`Describes Daisy IDE ${major}.${minor}.x`);
    expect(guide).toMatch(/Last verified: \d{4}-\d{2}-\d{2}/);
  });

  it('names every convention marker the parsers use', () => {
    for (const marker of [
      '// ds-ide:controls:begin',
      '// ds-ide:controls:end',
      '// ds-ide:controls:init:begin',
      '// ds-ide:controls:init:end',
      '// ds-ide:peripherals:begin',
      '// ds-ide:peripherals:end',
    ]) {
      expect(guide, marker).toContain(marker);
    }
  });

  it('lists every wired control kind in the registry', () => {
    for (const id of wiredControlIds()) {
      expect(guide, `kind ${id}`).toContain(`\`${id}\``);
    }
    // A bus peripheral is not a control kind; the guide must not offer it as one.
    expect(registryIds().length).toBeGreaterThan(wiredControlIds().length);
  });

  it('shows a controls block the real parser accepts, with every kind it lists', () => {
    const block = codeBlocks(guide, 'cpp').find(b => b.includes('ds-ide:controls:begin'));
    expect(block).toBeDefined();
    const parsed = parseControlsConvention(block!);
    expect(parsed.missingBlock).toBe(false);
    expect(parsed.errors).toEqual([]);
    expect(parsed.controls.map(c => c.id)).toEqual(['gainPot', 'tonePot', 'muteBtn', 'statusLed']);
  });

  it('shows a controllers.yaml the real parser accepts, naming its sections and fields', () => {
    const yaml = codeBlocks(guide, 'yaml')[0]!;
    const cfg = parseControllerConfig(yaml);
    expect(cfg.errors).toEqual([]);
    expect(cfg.pots.map(p => p.id)).toEqual(['gainPot']);
    expect(cfg.buttons.map(b => b.id)).toEqual(['muteBtn']);
    expect(cfg.leds.map(l => l.id)).toEqual(['statusLed']);
    for (const word of [
      'controllers:', 'buttons:', 'leds:', 'encoders:', 'toggles:', 'rgbleds:',
      'adc_channel', 'range', 'taper', 'default', 'gpio_pin', 'mode', 'active_level', 'editor_pos',
      'linear', 'log', 'antilog', 'momentary',
    ]) {
      expect(guide, word).toContain(word);
    }
  });

  it('states the ADC channel and GPIO ranges the validators enforce', () => {
    const maxPin = Math.max(...PIN_DEFS.filter(p => p.pin !== null).map(p => p.pin as number));
    const pot = (ch: number) =>
      parseControllerConfig(`controllers:\n  - id: a\n    label: A\n    adc_channel: ${ch}\n    range: [0, 1]\n    taper: linear\n    default: 0.5\n`).errors;
    const led = (pin: number) =>
      parseControllerConfig(`leds:\n  - id: a\n    label: A\n    gpio_pin: ${pin}\n`).errors;
    expect(pot(11)).toEqual([]);
    expect(pot(12)).not.toEqual([]);
    expect(led(maxPin)).toEqual([]);
    expect(led(maxPin + 1)).not.toEqual([]);
    expect(guide).toContain('integer 0–11');
    expect(guide).toContain(`GPIO 0–${maxPin}`);
    expect(guide).toContain(`0–${maxPin}, unique`);
  });

  it('uses the same structure as the project the wizard creates', () => {
    for (const piece of [
      '#include "daisy_seed.h"'.replace('#include ', ''),
      'DaisySeed hardware;',
      'hardware.Init();',
      'hardware.StartAudio(',
      'AudioHandle::InterleavingInputBuffer',
      'AudioHandle::InputBuffer',
    ]) {
      expect(guide, piece).toContain(piece);
    }
    const wizard = read('src/commands/create-effect-project.ts');
    expect(wizard).toContain('#include "daisy_seed.h"');
    expect(wizard).toContain('DaisySeed hardware;');
    expect(wizard).toContain('hardware.StartAudio(AudioCallback);');
  });

  it('never tells the agent to use a macro the emulator build does not define', () => {
    expect(guide).not.toContain('DS_IDE_EMULATOR');
    expect(read('emulator/CMakeLists.txt')).not.toContain('DS_IDE_EMULATOR');
  });
});

// FR-DEV-46: the OLED snippet is what the extension generates by default
// (I2C1), and the guide states the pins for both buses.
describe('AI agent guide OLED wiring (FR-DEV-46)', () => {
  it('shows the I2C1 default declaration and the libDaisy-compatible init', () => {
    const cpp = codeBlocks(guide, 'cpp').join('\n');
    expect(cpp).toContain('OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
    expect(cpp).toContain('ds_ide_oled.Init(decltype(ds_ide_oled)::Config());');
    expect(cpp).toContain('#include "dev/oled_ssd130x.h"');
    expect(guide).not.toMatch(/ds_ide_oled\.Init\(\s*\)/);
  });

  it('states the OLED pins for both buses', () => {
    expect(guide).toMatch(/I2C1[^\n]*D11[^\n]*D12/);
    expect(guide).toMatch(/SPI1[^\n]*D7[^\n]*D8[^\n]*D9[^\n]*D10[^\n]*D30/);
  });
});

describe('AI agent guide ships in the package (FR-AIG-2)', () => {
  it('is not excluded by .vscodeignore', () => {
    const lines = read('.vscodeignore')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#') && !l.startsWith('!'));
    for (const line of lines) {
      expect(line === 'ai/**' || line === 'ai' || line === '**/*.md' || line === '*.md', line).toBe(false);
    }
  });

  it('is required by verify-vsix.sh', () => {
    expect(read('scripts/verify-vsix.sh')).toContain('check "ai/DAISY_IDE_AI_GUIDE.md"');
  });
});

// FR-AIG-5: the README tells humans about it.
describe('README documents the AI guide (FR-AIG-5)', () => {
  it('has a "Working with an AI coding agent" section naming the guide, the command and the agent files', () => {
    const section = readmeAgentSection(read('README.md'));
    expect(section).not.toBe('');
    expect(section).toContain('DAISY_IDE_AI_GUIDE.md');
    expect(section).toContain('Add AI Guide to Project');
    expect(section).toContain('AGENTS.md');
    expect(section).toContain('CLAUDE.md');
    expect(section).toMatch(/append/i);
  });
});

// FR-DEV-47/48/49: the guide's device table and snippets use only the
// libDaisy API, in the form the extension generates.
describe('AI agent guide uses the libDaisy API (FR-DEV-47/48/49)', () => {
  const cpp = codeBlocks(guide, 'cpp').join('\n');
  const row = (kind: string) => guide.split('\n').find(l => l.startsWith(`| \`${kind}\``)) ?? '';

  it('shows the toggle as two pins, middle terminal to GND, with no Debounce()', () => {
    expect(row('toggle')).toMatch(/\| 2 \(`pins=a,b`\)/);
    expect(row('toggle')).toMatch(/GND/);
    expect(row('toggle')).not.toContain('Debounce');
    expect(guide).not.toMatch(/Switch3[^\n]*Debounce|Debounce[^\n]*Switch3/);
    expect(cpp).toMatch(/\w+\.Init\(daisy::seed::D\d+, daisy::seed::D\d+\);/);
  });

  it('shows the RGB LED polarity argument', () => {
    expect(row('rgbled')).toMatch(/invert/);
    expect(row('rgbled')).toMatch(/common cathode/i);
    expect(cpp).toMatch(/\w+\.Init\(daisy::seed::D\d+, daisy::seed::D\d+, daisy::seed::D\d+, false\);/);
  });

  it('shows the generated SD card and MIDI TRS setup', () => {
    for (const l of [...sdcardCodegen.initLines(), ...midiTrsCodegen.initLines()]) expect(cpp, l).toContain(l);
    expect(cpp).toContain(sdcardCodegen.declLine());
    expect(cpp).toContain(midiTrsCodegen.declLine());
    expect(guide).not.toMatch(/ds_ide_(sd|fatfs|midi_trs)\.Init\(\s*\)/);
  });

  it('never calls MidiEvent::As*() through a const MidiEvent', () => {
    expect(guide).not.toMatch(/const\s+MidiEvent/);
    expect(guide).toMatch(/As\*?\(\)[^\n]*(not const|non-const)|(not const|non-const)[^\n]*As/i);
  });
});
