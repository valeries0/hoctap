import { createRequire } from 'node:module';
import { test as base, expect } from '@playwright/test';

const require = createRequire(import.meta.url);
const { createFixture } = require('../../backend/tests/fixtures.js');

const NETWORK_CONSOLE_RE = /Failed to load resource|status of (400|401|403|404|409|422|429|500|502|503)|net::ERR_/i;

export function trackFixtureResponses(page, fx) {
  const pending = new Set();
  const onResponse = response => {
    if (response.status() !== 201 || response.request().method() !== 'POST') return;
    const pathname = new URL(response.url()).pathname.replace(/\/$/, '');
    if (!['/api/auth/register', '/api/admin/users', '/api/classes'].includes(pathname)) return;
    const task = response
      .json()
      .then(data => {
        if (pathname === '/api/auth/register' && data?.user?.id) {
          fx.trackUser(data.user.id);
        } else if (pathname === '/api/admin/users' && data?.id) {
          fx.trackUser(data.id);
        } else if (pathname === '/api/classes' && data?.id) {
          fx.trackClass(data.id);
        }
      })
      .catch(() => {
        // Bỏ qua nếu phản hồi không phải JSON hoặc fixture đã đóng.
      })
      .finally(() => {
        pending.delete(task);
      });
    pending.add(task);
  };
  page.on('response', onResponse);
  return async () => {
    page.off('response', onResponse);
    if (pending.size > 0) {
      await Promise.allSettled([...pending]);
    }
  };
}

export function attachErrorWatchers(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const onPageError = error => pageErrors.push(error.message || String(error));
  const onConsole = message => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);

  return {
    pageErrors,
    consoleErrors,
    detach() {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
    },
    assertClean({ allowNetworkErrors = false } = {}) {
      expect(pageErrors, `Lỗi JavaScript không bắt được: ${pageErrors.join('; ')}`).toEqual([]);
      const unexpected = allowNetworkErrors
        ? consoleErrors.filter(text => !NETWORK_CONSOLE_RE.test(text))
        : consoleErrors;
      expect(unexpected, `Lỗi console không mong muốn: ${unexpected.join('; ')}`).toEqual([]);
    },
  };
}

export async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Tràn ngang trang: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

export async function loginViaUi(page, identifier, password) {
  if (!page.url().endsWith('/dang-nhap')) {
    await page.goto('/dang-nhap');
  }
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
  await page.getByLabel(/Email hoặc mã số/i).fill(identifier);
  await page.getByLabel(/^Mật khẩu/i).fill(password);
  const response = page.waitForResponse(r => r.url().endsWith('/auth/login'));
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  if ((await response).status() === 409) {
    await page.getByRole('button', { name: 'Đăng nhập tại đây' }).click();
  }
  await expect(page).not.toHaveURL(/\/dang-nhap$/);
}

export async function logoutViaUi(page) {
  const accountMenu = page.getByRole('button', { name: 'Menu tài khoản' });
  if (await accountMenu.isVisible()) {
    await accountMenu.click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
  } else {
    await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Đăng xuất' }).click();
  }
  await expect(page).toHaveURL(/\/dang-nhap$/);
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
}

export async function navigateViaShell(page, label) {
  const menuButton = page.getByRole('button', { name: 'Mở menu điều hướng' });
  if (await menuButton.isVisible()) {
    await menuButton.click();
    await page.getByRole('dialog').getByRole('link', { name: label, exact: true }).click();
  } else {
    await page.locator('aside').getByRole('link', { name: label, exact: true }).click();
  }
}

export const test = base.extend({
  fx: async ({ page }, use) => {
    const fixture = await createFixture();
    const stopTracking = trackFixtureResponses(page, fixture);
    try {
      await use(fixture);
    } finally {
      await stopTracking();
      await fixture.cleanup();
    }
  },
});

export { expect, createFixture };
