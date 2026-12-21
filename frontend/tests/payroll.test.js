import test from 'node:test';
import assert from 'node:assert/strict';
import {
  money,
  entryPayload,
  ledgerPath,
  statementPath,
} from '../src/features/payroll/model/ledger.js';

test('unresolved salary is distinct from zero and signed NPR keeps paise', () => {
  assert.equal(money(null), '—');
  assert.equal(money('0.00'), 'NPR 0.00');
  assert.equal(money('-0.01'), '−NPR 0.01');
  assert.equal(money('1234567890123456.78'), 'NPR 1,23,45,67,89,01,23,456.78');
});
test('rate ignores stale period and read-only fields while payments accept late settlement', () => {
  const form = new URLSearchParams({
    employee: '123',
    note: '  Audit  ',
    id: '4',
    date: '2025-02-01',
    period_on: '2025-01-10',
    amount: '1200.50',
    kind: 'rate',
  });
  assert.throws(() => entryPayload(form, null));
  assert.deepEqual(entryPayload(form, { id: 2 }), {
    employee: 2,
    note: 'Audit',
    date: '2025-02-01',
    amount: '1200.50',
    kind: 'rate',
  });
  form.set('kind', 'payment');
  assert.equal(entryPayload(form, { id: 2 }).period_on, '2025-01-10');
  form.set('period_on', '');
  assert.ok(!('period_on' in entryPayload(form, { id: 2 })));
});
test('monthly statements require valid employee and calendar month and opt into proration', () => {
  const form = new URLSearchParams({ month: '2081-04', calendar: 'BS' });
  assert.throws(() => statementPath(form, null));
  assert.equal(statementPath(form, { id: 2 }), 'payroll/statement/?employee=2&month=BS%3A2081-04');
  form.set('prorate', 'on');
  assert.match(statementPath(form, { id: 2 }), /prorate=calendar/);
  form.set('month', '2025-13');
  assert.throws(() => statementPath(form, { id: 2 }));
});
test('payroll filters encode archived employee transaction periods precisely', () => {
  assert.equal(
    ledgerPath({
      page: 3,
      search: ' Salary & travel ',
      archived: true,
      filters: { employee: { id: 7 }, kind: 'payment', from: 'BS:2081-03-01', to: '2024-08-01' },
    }),
    'payroll/?page=3&search=Salary+%26+travel&archived=true&employee=7&kind=payment&from=BS%3A2081-03-01&to=2024-08-01',
  );
});
