import { test, expect } from '@playwright/test';

test('Trang kiểm tra kết nối nhận được phản hồi từ API', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Kiểm tra kết nối' })).toBeVisible();
  await expect(page.getByText('Đã kết nối')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kiểm tra cả hai' })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
