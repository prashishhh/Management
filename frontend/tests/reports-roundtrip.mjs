import assert from 'node:assert/strict';
import { seed } from './analytics-fixture.mjs';
import { signIn, signOut } from '../src/api/session.js';
import { requestReport } from '../src/features/reports/api.js';
import { reportPath } from '../src/features/reports/model/report.js';
import { readRegister } from '../src/features/registers/api.js';
const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD);
await seed();
await signIn('qaowner', QA_PASSWORD);
const report = await requestReport({ from: '2024-04-13', to: '2024-06-12' });
assert.equal(report.expenses.total_npr, '1548.56');
assert.equal(report.expenses.count, 3);
assert.equal(report.expenses.payment_methods.cash, '1247.81');
assert.deepEqual(report.expenses.yearly, { 2024: '1548.56' });
assert.deepEqual(report.employees, { joined: 1, departed: 0 });
assert.deepEqual(report.leave_requests, { approved: 1 });
assert.deepEqual(report.letters, { count: 1, direction: { OUT: 1 }, status: { Sent: 1 } });
assert.deepEqual(report.payroll_npr, {
  payment: '7200.00',
  advance: '300.00',
  deduction: '150.00',
});
const bs = await requestReport({ calendar: 'BS', from: 'BS:2081-01-01', to: '2024-06-12' });
assert.equal(bs.from, report.from);
assert.equal(bs.expenses.monthly['2081-01'], '1200.25');
assert.equal(bs.expenses.total_npr, report.expenses.total_npr);
const current = await requestReport();
assert.equal(current.documents.count, 1);
assert.equal(current.documents.categories['Letter scan'], 1);
assert.ok(current.from.endsWith('-01'));
await assert.rejects(requestReport({ from: report.to, to: report.from }), /reversed/);
for (const [type, signature] of [
  ['pdf', '%PDF'],
  ['xlsx', 'PK'],
]) {
  const res = await fetch('/api/v1/' + reportPath(bs, type));
  assert.equal(res.status, 200);
  assert.equal(
    Buffer.from(await res.arrayBuffer())
      .subarray(0, signature.length)
      .toString(),
    signature,
  );
}
assert.equal((await readRegister('audit/?resource=reports.summary&action=export')).count, 2);
const integrity = await readRegister('audit/integrity/');
assert.equal(integrity.status, 'ok', JSON.stringify(integrity.issues));
assert.equal(integrity.files_checked, 1);
assert.deepEqual(integrity.issues, []);
await signOut();
await signIn('qastaff', QA_PASSWORD);
for (const type of [undefined, 'pdf', 'xlsx'])
  assert.equal((await fetch('/api/v1/' + reportPath(report, type))).status, 403);
await signOut();
console.log('Report periods, analytics, downloads, audit trail and owner access passed.');
