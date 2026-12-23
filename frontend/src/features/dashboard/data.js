import { describe as backupState } from '../backups/model/backup.js';
import { office } from '../../api/office.js';

export function ranges(today, months) {
  const [year, month] = today.split('-').map(Number);
  const date = (offset, day) =>
    new Date(Date.UTC(year, month - months + offset, day)).toISOString().slice(0, 10);
  const start = date(0, 1);
  return {
    start,
    end: today,
    current: 'from=' + start + '&to=' + today,
    previous: 'from=' + date(-months, 1) + '&to=' + date(0, 0),
    dates: Array.from({ length: months }, (_, index) => date(index, 1)),
  };
}

export async function loadPeriod(key, signal) {
  const [today, months, role] = key.split('/');
  const range = ranges(today, Number(months));
  const summary = 'expenses/summary/?';
  const [current, previous, missing, recent, income] = await Promise.all([
    office(summary + range.current, signal),
    office(summary + range.previous, signal),
    office(summary + range.current + '&has_receipt=false', signal),
    office('expenses/?' + range.current, signal),
    role === 'owner' ? office('income/summary/?' + range.current, signal) : null,
  ]);
  const monthly = (summary) =>
    range.dates.map((date) => ({ date, amount: summary.monthly[date.slice(0, 7)] ?? '0' }));
  return {
    income: income && { ...income, series: monthly(income) },
    current,
    previous,
    missing,
    recent: recent.results.slice(0, 5),
    series: monthly(current),
  };
}

export function comparison(current, previous) {
  if (!Number(previous)) return {};
  const pct = 100 * (Number(current) / Number(previous) - 1);
  if (Math.abs(pct) < 0.05) return {};
  return { badgeText: Math.abs(pct).toFixed(1) + '%', badgeTrend: pct > 0 ? 'up' : 'down' };
}

export const palette = ['#4f5bd5', '#1b2559', '#9aa3ec', '#3fa36b', '#e5a23a', '#e0605e'];

export function breakdown(methods) {
  const colors = palette;
  const entries = Object.entries(methods).sort((a, b) => b[1] - a[1]);
  return entries.map(([name, value], i) => ({
    label: name.charAt(0).toUpperCase() + name.slice(1),
    value: Number(value),
    exact: value,
    color: colors[i % colors.length],
  }));
}

export function searchPath(today, months, search) {
  return (
    'expenses/?' +
    ranges(today, months).current +
    '&' +
    new URLSearchParams({ search: search.trim() })
  );
}
export function orderRecent(rows, sort) {
  const result = [...rows];
  if (sort === 'oldest') result.reverse();
  if (sort === 'highest') result.sort((a, b) => Number(b.amount) - Number(a.amount));
  if (sort === 'lowest') result.sort((a, b) => Number(a.amount) - Number(b.amount));
  return result;
}
const money = (value) =>
  'NPR ' +
  Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Items the owner should act on, most urgent first. */
export function attentionItems(overview, missingReceipts = 0) {
  const items = [];
  const backup = overview.backup?.status;
  if (backup && backup !== 'verified') {
    const [title, note] = backupState(backup);
    items.push({
      path: '/backups',
      label: title,
      note,
      tone: backup === 'degraded' ? 'notice' : 'urgent',
    });
  }
  if (overview.pending_leave)
    items.push({
      path: '/employee-leaves',
      label:
        overview.pending_leave +
        ' leave ' +
        (overview.pending_leave === 1 ? 'request' : 'requests') +
        ' to review',
      note: 'Approve or reject pending requests.',
      tone: 'notice',
    });
  if (missingReceipts)
    items.push({
      path: '/expenses',
      label:
        missingReceipts +
        (missingReceipts === 1 ? ' expense needs' : ' expenses need') +
        ' a receipt',
      note: 'Upload receipts for expenses in this period.',
      tone: 'notice',
    });
  return items;
}

export function greeting(now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Asia/Kathmandu',
    }).format(now),
  );
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

const short = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kathmandu',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
function shortTime(value) {
  return Number.isFinite(Date.parse(value)) ? short.format(new Date(value)) : 'at an unknown time';
}

/** Largest groups first; the rest folded into "Other" so charts stay readable. */
export function topGroups(groups = {}, limit = 4) {
  const rows = Object.entries(groups)
    .map(([name, value]) => ({ name, value: Number(value), exact: value }))
    .sort((a, b) => b.value - a.value);
  if (rows.length <= limit) return rows;
  const rest = rows.slice(limit - 1);
  const other = rest.reduce((sum, row) => sum + row.value, 0);
  return [...rows.slice(0, limit - 1), { name: 'Other', value: other, exact: other.toFixed(2) }];
}

/** Weeks of a month (Monday first) as arrays of ISO dates or null padding. */
export function monthGrid(iso) {
  const [year, month] = iso.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Array((first.getUTCDay() + 6) % 7).fill(null);
  for (let day = 1; day <= days; day++)
    cells.push(year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0'));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Upcoming payroll payments and leave, soonest first. */
export function upcomingEvents(overview, leave = [], names = {}) {
  const events = [
    ...(overview.upcoming_payments || []).map((row) => ({
      key: 'pay' + row.id,
      date: row.date,
      kind: 'payment',
      title: 'Salary · ' + row.employee__full_name,
      amount: row.amount,
      path: '/payroll',
    })),
    ...leave
      .filter((row) => row.end_on >= overview.date)
      .map((row) => ({
        key: 'leave' + row.id,
        date: row.start_on,
        kind: 'leave',
        title:
          (names[row.employee] || 'Employee #' + row.employee) + ' · ' + row.category + ' leave',
        note: row.days + (row.days === 1 ? ' day' : ' days') + ' · ' + row.status,
        path: '/employee-leaves',
      })),
  ];
  return events.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

export async function loadPeople(key, signal) {
  const owner = key.endsWith('owner');
  const [employees, leave] = await Promise.all([
    office('employees/', signal),
    owner ? office('employee-leaves/?status=pending', signal) : { results: [] },
  ]);
  return { employees: employees.results, total: employees.count, leave: leave.results };
}
