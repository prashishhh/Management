import { useState } from 'react';
import {
  Dialog,
  Field,
  DateField,
  Failure,
  Actions,
  useAction,
} from '../../registers/components/Controls';
import EmployeePicker from '../../registers/components/EmployeePicker';
import { Kind } from '../components/Fields';
import { entryPayload } from '../model/ledger';
import { saveEntry } from '../api';

export default function EntryForm({ initialEmployee, initialKind, close, saved }) {
  const [employee, setEmployee] = useState(
    initialEmployee?.archived_at ? null : initialEmployee || null,
  );
  const [kind, setKind] = useState(initialKind || 'payment');
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    run(async () => saved(await saveEntry(entryPayload(form, employee))));
  }
  return (
    <Dialog title="Add payroll entry" close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          <div className="emp-wide">
            <EmployeePicker value={employee} onChange={setEmployee} required />
            {employee && (
              <p className="emp-help">
                Joined {employee.joined_on}
                {employee.left_on
                  ? ' · Left ' + employee.left_on
                  : !employee.active
                    ? ' · Set a departure date to record historical entries.'
                    : ''}
              </p>
            )}
          </div>
          <Kind value={kind} onChange={setKind} />
          <Field
            name="amount"
            label="Amount (NPR)"
            type="number"
            min="0.01"
            max="999999999999.99"
            required
            step="0.01"
            placeholder="0.00"
            inputMode="decimal"
          />
          <DateField label="Entry date" name="date" />
          {kind !== 'rate' && <DateField label="Period date" name="period_on" optional />}
          <p className="emp-help emp-wide">
            {kind === 'rate'
              ? 'The monthly salary takes effect on the entry date. Record a new rate for future changes.'
              : 'Leave the period blank to use the entry date. For late payments, choose an employment date in the month being settled.'}
          </p>
          <Field
            name="reference"
            label="Reference (optional)"
            maxLength={120}
            wide
            placeholder="Unique transaction reference"
          />
          <Field label="Note (optional)" wide>
            <textarea rows={3} name="note" />
          </Field>
          <p className="emp-help emp-wide">
            Saving records a ledger entry only. To correct an entry, archive it and record a
            replacement.
          </p>
          <Failure message={error} />
        </fieldset>
        <Actions close={close} busy={busy} submit="Save entry" />
      </form>
    </Dialog>
  );
}
