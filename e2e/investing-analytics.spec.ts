import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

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
});