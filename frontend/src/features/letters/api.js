import { writeRecord } from '../registers/api.js';
import { validateScan } from './model/letter.js';
export function saveLetter(id, fields) {
  return writeRecord(id ? 'letters/' + id + '/' : 'letters/', id ? 'PATCH' : 'POST', fields);
}
export function uploadScan(id, file) {
  validateScan(file);
  const form = new FormData();
  form.set('letter', id);
  form.set('file', file);
  form.set('title', file.name.slice(0, 180));
  form.set('category', 'Letter scan');
  return writeRecord('documents/', 'POST', form);
}
