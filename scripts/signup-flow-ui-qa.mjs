import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// No real users, emails, OAuth calls or Stripe payments are created by this suite.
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
const output = new URL('../design/landing/redesign/', import.meta.url).pathname;
mkdirSync(output, { recursive: true });
const id = '00000000-0000-4000-8000-000000000001';
const stylistId = '00000000-0000-4000-8000-000000000002';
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
let checks = 0;
function verify(value, message) {
  assert.ok(value, message);
  checks++;
}

async function fixture(width = 390, options = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    isMobile: width < 500,
    hasTouch: width < 500,
    reducedMotion: 'reduce',
  });
  const state = {
    pro: Boolean(options.pro),
    delayMe: false,
    salon: options.salon
      ? {
          id,
          name: 'Studio QA',
          subscriptionStatus: options.pro ? 'active' : 'none',
          currentPeriodEnd: options.pro ? '2099-01-01T00:00:00Z' : null,
          accessSuspended: false,
        }
      : null,
    billingError: false,
    enabled: true,
    pastDue: false,
    checkoutInvalid: false,
    onboardingError: false,
    requests: [],
    signupReturns: [],
    recoveryReturns: [],
    errors: [],
  };
  await context.addInitScript(
    ({ auth, signedIn }) => {
      localStorage.setItem('korttes.lang', 'es');
      if (signedIn) localStorage.setItem('sb-qa-korttes-auth-token', JSON.stringify(auth));
      window.google = {
        accounts: {
          id: {
            initialize: ({ callback }) => {
              window.qaGoogleCallback = callback;
            },
            renderButton: (parent) => {
              parent.replaceChildren();
              const button = document.createElement('button');
              button.textContent = 'Google QA';
              button.onclick = () => window.qaGoogleCallback({ credential: 'qa-id-token' });
              parent.append(button);
            },
          },
        },
      };
    },
    { auth, signedIn: options.signedIn ?? false },
  );
  await context.route('**/auth/v1/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname.endsWith('/signup')) {
      state.signupReturns.push(url.searchParams.get('redirect_to'));
      state.requests.push({ path: '/signup', body: req.postDataJSON() });
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify(options.confirmation ? { user: auth.user } : auth),
      });
    }
    if (url.pathname.endsWith('/recover'))
      state.recoveryReturns.push(url.searchParams.get('redirect_to'));
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(url.pathname.endsWith('/user') ? auth.user : auth),
    });
  });
  await context.route('https://checkout.stripe.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Stripe QA — no real payment</h1>' }),
  );
  await context.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/v1', '');
    state.requests.push({
      path,
      method: req.method(),
      ...(req.method() === 'POST' ? { body: req.postDataJSON() } : {}),
    });
    if (path === '/superadmin/me') return route.fulfill({ status: 403, body: 'Forbidden' });
    if (path === '/billing' && state.billingError)
      return route.fulfill({ status: 503, body: 'QA offline' });
    if (path === '/admin/onboarding' && state.onboardingError)
      return route.fulfill({ status: 500, body: 'QA failed' });
    let body = {};
    if (path === '/admin/me') {
      if (state.delayMe) {
        state.delayMe = false;
        const salon = structuredClone(state.salon);
        await new Promise((resolve) => setTimeout(resolve, 650));
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ salon }) });
      }
      body = { salon: state.salon };
    } else if (path === '/account')
      body = {
        email: auth.user.email,
        roles: {
          salon: Boolean(state.salon),
          customer: options.role === 'customer',
          worker: options.role === 'worker',
        },
        hasSubscription: state.pro,
      };
    else if (path === '/admin/onboarding') {
      state.salon = {
        id,
        name: req.postDataJSON().salon.name,
        subscriptionStatus: 'none',
        currentPeriodEnd: null,
        accessSuspended: false,
      };
      body = { salon: state.salon };
    } else if (path === '/admin/plan')
      body = {
        plan: state.pro ? 'pro' : 'free',
        used: 0,
        remaining: 30,
        limit: 30,
        warning: 'none',
        month: '2026-10',
        suspended: false,
        professionals: [{ id: stylistId, name: 'Alex QA' }],
        freeStylistId: stylistId,
      };
    else if (path === '/admin/stylists')
      body = { stylists: [{ id: stylistId, name: 'Alex QA', isActive: true, sortOrder: 0 }] };
    else if (path === '/admin/services') body = { services: [] };
    else if (path === '/admin/bookings') body = { bookings: [], workingPeriods: {} };
    else if (path === '/admin/time-blocks') body = { blocks: [] };
    else if (path === '/billing')
      body = {
        enabled: state.enabled,
        provider: 'stripe',
        priceCents: 1699,
        plan: state.pro ? 'pro' : 'free',
        suspended: false,
        status: state.pastDue ? 'past_due' : (state.salon?.subscriptionStatus ?? 'none'),
        hasStripeSubscription: state.pastDue || state.pro,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        card: null,
      };
    else if (path === '/billing/discount')
      body = {
        valid: true,
        code: req.postDataJSON().code,
        label: '100%',
        finalCents: 0,
        durationMonths: 1,
      };
    else if (path === '/billing/checkout')
      body = state.checkoutInvalid
        ? {}
        : { provider: 'stripe', url: 'https://checkout.stripe.com/c/pay/qa' };
    else if (path === '/billing/portal') body = { url: 'https://checkout.stripe.com/portal/qa' };
    else if (path === '/me/bookings' || path === '/worker/bookings') body = { bookings: [] };
    else if (path === '/me/loyalty') body = { loyalty: [] };
    else if (path === '/me/benefits') body = { programs: [], referrals: [] };
    else if (path === '/me/waitlist') body = { waitlist: [] };
    else if (path === '/worker/me')
      body = { worker: { id, uid: 'QA123456', name: 'Alex', photoUrl: null }, salons: [] };
    else if (path === '/worker/leave') body = { leave: [] };
    else if (path === '/worker/time-entries') body = { entries: [] };
    else if (path === '/push/key') body = { enabled: false, key: null };
    await route.fulfill({
      status: path === '/admin/onboarding' ? 201 : 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => state.errors.push(error.message));
  const goto = async (path) => {
    await page.goto(`${base}${path}`);
    await page.locator('#splash').waitFor({ state: 'detached' });
  };
  const noOverflow = async () =>
    verify(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `No overflow @ ${width} ${page.url()}`,
    );
  return { context, page, state, goto, noOverflow };
}

