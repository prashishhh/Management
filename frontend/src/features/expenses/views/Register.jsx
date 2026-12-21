import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';
import { money } from '../model/expense';
import { readExpenses } from '../api';
import Summary from './Summary';
export default function Register({ params, archived, owner, view, clear }) {
  const [page, setPage] = useState(1);
  const state = useRecords(
    'expenses/?page=' + page + (archived ? '&archived=true' : '') + '&' + params,
    readExpenses,
  );
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="orders" />
        </span>
        <h3>
          {params ? 'No matching expenses' : archived ? 'No archived expenses' : 'No expenses yet'}
        </h3>
        {params ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !archived && <p>Add an expense to start tracking spending.</p>
        )}
      </div>
    );
  return (
    <>
      {!archived ? (
        <Summary {...{ params, owner }} />
      ) : (
        <div className="emp-caption">{data.count} archived · Excluded from totals</div>
      )}
      <table className="emp-table exp-table">
        <thead>
          <tr>
            {['Expense', 'Date', 'Category', 'Payment', 'Receipts', 'Amount'].map((name) => (
              <th key={name}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => (
            <tr key={row.id} onClick={() => view(row)}>
              <td>
                <button className="emp-person">
                  <span>
                    {row.title}
                    <small>
                      {row.expense_code}
                      {row.vendor ? ' · ' + row.vendor : ''}
                    </small>
                  </span>
                </button>
              </td>
              <td>
                {row.date}
                <small>{row.date_bs} BS</small>
              </td>
              <td>{row.category}</td>
              <td>{row.payment_method}</td>
              <td>
                <button
                  className="emp-link"
                  aria-label={'Receipts for ' + row.expense_code}
                  onClick={(e) => {
                    e.stopPropagation();
                    view(row, 'Receipts');
                  }}
                >
                  {row.receipt_count
                    ? row.receipt_count + ' file' + (row.receipt_count === 1 ? '' : 's')
                    : 'No receipt'}
                </button>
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
