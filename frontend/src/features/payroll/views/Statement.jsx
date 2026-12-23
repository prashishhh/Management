import { useState } from 'react';
import EmployeePicker from '../../registers/components/EmployeePicker';
import { Dialog, Done, Field, Failure, useAction } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { statementPath, bases, money } from '../model/ledger';

function Estimate({ result }) {
  const lines = {
    'Gross salary': result.gross_npr,
    Advances: result.advances_npr,
    Deductions: result.deductions_npr,
    'Net salary': result.net_npr,
    Paid: result.paid_npr,
    Balance: result.balance_npr,
  };
  return (
    <div aria-live="polite" className="pay-estimate">
      <h3>
        {result.start} – {result.end} AD
      </h3>
      <p>{bases[result.basis]}</p>
      <dl>
        {Object.entries(lines).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{money(value)}</dd>
          </div>
        ))}
      </dl>
      {result.balance_npr?.startsWith('-') && <p>This period is overpaid.</p>}
      {result.entry_ids.length > 0 && (
        <details>
          <summary>Included transactions ({result.entry_ids.length})</summary>
          {result.entry_ids.map((id) => '#' + id).join(', ')}
        </details>
      )}
    </div>
  );
}
export default function Statement({ initialEmployee, month, close }) {
  const [employee, setEmployee] = useState(initialEmployee || null);
  const [result, setResult] = useState();
  const [calendar, setCalendar] = useState('AD');
  const { busy, error, run } = useAction();
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setResult(null);
    run(async () => setResult(await readRegister(statementPath(form, employee))));
  }
  return (
    <Dialog title="Monthly statement" busy={busy} close={close}>
      <div className="emp-body">
        <form onSubmit={submit} onChange={() => setResult(null)}>
          <fieldset className="emp-grid" disabled={busy}>
            <div className="emp-wide">
              <EmployeePicker
                value={employee}
                onChange={(next) => {
                  setEmployee(next);
                  setResult(null);
                }}
                required
                allowArchived
              />
            </div>
            <Field label="Month">
              <input
                key={calendar}
                required
                name="month"
                placeholder="YYYY-MM"
                defaultValue={calendar === 'AD' ? month : ''}
                maxLength={7}
              />
            </Field>
            <Field label="Calendar">
              <select
                value={calendar}
                onChange={(e) => setCalendar(e.target.value)}
                name="calendar"
              >
                <option>AD</option>
                <option>BS</option>
              </select>
            </Field>
            <label className="emp-check emp-wide">
              <input type="checkbox" name="prorate" />
              Prorate by calendar days
            </label>
            <button type="submit" disabled={busy} className="emp-primary emp-wide">
              {busy ? 'Calculating…' : 'View statement'}
            </button>
          </fieldset>
        </form>
        <Failure message={error} />
        {result && <Estimate result={result} />}
        <p className="emp-help">
          Live estimate only. No automatic leave deductions, taxes, contributions or carryover.
          Viewing a statement does not issue a payslip or transfer money.
        </p>
      </div>
      <footer className="emp-actions">
        <Done close={close} busy={busy} />
      </footer>
    </Dialog>
  );
}
