import { test, expect, loginViaUi, expectNoHorizontalOverflow } from './fixtures.js';

test('Giữ phiên trước hoặc chuyển sang trình duyệt mới', async ({ page, browser, fx }) => {
  await loginViaUi(page, fx.student.code, fx.student.password);
  const other = await browser.newPage({ viewport: page.viewportSize() });
  try {
    await other.goto('/dang-nhap');
    for (const choice of ['Giữ phiên trước', 'Đăng nhập tại đây']) {
      await other.getByLabel(/Email hoặc mã số/).fill(fx.student.code);
      await other.getByLabel(/^Mật khẩu/).fill(fx.student.password);
      await other.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await expect(other.getByRole('alert')).toContainText('phiên khác');
      await expectNoHorizontalOverflow(other);
      await other.getByRole('button', { name: choice }).click();
      if (choice === 'Giữ phiên trước') {
        await expect(other.getByText(/Đã giữ phiên trước/)).toBeVisible();
        await page.reload();
        await expect(page.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
      }
    }
    await expect(other.getByRole('heading', { name: 'Trang chủ', exact: true })).toBeVisible();
    await expect(page).toHaveURL(/dang-nhap$/, { timeout: 10000 });
    await expect(page.getByText(/Phiên đã hết hạn/)).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('hoctap.token'))).toBeNull();
  } finally {
    await other.close();
  }
});
