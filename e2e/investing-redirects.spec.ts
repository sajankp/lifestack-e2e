import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';

test.describe('Investing Legacy Redirects E2E Spec', () => {
  let testEmail = '';
  let testUsername = '';
  const testPassword = 'Password123!';

  test.beforeEach(async ({ page, baseURL }) => {
    const uniqueId = randomUUID();
    testEmail = `e2e-redirects-${uniqueId}@example.com`;
    testUsername = `e2e_redirects_${uniqueId.replace(/-/g, '_')}`;

    await registerAndLogin(page, baseURL, {
      email: testEmail,
      username: testUsername,
      password: testPassword,
    });
  });

  test('redirects /portfolio/analytics to /portfolio/performance', async ({ page }) => {
    await page.goto('/portfolio/analytics');
    await expect(page).toHaveURL(/\/portfolio\/performance/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-performance')).toHaveAttribute('data-state', 'active');
    await expect(
      page.getByRole('heading', { name: 'Portfolio returns (all positions)' }),
    ).toBeVisible();
  });

  test('redirects /portfolio?tab=analytics to /portfolio/performance', async ({ page }) => {
    await page.goto('/portfolio?tab=analytics');
    await expect(page).toHaveURL(/\/portfolio\/performance/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-performance')).toHaveAttribute('data-state', 'active');
  });

  test('redirects /portfolio?tab=exposure to /portfolio/exposure', async ({ page }) => {
    await page.goto('/portfolio?tab=exposure');
    await expect(page).toHaveURL(/\/portfolio\/exposure/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-exposure')).toHaveAttribute('data-state', 'active');
  });

  test('redirects /investing to /portfolio/holdings', async ({ page }) => {
    await page.goto('/investing');
    await expect(page).toHaveURL(/\/portfolio\/holdings/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-holdings')).toHaveAttribute('data-state', 'active');
  });

  test('redirects /investing/analytics to /portfolio/performance', async ({ page }) => {
    await page.goto('/investing/analytics');
    await expect(page).toHaveURL(/\/portfolio\/performance/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-performance')).toHaveAttribute('data-state', 'active');
  });

  test('redirects /investing/exposure to /portfolio/exposure', async ({ page }) => {
    await page.goto('/investing/exposure');
    await expect(page).toHaveURL(/\/portfolio\/exposure/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-exposure')).toHaveAttribute('data-state', 'active');
  });

  test('redirects unknown investing paths to /portfolio/holdings', async ({ page }) => {
    await page.goto('/investing/unknown-path');
    await expect(page).toHaveURL(/\/portfolio\/holdings/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-holdings')).toHaveAttribute('data-state', 'active');
  });

  test('redirects root /portfolio to /portfolio/holdings', async ({ page }) => {
    await page.goto('/portfolio');
    await expect(page).toHaveURL(/\/portfolio\/holdings/);
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByTestId('investing-tab-holdings')).toHaveAttribute('data-state', 'active');
  });
});