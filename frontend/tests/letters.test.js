import test from 'node:test';
import assert from 'node:assert/strict';
import {
  letterPayload,
  locked,
  statusChoices,
  registerPath,
  validateScan,
} from '../src/features/letters/model/letter.js';
test('outgoing letters omit sender and empty automatic reference', () => {
  const form = new URLSearchParams({
    reference: '   ',
    sender_reference: 'secret',
    date: 'BS:2081-01-01',
    party: '  Test ',
    subject: 'Request',
    status: 'Draft',
    id: '4',
  });
  assert.deepEqual(letterPayload(form, 'OUT'), {
    direction: 'OUT',
    party: 'Test',
    subject: 'Request',
    date: 'BS:2081-01-01',
    status: 'Draft',
  });
});
test('issued and closed correspondence preserves fixed fields', () => {
  for (const [direction, status] of [
    ['OUT', 'Sent'],
    ['OUT', 'Cancelled'],
    ['OUT', 'Delivered'],
    ['IN', 'Closed'],
  ]) {
    const record = { direction, status };
    assert.ok(locked(record));
    assert.deepEqual(
      letterPayload(
        new URLSearchParams({
          subject: 'bad',
          party: 'bad',
          reference: 'bad',
          date: 'bad',
          sender_reference: 'bad',
          remarks: 'Note',
        }),
        direction,
        record,
      ),
      { remarks: 'Note' },
    );
  }
  assert.deepEqual(
    letterPayload(
      new URLSearchParams({ sender_reference: '', subject: 'Hi', date: 'bad', reference: 'bad' }),
      'IN',
      { direction: 'IN', sender_reference: 'X', status: 'In review', subject: 'Hi' },
    ),
    { sender_reference: '' },
  );
});
test('valid follow-up status choices for both directions', () => {
  for (const [direction, status, choices] of [
    ['IN', 'Received', ['In review', 'Replied', 'Closed']],
    ['IN', 'In review', ['Replied', 'Closed']],
    ['IN', 'Replied', ['Closed']],
    ['IN', 'Closed', []],
    ['OUT', 'Draft', ['Sent', 'Cancelled']],
    ['OUT', 'Sent', ['Delivered']],
    ['OUT', 'Cancelled', []],
    ['OUT', 'Delivered', []],
  ]) {
    assert.deepEqual(statusChoices(direction, { status }), [status, ...choices]);
  }
});
test('register sends only supported parameters and enforces archive visibility', () => {
  const options = {
    search: ' A & B ',
    direction: 'IN',
    filters: { status: 'In review', from: 'BS:2081-01-01', to: '', extra: 'unknown' },
    page: 2,
    archived: true,
  };
  assert.equal(
    registerPath(options),
    'letters/?page=2&search=A+%26+B&direction=IN&from=BS%3A2081-01-01&status=In+review',
  );
  assert.match(registerPath({ ...options, owner: true }), /archived=true/);
});
test('letter scan accepts valid file extensions and size range', () => {
  validateScan({ name: 'scan.PDF', size: 10485760 });
  for (const [name, size] of [
    ['scan.pdf', 10485761],
    ['scan.png', 0],
    ['scan.zip', 20],
  ])
    assert.throws(() => validateScan({ name, size }));
});
