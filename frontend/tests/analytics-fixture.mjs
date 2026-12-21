import './local-session.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { csrfToken, signIn, signOut } from '../src/api/session.js';
import { changeArchive, readRegister } from '../src/features/registers/api.js';
import { saveExpense } from '../src/features/expenses/api.js';
import { saveEntry } from '../src/features/payroll/api.js';
import { saveLetter, uploadScan } from '../src/features/letters/api.js';
import { saveEmployee, saveLeave } from '../src/features/employees/api.js';

export async function seed() {
  const { QA_PASSWORD, QA_IMAGE } = process.env;
  assert.ok(QA_PASSWORD && QA_IMAGE);
  await signIn('qaowner', QA_PASSWORD);
  const date = '2024-04-13';
  const employee = await saveEmployee(null, {
    full_name: 'Test Analyst',
    department: 'Finance',
    designation: 'Analyst',
    joined_on: date,
  });
  const transaction = {
    date,
    title: 'Office supplies',
    payment_method: 'Cash',
    category: 'Supplies',
    amount: '1000',
  };
  const expense = await saveExpense(null, transaction);
  const response = await fetch('/api/v1/expenses/' + expense.id + '/', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRFToken': await csrfToken(),
      'X-Change-Reason': 'Invoice correction',
    },
    body: JSON.stringify({ amount: '1200.25' }),
  });
  assert.equal(response.status, 200);
  await saveExpense(null, {
    ...transaction,
    title: 'Office training',
    category: 'Training',
    date: '2024-05-23',
    amount: '300.75',
    payment_method: 'Bank transfer',
  });
  await saveExpense(null, {
    ...transaction,
    title: 'Taxi',
    category: 'Travel',
    date: '2024-06-12',
    amount: '47.56',
  });
  const removed = await saveExpense(null, {
    ...transaction,
    title: 'Archived transaction',
    amount: '998.76',
  });
  await changeArchive('expenses', removed);
  for (let i = 0; i < 17; i++)
    await saveExpense(null, {
      ...transaction,
      date: '2024-04-12',
      title: 'Earlier expense ' + i,
      amount: '99.99',
    });
  for (const [kind, amount] of [
    ['rate', '50000'],
    ['payment', '7200'],
    ['advance', '300'],
    ['deduction', '150'],
  ]) {
    await saveEntry({ employee: employee.id, date, kind, amount });
  }
  await saveLeave(null, {
    employee: employee.id,
    start_on: '2024-06-12',
    end_on: '2024-06-13',
    category: 'Sick',
    status: 'approved',
  });
  const letter = await saveLetter(null, {
    date,
    direction: 'OUT',
    subject: 'Training',
    party: 'Office',
    status: 'Sent',
  });
  await uploadScan(
    letter.id,
    new File([readFileSync(QA_IMAGE)], 'scan.png', { type: 'image/png' }),
  );
  const event = (await readRegister('audit/?search=Invoice+correction')).results[0];
  assert.deepEqual(event.changed_fields, ['amount']);
  await signOut();
  return event;
}
