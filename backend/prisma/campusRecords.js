const { createHash } = require('node:crypto');

function sample(key) {
  return createHash('sha256').update(key).digest().readUInt32LE() / 2 ** 32;
}

function records({ students, index, startsOn, weekday, completed, current }) {
  const sessions = [];
  const weeks = completed ? 12 : current ? 9 : 0;
  for (let i = 0; i < weeks; i++) {
    const attendances = {};
    for (const sv of students) {
      const r = sample(`${sv}|${index}|${i}|att`);
      const frequent = sample(`${sv}|${index}|ab`) < 0.08;
      attendances[sv] = r < 0.03 ? 'EXCUSED' : r < (frequent ? 0.27 : 0.08) ? 'ABSENT' : 'PRESENT';
    }
    const time = Date.parse(startsOn) + (i * 7 + weekday - 1) * 86400000;
    sessions.push({ date: new Date(time).toISOString().slice(0, 10), version: 1, attendances });
  }
  const components = weeks ? [
    { key: 'lab', name: 'Thực hành', weight: 20, position: 0 },
    { key: 'mid', name: 'Giữa kỳ', weight: 30, position: 1 },
    { key: 'end', name: 'Cuối kỳ', weight: 50, position: 2 },
  ] : [];
  const draftScores = {};
  for (const sv of weeks ? students : []) {
    const ability = 5 + 3.8 * sample(sv + '|ability') + 3 * (sample(sv + '|' + index) - 0.5);
    const absent = sessions.filter(s => s.attendances[sv] === 'ABSENT').length;
    function grade(k, spread) {
      const delta = sample(`${sv}|${index}|${k}`) * 2 - 1;
      const g = ability + delta * spread - (k === 'lab' ? 0.8 * absent : 0);
      return Math.round(Math.max(0, Math.min(10, g)) * 10) / 10;
    }
    draftScores[sv] = { lab: grade('lab', 1.2), mid: grade('mid', 1.4), end: current ? null : grade('end', 1.6) };
  }
  return { sessions, draftScores, components };
}

module.exports = { records, sample };
