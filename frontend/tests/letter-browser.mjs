import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD, QA_IMAGE } = process.env;
assert.ok(QA_PASSWORD && QA_IMAGE);
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(4000);
const button = (name) => page.getByRole('button', { name, exact: true });
const click = (name) => button(name).click();
const field = (name) => page.locator('dialog[open] [name="' + name + '"]');
const show = (text) => page.getByText(text, { exact: true }).first().waitFor();
const fit = async () =>
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open],.emp-directory')].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
    ),
  );
async function login(user) {
  await page.goto(process.env.QA_ORIGIN + '/letters');
  await page.fill('#username', user);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
  await button('Register letter').waitFor();
}
try {
  await login('qaowner');
  await show('No letters yet');
  await click('Register letter');
  await page.getByLabel('Letter date calendar').selectOption('BS');
  await page.getByPlaceholder('YYYY-MM-DD').fill('2081-01-01');
  await field('sender_reference').fill('EXT-42');
  await field('party').fill('Department of Education');
  await field('subject').fill('Request for annual report');
  await field('scan').setInputFiles(QA_IMAGE);
  await click('OK');
  await click('Save letter');
  const ref = 'OFF/IN/2024/0001';
  await show(ref);
  await show('1 file');
  await fit();
  await click('Attachments for ' + ref);
  await click('Preview');
  await page.locator('.letter-preview').evaluate((img) => img.decode());
  await page.locator('dialog dialog').getByRole('button', { name: 'Close' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), click('Download')]);
  assert.equal(await download.failure(), null);
  await click('Archive');
  await page.locator('dialog dialog').getByRole('button', { name: 'Archive', exact: true }).click();
  await show('Attachments (0)');
  await click('Show archived files');
  await click('Restore');
  await page.locator('dialog dialog').getByRole('button', { name: 'Restore' }).click();
  await show('Attachments (1)');
  await click('Edit letter');
  assert.equal(await field('reference').count(), 0);
  await field('status').selectOption('In review');
  await field('remarks').fill('Waiting for review');
  await click('Save changes');
  await show('In review');
  await click('Filters');
  await field('status').selectOption('In review');
  await page.getByLabel('From calendar').selectOption('BS');
  await page.getByLabel('From', { exact: true }).fill('2081-01-01');
  await page.locator('dialog input[type=date]').fill('2024-04-12');
  await click('Apply filters');
  await page.getByText(/Reversed date range/).waitFor();
  await page.locator('dialog input[type=date]').fill('2024-04-13');
  await click('Apply filters');
  await show(ref);
  await click('Reset filters');
  await click('Outgoing');
  await show('No matching letters');
  await click('Register letter');
  assert.equal(await field('direction').inputValue(), 'OUT');
  assert.equal(await field('sender_reference').count(), 0);
  await page.locator('dialog input[type=date]').fill('2024-04-15');
  await field('party').fill('Community office');
  await field('subject').fill('Annual report response');
  await field('reference').fill(ref.toLowerCase());
  await click('Save letter');
  await page.getByText(/already registered/).waitFor();
  await field('reference').fill('wecan-234');
  await click('Save letter');
  await show('WECAN-234');
  await show('2 letters');
  await fit();
  if (process.env.QA_SHOTS) await page.screenshot({ path: process.env.QA_SHOTS + '/letters.png' });
  await page.setViewportSize({ width: 375, height: 812 });
  await fit();
  if (process.env.QA_SHOTS)
    await page.screenshot({ path: process.env.QA_SHOTS + '/letters-mobile.png' });
  await page.getByText('WECAN-234', { exact: true }).click();
  await click('Edit letter');
  await fit();
  assert.deepEqual(await field('status').locator('option').allTextContents(), [
    'Draft',
    'Sent',
    'Cancelled',
  ]);
  await field('status').selectOption('Sent');
  await click('Save changes');
  await show('Sent');
  await page.getByText('WECAN-234', { exact: true }).click();
  await click('Edit letter');
  assert.equal(await field('party').isEditable(), false);
  await field('status').selectOption('Delivered');
  await click('Save changes');
  await show('Delivered');
  await page.getByText('WECAN-234', { exact: true }).click();
  await click('History');
  await page
    .locator('dialog')
    .getByText(/update ·/)
    .first()
    .waitFor();
  await click('Archive letter');
  await click('Archive');
  await show('1 letter');
  await click('Archived letters');
  await page.getByText('WECAN-234', { exact: true }).click();
  await click('Restore letter');
  await click('Restore');
  await show('No archived letters');
  await click('Back to current');
  await page.getByRole('searchbox').fill('EXT-42');
  await show('1 letter');
  await page.setViewportSize({ width: 1280, height: 800 });
  await click('Sign out');
  await button('Sign in').waitFor();
  await login('qastaff');
  await show('2 letters');
  assert.equal(await button('Archived letters').count(), 0);
  await click('Attachments for ' + ref);
  await field('scan').waitFor();
  assert.equal(await button('History').count(), 0);
  assert.equal(await button('Archive letter').count(), 0);
  await click('Edit letter');
  await field('status').selectOption('Closed');
  await click('Save changes');
  await show('Closed');
  await click('Register letter');
  await page.locator('dialog input[type=date]').fill('2025-04-15');
  await field('party').fill('Test office');
  await field('subject').fill('Notice');
  await field('scan').setInputFiles({
    name: 'invalid.png',
    mimeType: 'image/png',
    buffer: Buffer.from('invalid'),
  });
  await page.getByText(/Unreadable file/).waitFor();
  await page.locator('dialog dialog').getByRole('button', { name: 'Cancel' }).click();
  await click('Save letter');
  await show('3 letters');
  await click('Attachments for OFF/IN/2025/0001');
  await field('scan').setInputFiles(QA_IMAGE);
  await click('OK, upload');
  await page.locator('dialog').getByText('portrait.png uploaded.').waitFor();
  await show('Attachments (1)');
  await click('Close');
  await show('3 letters');
  assert.deepEqual(errors, []);
  console.log('Letter desktop, mobile, owner and staff workflows passed.');
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600));
  throw e;
} finally {
  await browser.close();
}
