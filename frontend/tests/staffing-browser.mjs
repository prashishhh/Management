import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD);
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
const origin = 'http://127.0.0.1:5181';
const route = (path) => page.goto(origin + path);
const dialog = page.locator('dialog[open]').first();
const activeButton = (name) => dialog.getByRole('button', { name, exact: true }).click();
const screenshot = async (name) => {
  if (process.env.QA_SHOTS)
    await page.screenshot({ path: process.env.QA_SHOTS + '/' + name + '.png' });
};
const login = async (user) => {
  await page.fill('#username', user);
  await page.fill('#password', QA_PASSWORD);
  await click('Sign in');
};
const desktop = () => page.setViewportSize({ width: 1280, height: 800 });
const mobile = () => page.setViewportSize({ width: 375, height: 812 });
async function chooseEmployee(term = 'Asha Karki') {
  await click('Select employee');
  const picker = page.getByRole('dialog', { name: 'Select employee', exact: true });
  const input = picker.getByRole('searchbox');
  await input.fill(term);
  await picker.getByRole('button', { name: /Asha Karki/ }).click();
}
const date = (label, value) => page.getByLabel(label, { exact: true }).fill(value);
const row = () => page.locator('table tbody tr').first();
const rows = page.locator('table tbody tr');
async function addLeave(category, start, end) {
  await click('Add leave');
  await chooseEmployee();
  await field('category').fill(category);
  await date('Start date', start);
  await date('End date', end);
  await field('reason').fill('Family visit');
  await activeButton('Add leave');
}
async function entry(kind, amount, reference, day, period) {
  await click('Add entry');
  await chooseEmployee();
  await field('kind').selectOption(kind);
  await field('amount').fill(amount);
  await date('Entry date', day);
  if (period) await date('Period date', period);
  await field('reference').fill(reference);
  await field('note').fill('Payroll QA');
  await click('Save entry');
}
async function testLeave() {
  await route('/employee-leaves');
  await login('qaowner');
  await show('No leave requests yet');
  await click('Add leave');
  await click('Select employee');
  const picker = page.getByRole('dialog', { name: 'Select employee', exact: true });
  await picker.getByRole('button', { name: 'Next' }).click();
  await picker.getByText(/Page 2/).waitFor();
  await picker.getByRole('searchbox').fill('EMP-23');
  await picker.getByRole('button', { name: /Asha Karki/ }).click();
  await field('category').fill('Annual');
  await page.getByLabel('Start date calendar').selectOption('BS');
  await date('Start date', '2081-01-01');
  await date('End date', '2024-04-15');
  await activeButton('Add leave');
  await show('3 days');
  await page
    .locator('.admin-sidebar:not(.admin-sidebar-drawer) .admin-nav-badge')
    .filter({ hasText: '1' })
    .waitFor();
  await fit();
  await screenshot('leave');
  await addLeave('Overlap', '2024-04-14', '2024-04-16');
  await page.getByText(/overlaps an existing/).waitFor();
  await click('Cancel');
  await row().click();
  await click('Approve');
  await show('Approved');
  await page
    .locator('.admin-sidebar:not(.admin-sidebar-drawer) .admin-nav-badge')
    .waitFor({ state: 'hidden' });
  await addLeave('Medical', '2024-05-01', '2024-05-01');
  await show('1 day');
  await row().click();
  await click('Reject');
  await show('Rejected');
  await click('Filters');
  await field('status').selectOption('approved');
  await click('Apply filters');
  await show('3 days');
  assert.equal(await rows.count(), 1);
  await click('Reset filters');
  await show('1 day');
  await page.getByRole('searchbox').fill('Medical');
  await show('1 request');
  await mobile();
  await fit();
  await screenshot('leave-mobile');
  await row().click();
  await click('Edit leave');
  await field('category').fill('Medical appointment');
  await click('Save changes');
  await show('Medical appointment');
  await row().click();
  await click('History');
  await dialog
    .getByText(/update ·/)
    .first()
    .waitFor();
  await click('Archive leave');
  await click('Archive');
  await show('No matching leave requests');
  await click('Archived');
  await show('Medical appointment');
  await row().click();
  await click('Restore leave');
  await click('Restore');
  await show('No matching leave requests');
  await desktop();
}
async function testPayroll() {
  await route('/payroll');
  await show('No payroll entries yet');
  await entry('rate', '50000', 'salary-1', '2024-01-01');
  await show('NPR 50,000.00');
  await entry('payment', '40000', 'payment-1', '2024-05-01', '2024-04-30');
  await show('NPR 40,000.00');
  await entry('advance', '3500', 'advance-1', '2024-04-10');
  await show('NPR 3,500.00');
  await entry('deduction', '500', 'deduction-1', '2024-04-13');
  await show('4 entries');
  await fit();
  await screenshot('payroll');
  await entry('payment', '400', 'payment-1', '2024-06-01');
  await page.getByText(/already recorded/).waitFor();
  await click('Cancel');
  await click('Statement');
  await chooseEmployee();
  await field('month').fill('2024-04');
  await click('View statement');
  await dialog.getByText('NPR 6,000.00', { exact: true }).waitFor();
  await screenshot('statement');
  await field('calendar').selectOption('BS');
  await field('month').fill('2081-01');
  await click('View statement');
  await dialog.getByText(/2024-04-13 –/).waitFor();
  await click('Close');
  await entry('rate', '60000', 'salary-2', '2024-06-16');
  await show('5 entries');
  await click('Filters');
  await field('kind').selectOption('rate');
  await click('Apply filters');
  await show('2 entries');
  await row().click();
  await activeButton('Statement');
  await click('View statement');
  await dialog.getByText(/partial month/).waitFor();
  await field('prorate').check();
  await click('View statement');
  await dialog.getByText('NPR 55,000.00', { exact: true }).first().waitFor();
  await click('Close');
  await click('Close');
  await click('Reset filters');
  await show('5 entries');
  await click('Filters');
  await chooseEmployee();
  await date('Entry date from', '2024-06-01');
  await date('Entry date through', '2024-04-30');
  await click('Apply filters');
  await dialog.getByText(/Reversed date range/).waitFor();
  await date('Entry date from', '2024-04-01');
  await click('Apply filters');
  await show('2 entries');
  await click('Reset filters');
  await show('5 entries');
  await mobile();
  await fit();
  await screenshot('payroll-mobile');
  await page.getByRole('searchbox').fill('deduction-1');
  await show('1 entry');
  await row().click();
  await click('History');
  await dialog.getByText(/create ·/).waitFor();
  await click('Archive entry');
  await click('Archive');
  await show('No matching entries');
  await click('Archived');
  await show('1 entry');
  await row().click();
  await click('Restore entry');
  await click('Restore');
  await show('No matching entries');
  await click('Current');
  await show('1 entry');
  await row().click();
  await activeButton('Statement');
  await click('View statement');
  await dialog.getByText('NPR 6,000.00', { exact: true }).waitFor();
  await fit();
  await click('Close');
  await click('Close');
  await desktop();
}
async function testProfile() {
  await route('/employees');
  await page.getByRole('button', { name: /Asha Karki/ }).click();
  await click('Leave');
  await dialog.getByText(/Annual · approved/i).waitFor();
  await dialog.getByText(/Medical appointment · rejected/i).waitFor();
  await click('Payroll');
  await dialog.getByText(/PAYMENT-1/).waitFor();
  await click('Close');
  await click('Sign out');
  await button('Sign in').waitFor();
  await login('qastaff');
  await page.getByRole('button', { name: /Asha Karki/ }).waitFor();
  for (const path of ['/payroll', '/employee-leaves']) {
    await route(path);
    await page.waitForURL(origin + '/');
    assert.equal(await page.getByRole('link', { name: /^Payroll$|^Leave$/ }).count(), 0);
  }
}
try {
  await testLeave();
  await testPayroll();
  await testProfile();
  assert.deepEqual(errors, []);
  console.log(
    'Combined leave and payroll desktop, mobile, statement, profile and staff restrictions passed.',
  );
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600));
  throw e;
} finally {
  await browser.close();
}
