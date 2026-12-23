import { useEffect, useState } from 'react';
import useRecords from '../../hooks/useRecords';
import { Confirmation } from '../registers/components/Controls';
import { changeArchive } from '../registers/api';
import { categories } from './api';
import { query } from './model/expense';
import { expenses, income } from './model/books';
import { Suggestions } from './components/Fields';
import { Filters, NewCategory } from './views/Filters';
import ExpenseForm from './views/ExpenseForm';
import Details from './views/Details';
import Register from './views/Register';
import './expenses.css';

export default function Expenses({ book = expenses, owner, search, setSearch, refreshOverview }) {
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
  const choices = useRecords(book.categories + '/', categories);
  const params = query(term, filters, book);
  const { record, mode } = dialog;
  const close = () => setDialog({});
  const view = (record, initialTab, messages) =>
    setDialog({ mode: 'view', record, initialTab, ...messages });
  const clear = () => {
    setFilters({});
    setSearch('');
  };
  function refresh(message) {
    setRevision((v) => v + 1);
    refreshOverview();
    setNotice(message);
    close();
  }
  function saved(row, { warning, uploaded = '' } = {}) {
    choices.retry();
    if (!record) {
      clear();
      setArchived(false);
    }
    refresh([row[book.code] + ' saved.', uploaded].filter(Boolean).join(' '));
    if (warning) view(row, book.files, { warning });
  }
  const applied = Array.from(new URLSearchParams(query('', filters, book)));
  return (
    <div className="admin-dashboard emp exp">
      <Suggestions names={[...new Set([...(choices.data || []), ...book.suggestions])]} />
      <div className="admin-dashboard-heading">
        <h1>{book.heading}</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
          <span aria-hidden="true">+</span>Add {book.one}
        </button>
      </div>
      {notice && (
        <div className="emp-notice" role="status">
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
      <section className="admin-panel emp-directory" aria-label={book === expenses ? 'Expense register' : 'Income register'}>
        <div className="emp-toolbar">
          {owner ? (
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
          ) : (
            <strong>Expense register</strong>
          )}
          <div className="emp-links">
            {owner && (
              <button className="emp-link" onClick={() => setDialog({ mode: 'category' })}>
                Add category
              </button>
            )}
            <button
              className="emp-secondary"
              aria-expanded={mode === 'filters'}
              onClick={() => setDialog({ mode: 'filters' })}
            >
              Filters{applied.length ? ' (' + applied.length + ')' : ''}
            </button>
          </div>
        </div>
        {choices.error && (
          <button className="emp-link" onClick={choices.retry}>
            Reload categories
          </button>
        )}
        {applied.length > 0 && (
          <div className="exp-chips">
            {applied.map(([field, value]) => (
              <button
                key={field}
                className="emp-secondary"
                onClick={() => setFilters({ ...filters, [field]: '' })}
              >
                {field === book.fileFilter
                  ? value === 'true'
                    ? 'With ' + book.file + 's'
                    : 'Missing ' + book.file + 's'
                  : field.replaceAll('_', ' ') + ' · ' + value}{' '}
                ×
              </button>
            ))}
            <button className="emp-link" onClick={() => setFilters({})}>
              Reset filters
            </button>
          </div>
        )}
        {term === search ? (
          <Register
            key={JSON.stringify([params, archived, revision])}
            {...{ book, params, archived, owner, view, clear }}
          />
        ) : (
          <p role="status" className="emp-wait">
            Finding {book.many}…
          </p>
        )}
      </section>
      {mode === 'filters' && (
        <Filters
          book={book}
          values={filters}
          close={close}
          apply={(values) => {
            setFilters(values);
            close();
          }}
        />
      )}
      {mode === 'category' && owner && (
        <NewCategory
          book={book}
          close={close}
          saved={(row) => {
            choices.retry();
            setNotice(row.name + ' added.');
            close();
          }}
        />
      )}
      {mode === 'form' && (
        <ExpenseForm
          book={book}
          record={record}
          saved={saved}
          close={() => (record ? view(record) : close())}
        />
      )}
      {mode === 'view' && (
        <Details
          key={revision}
          {...{ book, record, owner, close }}
          initialTab={dialog.initialTab}
          warning={dialog.warning}
          notice={dialog.notice}
          edit={() => setDialog({ mode: 'form', record })}
          archive={() => setDialog({ mode: 'archive', record })}
          changed={(delta, notice) => {
            refresh(notice);
            const row = { ...record, [book.fileCount]: record[book.fileCount] + delta };
            view(row, book.files, { notice });
          }}
        />
      )}
      {mode === 'archive' && owner && (
        <Confirmation
          title={(archived ? 'Restore ' : 'Archive ') + book.one + '?'}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          description={
            record[book.title.name] +
            (archived
              ? ' will be included in totals again.'
              : ' will be excluded from totals. Its files will stay linked.')
          }
          close={() => view(record)}
          action={async () => {
            await changeArchive(book.path, record);
            refresh(record[book.code] + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </div>
  );
}

export function Income(props) {
  return props.owner ? <Expenses {...props} book={income} /> : null;
}
