import { useState } from 'react';
import { Dialog, Done, Failure, useAction } from '../../registers/components/Controls';
import { download } from '../../registers/api';
import Related from '../../registers/components/Related';
import Attachments from './Attachments';
import { directions } from '../model/letter';
export default function Details({
  record,
  initialTab,
  warning,
  notice,
  owner,
  close,
  edit,
  archive,
  changed,
}) {
  const [tab, setTab] = useState(initialTab || 'Details');
  const action = useAction();
  const incoming = record.direction === 'IN';
  const details = {
    'Office reference': record.reference,
    'Letter date': record.date + ' AD · ' + record.date_bs + ' BS',
    [incoming ? 'Sender' : 'Recipient']: record.party,
    ...(incoming ? { 'Sender reference': record.sender_reference } : {}),
    ...(incoming ? {} : { 'Letter text': record.body }),
    Remarks: record.remarks,
    'Last updated': new Date(record.updated_at).toLocaleString(),
    ...(record.archived_at ? { Archived: new Date(record.archived_at).toLocaleString() } : {}),
  };
  return (
    <Dialog title={directions[record.direction] + ' letter'} busy={action.busy} close={close}>
      <div className="emp-body">
        <div className="emp-toolbar">
          <h3>{record.subject}</h3>
          <span className="emp-status">{record.status}</span>
        </div>
        <div className="emp-tabs">
          {['Details', 'Attachments', ...(owner ? ['History'] : [])].map((name) => (
            <button
              key={name}
              disabled={action.busy}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
              {name === 'Attachments' ? ' (' + record.attachment_count + ')' : ''}
            </button>
          ))}
        </div>
        {tab !== 'Attachments' && <Failure message={action.error} />}
        {tab === 'Details' && (
          <dl className="emp-details emp-grid">
            {Object.entries(details).map(([key, value]) => (
              <div key={key} className={['Remarks', 'Letter text'].includes(key) ? 'emp-wide' : ''}>
                <dt>{key}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        )}
        {tab === 'Attachments' && <Attachments {...{ record, owner, action, changed, warning, notice }} />}
        {tab === 'History' && owner && (
          <Related
            path={'audit/?resource=letters.letter&record_id=' + record.id}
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
            disabled={action.busy}
            className={record.archived_at ? 'emp-secondary' : 'emp-warning'}
            onClick={archive}
          >
            {record.archived_at ? 'Restore letter' : 'Archive letter'}
          </button>
        )}
        {!record.archived_at && !incoming && (
          <button
            disabled={action.busy}
            className="emp-secondary"
            onClick={() =>
              action.run(() =>
                download(
                  'letters/' + record.id + '/pdf/',
                  record.reference.replaceAll('/', '-') + '.pdf',
                ),
              )
            }
          >
            {action.busy ? 'Preparing…' : 'Download PDF'}
          </button>
        )}
        {!record.archived_at && (
          <button disabled={action.busy} className="emp-secondary" onClick={edit}>
            Edit letter
          </button>
        )}
        <Done close={close} busy={action.busy} />
      </footer>
    </Dialog>
  );
}
