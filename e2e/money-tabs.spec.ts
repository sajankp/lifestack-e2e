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

    // Verify the main heading
    await expect(page.getByRole('heading', { name: 'Money Flow & Architecture' })).toBeVisible();

    // Verify the Unified Activity Stream section
    await expect(page.getByRole('heading', { name: 'Unified Activity Stream' })).toBeVisible();

    // Verify Historical Data Panel is accessible from the header actions
    await expect(page.getByTestId('historical-data-open')).toBeVisible();
  });

  test('Historical Data Panel opens and shows net worth backfill and FX tabs', async ({ page }) => {
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);

    // Open the Historical Data Panel
    await page.getByTestId('historical-data-open').click();
    await expect(page.getByRole('heading', { name: 'Add historical data' })).toBeVisible();

    // Verify the tabs are present
    await expect(page.getByText('Net worth backfill')).toBeVisible();
    await expect(page.getByText('Historical FX')).toBeVisible();

    // Verify CSV import links
    await expect(page.getByText('Import Net Worth CSV')).toBeVisible();
    await expect(page.getByText('Import FX Rates CSV')).toBeVisible();

    // Close the panel
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('heading', { name: 'Add historical data' })).not.toBeVisible();
  });

  test('Account Map shows three lanes (Spending, Investing, Portfolio)', async ({ page }) => {
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);

    // Verify the Account Map renders
    await expect(page.getByText('Spending Accounts')).toBeVisible();
    await expect(page.getByText('Investing Accounts')).toBeVisible();
    await expect(page.getByText('Portfolio')).toBeVisible();
  });
});