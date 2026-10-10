import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// UI contract tests use mocked responses; database/API invariants are tested
// separately in freemium.integration.test.ts. Never attach to a real account.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.FREEMIUM_UI_URL ?? 'http://127.0.0.1:5182';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Local preview only');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
    : {}),
});
const id = '00000000-0000-4000-8000-000000000001';
const stylistId = '00000000-0000-4000-8000-000000000002';
const secondId = '00000000-0000-4000-8000-000000000003';
const clientId = '00000000-0000-4000-8000-000000000004';
let checks = 0;
const auth = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: id, exp: 4102444800 })).toString('base64url')}.qa`,
  refresh_token: 'qa-refresh',
  expires_at: 4102444800,
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id,
    email: 'qa@example.test',
    aud: 'authenticated',
    role: 'authenticated',
    user_metadata: {},
    app_metadata: {},
  },
};
try {
  for (const width of [320, 390, 1024]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    let plan = {
      plan: 'free',
      suspended: false,
      month: '2026-10',
      used: 29,
      limit: 30,
      remaining: 1,
      warning: 'near_limit',
      freeStylistId: stylistId,
      professionals: [
        { id: stylistId, name: 'Alex' },
        { id: secondId, name: 'Marta' },
      ],
    };
    const clients = [{ id: clientId, name: 'Cliente QA', phone: '+34711000000', email: null }];
    const requests = [];
    await context.addInitScript(
      ({ auth }) => {
        localStorage.setItem('sb-qa-korttes-auth-token', JSON.stringify(auth));
        localStorage.setItem('korttes.lang', 'es');
      },
      { auth },
    );
    await context.route('**/api/v1/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const path = url.pathname.replace('/api/v1', '');
      requests.push(`${req.method()} ${path}`);
      let body = {};
      if (path === '/admin/me')
        body = {
          salon: {
            id,
            name: 'Studio QA',
            subscriptionStatus: 'none',
            currentPeriodEnd: null,
            accessSuspended: false,
          },
        };
      else if (path === '/admin/plan')
        body = { ...plan, month: url.searchParams.get('month') ?? plan.month };
      else if (path === '/admin/plan/professional') {
        plan.freeStylistId = req.postDataJSON().stylistId;
        body = { freeStylistId: plan.freeStylistId };
      } else if (path === '/admin/basic-stats')
        body = { ...plan, counts: { confirmed: 27, completed: 1, no_show: 1, cancelled: 3 } };
      else if (path === '/admin/stylists')
        body = {
          stylists: plan.professionals.map((p) => ({ ...p, isActive: true, sortOrder: 0 })),
        };
      else if (path === '/admin/bookings')
        body = { bookings: [], workingPeriods: { [stylistId]: [{ startMin: 540, endMin: 1080 }] } };
      else if (path === '/admin/time-blocks') body = { blocks: [] };
      else if (path === '/admin/crm/clients' && req.method() === 'GET') body = { clients };
      else if (path === `/admin/crm/clients/${clientId}`) {
        if (req.method() === 'PATCH') Object.assign(clients[0], req.postDataJSON());
        body = {
          client: clients[0],
          history: [
            {
              id: 'booking',
              startsAt: '2026-10-05T09:00:00Z',
              status: 'completed',
              serviceName: 'Corte personalizado',
              stylistName: 'Alex',
            },
          ],
        };
      } else if (path === '/admin/protection') body = { maxNoShows: 3, sanctionMessage: null };
      else if (path === '/admin/client-blocks') body = { blocks: [] };
      else if (path === '/billing')
        body = {
          enabled: true,
          provider: 'stripe',
          priceCents: 1699,
          plan: 'free',
          suspended: false,
          status: 'none',
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          hasStripeSubscription: false,
          card: null,
        };
      else if (path === '/push/key') body = { enabled: false, key: null };
      else if (path === '/superadmin/me') return route.fulfill({ status: 403, body: 'Forbidden' });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    async function check(path, text) {
      await page.goto(`${base}${path}`);
      await page.locator('#splash').waitFor({ state: 'detached' });
      await page.getByText(text, { exact: false }).first().waitFor({ state: 'visible' });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `Horizontal overflow: ${path} @ ${width}`,
      );
      assert.deepEqual(errors, [], `Browser exceptions: ${path}`);
      checks++;
    }
    await check('/#precio', 'Gratis para empezar. Pro para crecer.');
    assert.ok(await page.getByText('Sin tarjeta y sin caducidad', { exact: true }).isVisible());
    if (width === 390) {
      await page.locator('#precio').scrollIntoViewIfNeeded();
      await page.screenshot({ path: '/tmp/korttes-freemium-pricing.png' });
    }
    await check('/panel', '29/30');
    await check('/panel/stats', 'Resultados del mes actual.');
    await check('/panel/clients', 'Cliente QA');
    await page.getByText('Cliente QA', { exact: true }).click();
    await page.getByText('Corte personalizado', { exact: true }).waitFor();
    await page.getByText('Editar cliente', { exact: true }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Cliente actualizado');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.getByRole('heading', { name: 'Cliente actualizado', exact: true }).waitFor();
    checks++;
    await check('/panel/settings/protection', 'Máximo de ausencias');
    await page.getByLabel('Máximo de ausencias', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await check('/panel/settings/stylists', 'Profesional disponible para reservar');
    await page
      .getByLabel('Profesional disponible para reservar', { exact: true })
      .selectOption(secondId);
    await page.getByRole('textbox', { name: 'Nombre del profesional', exact: true }).waitFor();
    await check('/panel/settings/loyalty', 'Haz crecer tu negocio con Pro');
    await check('/panel/settings/operations', 'Haz crecer tu negocio con Pro');
    await check('/panel/settings/billing', 'Gratis: 1 profesional, 30 citas al mes y sin tarjeta.');
    await page.getByRole('link', { name: 'Pasar a Pro', exact: true }).last().click();
    await page.getByRole('heading', { name: 'Pasa a Korttes Pro', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Continuar con Gratis', exact: true }).click();
    await page.getByText('29/30', { exact: false }).first().waitFor();
    assert.ok(
      !requests.some((r) => /checkout|\/analytics|\/crm\/loyalty|\/operations|\/team/.test(r)),
      'Free must not invoke paid endpoints or automatic checkout',
    );
    assert.ok(requests.includes('PUT /admin/plan/professional'));
    assert.ok(requests.includes('PATCH /admin/basic-protection'));
    assert.ok(requests.includes(`PATCH /admin/crm/clients/${clientId}`));
    checks++;
    plan = { ...plan, used: 30, remaining: 0, warning: 'limit_reached' };
    await check('/panel', 'Has alcanzado el límite de este mes.');
    if (width === 390) await page.screenshot({ path: '/tmp/korttes-freemium-agenda.png' });
    await context.close();
  }
  console.log(
    `PASS: ${checks} mobile/desktop UI checks; Free routes, quota, protected screens, professional selection, upgrade navigation and no automatic checkout.`,
  );
} finally {
  await browser.close();
}
