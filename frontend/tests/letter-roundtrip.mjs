import './local-session.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signIn, signOut } from '../src/api/session.js';
import { changeArchive, readRegister } from '../src/features/registers/api.js';
import { saveLetter, uploadScan } from '../src/features/letters/api.js';
import { registerPath } from '../src/features/letters/model/letter.js';
const { QA_PASSWORD, QA_IMAGE } = process.env;
assert.ok(QA_PASSWORD && QA_IMAGE);
const incoming = {
  party: 'A & B',
  subject: 'Incoming request',
  direction: 'IN',
  sender_reference: 'Sender123',
  date: 'BS:2081-01-01',
};
const outgoing = { party: 'Client', subject: 'Proposal', direction: 'OUT', date: '2024-04-13' };
await signIn('qastaff', QA_PASSWORD);
const row = await saveLetter(null, incoming);
assert.equal(row.date, '2024-04-13');
assert.equal(row.status, 'Received');
assert.equal(row.reference, 'OFF/IN/2024/0001');
const manual = await saveLetter(null, { ...outgoing, reference: '  dept   001 ' });
assert.equal(manual.reference, 'DEPT 001');
const file = await uploadScan(
  row.id,
  new File([readFileSync(QA_IMAGE)], 'scan.png', { type: 'image/png' }),
);
assert.equal(file.letter, row.id);
const filePath = '/api/v1/documents/' + file.id;
for (const action of ['preview', 'download'])
  assert.equal((await fetch(filePath + '/' + action + '/')).status, 200);
await assert.rejects(saveLetter(row.id, { date: '2024-12-01' }), /immutable/);
await assert.rejects(saveLetter(manual.id, { status: 'Delivered' }), /Invalid status/);
await saveLetter(manual.id, { status: 'Sent' });
await assert.rejects(saveLetter(manual.id, { party: 'Other' }), /fixed/);
await saveLetter(manual.id, { status: 'Delivered' });
await saveLetter(row.id, { status: 'In review' });
const list = (opts) => readRegister(registerPath(opts));
const matches = await list({
  search: 'Sender123',
  direction: 'IN',
  filters: { from: 'BS:2081-01-01', to: '2024-04-13', status: 'In review' },
});
assert.equal(matches.count, 1);
assert.equal(matches.results[0].attachment_count, 1);
await saveLetter(row.id, { status: 'Closed' });
await assert.rejects(saveLetter(row.id, { subject: 'Other' }), /fixed/);
await saveLetter(row.id, { remarks: 'File complete' });
await assert.rejects(changeArchive('letters', row));
await assert.rejects(readRegister('letters/?archived=true'));
await assert.rejects(readRegister('audit/?resource=letters.letter&record_id=' + row.id));
await signOut();
await signIn('qaowner', QA_PASSWORD);
await changeArchive('letters', row);
await assert.rejects(
  saveLetter(null, { ...incoming, reference: row.reference.toLowerCase() }),
  /already registered/,
);
const archived = (await list({ archived: true, owner: true })).results[0];
assert.equal(archived.id, row.id);
await signOut();
await signIn('qastaff', QA_PASSWORD);
assert.equal((await fetch(filePath + '/download/')).status, 404);
await signOut();
await signIn('qaowner', QA_PASSWORD);
await changeArchive('letters', archived);
assert.equal(
  (await readRegister('audit/?resource=letters.letter&record_id=' + row.id)).results[0].action,
  'restore',
);
for (let n = 0; n < 24; n++) await saveLetter(null, outgoing);
assert.equal((await list({ page: 2 })).results.length, 1);
assert.equal((await list({ direction: 'OUT' })).count, 25);
await signOut();
console.log('Letter API round trip passed for both roles.');
