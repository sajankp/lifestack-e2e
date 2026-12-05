import { randomUUID } from 'node:crypto';
import { test, expect, type APIRequestContext } from '@playwright/test';
import { registerAndLogin } from './helpers/auth';
import { retryUnauthorized } from './helpers/api';
import { triggerWeeklySummary } from './helpers/e2e-hooks';
import { apiV1, csrfHeaders } from './helpers/test-helpers';

const PASSWORD = 'Password123!';

type Credentials = {
  email: string;
  username: string;
  password: string;
};

type WorkspaceInfo = {
  public_id: string;
  name: string;
  role: string;
};

const makeCredentials = (label: string): Credentials => {
  const uniqueId = randomUUID().slice(0, 8);
  return {
    email: `e2e-notifications-${label}-${uniqueId}@example.com`,
    username: `notify_${label}_${uniqueId}`,
    password: PASSWORD,
  };
};

function currentUtcWeekStart(): string {
  const now = new Date();
  const day = now.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
  return monday.toISOString().slice(0, 10);
}

async function loginViaApi(request: APIRequestContext, credentials: Credentials): Promise<void> {
  const params = new URLSearchParams({
    username: credentials.email,
    password: credentials.password,
  });

  let response: import('@playwright/test').APIResponse | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    response = await request.post(`${apiV1()}/auth/login`, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: params.toString(),
    });
    if (response.status() === 200) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  expect(response, `Login request was not attempted for ${credentials.email}`).toBeDefined();
  expect(response!.status(), `Login failed for ${credentials.email}: ${await response!.text()}`).toBe(200);
}

async function registerViaApi(
  request: APIRequestContext,
  credentials: Credentials,
): Promise<{ userId: string; workspace: WorkspaceInfo }> {
  const registerResponse = await request.post(`${apiV1()}/auth/register`, {
    data: {
      email: credentials.email,
      username: credentials.username,
      password: credentials.password,
    },
  });
  expect(
    [200, 201],
    `Register failed for ${credentials.email}: ${await registerResponse.text()}`,
  ).toContain(registerResponse.status());

  await loginViaApi(request, credentials);

  const meResponse = await retryUnauthorized(() => request.get(`${apiV1()}/auth/me`));
  expect(meResponse.status()).toBe(200);
  const me = (await meResponse.json()) as { public_id: string };

  const workspaceResponse = await retryUnauthorized(
    () => request.get(`${apiV1()}/platform/workspaces/`),
  );
  expect(workspaceResponse.status()).toBe(200);
  const workspaces = (await workspaceResponse.json()) as { items: WorkspaceInfo[] };
  expect(workspaces.items.length).toBeGreaterThan(0);

  return { userId: me.public_id, workspace: workspaces.items[0] };
}

async function selectWorkspace(request: APIRequestContext, workspaceId: string): Promise<void> {
  const response = await request.post(`${apiV1()}/platform/workspaces/${workspaceId}/select`, {
    headers: await csrfHeaders(request),
  });
  expect([200, 204], `Workspace select failed: ${await response.text()}`).toContain(
    response.status(),
  );
}

async function createTodo(
  request: APIRequestContext,
  workspaceId: string,
  title: string,
): Promise<void> {
  await selectWorkspace(request, workspaceId);

  // A freshly-issued session can answer 401 for the first request after a
  // workspace switch; retryUnauthorized already exists for that pattern
  // (see e2e/helpers/api.ts) and is used by the /auth/me and /platform/
  // workspaces calls above.
  const response = await retryUnauthorized(async () =>
    request.post(`${apiV1()}/todo/`, {
      headers: await csrfHeaders(request),
      data: { title, priority: 'medium', status: 'pending' },
    }),
  );
  expect([200, 201], `Todo creation failed: ${await response.text()}`).toContain(
    response.status(),
  );
}

async function unreadCount(request: APIRequestContext): Promise<number> {
  const response = await request.get(`${apiV1()}/notifications/unread-count`);
  expect(response.status()).toBe(200);
  const payload = (await response.json()) as { count: number };
  return payload.count;
}

