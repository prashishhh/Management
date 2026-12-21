import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { eventPath, humanize, dateTime, resourceLabel } from '../model/event';
export default function Register({ search, filters, view, clear }) {
  const [page, setPage] = useState(1);
  const state = useRecords(eventPath({ search, filters, page }), readRegister);
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="audit" />
        </span>
        <h3>No matching events</h3>
        {(search.trim() || Object.keys(filters).length > 0) && (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {data.count} {data.count === 1 ? 'event' : 'events'}
        </span>
        <span>Newest first · Nepal time</span>
      </div>
      <table className="emp-table audit-table">
        <thead>
          <tr>
            {['Time', 'Actor', 'Action', 'Record', 'Details'].map((field) => (
              <th key={field}>{field}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => (
            <tr key={row.id} onClick={() => view(row)}>
              <td>
                <button
                  className="emp-person"
                  aria-label={'View event #' + row.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    view(row);
                  }}
                >
                  <span>
                    {dateTime(row.occurred_at)}
                    <small>Event #{row.id}</small>
                  </span>
                </button>
              </td>
              <td>
                {row.actor_name || 'Unknown'}
                <small>Actor #{row.actor}</small>
              </td>
              <td className="emp-state">
                <span className={'audit-action audit-' + row.action}>{humanize(row.action)}</span>
              </td>
              <td>{resourceLabel(row.resource, row.record_id)}</td>
              <td>
                <div className="audit-note">
                  {row.reason ||
                    row.changed_fields.map(humanize).join(', ') ||
                    (row.changes.file_type ? row.changes.file_type.toUpperCase() : '—')}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pages {...{ data, page, setPage }} />
    </>
  );
}
