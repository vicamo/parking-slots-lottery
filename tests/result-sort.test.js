import test from 'node:test';
import assert from 'node:assert/strict';
import { sortResults } from '../src/result-sort.js';
const rows = [
  {
    round: 10,
    rank: 2,
    user: '住戶10',
    plate: 'XYZ-900',
    type: '重機',
    slot: 'A10',
  },
  {
    round: 2,
    rank: 10,
    user: '住戶2',
    plate: 'ABC-100',
    type: '充電',
    slot: null,
  },
  {
    round: 1,
    rank: 1,
    user: '住戶1',
    plate: 'DEF-500',
    type: '普通',
    slot: 'A2',
  },
];
test('輪次與順位按數值排序，所有欄位支援雙向排序', () => {
  assert.deepEqual(
    sortResults(rows, 'round').map((r) => r.round),
    [1, 2, 10],
  );
  assert.deepEqual(
    sortResults(rows, 'rank', 'desc').map((r) => r.rank),
    [10, 2, 1],
  );
  for (const field of ['user', 'plate', 'type'])
    assert.deepEqual(
      sortResults(rows, field, 'desc'),
      sortResults(rows, field).reverse(),
    );
  assert.deepEqual(
    sortResults(rows, 'user').map((r) => r.user),
    ['住戶1', '住戶2', '住戶10'],
  );
});
test('車位自然排序且未分配始終置底，不改動原始記錄', () => {
  const original = structuredClone(rows);
  assert.deepEqual(
    sortResults(rows, 'slot').map((r) => r.slot),
    ['A2', 'A10', null],
  );
  assert.deepEqual(
    sortResults(rows, 'slot', 'desc').map((r) => r.slot),
    ['A10', 'A2', null],
  );
  assert.deepEqual(rows, original);
  assert.deepEqual(
    sortResults([rows[0], { ...rows[0], plate: 'NEW-100' }], 'round').map(
      (r) => r.plate,
    ),
    ['XYZ-900', 'NEW-100'],
  );
});
