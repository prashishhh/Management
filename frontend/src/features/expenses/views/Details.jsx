import { useState } from 'react';
import { Confirmation, Dialog, Failure, useAction } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { changeArchive } from '../../registers/api';
import { ReceiptInput } from '../components/Fields';
import { money, validateFiles } from '../model/expense';
import { download, uploadReceipts } from '../api';

function Receipts({ record, owner, changed, action }) {
  const [archived, setArchived] = useState(false);
  const [target, setTarget] = useState();
  const { run, busy } = action;
  function submit(event) {
    event.preventDefault();
    const files = Array.from(event.currentTarget.elements.files.files);
    run(async () => {
      if (!files.length) throw Error('Choose at least one receipt.');
      validateFiles(files);
      await uploadReceipts(record.id, files);
      changed(files.length);
    });
  }
  return (
    <>
      {!record.archived_at && !archived && (
        <form className="exp-upload" onSubmit={submit}>
          <ReceiptInput />
          <button disabled={busy} className="emp-secondary">
            Upload receipts
          </button>
        </form>
      )}
      {owner && (
        <button className="emp-link" onClick={() => setArchived(!archived)}>
          {archived ? 'Show current files' : 'Show archived files'}
        </button>
      )}
      <Related
        key={String(archived)}
        path={'documents/?expense=' + record.id + '&archived=' + archived}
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
            changed(archived ? 1 : -1);
          }}
        />
      )}
    </>
  );
}
export default function Details({
  record,
  owner,
  close,
  edit,
  archive,
  changed,
  warning,
  initialTab,
}) {
  const [tab, setTab] = useState(initialTab || 'Details');
  const action = useAction();
  const details = {
    Date: record.date + ' AD · ' + record.date_bs + ' BS',
    Category: record.category,
    'Payment method': record.payment_method,
    Vendor: record.vendor,
    Description: record.description,
    'Last updated': new Date(record.updated_at).toLocaleString(),
  };
  return (
    <Dialog title={record.expense_code} busy={action.busy} close={close}>
      <div className="emp-body">
        <div className="emp-toolbar">
          <h3>{record.title}</h3>
          <h3>{money(record.amount)}</h3>
        </div>
        <div className="emp-tabs">
          {['Details', 'Receipts', ...(owner ? ['History'] : [])].map((name) => (
            <button
              key={name}
              disabled={action.busy}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
              {name === 'Receipts' ? ' (' + record.receipt_count + ')' : ''}
            </button>
          ))}
        </div>
        <Failure message={action.error || warning} />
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
        {tab === 'Receipts' && <Receipts {...{ record, owner, action, changed }} />}
        {tab === 'History' && owner && (
          <Related
            path={'audit/?resource=expenses.expense&record_id=' + record.id}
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
            className={record.archived_at ? 'emp-primary' : 'emp-warning'}
            disabled={action.busy}
            onClick={archive}
          >
            {record.archived_at ? 'Restore expense' : 'Archive expense'}
          </button>
        )}
        {!record.archived_at && (
          <button disabled={action.busy} className="emp-primary" onClick={edit}>
            Edit expense
          </button>
        )}
      </footer>
    </Dialog>
  );
}
