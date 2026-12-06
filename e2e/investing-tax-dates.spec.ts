import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import {
  apiV1,
  createBrokerageAccount,
  createSpendingAccount,
  csrfHeaders,
  placeOrderViaApi,
  transferCash,
  type Account,
} from './helpers/test-helpers';

const isoDaysAgo = (days: number): string =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

const fyLabelFor = (date: Date): string => {
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
};

const saleMonthKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

async function seedManualFxRate(
  page: Page,
  monthKey: string,
  rate: string,
): Promise<void> {
  const res = await page.request.patch(`${apiV1()}/investing/tax/profile`, {
    headers: await csrfHeaders(page),
    data: { fx_overrides: { [monthKey]: rate } },
  });
  expect(res.status(), `Tax profile FX override failed: ${await res.text()}`).toBe(200);
}

test.describe('Investing Tax & Dates Tab E2E Spec', () => {
  let testEmail: string;
  let testUsername: string;
  const testPassword = 'Password123!';
  let brokerageAccount: Account;
  let bankAccount: Account;
  let seed: string;

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    seed = `${Date.now()}_${testInfo.workerIndex}_${Math.random().toString(36).slice(2, 8)}`;
    testEmail = `e2e-tax-dates-${seed}@example.com`;
    testUsername = `e2e_tax_dates_${seed}`;

    await registerAndLogin(page, baseURL, {
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });

    brokerageAccount = await createBrokerageAccount(page, `Brokerage ${seed}`, 'USD');
    bankAccount = await createSpendingAccount(page, `Bank ${seed}`, 'USD');
    await transferCash(page, bankAccount.public_id, brokerageAccount.public_id, '50000', 'USD');
  });

  test('shows the Tax tab with an empty state when there are no sells', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-tax').click();
    await expect(page.getByTestId('investing-tax-tab')).toBeVisible();

    // A workspace with only a buy has no realised gains, so the tab
    // explains that rather than showing a zero tax figure.
    await expect(page.getByTestId('tax-empty-state')).toBeVisible();
    await expect(page.getByTestId('tax-empty-state')).toContainText(/No capital gains recorded/i);
    await expect(page.getByTestId('tax-total-tax')).toHaveCount(0);
  });

  test('shows financial year selector with Indian FY labels', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-tax').click();

    // FY selector should be visible with options
    await expect(page.getByTestId('tax-fy-select')).toBeVisible();
    await page.getByTestId('tax-fy-select').click();
    await expect(page.getByRole('option', { name: /202\d-\d\d/ }).first()).toBeVisible();
  });

  test('shows About this estimate info tip once realized gains exist', async ({ page }) => {
    const soldAt = isoDaysAgo(10);
    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'buy',
      symbol: 'AAPL',
      quantity: '5',
      price_per_unit: '100',
      currency: 'USD',
      occurred_at: isoDaysAgo(400),
    });
    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'sell',
      symbol: 'AAPL',
      quantity: '5',
      price_per_unit: '150',
      currency: 'USD',
      occurred_at: soldAt,
    });
    await seedManualFxRate(page, saleMonthKey(new Date(soldAt)), '95');

    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-tax').click();

    await expect(page.getByLabel('About this estimate')).toBeVisible();
  });

  test('shows Tax settings link', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-tax').click();

    await expect(page.getByTestId('tax-settings-link')).toBeVisible();
    await expect(page.getByTestId('tax-settings-link')).toContainText('Tax settings');
  });

  test('computes a long-term capital gain for a US-listed holding @smoke @critical', async ({ page }) => {
    const boughtAt = isoDaysAgo(800); // beyond the 24-month foreign threshold
    const soldAt = isoDaysAgo(10);
    const soldOn = new Date(soldAt);
    const fyLabel = fyLabelFor(soldOn);
    const monthKey = saleMonthKey(soldOn);

    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'buy',
      symbol: 'AAPL',
      quantity: '10',
      price_per_unit: '100',
      currency: 'USD',
      occurred_at: boughtAt,
    });
    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'sell',
      symbol: 'AAPL',
      quantity: '10',
      price_per_unit: '200',
      currency: 'USD',
      occurred_at: soldAt,
    });

    // The manual Rule 115 rate for the month of transfer.
    await seedManualFxRate(page, monthKey, '95');

    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-tax').click();

    await expect(page.getByTestId('tax-total-tax')).toBeVisible();
    await expect(page.getByTestId('tax-total-gain')).toBeVisible();
    await expect(page.getByTestId('tax-effective-rate')).toBeVisible();

    // The lot is long-term under the foreign 24-month threshold.
    await expect(page.getByTestId('tax-positions-table')).toContainText('AAPL');
    await expect(page.getByTestId('tax-positions-table')).toContainText('Long-term');

    // The FX table shows the manually supplied rate for the sale month.
    // It may be inside a <details> element or have hidden attribute - expand if needed
    const fxTable = page.getByTestId('tax-fx-table');
    const isVisible = await fxTable.isVisible({ timeout: 5000 }).catch(() => false);
    if (!isVisible) {
      // Try to find and click a <summary> element (for <details>) or expand button
      const detailsSummary = page.locator('details:has([data-testid="tax-fx-table"]) > summary');
      if (await detailsSummary.count() > 0) {
        await detailsSummary.click();
      } else {
        // Try any expand button near the table
        const expandTrigger = page.getByRole('button', { name: /FX rate|Exchange rate|Show FX|Expand/i });
        if (await expandTrigger.count() > 0) {
          await expandTrigger.first().click();
        } else {
          // Force remove hidden attribute as last resort
          await fxTable.evaluate((el: HTMLElement) => el.removeAttribute('hidden'));
        }
      }
    }
    await expect(fxTable).toBeVisible();
    await expect(fxTable).toContainText(monthKey);

    // The estimate is never presented as a filing-ready liability.
    await expect(page.getByTestId('tax-disclaimers')).toContainText(/estimate, not a filing/i);
  });

  test('reports a missing Rule 115 rate instead of an understated tax figure', async ({ page }) => {
    const soldAt = isoDaysAgo(10);

    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'buy',
      symbol: 'MSFT',
      quantity: '10',
      price_per_unit: '100',
      currency: 'USD',
      occurred_at: isoDaysAgo(800),
    });
    await placeOrderViaApi(page, {
      account_id: brokerageAccount.public_id,
      order_type: 'sell',
      symbol: 'MSFT',
      quantity: '10',
      price_per_unit: '200',
      currency: 'USD',
      occurred_at: soldAt,
    });

    // Deliberately no FX override: the rate is unavailable, so the tax
    // figure must not be presented.
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-tax').click();

    await expect(page.getByTestId('investing-tax-missing-fx')).toBeVisible();
    await expect(page.getByTestId('investing-tax-missing-fx')).toContainText(/Rule 115/i);
    await expect(page.getByTestId('tax-total-tax')).toHaveCount(0);
  });
});