import {
  Actions,
  Dialog,
  DateField,
  Failure,
  Field,
  useAction,
} from '../../registers/components/Controls';
import { Amount } from '../components/Fields';
import { dateDefaults, query } from '../model/expense';
import { readExpenses, addCategory } from '../api';
export function Filters({ book, values, apply, close }) {
  const { busy, run, error } = useAction();
  function submit(e) {
    e.preventDefault();
    const next = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await readExpenses(book.path + '/?' + query('', next, book));
      apply(next);
    });
  }
  return (
    <Dialog title={'Filter ' + book.many} close={close} busy={busy}>
      <form onSubmit={submit}>
        <div className="emp-body emp-grid">
          {['from', 'to'].map((name) => {
            const dates = dateDefaults(values[name]);
            return (
              <DateField
                key={name}
                name={name}
                label={name === 'from' ? 'From' : 'Through'}
                optional
                initialBS={!!dates.date_bs}
                record={{ [name]: dates.date, [name + '_bs']: dates.date_bs }}
              />
            );
          })}
          <Amount name="min_amount" label="Minimum (NPR)" value={values.min_amount} />
          <Amount name="max_amount" label="Maximum (NPR)" value={values.max_amount} />
          <Field
            label="Category"
            name="category"
            list="expense-categories"
            maxLength={100}
            defaultValue={values.category}
          />
          <Field
            label="Payment method"
            name="payment_method"
            list="expense-methods"
            maxLength={60}
            defaultValue={values.payment_method}
          />
          <Field
            label={book.match.label}
            name={book.match.name}
            maxLength={book.match.max}
            defaultValue={values[book.match.name]}
          />
          <Field label={book.files}>
            <select name={book.fileFilter} defaultValue={values[book.fileFilter]}>
              <option value="">Any</option>
              <option value="true">With {book.file}s</option>
              <option value="false">Missing {book.file}s</option>
            </select>
          </Field>
          <Failure message={error} />
        </div>
        <Actions close={close} busy={busy} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
export function NewCategory({ book, close, saved }) {
  const { busy, run, error } = useAction();
  return (
    <Dialog title="Add category" small close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get('name');
          run(async () => saved(await addCategory(name, book)));
        }}
      >
        <div className="emp-body">
          <Field label="Category name" name="name" maxLength={100} required autoFocus />
          <Failure message={error} />
        </div>
        <Actions close={close} busy={busy} submit="Add category" />
      </form>
    </Dialog>
  );
}
