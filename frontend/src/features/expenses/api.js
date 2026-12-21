import { writeRecord } from '../registers/api.js';
import { office } from '../../api/office.js';
export const saveExpense = (id, data) =>
  writeRecord(id ? 'expenses/' + id + '/' : 'expenses/', id ? 'PATCH' : 'POST', data);
export const addCategory = (name) => writeRecord('expense-categories/', 'POST', { name });
export function uploadReceipts(id, files) {
  const form = new FormData();
  for (const file of files) form.append('files', file);
  return writeRecord('expenses/' + id + '/receipts/', 'POST', form);
}
export async function categories(path, signal) {
  const names = [];
  for (let page = 1; ; page++) {
    const data = await office(path + '?page=' + page, signal);
    names.push(...data.results.map((row) => row.name));
    if (!data.next) return names;
  }
}
export { readRegister as readExpenses, download } from '../registers/api.js';
