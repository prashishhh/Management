export const links = { employee: 'Employee', expense: 'Expense', letter: 'Letter', income: 'Income' };
export function allowedLinks(owner) {
  return Object.keys(links).filter(
    (kind) => owner || !['employee', 'income'].includes(kind),
  );
}
/** API collection for a linked kind. Income has no plural. */
export const collection = (kind) => (kind === 'income' ? 'income' : kind + 's');
export function linkedKind(row) {
  return Object.keys(links).find((kind) => row[kind]);
}
export function recordName(kind, row) {
  if (kind === 'employee') return row.employee_code + ' · ' + row.full_name;
  if (kind === 'expense') return row.expense_code + ' · ' + row.title;
  if (kind === 'income') return row.income_code + ' · ' + row.source;
  return row.reference + ' · ' + row.subject;
}
export function linkLabel(row) {
  const kind = linkedKind(row);
  return kind ? links[kind] + ' #' + row[kind] : 'Private';
}
export function documentPath({
  search = '',
  filters = {},
  owner = false,
  archived = false,
  page = 1,
}) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (owner && archived) params.set('archived', 'true');
  for (const key of ['category', 'from', 'to'])
    if (filters[key]?.trim()) params.set(key, filters[key].trim());
  const { kind, id } = filters.link || {};
  if (id && allowedLinks(owner).includes(kind)) params.set(kind, id);
  return 'documents/?' + params;
}
export function metadata(form, record) {
  const fields = {};
  for (const key of ['title', 'category', 'description']) {
    const value = String(form.get(key) ?? '').trim();
    if (!value && key !== 'description') throw Error('Enter a title and category.');
    if (record?.[key] !== value) fields[key] = value;
  }
  return fields;
}
export function uploadPayload(form, link, owner) {
  const file = form.get('file');
  if (!file?.size || file.size > 10 * 1024 * 1024)
    throw Error('Choose a nonempty file up to 10 MiB.');
  if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) throw Error('Choose a PDF, JPEG or PNG file.');
  const payload = new FormData();
  for (const [key, value] of Object.entries(metadata(form))) payload.set(key, value);
  if (link?.kind) {
    if (!allowedLinks(owner).includes(link.kind) || !link.id)
      throw Error('Select a linked record.');
    payload.set(link.kind, link.id);
  } else if (!owner) throw Error('Choose an expense or letter for this file.');
  payload.set('file', file);
  return payload;
}
export function uploadedOn(timestamp) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kathmandu',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}
