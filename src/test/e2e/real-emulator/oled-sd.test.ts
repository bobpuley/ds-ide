import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { decodeOledFrame } from '../../../webview/oled-frame';
import type { SdEntry } from '../../../webview/sd-viewer';
import { PROGRAM, programChange, projectDir, realEmulatorSuite, waitForMessage } from '../helpers/emulator';
import { waitForPost } from '../helpers/webview-tap';

const WIDTH = 128;
const HEIGHT = 64;

/** The same picture as DrawFixedPicture() in the fixture's effect.cpp. */
function expectedPixel(x: number, y: number): boolean {
  const border = x === 0 || x === WIDTH - 1 || y === 0 || y === HEIGHT - 1;
  const block = x >= 100 && x < 110 && y >= 10 && y < 15;
  return border || x === y || block;
}

realEmulatorSuite('OLED and SD card on the real emulator (FR-TEST-8)', () => {
  test("the OLED framebuffer is the effect's drawing, pixel for pixel", async () => {
    const frame = await waitForMessage('OLED frame', (m) => m['type'] === 'oledFrame');
    const buffer = decodeOledFrame(String(frame['data']));
    assert.ok(buffer);
    assert.strictEqual(buffer.length, (WIDTH * HEIGHT) / 8);
    const wrong: string[] = [];
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        // SSD1306 layout: a byte holds 8 pixels of one column, the top one in bit 0.
        const on = ((buffer[x + Math.floor(y / 8) * WIDTH]! >> (y % 8)) & 1) === 1;
        if (on !== expectedPixel(x, y)) wrong.push(`(${x},${y})`);
      }
    }
    assert.deepStrictEqual(wrong, [], 'pixels that differ');
  });

  test('a file the effect writes appears in the SD card viewer while it runs', async () => {
    const file = path.join(projectDir(), 'sdcard', 'e2e.txt');
    // What the viewer in the Controls Editor is told to list; it asks once a second.
    const listing = (what: string, matches: (entry: SdEntry | undefined) => boolean) =>
      waitForPost(what, (m) => m.command === 'sdContents' && matches((m['entries'] as SdEntry[]).find((e) => e.name === 'e2e.txt')));

    await fs.promises.rm(file, { force: true });
    await listing('SD card listing without the file', (entry) => entry === undefined);
    try {
      programChange(PROGRAM.writeSdFile);
      await listing('SD card listing with the new file', (entry) => entry?.size === 'written by the effect\n'.length);
      assert.strictEqual(await fs.promises.readFile(file, 'utf8'), 'written by the effect\n');
    } finally {
      await fs.promises.rm(file, { force: true });
    }
  });
});
