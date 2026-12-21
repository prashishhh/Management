export const filters = [
  'category',
  'vendor',
  'payment_method',
  'from',
  'to',
  'min_amount',
  'max_amount',
  'has_receipt',
];
export function query(search, values) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  for (const field of filters) if (values[field]?.trim()) params.set(field, values[field].trim());
  return params.toString();
}
export function payload(form, record) {
  const result = {};
  for (const field of [
    'date',
    'title',
    'amount',
    'category',
    'vendor',
    'payment_method',
    'description',
  ]) {
    const value = String(form.get(field) ?? '').trim();
    if (value !== record?.[field]) result[field] = value;
  }
  return result;
}
export function money(value) {
  const [whole, decimal = '00'] = String(value).split('.');
  return 'NPR ' + BigInt(whole).toLocaleString('en-IN') + '.' + decimal.padEnd(2, '0');
}
export function validateFiles(files) {
  if (files.length > 10) throw Error('Choose up to 10 receipts at once.');
  for (const file of files) {
    if (!file.size || file.size > 10 * 1024 * 1024)
      throw Error('Each receipt must be nonempty and at most 10 MiB.');
    if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) throw Error('Choose PDF, PNG or JPEG receipts.');
  }
}
export function dateDefaults(value) {
  return value?.startsWith('BS:') ? { date_bs: value.slice(3) } : { date: value };
}
