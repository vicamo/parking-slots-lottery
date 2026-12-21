// Batch updates intentionally cannot change slot IDs or adjacency.
export function updateSlots(config, areaId, ids, changes) {
  const draft = structuredClone(config);
  const area = draft.areas.find((f) => f.id === areaId);
  if (
    !area ||
    !ids.length ||
    ids.some((id) => !area.slots.some((s) => s.id === id))
  )
    throw Error('請選擇有效車位');
  if (
    Object.hasOwn(changes, 'preference') &&
    (!Number.isInteger(changes.preference) || changes.preference < 0)
  )
    throw Error('喜好順序必須為非負整數');
  for (const slot of area.slots) {
    if (!ids.includes(slot.id)) continue;
    if (Object.hasOwn(changes, 'attributes'))
      slot.attributes = [...changes.attributes];
    if (Object.hasOwn(changes, 'preference'))
      slot.preference = changes.preference;
  }
  return draft;
}
