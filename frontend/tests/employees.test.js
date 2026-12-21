import test from 'node:test';
import assert from 'node:assert/strict';
import {
  directoryPath,
  profilePayload,
  initials,
  displayDate,
} from '../src/features/employees/model/profile.js';
import { errorText } from '../src/features/employees/api.js';

test('owners can search filtered archives and special characters are encoded', () => {
  const path = directoryPath(
    ' EMP-00002 ',
    { status: 'archived', department: 'Design & R+D', from: '2024-01-01', to: '2024-12-31' },
    true,
    3,
  );
  const params = new URLSearchParams(path.split('?')[1]);
  assert.deepEqual(Object.fromEntries(params), {
    page: '3',
    search: 'EMP-00002',
    archived: 'true',
    department: 'Design & R+D',
    from: '2024-01-01',
    to: '2024-12-31',
  });
});
test('staff never request archives or joining dates', () => {
  assert.equal(
    directoryPath('', { status: 'archived', from: '2023-04-01', to: '2024-03-31' }, false, 1),
    'employees/?page=1',
  );
  assert.equal(
    directoryPath('', { status: 'inactive' }, false, 1),
    'employees/?page=1&active=false',
  );
});
test('reactivation clears departure and protects read-only fields', () => {
  const form = new FormData();
  for (const [k, v] of Object.entries({
    full_name: ' Sample ',
    joined_on: 'BS:2081-01-01',
    active: 'false',
    left_on: '2025-01-01',
    employee_code: 'invalid',
    photo: 8,
    id: 12,
  }))
    form.set(k, v);
  const person = profilePayload(form);
  assert.equal(person.full_name, 'Sample');
  assert.equal(person.joined_on, 'BS:2081-01-01');
  assert.equal(person.active, false);
  for (const key of ['id', 'photo', 'employee_code']) assert.ok(!(key in person));
  form.set('active', 'true');
  assert.deepEqual(profilePayload(form, person), { active: true, left_on: null });
});
test('field messages and profile dates preserve useful detail', () => {
  assert.equal(initials('  Asha   Maya Karki '), 'AK');
  assert.equal(displayDate('2024-04-13'), '13 Apr 2024');
  assert.equal(errorText({ non_field_errors: ['Overlapping leave.'] }), 'Overlapping leave.');
  assert.match(
    errorText({ identification_number: ['Already used.'] }),
    /identification number.*Already used/,
  );
});
