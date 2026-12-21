import { useState } from 'react';
import { Actions, Dialog, Field } from '../../registers/components/Controls';
import EmployeePicker from '../../registers/components/EmployeePicker';
import { StatusField } from '../components/Status';
export default function Filters({ filters, apply, close }) {
  const [employee, setEmployee] = useState(filters.employee || null);
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    apply({ employee, status: form.get('status'), category: form.get('category').trim() });
  }
  return (
    <Dialog title="Filter leave" close={close}>
      <form onSubmit={submit}>
        <div className="emp-body emp-grid">
          <EmployeePicker value={employee} onChange={setEmployee} allowArchived />
          <Field
            label="Category"
            name="category"
            defaultValue={filters.category}
            maxLength={80}
            placeholder="Exact category"
          />
          <StatusField value={filters.status} filter />
        </div>
        <Actions close={close} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
