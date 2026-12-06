import { describe, it, expect } from 'vitest';
import { makeSimplePeripheralCodegen } from '../../../devices/codegen/shared';

describe('makeSimplePeripheralCodegen (FR-EXT-37)', () => {
  const strategy = makeSimplePeripheralCodegen({
    declLine: '  Widget ds_ide_widget;',
    initLines: ['  ds_ide_widget.Init(ds_ide_widget_cfg);'],
  });

  it('declLine returns the fixed line unchanged', () => {
    expect(strategy.declLine()).toBe('  Widget ds_ide_widget;');
  });

  it('isDeclLine recognizes its own declLine() output', () => {
    expect(strategy.isDeclLine(strategy.declLine())).toBe(true);
  });

  it('isDeclLine tolerates incidental whitespace differences', () => {
    expect(strategy.isDeclLine('Widget   ds_ide_widget;')).toBe(true);
    expect(strategy.isDeclLine('  Widget ds_ide_widget;  ')).toBe(true);
  });

  it('isDeclLine rejects an unrelated line', () => {
    expect(strategy.isDeclLine('Switch3 tgl1;')).toBe(false);
  });

  it('initLines emits the full lines verbatim (FR-DEV-49)', () => {
    expect(strategy.initLines()).toEqual(['  ds_ide_widget.Init(ds_ide_widget_cfg);']);
  });

  it('isInitLine recognizes a line by its prefix, so a legacy argument-less line matches (FR-DEV-49)', () => {
    expect(strategy.isInitLine('  ds_ide_widget.Init();')).toBe(true);
  });

  it('isInitLine recognizes every line initLines() produces', () => {
    for (const line of strategy.initLines()) {
      expect(strategy.isInitLine(line)).toBe(true);
    }
    expect(strategy.isInitLine('  other.Init();')).toBe(false);
  });

  it('supports multiple init lines, including a statement with no call (FR-DEV-49)', () => {
    const multi = makeSimplePeripheralCodegen({
      declLine: '  A a; B b;',
      initLines: ['  A::Config a_cfg;', '  a.Init(a_cfg);', '  b.Init(B::Config());'],
    });
    expect(multi.initLines()).toEqual(['  A::Config a_cfg;', '  a.Init(a_cfg);', '  b.Init(B::Config());']);
    expect(multi.isInitLine('  A::Config a_cfg;')).toBe(true);
    expect(multi.isInitLine('  b.Init();')).toBe(true);
    expect(multi.isInitLine('  A::Config other;')).toBe(false);
  });
});
