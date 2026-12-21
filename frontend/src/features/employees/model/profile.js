export const profileFields = [
  'full_name',
  'department',
  'designation',
  'joined_on',
  'active',
  'left_on',
  'phone',
  'email',
  'address',
  'permanent_address',
  'identification_type',
  'identification_number',
];

export function profilePayload(form, original) {
  const fields = {};
  for (const key of profileFields) {
    let value = String(form.get(key) ?? '').trim();
    if (key === 'active') value = value === 'true';
    if (key === 'left_on' && (!value || fields.active)) value = null;
    if (!original || value !== original[key]) fields[key] = value;
  }
  return fields;
}

export function directoryPath(search, filters, owner, page) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (filters.status === 'archived' && owner) params.set('archived', 'true');
  if (['active', 'inactive'].includes(filters.status))
    params.set('active', String(filters.status === 'active'));
  for (const name of ['department', 'designation', ...(owner ? ['from', 'to'] : [])]) {
    if (filters[name]?.trim()) params.set(name, filters[name].trim());
  }
  return 'employees/?' + params;
}

export function displayDate(day) {
  if (!day) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(day));
}

export function initials(name) {
  const parts = name.trim().split(/\s+/);
  return (parts[0].slice(0, 1) + (parts.length > 1 ? parts.at(-1).slice(0, 1) : '')).toUpperCase();
}
