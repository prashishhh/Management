import { useState } from 'react';
import {
  Actions,
  DateField,
  Dialog,
  Failure,
  Field,
  useAction,
} from '../../registers/components/Controls';
import { profilePayload } from '../model/profile';
import { saveEmployee } from '../api';

export function Choices({ choices, prefix = 'emp' }) {
  return (
    <>
      <datalist id={prefix + '-departments'}>
        {choices?.departments.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id={prefix + '-positions'}>
        {choices?.positions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}

export default function EmployeeForm({ person, choices, close, saved }) {
  const { busy, error, run } = useAction();
  const [active, setActive] = useState(person?.active ?? true);
  const departure = person?.left_on;
  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run(async () => {
      const fields = profilePayload(data, person);
      if (!Object.keys(fields).length) return saved(person);
      const employee = await saveEmployee(person?.id, fields);
      saved(employee);
    });
  }
  const text = (name, label, maxLength, props = {}) => (
    <Field
      name={name}
      label={label}
      maxLength={maxLength}
      defaultValue={person?.[name] || ''}
      {...props}
    />
  );
  return (
    <Dialog title={person ? 'Edit employee' : 'Add employee'} close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset className="emp-body" disabled={busy}>
          <Choices choices={choices} />
          <h3>Employment</h3>
          <div className="emp-grid">
            {text('full_name', 'Full name', 160, { required: true, wide: true, autoFocus: true })}
            {text('department', 'Department', 120, {
              required: true,
              list: 'emp-departments',
              placeholder: 'Select or enter a department',
            })}
            {text('designation', 'Position', 120, {
              required: true,
              list: 'emp-positions',
              placeholder: 'Select or enter a position',
            })}
            <DateField label="Joining date" name="joined_on" record={person} />
            <Field label="Employment status">
              <select
                name="active"
                value={String(active)}
                onChange={(e) => setActive(e.target.value === 'true')}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </Field>
            {!active && (
              <DateField
                name="left_on"
                label="Departure date (optional)"
                record={person}
                optional
              />
            )}
            {active && departure && (
              <p className="emp-help emp-wide">
                Reactivating this employee will clear the departure date.
              </p>
            )}
          </div>
          <h3>
            Contact details <small>Optional</small>
          </h3>
          <div className="emp-grid">
            {text('phone', 'Phone', 32, { type: 'tel' })}
            {text('email', 'Email', 254, { type: 'email' })}
            {text('address', 'Current address', undefined, { wide: true })}
            {text('permanent_address', 'Permanent address', undefined, { wide: true })}
          </div>
          <h3>
            Identification <small>Optional</small>
          </h3>
          <div className="emp-grid">
            {text('identification_type', 'ID type', 60, { placeholder: 'e.g. Passport' })}
            {text('identification_number', 'ID number', 100, { autoComplete: 'off' })}
          </div>
          <p className="emp-help">
            Enter both ID fields or leave both blank. Only owners can see contact and identification
            details.
          </p>
          <Failure message={error} />
        </fieldset>
        <Actions busy={busy} close={close} submit={person ? 'Save changes' : 'Add employee'} />
      </form>
    </Dialog>
  );
}
