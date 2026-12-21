import './local-session.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signIn, signOut } from '../src/api/session.js';
import { changeArchive, readRegister } from '../src/features/registers/api.js';
import { uploadDocument, updateDocument, fileBlob } from '../src/features/documents/api.js';
import { documentPath, uploadPayload } from '../src/features/documents/model/document.js';
import { saveExpense } from '../src/features/expenses/api.js';
import { saveLetter } from '../src/features/letters/api.js';
const { QA_IMAGE, QA_PDF, QA_PASSWORD } = process.env;
assert.ok(QA_IMAGE && QA_PDF && QA_PASSWORD);
const pdf = readFileSync(QA_PDF);
const image = readFileSync(QA_IMAGE);
function upload(link, owner = true) {
  const form = new FormData();
  form.set(
    'file',
    link?.kind === 'letter'
      ? new File([readFileSync(process.env.QA_JPG)], 'scan.jpeg')
      : link
        ? new File([image], 'image.png')
        : new File([pdf], 'test.pdf'),
  );
  form.set('title', 'QA upload');
  form.set('category', 'Document QA');
  form.set('description', 'Test only');
  return uploadDocument(uploadPayload(form, link, owner));
}
const list = (opts) => readRegister(documentPath({ search: 'QA upload', ...opts }));
await signIn('qaowner', QA_PASSWORD);
const expense = await saveExpense(null, {
  title: 'Archive QA',
  amount: '12.00',
  date: '2025-01-01',
  category: 'QA',
  payment_method: 'Cash',
});
const letter = await saveLetter(null, {
  direction: 'IN',
  date: '2025-01-01',
  subject: 'Archive QA',
  party: 'Partner',
});
const employee = (await readRegister('employees/')).results[0];
const privateFile = await upload();
const hr = await upload({ kind: 'employee', id: employee.id });
await updateDocument(privateFile.id, { description: 'Document changes' });
await assert.rejects(updateDocument(privateFile.id, { letter: letter.id }));
assert.equal((await fileBlob(privateFile.id, 2)).type, 'image/png');
await assert.rejects(fileBlob(privateFile.id, 3), /invalid page/i);
assert.deepEqual(Buffer.from(await (await fileBlob(privateFile.id)).arrayBuffer()), pdf);
assert.equal(
  (
    await list({
      owner: true,
      filters: { category: 'document qa', link: { kind: 'employee', id: employee.id } },
    })
  ).count,
  1,
);
await signOut();
await signIn('qastaff', QA_PASSWORD);
for (const row of [privateFile, hr]) {
  await assert.rejects(fileBlob(row.id, 1), /missing/);
  await assert.rejects(fileBlob(row.id), /missing/);
}
const receipt = await upload({ kind: 'expense', id: expense.id }, false);
const scan = await upload({ kind: 'letter', id: letter.id }, false);
assert.equal((await fileBlob(scan.id, 1)).type, 'image/png');
assert.equal((await list()).count, 2);
await assert.rejects(updateDocument(receipt.id, { title: 'Blocked' }));
await assert.rejects(changeArchive('documents', scan));
await assert.rejects(readRegister('documents/?archived=true'));
await signOut();
await signIn('qaowner', QA_PASSWORD);
await changeArchive('documents', receipt);
const archived = await list({ owner: true, archived: true });
assert.equal(archived.count, 1);
await changeArchive('documents', archived.results[0]);
assert.equal((await readRegister('expenses/' + expense.id + '/')).receipt_count, 1);
await changeArchive('letters', letter);
await signOut();
await signIn('qastaff', QA_PASSWORD);
assert.equal((await list()).count, 1);
await assert.rejects(fileBlob(scan.id));
assert.deepEqual(Buffer.from(await (await fileBlob(receipt.id)).arrayBuffer()), image);
await signOut();
await signIn('qaowner', QA_PASSWORD);
for (let i = 0; i < 22; i++) await upload({ kind: 'employee', id: employee.id });
assert.equal((await list({ page: 2 })).results.length, 1);
assert.equal(
  (await readRegister('audit/?resource=documents.document&record_id=' + privateFile.id)).results[0]
    .action,
  'download',
);
await signOut();
console.log('Document API, permissions, pagination, preview and download checks passed.');