test.describe('Notifications and Weekly Summaries E2E Flow', () => {
  test('renders generated weekly summary notification and marks it read', async ({
    page,
    baseURL,
  }) => {
    const uniqueId = randomUUID();

    await registerAndLogin(page, baseURL, {
      email: `e2e-notifications-${uniqueId}@example.com`,
      username: `e2e_notifications_${uniqueId.replace(/-/g, '_').slice(0, 24)}`,
      password: 'Password123!',
    });

    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    const summaryRun = await triggerWeeklySummary(page);
    expect(summaryRun.status).toBe('ok');
    expect(summaryRun.summary_public_id).toBeTruthy();
    await expect.poll(() => unreadCount(page.request)).toBe(1);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    await expect(page.getByTestId('header-notifications')).toContainText('1');

    await page.getByTestId('header-notifications').click();
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.getByText(/Weekly summary ready:/)).toBeVisible();
    await expect(page.getByText('System · info')).toBeVisible();

    await page.getByRole('button', { name: 'Mark all read' }).click();
    await expect.poll(() => unreadCount(page.request)).toBe(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.getByTestId('header-notifications')).not.toContainText('1');

    // WeeklySummariesPage was removed in favor of Today + Settings -> Weekly Summaries cadence
    await page.getByTestId('nav-settings').click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
    await page.getByTestId('settings-tab-summaries').click();
    await expect(page.getByRole('heading', { name: 'Weekly Summary Cadence' })).toBeVisible();

    await page.getByTestId('nav-dashboard').click();
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  });

  test('keeps notifications and weekly summaries isolated when switching workspaces', async ({
    page,
    request,
  }) => {
    const ownerCredentials = makeCredentials('owner');
    const memberCredentials = makeCredentials('member');
    const weekStart = currentUtcWeekStart();
    const suffix = randomUUID().slice(0, 8);

    const member = await registerViaApi(request, memberCredentials);
    const owner = await registerViaApi(request, ownerCredentials);

    await loginViaApi(request, ownerCredentials);
    const inviteResponse = await request.post(
      `${apiV1()}/platform/workspaces/${owner.workspace.public_id}/members`,
      {
        headers: await csrfHeaders(request),
        data: {
          user_public_id: member.userId,
          role: 'owner',
        },
      },
    );
    expect([200, 201], `Workspace owner invite failed: ${await inviteResponse.text()}`).toContain(
      inviteResponse.status(),
    );

    await loginViaApi(page.request, memberCredentials);
    const workspaceResponse = await page.request.get(`${apiV1()}/platform/workspaces/`);
    expect(workspaceResponse.status()).toBe(200);
    const workspacePayload = (await workspaceResponse.json()) as { items: WorkspaceInfo[] };
    const personalWorkspace = workspacePayload.items.find(
      (workspace) => workspace.public_id === member.workspace.public_id,
    );
    const sharedWorkspace = workspacePayload.items.find(
      (workspace) => workspace.public_id === owner.workspace.public_id,
    );
    expect(personalWorkspace, 'Member personal workspace should be available').toBeTruthy();
    expect(sharedWorkspace, 'Invited owner workspace should be available').toBeTruthy();

    await createTodo(page.request, personalWorkspace!.public_id, `Personal summary task ${suffix}`);
    await createTodo(page.request, sharedWorkspace!.public_id, `Shared summary task A ${suffix}`);
    await createTodo(page.request, sharedWorkspace!.public_id, `Shared summary task B ${suffix}`);

    await selectWorkspace(page.request, personalWorkspace!.public_id);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    const personalSummaryRun = await triggerWeeklySummary(page, weekStart);
    expect(personalSummaryRun.status).toBe('ok');
    expect(personalSummaryRun.week_start).toBe(weekStart);
    await expect.poll(() => unreadCount(page.request)).toBe(1);
    const personalListRes = await page.request.get(`${apiV1()}/summaries/weekly`);
    expect(personalListRes.status()).toBe(200);
    const personalList = (await personalListRes.json()) as {
      items: Array<{ public_id: string; todo_summary?: { tasks_created?: number } }>;
    };
    expect(personalList.items).toHaveLength(1);
    expect(personalList.items[0].todo_summary?.tasks_created).toBe(1);

    await selectWorkspace(page.request, sharedWorkspace!.public_id);
    await expect.poll(() => unreadCount(page.request)).toBe(0);
    const sharedEmptyRes = await page.request.get(`${apiV1()}/summaries/weekly`);
    expect(sharedEmptyRes.status()).toBe(200);
    const sharedEmpty = (await sharedEmptyRes.json()) as { items: unknown[] };
    expect(sharedEmpty.items).toHaveLength(0);

    const sharedSummaryRun = await triggerWeeklySummary(page, weekStart);
    expect(sharedSummaryRun.status).toBe('ok');
    expect(sharedSummaryRun.week_start).toBe(weekStart);
    expect(sharedSummaryRun.summary_public_id).not.toBe(personalSummaryRun.summary_public_id);
    await expect.poll(() => unreadCount(page.request)).toBe(1);
    const sharedListRes = await page.request.get(`${apiV1()}/summaries/weekly`);
    expect(sharedListRes.status()).toBe(200);
    const sharedList = (await sharedListRes.json()) as {
      items: Array<{ public_id: string; todo_summary?: { tasks_created?: number } }>;
    };
    expect(sharedList.items).toHaveLength(1);
    expect(sharedList.items[0].todo_summary?.tasks_created).toBe(2);

    await page.getByTestId('header-notifications').click();
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect(page.getByText(/Weekly summary ready:/)).toBeVisible();
    await page.getByRole('button', { name: 'Mark all read' }).click();
    await expect.poll(() => unreadCount(page.request)).toBe(0);

    await selectWorkspace(page.request, personalWorkspace!.public_id);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Notifications', exact: true })).toBeVisible();
    await expect.poll(() => unreadCount(page.request)).toBe(1);
    const personalCheckRes = await page.request.get(`${apiV1()}/summaries/weekly`);
    expect(personalCheckRes.status()).toBe(200);
    const personalCheck = (await personalCheckRes.json()) as {
      items: Array<{ todo_summary?: { tasks_created?: number } }>;
    };
    expect(personalCheck.items[0].todo_summary?.tasks_created).toBe(1);
  });
});
