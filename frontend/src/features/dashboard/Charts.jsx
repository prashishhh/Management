import { AdminIcon as Icon } from '../../components/ui/AdminIcon';

export function MetricCard({
  eyebrow,
  value,
  note,
  icon,
  badgeText,
  badgeTrend,
  tone = 'default',
}) {
  return (
    <article className={`admin-metric ${tone === 'attention' ? 'admin-metric-attention' : ''}`}>
      <div className="admin-metric-header">
        <span className="admin-metric-title">{eyebrow}</span>
        {icon && (
          <div className="admin-metric-icon-box">
            <Icon name={icon} />
          </div>
        )}
      </div>
      <div className="admin-metric-value-row">
        <strong className="admin-metric-value">{value}</strong>
        {badgeText && (
          <span className={`admin-metric-badge ${badgeTrend ?? 'up'}`}>
            {badgeTrend === 'up' ? '↑' : '↓'} {badgeText}
          </span>
        )}
      </div>
      <span className="admin-metric-note">{note}</span>
    </article>
  );
}

export function ExpenseChart({ data }) {
  if (!data.length) {
    return (
      <div className="admin-chart-empty">
        <p>No expenses recorded in this period.</p>
      </div>
    );
  }

  const maximum = Math.max(...data.map((item) => Number(item.amount)), 0.04);
  const rawStep = maximum / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.max(0.01, Math.ceil(rawStep / magnitude) * magnitude);
  const chartMaximum = step * 4;
  const ticks = [chartMaximum, step * 3, step * 2, step, 0];

  return (
    <div className="admin-revenue-chart">
      <div className="admin-revenue-axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ '--tick-position': `${(tick / chartMaximum) * 100}%` }}>
            {formatCompactMoney(tick)}
          </span>
        ))}
      </div>
      <div className="admin-revenue-plot">
        <div className="admin-revenue-grid" aria-hidden="true">
          {ticks.map((tick) => (
            <span key={tick} style={{ '--tick-position': `${(tick / chartMaximum) * 100}%` }} />
          ))}
        </div>
        <div className="admin-revenue-bars" style={{ '--bar-count': data.length }}>
          {data.map((item, index) => {
            const revenue = Number(item.amount);
            const barHeight = revenue ? (revenue / chartMaximum) * 100 : 0;
            return (
              <div className="admin-revenue-column" key={item.date}>
                <div
                  aria-label={`${formatFullDate(item.date)}: ${formatMoney(item.amount)}`}
                  className="admin-revenue-track"
                  style={{ '--bar-height': `${barHeight}%` }}
                  tabIndex={0}
                >
                  <span className="admin-revenue-fill" />
                  <span className="admin-revenue-tooltip" role="tooltip">
                    <small>{formatFullDate(item.date)}</small>
                    <strong>{formatMoney(item.amount)}</strong>
                  </span>
                </div>
                {(data.length <= 10 || index % Math.ceil(data.length / 6) === 0) && (
                  <small>{formatShortDate(item.date)}</small>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Breakdown({ segments }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0);
  if (!total)
    return (
      <div className="admin-chart-empty">
        <p>No payment methods recorded.</p>
      </div>
    );
  let percent = 0;
  const slices = segments.map((item) => {
    const start = percent;
    percent += (item.value / total) * 100;
    return item.color + ' ' + start + '% ' + percent + '%';
  });
  return (
    <div className="overview-payments">
      <div
        className="overview-ring"
        aria-hidden="true"
        style={{ background: 'conic-gradient(' + slices.join(',') + ')' }}
      >
        <div>
          <strong>{segments.length}</strong>
          <small>{segments.length === 1 ? 'Method' : 'Methods'}</small>
        </div>
      </div>
      <dl>
        {segments.map((item) => (
          <div key={item.label}>
            <dt>
              <i style={{ background: item.color }} />
              {item.label}
            </dt>
            <dd>{formatMoney(item.exact)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
import { money as formatMoney } from '../expenses/model/expense';
export { formatMoney };

function formatCompactMoney(value) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 }).format(
    value,
  );
}
function formatShortDate(value) {
  return new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(`${value}T00:00:00`));
}

function formatFullDate(value) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`));
}
