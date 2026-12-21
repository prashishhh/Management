import { groupRows } from '../model/report';
import { money } from '../../expenses/model/expense';
export default function Breakdown({ group, currency, heading }) {
  const rows = groupRows(group);
  const max = rows.reduce((n, [, value]) => Math.max(n, Number(value)), 0);
  return (
    <div className="report-breakdown">
      {heading && <h3>{group.label}</h3>}
      {!rows.length ? (
        <p className="emp-muted">No records in this period.</p>
      ) : (
        <dl>
          {rows.map(([name, value]) => (
            <div className="report-row" key={name}>
              <dt>{name}</dt>
              <dd>{currency ? money(value) : value.toLocaleString()}</dd>
              <div aria-hidden="true" className="report-track">
                <span style={{ width: (max ? (100 * Number(value)) / max : 0) + '%' }} />
              </div>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
