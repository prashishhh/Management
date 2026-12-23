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
import { expenses } from '../model/books';
import { payload, validateFiles } from '../model/expense';
import { countFiles } from '../../registers/files';

export default function ExpenseForm({ book, record, close, saved }) {
  const { busy, run, error } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const files = Array.from(e.currentTarget.elements.files.files);
    run(async () => {
      validateFiles(files);
      const fields = payload(form, record, book);
      const expense = Object.keys(fields).length ? await saveExpense(record?.id, fields, book) : record;
      if (files.length) {
        try {
          await uploadReceipts(expense.id, files, book);
        } catch (err) {
          saved(expense, {
            warning: book.heading + ' saved, but the file upload failed. ' + err.message,
          });
          return;
        }
      }
      saved(
        { ...expense, [book.fileCount]: expense[book.fileCount] + files.length },
        { uploaded: files.length ? countFiles(files.length, book.file) + ' uploaded.' : '' },
      );
    });
  }
  return (
    <Dialog title={(record ? 'Edit ' : 'Add ') + book.one} close={close} busy={busy}>
      <form onSubmit={submit}>
        <div className="emp-body emp-grid">
          <Field
            wide
            label={book.title.label}
            name={book.title.name}
            maxLength={180}
            defaultValue={record?.[book.title.name]}
            required
            autoFocus
          />
          <DateField name="date" label={book === expenses ? 'Expense date' : 'Date received'} record={record} />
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
            label={book.detail.label + ' (optional)'}
            name={book.detail.name}
            defaultValue={record?.[book.detail.name]}
            maxLength={160}
          />
          <Field wide label={book.text.label + ' (optional)'}>
            <textarea name={book.text.name} rows={3} defaultValue={record?.[book.text.name]} />
          </Field>
          <ReceiptInput book={book} disabled={busy} />
          <Failure message={error} />
        </div>
        <Actions busy={busy} close={close} submit={record ? 'Save changes' : 'Save ' + book.one} />
      </form>
    </Dialog>
  );
}
