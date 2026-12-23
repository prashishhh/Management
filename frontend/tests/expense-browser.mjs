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
  await page.goto(process.env.QA_ORIGIN + '/expenses');
  await page.fill('#username', user);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
  await button('Add expense').waitFor();
}
try {
  await login('qaowner');
  await show('No expenses yet');
  await click('Add category');
  await field('name').fill('Stationery');
  await page.locator('dialog').getByRole('button', { name: 'Add category' }).click();
  await page.getByText(/Stationery added/).waitFor();
  await click('Add expense');
  await field('title').fill('Printer supplies');
  await page.getByLabel('Expense date calendar').selectOption('BS');
  await page.getByPlaceholder('YYYY-MM-DD').fill('2081-01-01');
  await field('amount').fill('1234.56');
  await field('category').fill('Stationery');
  await field('vendor').fill('Office Store');
  await field('payment_method').fill('Bank transfer');
  // Cancel leaves nothing behind. OK keeps the file and shows it is ready.
  await field('files').setInputFiles(QA_IMAGE);
  await page.getByAltText('Preview of portrait.png').waitFor();
  if (process.env.QA_SHOTS) await page.screenshot({ path: process.env.QA_SHOTS + '/confirm.png' });
  await page.locator('dialog dialog').getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await field('files').evaluate((el) => el.files.length), 0);
  await field('files').setInputFiles(QA_IMAGE);
  await click('OK');
  await page.getByText(/1 file ready/).waitFor();
  // Dismissing the Mac's file window must not close the form.
  await field('files').dispatchEvent('cancel', { bubbles: true });
  assert.equal(await field('title').inputValue(), 'Printer supplies');
  await click('Save expense');
  await page.getByText('EXP-00001 saved. 1 receipt uploaded.').waitFor();
  await show('1 file');

  await fit();
  await click('Filters');
  await field('min_amount').fill('1500');
  await field('max_amount').fill('1300');
  await click('Apply filters');
  await page.getByText(/Range is reversed/).waitFor();
  await field('min_amount').fill('100');
  await field('has_receipt').selectOption('true');
  await click('Apply filters');
  await show('1 file');

  await button('Breakdown').waitFor();
  assert.ok(
    await page
      .locator('.exp-table td:last-child')
      .evaluate((el) => el.clientWidth > 120 && el.clientHeight < 110),
  );
  if (process.env.QA_SHOTS) await page.screenshot({ path: process.env.QA_SHOTS + '/desktop.png' });
  await click('Breakdown');
  await page.getByLabel('Group by').selectOption('monthly');
  await page.getByLabel('Calendar').selectOption('BS');
  await page.locator('dialog').getByText('2081-01', { exact: true }).waitFor();
  await click('Close');
  await click('Reset filters');
  for (const format of ['PDF', 'Excel']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      click('Export ' + format),
    ]);
    assert.equal(await download.failure(), null);
  }
  await page.getByText('Printer supplies', { exact: false }).first().click();
  await click('Edit expense');
  await field('amount').fill('1245.01');
  await click('Save changes');
  await show('NPR 1,245.01');
  await page.setViewportSize({ width: 375, height: 812 });
  if (process.env.QA_SHOTS) await page.screenshot({ path: process.env.QA_SHOTS + '/mobile.png' });
  await fit();
  await click('Receipts for EXP-00001');
  await click('Download');
  await field('files').setInputFiles(QA_IMAGE);
  await click('OK, upload');
  await show('Receipts (2)');
  await page.locator('dialog').getByText('1 receipt uploaded.').waitFor();
  await fit();
  await page.locator('dialog .emp-related button').filter({ hasText: 'Archive' }).first().click();
  await page.locator('dialog dialog').getByRole('button', { name: 'Archive' }).click();
  await show('Receipts (1)');
  await click('Show archived files');
  await click('Restore');
  await page.locator('dialog dialog').getByRole('button', { name: 'Restore' }).click();
  await show('Receipts (2)');
  await click('History');
  await page
    .locator('dialog')
    .getByText(/update ·/)
    .waitFor();
  await click('Archive expense');
  await page.locator('dialog').getByRole('button', { name: 'Archive', exact: true }).click();
  await show('No expenses yet');
  await click('Archived');
  await show('2 files');
  await page.getByText('Printer supplies', { exact: false }).first().click();
  await click('Restore expense');
  await click('Restore');
  await show('No archived expenses');
  await click('Current');
  const search = page.getByRole('searchbox');
  await search.fill('unknown');
  await show('No matching expenses');
  await search.fill('EXP-00001');
  await show('2 files');
  await page.setViewportSize({ width: 1280, height: 800 });
  await click('Sign out');
  await button('Sign in').waitFor();
  await login('qastaff');
  await show('2 files');
  await button('Breakdown').waitFor();
  for (const label of ['Archived', 'Add category', 'Export PDF', 'Export Excel'])
    assert.equal(await button(label).count(), 0);
  await click('Receipts for EXP-00001');
  await field('files').waitFor();
  assert.equal(await button('Archive expense').count(), 0);
  await click('Close');
  await click('Add expense');
  await field('title').fill('Delivery');
  await field('amount').fill('1.00');
  await page.locator('input[type=date]').fill('2024-04-14');
  await field('category').fill('Transport');
  await field('payment_method').fill('Cash');
  await field('files').setInputFiles({
    name: 'bad.png',
    mimeType: 'image/png',
    buffer: Buffer.from('invalid'),
  });
  await page.getByText(/Unreadable file/).waitFor();
  assert.ok(await button('OK').isDisabled());
  await page.locator('dialog dialog').getByRole('button', { name: 'Cancel' }).click();
  await field('files').setInputFiles(QA_IMAGE);
  await click('OK');
  // A failure after saving keeps the expense and offers the upload again.
  await page.route('**/receipts/', (route) => route.fulfill({ status: 500, body: '' }));
  await click('Save expense');
  await page.getByText(/file upload failed/).waitFor();
  await page.unroute('**/receipts/');
  await field('files').setInputFiles([QA_IMAGE, process.env.QA_PDF]);
  await page.getByAltText('Preview of contract.pdf').waitFor();
  await click('OK, upload');
  await show('Receipts (2)');
  await page.locator('dialog').getByText('2 receipts uploaded.').waitFor();
  await click('Close');
  await show('2 expenses · Total');
  await page.getByRole('link', { name: 'Employees' }).click();
  await page
    .getByText(/Asha Karki/)
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log('Desktop, mobile and staff browser checks passed.');
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-620));
  throw e;
} finally {
  await browser.close();
}
