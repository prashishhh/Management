import { writeRecord } from '../registers/api.js';
import { office } from '../../api/office.js';
import { expenses } from './model/books.js';
export const saveExpense = (id, data, book = expenses) =>
  writeRecord(book.path + '/' + (id ? id + '/' : ''), id ? 'PATCH' : 'POST', data);
export const addCategory = (name, book = expenses) =>
  writeRecord(book.categories + '/', 'POST', { name });
export function uploadReceipts(id, files, book = expenses) {
  const form = new FormData();
  for (const file of files) form.append('files', file);
  return writeRecord(book.path + '/' + id + '/' + book.filePath + '/', 'POST', form);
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