async function signup(page) {
  await page.getByLabel('Correo electrónico', { exact: true }).fill('qa@example.test');
  await page.getByLabel('Contraseña', { exact: true }).fill('QA-password-only');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Crear la cuenta', exact: true }).click();
}

async function configure(page) {
  await page.getByLabel('Nombre de la peluquería', { exact: true }).fill('Studio QA');
  const slugInput = page.locator('input').nth(1);
  await slugInput.fill('activate');
  verify(
    await page.getByRole('button', { name: 'Siguiente', exact: true }).isDisabled(),
    'Reserved route cannot become booking URL',
  );
  await slugInput.fill('studio-qa');
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await page.getByRole('heading', { name: /Horario semanal/i }).waitFor();
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await page.getByLabel('Primer peluquero/a', { exact: true }).fill('Alex QA');
  await page.getByLabel('Primer servicio', { exact: true }).fill('Corte personalizado');
  await page.locator('select').selectOption('35');
  await page.getByLabel('Precio (€)', { exact: true }).fill('-1');
  verify(
    await page.getByRole('button', { name: 'Terminar la configuración' }).isDisabled(),
    'Invalid price is blocked',
  );
  await page.getByLabel('Precio (€)', { exact: true }).fill('18,50');
}

try {
  if (!process.env.SIGNUP_QA_CACHE_ONLY) {
    for (const width of [320, 390, 1024]) {
      for (const plan of ['free', 'pro']) {
        console.log(`Checking signup ${plan} @ ${width}px`);
        const { context, page, state, goto, noOverflow } = await fixture(width);
        await goto(`/?ref=signup-qa#precio`);
        await page.locator(`[data-plan="${plan}"] a`).click();
        await page
          .getByRole('radio', { name: plan === 'free' ? /Gratis/ : /Korttes Pro/ })
          .waitFor();
        verify(
          await page
            .getByRole('radio', { name: plan === 'free' ? /Gratis/ : /Korttes Pro/ })
            .isChecked(),
          `Landing selects ${plan}`,
        );
        await noOverflow();
        if (width === 390)
          await page.screenshot({ path: `${output}register-${plan}-mobile.png`, fullPage: true });
        await signup(page);
        await page.getByLabel('Nombre de la peluquería').waitFor();
        verify(
          new URL(page.url()).searchParams.get('plan') === plan,
          'Plan survives immediate signup',
        );
        verify(
          state.signupReturns[0] === `${new URL(base).origin}/login?plan=${plan}`,
          'Confirmation return has chosen plan',
        );
        verify(
          !state.requests.find((req) => req.path === '/billing/checkout'),
          'Signup never starts payment',
        );
        await configure(page);
        await noOverflow();
        await page.getByRole('button', { name: 'Terminar la configuración' }).click();
        await page.waitForURL(plan === 'free' ? '**/panel' : '**/activate');
        const provisioning = state.requests.filter((req) => req.path === '/admin/onboarding');
        verify(
          provisioning.length === 1 && !('plan' in provisioning[0].body),
          'One atomic Free provisioning call; no plan injection',
        );
        verify(
          provisioning[0].body.service.durationMinutes === 35 &&
            provisioning[0].body.service.priceCents === 1850,
          'Custom service values retained',
        );
        verify(
          !state.requests.some(
            (req) =>
              req.method === 'POST' &&
              ['/admin/salon', '/admin/stylists', '/admin/services'].includes(req.path),
          ),
          'No fragmented onboarding writes',
        );
        verify(
          !state.requests.find((req) => req.path === '/billing/checkout'),
          'Onboarding never starts automatic checkout',
        );
        if (plan === 'pro') {
          await page.getByPlaceholder('Código de descuento').fill('HOLA1MES');
          await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
          await page.getByText('Código aplicado', { exact: true }).waitFor();
          verify(
            await page.getByText(/Se solicitará una tarjeta/).isVisible(),
            'Zero-price promotion explains card and renewal',
          );
          await page.getByRole('link', { name: 'Continuar con Gratis' }).click();
          await page.waitForURL('**/panel');
          verify(
            !state.requests.find((req) => req.path === '/billing/checkout'),
            'Free fallback never pays',
          );
        }
        verify(state.errors.length === 0, `No browser errors: ${state.errors}`);
        await context.close();
      }
    }

    for (const plan of ['free', 'pro']) {
      const { context, page, state, goto } = await fixture(390, { confirmation: true });
      await goto(`/register?plan=${plan}`);
      await signup(page);
      await page
        .getByRole('status')
        .filter({ hasText: 'Revisa tu correo para confirmar' })
        .waitFor();
      verify(new URL(page.url()).pathname === '/register', 'No email confirmation bypass');
      await page.getByRole('link', { name: 'Entrar', exact: true }).click();
      await page.getByRole('heading', { name: /Accede a tu panel/i }).waitFor();
      verify(new URL(page.url()).searchParams.get('plan') === plan, 'Login retains plan');
      await page.getByLabel('Correo electrónico', { exact: true }).fill('qa@example.test');
      await page.getByLabel('Contraseña', { exact: true }).fill('QA-password-only');
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.getByLabel('Nombre de la peluquería').waitFor();
      verify(
        new URL(page.url()).searchParams.get('plan') === plan,
        'Password login after confirmation retains plan',
      );
      verify(
        !state.requests.some((req) => req.path === '/billing/checkout'),
        'Confirmed login still never bills',
      );
      await context.close();
      const returned = await fixture(390, { signedIn: true });
      await returned.goto(`/login?plan=${plan}`);
      await returned.page.getByLabel('Nombre de la peluquería').waitFor();
      verify(
        new URL(returned.page.url()).searchParams.get('plan') === plan,
        'Email callback with restored session retains plan',
      );
      await returned.context.close();
    }

    for (const plan of ['free', 'pro']) {
      const { context, page, goto } = await fixture();
      await goto(`/register?plan=${plan}`);
      await page.getByRole('button', { name: 'Google QA' }).click();
      await page.getByLabel('Nombre de la peluquería').waitFor();
      verify(new URL(page.url()).searchParams.get('plan') === plan, 'Google signup retains plan');
      await context.close();
    }

    for (const next of ['/mis-reservas', '/trabajador?invite=QA123']) {
      const { context, page, state, goto } = await fixture();
      await goto(`/register?plan=pro&next=${encodeURIComponent(next)}`);
      verify(
        (await page.getByRole('radio').count()) === 0,
        'Customer/worker registration has no business plans',
      );
      await signup(page);
      await page.waitForURL((url) => url.pathname === next.split('?')[0]);
      verify(
        !state.requests.some(
          (req) => req.path.startsWith('/billing') || req.path === '/admin/onboarding',
        ),
        'Customer/worker never provisions paid salon',
      );
      if (next.includes('invite'))
        verify(
          new URL(page.url()).searchParams.get('invite') === 'QA123',
          'Worker invitation retained',
        );
      verify(state.errors.length === 0, `Role page errors: ${state.errors}`);
      await context.close();
    }

    for (const role of ['customer', 'worker']) {
      const f = await fixture(390, { signedIn: true, role });
      await f.goto('/login');
      await f.page.waitForURL(
        (url) => url.pathname === (role === 'customer' ? '/mis-reservas' : '/trabajador'),
      );
      verify(
        !f.state.requests.some((req) => req.path.startsWith('/billing')),
        'Default login retains existing free account role',
      );
      await f.context.close();
      const business = await fixture(390, { signedIn: true, role });
      await business.goto('/acceso');
      await business.page.getByRole('link', { name: 'Gestionar mi negocio' }).click();
      await business.page.getByLabel('Nombre de la peluquería').waitFor();
      verify(
        new URL(business.page.url()).searchParams.get('plan') === 'free',
        'Business chooser supports dual-role onboarding on Free',
      );
      await business.context.close();
    }

    const unauthenticated = await fixture();
    await unauthenticated.goto('/activate');
    await unauthenticated.page.getByRole('heading', { name: /Accede a tu panel/i }).waitFor();
    verify(
      new URL(unauthenticated.page.url()).searchParams.get('plan') === 'pro',
      'Direct upgrade redirects to business login with Pro intent',
    );
    await unauthenticated.page.getByRole('link', { name: 'Regístrate' }).click();
    await unauthenticated.page.getByRole('radio', { name: /Korttes Pro/ }).waitFor();
    verify(
      await unauthenticated.page.getByRole('radio', { name: /Korttes Pro/ }).isChecked(),
      'Login-to-register keeps direct upgrade intent',
    );
    await unauthenticated.context.close();

    for (const options of [
      { signedIn: true, salon: true },
      { signedIn: true, salon: true, pro: true },
      { signedIn: true, role: 'customer' },
      { signedIn: true, role: 'worker' },
    ]) {
      const f = await fixture(390, options);
      await f.goto('/register?plan=pro');
      const destination = !options.salon ? '/onboarding' : options.pro ? '/panel' : '/activate';
      await f.page.waitForURL((url) => url.pathname === destination);
      verify(
        new URL(f.page.url()).pathname === destination,
        'Existing account resolves server-owned salon entitlement',
      );
      if (!options.salon)
        verify(
          new URL(f.page.url()).searchParams.get('plan') === 'pro',
          'Existing customer/worker may create business without losing selection',
        );
      verify(
        !f.state.requests.some((req) => req.method === 'POST'),
        'Existing-account resolution makes no writes',
      );
      await f.context.close();
    }

    const retry = await fixture(390, { signedIn: true });
    await retry.goto('/onboarding?plan=pro');
    await configure(retry.page);
    retry.state.onboardingError = true;
    await retry.page.getByRole('button', { name: 'Terminar la configuración' }).click();
    await retry.page.getByText(/No se ha podido completar la configuración/).waitFor();
    verify(!retry.state.salon, 'Failed onboarding does not claim a salon');
    retry.state.onboardingError = false;
    await retry.page.getByRole('button', { name: 'Terminar la configuración' }).click();
    await retry.page.waitForURL('**/activate');
    verify(Boolean(retry.state.salon), 'Retry retains input and completes');
    await retry.context.close();

    const changePlan = await fixture(390, { signedIn: true });
    await changePlan.goto('/onboarding?plan=pro');
    await configure(changePlan.page);
    await changePlan.page.getByRole('radio', { name: /Gratis/ }).check();
    await changePlan.page.getByRole('button', { name: 'Terminar la configuración' }).click();
    await changePlan.page.waitForURL('**/panel');
    verify(
      !changePlan.state.requests.some((r) => r.path === '/billing/checkout'),
      'Onboarding allows changing Pro intent back to Free',
    );
    await changePlan.context.close();

    const errors = await fixture(390, { signedIn: true, salon: true });
    errors.state.billingError = true;
    await errors.goto('/activate');
    await errors.page.getByRole('alert').waitFor();
    verify(
      await errors.page.getByRole('button', { name: 'Continuar con Stripe' }).isDisabled(),
      'Billing error fails closed',
    );
    errors.state.billingError = false;
    await errors.page.getByRole('button', { name: 'Reintentar' }).click();
    await errors.page.getByRole('button', { name: 'Continuar con Stripe' }).waitFor();
    await errors.page.waitForFunction(
      () =>
        ![...document.querySelectorAll('button')].find(
          (b) => b.textContent === 'Continuar con Stripe',
        )?.disabled,
    );
    errors.state.checkoutInvalid = true;
    await errors.page.getByRole('button', { name: 'Continuar con Stripe' }).click();
    await errors.page.getByText('No se ha podido iniciar el pago', { exact: true }).waitFor();
    verify(
      new URL(errors.page.url()).pathname === '/activate',
      'Malformed checkout never announces activation',
    );
    errors.state.checkoutInvalid = false;
    await errors.page.getByRole('button', { name: 'Continuar con Stripe' }).click();
    await errors.page.waitForURL('https://checkout.stripe.com/c/pay/qa');
    verify(
      errors.state.requests.filter((r) => r.path === '/billing/checkout').length === 2,
      'Checkout only occurs after explicit confirmation',
    );
    await errors.context.close();

    const pastDue = await fixture(390, { signedIn: true, salon: true });
    pastDue.state.pastDue = true;
    await pastDue.goto('/activate');
    await pastDue.page.getByRole('button', { name: 'Gestionar pago y facturas' }).click();
    await pastDue.page.waitForURL('https://checkout.stripe.com/portal/qa');
    verify(
      !pastDue.state.requests.some((r) => r.path === '/billing/checkout'),
      'Past-due subscription uses portal, not a duplicate checkout',
    );
    await pastDue.context.close();

    const cancel = await fixture(390, { signedIn: true, salon: true });
    await cancel.goto('/activate?checkout=cancelled');
    await cancel.page.getByRole('link', { name: 'Continuar con Gratis' }).click();
    await cancel.page.waitForURL('**/panel');
    verify(
      !cancel.state.requests.some((r) => r.path === '/billing/checkout'),
      'Cancelled checkout retains Free access',
    );
    await cancel.goto('/activate?checkout=success');
    await cancel.page.getByRole('status').filter({ hasText: 'Estamos confirmando' }).waitFor();
    verify(
      await cancel.page.getByRole('button', { name: 'Continuar con Stripe' }).isDisabled(),
      'Success query alone cannot grant Pro or duplicate checkout',
    );
    await cancel.context.close();

    const recovery = await fixture();
    await recovery.goto('/login?plan=pro');
    await recovery.page.getByRole('link', { name: '¿Has olvidado tu contraseña?' }).click();
    await recovery.page.getByRole('heading', { name: /Recupera tu contraseña/i }).waitFor();
    await recovery.page.getByLabel('Correo electrónico').fill('qa@example.test');
    await recovery.page.getByRole('button', { name: 'Enviar enlace' }).click();
    await recovery.page.getByText('Revisa tu correo', { exact: true }).waitFor();
    verify(
      recovery.state.recoveryReturns[0] === `${new URL(base).origin}/nueva-contrasena?plan=pro`,
      'Password reset email preserves Pro intent',
    );
    await recovery.context.close();
    const changedPassword = await fixture(390, { signedIn: true });
    await changedPassword.goto('/nueva-contrasena?plan=pro');
    await changedPassword.page
      .getByLabel('Contraseña nueva', { exact: true })
      .fill('QA-password-updated');
    await changedPassword.page
      .getByLabel('Repite la contraseña', { exact: true })
      .fill('QA-password-updated');
    await changedPassword.page.getByRole('button', { name: 'Guardar contraseña' }).click();
    await changedPassword.page.getByLabel('Nombre de la peluquería').waitFor();
    verify(
      new URL(changedPassword.page.url()).searchParams.get('plan') === 'pro',
      'Password recovery callback keeps business plan selection',
    );
    await changedPassword.context.close();
  }

  const switching = await fixture(390, { signedIn: true, salon: true, pro: true });
  await switching.goto('/panel/settings/billing');
  await switching.page
    .getByText('Korttes Pro: equipo y citas ilimitadas, herramientas avanzadas incluidas.', {
      exact: true,
    })
    .waitFor();
  await switching.page.locator('nav a[href="/panel/settings"]').click();
  await switching.page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await switching.page.getByRole('heading', { name: /Accede a tu panel/i }).waitFor();
  switching.state.pro = false;
  switching.state.salon.subscriptionStatus = 'none';
  switching.state.salon.currentPeriodEnd = null;
  await switching.page.getByLabel('Correo electrónico', { exact: true }).fill('qa@example.test');
  await switching.page.getByLabel('Contraseña', { exact: true }).fill('QA-password-only');
  await switching.page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await switching.page.waitForURL('**/panel');
  await switching.page.locator('nav a[href="/panel/settings"]').click();
  await switching.page.locator('a[href="/panel/settings/billing"]').click();
  await switching.page
    .getByText('Gratis: 1 profesional, 30 citas al mes y sin tarjeta.', { exact: true })
    .waitFor();
  verify(
    !(await switching.page.getByRole('button', { name: 'Cancelar la suscripción' }).count()),
    'Sign-out clears cached paid-plan data before next session',
  );

  await switching.page.evaluate(async () => {
    const api = await import('/src/lib/api.ts');
    api.clearMeCache();
  });
  switching.state.delayMe = true;
  const oldRequest = switching.page.evaluate(async () => (await import('/src/lib/api.ts')).getMe());
  await new Promise((resolve) => setTimeout(resolve, 200));
  switching.state.salon.id = stylistId;
  await switching.page.evaluate(async () => (await import('/src/lib/api.ts')).clearMeCache());
  const fresh = await switching.page.evaluate(async () =>
    (await import('/src/lib/api.ts')).getMe(),
  );
  await oldRequest;
  const retained = await switching.page.evaluate(async () =>
    (await import('/src/lib/api.ts')).getMe(),
  );
  verify(
    fresh.salon.id === stylistId && retained.salon.id === stylistId,
    'Late prior-session response cannot overwrite fresh account cache',
  );
  await switching.context.close();

  console.log(
    process.env.SIGNUP_QA_CACHE_ONLY
      ? `PASS: ${checks} account-cache isolation checks at 390px. Auth/API transports mocked.`
      : `PASS: ${checks} signup/onboarding/billing flow checks; 320, 390 and 1024px. All Auth/API/Stripe transports mocked.`,
  );
} finally {
  await browser.close();
}
