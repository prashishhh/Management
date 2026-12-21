import { Field } from '../../registers/components/Controls';
import { kinds } from '../model/ledger';
export function Kind({ value, onChange, optional = false }) {
  return (
    <Field label="Entry type">
      <select name="kind" value={value} onChange={(e) => onChange(e.target.value)}>
        {optional && <option value="">All types</option>}
        {Object.entries(kinds).map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
    </Field>
  );
}
export function Person({ id, employee }) {
  return employee ? (
    <span>
      {employee.full_name}
      <small>
        {employee.employee_code}
        {employee.archived_at ? ' · Archived' : ''}
      </small>
    </span>
  ) : (
    <span>Employee #{id}</span>
  );
}
