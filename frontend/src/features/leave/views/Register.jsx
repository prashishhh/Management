import { useState } from 'react';
import { Pages } from '../../registers/components/Controls';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import useRecords from '../../../hooks/useRecords';
import { readRegister } from '../../registers/api';
import { displayDate } from '../../employees/model/profile';
import { duration, leavePath } from '../model/leave';
import { Status } from '../components/Status';
export default function Register({ employees, options, view, clear, filtered }) {
  const [page, setPage] = useState(1);
  const state = useRecords(leavePath({ ...options, page }), readRegister);
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="calendar" />
        </span>
        <h3>
          {filtered
            ? 'No matching leave requests'
            : options.archived
              ? 'No archived leave requests'
              : 'No leave requests yet'}
        </h3>
        {filtered ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !options.archived && <p>Add leave to record time away for an employee.</p>
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {data.count} {data.count === 1 ? 'request' : 'requests'}
        </span>
        <span>Newest first</span>
      </div>
      <table className="emp-table leave-table">
        <thead>
          <tr>
            {['Employee', 'Category', 'Dates', 'Duration', 'Status'].map((name) => (
              <th key={name}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => {
            const person = employees.get(row.employee);
            return (
              <tr key={row.id} onClick={() => view(row, person)}>
                <td>
                  <button className="emp-person">
                    <span>
                      {person?.full_name || 'Employee #' + row.employee}
                      <small>
                        {person?.employee_code}
                        {person?.archived_at && ' · Archived'}
                      </small>
                    </span>
                  </button>
                </td>
                <td>{row.category}</td>
                <td>
                  {displayDate(row.start_on)}
                  {row.days > 1 && ' – ' + displayDate(row.end_on)}
                  <small>
                    {row.start_on_bs}
                    {row.days > 1 && ' – ' + row.end_on_bs} BS
                  </small>
                </td>
                <td>{duration(row.days)}</td>
                <td className="emp-state">
                  <Status status={row.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Pages {...{ data, page, setPage }} />
    </>
  );
}
