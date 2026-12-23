import { useState } from 'react';
import { Confirmation, Success } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { changeArchive } from '../api';
import { displayDate } from '../model/profile';
import LeaveForm from '../../leave/views/LeaveForm';

export default function Leave({ person, readOnly, refreshOverview }) {
  const [dialog, setDialog] = useState(null);
  const [archived, setArchived] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const close = () => setDialog(null);
  function done(message = 'Leave saved.') {
    close();
    setNotice(message);
    setRevision((n) => n + 1);
    refreshOverview();
  }
  return (
    <>
      <div className="emp-toolbar">
        <div className="emp-segments">
          <button aria-pressed={!archived} onClick={() => setArchived(false)}>
            Requests
          </button>
          <button aria-pressed={archived} onClick={() => setArchived(true)}>
            Archived
          </button>
        </div>
        {!archived && !readOnly && (
          <button className="emp-primary" onClick={() => setDialog({ form: true })}>
            Add leave
          </button>
        )}
      </div>
      <Success message={notice} />
      <Related
        key={revision + '-' + archived}
        path={'employee-leaves/?employee=' + person.id + '&archived=' + archived}
        empty="No leave requests."
      >
        {(row) => (
          <>
            <div>
              <strong>
                {row.category} · {row.status}
              </strong>
              <small>
                {displayDate(row.start_on)} – {displayDate(row.end_on)} · {row.days}{' '}
                {row.days === 1 ? 'day' : 'days'}
              </small>
              <small>
                BS {row.start_on_bs} – {row.end_on_bs}
              </small>
              {row.reason && <p>{row.reason}</p>}
            </div>
            {!readOnly && (
              <div className="emp-links">
                {!archived && (
                  <button className="emp-link" onClick={() => setDialog({ form: true, row })}>
                    Edit
                  </button>
                )}
                <button className="emp-link" onClick={() => setDialog({ row })}>
                  {archived ? 'Restore' : 'Archive'}
                </button>
              </div>
            )}
          </>
        )}
      </Related>
      {dialog?.form && <LeaveForm person={person} record={dialog.row} close={close} done={() => done()} />}
      {dialog && !dialog.form && (
        <Confirmation
          title={archived ? 'Restore leave?' : 'Archive leave?'}
          close={close}
          description={
            dialog.row.category +
            ' · ' +
            displayDate(dialog.row.start_on) +
            ' – ' +
            displayDate(dialog.row.end_on)
          }
          danger={!archived}
          submit={archived ? 'Restore' : 'Archive'}
          action={async () => {
            await changeArchive('employee-leaves', dialog.row);
            done(archived ? 'Leave restored.' : 'Leave archived.');
          }}
        />
      )}
    </>
  );
}
