import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { Dialog, Done, Failure, useAction } from '../../registers/components/Controls';
import { money } from '../model/expense';
import { readExpenses, download } from '../api';
import { expenses } from '../model/books';
const groups = {
  categories: 'Category',
  payment_methods: 'Payment method',
  monthly: 'Month',
  yearly: 'Year',
};
export default function Summary({ book, params, owner }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState('categories');
  const [calendar, setCalendar] = useState('AD');
  const { busy, error, run } = useAction();
  const state = useRecords(book.path + '/summary/?calendar=' + calendar + '&' + params, readExpenses);
  const data = state.data;
  const items = Object.entries(data?.[group] || {});
  if (['monthly', 'yearly'].includes(group)) items.reverse();
  else items.sort((a, b) => Number(b[1]) - Number(a[1]));
  return (
    <div className="exp-total emp-toolbar">
      {data ? (
        <>
          <div>
            <small>
              {data.count} {data.count === 1 ? book.one : book.many} · Total
            </small>
            <strong>{money(data.total_npr)}</strong>
          </div>
          <div className="emp-links">
            <button className="emp-link" onClick={() => setOpen(true)}>
              Breakdown
            </button>
            {owner &&
              data.count > 0 &&
              ['pdf', 'xlsx'].map((type) => (
                <button
                  className="emp-secondary"
                  key={type}
                  disabled={busy}
                  onClick={() =>
                    run(() =>
                      download(
                        book.path + '/export/?type=' + type + '&' + params,
                        book.path + '.' + type,
                      ),
                    )
                  }
                >
                  {type === 'pdf' ? 'Export PDF' : 'Export Excel'}
                </button>
              ))}
          </div>
        </>
      ) : state.error ? (
        <LoadState {...state} />
      ) : (
        <span role="status">Calculating total…</span>
      )}
      <Failure message={error} />
      {open && (
        <Dialog title={book === expenses ? 'Expense breakdown' : 'Income breakdown'} close={() => setOpen(false)}>
          <div className="emp-body">
            <div className="emp-grid">
              <label>
                Group by
                <select value={group} onChange={(e) => setGroup(e.target.value)}>
                  {Object.entries(groups).map(([key, name]) => (
                    <option value={key} key={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Calendar
                <select value={calendar} onChange={(e) => setCalendar(e.target.value)}>
                  <option>AD</option>
                  <option>BS</option>
                </select>
              </label>
            </div>
            {data ? (
              <>
                <p>
                  Filtered total · <b>{money(data.total_npr)}</b>
                </p>
                {items.map(([name, value]) => (
                  <div className="exp-bar" key={name}>
                    <div className="emp-toolbar">
                      <span>{name}</span>
                      <b>{money(value)}</b>
                    </div>
                    <progress value={value} max={data.total_npr} aria-label={name} />
                  </div>
                ))}
              </>
            ) : state.error ? (
              <LoadState {...state} />
            ) : (
              <span role="status">Calculating total…</span>
            )}
          </div>
          <footer className="emp-actions">
            <Done close={() => setOpen(false)} />
          </footer>
        </Dialog>
      )}
    </div>
  );
}
