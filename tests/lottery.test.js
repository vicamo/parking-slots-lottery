import test from 'node:test';
import assert from 'node:assert/strict';
import { draw, validate } from '../src/lottery.js';
const config = {
  vehicleTypes: { 普通: [], 充電: [{ name: '充電', emoji: '⚡' }] },
  areas: [
    {
      id: 'B1',
      slots: [
        { id: 'a', attributes: [], preference: 0 },
        { id: 'b', attributes: ['充電'], preference: 1 },
      ],
    },
  ],
};
test('依喜好配置、不重複車位、每輪重新排序', () => {
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '普通' },
              { plate: 'y', type: '普通' },
            ],
          },
          { id: 'v', requests: [{ plate: 'z', type: '充電' }] },
        ],
      },
    ],
  };
  const r = draw(config, d, { pick: (n) => n - 1 });
  assert.deepEqual(
    r.map((x) => x.slot),
    ['a', 'b', null],
  );
  assert.deepEqual(
    r.map((x) => x.round),
    [1, 1, 2],
  );
});
test('無匹配需求時回退剩餘車位，後輪繼續分配', () => {
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '特殊' },
              { plate: 'y', type: '普通' },
            ],
          },
        ],
      },
    ],
  };
  const c = structuredClone(config);
  c.vehicleTypes.特殊 = [{ name: '不存在' }];
  const r = draw(c, d, { pick: () => 0 });
  assert.deepEqual(
    r.map((x) => x.slot),
    ['a', 'b'],
  );
});
test('無完全涵蓋屬性的車位時回退，車位耗盡才未分配', () => {
  const c = structuredClone(config);
  c.vehicleTypes.雙重 = [{ name: '充電' }, { name: '無障礙' }];
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [
              { plate: 'x', type: '雙重' },
              { plate: 'y', type: '普通' },
              { plate: 'z', type: '普通' },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { pick: () => 0 }).map((x) => x.slot),
    ['a', 'b', null],
  );
});
test('拒絕重複 ID 與無效相鄰', () => {
  const c = structuredClone(config);
  c.areas[0].slots[0].leftRight = ['bad'];
  assert.throws(() => validate(c, { areas: [] }));
  c.areas[0].slots[0].leftRight = [];
  c.areas[0].slots[1].id = 'a';
  assert.throws(() => validate(c, { areas: [] }));
});

test('省略車種等同普通，結果包含預設車種且不修改輸入', () => {
  const demand = {
    areas: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: [{ plate: 'x' }, { plate: 'y' }, { plate: 'z' }],
          },
        ],
      },
    ],
  };
  const original = structuredClone(demand);
  const explicit = structuredClone(demand);
  for (const request of explicit.areas[0].users[0].requests)
    request.type = '普通';
  const result = draw(config, demand, { pick: () => 0 });
  assert.deepEqual(result, draw(config, explicit, { pick: () => 0 }));
  assert.deepEqual(
    result.map((r) => r.slot),
    ['a', 'b', null],
  );
  assert.ok(result.every((r) => r.type === '普通'));
  assert.deepEqual(demand, original);
});

test('預設車種仍須設定，明確的無效車種不會套用預設', () => {
  const demand = {
    areas: [{ id: 'B1', users: [{ id: 'u', requests: [{ plate: 'x' }] }] }],
  };
  const missing = structuredClone(config);
  delete missing.vehicleTypes.普通;
  assert.throws(() => validate(missing, demand), /普通車種/);
  const nonempty = structuredClone(config);
  nonempty.vehicleTypes.普通 = ['充電'];
  assert.throws(() => validate(nonempty, demand), /普通車種/);
  for (const type of ['', null, '不存在']) {
    demand.areas[0].users[0].requests[0].type = type;
    assert.throws(() => validate(config, demand), /車牌或車種無效/);
  }
});

test('屬性依名稱匹配，emoji 可省略且不影響資格', () => {
  const c = structuredClone(config);
  const d = {
    areas: [
      {
        id: 'B1',
        users: [{ id: 'u', requests: [{ plate: 'x', type: '充電' }] }],
      },
    ],
  };
  for (const attribute of [{ name: '充電' }, { name: '充電', emoji: '🔋' }]) {
    c.vehicleTypes.充電 = [attribute];
    assert.equal(draw(c, d, { pick: () => 0 })[0].slot, 'b');
  }
});

test('拒絕車種屬性的重複名稱、無效名稱與 emoji', () => {
  for (const attributes of [
    ['充電'],
    [{ name: '' }],
    [{ name: '充電', emoji: 1 }],
    [{ name: '充電' }, { name: '充電', emoji: '⚡' }],
    [null],
  ]) {
    const c = structuredClone(config);
    c.vehicleTypes.充電 = attributes;
    assert.throws(() => validate(c, { areas: [] }), /屬性/);
  }
});

test('普通依喜好順序選擇，不比較屬性數量', () => {
  const c = structuredClone(config);
  c.areas[0].slots[0].preference = 10;
  c.areas[0].slots[1].preference = 0;
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          { id: 'u', requests: [{ plate: 'ABC-001' }, { plate: 'ABC-002' }] },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { pick: () => 0 }).map((r) => r.slot),
    ['b', 'a'],
  );
});

