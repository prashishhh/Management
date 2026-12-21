import { createContext, useContext, useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import { loadEmployees, matchEmployees } from '../employeeDirectory';
import { Dialog, Field, Pages } from './Controls';
import './employeePicker.css';

const EmployeeContext = createContext(null);
const empty = new Map();
export function EmployeeDirectory({ children }) {
  const { data, error, retry } = useRecords('employees/', loadEmployees);
  const directory = { employees: data || empty, error, retry, loading: !data && !error };
  return <EmployeeContext.Provider value={directory}>{children}</EmployeeContext.Provider>;
}
export function useEmployeeNames() {
  return useContext(EmployeeContext);
}
function Options({ allowArchived, close, select }) {
  const { employees, error, retry, loading } = useEmployeeNames();
  const [term, setTerm] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(1);
  const matches = matchEmployees(employees, term, archived);
  const size = 10;
  return (
    <Dialog title="Select employee" close={close}>
      <div className="emp-body">
        <Field
          label="Search employees"
          type="search"
          autoFocus
          placeholder="Name, code, department or position"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setPage(1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        />
        {allowArchived && (
          <label className="emp-check">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => {
                setArchived(e.target.checked);
                setPage(1);
              }}
            />
            Search archived employees
          </label>
        )}
        {loading ? (
          <p role="status">Loading employees…</p>
        ) : error ? (
          <div role="alert">
            <p>{error}</p>
            <button type="button" className="emp-link" onClick={retry}>
              Try again
            </button>
          </div>
        ) : matches.length === 0 ? (
          <p>No matching employees.</p>
        ) : (
          <>
            <div className="picker-results">
              {matches.slice((page - 1) * size, page * size).map((row) => (
                <button key={row.id} type="button" onClick={() => select(row)}>
                  <strong>{row.full_name}</strong>
                  <small>
                    {[
                      row.employee_code,
                      row.department,
                      row.designation,
                      row.archived_at ? 'Archived' : !row.active ? 'Inactive' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </button>
              ))}
            </div>
            <Pages
              data={{
                previous: page > 1,
                next: matches.length > page * size,
                count: matches.length,
              }}
              page={page}
              setPage={setPage}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}
export default function EmployeePicker({
  value,
  onChange,
  allowArchived = false,
  required = false,
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="emp-wide employee-picker">
      <div>
        {value ? (
          <>
            <strong>{value.full_name}</strong>
            <small>
              {value.employee_code}
              {value.archived_at ? ' · Archived' : !value.active ? ' · Inactive' : ''}
            </small>
          </>
        ) : required ? (
          'Employee'
        ) : (
          'All employees'
        )}
      </div>
      <div className="emp-links">
        {value && !required && (
          <button type="button" className="emp-link" onClick={() => onChange(null)}>
            Clear employee
          </button>
        )}
        <button type="button" className="emp-secondary" onClick={() => setOpen(true)}>
          {value ? 'Change employee' : 'Select employee'}
        </button>
      </div>
      {open && (
        <Options
          allowArchived={allowArchived}
          close={() => setOpen(false)}
          select={(row) => {
            onChange(row);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
