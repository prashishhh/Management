import { useState, useEffect } from 'react';
import { filterNames, eventPath } from './model/event';
import Details from './views/Details';
import Filters from './views/Filters';
import Integrity from './views/Integrity';
import Register from './views/Register';
import './audit.css';

export default function AuditLog({ owner, search, setSearch }) {
  const [filters, setFilters] = useState({});
  const [term, setTerm] = useState(search);
  const [dialog, setDialog] = useState({});
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 230);
    return () => clearTimeout(timer);
  }, [search]);
  if (!owner) return null;
  const close = () => setDialog({});
  const apply = (next) => {
    setFilters(next);
    close();
  };
  const scope = (next) => {
    setSearch('');
    setTerm('');
    apply(next);
  };
  const history = (resource, record_id) => scope({ resource, record_id });
  const clear = () => scope({});
  const entries = Object.entries(filters);
  return (
    <div className="admin-dashboard emp audit">
      <div className="admin-dashboard-heading">
        <h1>Audit log</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'integrity' })}>
          Integrity check
        </button>
      </div>
      <section className="admin-panel emp-directory" aria-label="Audit events">
        <div className="emp-toolbar">
          <strong>Activity history</strong>
          <div className="emp-links">
            <button className="emp-link" onClick={() => setRevision((n) => n + 1)}>
              Refresh
            </button>
            <button className="emp-secondary" onClick={() => setDialog({ mode: 'filters' })}>
              Filters{entries.length ? ' (' + entries.length + ')' : ''}
            </button>
          </div>
        </div>
        {entries.length > 0 && (
          <div className="audit-chips">
            {entries.map(([key, value]) => (
              <button
                key={key}
                className="emp-secondary"
                onClick={() =>
                  apply(Object.fromEntries(entries.filter(([field]) => field !== key)))
                }
              >
                {filterNames[key]} · {String(value).replace(/^BS:(\d{4}-\d{2}-\d{2})$/, '$1 BS')} ×
              </button>
            ))}
            <button className="emp-link" onClick={() => apply({})}>
              Reset filters
            </button>
          </div>
        )}
        {term === search ? (
          <Register
            key={eventPath({ search: term, filters }) + ':' + revision}
            search={term}
            filters={filters}
            clear={clear}
            view={(event) => setDialog({ mode: 'details', event })}
          />
        ) : (
          <p className="emp-wait" role="status">
            Finding events…
          </p>
        )}
      </section>
      {dialog.mode === 'details' && (
        <Details {...{ close, history }} event={dialog.event} actor={(actor) => scope({ actor })} />
      )}
      {dialog.mode === 'filters' && <Filters {...{ close, apply, filters }} />}
      {dialog.mode === 'integrity' && <Integrity {...{ close, result, setResult, history }} />}
    </div>
  );
}
