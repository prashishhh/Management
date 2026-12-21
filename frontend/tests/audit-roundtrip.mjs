import './local-session.mjs';
import assert from 'node:assert/strict';
import { csrfToken, signIn, signOut } from '../src/api/session.js';
import { readRegister, changeArchive } from '../src/features/registers/api.js';
import { saveLetter } from '../src/features/letters/api.js';
import { eventPath, snapshot } from '../src/features/activity/model/event.js';
const { QA_PASSWORD } = process.env;
assert.ok(QA_PASSWORD);
await signIn('qaowner', QA_PASSWORD);
const audit = (options) => readRegister(eventPath(options));
const first = (await audit({ filters: { action: 'login' } })).results[0];
assert.equal(first.actor_name, 'qaowner');
assert.equal(first.resource, 'accounts.user');
const letter = await saveLetter(null, {
  direction: 'IN',
  date: '2025-10-01',
  subject: 'Archive entry',
  party: 'Office',
});
const result = await fetch('/api/v1/letters/' + letter.id + '/', {
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'X-CSRFToken': await csrfToken(),
    'X-Change-Reason': 'Corrected received subject',
  },
  body: JSON.stringify({ subject: 'Updated title' }),
});
assert.ok(result.ok);
await changeArchive('letters', letter);
const filters = { resource: 'letters.letter', record_id: letter.id, actor: first.actor };
const events = await audit({ filters });
assert.deepEqual(
  events.results.map((row) => row.action),
  ['archive', 'update', 'create'],
);
const event = (
  await audit({
    search: 'Corrected received',
    filters: { ...filters, action: 'update', from: 'BS:2081-01-01', to: '2035-01-01' },
  })
).results[0];
assert.equal(event.reason, 'Corrected received subject');
assert.deepEqual(event.changed_fields, ['subject']);
assert.deepEqual(snapshot(event.changes, event.changed_fields).rows[0], {
  field: 'subject',
  before: 'Archive entry',
  after: 'Updated title',
  changed: true,
});
assert.deepEqual(await readRegister('audit/' + event.id + '/'), event);
await assert.rejects(
  audit({ filters: { from: '2025-02-01', to: '2025-01-01' } }),
  /Reversed date range/,
);
const count = (await audit()).count;
const report = await readRegister('audit/integrity/');
assert.equal(report.status, 'review');
assert.ok(
  report.issues.some(
    (issue) => issue.resource === 'employees.employee' && issue.issue === 'missing_history',
  ),
);
assert.equal((await audit()).count, count);
for (let n = 0; n < 25; n++)
  await saveLetter(null, {
    direction: 'OUT',
    date: '2025-10-01',
    party: 'QA',
    subject: 'Follow-up ' + n,
  });
assert.ok((await audit({ page: 2 })).results.length > 0);
await signOut();
await signIn('qastaff', QA_PASSWORD);
for (const path of ['audit/', 'audit/' + event.id + '/', 'audit/integrity/'])
  assert.equal((await fetch('/api/v1/' + path)).status, 403);
await signOut();
console.log('Audit filtering, snapshots, pagination, integrity review and staff denial passed.');
