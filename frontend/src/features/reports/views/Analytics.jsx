import { useState } from 'react';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { money } from '../../expenses/model/expense';
import { listedSections, reportSections } from '../model/report';
import Breakdown from '../components/Breakdown';
function Panel({ section }) {
  const { title, icon, note, total, money: currency, groups, preferredGroup } = section;
  const [group, setGroup] = useState(preferredGroup || 'categories');
  const selectable = title === 'Expenses';
  const selected = selectable ? groups.filter((item) => item.key === group) : groups;
  return (
    <article className="admin-panel report-panel" aria-label={title}>
      <div className="emp-toolbar">
        <h2>
          <AdminIcon name={icon} />
          {title}
        </h2>
        {selectable && (
          <select
            aria-label="Group expenses by"
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            {groups.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <strong className="report-value">{currency ? money(total) : total.toLocaleString()}</strong>
      <p className="emp-muted">{note}</p>
      {selected.map((item, index) => (
        <Breakdown
          key={item.label || index}
          group={item}
          currency={currency}
          heading={selected.length > 1}
        />
      ))}
    </article>
  );
}
export default function Analytics({ report, search, setSearch }) {
  const sections = listedSections(reportSections(report), search);
  return (
    <>
      {search.trim() && (
        <div className="admin-panel emp-toolbar">
          <span>
            {sections.length
              ? 'Showing matching sections. Exports include the full report.'
              : 'No matching sections.'}
          </span>
          <button className="emp-link" onClick={() => setSearch('')}>
            Clear search
          </button>
        </div>
      )}
      <div className="report-grid">
        {sections.map((section) => (
          <Panel key={section.title + ':' + (section.preferredGroup || '')} section={section} />
        ))}
      </div>
    </>
  );
}
