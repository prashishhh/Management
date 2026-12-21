import { useEffect, useState } from 'react';
import { Confirmation } from '../registers/components/Controls';
import { changeArchive } from '../registers/api';
import { documentPath } from './model/document';
import Details from './views/Details';
import Filters from './views/Filters';
import DocumentForm from './views/DocumentForm';
import Register from './views/Register';
import './documents.css';
export default function Documents({ owner, search, setSearch, refreshOverview }) {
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
  const view = (record, initialTab) => setDialog({ mode: 'details', record, initialTab });
  function clear() {
    setFilters({});
    setSearch('');
  }
  function refresh(message) {
    setNotice(message);
    setRevision((n) => n + 1);
    refreshOverview();
    close();
  }
  function saved(row) {
    if (!record) {
      clear();
      setArchived(false);
    }
    refresh(row.title + (record ? ' updated.' : ' uploaded.'));
  }
  const applied = Object.entries(filters).filter(([key, value]) =>
    key === 'link' ? value?.id : value?.trim(),
  );
  const options = { filters, archived, owner, search: term };
  return (
    <div className="admin-dashboard emp docs">
      <div className="admin-dashboard-heading">
        <h1>Documents</h1>
        <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
          <span aria-hidden="true">+</span>Upload file
        </button>
      </div>
      {notice && (
        <div className="emp-notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
      <section className="admin-panel emp-directory" aria-label="Document register">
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
            <strong>Shared documents</strong>
          )}
          <button className="emp-secondary" onClick={() => setDialog({ mode: 'filters' })}>
            Filters{applied.length ? ' (' + applied.length + ')' : ''}
          </button>
        </div>
        {applied.length > 0 && (
          <div className="doc-chips">
            {applied.map(([key, value]) => (
              <button
                className="emp-secondary"
                key={key}
                onClick={() => setFilters({ ...filters, [key]: undefined })}
              >
                {key === 'link'
                  ? value.label
                  : key.charAt(0).toUpperCase() +
                    key.slice(1) +
                    ' · ' +
                    (value.startsWith('BS:') ? value.slice(3) + ' BS' : value)}{' '}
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
            key={documentPath(options) + ':' + revision}
            {...{ options, view, clear }}
            filtered={term.trim() || applied.length > 0}
          />
        ) : (
          <div className="emp-wait" role="status">
            Finding documents…
          </div>
        )}
      </section>
      {mode === 'filters' && (
        <Filters
          {...{ owner, filters, close }}
          apply={(values) => {
            setFilters(values);
            close();
          }}
        />
      )}
      {mode === 'form' && (
        <DocumentForm
          record={record}
          owner={owner}
          saved={saved}
          close={() => (record ? view(record) : close())}
        />
      )}
      {mode === 'details' && (
        <Details
          {...dialog}
          owner={owner}
          close={close}
          edit={() => setDialog({ mode: 'form', record })}
          archive={() => setDialog({ mode: 'archive', record })}
        />
      )}
      {mode === 'archive' && owner && (
        <Confirmation
          title={archived ? 'Restore document?' : 'Archive document?'}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          description={
            record.title +
            (archived
              ? ' will return to the register with its original link.'
              : ' will be hidden from current files and any linked record. You can restore it later.')
          }
          close={() => view(record)}
          action={async () => {
            await changeArchive('documents', record);
            refresh(record.title + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </div>
  );
}
