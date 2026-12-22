import { test, expect } from '@playwright/test';

test.describe('CRM E2E & Security Verification', () => {
  test('Login and Signup pages render cleanly', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /LeadCRM Sign In/i })).toBeVisible();

    await page.goto('/signup');
    await expect(page.getByRole('heading', { name: /Create CRM Account/i })).toBeVisible();
  });

  test('Unauthenticated access to protected routes redirects to /login', async ({ page }) => {
    for (const route of ['/', '/leads', '/follow-ups', '/workflows', '/reports', '/ai-insights']) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('Health endpoint reports live database connectivity', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.database).toBe('connected');
  });

  test('Protected API endpoints reject unauthenticated requests with 401', async ({ request }) => {
    for (const api of ['/api/leads', '/api/follow-ups', '/api/workflows', '/api/reports', '/api/admin/system-health']) {
      const res = await request.get(api);
      expect(res.status()).toBe(401);
    }
  });
});
