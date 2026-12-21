import { useState } from 'react';
import {
  Dialog,
  DateField,
  Field,
  Failure,
  Actions,
  useAction,
} from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import LinkPicker from '../components/LinkPicker';
import { documentPath } from '../model/document';
export default function Filters({ filters, owner, apply, close }) {
  const [link, setLink] = useState(filters.link);
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const values = { ...Object.fromEntries(new FormData(e.currentTarget)), link };
    run(async () => {
      if (link?.kind && !link.id)
        throw Error('Choose a specific ' + link.kind + ' or select Any record.');
      await readRegister(documentPath({ filters: values, owner }));
      apply(values);
    });
  }
  return (
    <Dialog title="Filter documents" busy={busy} close={close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          <Field
            wide
            label="Category"
            name="category"
            maxLength={100}
            defaultValue={filters.category}
            placeholder="Exact category name"
          />
          {['from', 'to'].map((key) => {
            const value = filters[key] || '';
            const bs = value.startsWith('BS:');
            return (
              <DateField
                key={key}
                label={key === 'from' ? 'Uploaded from' : 'Uploaded through'}
                name={key}
                optional
                initialBS={bs}
                record={{ [key + (bs ? '_bs' : '')]: bs ? value.slice(3) : value }}
              />
            );
          })}
          <LinkPicker owner={owner} filter value={link} onChange={setLink} />
          <Failure message={error} />
        </fieldset>
        <Actions busy={busy} close={close} submit="Apply filters" />
      </form>
    </Dialog>
  );
}
