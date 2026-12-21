import { useState } from 'react';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';
import useRecords from '../../../hooks/useRecords';
import { readRegister } from '../../registers/api';
import { kinds, ledgerPath, money } from '../model/ledger';
import { Person } from '../components/Fields';
export default function Register({ options, employees, view, clear, filtered }) {
  const [page, setPage] = useState(1);
  const state = useRecords(ledgerPath({ ...options, page }), readRegister);
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="revenue" />
        </span>
        <h3>
          {filtered
            ? 'No matching entries'
            : options.archived
              ? 'No archived entries'
              : 'No payroll entries yet'}
        </h3>
        {filtered ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !options.archived && (
            <p>Start with a monthly salary, then record payments, advances or deductions.</p>
          )
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {data.count} {data.count === 1 ? 'entry' : 'entries'}
        </span>
        <span>Newest first</span>
      </div>
      <table className="emp-table pay-table">
        <thead>
          <tr>
            {['Employee', 'Type', 'Entry date', 'Period date', 'Reference', 'Amount'].map(
              (name) => (
                <th key={name}>{name}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => (
            <tr key={row.id} onClick={() => view(row)}>
              <td>
                <button className="emp-person" aria-label={'View entry #' + row.id}>
                  <Person employee={employees.get(row.employee)} id={row.employee} />
                </button>
              </td>
              <td>{kinds[row.kind]}</td>
              <td>
                <span>Entry · </span>
                {row.date}
                <small>{row.date_bs} BS</small>
              </td>
              <td>
                <span>Period · </span>
                {row.period_on}
                <small>{row.period_on_bs} BS</small>
              </td>
              <td>
                {row.reference || '—'}
                <small>#{row.id}</small>
              </td>
              <td className="emp-state">{money(row.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pages {...{ data, page, setPage }} />
    </>
  );
}
