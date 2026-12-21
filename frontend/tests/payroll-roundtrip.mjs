import './local-session.mjs';
import assert from 'node:assert/strict';
import { signIn, signOut } from '../src/api/session.js';
import { readRegister, changeArchive } from '../src/features/registers/api.js';
import { saveEntry } from '../src/features/payroll/api.js';
import { entryPayload, ledgerPath, statementPath } from '../src/features/payroll/model/ledger.js';
const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD);
await signIn('qaowner', QA_PASSWORD);
const employee = (await readRegister('employees/?search=Asha')).results[0];
assert.ok(employee?.active);
const save = (kind, amount, extra = {}) =>
  saveEntry(
    entryPayload(new URLSearchParams({ kind, date: '2024-01-01', amount, ...extra }), employee),
  );
const statement = (options = {}) =>
  readRegister(statementPath(new URLSearchParams({ month: '2024-01', ...options }), employee));
assert.equal((await statement()).basis, 'missing_rate');
await assert.rejects(save('rate', '25000', { date: '2023-12-31' }), /predate/);
await save('rate', '31000');
await assert.rejects(save('rate', '2000'), /already exists/);
const advance = await save('advance', '5000', { reference: '  cash   01  ' });
assert.equal(advance.reference, 'CASH 01');
await assert.rejects(save('advance', '5000'), /duplicate/);
await assert.rejects(save('deduction', '200', { reference: 'Cash 01' }), /already recorded/);
await save('deduction', '1000');
const payment = await save('payment', '26000.01', {
  date: '2024-02-04',
  period_on: '2024-01-31',
  note: 'January paid',
});
const january = await statement();
assert.equal(january.gross_npr, '31000.00');
assert.equal(january.net_npr, '25000.00');
assert.equal(january.balance_npr, '-1000.01');
assert.ok(january.entry_ids.includes(payment.id));
assert.equal((await statement({ month: '2024-02' })).paid_npr, '0.00');
const bs = await statement({ month: '2081-01', calendar: 'BS' });
assert.equal(bs.start, '2024-04-13');
assert.equal(bs.gross_npr, '31000.00');
const filters = { employee, kind: 'payment', from: '2024-02-01' };
assert.equal((await readRegister(ledgerPath({ search: 'January paid', filters }))).count, 1);
await changeArchive('payroll', payment);
assert.equal((await statement()).balance_npr, '25000.00');
const archived = (await readRegister(ledgerPath({ filters, archived: true }))).results[0];
await changeArchive('payroll', archived);
assert.equal(
  (await readRegister('audit/?resource=payroll.payrollentry&record_id=' + payment.id)).results[0]
    .action,
  'restore',
);
await save('rate', '62000', { date: '2024-01-16' });
assert.equal((await statement()).basis, 'proration_required');
assert.equal((await statement()).gross_npr, null);
assert.equal((await statement({ prorate: 'on' })).gross_npr, '47000.00');
for (let n = 0; n < 21; n++)
  await save('payment', '100', { reference: 'month-' + n, date: '2024-03-01' });
assert.equal((await readRegister(ledgerPath({ page: 2 }))).results.length, 1);
await signOut();
await signIn('qastaff', QA_PASSWORD);
await assert.rejects(statement());
await assert.rejects(readRegister(ledgerPath()));
await assert.rejects(save('advance', '500'));
await assert.rejects(changeArchive('payroll', advance));
await signOut();
console.log(
  'Payroll rates, settlements, statements, archive, audit, pagination and permissions passed.',
);
