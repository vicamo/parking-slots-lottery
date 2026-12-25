import test from 'node:test';
import assert from 'node:assert/strict';
import { searchRegions, overlaps } from '../src/annotation-search.js';
test('search finds closed regions of template size and ignores background and symbols', () => {
  const w = 80,
    h = 60,
    mask = new Uint8Array(w * h).fill(1);
  for (const left of [10, 35]) {
    for (let x = left; x <= left + 12; x++) {
      mask[10 * w + x] = 0;
      mask[35 * w + x] = 0;
    }
    for (let y = 10; y <= 35; y++) {
      mask[y * w + left] = 0;
      mask[y * w + left + 12] = 0;
    }
  }
  mask[20 * w + 15] = 0;
  const boxes = searchRegions(mask, w, h, [[11, 24]]);
  assert.equal(boxes.length, 2);
  assert.deepEqual(
    searchRegions(new Uint8Array(w * h).fill(1), w, h, [[11, 24]]),
    [],
  );
  assert.ok(overlaps([10, 10, 20, 30], [10.1, 10.1, 20.1, 30.1]));
  assert.ok(!overlaps([10, 10, 20, 30], [25, 10, 35, 30]));
});
