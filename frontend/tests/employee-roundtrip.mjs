// Only run against employee-preview.py's disposable local office.
import assert from 'node:assert/strict';
import { signIn, signOut } from '../src/api/session.js';
import { office } from '../src/api/office.js';
import {
  saveEmployee,
  saveLeave,
  uploadDocument,
  changeArchive,
} from '../src/features/employees/api.js';
import { directoryPath } from '../src/features/employees/model/profile.js';
import { readFileSync } from 'node:fs';

import './local-session.mjs';
const { QA_PASSWORD, QA_IMAGE } = process.env;
assert.ok(QA_PASSWORD && QA_IMAGE, 'Run through employee-preview.py --test');
await signIn('qaowner', QA_PASSWORD);
const person = await saveEmployee(null, {
  full_name: 'Integration Test',
  department: 'Support',
  designation: 'Analyst',
  joined_on: 'BS:2081-01-01',
  phone: '123456',
  identification_type: 'Passport',
  identification_number: 'INTEGRATION-1',
});
assert.equal(person.joined_on, '2024-04-13');
const find = async (status, owner = true) =>
  office(directoryPath(person.employee_code, { status, department: 'Support' }, owner, 1));
assert.equal((await find('active')).count, 1);
await assert.rejects(saveEmployee(person.id, { left_on: '2024-12-31' }), /inactive/);
await saveEmployee(person.id, { active: false, left_on: '2024-12-31' });
assert.equal((await find('inactive')).count, 1);
await saveEmployee(person.id, { active: true, left_on: null });
const leaveData = {
  employee: person.id,
  category: 'Annual',
  start_on: '2024-05-01',
  end_on: '2024-05-04',
};
const leave = await saveLeave(null, leaveData);
assert.equal(leave.days, 4);
await assert.rejects(saveLeave(null, leaveData), /overlap/);
const approved = await saveLeave(leave.id, { status: 'approved' });
assert.equal(approved.status, 'approved');
await changeArchive('employee-leaves', approved);
const archivedLeave = (await office('employee-leaves/?employee=' + person.id + '&archived=true'))
  .results[0];
assert.equal((await changeArchive('employee-leaves', archivedLeave)).id, leave.id);
const file = new FormData();
file.set('file', new Blob([readFileSync(QA_IMAGE)], { type: 'image/png' }), 'portrait.png');
file.set('title', 'Portrait');
file.set('category', 'Photo');
const photo = await uploadDocument(person, file);
assert.equal((await saveEmployee(person.id, { photo: photo.id })).photo, photo.id);
assert.equal((await fetch('/api/v1/documents/' + photo.id + '/preview/')).status, 200);
assert.equal((await saveEmployee(person.id, { photo: null })).photo, null);
await changeArchive('employees', person);
assert.equal((await find('all')).count, 0);
const archived = (await find('archived')).results[0];
assert.equal((await changeArchive('employees', archived)).id, person.id);
assert.equal((await office('documents/?employee=' + person.id)).count, 1);
assert.equal((await office('employee-leaves/?employee=' + person.id)).count, 1);
assert.equal(
  (await office('audit/?resource=employees.employee&record_id=' + person.id)).results[0].action,
  'restore',
);
await signOut();
await signIn('qastaff', QA_PASSWORD);
const entry = (await find('active', false)).results[0];
assert.deepEqual(Object.keys(entry).sort(), [
  'active',
  'department',
  'designation',
  'employee_code',
  'full_name',
  'id',
]);
await assert.rejects(saveEmployee(person.id, { phone: '999' }), /permission/i);
assert.equal((await fetch('/api/v1/documents/' + photo.id + '/download/')).status, 404);
await signOut();
console.log('Owner and staff integration checks passed.');
