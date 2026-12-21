export const kinds = {
  rate: 'Monthly salary',
  payment: 'Salary payment',
  advance: 'Advance',
  deduction: 'Deduction',
};
export const bases = {
  full_month: 'Full monthly salary',
  calendar_days: 'Prorated by inclusive calendar days.',
  outside_employment: 'This month falls outside the employment period.',
  missing_departure_date: 'Set the inactive employee’s departure date to calculate salary.',
  missing_rate: 'No salary rate is available for the first employed day of this month.',
  conflicting_rates: 'Resolve conflicting salary rates before calculating the balance.',
  proration_required:
    'This is a partial month or includes a rate change. Select calendar-day proration only if your office uses that method.',
};
export function money(value) {
  if (value == null) return '—';
  const [whole, fraction = ''] = String(value).replace(/^-/, '').split('.');
  return (
    (String(value).startsWith('-') ? '−' : '') +
    'NPR ' +
    BigInt(whole).toLocaleString('en-IN') +
    '.' +
    fraction.padEnd(2, '0')
  );
}
export function ledgerPath({ search = '', archived = false, filters = {}, page = 1 } = {}) {
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (archived) params.set('archived', 'true');
  if (filters.employee?.id) params.set('employee', filters.employee.id);
  for (const field of ['kind', 'from', 'to']) if (filters[field]) params.set(field, filters[field]);
  return 'payroll/?' + params;
}
function employeeId(employee) {
  if (!employee?.id) throw Error('Select an employee first.');
  return employee.id;
}
export function entryPayload(form, employee) {
  const fields = { employee: employeeId(employee) };
  for (const name of ['kind', 'date', 'amount', 'period_on', 'note', 'reference']) {
    const value = String(form.get(name) ?? '').trim();
    if (value) fields[name] = value;
  }
  if (fields.kind === 'rate') delete fields.period_on;
  return fields;
}
export function statementPath(form, employee) {
  const month = form.get('month').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('Enter a valid month in YYYY-MM format.');
  const params = new URLSearchParams({
    employee: employeeId(employee),
    month: (form.get('calendar') === 'BS' ? 'BS:' : '') + month,
  });
  if (form.get('prorate')) params.set('prorate', 'calendar');
  return 'payroll/statement/?' + params;
}
