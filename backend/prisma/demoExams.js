const { deterministicUuid } = require('./demoData');

module.exports = function demoExams(classes, enrollments, namespace) {
  const methods = ['Vấn đáp', 'Tiểu luận', 'Tự luận', 'Thực hành'];
  const slots = ['07:30', '09:45', '13:00', '15:15'];
  const rows = [];
  const used = new Set();
  const people = new Map(classes.map(c => [c.id, [c.teacherId]]));
  for (const e of enrollments) {
    if (!e.withdrawnAt) people.get(e.classId)?.push(e.studentId);
  }
  for (const [i, c] of classes.entries()) {
    const base = c.endsOn.getTime();
    const rounds = i % 7 === 0 ? 2 : 1;
    let offset = 1 + (i % (c.publishedAt ? 3 : 8));
    for (let round = 1; round <= rounds; round++) {
      const id = deterministicUuid(namespace, 'exam', c.id + ':' + round);
      const seed = parseInt(id.slice(0, 8), 16);
      const room = (100 + seed % 900) + '-A' + (1 + (seed >>> 12) % 3);
      const resources = [...people.get(c.id), room];
      let date, time, keys;
      for (let j = 0; ; j++) {
        date = new Date(base + (offset + Math.floor(j / slots.length)) * 86400000);
        time = slots[(seed + j) % slots.length];
        keys = resources.map(r => date.getTime() + ':' + time + ':' + r);
        if (keys.every(k => !used.has(k))) break;
      }
      keys.forEach(k => used.add(k));
      rows.push({ id, classId: c.id, round, date, time, method: methods[(i + round) % 4], room });
      offset = (date.getTime() - base) / 86400000 + 2;
    }
  }
  return rows;
};
