import { useEffect, useState } from 'react';
import useRecords from '../../hooks/useRecords';
import { Directory, DirectoryFilters } from './views/Directory';
import { Confirmation } from '../registers/components/Controls';
import EmployeeForm from './views/EmployeeForm';
import Profile from './views/Profile';
import { changeArchive } from './api';

function OwnerChoices({ setChoices }) {
  const state = useRecords('employees/choices/');
  useEffect(() => {
    if (state.data) setChoices(state.data);
  }, [state.data, setChoices]);
  return state.error ? (
    <button className="emp-link" onClick={state.retry}>
      Reload department and position suggestions
    </button>
  ) : null;
}

export default function Employees({ owner, search, setSearch, refreshOverview }) {
  const [filters, setFilters] = useState({ status: 'all' });
  const [dialog, setDialog] = useState(null);
  const [choices, setChoices] = useState(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const clear = () => {
    setFilters({ status: 'all' });
    setSearch('');
  };
  const close = () => setDialog(null);
  const view = (person, tab = 'Profile') => setDialog({ mode: 'view', person, tab });
  const refresh = () => {
    setRevision((n) => n + 1);
    refreshOverview();
  };
  const person = dialog?.person;
  function saved(result) {
    if (!person) clear();
    refresh();
    setNotice(result.full_name + (person ? ' updated.' : ' added.'));
    view(result);
  }
  return (
    <div className="admin-dashboard emp">
      <div className="admin-dashboard-heading">
        <h1>Employees</h1>
        {owner && (
          <button className="emp-primary" onClick={() => setDialog({ mode: 'form' })}>
            <span aria-hidden="true">+</span>Add employee
          </button>
        )}
      </div>
      {notice && (
        <div role="status" className="emp-notice">
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
      <section className="admin-panel emp-directory" aria-label="Employee directory">
        {owner && <OwnerChoices key={revision} setChoices={setChoices} />}
        <DirectoryFilters
          {...{ owner, filters, choices }}
          update={(values) => setFilters({ ...filters, ...values })}
          clear={() => setFilters({ status: 'all' })}
        />
        <Directory
          key={JSON.stringify([search, filters, revision])}
          {...{ owner, search, filters, clear }}
          select={(person) => view(person)}
        />
      </section>
      {dialog?.mode === 'view' && (
        <Profile
          {...{ person, owner, close, refreshOverview }}
          initialTab={dialog.tab}
          edit={() => setDialog({ mode: 'form', person })}
          archive={() => setDialog({ mode: 'archive', person })}
          changed={(employee, tab) => {
            refresh();
            view(employee, tab);
          }}
        />
      )}
      {owner && dialog?.mode === 'form' && (
        <EmployeeForm
          {...{ person, choices, saved }}
          close={() => (person ? view(person) : close())}
        />
      )}
      {owner && dialog?.mode === 'archive' && (
        <Confirmation
          title={person.archived_at ? 'Restore employee?' : 'Archive employee?'}
          description={
            person.archived_at
              ? person.full_name +
                ' will return to the directory with the previous employment status.'
              : person.full_name +
                ' will leave the directory. Their files, leave and payroll history will be kept.'
          }
          danger={!person.archived_at}
          submit={person.archived_at ? 'Restore employee' : 'Archive employee'}
          close={() => view(person)}
          action={async () => {
            await changeArchive('employees', person);
            setNotice(person.full_name + (person.archived_at ? ' restored.' : ' archived.'));
            refresh();
            close();
          }}
        />
      )}
    </div>
  );
}
