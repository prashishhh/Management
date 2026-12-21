import {
  Actions,
  Dialog,
  DateField,
  Failure,
  Field,
  useAction,
} from '../../registers/components/Controls';
import { Amount, ReceiptInput } from '../components/Fields';
import { saveExpense, uploadReceipts } from '../api';
import { payload, validateFiles } from '../model/expense';

export default function ExpenseForm({ record, close, saved }) {
  const { busy, run, error } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const files = Array.from(e.currentTarget.elements.files.files);
    run(async () => {
      validateFiles(files);
      const fields = payload(form, record);
      const expense = Object.keys(fields).length ? await saveExpense(record?.id, fields) : record;
      if (files.length) {
        try {
          await uploadReceipts(expense.id, files);
        } catch (err) {
          saved(expense, 'Expense saved. Receipt upload failed. ' + err.message);
          return;
        }
      }
      saved({ ...expense, receipt_count: expense.receipt_count + files.length });
    });
  }
  return (
    <Dialog title={record ? 'Edit expense' : 'Add expense'} close={close} busy={busy}>
      <form onSubmit={submit}>
        <div className="emp-body emp-grid">
          <Field
            wide
            label="Title"
            name="title"
            maxLength={180}
            defaultValue={record?.title}
            required
            autoFocus
          />
          <DateField name="date" label="Expense date" record={record} />
          <Amount name="amount" label="Amount (NPR)" value={record?.amount} required />
          <Field
            label="Category"
            name="category"
            defaultValue={record?.category}
            maxLength={100}
            required
            list="expense-categories"
            placeholder="Select or enter a category"
          />
          <Field
            label="Payment method"
            name="payment_method"
            defaultValue={record?.payment_method}
            required
            maxLength={60}
            list="expense-methods"
            placeholder="Select or enter a method"
          />
          <Field
            wide
            label="Vendor (optional)"
            name="vendor"
            defaultValue={record?.vendor}
            maxLength={160}
          />
          <Field wide label="Description (optional)">
            <textarea name="description" rows={3} defaultValue={record?.description} />
          </Field>
          <ReceiptInput />
          <Failure message={error} />
        </div>
        <Actions busy={busy} close={close} submit={record ? 'Save changes' : 'Save expense'} />
      </form>
    </Dialog>
  );
}
