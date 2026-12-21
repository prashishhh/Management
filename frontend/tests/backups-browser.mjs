// Browser flow on the disposable office created by employee-preview.py. Never point at real data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD, QA_SHOTS, OFFICE_DATA, QA_PYTHON } = process.env;
assert.ok(QA_PASSWORD && OFFICE_DATA && QA_PYTHON);
const backend = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend');
const origin = 'http://127.0.0.1:5181';
const browser = await chromium.launch();
const page = await browser.newPage({ acceptDownloads: true });
page.setDefaultTimeout(15000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
const dialog = page.getByRole('dialog');
async function capture(name, width) {
  await page.setViewportSize({ width, height: width < 500 ? 812 : 860 });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open],.admin-panel,.login-panel')].every(
          (element) => element.scrollWidth <= element.clientWidth + 2,
        ),
    ),
    'Overflow at ' + name,
  );
  if (QA_SHOTS) await page.screenshot({ path: join(QA_SHOTS, name + '.png'), fullPage: true });
}
async function login(username) {
  await page.fill('#username', username);
  await page.fill('#password', QA_PASSWORD);
  await button('Sign in').click();
}
try {
  await page.goto(origin + '/');
  await page.locator('#username').waitFor();
  await capture('login', 1280);
  await capture('login-phone', 375);
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.fill('#username', 'qaowner');
  await page.fill('#password', 'wrong-password');
  await button('Sign in').click();
  await page.getByRole('alert').waitFor();
  await login('qastaff');
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Backups' }).count(), 0);
  await page.goto(origin + '/backups');
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Sign out' }).first().click();

  await login('qaowner');
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.getByText('Backups not enabled').first().waitFor();
  await capture('dashboard', 1360);
  await capture('dashboard-phone', 375);
  await page.setViewportSize({ width: 1360, height: 860 });

  await page
    .getByRole('navigation', { name: 'Office navigation' })
    .first()
    .getByRole('link', { name: 'Backups' })
    .click();
  await page.getByRole('heading', { name: 'Backup & recovery' }).waitFor();
  await page.getByText('No backups yet').waitFor();
  await button('Enable backups').click();
  await button('Enable and show code', dialog).click();
  const code = (await page.getByTestId('recovery-code').innerText()).trim();
  assert.ok(code.length > 20);
  assert.ok(await button('Done', dialog).isDisabled());
  await capture('backups-code', 375);
  await dialog.getByLabel('I saved the recovery code offline').check();
  await button('Done', dialog).click();
  await page.getByText('Backups enabled. Create your first backup.').waitFor();
  await button('Create and verify backup').click();
  await button('Create and verify', dialog).click();
  await page.getByText('Backup created and verified.').waitFor();
  await page.getByText('Local backup verified').waitFor();
  const restoreRow = page.getByRole('button', { name: /^Restore \d{8}T/ });
  await restoreRow.first().waitFor();
  const download = page.waitForEvent('download');
  await page
    .getByRole('link', { name: /^Download / })
    .first()
    .click();
  const file = await (await download).path();
  assert.ok(file);
  await page.getByRole('searchbox').fill('icloud');
  await page.getByText('No matching backups').waitFor();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await capture('backups', 1360);
  await capture('backups-phone', 375);
  await page.setViewportSize({ width: 1360, height: 860 });

  // Restore needs verification, acknowledgement and the exact word RESTORE.
  await restoreRow.first().click();
  await dialog.getByLabel('Recovery code').fill('WRONG');
  await button('Verify and preview', dialog).click();
  await dialog.getByRole('alert').waitFor();
  await dialog.getByLabel('Recovery code').fill(code);
  await button('Verify and preview', dialog).click();
  await dialog.getByText('Verified').waitFor();
  const restore = button('Restore this backup', dialog);
  assert.ok(await restore.isDisabled());
  await dialog.getByLabel('Type RESTORE to confirm').fill('RESTORE');
  assert.ok(await restore.isDisabled());
  await dialog.getByLabel(/I understand/).check();
  await dialog.getByLabel('Type RESTORE to confirm').fill('restore');
  assert.ok(await restore.isDisabled());
  await dialog.getByLabel('Type RESTORE to confirm').fill('RESTORE');
  await capture('backups-restore', 1360);
  await capture('backups-restore-phone', 375);
  await page.setViewportSize({ width: 1360, height: 860 });
  await restore.click();
  await page.getByRole('heading', { name: 'Office restored' }).waitFor();
  await button('Continue to sign in').click();
  await page.locator('#username').waitFor();

  // The office database disappears: the app shows recovery instead of sign-in.
  renameSync(OFFICE_DATA, OFFICE_DATA + '-lost');
  await page.goto(origin + '/');
  await page.getByRole('heading', { name: 'Office database missing' }).waitFor();
  await page.getByText('Quit and reopen WeCan Management').waitFor();
  await capture('recovery-no-link', 375);
  const token = execFileSync(QA_PYTHON, ['office_backup.py', 'setup-token'], {
    cwd: backend,
    env: process.env,
    encoding: 'utf8',
  }).trim();
  await page.goto(origin + '/#setup=' + token);
  await button('Restore from a backup').click();
  assert.equal(page.url(), origin + '/');
  await dialog.getByLabel('Restore point').selectOption({ label: 'Import a .wcb file…' });
  await dialog.getByLabel('Encrypted backup file').setInputFiles({
    name: 'office.wcb',
    mimeType: 'application/octet-stream',
    buffer: (await import('node:fs')).readFileSync(file),
  });
  await dialog.getByLabel('Recovery code').fill(code);
  await button('Verify and preview', dialog).click();
  await dialog.getByText('Verified').waitFor();
  await capture('recovery-restore', 1280);
  await dialog.getByLabel(/I understand/).check();
  await dialog.getByLabel('Type RESTORE to confirm').fill('RESTORE');
  await button('Restore this backup', dialog).click();
  await button('Continue to sign in').click();
  await login('qaowner');
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.getByText('All caught up.').waitFor();
  assert.deepEqual(errors, []);
} catch (error) {
  console.log(errors, (await page.locator('body').innerText()).slice(-800));
  if (QA_SHOTS) await page.screenshot({ path: join(QA_SHOTS, 'failure.png'), fullPage: true });
  throw error;
} finally {
  await browser.close();
}
console.log('Backup browser flow, restore safeguards and offline recovery passed.');
