import './local-session.mjs';
import assert from 'node:assert/strict';
import { signIn, signOut } from '../src/api/session.js';
import { saveEmployee, saveLeave } from '../src/features/employees/api.js';
import { readRegister, changeArchive } from '../src/features/registers/api.js';
import { leavePath, leaveFields } from '../src/features/leave/model/leave.js';

const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD, 'Run through isolated preview harness');
await signIn('qaowner', QA_PASSWORD);
const person = await saveEmployee(null, {
  full_name: 'Leave Test',
  department: 'Operations',
  designation: 'Assistant',
  joined_on: '2024-04-13',
});
const filters = { employee: person };
const list = (options) => readRegister(leavePath({ filters, ...options }));
const pending = async () => (await readRegister('dashboard/')).pending_leave;
const initial = await pending();
const fields = leaveFields(
  new URLSearchParams({
    category: 'Annual',
    start_on: 'BS:2081-01-01',
    end_on: '2024-04-15',
    status: 'pending',
    reason: 'Travel',
  }),
  person,
);
const row = await saveLeave(null, fields);
assert.equal(row.days, 3);
assert.equal(row.start_on, '2024-04-13');
assert.equal(row.start_on_bs, '2081-01-01');
assert.equal(await pending(), initial + 1);
assert.equal(
  (
    await list({
      search: 'Leave Test',
      filters: { ...filters, category: 'annual', status: 'pending' },
    })
  ).count,
  1,
);
await assert.rejects(saveLeave(null, fields), /overlap/i);
await assert.rejects(saveLeave(row.id, { start_on: '2024-04-16' }), /before/i);
await assert.rejects(saveLeave(row.id, { start_on: '2024-04-12' }), /employment period/i);
await assert.rejects(saveLeave(row.id, { employee: 1 }), /transferred/i);
await saveLeave(row.id, { status: 'rejected' });
assert.equal(await pending(), initial);
const active = await saveLeave(null, { ...fields, status: 'approved' });
await assert.rejects(saveLeave(row.id, { status: 'pending' }), /overlap/i);
await changeArchive('employee-leaves', active);
const archived = (await list({ archived: true })).results[0];
await saveLeave(row.id, { status: 'approved' });
await assert.rejects(changeArchive('employee-leaves', archived), /overlap/i);
await saveLeave(row.id, { status: 'rejected' });
await changeArchive('employee-leaves', archived);
assert.equal(
  (await readRegister('audit/?resource=employees.leave&record_id=' + active.id)).results[0].action,
  'restore',
);
await changeArchive('employees', person);
await assert.rejects(saveLeave(row.id, { reason: 'Change' }), /restore the employee/i);
await assert.rejects(changeArchive('employee-leaves', active), /restore the employee/i);
await changeArchive('employees', { ...person, archived_at: 'archived' });
await saveEmployee(person.id, { active: false, left_on: '2024-04-16' });
await assert.rejects(
  saveLeave(null, { ...fields, start_on: '2024-04-17', end_on: '2024-04-17' }),
  /employment period/i,
);
for (let i = 0; i < 24; i++) await saveLeave(null, { ...fields, status: 'rejected' });
assert.equal((await list({ page: 2 })).results.length, 1);
await signOut();
await signIn('qastaff', QA_PASSWORD);
await assert.rejects(list());
await assert.rejects(saveLeave(null, fields));
await assert.rejects(saveLeave(row.id, { status: 'pending' }));
await assert.rejects(changeArchive('employee-leaves', row));
await signOut();
console.log('Leave owner and staff integration checks passed.');
