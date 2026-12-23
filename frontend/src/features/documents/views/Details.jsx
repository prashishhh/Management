import { useState } from 'react';
import { Dialog, Done, Failure, useAction } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import useRecords from '../../../hooks/useRecords';
import { downloadDocument } from '../api';
import { collection, linkedKind, recordName, links } from '../model/document';
import Preview from './Preview';
function LinkedRecord({ kind, id }) {
  const { data, error } = useRecords(collection(kind) + '/' + id + '/');
  return (
    <>
      {links[kind]} ·{' '}
      {data ? recordName(kind, data) : error ? '#' + id + ' (archived or unavailable)' : 'Loading…'}
    </>
  );
}
export default function Details({ record, owner, initialTab, edit, archive, close }) {
  const [tab, setTab] = useState(initialTab || 'Details');
  const { busy, error, run } = useAction();
  const kind = linkedKind(record);
  const tabs = [
    'Details',
    ...(!record.archived_at ? ['Preview'] : []),
    ...(owner ? ['History'] : []),
  ];
  return (
    <Dialog title="Document" close={close} busy={busy}>
      <div className="emp-body">
        <div className="doc-summary">
          <strong>{record.title}</strong>
          <small>{record.filename}</small>
        </div>
        <div className="emp-tabs">
          {tabs.map((name) => (
            <button key={name} aria-pressed={name === tab} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>
        <Failure message={error} />
        {tab === 'Details' && (
          <dl className="emp-details emp-grid">
            <div>
              <dt>Category</dt>
              <dd>{record.category}</dd>
            </div>
            <div>
              <dt>Uploaded</dt>
              <dd>
                {new Date(record.created_at).toLocaleString('en-GB', {
                  timeZone: 'Asia/Kathmandu',
                })}{' '}
                NPT
              </dd>
            </div>
            <div className="emp-wide">
              <dt>Linked record</dt>
              <dd>
                {kind ? <LinkedRecord kind={kind} id={record[kind]} /> : 'Private · owner only'}
              </dd>
            </div>
            <div className="emp-wide">
              <dt>Description</dt>
              <dd>{record.description || '—'}</dd>
            </div>
            {record.archived_at && (
              <div className="emp-wide">
                <dt>Archived</dt>
                <dd>
                  {new Date(record.archived_at).toLocaleString()} · Restore to preview or download.
                </dd>
              </div>
            )}
            <div className="emp-wide">
              <dt>SHA-256 checksum</dt>
              <dd>
                <code>{record.checksum}</code>
              </dd>
            </div>
          </dl>
        )}
        {tab === 'Preview' && !record.archived_at && <Preview record={record} />}
        {tab === 'History' && owner && (
          <Related
            path={'audit/?resource=documents.document&record_id=' + record.id}
            empty="No activity recorded."
          >
            {(row) => (
              <div>
                <strong>
                  {row.action} · {row.actor_name || 'Unknown user'}
                </strong>
                <small>{new Date(row.occurred_at).toLocaleString()}</small>
                {row.changed_fields.length > 0 && (
                  <p>{row.changed_fields.join(', ').replaceAll('_', ' ')}</p>
                )}
              </div>
            )}
          </Related>
        )}
      </div>
      <footer className="emp-actions">
        {owner && (
          <button
            disabled={busy}
            className={record.archived_at ? 'emp-secondary' : 'emp-warning'}
            onClick={archive}
          >
            {record.archived_at ? 'Restore document' : 'Archive document'}
          </button>
        )}
        {owner && !record.archived_at && (
          <button className="emp-secondary" disabled={busy} onClick={edit}>
            Edit details
          </button>
        )}
        {!record.archived_at && (
          <button
            className="emp-secondary"
            disabled={busy}
            onClick={() => run(() => downloadDocument(record))}
          >
            {busy ? 'Downloading…' : 'Download'}
          </button>
        )}
        <Done close={close} busy={busy} />
      </footer>
    </Dialog>
  );
}
