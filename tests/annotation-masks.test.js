import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMasks, drawLineMasks } from '../src/annotation-masks.js';
test('old annotations need no masks, invalid masks are rejected', () => {
  assert.deepEqual(validateMasks(), []);
  assert.doesNotThrow(() =>
    validateMasks([
      {
        width: 0.6,
        points: [
          [1, 2],
          [3, 4],
        ],
      },
    ]),
  );
  for (const value of [
    null,
    [{ width: 0, points: [[1, 2]] }],
    [{ width: 1, points: [[NaN, 2]] }],
  ])
    assert.throws(() => validateMasks(value));
});
test('mask uses root coordinates and restores context state', () => {
  const calls = [];
  const context = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args) =>
          calls.push([name, ...args]),
      set: () => true,
    },
  );
  drawLineMasks(
    context,
    [
      {
        width: 0.6,
        points: [
          [5, 6],
          [7, 8],
        ],
      },
    ],
    2,
    3,
    4,
  );
  assert.deepEqual(calls[1], ['setTransform', 4, 0, 0, 4, -8, -12]);
  assert.ok(calls.some((c) => c[0] === 'lineTo' && c[1] === 7));
  assert.equal(calls.at(-1)[0], 'restore');
});
