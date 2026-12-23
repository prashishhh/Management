import { useEffect, useState } from 'react';
import { Confirmation } from '../registers/components/Controls';
import { changeArchive } from '../registers/api';
import { directions, registerPath, statuses } from './model/letter';
import LetterForm from './views/LetterForm';
import Register from './views/Register';
import Details from './views/Details';
import Filters from './views/Filters';
import Letterhead from './views/Letterhead';
import './letters.css';

export default function Letters({ owner, search, setSearch, refreshOverview }) {
  const [direction, setDirection] = useState('');
  const [archived, setArchived] = useState(false);
  const [filters, setFilters] = useState({});
  const [dialog, setDialog] = useState({});
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [term, setTerm] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 230);
    return () => clearTimeout(timer);
  }, [search]);
  const { mode, record } = dialog;
  const close = () => setDialog({});
  const view = (record, initialTab, messages) =>
    setDialog({ mode: 'details', record, initialTab, ...messages });
  function clear() {
    setFilters({});
    setDirection('');
    setSearch('');
  }
  function refresh(message) {
    setNotice(message);
    setRevision((n) => n + 1);
    refreshOverview();
    close();
  }
  function saved(row, { warning, uploaded = '' } = {}) {
    if (!record) {
      clear();
      setArchived(false);
    }
    refresh([row.reference + ' saved.', uploaded].filter(Boolean).join(' '));
    if (warning) view(row, 'Attachments', { warning });
  }
  function switchDirection(next) {
    setDirection(next);
    if (next && !statuses[next].includes(filters.status)) setFilters({ ...filters, status: '' });
  }
  const applied = Object.entries(filters).filter(([, v]) => v);
  const options = { direction, filters, archived, owner, search: term };
  return (
    <div className="admin-dashboard emp letters">
      <div className="admin-dashboard-heading">
        <h1>Letters</h1>
        <div className="emp-links">
          {owner && (
            <button className="emp-link" onClick={() => setDialog({ mode: 'letterhead' })}>
              Letterhead
            </button>
          )}
          <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
            <span aria-hidden="true">+</span>Register letter
          </button>
        </div>
      </div>
      {notice && (
        <div className="emp-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
      <section className="admin-panel emp-directory" aria-label="Letter register">
        <div className="emp-toolbar">
          <div className="emp-segments">
            {Object.entries({ '': 'All', ...directions }).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={direction === key}
                onClick={() => switchDirection(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="emp-links">
            {owner && (
              <button
                className="emp-link"
                aria-pressed={archived}
                onClick={() => setArchived(!archived)}
              >
                {archived ? 'Back to current' : 'Archived letters'}
              </button>
            )}
            <button className="emp-secondary" onClick={() => setDialog({ mode: 'filters' })}>
              Filters{applied.length ? ' (' + applied.length + ')' : ''}
            </button>
          </div>
        </div>
        {archived && (
          <p className="letter-registration">Archived letters · Restore a letter to edit it.</p>
        )}
        {applied.length > 0 && (
          <div className="letter-chips">
            {applied.map(([key, value]) => (
              <button
                className="emp-secondary"
                key={key}
                onClick={() => setFilters({ ...filters, [key]: '' })}
              >
                {key} · {value} ×
              </button>
            ))}
            <button className="emp-link" onClick={() => setFilters({})}>
              Reset filters
            </button>
          </div>
        )}
        {term === search ? (
          <Register key={registerPath(options) + ':' + revision} {...{ options, view, clear }} />
        ) : (
          <div className="emp-wait" role="status">
            Finding letters…
          </div>
        )}
      </section>
      {mode === 'letterhead' && owner && <Letterhead close={close} saved={refresh} />}
      {mode === 'filters' && (
        <Filters
          {...{ direction, filters, close }}
          apply={(values) => {
            setFilters(values);
            close();
          }}
        />
      )}
      {mode === 'form' && (
        <LetterForm
          record={record}
          initialDirection={direction}
          saved={saved}
          close={() => (record ? view(record) : close())}
        />
      )}
      {mode === 'details' && (
        <Details
          key={revision}
          {...dialog}
          owner={owner}
          close={close}
          edit={() => setDialog({ mode: 'form', record })}
          archive={() => setDialog({ mode: 'archive', record })}
          changed={(delta, notice) => {
            refresh(notice);
            view({ ...record, attachment_count: record.attachment_count + delta }, 'Attachments', {
              notice,
            });
          }}
        />
      )}
      {mode === 'archive' && owner && (
        <Confirmation
          title={archived ? 'Restore letter?' : 'Archive letter?'}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          description={
            record.reference +
            (archived
              ? ' will return to the current register.'
              : ' will be hidden from staff. Its reference stays reserved and attachments stay linked.')
          }
          close={() => view(record)}
          action={async () => {
            await changeArchive('letters', record);
            refresh(record.reference + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </div>
  );
}
