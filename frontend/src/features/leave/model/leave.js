export const statuses = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
export function leavePath({ search = '', filters = {}, archived = false, page = 1 } = {}) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (archived) params.set('archived', 'true');
  if (filters.employee?.id) params.set('employee', filters.employee.id);
  if (filters.category?.trim()) params.set('category', filters.category.trim());
  if (Object.hasOwn(statuses, filters.status)) params.set('status', filters.status);
  return 'employee-leaves/?' + params;
}
export function leaveFields(form, person, record) {
  if (!person?.id) throw Error('Select an employee.');
  const fields = record ? {} : { employee: person.id };
  for (const name of ['category', 'status', 'start_on', 'end_on', 'reason']) {
    const value = String(form.get(name) ?? '').trim();
    if (name === 'category' && !value) throw Error('Enter a leave category.');
    if (value !== record?.[name]) fields[name] = value;
  }
  return fields;
}
export function duration(days) {
  return days === 1 ? '1 day' : days + ' days';
}
