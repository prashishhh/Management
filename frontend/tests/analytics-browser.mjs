import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { seed } from './analytics-fixture.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD, QA_EXPORTS, QA_SHOTS } = process.env;
assert.ok(QA_PASSWORD && QA_EXPORTS);
const event = await seed();
const origin = process.env.QA_ORIGIN;
const browser = await chromium.launch();
const page = await browser.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const button = (name) => page.getByRole('button', { name, exact: true });
const click = (name) => button(name).click();
const show = (text) => page.getByText(text, { exact: true }).first().waitFor();
const search = page.getByRole('searchbox');
const dialog = page.getByRole('dialog');
const field = (name) => dialog.locator('[name="' + name + '"]');
const date = (label, value) => dialog.getByLabel(label, { exact: true }).fill(value);
async function login(username) {
  await page.fill('#username', username);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
}
async function capture(name, width) {
  await page.setViewportSize({ width, height: width < 500 ? 812 : 860 });
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open],.admin-panel')].every(
          (element) => element.scrollWidth <= element.clientWidth + 2,
        ),
    ),
    'Overflow at ' + name,
  );
  if (QA_SHOTS) await page.screenshot({ path: join(QA_SHOTS, name + '.png') });
}
async function reports() {
  await page.goto(origin + '/reports');
  await login('qaowner');
  await show('Month to date · AD');
  await page.route(
    '**/reports/export/**',
    (route) => route.fulfill({ status: 503, json: { detail: 'Export unavailable' } }),
    { times: 1 },
  );
  await click('Export PDF');
  await show('Export unavailable');
  await click('Refresh');
  await page.getByText('Export unavailable').waitFor({ state: 'hidden' });
  await click('Date range');
  await date('From', '2024-06-13');
  await date('Through', '2024-06-12');
  await click('Apply dates');
  await dialog.getByText(/Range is reversed/).waitFor();
  await dialog.getByLabel('From calendar').selectOption('BS');
  await date('From', '2081-01-01');
  await click('Apply dates');
  await show('2024-04-13 – 2024-06-12 AD · Inclusive');
  await show('NPR 1,548.56');
  await show('NPR 7,200.00');
  for (const name of ['Income', 'Expenses', 'Net', 'Payroll', 'Employees', 'Leave', 'Letters', 'Documents'])
    await page.getByRole('heading', { name, exact: true }).waitFor();
  await capture('reports', 1360);
  const group = page.getByLabel('Group expenses by');
  for (const [value, label] of [
    ['monthly', '2024-04'],
    ['yearly', '2024'],
    ['payment_methods', /bank transfer/i],
    ['categories', 'Training'],
  ]) {
    await group.selectOption(value);
    await page.locator('.report-row dt').filter({ hasText: label }).first().waitFor();
  }
  await capture('reports-phone', 375);
  await search.fill('Training');
  await show('Training');
  assert.equal(await page.locator('.report-panel').count(), 1);
  for (const [format, extension] of [
    ['PDF', 'pdf'],
    ['Excel', 'xlsx'],
  ]) {
    const [file] = await Promise.all([page.waitForEvent('download'), click('Export ' + format)]);
    assert.equal(await file.failure(), null);
    assert.match(file.suggestedFilename(), /2024-04-13-2024-06-12/);
    await file.saveAs(join(QA_EXPORTS, 'report.' + extension));
  }
  await search.fill('Not a real category');
  await show('No matching sections.');
  await click('Clear search');
  await click('Date range');
  await field('calendar').selectOption('BS');
  await click('Apply dates');
  await show('Custom range · BS');
  await group.selectOption('monthly');
  await show('2081-01');
  await click('Date range');
  await click('Month to date');
  await show('Month to date · BS');
  await page.setViewportSize({ width: 1280, height: 820 });
  await click('Refresh');
  await page.getByRole('link', { name: 'Audit log' }).click();
}
async function audit() {
  await show('Activity history');
  const rows = page.locator('.audit-table tbody tr');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 25);
  await capture('audit', 1300);
  await click('Next');
  await page.getByText(/Page 2 ·/).waitFor();
  await click('Previous');
  await click('Filters');
  await field('resource').fill('reports.summary');
  await field('action').fill('export');
  await click('Apply filters');
  await show('2 events');
  assert.match(await rows.allTextContents().then((a) => a.join(' ')), /PDF/);
  assert.match(await rows.allTextContents().then((a) => a.join(' ')), /XLSX/);
  await rows.first().click();
  await dialog.getByText(/2024-04-13/).waitFor();
  await dialog.getByText(/2024-06-12/).waitFor();
  await click('Close');
  await click('Reset filters');
  await search.fill('Invoice correction');
  await show('1 event');
  await capture('audit-phone', 375);
  await click('View event #' + event.id);
  await dialog.getByText('Invoice correction').waitFor();
  await dialog.getByText(/1000\.00/).waitFor();
  await dialog.getByText(/1200\.25/).waitFor();
  await capture('audit-detail', 375);
  await click('Record history');
  await show('2 events');
  await click('View event #' + event.id);
  await click('Actor history');
  await page.getByText(/Actor ID ·/).waitFor();
  await click('Reset filters');
  await search.fill('NoMatchingAuditEvent');
  await show('No matching events');
  await click('Clear search and filters');
  await click('Integrity check');
  await page.route(
    '**/audit/integrity/',
    (route) => route.fulfill({ status: 503, json: { detail: 'Scan unavailable' } }),
    { times: 1 },
  );
  await click('Run check');
  await show('Scan unavailable');
  await click('Run check');
  await show('Review needed');
  await dialog.getByText(/28 issues/).waitFor();
  await capture('audit-review', 375);
  await dialog.getByRole('button', { name: 'Next' }).click();
  await dialog.getByText(/Page 2/).waitFor();
  await dialog.getByRole('button', { name: 'View history' }).first().click();
  await show('No matching events');
  await click('Reset filters');
  await rows.first().waitFor();
  await page.setViewportSize({ width: 1280, height: 820 });
  await click('Sign out');
  await button('Sign in').waitFor();
  await login('qastaff');
  await page.waitForURL(origin + '/');
  for (const path of ['reports', 'audit']) {
    await page.goto(origin + '/' + path);
    await page.waitForURL(origin + '/');
    assert.equal(await page.getByRole('link', { name: /Reports|Audit log/ }).count(), 0);
  }
}
try {
  await reports();
  await audit();
  assert.deepEqual(errors, []);
  console.log('Report and audit browser checks passed for owner and staff.');
} catch (error) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600));
  throw error;
} finally {
  await browser.close();
}
