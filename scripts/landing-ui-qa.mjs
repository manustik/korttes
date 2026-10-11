import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

// Public marketing checks only. Never authenticate or send production writes.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base = process.env.LANDING_UI_URL ?? 'http://127.0.0.1:5182';
const canonicalOrigin = process.env.LANDING_CANONICAL_ORIGIN ?? 'https://korttes.com';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Use a local preview for marketing QA');
}
const output = new URL('../design/landing/redesign/', import.meta.url).pathname;
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
    : {}),
});
let checks = 0;
const verify = (value, message) => {
  assert.ok(value, message);
  checks++;
};

try {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width < 500 ? 844 : 1000 },
      isMobile: width < 500,
      hasTouch: width < 500,
      reducedMotion: 'reduce',
    });
    await context.addInitScript(() => localStorage.setItem('korttes.lang', 'es'));
    // Fail if a marketing interaction ever attempts to mutate external data.
    const writes = [];
    await context.route('**/api/v1/**', (route) => {
      if (route.request().method() !== 'GET') writes.push(route.request().method());
      return route.fulfill({ status: 403, body: 'Marketing QA: API disabled' });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/?ref=landing-qa`);
    await page.locator('#splash').waitFor({ state: 'detached' });
    await page.evaluate(() => document.fonts.ready);
    const noOverflow = async (stage) =>
      verify(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `${stage}: horizontal overflow @ ${width}`,
      );
    await noOverflow('Initial');
    verify((await page.locator('h1').count()) === 1, 'Single page heading');
    verify((await page.title()).includes('peluquerías'), 'SEO title');
    verify(
      await page
        .locator('meta[name="description"]')
        .getAttribute('content')
        .then((v) => v.includes('gratis')),
      'Freemium SEO description',
    );
    verify(
      (await page.locator('link[rel="canonical"]').getAttribute('href'))?.replace(/\/$/, '') ===
        canonicalOrigin.replace(/\/$/, ''),
      'Canonical URL',
    );
    verify(
      (await page.locator('[data-plan="free"]').innerText()).includes('30 citas'),
      'Free quota',
    );
    verify((await page.locator('[data-plan="pro"]').innerText()).includes('16,99'), 'Pro pricing');
    verify(
      await page.evaluate(() => localStorage.getItem('korttes.ref') === 'LANDING-QA'),
      'Referral preservation',
    );
    const offers = await page
      .locator('script[type="application/ld+json"]')
      .evaluate((el) => JSON.parse(el.textContent).offers);
    verify(
      offers.some((o) => o.price === '0') && offers.some((o) => o.price === '16.99'),
      'Structured pricing data',
    );
    verify(
      (await page
        .locator('.landing-hero-copy')
        .evaluate((el) => getComputedStyle(el).animationName)) === 'none',
      'Reduced motion preference',
    );
    for (const name of ['Tus clientes', 'Tu equipo', 'Tu negocio']) {
      await page.getByRole('tab', { name, exact: true }).click();
      verify((await page.getByRole('tabpanel').count()) === 1, 'Exactly one exposed role panel');
      await noOverflow(name);
    }
    await page.getByRole('tab', { name: 'Tu negocio', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    verify(
      (await page
        .getByRole('tab', { name: 'Tus clientes', exact: true })
        .getAttribute('aria-selected')) === 'true',
      'Keyboard tabs',
    );
    await page.keyboard.press('End');
    verify(
      (await page
        .getByRole('tab', { name: 'Tu equipo', exact: true })
        .getAttribute('aria-selected')) === 'true',
      'Last keyboard tab',
    );
    await page.getByRole('tab', { name: 'Tu negocio', exact: true }).click();

    if (width <= 860) {
      await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
      verify(
        await page.getByRole('navigation', { name: 'Navegación móvil' }).isVisible(),
        'Mobile menu opens',
      );
      await page.keyboard.press('Escape');
      verify(
        !(await page.getByRole('navigation', { name: 'Navegación móvil' }).isVisible()),
        'Escape closes mobile menu',
      );
      await page.getByRole('button', { name: 'Abrir menú', exact: true }).click();
      await page
        .getByRole('navigation', { name: 'Navegación móvil' })
        .getByRole('link', { name: 'Planes', exact: true })
        .click();
      verify(
        !(await page.getByRole('navigation', { name: 'Navegación móvil' }).isVisible()),
        'Anchor closes mobile menu',
      );
      verify(page.url().endsWith('#precio'), 'Pricing anchor navigation');
    }
    await page.locator('.landing-limit-details > summary').click();
    verify(await page.locator('.landing-limit-details p').isVisible(), 'Quota explanation expands');
    await page.locator('.landing-faq-list details').first().locator('summary').click();
    verify(
      await page.locator('.landing-faq-list details').first().locator('p').isVisible(),
      'FAQ expands',
    );
    await page.locator('.landing-complete-guide > summary').click();
    verify(await page.locator('#guia-perfiles').isVisible(), 'Full guide remains available');
    await noOverflow('Expanded guide');
    for (const id of ['flujo-negocio', 'flujo-cliente', 'flujo-trabajador']) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      verify(await page.locator(`#${id}`).isVisible(), `${id} preserved`);
    }
    // Every screenshot must load, including lazy images in horizontal galleries.
    await page.locator('.landing-page img').evaluateAll(async (imgs) => {
      for (const img of imgs) {
        img.loading = 'eager';
        await img.decode().catch(() => {});
      }
    });
    const broken = await page
      .locator('.landing-page img')
      .evaluateAll((imgs) =>
        imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src),
      );
    verify(broken.length === 0, `Broken images: ${broken.join(', ')}`);
    const ids = await page.locator('[id]').evaluateAll((els) => els.map((el) => el.id));
    verify(new Set(ids).size === ids.length, 'Unique anchors');
    const legalLinks = await page
      .locator('.landing-footer a[href^="/legal/"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    verify(legalLinks.length === 4, 'Legal navigation retained');
    const signupLinks = await page
      .locator('.landing-button')
      .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
    verify(
      signupLinks.every((href) =>
        ['/register', '/register?plan=free', '/register?plan=pro'].includes(href),
      ),
      'Registration CTA routes',
    );
    await page.locator('.landing-complete-guide > summary').click();
    await page.locator('.landing-footer').getByRole('button', { name: 'ca', exact: true }).click();
    verify(
      (await page.locator('h1').innerText()).includes('sense embolics'),
      'Catalan hero translation',
    );
    verify(
      (await page.locator('[data-plan="pro"]').innerText()).includes('Sense límits'),
      'Catalan pricing translation',
    );
    await noOverflow('Catalan');
    await page.locator('.landing-footer').getByRole('button', { name: 'es', exact: true }).click();
    verify(errors.length === 0, `Browser exceptions: ${errors.join(', ')}`);
    verify(writes.length === 0, 'No API mutations');

    if (width === 1440 || width === 390) {
      await page
        .locator('.landing-faq-list details, .landing-limit-details')
        .evaluateAll((details) => {
          for (const detail of details) detail.open = false;
        });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: `${output}${width === 390 ? 'mobile' : 'desktop'}.png`,
        fullPage: true,
      });
      await page.screenshot({ path: `${output}${width === 390 ? 'mobile' : 'desktop'}-hero.png` });
      await page.locator('#precio').screenshot({
        path: `${output}${width === 390 ? 'mobile' : 'desktop'}-pricing.png`,
        style: '.landing-header { visibility: hidden; }',
      });
    }
    await context.close();
  }
  console.log(
    `PASS: ${checks} landing checks at 320, 390, 768, 1024 and 1440px; pricing, navigation, keyboard tabs, guide, images, SEO, translations and reduced motion.`,
  );
} finally {
  await browser.close();
}
