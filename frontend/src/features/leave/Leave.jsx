import { useEffect, useState } from 'react';
import { Confirmation } from '../registers/components/Controls';
import { useEmployeeNames } from '../registers/components/EmployeePicker';
import { changeArchive } from '../registers/api';
import LoadState from '../../components/ui/LoadState';
import { displayDate } from '../employees/model/profile';
import { leavePath, statuses } from './model/leave';
import LeaveForm from './views/LeaveForm';
import Register from './views/Register';
import Filters from './views/Filters';
import Details from './views/Details';
import './leave.css';
export default function Leave({ owner, ...props }) {
  return owner ? <Workspace {...props} /> : null;
}
function Workspace({ search, setSearch, refreshOverview }) {
  const [archived, setArchived] = useState(false);
  const [filters, setFilters] = useState({});
  const [term, setTerm] = useState(search);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState({});
  const lookup = useEmployeeNames();
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 230);
    return () => clearTimeout(timer);
  }, [search]);
  const { mode, record, person } = dialog;
  const close = () => setDialog({});
  const view = (record, person) => setDialog({ mode: 'details', record, person });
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
  function done(saved) {
    if (!record) {
      clear();
      setArchived(false);
    }
    refresh(saved.category + ' leave saved · ' + statuses[saved.status]);
  }
  const options = { search: term, filters, archived };
  const applied = Object.entries(filters).filter(([, value]) => value);
  return (
    <div className="admin-dashboard emp leave">
      <div className="admin-dashboard-heading">
        <h1>Leave</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
          <span aria-hidden="true">+</span>Add leave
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
      <section className="admin-panel emp-directory" aria-label="Leave register">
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
          <button className="emp-secondary" onClick={() => setDialog({ mode: 'filters' })}>
            Filters{applied.length ? ' (' + applied.length + ')' : ''}
          </button>
        </div>
        {applied.length > 0 && (
          <div className="leave-chips">
            {applied.map(([key, value]) => (
              <button
                key={key}
                className="emp-secondary"
                onClick={() => setFilters({ ...filters, [key]: undefined })}
              >
                {key === 'employee'
                  ? value.employee_code + ' · ' + value.full_name
                  : key === 'status'
                    ? statuses[value]
                    : 'Category · ' + value}{' '}
                ×
              </button>
            ))}
            <button className="emp-link" onClick={() => setFilters({})}>
              Reset filters
            </button>
          </div>
        )}
        {lookup.error || lookup.loading ? (
          <LoadState {...lookup} />
        ) : term === search ? (
          <Register
            key={leavePath(options) + ':' + revision}
            employees={lookup.employees}
            {...{ options, view, clear }}
            filtered={term.trim() || applied.length > 0}
          />
        ) : (
          <p className="emp-wait" role="status">
            Finding leave requests…
          </p>
        )}
      </section>
      {mode === 'filters' && (
        <Filters
          filters={filters}
          close={close}
          apply={(values) => {
            setFilters(values);
            close();
          }}
        />
      )}
      {mode === 'form' && (
        <LeaveForm
          {...{ person, record, done }}
          close={() => (record ? view(record, person) : close())}
        />
      )}
      {mode === 'details' && (
        <Details
          {...{ record, person, close, done }}
          edit={() => setDialog({ mode: 'form', person, record })}
          archive={() => setDialog({ mode: 'archive', person, record })}
        />
      )}
      {mode === 'archive' && (
        <Confirmation
          title={archived ? 'Restore leave?' : 'Archive leave?'}
          description={
            person.full_name +
            ' · ' +
            record.category +
            ' · ' +
            displayDate(record.start_on) +
            ' – ' +
            displayDate(record.end_on)
          }
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          close={() => view(record, person)}
          action={async () => {
            await changeArchive('employee-leaves', record);
            refresh(archived ? 'Leave restored.' : 'Leave archived.');
          }}
        />
      )}
    </div>
  );
}
