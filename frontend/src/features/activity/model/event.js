export const actions = [
  'create',
  'update',
  'archive',
  'restore',
  'login',
  'logout',
  'password_change',
  'staff_create',
  'staff_update',
  'preview',
  'download',
  'export',
  'enable',
];
export const resources = {
  'accounts.user': 'User account',
  'employees.employee': 'Employee',
  'employees.leave': 'Leave',
  'expenses.expense': 'Expense',
  'expenses.expensecategory': 'Expense category',
  'income.income': 'Income',
  'income.incomecategory': 'Income category',
  'letters.letter': 'Letter',
  'documents.document': 'Document',
  'payroll.payrollentry': 'Payroll entry',
  'reports.summary': 'Office report',
  'reports.expenses': 'Expense report',
  'reports.income': 'Income report',
  'backup.archive': 'Backup',
  'backup.settings': 'Backup settings',
};
export const filterNames = {
  actor: 'Actor ID',
  action: 'Action',
  resource: 'Resource',
  record_id: 'Record ID',
  from: 'From',
  to: 'Through',
};
export function eventPath({ search = '', filters = {}, page = 1 } = {}) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  for (const key of Object.keys(filterNames)) {
    const value = String(filters[key] ?? '').trim();
    if (value) params.set(key, value);
  }
  return 'audit/?' + params;
}
export function humanize(value) {
  const label = value.replaceAll('_', ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}
export function resourceLabel(value, id) {
  return (
    (Object.hasOwn(resources, value) ? resources[value] : value) + (id == null ? '' : ' #' + id)
  );
}
const local = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'Asia/Kathmandu',
});
export const dateTime = (value) => local.format(new Date(value));
export function display(value) {
  if (value === undefined) return 'Not recorded';
  if (value === null) return 'None';
  if (value === '') return 'Empty';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}
export function snapshot(changes, changedFields) {
  const { before, after, ...extra } = changes;
  const changed = new Set(changedFields);
  const names = new Set([
    ...changedFields,
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ]);
  const rows = Array.from(names, (field) => ({
    field,
    changed: changed.has(field),
    before: display(before?.[field]),
    after: display(after?.[field]),
  }));
  return { rows, extra, hasBefore: Boolean(before), hasAfter: Boolean(after) };
}
