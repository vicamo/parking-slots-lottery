export function attributeSetKey(attributes) {
  return JSON.stringify([...new Set(attributes)].sort());
}

export function slotColors(floors) {
  const keys = [
    ...new Set(
      floors.flatMap((floor) =>
        floor.slots.map((slot) => attributeSetKey(slot.attributes)),
      ),
    ),
  ].sort();
  return new Map(
    keys.map((key, index) => [
      key,
      `hsl(${(index * 360) / keys.length} 55% 85%)`,
    ]),
  );
}
