import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedLinks,
  documentPath,
  metadata,
  uploadPayload,
  uploadedOn,
} from '../src/features/documents/model/document.js';
function form(file = new File(['value'], 'test.png')) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    file,
    title: ' A ',
    category: ' Plans ',
    description: '',
    employee: '90',
    letter: '2',
    checksum: 'fake',
  }))
    data.set(key, value);
  return data;
}
test('private uploads and staff record links are mutually exclusive', () => {
  assert.deepEqual(allowedLinks(false), ['expense', 'letter']);
  assert.ok(allowedLinks(true).includes('income'));
  assert.throws(() => uploadPayload(form(), null, false));
  assert.throws(() => uploadPayload(form(), { kind: 'employee', id: 1 }, false));
  assert.throws(() => uploadPayload(form(), { kind: 'letter' }, true));
  assert.deepEqual(
    [...uploadPayload(form(), null, true).keys()],
    ['title', 'category', 'description', 'file'],
  );
  assert.deepEqual(
    [...uploadPayload(form(), { kind: 'expense', id: 7 }, false).keys()],
    ['title', 'category', 'description', 'expense', 'file'],
  );
});
test('document edits cannot relink, rename or replace original bytes', () => {
  assert.deepEqual(metadata(form(), { title: 'A', category: 'Plans', description: 'old' }), {
    description: '',
  });
  const data = form();
  data.set('title', '  ');
  assert.throws(() => metadata(data));
});
test('documents reject unsupported, empty or oversized files', () => {
  for (const file of [
    new File([], 'a.pdf'),
    new File(['x'], 'a.doc'),
    new File([new Uint8Array(10485761)], 'a.png'),
  ])
    assert.throws(() => uploadPayload(form(file), null, true));
});
test('search, dates and record filters are encoded and role restricted', () => {
  const options = {
    page: 2,
    archived: true,
    search: ' A & B ',
    filters: { from: 'BS:2081-01-01', category: 'tax', link: { kind: 'employee', id: 4 } },
  };
  assert.equal(
    documentPath(options),
    'documents/?page=2&search=A+%26+B&category=tax&from=BS%3A2081-01-01',
  );
  assert.match(documentPath({ ...options, owner: true }), /archived=true.*employee=4/);
});
test('upload dates follow Kathmandu office time', () =>
  assert.equal(uploadedOn('2025-02-01T18:30:00Z'), '2 Feb 2025'));
