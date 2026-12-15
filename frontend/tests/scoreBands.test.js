import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORE_BANDS, countInBand, isInBand } from '../src/lib/scoreBands.js';

test('Phổ điểm gộp đủ 11 ô của API vào sáu khoảng không trùng', () => {
  const histogram = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  assert.deepEqual(SCORE_BANDS.map(band => countInBand(histogram, band)), [10, 5, 13, 8, 9, 21]);
  assert.deepEqual(SCORE_BANDS.flatMap(band => band.bins), [...histogram.keys()]);
});

test('Bộ lọc từng sinh viên loại điểm thiếu, nhận đúng các mốc 4, 5, 7, 8, 9 và 10', () => {
  const scores = [null, 0, 3.9, 4, 4.9, 5, 6.9, 7, 7.9, 8, 8.9, 9, 9.9, 10];
  assert.deepEqual(SCORE_BANDS.map(band => scores.filter(score => isInBand(score, band))), [
    [0, 3.9], [4, 4.9], [5, 6.9], [7, 7.9], [8, 8.9], [9, 9.9, 10],
  ]);
});
