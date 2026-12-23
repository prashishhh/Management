import { useState } from 'react';
import { Dialog, Done, Failure, useAction } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { displayDate } from '../../employees/model/profile';
import { saveLeave } from '../../employees/api';
import { Status } from '../components/Status';
import { duration } from '../model/leave';
export default function Details({ record, person, edit, archive, close, done }) {
  const [tab, setTab] = useState('Details');
  const { busy, error, run } = useAction();
  const archived = Boolean(record.archived_at);
  const frozen = !person || person.archived_at;
  const decide = (status) => run(async () => done(await saveLeave(record.id, { status })));
  return (
    <Dialog title="Leave request" busy={busy} close={close}>
      <div className="emp-body">
        <div className="emp-toolbar">
          <h3>{person?.full_name || 'Employee #' + record.employee}</h3>
          <Status status={record.status} />
        </div>
        <div className="emp-tabs">
          {['Details', 'History'].map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>
        <Failure message={error} />
        {tab === 'Details' ? (
          <>
            <dl className="emp-details emp-grid">
              <div>
                <dt>Category</dt>
                <dd>{record.category}</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{duration(record.days)}</dd>
              </div>
              <div>
                <dt>Start date</dt>
                <dd>
                  {displayDate(record.start_on)} · {record.start_on_bs} BS
                </dd>
              </div>
              <div>
                <dt>End date</dt>
                <dd>
                  {displayDate(record.end_on)} · {record.end_on_bs} BS
                </dd>
              </div>
              <div className="emp-wide">
                <dt>Reason</dt>
                <dd>{record.reason || '—'}</dd>
              </div>
              <div>
                <dt>Employee ID</dt>
                <dd>{person?.employee_code || record.employee}</dd>
              </div>
              <div>
                <dt>Last updated</dt>
                <dd>{new Date(record.updated_at).toLocaleString()}</dd>
              </div>
              {archived && (
                <div>
                  <dt>Archived</dt>
                  <dd>{new Date(record.archived_at).toLocaleString()}</dd>
                </div>
              )}
            </dl>
            {frozen ? (
              <p className="emp-help">
                {person
                  ? 'Restore this employee before changing leave.'
                  : 'Employee unavailable. Refresh the register before making changes.'}
              </p>
            ) : (
              !archived &&
              record.status === 'pending' && (
                <div className="leave-decision emp-links">
                  <strong>Review request</strong>
                  <div className="emp-links">
                    <button
                      disabled={busy}
                      className="emp-secondary"
                      onClick={() => decide('rejected')}
                    >
                      Reject
                    </button>
                    <button
                      disabled={busy}
                      className="emp-primary"
                      onClick={() => decide('approved')}
                    >
                      Approve
                    </button>
                  </div>
                </div>
              )
            )}
          </>
        ) : (
          <Related
            path={'audit/?resource=employees.leave&record_id=' + record.id}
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
        {!frozen && (
          <button
            disabled={busy}
            className={archived ? 'emp-secondary' : 'emp-warning'}
            onClick={archive}
          >
            {archived ? 'Restore leave' : 'Archive leave'}
          </button>
        )}
        {!frozen && !archived && (
          <button disabled={busy} className="emp-secondary" onClick={edit}>
            Edit leave
          </button>
        )}
        <Done close={close} busy={busy} />
      </footer>
    </Dialog>
  );
}
