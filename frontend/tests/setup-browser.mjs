// First run on a disposable office with no accounts: create the owner in the new interface.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD, QA_SHOTS, QA_PYTHON } = process.env;
assert.ok(QA_PASSWORD && QA_PYTHON);
const backend = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend');
const origin = 'http://127.0.0.1:5181';
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const shot = async (name, width = 1280) => {
  await page.setViewportSize({ width, height: width < 500 ? 812 : 860 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (QA_SHOTS) await page.screenshot({ path: join(QA_SHOTS, name + '.png'), fullPage: true });
};
try {
  await page.goto(origin + '/');
  await page.getByRole('heading', { name: 'Set up your office' }).waitFor();
  await page.getByText('Open WeCan Management from Applications on this Mac.').waitFor();
  const token = execFileSync(QA_PYTHON, ['office_backup.py', 'setup-token'], {
    cwd: backend,
    env: process.env,
    encoding: 'utf8',
  }).trim();
  assert.ok(token);
  await page.goto('about:blank');
  await page.goto(origin + '/#setup=' + token);
  const form = page.getByRole('form', { name: 'Create owner account' });
  await form.waitFor();
  assert.equal(page.url(), origin + '/', 'token removed from the address bar');
  await shot('setup');
  await shot('setup-phone', 375);
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.fill('#username', 'firstowner');
  await page.fill('#password', 'password');
  await page.fill('#confirm', 'different');
  await page.getByRole('button', { name: 'Create owner account' }).click();
  await page.getByText('The two passwords do not match.').waitFor();
  await page.fill('#confirm', 'password');
  await page.getByRole('button', { name: 'Create owner account' }).click();
  await page
    .getByRole('alert')
    .filter({ hasText: /common|short/ })
    .waitFor();
  await page.fill('#password', QA_PASSWORD);
  await page.fill('#confirm', QA_PASSWORD);
  await page.getByRole('button', { name: 'Create owner account' }).click();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.getByText('Backups not enabled').first().waitFor();
  await page.getByText('firstowner').first().waitFor();
  // The setup link is single use.
  await page.goto(origin + '/');
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  assert.deepEqual(errors, []);
} catch (error) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600));
  if (QA_SHOTS) await page.screenshot({ path: join(QA_SHOTS, 'failure.png'), fullPage: true });
  throw error;
} finally {
  await browser.close();
}
console.log('First-run owner setup passed in the new interface.');
