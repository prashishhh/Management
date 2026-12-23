import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groupRows,
  listedSections,
  reportPath,
  reportSections,
} from '../src/features/reports/model/report.js';

test('month to date uses server boundaries and explicit dates survive mixed calendars', () => {
  assert.equal(reportPath(), 'reports/summary/?calendar=AD');
  assert.equal(
    reportPath({ calendar: 'BS', from: 'BS:2081-01-01', to: '2024-05-30' }),
    'reports/summary/?calendar=BS&from=BS%3A2081-01-01&to=2024-05-30',
  );
  assert.throws(() => reportPath({ from: '2024-02-01' }));
  assert.throws(() => reportPath({ calendar: 'unknown' }));
});
test('exports use resolved reporting dates and omit UI-only parameters', () => {
  const result = {
    from: '2024-05-01',
    to: '2024-05-21',
    calendar: 'BS',
    expenses: { count: 1 },
    search: 'Cash',
  };
  assert.equal(
    reportPath(result, 'xlsx'),
    'reports/export/?calendar=BS&from=2024-05-01&to=2024-05-21&type=xlsx',
  );
  assert.throws(() => reportPath(result, 'csv'));
});
test('expense values rank numerically while date buckets remain chronological', () => {
  assert.deepEqual(groupRows({ key: 'categories', data: { A: '9.00', B: '11.00' } }), [
    ['B', '11.00'],
    ['A', '9.00'],
  ]);
  assert.deepEqual(groupRows({ key: 'monthly', data: { '2081-01': '44', '2080-12': '5' } }), [
    ['2080-12', '5'],
    ['2081-01', '44'],
  ]);
});
test('search locates the matching expense breakdown without changing payroll or expense totals', () => {
  const sections = reportSections({
    calendar: 'AD',
    expenses: {
      count: 1,
      total_npr: '300.55',
      categories: { Supplies: '300.55' },
      payment_methods: { cash: '300.55' },
      monthly: {},
      yearly: {},
    },
    income: {
      count: 2,
      total_npr: '100.05',
      categories: { Services: '100.05' },
      payment_methods: { cheque: '100.05' },
      monthly: {},
      yearly: {},
    },
    net_npr: '-200.50',
    employees: { joined: 0, departed: 1 },
    payroll_npr: { payment: '400', advance: '50', deduction: '20' },
    letters: { count: 0, direction: {}, status: {} },
    documents: { count: 0, categories: {} },
    leave_requests: { approved: 3, pending: 1 },
  });
  assert.equal(listedSections(sections, ' CASH ')[0].preferredGroup, 'payment_methods');
  assert.equal(listedSections(sections, 'supplies')[0].total, '300.55');
  assert.equal(listedSections(sections, 'salary')[0].total, '400');
  assert.equal(listedSections(sections, 'cheque')[0].title, 'Income');
  assert.equal(sections.find((item) => item.title === 'Net').total, '-200.50');
  assert.equal(listedSections(sections, 'leave')[0].total, 4);
  assert.equal(listedSections(sections, 'unknown').length, 0);
});

test('exports surface server validation and reject empty or unexpected content', async (t) => {
  const { exportReport } = await import('../src/features/reports/api.js');
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async () =>
    new Response(JSON.stringify(['Configure a Unicode font.']), { status: 400 });
  await assert.rejects(exportReport({}, 'pdf'), /Unicode font/);
  globalThis.fetch = async () => new Response('<html></html>');
  await assert.rejects(exportReport({}, 'xlsx'), /invalid file/);
});
