import { writeRecord } from '../registers/api.js';
export const saveEntry = (fields) => writeRecord('payroll/', 'POST', fields);
