import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from './Charts';
import { orderRecent, searchPath } from './data';
import useRecords from '../../hooks/useRecords';
import LoadState from '../../components/ui/LoadState';
import { Pages } from '../registers/components/Controls';

function List({ rows }) {
  return (
    <ul className="overview-items">
      {rows.map((row) => (
        <li key={row.id}>
          <div>
            <strong>{row.title}</strong>
            <small>
              {row.expense_code} · {row.date} · {row.category}
            </small>
          </div>
          <div>
            <strong>{formatMoney(row.amount)}</strong>
            <small className={row.receipt_count ? '' : 'overview-missing'}>
              {row.receipt_count ? 'Receipt attached' : 'Missing receipt'}
            </small>
          </div>
        </li>
      ))}
    </ul>
  );
}
function SearchResults({ path }) {
  const [page, setPage] = useState(1);
  const state = useRecords(path + '&page=' + page);
  if (!state.data) return <LoadState {...state} />;
  if (!state.data.count)
    return <p className="admin-table-empty">No matching expenses in this period.</p>;
  return (
    <>
      <List rows={state.data.results} />
      <Pages data={state.data} page={page} setPage={setPage} />
    </>
  );
}
export default function RecentExpenses({ expenses, today, period, search, setSearch }) {
  const [sort, setSort] = useState('newest');
  const [term, setTerm] = useState('');
  const query = search.trim();
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query), 220);
    return () => clearTimeout(timer);
  }, [query]);
  const path = searchPath(today, period, term);
  return (
    <article className="admin-panel">
      <div className="overview-header">
        <div>
          <h2>{query ? 'Expense results' : 'Recent expenses'}</h2>
          <p>
            {query
              ? 'Search within the selected ' + period + ' months'
              : 'Up to five latest entries in this period'}
          </p>
        </div>
        {query ? (
          <button className="emp-link" onClick={() => setSearch('')}>
            Clear search
          </button>
        ) : (
          <select
            aria-label="Sort recent expenses"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
            <option value="lowest">Lowest amount</option>
          </select>
        )}
      </div>
      {query ? (
        term === query ? (
          <SearchResults path={path} key={path} />
        ) : (
          <p role="status">Searching…</p>
        )
      ) : expenses.length ? (
        <List rows={orderRecent(expenses, sort)} />
      ) : (
        <p className="admin-table-empty">No expenses recorded in this period.</p>
      )}
      <Link to="/expenses">Open expenses</Link>
    </article>
  );
}
