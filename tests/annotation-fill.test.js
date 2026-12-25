import test from 'node:test';
import assert from 'node:assert/strict';
import { fillRegion } from '../src/annotation-fill.js';
function image() {
  const w = 60,
    h = 60,
    d = new Uint8ClampedArray(w * h * 4).fill(255);
  const black = (x, y) => {
    const i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 0;
  };
  for (let x = 10; x <= 40; x++) {
    black(x, 10);
    black(x, 50);
  }
  for (let y = 10; y <= 50; y++) {
    black(10, y);
    black(40, y);
  }
  for (let y = 25; y < 30; y++) for (let x = 20; x < 25; x++) black(x, y);
  return { w, h, d, black };
}
test('closed fill ignores interior symbols when computing outer rectangle', () => {
  const { w, h, d } = image();
  const result = fillRegion(d, w, h, 15, 15);
  assert.deepEqual(result.points, [
    [11, 11],
    [40, 11],
    [40, 50],
    [11, 50],
  ]);
  assert.equal(result.mask[26 * w + 21], 0);
});
test('leaks and seeds on boundary lines are rejected', () => {
  const { w, h, d } = image();
  assert.throws(() => fillRegion(d, w, h, 10, 15), /線條/);
  assert.throws(
    () => fillRegion(new Uint8ClampedArray(w * h * 4).fill(255), w, h, 15, 15),
    /超出/,
  );
});
