export function formatSlot(slot, vehicleTypes) {
  if (!slot) return '未分配';
  const definitions = new Map(
    Object.values(vehicleTypes)
      .flat()
      .map((attribute) => [attribute.name, attribute]),
  );
  const attributes = slot.attributes.map(
    (name) => definitions.get(name)?.emoji || name,
  );
  return `${slot.id} (${slot.preference})${attributes.length ? ` ${attributes.join(', ')}` : ''}`;
}
