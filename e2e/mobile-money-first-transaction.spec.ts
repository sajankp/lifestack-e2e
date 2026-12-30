import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { apiV1, csrfHeaders, createSpendingAccount } from './helpers/test-helpers';

test('Money shows the first seeded Activity row above the fold on a phone', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const uniqueId = randomUUID();
  await registerAndLogin(page, baseURL, {
    email: `e2e-mobile-money-${uniqueId}@example.com`,
    username: `e2e_mobile_money_${uniqueId.replace(/-/g, '_')}`,
    password: 'Password123!',
  });
  const account = await createSpendingAccount(page, `Phone wallet ${uniqueId.slice(0, 8)}`, 'USD');
  const categoriesResponse = await page.request.get(`${apiV1()}/spending/categories`);
  expect(categoriesResponse.ok()).toBeTruthy();
  const categories = (await categoriesResponse.json()).items;
  const category = categories.find((item: { is_system: boolean }) => item.is_system);
  expect(category).toBeTruthy();
  const created = await page.request.post(`${apiV1()}/spending/transactions`, {
    headers: await csrfHeaders(page),
    data: {
      account_id: account.public_id,
      category_id: category.public_id,
      amount: '12.34',
      type: 'expense',
      occurred_at: '2026-12-30T12:00:00Z',
      description: 'Synthetic phone-first activity',
    },
  });
  expect(created.ok()).toBeTruthy();

  await page.getByTestId('nav-money-mobile-bottom').click();
  const row = page.getByText('Synthetic phone-first activity', { exact: true });
  await expect(row).toBeVisible();
  for (const viewport of [
    { width: 390, height: 844, bottomClearance: 60 },
    { width: 820, height: 900, bottomClearance: 0 },
    { width: 1440, height: 900, bottomClearance: 0 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const box = await row.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height - viewport.bottomClearance);
  }
});
