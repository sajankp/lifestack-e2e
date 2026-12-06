/**
 * Helpers for the post-spec-097 web UI.
 *
 * The Sept/Oct web restructure (PRs #258, #262) moved spending planning to
 * `/spending` (heading "Spending Command Center", four planning tabs) and
 * moved all cashflow/ledger CRUD to `/money` (heading "Money Flow &
 * Architecture", "Unified Activity Stream"). The E2E suite still targeted
 * the old `Spending Overview` heading, the removed `spending-tab-ledger` /
 * `ledger-account-select` test ids, and the removed `nav-investing` nav item.
 * Those selectors are what kept every CI run red from 2026-09-26 onward.
 *
 * These helpers centralise the current selector names so a future UI change
 * breaks in one file instead of twenty-nine.
 */

import { expect, type Locator, type Page } from '@playwright/test';

/** Page headings rendered by `PageHero` (an `<h1>`) on the current web. */
export const TODAY_HEADING = 'Today';
export const BUDGET_HEADING = 'Budget';
export const SPENDING_HEADING = 'Spending';
export const MONEY_HEADING = 'Money';
export const INVESTING_HEADING = 'Investing';
export const DATA_HEADING = 'Data';

export async function expectTodayPage(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: TODAY_HEADING, exact: true })).toBeVisible();
}

export async function expectBudgetPage(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: BUDGET_HEADING, exact: true })).toBeVisible();
}

/**
 * Spend planning lives under Money (`/money/budget` or `/money/spending`).
 */
export async function expectSpendingPage(page: Page): Promise<void> {
  await expect(
    page.getByRole('heading', { name: /^(Budget|Spending|Spending Command Center)$/ }),
  ).toBeVisible();
}

/** Navigate via sidebar `Money` -> `Budget` tab (`/money/budget`). */
export async function gotoBudgetPage(page: Page): Promise<void> {
  await page.getByTestId('nav-money').click();
  await expectMoneyPage(page);
  await page.getByTestId('money-tab-budget').click();
  await expectBudgetPage(page);
}

/** Navigate via sidebar `Money` -> `Spending` tab (`/money/spending`). */
export async function gotoSpendingAnalyticsPage(page: Page): Promise<void> {
  await page.getByTestId('nav-money').click();
  await expectMoneyPage(page);
  await page.getByTestId('money-tab-spending').click();
  await expect(page.getByRole('heading', { name: SPENDING_HEADING, exact: true })).toBeVisible();
}

/** Cashflow / ledger lives on /money. */
export async function expectMoneyPage(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: MONEY_HEADING, exact: true })).toBeVisible();
}

/** Investing lives on /portfolio; /investing redirects there. */
export async function expectInvestingPage(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { name: INVESTING_HEADING })).toBeVisible();
}

/**
 * The "Unified Activity Stream" replaces the old per-account ledger table.
 * It renders rows as divs (not <tr>), so rows are located by their text.
 *
 * This is the UNFILTERED stream. Once an account is selected in the
 * stream's account filter, the page swaps in the "Account Ledger &
 * History" table (src/components/finance/AccountDetailView.tsx), which
 * renders real <table>/<tbody>/<tr> rows -- use accountLedgerRow()
 * there, not activityRow().
 *
 * The rows are scoped to the stream's own list container. A bare
 * "div.group" also matches the AccountMap cards above the stream, so an
 * unscoped locator resolves to two elements and Playwright raises a
 * strict-mode violation.
 */
export function activityRow(page: Page, text: string): Locator {
  return page.locator('div.divide-y > div.group').filter({ hasText: text });
}

/**
 * A row in the "Account Ledger & History" table shown once an account is
 * selected on /money. Unlike the activity stream, this one is a real
 * table, so the rows are <tr> elements.
 */
export function accountLedgerRow(page: Page, text: string): Locator {
  return page.locator('tbody tr').filter({ hasText: text });
}

/**
 * Select an account in the activity stream's account filter.
 *
 * The old `spending-tab-ledger` + `ledger-account-select` pair on /spending
 * was replaced by the "Unified Activity Stream" on /money, whose account
 * filter is a combobox offering "All Accounts" plus "<name> (<type>)"
 * options. The option label format is preserved from the old dropdown.
 */
export async function selectActivityAccount(
  page: Page,
  accountLabel: string,
): Promise<void> {
  // Selecting an account replaces the Unified Activity Stream with the
  // "Account Ledger & History" table, and the account filter lives in
  // the stream. So when a drill-down is already open, go back to the
  // stream first.
  const back = page.getByTestId('account-detail-back');
  if (await back.count()) {
    await back.click();
  }

  // The filter is a shadcn-style DropdownSelect whose trigger is a
  // <button role="combobox">. The explicit role overrides the implicit
  // button role, so it must be addressed as a combobox -- but the popover
  // it opens also contains a role="combobox" search input, so pick the
  // one that is not the search box.
  //
  // The trigger's label is "All Accounts" until an account is selected
  // and the selected account's name afterwards, so do not match on the
  // label.
  const trigger = page.getByRole('combobox').filter({ hasNotText: 'Search activity' });
  await trigger.click();
  await page.getByRole('option', { name: accountLabel, exact: true }).click();
}

/**
 * Pick an option from a shadcn-style combobox (role="combobox" trigger +
 * role="option" items) rather than a native <select>. The option list
 * renders in a portal, so it is queried from the page root.
 */
export async function selectFromCombobox(
  page: Page,
  trigger: Locator,
  optionName: string,
): Promise<void> {
  await trigger.click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}

/**
 * Open the "+ Transaction" modal on /money and fill it in.
 * The current modal exposes transaction-amount-input,
 * transaction-category-select, transaction-account-select and
 * transaction-description-input.
 */
export async function openTransactionModal(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^\+ Transaction$/ }).first().click();
  await expect(page.getByTestId('transaction-amount-input')).toBeVisible();
}

/** Open the "Transfer" modal on /money (via the Add ▾ dropdown menu). */
export async function openTransferModal(page: Page): Promise<void> {
  const details = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Add' }) }).first();
  if ((await details.getAttribute('open')) === null) {
    await details.locator('summary').click();
  }
  await page.getByRole('button', { name: /^Transfer$/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Transfer Between Wallets/Accounts' })).toBeVisible();
}
