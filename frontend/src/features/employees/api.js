import { writeRecord } from '../registers/api.js';
export { changeArchive, errorText, writeRecord } from '../registers/api.js';
export const saveEmployee = (id, fields) =>
  writeRecord(id ? 'employees/' + id + '/' : 'employees/', id ? 'PATCH' : 'POST', fields);

export const saveLeave = (id, fields) =>
  writeRecord(
    id ? 'employee-leaves/' + id + '/' : 'employee-leaves/',
    id ? 'PATCH' : 'POST',
    fields,
  );

export function uploadDocument(employee, form) {
  form.set('employee', employee.id);
  return writeRecord('documents/', 'POST', form);
}
