import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { expectMoneyPage } from './helpers/ui';

test.describe('Money Page Tabs E2E Spec', () => {
  let testEmail = '';
  let testUsername = '';
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page, baseURL }) => {
    const uniqueId = randomUUID();
    testEmail = `e2e-money-tabs-${uniqueId}@example.com`;
    testUsername = `e2e_money_tabs_${uniqueId.replace(/-/g, '_')}`;

    await registerAndLogin(page, baseURL, {
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });
  });

  test('shows Money Flow page with unified activity stream and historical data panel', async ({ page }) => {
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);

    // Verify the Unified Activity Stream section
    await expect(page.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible();

    // Verify Historical Data Panel is accessible from the header actions
    await expect(page.getByTestId('historical-data-open')).toBeVisible();
  });

  test('Historical Data Panel opens and shows net worth backfill and FX tabs', async ({ page }) => {
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);

    // Open the Historical Data Panel
    await page.getByTestId('historical-data-open').click();
    await expect(page.getByRole('heading', { name: 'Add historical data' })).toBeVisible();

    // Verify the tabs and CSV import links are present
    const netWorthTab = page.getByRole('button', { name: 'Net worth backfill' });
    const fxTab = page.getByRole('button', { name: 'Historical FX' });
    await expect(netWorthTab).toBeVisible();
    await expect(fxTab).toBeVisible();
    await expect(page.getByText('Import Net Worth CSV')).toBeVisible();

    await fxTab.click();
    await expect(page.getByText('Import FX Rates CSV')).toBeVisible();

    // Close the panel
    await page.getByRole('button', { name: 'Close' }).first().click();
    await expect(page.getByRole('heading', { name: 'Add historical data' })).not.toBeVisible();
  });

  test('Account Map shows three lanes (Liquid Cash, Brokerage Cash, Invested Portfolio)', async ({ page }) => {
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);
    await page.getByTestId('money-tab-accounts').click();

    // Verify the Account Map renders all three lanes
    await expect(page.getByRole('heading', { name: 'Liquid Cash', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Brokerage Cash', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Invested Portfolio', exact: true })).toBeVisible();
  });
});