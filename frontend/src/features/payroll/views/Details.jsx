import { useState } from 'react';
import { Dialog, Done } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { kinds, money } from '../model/ledger';
import { Person } from '../components/Fields';
export default function Details({ record, employee, close, archive, statement }) {
  const [tab, setTab] = useState('Details');
  const fields = {
    'Entry date': record.date + ' AD · ' + record.date_bs + ' BS',
    'Period date': record.period_on + ' AD · ' + record.period_on_bs + ' BS',
    Reference: record.reference || '—',
    Recorded: new Date(record.created_at).toLocaleString(),
    Note: record.note || '—',
  };
  return (
    <Dialog title={'Payroll entry #' + record.id} close={close}>
      <div className="emp-body">
        <div className="emp-toolbar">
          <h3>
            <Person id={record.employee} employee={employee} />
          </h3>
          <h3>{money(record.amount)}</h3>
        </div>
        <p>
          {kinds[record.kind]}
          {record.archived_at ? ' · Archived' : ''}
        </p>
        <div className="emp-tabs">
          {['Details', 'History'].map((label) => (
            <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'Details' ? (
          <dl className="emp-details emp-grid">
            {Object.entries(fields).map(([name, value]) => (
              <div key={name} className={name === 'Note' ? 'emp-wide' : ''}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <Related
            path={'audit/?resource=payroll.payrollentry&record_id=' + record.id}
            empty="No changes recorded."
          >
            {(row) => (
              <div>
                <strong>
                  {row.action} · {row.actor_name || 'Unknown user'}
                </strong>
                <small>{new Date(row.occurred_at).toLocaleString()}</small>
              </div>
            )}
          </Related>
        )}
      </div>
      <footer className="emp-actions">
        <button className={record.archived_at ? 'emp-secondary' : 'emp-warning'} onClick={archive}>
          {record.archived_at ? 'Restore entry' : 'Archive entry'}
        </button>
        {employee && !record.archived_at && (
          <button className="emp-secondary" onClick={statement}>
            Statement
          </button>
        )}
        <Done close={close} />
      </footer>
    </Dialog>
  );
}
