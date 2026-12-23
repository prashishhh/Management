import { Dialog, DateField, Field, Failure, useAction } from '../../registers/components/Controls';
import { requestReport } from '../api';
export default function DateRange({ period, close, apply }) {
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const next = e.nativeEvent.submitter?.value === 'month' ? { calendar: data.calendar } : data;
    run(async () => apply(next, await requestReport(next)));
  }
  return (
    <Dialog title="Date range" close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset className="emp-body emp-grid" disabled={busy}>
          <Field wide label="Report calendar">
            <select name="calendar" defaultValue={period.calendar}>
              <option>AD</option>
              <option>BS</option>
            </select>
          </Field>
          <p className="emp-help emp-wide">
            The report calendar sets the month and year boundaries for income and expenses. Choose both dates
            for a custom period, or leave both blank for month to date.
          </p>
          {['from', 'to'].map((key) => {
            const date = period[key] || '';
            const bs = date.startsWith('BS:');
            return (
              <DateField
                key={key}
                label={key === 'from' ? 'From' : 'Through'}
                name={key}
                optional
                initialBS={bs}
                record={{ [key + (bs ? '_bs' : '')]: bs ? date.slice(3) : date }}
              />
            );
          })}
          <Failure message={error} />
        </fieldset>
        <footer className="emp-actions">
          <button className="emp-primary" disabled={busy}>
            Apply dates
          </button>
          <button disabled={busy} className="emp-secondary" formNoValidate value="month">
            Month to date
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
