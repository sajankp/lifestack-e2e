import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { expectMoneyPage, gotoBudgetPage, gotoSpendingAnalyticsPage } from './helpers/ui';

test.describe('Guided Empty States E2E Flow', () => {
  test('shows useful first-run states and primary actions across core modules', async ({
    page,
    baseURL,
  }) => {
    const uniqueId = randomUUID();

    await registerAndLogin(page, baseURL, {
      email: `e2e-empty-${uniqueId}@example.com`,
      username: `e2e_empty_${uniqueId.replace(/-/g, '_')}`,
      password: 'Password123!',
    });

    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    // Dashboard shows a "Get started" checklist for new users
    await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
    await expect(page.getByText('0 of 4 steps done')).toBeVisible();
    await expect(page.getByText('Set your reporting currency')).toBeVisible();
    await expect(page.getByText('Add your first account')).toBeVisible();
    await expect(page.getByText('Add your first transaction or todo')).toBeVisible();

    await page.getByTestId('nav-todo').click();
    await expect(page.getByRole('heading', { name: 'Todos' })).toBeVisible();
    await expect(page.getByText('No todos yet.')).toBeVisible();
    await page.getByTestId('todo-tab-recurring').click();
    await expect(page.getByText('No recurring todos yet.')).toBeVisible();
    await page.getByTestId('todo-tab-tasks').click();
    await expect(page.getByRole('button', { name: 'Add todo' })).toBeVisible();

    await gotoBudgetPage(page);
    await expect(page.getByText('No budgets set')).toBeVisible();
    await expect(page.getByText('No recurring rules yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add First Rule' })).toBeVisible();
    await expect(page.getByTestId('header-quick-spending')).toBeVisible();

    await gotoSpendingAnalyticsPage(page);
    // "Account activity" is the "Unified Activity Stream" on /money.
    await page.getByTestId('nav-money').click();
    await expectMoneyPage(page);
    await expect(page.getByText('No activity recorded')).toBeVisible();

    await page.getByTestId('nav-portfolio').click();
    await expect(page.getByRole('heading', { name: 'Investing' })).toBeVisible();
    await expect(page.getByText('No holdings yet.').filter({ visible: true })).toBeVisible();
    // The investing page has five tabs (holdings / orders / performance / exposure / tax);
    // the old "cash" tab and its "Sync Latest Close" button are gone after
    // the restructure, so assert the tabs that exist.
    await expect(page.getByTestId('investing-tab-holdings')).toBeVisible();
    await expect(page.getByTestId('investing-tab-orders')).toBeVisible();
    await expect(page.getByTestId('investing-tab-performance')).toBeVisible();
    await expect(page.getByTestId('investing-tab-exposure')).toBeVisible();
    await expect(page.getByTestId('investing-tab-tax')).toBeVisible();

    await page.goto('/settings/data');
    await expect(page.getByRole('heading', { name: 'Data', exact: true })).toBeVisible();
    await page.getByRole('link', { name: /^Import\b/ }).click();
    await expect(page.getByRole('heading', { name: 'Import', exact: true })).toBeVisible();
    await expect(page.getByText('No import batches yet.')).toBeVisible();
    await expect(page.getByText('Select an import to inspect validation and commit state.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'New Import' })).toBeVisible();

    await page.goto('/settings/data');
    await page.getByRole('link', { name: /^Export\b/ }).click();
    await expect(page.getByRole('heading', { name: 'Export', exact: true })).toBeVisible();
    await expect(
      page.getByText('Create an export to see its status, download link, and delete control here.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create Export' })).toBeVisible();

    await page.getByTestId('header-notifications').click();
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.getByText('No notifications yet')).toBeVisible();
    // Preferences + Devices moved behind a secondary tab (inbox-first reorder).
    await page.getByTestId('notifications-tab-settings').click();
    await expect(page.getByRole('button', { name: 'Enable on this device' })).toBeVisible();

    await page.getByTestId('nav-settings').click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await page.getByTestId('settings-tab-summaries').click();
    await expect(page.getByRole('heading', { name: 'Weekly Summary Cadence' })).toBeVisible();
    await page.getByTestId('settings-tab-accounts').click();
    await expect(page.getByTestId('master-account-name')).toBeVisible();
    await expect(page.getByTestId('master-account-create')).toBeVisible();
  });

  // Two findings from the 2026-07-16 UX review (Part 2 #1 and #5), fixed in
  // web PR #216: the valuation alert no longer fires for status 'empty', and
  // the New Transaction modal stays error-free until the form is touched.
  test('pristine workspace shows no premature alerts or form errors', async ({
    page,
    baseURL,
  }) => {
    const uniqueId = randomUUID();
    await registerAndLogin(page, baseURL, {
      email: `e2e-pristine-${uniqueId}@example.com`,
      username: `e2e_pristine_${uniqueId.replace(/-/g, '_')}`,
      password: 'Password123!',
    });
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    // UX Review Part 2 #1: Valuation alert must NOT fire on a pristine empty workspace
    await expect(page.getByText(/Portfolio valuation status is 'empty'/i)).not.toBeVisible();

    // UX Review Part 2 #5: Opening pristine New Transaction form must NOT show red error immediately
    await gotoBudgetPage(page);
    await page.getByTestId('header-quick-spending').click();
    await expect(page.getByText(/Every transaction needs an account/i)).not.toBeVisible();
  });
});