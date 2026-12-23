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
  await page.goto(process.env.QA_ORIGIN + '/documents');
  await page.fill('#username', user);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
  await button('Upload file').waitFor();
}
const fill = async (name, file = QA_IMAGE) => {
  await click('Upload file');
  await field('file').setInputFiles(file);
  await click('OK');
  await field('title').fill(name);
  await field('category').fill('Document test');
};
const preview = async (n) =>
  page.getByAltText('Document page ' + n).evaluate((img) => img.decode());
const pick = async (kind, search) => {
  await page.getByRole('combobox', { name: 'Link to' }).selectOption(kind);
  await click('Select ' + kind);
  if (kind === 'employee') {
    await click('Next');
    await page.getByText(/Page 2/).waitFor();
    await click('Previous');
    await page.getByText(/Page 1/).waitFor();
  }
  await page.getByLabel('Search ' + kind + 's').fill(search);
  await page.locator('.doc-results button').filter({ hasText: search }).first().click();
};
try {
  await import('./local-session.mjs');
  const { signIn, signOut } = await import('../src/api/session.js');
  const { saveLetter } = await import('../src/features/letters/api.js');
  const { saveExpense } = await import('../src/features/expenses/api.js');
  await signIn('qaowner', QA_PASSWORD);
  await saveLetter(null, {
    direction: 'OUT',
    date: '2025-04-01',
    party: 'Test company',
    subject: 'Document request',
  });
  await saveExpense(null, {
    title: 'Document shipment',
    amount: '200',
    category: 'Post',
    payment_method: 'Cash',
    date: '2025-01-01',
  });
  await signOut();
  await login('qaowner');
  await fill('Office policy', process.env.QA_PDF);
  await click('OK, upload');
  await click('Preview Office policy');
  await preview(1);
  await click('Next');
  await preview(2);
  await click('Next');
  await page.getByText(/invalid page/i).waitFor();
  await click('Previous');
  await preview(2);
  const [file] = await Promise.all([page.waitForEvent('download'), click('Download')]);
  assert.equal(await file.failure(), null);
  await click('History');
  await page
    .getByText(/download ·/)
    .first()
    .waitFor();
  await click('Edit details');
  await field('title').fill('Office policy 2026');
  await field('description').fill('Internal handbook');
  await click('Save changes');
  await button('Preview Office policy 2026').waitFor();
  await fill('Employee certificate');
  await pick('employee', 'Asha Karki');
  await click('OK, upload');
  await click('Preview Employee certificate');
  await preview(1);
  await click('Details');
  await page.locator('dd').filter({ hasText: 'Asha Karki' }).waitFor();
  await click('Close');
  await fill('Shipping receipt');
  await pick('expense', 'Document shipment');
  await click('OK, upload');
  await button('Preview Shipping receipt').waitFor();
  await click('Filters');
  await field('category').fill('Document test');
  await page.getByLabel('Uploaded from calendar').selectOption('BS');
  await page.getByLabel('Uploaded from', { exact: true }).fill('2080-01-01');
  await click('Apply filters');
  await show('3 documents');
  await fit();
  if (process.env.QA_SHOTS)
    await page.screenshot({ path: process.env.QA_SHOTS + '/documents.png' });
  await page.setViewportSize({ width: 375, height: 812 });
  await fit();
  if (process.env.QA_SHOTS)
    await page.screenshot({ path: process.env.QA_SHOTS + '/documents-mobile.png' });
  await click('Reset filters');
  await page.getByRole('searchbox').fill('Internal handbook');
  await show('1 document');
  await click('Preview Office policy 2026');
  await preview(1);
  await fit();
  await click('Archive document');
  await click('Archive');
  await show('No matching documents');
  await click('Archived');
  await click('Details for Office policy 2026');
  assert.equal(await button('Download').count(), 0);
  await click('Restore document');
  await click('Restore');
  await show('No matching documents');
  await click('Current');
  await show('1 document');
  await page.setViewportSize({ width: 1280, height: 800 });
  await click('Sign out');
  await button('Sign in').waitFor();
  await login('qastaff');
  await page.getByRole('searchbox').fill('Document test');
  await show('1 document');
  await page.route(
    '**/documents/*/preview/**',
    (route) => route.fulfill({ status: 409, body: '{}' }),
  );
  await click('Preview Shipping receipt');
  await page.getByText(/File verification failed/).waitFor();
  await page.unroute('**/documents/*/preview/**');
  await click('Close');
  await click('Preview Shipping receipt');
  await preview(1);
  for (const name of ['Edit details', 'History', 'Archive document', 'Archived'])
    assert.equal(await button(name).count(), 0);
  await click('Close');
  await page.setViewportSize({ width: 375, height: 812 });
  await click('Upload file');
  await field('file').setInputFiles({
    name: 'bad.png',
    mimeType: 'image/png',
    buffer: Buffer.from('bad'),
  });
  await page.getByText(/Unreadable/).waitFor();
  assert.ok(await button('OK').isDisabled());
  await page.locator('dialog dialog').getByRole('button', { name: 'Cancel' }).click();
  await field('file').setInputFiles(QA_IMAGE);
  await click('OK');
  await field('title').fill('Staff attachment');
  await field('category').fill('Document test');
  assert.deepEqual(
    await page.getByRole('combobox', { name: 'Link to' }).locator('option').allTextContents(),
    ['Expense', 'Letter'],
  );
  await click('OK, upload');
  await page.getByText(/Select a linked record/).waitFor();
  await pick('letter', 'Document request');
  await fit();
  await click('OK, upload');
  await button('Preview Staff attachment').waitFor();
  await click('Filters');
  await page.getByRole('combobox', { name: 'Linked record' }).selectOption('letter');
  await click('Select letter');
  await page.locator('.doc-results button').filter({ hasText: 'Document request' }).first().click();
  await click('Apply filters');
  await show('1 document');
  await button('Preview Staff attachment').waitFor();
  assert.deepEqual(errors, []);
  console.log('Document owner and staff browser workflows passed on desktop and mobile.');
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-630));
  throw e;
} finally {
  await browser.close();
}