test('符合需求優先，僅比較喜好順序，無匹配才回退且耗盡才落選', () => {
  const c = structuredClone(config);
  c.areas[0].slots = [
    { id: 'combo', attributes: ['充電', '無障礙'], preference: 0 },
    { id: 'far', attributes: ['充電'], preference: 9 },
    { id: 'near-a', attributes: ['充電'], preference: 3 },
    { id: 'near-b', attributes: ['充電'], preference: 3 },
    { id: 'wrong', attributes: [], preference: 0 },
  ];
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          {
            id: 'u',
            requests: Array.from({ length: 6 }, (_, i) => ({
              plate: `ABC-00${i}`,
              type: '充電',
            })),
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    draw(c, d, { tieBreak: 'id' }).map((r) => r.slot),
    ['combo', 'near-a', 'near-b', 'far', 'wrong', null],
  );
  assert.equal(draw(c, d, { pick: (n) => n - 1 })[1].slot, 'near-b');
});

test('車位耗盡後停止後輪抽籤，保留需求與本輪已抽順位，其他區域繼續', () => {
  const c = structuredClone(config);
  c.areas[0].slots = [c.areas[0].slots[0]];
  c.areas.push({
    id: 'B2',
    slots: [{ id: 'z', attributes: [], preference: 0 }],
  });
  const d = {
    areas: [
      {
        id: 'B1',
        users: [
          { id: 'u', requests: [{ plate: 'A' }, { plate: 'B' }] },
          { id: 'v', requests: [{ plate: 'C' }, { plate: 'D' }] },
        ],
      },
      { id: 'B2', users: [{ id: 'w', requests: [{ plate: 'E' }] }] },
    ],
  };
  let calls = 0;
  const result = draw(c, d, {
    tieBreak: 'id',
    pick: (n) => {
      calls++;
      return n - 1;
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(
    result.map((r) => r.slot),
    ['a', null, null, null, 'z'],
  );
  assert.deepEqual(
    result.map((r) => r.rank),
    [1, 2, null, null, 1],
  );
});

test('左右與前後相鄰欄位可獨立或同時省略，等同空陣列且不修改輸入', () => {
  const demand = {
    areas: [
      {
        id: 'B1',
        users: [
          { id: 'u', requests: [{ plate: 'ABC-001' }, { plate: 'ABC-002' }] },
        ],
      },
    ],
  };
  const explicit = structuredClone(config);
  for (const slot of explicit.areas[0].slots) {
    slot.leftRight = [];
    slot.frontBack = [];
  }
  const expected = draw(explicit, demand, { tieBreak: 'id' });
  for (const omitted of [
    ['leftRight'],
    ['frontBack'],
    ['leftRight', 'frontBack'],
  ]) {
    const c = structuredClone(explicit);
    for (const slot of c.areas[0].slots)
      for (const field of omitted) delete slot[field];
    const original = structuredClone(c);
    assert.doesNotThrow(() => validate(c, demand));
    assert.deepEqual(draw(c, demand, { tieBreak: 'id' }), expected);
    assert.deepEqual(c, original);
  }
});

test('提供相鄰欄位時仍驗證陣列格式、數量及參照', () => {
  for (const field of ['leftRight', 'frontBack']) {
    for (const value of [
      'b',
      {},
      ['missing'],
      ['a'],
      ['b', 'b'],
      ['b', 'b', 'b'],
    ]) {
      const c = structuredClone(config);
      c.areas[0].slots[0][field] = value;
      assert.throws(() => validate(c, { areas: [] }), new RegExp(field));
    }
  }
});

test('同一實體樓層的不同棟區域使用獨立車位與需求', () => {
  const c = {
    vehicleTypes: { 普通: [] },
    areas: ['A', 'B'].map((building) => ({
      id: `${building}-B1`,
      name: `${building} 棟 B1 區`,
      slots: [{ id: '01', attributes: [], preference: 0 }],
    })),
  };
  const d = {
    areas: c.areas.map((area) => ({
      id: area.id,
      users: [{ id: '住戶001', requests: [{ plate: `${area.id}-001` }] }],
    })),
  };
  assert.deepEqual(
    draw(c, d, { tieBreak: 'id' }).map(({ area, slot, plate }) => ({
      area,
      slot,
      plate,
    })),
    [
      { area: 'A-B1', slot: '01', plate: 'A-B1-001' },
      { area: 'B-B1', slot: '01', plate: 'B-B1-001' },
    ],
  );
});

test('區域設定使用正式隨機來源可完成抽籤', () => {
  const demand = {
    areas: [
      {
        id: 'B1',
        users: [
          { id: 'u', requests: [{ plate: 'ABC-001' }, { plate: 'ABC-002' }] },
        ],
      },
    ],
  };
  const results = draw(config, demand);
  assert.equal(results.length, 2);
  assert.deepEqual(new Set(results.map((r) => r.slot)), new Set(['a', 'b']));
  assert.ok(
    results.every((r) => r.area === 'B1' && !Object.hasOwn(r, 'floor')),
  );
});
