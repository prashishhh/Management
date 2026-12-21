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
export function Filters({ values, apply, close }) {
  const { busy, run, error } = useAction();
  function submit(e) {
    e.preventDefault();
    const next = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      await readExpenses('expenses/?' + query('', next));
      apply(next);
    });
  }
  return (
    <Dialog title="Filter expenses" close={close} busy={busy}>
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
          <Field label="Vendor" name="vendor" maxLength={160} defaultValue={values.vendor} />
          <Field label="Receipts">
            <select name="has_receipt" defaultValue={values.has_receipt}>
              <option value="">Any</option>
              <option value="true">With receipts</option>
              <option value="false">Missing receipts</option>
            </select>
          </Field>
          <Failure message={error} />
        </div>
        <Actions close={close} busy={busy} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
export function NewCategory({ close, saved }) {
  const { busy, run, error } = useAction();
  return (
    <Dialog title="Add category" small close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get('name');
          run(async () => saved(await addCategory(name)));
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
