import test from 'node:test';
import assert from 'node:assert/strict';
import { duration, leaveFields, leavePath } from '../src/features/leave/model/leave.js';

test('leave queries omit unsupported fields and encode each parameter once', () => {
  assert.equal(leavePath(), 'employee-leaves/?page=1');
  const path = leavePath({
    page: 3,
    archived: true,
    search: ' A & B ',
    filters: {
      category: ' Care & Support ',
      employee: { id: 7 },
      status: 'pending',
      from: '2025-01-01',
    },
  });
  assert.equal(
    path,
    'employee-leaves/?page=3&search=A+%26+B&archived=true&employee=7&category=Care+%26+Support&status=pending',
  );
  assert.equal(leavePath({ filters: { status: 'unknown' } }), leavePath());
});
const request = {
  category: 'Annual',
  status: 'pending',
  start_on: 'BS:2081-01-01',
  end_on: '2024-04-15',
  reason: 'Travel',
};
test('new leave accepts AD and BS, trims fields and uses only the chosen employee', () => {
  const fields = new URLSearchParams({
    ...request,
    category: ' Annual ',
    employee: '14',
    days: '100',
  });
  assert.deepEqual(leaveFields(fields, { id: 3 }), { ...request, employee: 3 });
  assert.throws(() => leaveFields(fields, null), /employee/);
  fields.set('category', '  ');
  assert.throws(() => leaveFields(fields, { id: 3 }), /category/);
});
test('editing leave omits immutable fields and supports clearing reason', () => {
  const record = { ...request, employee: 3 };
  assert.deepEqual(
    leaveFields(
      new URLSearchParams({ ...record, status: 'approved', reason: ' ' }),
      { id: 8 },
      record,
    ),
    { status: 'approved', reason: '' },
  );
  assert.deepEqual(leaveFields(new URLSearchParams(record), { id: 3 }, record), {});
});
test('duration uses the inclusive day count from the API', () => {
  assert.equal(duration(1), '1 day');
  assert.equal(duration(2), '2 days');
});
