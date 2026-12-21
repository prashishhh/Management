import { DateField, Dialog, Failure, Field, useAction } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { actions, resources, eventPath } from '../model/event';
export default function Filters({ filters, apply, close }) {
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = Object.fromEntries(
      Array.from(data, ([field, value]) => [field, value.trim()]).filter(([, value]) => value),
    );
    run(async () => {
      await readRegister(eventPath({ filters: next }));
      apply(next);
    });
  }
  return (
    <Dialog title="Filter audit log" close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          <Field
            label="Actor ID"
            name="actor"
            defaultValue={filters.actor}
            inputMode="numeric"
            pattern="[0-9]+"
            maxLength={19}
          />
          <Field
            label="Action"
            name="action"
            defaultValue={filters.action}
            list="audit-actions"
            placeholder="All actions"
            maxLength={24}
          />
          <datalist id="audit-actions">
            {actions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <Field
            label="Resource"
            name="resource"
            defaultValue={filters.resource}
            list="audit-resources"
            placeholder="All resources"
            maxLength={64}
          />
          <datalist id="audit-resources">
            {Object.entries(resources).map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </datalist>
          <Field
            label="Record ID"
            name="record_id"
            defaultValue={filters.record_id}
            inputMode="numeric"
            pattern="[0-9]+"
            maxLength={19}
          />
          <p className="emp-wide emp-help">
            Pair a record ID with a resource to follow a single record.
          </p>
          {['from', 'to'].map((key) => {
            const date = filters[key] || '';
            const bs = date.startsWith('BS:');
            return (
              <DateField
                key={key}
                name={key}
                label={key === 'from' ? 'From' : 'Through'}
                optional
                initialBS={bs}
                record={{ [key + (bs ? '_bs' : '')]: bs ? date.slice(3) : date }}
              />
            );
          })}
          <p className="emp-wide emp-help">Both dates are included, using Nepal time.</p>
          <Failure message={error} />
        </fieldset>
        <footer className="emp-actions">
          <button type="button" className="emp-secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button type="submit" className="emp-primary" disabled={busy}>
            {busy ? 'Checking…' : 'Apply filters'}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
