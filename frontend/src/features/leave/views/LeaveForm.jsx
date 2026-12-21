import { useState } from 'react';
import {
  Actions,
  DateField,
  Dialog,
  Failure,
  Field,
  useAction,
} from '../../registers/components/Controls';
import EmployeePicker from '../../registers/components/EmployeePicker';
import { saveLeave } from '../../employees/api';
import { displayDate } from '../../employees/model/profile';
import { leaveFields } from '../model/leave';
import { StatusField } from '../components/Status';

export default function LeaveForm({ person, record, close, done }) {
  const [selected, setSelected] = useState(null);
  const employee = person || selected;
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    run(async () => {
      const fields = leaveFields(form, employee, record);
      const saved = Object.keys(fields).length ? await saveLeave(record?.id, fields) : record;
      done(saved);
    });
  }
  return (
    <Dialog title={record ? 'Edit leave' : 'Add leave'} busy={busy} close={close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          {person ? (
            <strong className="emp-wide">
              {person.full_name} · {person.employee_code}
            </strong>
          ) : (
            <EmployeePicker value={selected} onChange={setSelected} required />
          )}
          {employee && (
            <span className="emp-muted emp-wide">
              Joined {displayDate(employee.joined_on)}
              {employee.left_on
                ? ' · Left ' + displayDate(employee.left_on)
                : !employee.active
                  ? ' · A departure date is required for historical leave.'
                  : ''}
            </span>
          )}
          <Field
            label="Category"
            name="category"
            defaultValue={record?.category}
            required
            maxLength={80}
            placeholder="e.g. Annual"
          />
          <StatusField value={record?.status} />
          <DateField name="start_on" label="Start date" record={record} />
          <DateField name="end_on" label="End date" record={record} />
          <Field label="Reason (optional)" wide>
            <textarea name="reason" defaultValue={record?.reason} rows={3} />
          </Field>
          <p className="emp-help emp-wide">Both dates and weekends count toward the total.</p>
          <Failure message={error} />
        </fieldset>
        <Actions close={close} busy={busy} submit={record ? 'Save changes' : 'Add leave'} />
      </form>
    </Dialog>
  );
}
