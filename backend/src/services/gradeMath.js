function toScaledInt(value, scale = 2) {
  if (value === null || value === undefined) return null;
  let raw;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    raw = Object.is(value, -0) ? '0' : String(value);
  } else if (typeof value === 'string') {
    raw = value.trim();
  } else if (typeof value === 'object' && typeof value.toString === 'function') {
    raw = value.toString().trim();
  } else {
    return null;
  }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) return null;
  const sign = match[1] === '-' ? -1 : 1;
  const intPart = match[2];
  const fracPart = (match[3] ?? '').replace(/0+$/, '');
  if (fracPart.length > scale) return null;
  const padded = fracPart.padEnd(scale, '0');
  const scaled = Number(`${intPart}${padded}`);
  if (!Number.isSafeInteger(scaled)) return null;
  return scaled === 0 ? 0 : sign * scaled;
}

function formatScaled(scaledInt) {
  const whole = Math.floor(scaledInt / 100);
  const frac = String(scaledInt % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

function decimalToNumber(value) {
  const scaled = toScaledInt(value, 2);
  return scaled === null ? null : scaled / 100;
}

function toScoreMap(scores) {
  if (scores instanceof Map) return scores;
  if (Array.isArray(scores)) {
    const map = new Map();
    for (const item of scores) {
      if (item && item.componentId !== undefined) {
        map.set(item.componentId, item.value);
      }
    }
    return map;
  }
  if (scores && typeof scores === 'object') {
    return new Map(Object.entries(scores));
  }
  return new Map();
}

function calculate(components, scores) {
  const list = Array.isArray(components) ? components : [];
  const scoreMap = toScoreMap(scores);
  const details = [];
  let weightedSum = 0;
  let missing = false;

  for (const component of list) {
    const weightScaled = toScaledInt(component.weight, 2);
    const rawValue = scoreMap.has(component.id) ? scoreMap.get(component.id) : null;
    const valueScaled = rawValue === null || rawValue === undefined ? null : toScaledInt(rawValue, 2);
    details.push({
      componentId: component.id,
      name: component.name,
      weight: weightScaled === null ? 0 : weightScaled / 100,
      value: valueScaled === null ? null : valueScaled / 100,
    });
    if (weightScaled === null || valueScaled === null) {
      missing = true;
    } else {
      weightedSum += valueScaled * weightScaled;
    }
  }

  if (list.length === 0 || missing) {
    return { details, finalScore: null, passed: null };
  }

  const finalTenths = Math.floor((weightedSum + 50000) / 100000);
  return {
    details,
    finalScore: finalTenths / 10,
    passed: finalTenths >= 50,
  };
}

function summarize(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const histogram = Array(11).fill(0);
  let completedCount = 0;
  let passedCount = 0;
  let failedCount = 0;
  let totalTenths = 0;

  for (const row of list) {
    if (row?.finalScore === null || row?.finalScore === undefined) continue;
    const scoreTenths = toScaledInt(row.finalScore, 1);
    if (scoreTenths === null) continue;
    completedCount += 1;
    totalTenths += scoreTenths;
    const isPassed = typeof row.passed === 'boolean' ? row.passed : scoreTenths >= 50;
    if (isPassed) {
      passedCount += 1;
    } else {
      failedCount += 1;
    }
    const bucket = Math.min(10, Math.max(0, Math.floor(scoreTenths / 10)));
    histogram[bucket] += 1;
  }

  const enrolledCount = list.length;
  const missingCount = enrolledCount - completedCount;
  const average = completedCount === 0
    ? null
    : Math.floor((totalTenths * 2 + completedCount) / (completedCount * 2)) / 10;
  const passRate = completedCount === 0
    ? null
    : Math.floor((passedCount * 2000 + completedCount) / (completedCount * 2)) / 10;

  return {
    enrolledCount,
    missingCount,
    completedCount,
    passedCount,
    failedCount,
    average,
    passRate,
    histogram,
  };
}

module.exports = { calculate, summarize, toScaledInt, formatScaled, decimalToNumber };
