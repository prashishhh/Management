import { useEffect, useState } from 'react';
import useRecords from '../../hooks/useRecords';
import { Confirmation } from '../registers/components/Controls';
import { changeArchive } from '../registers/api';
import { categories } from './api';
import { query } from './model/expense';
import { Suggestions } from './components/Fields';
import { Filters, NewCategory } from './views/Filters';
import ExpenseForm from './views/ExpenseForm';
import Details from './views/Details';
import Register from './views/Register';
import './expenses.css';

export default function Expenses({ owner, search, setSearch, refreshOverview }) {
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
  const choices = useRecords('expense-categories/', categories);
  const params = query(term, filters);
  const { record, mode } = dialog;
  const close = () => setDialog({});
  const view = (record, initialTab, warning) =>
    setDialog({ mode: 'view', record, initialTab, warning });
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
  function saved(row, warning) {
    choices.retry();
    if (!record) {
      clear();
      setArchived(false);
    }
    refresh(row.expense_code + ' saved.');
    if (warning) view(row, 'Receipts', warning);
  }
  const applied = Array.from(new URLSearchParams(query('', filters)));
  return (
    <div className="admin-dashboard emp exp">
      <Suggestions names={choices.data || []} />
      <div className="admin-dashboard-heading">
        <h1>Expenses</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
          <span aria-hidden="true">+</span>Add expense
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
      <section className="admin-panel emp-directory" aria-label="Expense register">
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
                {field === 'has_receipt'
                  ? value === 'true'
                    ? 'With receipts'
                    : 'Missing receipts'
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
            {...{ params, archived, owner, view, clear }}
          />
        ) : (
          <p role="status" className="emp-wait">
            Finding expenses…
          </p>
        )}
      </section>
      {mode === 'filters' && (
        <Filters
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
          record={record}
          saved={saved}
          close={() => (record ? view(record) : close())}
        />
      )}
      {mode === 'view' && (
        <Details
          key={revision}
          {...{ record, owner, close }}
          initialTab={dialog.initialTab}
          warning={dialog.warning}
          edit={() => setDialog({ mode: 'form', record })}
          archive={() => setDialog({ mode: 'archive', record })}
          changed={(delta) => {
            refresh('Receipts updated.');
            view({ ...record, receipt_count: record.receipt_count + delta }, 'Receipts');
          }}
        />
      )}
      {mode === 'archive' && owner && (
        <Confirmation
          title={archived ? 'Restore expense?' : 'Archive expense?'}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          description={
            record.title +
            (archived
              ? ' will be included in totals again.'
              : ' will be excluded from totals. Its receipts will stay linked.')
          }
          close={() => view(record)}
          action={async () => {
            await changeArchive('expenses', record);
            refresh(record.expense_code + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </div>
  );
}
