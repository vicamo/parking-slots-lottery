import test from 'node:test';
import assert from 'node:assert/strict';
import { updateSlots } from '../src/slot-edit.js';
const config = {
  floors: [
    {
      id: 'B1',
      slots: [
        { id: 'a', attributes: ['充電'], preference: 0, leftRight: ['b'] },
        { id: 'b', attributes: [], preference: 1, leftRight: ['a'] },
        { id: 'c', attributes: ['重機'], preference: 2, leftRight: [] },
      ],
    },
  ],
};
test('批次修改僅影響選取車位的允許欄位，保留原始資料', () => {
  const original = structuredClone(config);
  const result = updateSlots(config, 'B1', ['a', 'b'], {
    attributes: [],
    preference: 3,
    id: 'bad',
    leftRight: [],
  });
  assert.deepEqual(
    result.floors[0].slots.map((s) => s.preference),
    [3, 3, 2],
  );
  assert.deepEqual(
    result.floors[0].slots.map((s) => s.attributes),
    [[], [], ['重機']],
  );
  assert.deepEqual(
    result.floors[0].slots.map((s) => s.leftRight),
    [['b'], ['a'], []],
  );
  assert.deepEqual(
    result.floors[0].slots.map((s) => s.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(config, original);
});
test('未修改欄位保持各車位原值', () => {
  const result = updateSlots(config, 'B1', ['a', 'b'], { preference: 4 });
  assert.deepEqual(
    result.floors[0].slots.map((s) => s.attributes),
    [['充電'], [], ['重機']],
  );
  assert.deepEqual(updateSlots(config, 'B1', ['a', 'b'], {}), config);
});
test('拒絕無效選取或喜好順序', () => {
  for (const value of [-1, 1.5, NaN])
    assert.throws(() =>
      updateSlots(config, 'B1', ['a'], { preference: value }),
    );
  assert.throws(() => updateSlots(config, 'B1', ['missing'], {}));
  assert.throws(() => updateSlots(config, 'B1', [], {}));
});
