import { fileProblem, MAX_FILES } from '../../registers/files.js';
import { expenses } from './books.js';
const filterNames = (book) => [
  'category',
  book.match.name,
  'payment_method',
  'from',
  'to',
  'min_amount',
  'max_amount',
  book.fileFilter,
];
export function query(search, values, book = expenses) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  for (const field of filterNames(book)) if (values[field]?.trim()) params.set(field, values[field].trim());
  return params.toString();
}
export function payload(form, record, book = expenses) {
  const result = {};
  for (const field of [
    'date',
    book.title.name,
    'amount',
    'category',
    book.detail.name,
    'payment_method',
    book.text.name,
  ]) {
    const value = String(form.get(field) ?? '').trim();
    if (value !== record?.[field]) result[field] = value;
  }
  return result;
}
export function money(value) {
  const [, sign, whole, decimal = '00'] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value));
  return (sign && '−') + 'NPR ' + BigInt(whole).toLocaleString('en-IN') + '.' + decimal.padEnd(2, '0');
}
/** Exact difference of two amounts with up to two decimals. */
export function subtract(a, b) {
  const cents = (value) => {
    const [whole, decimal = ''] = String(value).split('.');
    return BigInt(whole + decimal.padEnd(2, '0'));
  };
  const total = cents(a) - cents(b);
  const digits = String(total < 0n ? -total : total).padStart(3, '0');
  return (total < 0n ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2);
}
export function validateFiles(files) {
  if (files.length > MAX_FILES) throw Error('Choose up to ' + MAX_FILES + ' files at once.');
  for (const file of files) {
    const problem = fileProblem(file);
    if (problem) throw Error(file.name + ' · ' + problem);
  }
}
export function dateDefaults(value) {
  return value?.startsWith('BS:') ? { date_bs: value.slice(3) } : { date: value };
}
