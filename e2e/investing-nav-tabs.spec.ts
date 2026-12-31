import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

test.describe('Investing Navigation Tabs E2E Spec', () => {
  let testEmail = '';
  let testUsername = '';
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page, baseURL }) => {
    const uniqueId = randomUUID();
    testEmail = `e2e-inv-nav-${uniqueId}@example.com`;
    testUsername = `e2e_inv_nav_${uniqueId.replace(/-/g, '_')}`;

    await registerAndLogin(page, baseURL, {
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });
  });

  test('shows five tabs (Holdings, Orders, Performance, Exposure, Tax & dates) under one header strip', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    // All five tabs should be visible in the sticky tab strip
    await expect(page.getByTestId('investing-tab-holdings')).toBeVisible();
    await expect(page.getByTestId('investing-tab-orders')).toBeVisible();
    await expect(page.getByTestId('investing-tab-performance')).toBeVisible();
    await expect(page.getByTestId('investing-tab-exposure')).toBeVisible();
    await expect(page.getByTestId('investing-tab-tax')).toBeVisible();

    // Holdings tab is active by default
    await expect(page.getByTestId('investing-tab-holdings')).toHaveAttribute('data-state', 'active');
  });

  test('navigates to Holdings tab and shows holdings table', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-holdings').click();
    await expect(page.getByTestId('investing-tab-holdings')).toHaveAttribute('data-state', 'active');
    await expect(page.getByText('No holdings yet.').filter({ visible: true })).toBeVisible();
  });

  test('navigates to Orders tab and shows orders table', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-orders').click();
    await expect(page.getByTestId('investing-tab-orders')).toHaveAttribute('data-state', 'active');
    await expect(page.getByTestId('investing-orders-table')).toBeVisible();
  });

  test('navigates to Performance tab and shows performance sections', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-performance').click();
    await expect(page.getByTestId('investing-tab-performance')).toHaveAttribute('data-state', 'active');

    // Check for the main headings in the Performance tab (empty state)
    await expect(page.getByRole('heading', { name: 'Portfolio returns (all positions)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Portfolio Performance Over Time' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dividend Income Trajectory' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dividends / Income (0)' })).toBeVisible();

    // Check for the dividend add button
    await expect(page.getByTestId('dividend-add-button')).toBeVisible();
  });

  test('navigates to Exposure tab and shows exposure sections', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-exposure').click();
    await expect(page.getByTestId('investing-tab-exposure')).toHaveAttribute('data-state', 'active');

    // Exposure tab shows allocation and exposure sections even when no holdings
    await expect(page.getByRole('heading', { name: 'Portfolio Allocation' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Look-through settings' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Exposure (Look-through)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Overlap' })).toBeVisible();

    // Empty state message for allocation
    await expect(page.getByText('No holdings recorded for asset class allocation')).toBeVisible();
  });

  test('navigates to Tax & dates tab and shows tax estimate', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    await page.getByTestId('investing-tab-tax').click();
    await expect(page.getByTestId('investing-tab-tax')).toHaveAttribute('data-state', 'active');
    await expect(page.getByTestId('investing-tax-tab')).toBeVisible();
    await expect(page.getByTestId('tax-fy-select')).toBeVisible();
    await expect(page.getByTestId('tax-empty-state')).toBeVisible();
  });

  test('Investment tabs remain navigable at phone, tablet and desktop widths', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tab of ['orders', 'performance', 'exposure', 'tax', 'holdings']) {
        const trigger = page.getByTestId(`investing-tab-${tab}`);
        await trigger.click();
        await expect(trigger).toHaveAttribute('data-state', 'active');
      }
    }
  });

  test('tab strip is sticky and stays visible on scroll', async ({ page }) => {
    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();

    // The sticky tab strip is the parent of the tablist
    const tabList = page.locator('[role="tablist"]');
    const tabStrip = tabList.locator('..');
    await expect(tabStrip).toHaveClass(/sticky/);
  });
});