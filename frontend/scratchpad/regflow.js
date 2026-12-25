const { chromium } = require('playwright-core');

const BASE = process.env.BASE || 'http://localhost:5174';
const stamp = Date.now();
const email = `regprobe_${stamp}@example.com`;
const username = `regprobe${stamp % 100000}`;

(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--no-sandbox'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  const logs = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') logs.push(`[console:${m.type()}] ${m.text().slice(0, 300)}`);
  });
  page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.url().includes('/api/auth/') || r.url().includes('/api/health')) {
      logs.push(`[http] ${r.request().method()} ${r.url()} -> ${r.status()}`);
    }
  });

  await page.goto(`${BASE}/welcome`, { waitUntil: 'networkidle' });
  console.log('URL start:', page.url());

  // Go to email auth and switch to create account
  await page.getByRole('button', { name: /Continue with email/i }).click();
  await page.waitForTimeout(500);
  await page.locator('.tab-button', { hasText: 'Create account' }).click();
  await page.waitForTimeout(500);

  const fields = page.locator('form.welcome-form input[name]');
  await fields.nth(0).fill('Probe User');
  await fields.nth(1).fill(username);
  await fields.nth(2).fill(email);
  await fields.nth(3).fill('TestPass123!');

  console.log('submitting...');
  await page.locator('form.welcome-form button[type="submit"]').click();

  // Wait up to 15s for either navigation or an error message
  try {
    await page.waitForURL(/\/verify-email$/, { timeout: 15000 });
    console.log('RESULT: navigated to /verify-email');
  } catch {
    console.log('RESULT: did NOT navigate to /verify-email');
  }
  await page.waitForTimeout(1500);
  console.log('URL end:', page.url());
  console.log('BODY:', (await page.locator('body').innerText()).slice(0, 600));
  console.log('LOGS:');
  logs.forEach((l) => console.log(' ', l));

  await page.screenshot({ path: '/tmp/pwtest/shots/reg_probe.png', fullPage: true });
  await browser.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
