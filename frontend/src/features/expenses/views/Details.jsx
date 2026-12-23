import { useState } from 'react';
import { Confirmation, Dialog, Done, Failure, Success, useAction } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { changeArchive } from '../../registers/api';
import { ReceiptInput } from '../components/Fields';
import { money } from '../model/expense';
import { countFiles } from '../../registers/files';
import { download, uploadReceipts } from '../api';
import { expenses } from '../model/books';

function Receipts({ book, record, owner, changed, action }) {
  const [archived, setArchived] = useState(false);
  const [target, setTarget] = useState();
  const { run, busy } = action;
  return (
    <>
      {!record.archived_at && !archived && (
        <div className="exp-upload">
          <ReceiptInput
            book={book}
            disabled={busy}
            upload={async (files) => {
              await uploadReceipts(record.id, files, book);
              changed(files.length, countFiles(files.length, book.file) + ' uploaded.');
            }}
          />
        </div>
      )}
      {owner && (
        <button className="emp-link" onClick={() => setArchived(!archived)}>
          {archived ? 'Show current files' : 'Show archived files'}
        </button>
      )}
      <Related
        key={String(archived)}
        path={'documents/?' + (book === expenses ? 'expense' : 'income') + '=' + record.id + '&archived=' + archived}
        empty="No files here."
      >
        {(file) => (
          <>
            <div>
              <strong>{file.filename}</strong>
              <small>
                {file.category} · {file.created_at.slice(0, 10)}
              </small>
            </div>
            <div className="emp-links">
              {!archived && (
                <button
                  className="emp-link"
                  disabled={busy}
                  onClick={() =>
                    run(() => download('documents/' + file.id + '/download/', file.filename))
                  }
                >
                  Download
                </button>
              )}
              {owner && !record.archived_at && (
                <button disabled={busy} className="emp-link" onClick={() => setTarget(file)}>
                  {archived ? 'Restore' : 'Archive'}
                </button>
              )}
            </div>
          </>
        )}
      </Related>
      {target && (
        <Confirmation
          title={archived ? 'Restore file?' : 'Archive file?'}
          description={target.filename}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          close={() => setTarget(null)}
          action={async () => {
            await changeArchive('documents', target);
            changed(archived ? 1 : -1, target.filename + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </>
  );
}
export default function Details({
  book,
  record,
  owner,
  close,
  edit,
  archive,
  changed,
  warning,
  notice,
  initialTab,
}) {
  const [tab, setTab] = useState(initialTab || 'Details');
  const action = useAction();
  const details = {
    Date: record.date + ' AD · ' + record.date_bs + ' BS',
    Category: record.category,
    'Payment method': record.payment_method,
    [book.detail.label]: record[book.detail.name],
    [book.text.label]: record[book.text.name],
    'Last updated': new Date(record.updated_at).toLocaleString(),
  };
  return (
    <Dialog title={record[book.code]} busy={action.busy} close={close}>
      <div className="emp-body">
        <div className="emp-toolbar">
          <h3>{record[book.title.name]}</h3>
          <h3>{money(record.amount)}</h3>
        </div>
        <div className="emp-tabs">
          {['Details', book.files, ...(owner ? ['History'] : [])].map((name) => (
            <button
              key={name}
              disabled={action.busy}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
              {name === book.files ? ' (' + record[book.fileCount] + ')' : ''}
            </button>
          ))}
        </div>
        <Failure message={action.error || warning} />
        <Success message={action.error ? '' : notice} />
        {tab === 'Details' && (
          <dl className="emp-details">
            {Object.entries(details).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        )}
        {tab === book.files && <Receipts {...{ book, record, owner, action, changed }} />}
        {tab === 'History' && owner && (
          <Related
            path={'audit/?resource=' + book.resource + '&record_id=' + record.id}
            empty="No changes recorded."
          >
            {(row) => (
              <div>
                <strong>
                  {row.action} · {row.actor_name || 'Unknown user'}
                </strong>
                <small>{new Date(row.occurred_at).toLocaleString()}</small>
                <p>{row.changed_fields.join(', ').replaceAll('_', ' ')}</p>
              </div>
            )}
          </Related>
        )}
      </div>
      <footer className="emp-actions">
        {owner && (
          <button
            className={record.archived_at ? 'emp-secondary' : 'emp-warning'}
            disabled={action.busy}
            onClick={archive}
          >
            {(record.archived_at ? 'Restore ' : 'Archive ') + book.one}
          </button>
        )}
        {!record.archived_at && (
          <button disabled={action.busy} className="emp-secondary" onClick={edit}>
            Edit {book.one}
          </button>
        )}
        <Done close={close} busy={action.busy} />
      </footer>
    </Dialog>
  );
}
