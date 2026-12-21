// Change-password flow on the disposable office created by employee-preview.py. Never point at real data.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD);
const origin = 'http://127.0.0.1:5181';
const fresh = 'Fresh-' + QA_PASSWORD.slice(0, 12) + '-9q';
const browser = await chromium.launch();
const errors = [];
async function open(width = 1280) {
  const context = await browser.newContext({ viewport: { width, height: 860 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  return page;
}
async function login(page, username, password) {
  await page.goto(origin + '/');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
const visible = (page) => page.locator('.admin-sidebar:not(.admin-sidebar-drawer)');
try {
  // Staff signs in twice; the second session changes the password.
  const other = await open();
  await login(other, 'qastaff', QA_PASSWORD);
  await other.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  const page = await open();
  await login(page, 'qastaff', QA_PASSWORD);
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await visible(page).getByRole('button', { name: 'Change password' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change password' });
  const fill = async (current, next, confirm) => {
    await dialog.getByLabel('Current password').fill(current);
    await dialog.getByLabel('New password', { exact: true }).fill(next);
    await dialog.getByLabel('Confirm new password').fill(confirm);
    await dialog.getByRole('button', { name: 'Change password' }).click();
  };
  await fill(QA_PASSWORD, fresh, fresh + 'x');
  await dialog.getByText('The two new passwords do not match.').waitFor();
  await fill('not-the-password', fresh, fresh);
  await dialog.getByText('Incorrect password.').waitFor();
  await fill(QA_PASSWORD, 'password', 'password');
  await dialog.getByRole('alert').waitFor();
  assert.match(await dialog.getByRole('alert').innerText(), /common|short/i);
  await dialog.getByLabel('Show passwords').check();
  assert.equal(await dialog.getByLabel('Current password').getAttribute('type'), 'text');
  await fill(QA_PASSWORD, fresh, fresh);
  const done = page.getByRole('dialog', { name: 'Password changed' });
  await done.getByText(/signed out/).waitFor();
  await done.getByRole('button', { name: 'Done' }).click();
  // This session stays signed in; the other one is signed out.
  await page.reload();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await other.reload();
  await other.locator('#username').waitFor();
  // The old password no longer works; the new one does.
  const third = await open(375);
  await login(third, 'qastaff', QA_PASSWORD);
  await third.getByText('Check your username and password.').waitFor();
  await third.fill('#password', fresh);
  await third.getByRole('button', { name: 'Sign in', exact: true }).click();
  await third.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  // Mobile: reachable from the menu drawer and fits the screen.
  await third.getByRole('button', { name: 'Open menu' }).click();
  await third
    .locator('.admin-sidebar-drawer')
    .getByRole('button', { name: 'Change password' })
    .click();
  await third.getByRole('dialog', { name: 'Change password' }).waitFor();
  assert.ok(await third.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // The owner sees the change in the Audit log.
  const owner = await open();
  await login(owner, 'qaowner', QA_PASSWORD);
  await owner.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await owner.goto(origin + '/audit');
  await owner.getByText('Password change').first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Change password: mismatch, wrong current, weak, success, other sessions signed out, audit passed.',
  );
} finally {
  await browser.close();
}
