import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import {
  apiV1,
  createBrokerageAccount,
  csrfHeaders,
} from './helpers/test-helpers';

test.describe('Investing Analytics E2E Spec', () => {
  let testEmail = '';
  let testUsername = '';
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page, baseURL }) => {
    const uniqueId = randomUUID();
    testEmail = `e2e-investing-analytics-${uniqueId}@example.com`;
    testUsername = `e2e_inv_analytics_${uniqueId.replace(/-/g, '_')}`;

    await registerAndLogin(page, baseURL, {
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });
  });

  test('renders Performance tab with performance chart, dividends trajectory, and dividends section', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    // Navigate to Performance tab
    await page.getByTestId('investing-tab-performance').click();

    // Portfolio Performance Over Time Chart
    await expect(page.getByRole('heading', { name: 'Portfolio Performance Over Time' })).toBeVisible();

    // Dividend Trajectory Card
    await expect(page.getByRole('heading', { name: 'Dividend Income Trajectory' })).toBeVisible();

    // Dividends Section
    await expect(page.getByRole('heading', { name: 'Dividends / Income (0)' })).toBeVisible();
    await expect(page.getByTestId('dividend-add-button')).toBeVisible();
  });

  test('Exposure tab shows allocation, look-through, and overlap analytics', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-exposure').click();

    // Portfolio Allocation Card
    await expect(page.getByRole('heading', { name: 'Portfolio Allocation' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Asset Classes' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sectors' })).toBeVisible();

    // Look-through settings
    await expect(page.getByRole('heading', { name: 'Look-through settings' })).toBeVisible();

    // Exposure (Look-through) section
    await expect(page.getByRole('heading', { name: 'Exposure (Look-through)' })).toBeVisible();
    await expect(page.getByTestId('investing-total-direct')).toBeVisible();
    await expect(page.getByTestId('investing-total-lookthrough')).toBeVisible();

    // Concentration donut (only renders when there's data)
    const concentrationDonut = page.getByTestId('investing-concentration-donut');
    if (await concentrationDonut.count() > 0) {
      await expect(concentrationDonut).toBeVisible();
    }

    // Overlap section
    await expect(page.getByRole('heading', { name: 'Overlap' })).toBeVisible();
    await expect(page.getByText('Top 5 concentration:')).toBeVisible();
    await expect(page.getByText('Duplicate exposure index:')).toBeVisible();
  });

  test('analytics controls show exposure warnings with deduplication', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-exposure').click();

    // Analytics Controls section (only renders when there are warnings)
    const analyticsControls = page.locator('text=Analytics Controls');
    if (await analyticsControls.count() > 0) {
      await expect(analyticsControls).toBeVisible();

      // Warning deduplication (UX Review Real-Data #2)
      const warningItems = page.locator('[data-testid="analytics-warning-item"]');
      if (await warningItems.count() > 1) {
        const texts: string[] = [];
        const count = await warningItems.count();
        for (let i = 0; i < count; i++) {
          texts.push(await warningItems.nth(i).innerText());
        }
        const uniqueTexts = new Set(texts);
        expect(texts.length).toBe(uniqueTexts.size);
      }

      // Warning summary banner (UX Review P2 #12)
      const collapsedWarningBanner = page.locator('[data-testid="analytics-warnings-summary"]');
      if (await collapsedWarningBanner.isVisible()) {
        await expect(collapsedWarningBanner).toContainText(/warnings/i);
      }
    } else {
      // No analytics controls section when no warnings - this is expected for empty portfolios
      console.log('Analytics Controls section not present (no warnings in empty portfolio)');
    }
  });

  test('Exposure tab renders Portfolio Allocation, Country Split, and live Theme Split without legacy report requests', async ({
    page,
  }) => {
    const today = new Date().toISOString().slice(0, 10);
    const fetchedAt = new Date().toISOString();
    // PerformanceService applies effective_display_as_of(today) (~T-1) to cash_as_of when as_of=today is queried
    const cashAsOf = new Date(Date.now() - 2 * 86400_000).toISOString();

    const headers = await csrfHeaders(page);
    const settingsRes = await page.request.patch(`${apiV1()}/finance/settings`, {
      headers,
      data: { reporting_currency_code: 'USD' },
    });
    expect(settingsRes.status(), `Failed to set USD reporting currency: ${await settingsRes.text()}`).toBe(200);

    const account = await createBrokerageAccount(page, 'Exposure Brokerage', 'USD');

    // Fund $15,000 cash -> spend $10,000 across two ETFs -> $5,000 cash + $10,000 holdings = $15,000 total
    const cashRes = await page.request.post(`${apiV1()}/investing/cash-balances`, {
      headers: await csrfHeaders(page),
      data: {
        account_id: account.public_id,
        balance: '15000',
        currency: 'USD',
        as_of: cashAsOf,
      },
    });
    expect(cashRes.status(), `Cash funding failed: ${await cashRes.text()}`).toBe(201);

    const createEtf = async (symbol: string, name: string) => {
      const res = await page.request.post(`${apiV1()}/investing/instruments`, {
        headers: await csrfHeaders(page),
        data: {
          symbol,
          name,
          instrument_type: 'etf',
        },
      });
      expect(res.status(), `Instrument create failed for ${symbol}: ${await res.text()}`).toBe(201);
      return (await res.json()) as { public_id: string };
    };

    const usEtf = await createEtf('E2EUS', 'E2E US Equity ETF');
    const asiaEtf = await createEtf('E2EASIA', 'E2E Asia Tech ETF');

    const seedConstituents = async (
      instrumentId: string,
      constituents: Array<{
        company_name: string;
        company_ticker: string;
        sector: string;
        country_code: string;
        weight: string;
      }>,
    ) => {
      const res = await page.request.post(
        `${apiV1()}/investing/instruments/${instrumentId}/constituents`,
        {
          headers: await csrfHeaders(page),
          data: {
            as_of_date: today,
            source: 'e2e-seed',
            fetched_at: fetchedAt,
            constituents,
          },
        },
      );
      expect(res.status(), `Constituent upsert failed: ${await res.text()}`).toBe(201);
    };

    await seedConstituents(usEtf.public_id, [
      {
        company_name: 'Microsoft Corp',
        company_ticker: 'MSFT',
        sector: 'Technology',
        country_code: 'US',
        weight: '1.0',
      },
    ]);
    await seedConstituents(asiaEtf.public_id, [
      {
        company_name: 'Infosys Ltd',
        company_ticker: 'INFY',
        sector: 'Technology',
        country_code: 'IN',
        weight: '0.5',
      },
      {
        company_name: 'TSMC',
        company_ticker: 'TSM',
        sector: 'Technology',
        country_code: 'TW',
        weight: '0.5',
      },
    ]);

    for (const symbol of ['E2EUS', 'E2EASIA']) {
      const orderRes = await page.request.post(`${apiV1()}/investing/orders`, {
        headers: await csrfHeaders(page),
        data: {
          account_id: account.public_id,
          order_type: 'buy',
          symbol,
          instrument_type: 'etf',
          quantity: '50',
          price_per_unit: '100',
          currency: 'USD',
          occurred_at: cashAsOf,
        },
      });
      expect(orderRes.status(), `Order create failed for ${symbol}: ${await orderRes.text()}`).toBe(201);
    }

    const holdingsRes = await page.request.get(`${apiV1()}/investing/holdings?limit=100`, {
      headers: await csrfHeaders(page),
    });
    expect(holdingsRes.status()).toBe(200);
    const holdingsData = (await holdingsRes.json()) as {
      items: Array<{ public_id: string; symbol: string }>;
    };
    const usHolding = holdingsData.items.find((h) => h.symbol === 'E2EUS');
    const asiaHolding = holdingsData.items.find((h) => h.symbol === 'E2EASIA');
    expect(usHolding).toBeTruthy();
    expect(asiaHolding).toBeTruthy();

    const pricesRes = await page.request.post(`${apiV1()}/investing/prices`, {
      headers: await csrfHeaders(page),
      data: {
        price_date: today,
        prices: [
          { holding_public_id: usHolding!.public_id, unit_price: '100' },
          { holding_public_id: asiaHolding!.public_id, unit_price: '100' },
        ],
      },
    });
    expect(pricesRes.status(), `Price submit failed: ${await pricesRes.text()}`).toBe(201);

    const themeRes = await page.request.put(`${apiV1()}/investing/holdings/theme-tags`, {
      headers: await csrfHeaders(page),
      data: {
        holdings: [
          {
            holding_id: usHolding!.public_id,
            tags: [{ theme: 'us_equities', target_weight_pct: '60.00' }],
          },
        ],
      },
    });
    expect(themeRes.status(), `Theme tag update failed: ${await themeRes.text()}`).toBe(200);

    const legacyReportRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/investing/portfolio-reports')) {
        legacyReportRequests.push(req.url());
      }
    });

    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await page.getByTestId('investing-tab-exposure').click();

    // Portfolio Allocation: Total Value ($15k incl. cash) vs Sectors Holdings Value ($10k)
    const allocationCard = page.getByTestId('portfolio-allocation-card');
    await expect(allocationCard.getByTestId('allocation-center-value')).toContainText('$15,000.00');
    await expect(allocationCard.getByText('Total Value')).toBeVisible();
    await allocationCard.getByRole('button', { name: 'Sectors' }).click();
    await expect(allocationCard.getByTestId('allocation-center-value')).toContainText('$10,000.00');
    await expect(allocationCard.getByText('Holdings Value')).toBeVisible();

    // Country Split Card (from look-through data)
    const countryCard = page.getByTestId('country-split-card');
    await expect(countryCard).toBeVisible();
    await expect(page.getByTestId('country-center-value')).toContainText('$10,000.00');
    await expect(countryCard.getByText('United States', { exact: true })).toBeVisible();
    await expect(countryCard.getByText('India', { exact: true })).toBeVisible();
    await expect(countryCard.getByText('Taiwan', { exact: true })).toBeVisible();

    // Live Theme Split Card (no legacy snapshot report requests)
    const themeCard = page.getByTestId('theme-split-card');
    await expect(themeCard).toBeVisible();
    await expect(page.getByTestId('theme-total-pct')).toHaveText('50.0%');
    await expect(themeCard.getByTestId('theme-row-US-equities')).toContainText('$5,000.00');
    await expect(themeCard.getByTestId('theme-untagged')).toContainText('$5,000.00');

    // Theme vs Sector info popover
    await page.getByTestId('theme-split-info-trigger').click();
    await expect(page.getByText('Theme Split vs Sectors')).toBeVisible();
    await expect(page.getByText(/custom thesis tags on holdings/i)).toBeVisible();

    // Company hover/click popover with Sector/Country + Settings link
    await expect(page.getByRole('heading', { name: 'Exposure (Look-through)' })).toBeVisible();
    const msftTrigger = page
      .locator('[data-testid^="exposure-company-trigger-"]')
      .filter({ hasText: 'MSFT' })
      .first();
    await msftTrigger.click();
    const companyPopover = page.locator('[data-testid^="exposure-company-popover-"]');
    await expect(companyPopover).toBeVisible();
    await expect(companyPopover).toContainText('Microsoft Corp');
    await expect(companyPopover).toContainText('Technology');
    await expect(companyPopover).toContainText('United States');
    await companyPopover.getByRole('link', { name: /Edit company in Settings/i }).click();
    await expect(page).toHaveURL(/\/settings\/instruments\?q=MSFT/);
    await expect(page.getByTestId('master-instrument-search')).toHaveValue('MSFT');

    expect(legacyReportRequests).toEqual([]);
  });
});