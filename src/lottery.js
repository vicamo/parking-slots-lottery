export function validate(config, demand) {
  const errors = [],
    ids = new Set();
  const unique = (list) => new Set(list).size === list.length;
  if (!Array.isArray(config.floors) || !config.floors.length)
    throw Error('至少需要一個樓層');
  if (
    !config.vehicleTypes ||
    !Array.isArray(config.vehicleTypes['普通']) ||
    config.vehicleTypes['普通'].length
  )
    errors.push('普通車種必須對應空屬性 []');
  for (const attrs of Object.values(config.vehicleTypes || {}))
    if (
      !Array.isArray(attrs) ||
      attrs.some(
        (a) =>
          !a ||
          typeof a !== 'object' ||
          typeof a.name !== 'string' ||
          !a.name.trim() ||
          (a.emoji !== undefined && typeof a.emoji !== 'string'),
      ) ||
      !unique(attrs.map((a) => a.name))
    )
      errors.push('車種屬性必須為名稱不重複的 {name, emoji?} 陣列');
  for (const floor of config.floors) {
    if (typeof floor.id !== 'string' || !floor.id || ids.has(floor.id))
      errors.push('樓層 ID 必須為非空且不重複的字串');
    ids.add(floor.id);
    if (!Array.isArray(floor.slots) || !floor.slots.length)
      throw Error('每樓層至少需要一個車位');
    const slots = new Set();
    for (const s of floor.slots) {
      if (typeof s.id !== 'string' || !s.id || slots.has(s.id))
        errors.push(`${floor.id}: 車位 ID 重複或無效`);
      slots.add(s.id);
      if (!Number.isInteger(s.preference) || s.preference < 0)
        errors.push(`${s.id}: 喜好順序必須為非負整數`);
      if (
        !Array.isArray(s.attributes) ||
        s.attributes.some((a) => typeof a !== 'string' || !a.trim()) ||
        !unique(s.attributes)
      )
        errors.push(`${s.id}: 屬性必須為不重複名稱字串陣列`);
    }
    for (const s of floor.slots)
      for (const key of ['leftRight', 'frontBack']) {
        const links = s[key] ?? [];
        if (
          !Array.isArray(links) ||
          links.length > 2 ||
          !unique(links) ||
          links.some((id) => id === s.id || !slots.has(id))
        )
          errors.push(`${s.id}: ${key} 必須為最多兩個有效相鄰車位`);
      }
  }
  if (!Array.isArray(demand.floors)) throw Error('需求必須包含 floors 陣列');
  const seenFloors = new Set();
  for (const f of demand.floors) {
    if (!ids.has(f.id) || seenFloors.has(f.id))
      errors.push(`需求樓層無效或重複: ${f.id}`);
    seenFloors.add(f.id);
    const users = new Set();
    if (!Array.isArray(f.users)) throw Error('需求樓層必須包含 users');
    for (const u of f.users) {
      if (typeof u.id !== 'string' || !u.id || users.has(u.id))
        errors.push('使用人 ID 無效或重複');
      users.add(u.id);
      if (!Array.isArray(u.requests) || !u.requests.length)
        throw Error('每人至少一筆需求');
      for (const r of u.requests)
        if (
          typeof r.plate !== 'string' ||
          !r.plate.trim() ||
          !Object.hasOwn(
            config.vehicleTypes || {},
            r.type === undefined ? '普通' : r.type,
          )
        )
          errors.push(`${u.id}: 車牌或車種無效`);
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
}
export function randomIndex(n) {
  const limit = Math.floor(4294967296 / n) * n;
  const a = new Uint32Array(1);
  do {
    globalThis.crypto.getRandomValues(a);
  } while (a[0] >= limit);
  return a[0] % n;
}
export function shuffle(items, pick = randomIndex) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function draw(
  config,
  demand,
  { tieBreak = 'random', pick = randomIndex } = {},
) {
  validate(config, demand);
  const results = [];
  for (const floor of config.floors) {
    const users = demand.floors.find((f) => f.id === floor.id)?.users ?? [];
    const available = new Map(floor.slots.map((s) => [s.id, s]));
    const rounds = Math.max(0, ...users.map((u) => u.requests.length));
    roundsLoop: for (let round = 0; round < rounds; round++) {
      const order = shuffle(
        users.filter((u) => u.requests[round]),
        pick,
      );
      for (const [i, u] of order.entries()) {
        const request = {
            ...u.requests[round],
            type:
              u.requests[round].type === undefined
                ? '普通'
                : u.requests[round].type,
          },
          attrs = config.vehicleTypes[request.type];
        let candidates = [...available.values()].filter((s) =>
          attrs.every((a) => s.attributes.includes(a.name)),
        );
        if (!candidates.length) candidates = [...available.values()];
        candidates.sort(
          (a, b) => a.preference - b.preference || a.id.localeCompare(b.id),
        );
        if (candidates.length) {
          const best = candidates[0].preference;
          candidates = candidates.filter((s) => s.preference === best);
        }
        const slot = candidates.length
          ? candidates[tieBreak === 'random' ? pick(candidates.length) : 0]
          : null;
        if (slot) available.delete(slot.id);
        results.push({
          floor: floor.id,
          round: round + 1,
          rank: i + 1,
          user: u.id,
          ...request,
          slot: slot?.id ?? null,
        });
        if (!available.size) {
          // Preserve unmet demand without running any further allocation or draw.
          for (
            let pendingRound = round;
            pendingRound < rounds;
            pendingRound++
          ) {
            const pending =
              pendingRound === round
                ? order.slice(i + 1)
                : users.filter((user) => user.requests[pendingRound]);
            for (const user of pending) {
              const request = user.requests[pendingRound];
              results.push({
                floor: floor.id,
                round: pendingRound + 1,
                rank: pendingRound === round ? order.indexOf(user) + 1 : null,
                user: user.id,
                ...request,
                type: request.type === undefined ? '普通' : request.type,
                slot: null,
              });
            }
          }
          break roundsLoop;
        }
      }
    }
  }
  return results;
}
