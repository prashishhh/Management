import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';
import { money } from '../model/expense';
import { readExpenses } from '../api';
import { countFiles } from '../../registers/files';
import { expenses } from '../model/books';
import Summary from './Summary';
export default function Register({ book, params, archived, owner, view, clear }) {
  const [page, setPage] = useState(1);
  const state = useRecords(
    book.path + '/?page=' + page + (archived ? '&archived=true' : '') + '&' + params,
    readExpenses,
  );
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name={book.icon} />
        </span>
        <h3>
          {params ? 'No matching ' : archived ? 'No archived ' : 'No '}
          {book.path}
          {params || archived ? '' : ' yet'}
        </h3>
        {params ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !archived && <p>{book.empty}</p>
        )}
      </div>
    );
  return (
    <>
      {!archived ? (
        <Summary {...{ book, params, owner }} />
      ) : (
        <div className="emp-caption">{data.count} archived · Excluded from totals</div>
      )}
      <table className="emp-table exp-table">
        <thead>
          <tr>
            {[
              book === expenses ? 'Expense' : book.title.label,
              'Date',
              'Category',
              'Payment',
              book.files,
              'Amount',
            ].map((name) => (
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
                    {row[book.title.name]}
                    <small>
                      {row[book.code]}
                      {row[book.detail.name] ? ' · ' + row[book.detail.name] : ''}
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
                  aria-label={book.files + ' for ' + row[book.code]}
                  onClick={(e) => {
                    e.stopPropagation();
                    view(row, book.files);
                  }}
                >
                  {row[book.fileCount] ? countFiles(row[book.fileCount]) : 'No ' + book.file}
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
