// Income, the overview net figure, the letterhead and printed letters, for owner and staff.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD, QA_IMAGE, QA_ORIGIN, QA_SHOTS } = process.env;
// A real letterhead can be supplied. Otherwise a blank A4 page is used.
const LETTERHEAD = process.env.QA_LETTERHEAD;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(6000);
const button = (name) => page.getByRole('button', { name, exact: true });
const click = (name) => button(name).click();
const field = (name) => page.locator('dialog[open] [name="' + name + '"]');
const show = (text) => page.getByText(text, { exact: true }).first().waitFor();
const shot = (name) => QA_SHOTS && page.screenshot({ path: QA_SHOTS + '/' + name + '.png' });
const open = (name) => page.locator('.admin-sidebar').first().getByRole('link', { name }).click();
async function login(user) {
  await page.goto(QA_ORIGIN + '/');
  await page.fill('#username', user);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
  await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
}
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format();
try {
  await login('qaowner');
  await open('Income');
  await show('No income yet');
  await click('Add income');
  await field('source').fill('Himal Traders');
  await page.locator('dialog input[type=date]').fill(today);
  await field('amount').fill('150000.50');
  await field('category').fill('Services');
  await field('payment_method').fill('Bank transfer');
  await field('reference').fill('INV-204');
  await field('files').setInputFiles(QA_IMAGE);
  await click('OK');
  await shot('income-form');
  await click('Save income');
  await page.getByText('INC-00001 saved. 1 attachment uploaded.').waitFor();
  await show('NPR 1,50,000.50');
  await shot('income');
  await page.getByRole('searchbox').fill('INV-204');
  await click('Attachments for INC-00001');
  await field('files').setInputFiles([QA_IMAGE, process.env.QA_PDF]);
  await page.getByAltText('Preview of contract.pdf').waitFor();
  await shot('confirm-upload');
  await click('OK, upload');
  await page.locator('dialog').getByText('2 attachments uploaded.').waitFor();
  await shot('uploaded');
  await click('History');
  await page
    .locator('dialog')
    .getByText(/create ·/)
    .waitFor();
  await click('Edit income');
  await field('notes').fill('Paid in full');
  await click('Save changes');
  await page.getByText('INC-00001 saved.').waitFor();
  await click('Filters');
  await field('has_attachment').selectOption('false');
  await click('Apply filters');
  await show('No matching income');
  await click('Reset filters');
  for (const format of ['PDF', 'Excel']) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      click('Export ' + format),
    ]);
    assert.match(download.suggestedFilename(), /^income\./);
    assert.equal(await download.failure(), null);
  }

  await open('Expenses');
  await click('Add expense');
  await field('title').fill('Office rent');
  await page.locator('dialog input[type=date]').fill(today);
  await field('amount').fill('200000.75');
  await field('category').fill('Rent');
  await field('payment_method').fill('Cash');
  await click('Save expense');
  await show('NPR 2,00,000.75');
  await open('Overview');
  await show('−NPR 50,000.25');
  await shot('overview');
  await open('Reports');
  await page.locator('[aria-label="Net"]').getByText('−NPR 50,000.25').waitFor();
  await shot('reports');

  await open('Letters');
  await click('Letterhead');
  await page.getByText(/No letterhead yet/).waitFor();
  await field('letterhead').setInputFiles(QA_IMAGE);
  await click('OK, upload');
  await page.locator('dialog dialog .emp-error').getByText(/A4 portrait/).waitFor();
  await page.locator('dialog dialog').getByRole('button', { name: 'Cancel' }).click();
  await field('letterhead').setInputFiles(LETTERHEAD);
  await click('OK, upload');
  await page.getByText(/Letterhead saved/).waitFor();
  await page.getByAltText('Current letterhead').evaluate((img) => img.decode());
  await shot('letterhead');
  await click('Done');
  await click('Register letter');
  await field('direction').selectOption('OUT');
  await page.locator('dialog input[type=date]').fill(today);
  await field('party').fill('Himal Traders Pvt. Ltd.\nKathmandu');
  await field('subject').fill('Quotation for office software');
  await field('body').fill('Dear Sir,\n\nThank you for your enquiry.\n\nRegards,\nOffice');
  await shot('letter-form');
  await click('Save letter');
  await page.getByText(/OFF\/OUT\/\d+\/0001 saved/).waitFor();
  await page.getByText('Quotation for office software').first().click();
  const [letter] = await Promise.all([page.waitForEvent('download'), click('Download PDF')]);
  assert.match(letter.suggestedFilename(), /^OFF-OUT-\d+-0001\.pdf$/);
  const path = await letter.path();
  assert.equal(readFileSync(path).subarray(0, 4).toString(), '%PDF');
  if (QA_SHOTS) await letter.saveAs(QA_SHOTS + '/letter.pdf');
  // Saving without a change must not touch the letter text.
  await click('Edit letter');
  await click('Save changes');
  await page.getByText(/0001 saved/).waitFor();
  await click('Letterhead');
  await field('details').fill('Sample Company\nSample address');
  await click('Save details');
  await page.getByText('Company details saved.').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);

  // Saving closes the window. A window that stays open ends with Done.
  await open('Employees');
  await click('Add employee');
  await field('full_name').fill('Asha Karki');
  await field('department').fill('Finance');
  await field('designation').fill('Accountant');
  await page.locator('dialog input[type=date]').first().fill('2024-01-01');
  await page.locator('dialog[open]').getByRole('button', { name: 'Add employee' }).click();
  await page.getByText('Asha Karki saved.').waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.locator('.emp-directory').getByText('Asha Karki').first().click();
  await click('Files');
  await click('Upload file');
  await field('file').setInputFiles(QA_IMAGE);
  await click('OK');
  await field('category').fill('Agreement');
  await click('OK, upload');
  await page.getByText('File uploaded.').waitFor();
  await shot('employee-files');
  await click('Done');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await click('Sign out');

  await login('qastaff');
  assert.equal(await page.getByRole('link', { name: 'Income' }).count(), 0);
  assert.equal(await page.getByText('Income and expenses').count(), 0);
  await page.goto(QA_ORIGIN + '/income');
  await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
  await open('Letters');
  assert.equal(await button('Letterhead').count(), 0);
  await page.getByText('Quotation for office software').first().click();
  await Promise.all([page.waitForEvent('download'), click('Download PDF')]);
  assert.deepEqual(errors, []);
  console.log('Income, overview, letterhead and letter PDF checks passed.');
} catch (e) {
  if (QA_SHOTS) await page.screenshot({ path: QA_SHOTS + '/failed.png' });
  console.log(errors, (await page.locator('body').innerText()).slice(-600));
  throw e;
} finally {
  await browser.close();
}
