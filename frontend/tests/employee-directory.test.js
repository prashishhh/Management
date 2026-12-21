import assert from 'node:assert/strict';
import test from 'node:test';
import { loadEmployees, matchEmployees } from '../src/features/registers/employeeDirectory.js';

test('owner lookup includes all employee pages and keeps only register fields', async () => {
  const rows = await loadEmployees('employees/', undefined, async (path) => {
    const params = new URL(path, 'http://localhost/').searchParams;
    const archived = params.get('archived') === 'true';
    const id = archived ? 3 : Number(params.get('page'));
    return {
      results: [
        {
          id,
          full_name: 'Employee ' + id,
          archived_at: archived ? '2026-01-01' : null,
          phone: 'private',
          identification_number: 'private',
        },
      ],
      next: id === 1,
    };
  });
  assert.deepEqual([...rows.keys()], [1, 2, 3]);
  assert.equal('phone' in rows.get(1), false);
  assert.equal('identification_number' in rows.get(1), false);
});
test('employee picker handles codes, combined terms, inactive and archived staff', () => {
  const rows = new Map([
    [
      7,
      {
        id: 7,
        employee_code: 'EMP-00007',
        full_name: 'Sita Rai',
        department: 'Sales',
        active: false,
      },
    ],
    [9, { id: 9, full_name: 'Sita Shah', archived_at: '2026-01-01' }],
  ]);
  for (const term of ['Sita', 'Sales rai', 'EMP-7', 'emp-00007'])
    assert.deepEqual(matchEmployees(rows, term, false), [rows.get(7)]);
  assert.deepEqual(matchEmployees(rows, 'Sita', true), [rows.get(9)]);
});
