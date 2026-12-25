import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSlots,
  accessibleSuggestions,
  validateSlotIds,
} from '../src/annotation-slots.js';
const rect = (id, w, h) => ({
  id,
  points: [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ],
  breaks: [0, 1],
  attributes: [],
  preference: 0,
});
test('normalizes old row annotations without keeping unused facing data', () => {
  const row = { ...rect('row', 20, 10), breaks: [0, 0.5, 1], facing: 'top' };
  const p = normalizeSlots({ rows: [row] });
  assert.equal(p.rows.length, 2);
  assert.ok(p.rows.every((r) => !Object.hasOwn(r, 'facing')));
  assert.equal(row.facing, 'top');
});
test('size heuristic suggests large square bays and ignores normal bays', () => {
  const rows = [
    rect('a', 7.3, 14.6),
    rect('b', 14.6, 7.3),
    rect('c', 7.3, 14.6),
    rect('accessible', 18.3, 18),
    rect('large-normal', 14.6, 29.2),
  ];
  assert.deepEqual(accessibleSuggestions(rows), ['accessible']);
  rows.at(-2).attributes = ['無障礙'];
  assert.deepEqual(accessibleSuggestions(rows), []);
});
test('slot IDs stay stable and duplicate IDs are rejected', () => {
  const rows = [
    { ...rect('a', 7, 14), slotId: '001' },
    { ...rect('b', 7, 14), slotId: '002' },
  ];
  validateSlotIds(rows);
  assert.equal(normalizeSlots({ rows: rows.slice(1) }).rows[0].slotId, '002');
  assert.throws(() =>
    validateSlotIds([rows[0], { ...rows[1], slotId: '001' }]),
  );
});
