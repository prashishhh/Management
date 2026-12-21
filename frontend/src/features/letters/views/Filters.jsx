import {
  Actions,
  DateField,
  Dialog,
  Failure,
  Field,
  useAction,
} from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { registerPath, statuses } from '../model/letter';
export default function Filters({ direction, filters, close, apply }) {
  const { busy, error, run } = useAction();
  const choices = direction ? statuses[direction] : Object.values(statuses).flat();
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await readRegister(registerPath({ direction, filters: values }));
      apply(values);
    });
  }
  return (
    <Dialog title="Filter letters" busy={busy} close={close}>
      <form onSubmit={submit}>
        <div className="emp-body emp-grid">
          <Field label="Status" wide>
            <select name="status" defaultValue={filters.status}>
              <option value="">All statuses</option>
              {choices.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          {['from', 'to'].map((key) => {
            const value = filters[key] || '';
            const bs = value.startsWith('BS:');
            return (
              <DateField
                key={key}
                label={key === 'from' ? 'From' : 'Through'}
                name={key}
                optional
                initialBS={bs}
                record={{ [key + (bs ? '_bs' : '')]: bs ? value.slice(3) : value }}
              />
            );
          })}
          <Failure message={error} />
        </div>
        <Actions close={close} busy={busy} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
