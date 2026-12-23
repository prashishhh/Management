export const directions = { IN: 'Incoming', OUT: 'Outgoing' };
export const statuses = {
  IN: ['Received', 'In review', 'Replied', 'Closed'],
  OUT: ['Draft', 'Sent', 'Delivered', 'Cancelled'],
};
const next = {
  Received: ['In review', 'Replied', 'Closed'],
  'In review': ['Replied', 'Closed'],
  Replied: ['Closed'],
  Closed: [],
  Draft: ['Sent', 'Cancelled'],
  Sent: ['Delivered'],
  Delivered: [],
  Cancelled: [],
};
export function statusChoices(direction, record) {
  const choices = statuses[direction];
  if (!record) return choices;
  const old = choices.find((value) => value.toLowerCase() === record.status.toLowerCase());
  return old ? [old, ...next[old]] : [record.status, ...choices];
}
export function locked(record) {
  if (!record) return false;
  return record.direction === 'OUT'
    ? record.status.toLowerCase() !== 'draft'
    : record.status.toLowerCase() === 'closed';
}
export function letterPayload(form, direction, record) {
  const fields = ['status', 'remarks'];
  if (!record) fields.push('date', 'reference');
  if (!locked(record)) {
    fields.push('subject', 'party');
    fields.push(direction === 'IN' ? 'sender_reference' : 'body');
  }
  const result = record ? {} : { direction };
  for (const field of fields) {
    if (!form.has(field)) continue;
    // Browsers submit textarea line breaks as CRLF.
    const value = String(form.get(field)).replaceAll('\r\n', '\n').trim();
    if (field === 'reference' && !value) continue;
    if (value !== record?.[field]) result[field] = value;
  }
  return result;
}
export function registerPath({
  search = '',
  direction = '',
  filters = {},
  archived = false,
  owner = false,
  page = 1,
}) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (direction) params.set('direction', direction);
  for (const field of ['from', 'to', 'status'])
    if (filters[field]) params.set(field, filters[field]);
  if (owner && archived) params.set('archived', 'true');
  return 'letters/?' + params;
}
export function validateScan(file) {
  if (!file?.size || file.size > 10 * 1024 * 1024)
    throw Error('Choose a nonempty file up to 10 MiB.');
  if (!/\.(pdf|png|jpe?g)$/i.test(file.name)) throw Error('Choose a PDF, PNG or JPEG file.');
}
