import { Link } from 'react-router-dom';
import { formatMoney } from './Charts';
import { monthGrid, palette } from './data';

const compact = (value) =>
  'NPR ' +
  new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
const monthName = (iso, style = 'short') =>
  new Intl.DateTimeFormat('en', { month: style, timeZone: 'UTC' }).format(
    new Date(iso + 'T00:00:00Z'),
  );

export function Donut({ groups, count, label }) {
  const total = groups.reduce((sum, row) => sum + row.value, 0);
  let at = 0;
  const slices = groups.map((row, i) => {
    const start = at;
    at += total ? (row.value / total) * 100 : 0;
    return palette[i % palette.length] + ' ' + start + '% ' + at + '%';
  });
  return (
    <div className="dash-donut-wrap">
      <div
        className="dash-donut"
        aria-hidden="true"
        style={{ background: total ? 'conic-gradient(' + slices.join(',') + ')' : '#eef0f6' }}
      >
        <div>
          <strong>{count}</strong>
          <small>{label}</small>
        </div>
      </div>
      <ul className="dash-legend">
        {groups.map((row, i) => (
          <li key={row.name}>
            <i style={{ background: palette[i % palette.length] }} />
            <span>{row.name}</span>
            <strong>{total ? Math.round((row.value / total) * 100) + '%' : '—'}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MiniBars({ series }) {
  const max = Math.max(...series.map((row) => Number(row.amount)), 1);
  return (
    <div className="dash-bars" role="img" aria-label="Monthly spending">
      {series.map((row, i) => (
        <span key={row.date} title={monthName(row.date, 'long') + ': ' + formatMoney(row.amount)}>
          <i
            className={i === series.length - 1 ? 'dash-bar-now' : ''}
            style={{ height: Math.max(6, (Number(row.amount) / max) * 100) + '%' }}
          />
          <small>{monthName(row.date)}</small>
        </span>
      ))}
    </div>
  );
}

/** Income beside expenses for each month, on one scale. */
export function CashFlow({ income, spent }) {
  const max = Math.max(...[...income, ...spent].map((row) => Number(row.amount)), 1);
  return (
    <>
      <ul className="dash-key">
        <li>
          <i className="dash-in" /> Income
        </li>
        <li>
          <i className="dash-out" /> Expenses
        </li>
      </ul>
      <div className="dash-bars dash-pairs" role="group" aria-label="Income and expenses by month">
        {income.map((row, i) => {
          const label =
            monthName(row.date, 'long') +
            ': income ' +
            formatMoney(row.amount) +
            ', expenses ' +
            formatMoney(spent[i].amount);
          return (
            <span key={row.date} role="img" aria-label={label} title={label}>
              <b>
                {[row, spent[i]].map((item, n) => (
                  <i
                    key={n}
                    className={n ? 'dash-out' : 'dash-in'}
                    style={{ height: Math.max(2, (Number(item.amount) / max) * 100) + '%' }}
                  />
                ))}
              </b>
              <small>{monthName(row.date)}</small>
            </span>
          );
        })}
      </div>
    </>
  );
}

export function Trend({ badgeText, badgeTrend }) {
  if (!badgeText) return null;
  return (
    <span className={'dash-chip dash-chip-' + badgeTrend}>
      {badgeTrend === 'up' ? '↑' : '↓'} {badgeText}
    </span>
  );
}

export function GroupList({ groups, total, title, note }) {
  return (
    <>
      <div className="dash-inset">
        <div>
          <small>{title}</small>
          <strong>{formatMoney(total)}</strong>
        </div>
        <small>{note}</small>
      </div>
      <ul className="dash-groups">
        {groups.map((row, i) => (
          <li key={row.name}>
            <Link to="/expenses">
              <span className="dash-tile" style={{ background: palette[i % palette.length] }}>
                {row.name.slice(0, 1).toUpperCase()}
              </span>
              <span>
                <strong>{row.name}</strong>
                <small>{formatMoney(row.exact)}</small>
              </span>
              <span className="dash-chevron" aria-hidden="true">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Team({ employees, total }) {
  return (
    <>
      <table className="dash-team">
        <thead>
          <tr>
            <th>Member</th>
            <th>Department</th>
          </tr>
        </thead>
        <tbody>
          {employees.slice(0, 5).map((row) => (
            <tr key={row.id}>
              <td>
                <span className="dash-avatar" aria-hidden="true">
                  {row.full_name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join('')
                    .toUpperCase()}
                </span>
                <span>
                  <strong>{row.full_name}</strong>
                  <small>{row.designation || '—'}</small>
                </span>
              </td>
              <td>{row.department || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!employees.length && <p className="admin-table-empty">No employees yet.</p>}
      <Link className="dash-more" to="/employees">
        View all {total} {total === 1 ? 'employee' : 'employees'}
      </Link>
    </>
  );
}

export function Calendar({ today, events }) {
  const marked = new Set(events.map((event) => event.date));
  return (
    <div className="dash-calendar">
      <div className="dash-calendar-head">
        <strong>
          {monthName(today, 'long')} {today.slice(0, 4)}
        </strong>
      </div>
      <table>
        <thead>
          <tr>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => (
              <th key={i}>{day}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(today).map((week, i) => (
            <tr key={i}>
              {week.map((day, j) => (
                <td key={j}>
                  {day && (
                    <span
                      className={
                        (day === today ? 'dash-today ' : '') +
                        (marked.has(day) ? 'dash-marked' : '')
                      }
                      aria-current={day === today ? 'date' : undefined}
                    >
                      {Number(day.slice(8))}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Upcoming({ events, today }) {
  if (!events.length) return <p className="dash-quiet">Nothing scheduled in the next 30 days.</p>;
  return (
    <ol className="dash-events">
      {events.slice(0, 6).map((event) => (
        <li key={event.key}>
          <time dateTime={event.date}>
            {event.date === today
              ? 'Today'
              : monthName(event.date) + ' ' + Number(event.date.slice(8))}
          </time>
          <Link to={event.path} className={'dash-event dash-event-' + event.kind}>
            <strong>{event.title}</strong>
            <small>{event.amount ? formatMoney(event.amount) : event.note}</small>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function Todo({ items }) {
  if (!items.length)
    return (
      <p className="dash-quiet">
        <span className="dash-dot dash-dot-ok" /> All caught up.
      </p>
    );
  return (
    <ul className="dash-todo">
      {items.map((item) => (
        <li key={item.path}>
          <Link to={item.path}>
            <span className={'dash-dot dash-dot-' + item.tone} />
            <span>{item.label}</span>
            <span className="dash-chevron" aria-hidden="true">
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export { compact };
