import './local-session.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signIn, signOut } from '../src/api/session.js';
import { changeArchive } from '../src/features/registers/api.js';
import {
  addCategory,
  saveExpense,
  uploadReceipts,
  readExpenses,
  categories,
} from '../src/features/expenses/api.js';
import { query } from '../src/features/expenses/model/expense.js';
const { QA_PASSWORD, QA_IMAGE } = process.env;
assert.ok(QA_PASSWORD && QA_IMAGE);
await signIn('qaowner', QA_PASSWORD);
await addCategory('Supplies');
await assert.rejects(addCategory('supplies'), /exists/);
assert.ok((await categories('expense-categories/')).includes('Supplies'));
const fields = {
  title: 'Printer ink',
  category: 'supplies',
  vendor: 'A & B',
  amount: '88.05',
  date: 'BS:2081-01-01',
  payment_method: 'Card',
  description: 'Office',
};
const row = await saveExpense(null, fields);
assert.equal(row.date, '2024-04-13');
await assert.rejects(saveExpense(null, { ...fields, amount: '0' }));
await assert.rejects(readExpenses('expenses/?min_amount=3&max_amount=2'), /reversed/);
const image = new File([readFileSync(QA_IMAGE)], 'file.png', { type: 'image/png' });
await assert.rejects(uploadReceipts(row.id, [image, new File(['broken'], 'bad.png')]));
const files = () => readExpenses('documents/?expense=' + row.id + '&archived=false');
assert.equal((await files()).count, 0);
const [file] = await uploadReceipts(row.id, [image, image]);
assert.equal((await files()).count, 2);
await changeArchive('documents', file);
assert.equal((await files()).count, 1);
await changeArchive('documents', { ...file, archived_at: 'yes' });
await saveExpense(null, { ...fields, amount: '90' });
const params = query(row.expense_code, {
  from: 'BS:2081-01-01',
  to: '2024-04-13',
  min_amount: '88',
  max_amount: '89',
  has_receipt: 'true',
  vendor: '& B',
  category: 'Supplies',
  payment_method: 'Card',
});
const summary = () => readExpenses('expenses/summary/?calendar=BS&' + params);
assert.equal((await summary()).monthly['2081-01'], '88.05');
assert.equal((await readExpenses('expenses/?' + params)).results[0].receipt_count, 2);
for (const type of ['pdf', 'xlsx']) {
  const response = await fetch('/api/v1/expenses/export/?type=' + type + '&' + params);
  assert.equal(response.status, 200);
  assert.equal(
    Buffer.from(await response.arrayBuffer())
      .subarray(0, 2)
      .toString(),
    type === 'pdf' ? '%P' : 'PK',
  );
}
await changeArchive('expenses', row);
assert.equal((await summary()).count, 0);
const archived = await readExpenses('expenses/?archived=true&' + params);
await changeArchive('expenses', archived.results[0]);
assert.equal((await summary()).total_npr, '88.05');
assert.equal(
  (await readExpenses('audit/?resource=expenses.expense&record_id=' + row.id)).results[0].action,
  'restore',
);
await signOut();
await signIn('qastaff', QA_PASSWORD);
const other = await saveExpense(null, { ...fields, category: 'Office goods' });
await saveExpense(other.id, { amount: '0.01' });
await uploadReceipts(other.id, [image]);
assert.equal((await readExpenses('expenses/summary/')).total_npr, '178.06');
for (let i = 0; i < 23; i++) await saveExpense(null, { ...fields, amount: '0.01' });
assert.equal((await readExpenses('expenses/?page=2')).results.length, 1);
assert.equal((await readExpenses('expenses/summary/')).total_npr, '178.29');
await assert.rejects(changeArchive('expenses', other));
await assert.rejects(addCategory('Blocked'));
for (const path of ['expenses/?archived=true', 'expenses/export/?type=pdf'])
  assert.equal((await fetch('/api/v1/' + path)).status, 403);
await signOut();
console.log('Expense API round trip passed for both roles.');
