import { useEffect, useState } from 'react';
import { Confirmation } from '../registers/components/Controls';
import { useEmployeeNames } from '../registers/components/EmployeePicker';
import { changeArchive } from '../registers/api';
import { ledgerPath, kinds, money } from './model/ledger';
import Register from './views/Register';
import Details from './views/Details';
import EntryForm from './views/EntryForm';
import Statement from './views/Statement';
import Filters from './views/Filters';
import './payroll.css';

export default function Payroll({ owner, ...props }) {
  return owner ? <Ledger {...props} /> : null;
}
function Ledger({ search, setSearch, refreshOverview }) {
  const { employees, error, retry } = useEmployeeNames();
  const [filters, setFilters] = useState({});
  const [archived, setArchived] = useState(false);
  const [dialog, setDialog] = useState({});
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [term, setTerm] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 230);
    return () => clearTimeout(timer);
  }, [search]);
  const { mode, record } = dialog;
  const close = () => setDialog({});
  const view = (record) => setDialog({ mode: 'details', record });
  function clear() {
    setFilters({});
    setSearch('');
  }
  function refresh(message) {
    setNotice(message);
    setRevision((n) => n + 1);
    refreshOverview();
    close();
  }
  function saved(row) {
    clear();
    setArchived(false);
    refresh(kinds[row.kind] + ' #' + row.id + ' saved.');
  }
  const applied = Object.entries(filters).filter(([, value]) => value);
  const options = { filters, archived, search: term };
  const employee = record ? employees.get(record.employee) : filters.employee;
  const labels = {
    kind: kinds[filters.kind],
    employee: filters.employee?.full_name,
    from: 'From ' + filters.from,
    to: 'Through ' + filters.to,
  };
  return (
    <div className="admin-dashboard emp pay">
      <div className="admin-dashboard-heading">
        <h1>Payroll</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
          <span aria-hidden="true">+</span>Add entry
        </button>
      </div>
      {notice && (
        <div className="emp-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
      <section className="admin-panel emp-directory" aria-label="Payroll ledger">
        <div className="emp-toolbar">
          <div className="emp-segments">
            {['Current', 'Archived'].map((label, index) => (
              <button
                key={label}
                aria-pressed={archived === !!index}
                onClick={() => setArchived(!!index)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="emp-links">
            <button className="emp-link" onClick={() => setDialog({ mode: 'statement' })}>
              Statement
            </button>
            <button className="emp-secondary" onClick={() => setDialog({ mode: 'filters' })}>
              Filters{applied.length ? ' (' + applied.length + ')' : ''}
            </button>
          </div>
        </div>
        {error && (
          <button className="emp-link" onClick={retry}>
            Reload employee names
          </button>
        )}
        {applied.length > 0 && (
          <div className="pay-chips">
            {applied.map(([key]) => (
              <button
                className="emp-secondary"
                key={key}
                onClick={() => setFilters({ ...filters, [key]: undefined })}
              >
                {labels[key]} ×
              </button>
            ))}
            <button className="emp-link" onClick={() => setFilters({})}>
              Reset filters
            </button>
          </div>
        )}
        {term === search ? (
          <Register
            key={ledgerPath(options) + ':' + revision}
            {...{ options, employees, view, clear }}
            filtered={term.trim() || applied.length > 0}
          />
        ) : (
          <div className="emp-wait" role="status">
            Finding entries…
          </div>
        )}
      </section>
      {mode === 'filters' && (
        <Filters
          {...{ archived, filters, close }}
          apply={(values) => {
            setFilters(values);
            close();
          }}
        />
      )}
      {mode === 'form' && (
        <EntryForm initialEmployee={employee} initialKind={filters.kind} {...{ saved, close }} />
      )}
      {mode === 'details' && (
        <Details
          {...{ employee, record, close }}
          archive={() => setDialog({ mode: 'archive', record })}
          statement={() => setDialog({ mode: 'statement', record })}
        />
      )}
      {mode === 'statement' && (
        <Statement
          initialEmployee={employee}
          month={record?.period_on?.slice(0, 7)}
          close={() => (record ? view(record) : close())}
        />
      )}
      {mode === 'archive' && (
        <Confirmation
          title={archived ? 'Restore entry?' : 'Archive entry?'}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          description={
            (employee?.full_name || 'Employee #' + record.employee) +
            ' · ' +
            record.date +
            ' · ' +
            kinds[record.kind] +
            ' #' +
            record.id +
            ' · ' +
            money(record.amount) +
            (archived
              ? ' will be included in payroll again if there are no conflicts.'
              : ' will be excluded from payroll. This can change current and historical statements.')
          }
          close={() => view(record)}
          action={async () => {
            await changeArchive('payroll', record);
            refresh('Entry #' + record.id + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </div>
  );
}
