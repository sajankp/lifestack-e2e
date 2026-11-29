import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { seedPortfolioReport } from './helpers/e2e-hooks';

/**
 * Portfolio report cards on Investing -> Analytics (legacy).
 *
 * The old /portfolio/analytics route and ?tab=analytics now redirect to
 * /portfolio/performance. The old report cards (LRS headroom, tax buckets,
 * harvest candidates) were removed in the restructure. This test verifies
 * the redirect and that the Performance tab renders correctly.
 */
async function openPerformance(page: Page) {
  await page.getByTestId('nav-portfolio').click();
  await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

  const [reportsResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/investing/portfolio-reports') &&
        response.request().method() === 'GET',
    ),
    page.getByTestId('investing-tab-performance').click(),
  ]);
  return reportsResponse;
}

test.describe('Investing portfolio report cards (legacy redirect)', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    const uniqueId = randomUUID();
    await registerAndLogin(page, baseURL, {
      email: `e2e-portfolio-report-${uniqueId}@example.com`,
      username: `e2e_pr_${uniqueId.replace(/-/g, '_')}`,
      password: 'Password123!',
    });
  });

  test('legacy /portfolio/analytics redirects to /portfolio/performance @smoke', async ({ page, baseURL }) => {
    // Navigate to legacy analytics URL
    await page.goto(`${baseURL}/portfolio/analytics`);

    // Should redirect to performance
    await expect(page).toHaveURL(/\/portfolio\/performance/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    // Performance tab should be active
    await expect(page.getByTestId('investing-tab-performance')).toBeVisible();

    // Performance tab content should render
    await expect(page.getByRole('heading', { name: 'Portfolio Performance Over Time' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dividend Income Trajectory' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dividends / Income (0)' })).toBeVisible();
  });

  test('legacy ?tab=analytics redirects to performance tab @smoke', async ({ page, baseURL }) => {
    // Navigate to legacy tab URL
    await page.goto(`${baseURL}/portfolio?tab=analytics`);

    // Should redirect to performance
    await expect(page).toHaveURL(/\/portfolio\/performance/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
  });

  test('shows empty state when no report exists (via performance tab)', async ({ page }) => {
    const reportsResponse = await openPerformance(page);

    expect(reportsResponse.status(), await reportsResponse.text()).toBe(200);
    // Performance tab doesn't show "No portfolio report available" - it shows charts
    // This test verifies the performance tab loads without error
    await expect(page.getByRole('heading', { name: 'Portfolio Performance Over Time' })).toBeVisible();
  });
});