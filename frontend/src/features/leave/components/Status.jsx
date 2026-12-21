import { statuses } from '../model/leave';
export function StatusField({ value, filter = false }) {
  return (
    <label>
      Status
      <select name="status" defaultValue={value || (filter ? '' : 'pending')}>
        {filter && <option value="">All statuses</option>}
        {Object.entries(statuses).map(([key, label]) => (
          <option value={key} key={key}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Status({ status }) {
  return <span className={'emp-status leave-' + status}>{statuses[status] || status}</span>;
}
