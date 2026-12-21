const fields = new Set(['round', 'rank', 'user', 'plate', 'type', 'slot']);
const collator = new Intl.Collator('zh-Hant', { numeric: true });

export function sortResults(rows, field, direction = 'asc') {
  if (!fields.has(field) || !['asc', 'desc'].includes(direction))
    throw Error('無效的排序設定');
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    // Unassigned slots stay at the bottom in both directions.
    if (a[field] === null) return b[field] === null ? 0 : 1;
    if (b[field] === null) return -1;
    return (
      sign *
      (['round', 'rank'].includes(field)
        ? a[field] - b[field]
        : collator.compare(a[field], b[field]))
    );
  });
}
