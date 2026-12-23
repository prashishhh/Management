import { Avatar, Status } from '../components/Controls';
import { useState } from 'react';
import { Dialog, Done } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';
import { displayDate } from '../model/profile';
import Files from './Files';
import Leave from './Leave';

function Details({ person, owner }) {
  const fields = [
    ['Department', person.department],
    ['Position', person.designation],
  ];
  if (owner) {
    for (const [label, field] of [
      ['Joined', 'joined_on'],
      ['Left', 'left_on'],
    ]) {
      if (person[field])
        fields.push([label, displayDate(person[field]) + ' · BS ' + person[field + '_bs']]);
    }
    fields.push(
      ['Phone', person.phone],
      ['Email', person.email],
      ['Current address', person.address],
      ['Permanent address', person.permanent_address],
      ['ID type', person.identification_type],
      ['ID number', person.identification_number],
    );
  }
  return (
    <dl className="emp-grid emp-details">
      {fields.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Profile({
  person,
  owner,
  close,
  edit,
  archive,
  initialTab,
  changed,
  refreshOverview,
}) {
  const [tab, setTab] = useState(initialTab);
  const readOnly = Boolean(person.archived_at);
  return (
    <Dialog title="Employee details" close={close}>
      <div className="emp-body">
        <div className="emp-summary">
          <Avatar key={person.photo} person={person} />
          <div>
            <h3>{person.full_name}</h3>
            <span>{person.employee_code}</span>
          </div>
          <Status person={person} />
        </div>
        {owner && (
          <div className="emp-tabs" role="group" aria-label="Employee sections">
            {['Profile', 'Files', 'Leave', 'Payroll', 'History'].map((name) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                {name}
              </button>
            ))}
          </div>
        )}
        {tab === 'Profile' && <Details {...{ person, owner }} />}
        {owner && tab === 'Files' && (
          <Files {...{ person, readOnly }} changed={(result) => changed(result, 'Files')} />
        )}
        {owner && tab === 'Leave' && <Leave {...{ person, readOnly, refreshOverview }} />}
        {owner && tab === 'Payroll' && (
          <Related path={'payroll/?employee=' + person.id} empty="No payroll entries.">
            {(row) => (
              <>
                <div>
                  <strong>{row.kind}</strong>
                  <small>
                    {displayDate(row.date)} · {row.reference || 'No reference'}
                  </small>
                </div>
                <strong>NPR {row.amount}</strong>
              </>
            )}
          </Related>
        )}
        {owner && tab === 'History' && (
          <Related
            path={'audit/?resource=employees.employee&record_id=' + person.id}
            empty="No profile changes recorded."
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
                {row.reason && <p>{row.reason}</p>}
              </div>
            )}
          </Related>
        )}
      </div>
      <footer className="emp-actions">
        {owner && tab === 'Profile' && (
          <button className={readOnly ? 'emp-secondary' : 'emp-link emp-warning'} onClick={archive}>
            {readOnly ? 'Restore employee' : 'Archive employee'}
          </button>
        )}
        {owner && tab === 'Profile' && !readOnly && (
          <button className="emp-secondary" onClick={edit}>
            Edit employee
          </button>
        )}
        <Done close={close} />
      </footer>
    </Dialog>
  );
}
