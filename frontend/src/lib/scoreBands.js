// API trả về 11 ô theo phần nguyên từ 0 đến 10. Dùng cùng nhóm cho biểu đồ và hai bộ lọc.
export const SCORE_BANDS = [
  { bins: [0, 1, 2, 3], label: '0 đến dưới 4', range: '0–<4' },
  { bins: [4], label: '4 đến dưới 5', range: '4–<5' },
  { bins: [5, 6], label: '5 đến dưới 7', range: '5–<7' },
  { bins: [7], label: '7 đến dưới 8', range: '7–<8' },
  { bins: [8], label: '8 đến dưới 9', range: '8–<9' },
  { bins: [9, 10], label: '9 đến 10', range: '9–10' },
];

export function countInBand(histogram, band) {
  return band.bins.reduce((sum, bin) => sum + (histogram?.[bin] ?? 0), 0);
}

export function isInBand(score, band) {
  return Number.isFinite(score) && band.bins.includes(Math.floor(score));
}
