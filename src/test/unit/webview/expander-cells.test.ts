// FR-DEV-57: the TCA9534 card's cells and its controllers.yaml position.
import { describe, it, expect } from 'vitest';
import { expanderCells, expanderCellsHtml } from '../../../webview/controls/device-widget';
import { parseControllerConfig, serializeControllerConfig } from '../../../controllers/controller-config';

describe('expander cells', () => {
  it('number the pins after the address and take the direction from the register', () => {
    const cells = expanderCells({ address: 0x21, inputs: 0x0f });
    expect(cells[0]).toEqual({ label: 'P0', gpioPin: 72, input: true });
    expect(cells[7]).toEqual({ label: 'P7', gpioPin: 79, input: false });
  });

  it('are buttons for inputs and led-message targets for outputs', () => {
    const html = expanderCellsHtml({ address: 0x20, inputs: 0x01 });
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('data-pin="64" aria-pressed="false" aria-label="P0 input"');
    expect(html.match(/vled-dot/g)).toHaveLength(7);
  });

  it('are none at an address no expander can have', () => {
    expect(expanderCells({ address: 0x50, inputs: 0xff })).toEqual([]);
  });
});

describe('expanders: section', () => {
  it('round-trips the card position', () => {
    const cfg = parseControllerConfig('expanders:\n  - id: tca9534\n    editor_pos: [210, 40]\n');
    expect(cfg.errors).toEqual([]);
    expect(cfg.expanders).toEqual([{ id: 'tca9534', pos: [210, 40] }]);
    expect(parseControllerConfig(serializeControllerConfig(cfg))).toEqual(cfg);
  });
});
