import test from 'node:test';
import assert from 'node:assert/strict';
import {
  money,
  payload,
  query,
  validateFiles,
  dateDefaults,
} from '../src/features/expenses/model/expense.js';
test('NPR totals retain paise beyond safe integer precision', () => {
  assert.equal(money('1234567890123456.09'), 'NPR 1,23,45,67,89,01,23,456.09');
  assert.equal(money('0.01'), 'NPR 0.01');
});
test('search and filters survive encoding and leave paging and archive out of reports', () => {
  const params = new URLSearchParams(
    query('  tea & coffee ', {
      from: 'BS:2081-01-01',
      has_receipt: 'false',
      min_amount: '0',
      vendor: '',
      page: '2',
      archived: 'true',
    }),
  );
  assert.deepEqual(Object.fromEntries(params), {
    search: 'tea & coffee',
    from: 'BS:2081-01-01',
    min_amount: '0',
    has_receipt: 'false',
  });
  assert.deepEqual(dateDefaults(params.get('from')), { date_bs: '2081-01-01' });
});
test('only changed writable fields are submitted', () => {
  const row = {
    id: 8,
    title: 'Paper',
    amount: '100.01',
    date: '2025-01-01',
    category: 'Office',
    vendor: 'Shop',
    payment_method: 'Cash',
    description: '',
    receipt_count: 2,
  };
  const form = new URLSearchParams({ ...row, id: 10, amount: '100.02', vendor: ' ' });
  assert.deepEqual(payload(form, row), { amount: '100.02', vendor: '' });
});
test('receipt limits are checked before saving', () => {
  const file = { name: 'receipt.JPG', size: 10 * 1024 * 1024 };
  validateFiles(Array(10).fill(file));
  assert.throws(() => validateFiles(Array(11).fill(file)));
  assert.throws(() => validateFiles([{ ...file, size: file.size + 1 }]));
  assert.throws(() => validateFiles([{ ...file, name: 'bad.exe' }]));
});
