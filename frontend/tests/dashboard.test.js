import test from 'node:test';
import assert from 'node:assert/strict';
import { ranges, breakdown, comparison, loadPeriod } from '../src/features/dashboard/data.js';
import { navigationFor } from '../src/features/registers/navigation.js';

test('all expense periods end on the server date across year boundaries', () => {
  for (const months of [3, 6, 12]) {
    const range = ranges('2026-01-05', months);
    assert.equal(range.dates.length, months);
    assert.equal(range.dates.at(-1), '2026-01-01');
    assert.equal(range.end, '2026-01-05');
    assert.equal(range.start, range.dates[0]);
  }
  assert.equal(ranges('2024-05-31', 3).previous, 'from=2023-12-01&to=2024-02-29');
});

test('period data preserves cents, fills gaps and limits recent rows', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.ok(path.startsWith('/api/v1/expenses/'));
    const data = path.includes('has_receipt=false')
      ? { count: 2 }
      : path.includes('from=2023')
        ? { total_npr: '100.00' }
        : path.includes('summary')
          ? { count: 7, monthly: { '2024-03': '100.01', '2024-05': '25.05' } }
          : { results: Array.from({ length: 7 }, (_, id) => ({ id })) };
    return Response.json(data);
  });
  const result = await loadPeriod('2024-05-31/3');
  assert.deepEqual(
    result.series.map((row) => row.amount),
    ['100.01', '0', '25.05'],
  );
  assert.equal(result.recent.length, 5);
  assert.equal(result.missing.count, 2);
  assert.equal(result.previous.total_npr, '100.00');
});

test('only the owner period loads income, on the same months', async (t) => {
  const paths = [];
  t.mock.method(globalThis, 'fetch', async (path) => {
    paths.push(path);
    return Response.json({ count: 1, results: [], total_npr: '5.00', monthly: { '2024-04': '5.00' } });
  });
  assert.equal((await loadPeriod('2024-05-31/3')).income, null);
  assert.ok(paths.every((path) => !path.includes('income')));
  const { income } = await loadPeriod('2024-05-31/3/owner');
  assert.deepEqual(
    income.series.map((row) => row.amount),
    ['0', '5.00', '0'],
  );
});

test('breakdown and comparison handle blank and populated periods', () => {
  assert.deepEqual(comparison(5, 0), {});
  assert.deepEqual(comparison(75, 100), { badgeText: '25.0%', badgeTrend: 'down' });
  assert.deepEqual(breakdown({}), []);
  assert.deepEqual(
    breakdown({ cash: '10.50', bank: '30.25' }).map((item) => item.label),
    ['Bank', 'Cash'],
  );
});

test('staff navigation excludes owner-only features', () => {
  assert.deepEqual(
    navigationFor('staff').map((item) => item.label),
    ['Overview', 'Expenses', 'Employees', 'Letters', 'Documents'],
  );
  assert.equal(navigationFor('owner').length, 11);
});

import {
  attentionItems,
  greeting,
  monthGrid,
  topGroups,
  upcomingEvents,
  orderRecent,
  searchPath,
} from '../src/features/dashboard/data.js';
test('dashboard search preserves period, encodes query and keeps sort independent', () => {
  assert.equal(
    searchPath('2026-03-09', 3, ' R&D '),
    'expenses/?from=2026-01-01&to=2026-03-09&search=R%26D',
  );
  const rows = [{ amount: '9.99' }, { amount: '10.01' }];
  assert.equal(orderRecent(rows, 'highest')[0].amount, '10.01');
  assert.equal(rows[0].amount, '9.99');
});
test('groups keep the largest entries and fold the rest into Other', () => {
  assert.deepEqual(topGroups({}), []);
  const rows = topGroups({ a: '1.10', b: '5', c: '3', d: '2', e: '0.40' }, 3);
  assert.deepEqual(
    rows.map((row) => [row.name, row.value]),
    [
      ['b', 5],
      ['c', 3],
      ['Other', 3.5],
    ],
  );
  assert.equal(rows[2].exact, '3.50');
});

test('calendar weeks start on Monday and pad the month', () => {
  const weeks = monthGrid('2026-12-21');
  assert.ok(weeks.every((week) => week.length === 7));
  assert.deepEqual(weeks[0].slice(0, 2), [null, '2026-12-01']);
  assert.equal(weeks.flat().filter(Boolean).length, 31);
  assert.equal(monthGrid('2024-02-10').flat().filter(Boolean).at(-1), '2024-02-29');
});

test('upcoming events merge payments and current leave in date order', () => {
  const overview = {
    date: '2026-12-21',
    upcoming_payments: [
      { id: 1, date: '2026-12-28', employee__full_name: 'Asha', amount: '100.00' },
    ],
  };
  const leave = [
    {
      id: 4,
      employee: 9,
      start_on: '2026-12-24',
      end_on: '2026-12-25',
      days: 2,
      category: 'Annual',
      status: 'pending',
    },
    {
      id: 5,
      employee: 9,
      start_on: '2026-12-01',
      end_on: '2026-12-02',
      days: 2,
      category: 'Sick',
      status: 'pending',
    },
  ];
  const events = upcomingEvents(overview, leave, { 9: 'Mira' });
  assert.deepEqual(
    events.map((e) => [e.date, e.kind, e.title]),
    [
      ['2026-12-24', 'leave', 'Mira · Annual leave'],
      ['2026-12-28', 'payment', 'Salary · Asha'],
    ],
  );
  assert.deepEqual(upcomingEvents({ date: '2026-12-21' }), []);
});

test('attention lists unverified backups first, then leave and receipts', () => {
  assert.deepEqual(attentionItems({ pending_leave: 0, backup: { status: 'verified' } }, 0), []);
  const items = attentionItems({ pending_leave: 2, backup: { status: 'overdue' } }, 1);
  assert.deepEqual(
    items.map((item) => [item.path, item.tone]),
    [
      ['/backups', 'urgent'],
      ['/employee-leaves', 'notice'],
      ['/expenses', 'notice'],
    ],
  );
  assert.equal(items[1].label, '2 leave requests to review');
  assert.equal(items[2].label, '1 expense needs a receipt');
  assert.equal(attentionItems({ backup: { status: 'degraded' } })[0].tone, 'notice');
});

test('greeting follows Nepal time', () => {
  assert.equal(greeting(new Date('2026-12-21T01:00:00Z')), 'Good morning');
  assert.equal(greeting(new Date('2026-12-21T08:00:00Z')), 'Good afternoon');
  assert.equal(greeting(new Date('2026-12-21T13:00:00Z')), 'Good evening');
});

import { pageList } from '../src/features/registers/pages.js';
test('page lists keep first, last and neighbours with gaps', () => {
  assert.deepEqual(pageList(1, 1), [1]);
  assert.deepEqual(pageList(1, 3), [1, 2, 3]);
  assert.deepEqual(pageList(5, 10), [1, null, 4, 5, 6, null, 10]);
  assert.deepEqual(pageList(10, 10), [1, null, 9, 10]);
});
