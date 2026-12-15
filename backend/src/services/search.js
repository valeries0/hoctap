function fold(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function rank(query, values) {
  const q = fold(query);
  if (!q) return 0;
  const words = q.split(' ');
  return Math.min(...values.map(value => {
    const v = fold(value);
    if (v === q) return 0;
    if (v.startsWith(q)) return 1;
    if (v.includes(q)) return 2;
    return words.every(word => v.includes(word)) ? 3 : Infinity;
  }));
}

function search(items, query, fields) {
  if (!query) return items;
  return items.map(item => ({ item, score: rank(query, fields(item)) }))
    .filter(row => Number.isFinite(row.score))
    .sort((a, b) => a.score - b.score).map(row => row.item);
}

module.exports = { search };
