import { useState } from 'react';
import {
  Dialog,
  DateField,
  Failure,
  Actions,
  useAction,
} from '../../registers/components/Controls';
import EmployeePicker from '../../registers/components/EmployeePicker';
import { Kind } from '../components/Fields';
import { ledgerPath } from '../model/ledger';
import { readRegister } from '../../registers/api';
export default function Filters({ filters, archived, apply, close }) {
  const [employee, setEmployee] = useState(filters.employee || null);
  const [kind, setKind] = useState(filters.kind || '');
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = { employee, kind, from: form.get('from'), to: form.get('to') };
    run(async () => {
      await readRegister(ledgerPath({ filters: values, archived }));
      apply(values);
    });
  }
  return (
    <Dialog title="Filter payroll" busy={busy} close={close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          <div className="emp-wide">
            <EmployeePicker value={employee} onChange={setEmployee} allowArchived />
          </div>
          <div className="emp-wide">
            <Kind value={kind} onChange={setKind} optional />
          </div>
          {['from', 'to'].map((key) => {
            const date = filters[key] || '';
            const bs = date.startsWith('BS:');
            return (
              <DateField
                key={key}
                label={key === 'from' ? 'Entry date from' : 'Entry date through'}
                name={key}
                optional
                initialBS={bs}
                record={{ [key + (bs ? '_bs' : '')]: bs ? date.slice(3) : date }}
              />
            );
          })}
          <p className="emp-help emp-wide">
            Date filters use transaction dates. Statements use the month being settled.
          </p>
          <Failure message={error} />
        </fieldset>
        <Actions busy={busy} close={close} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
