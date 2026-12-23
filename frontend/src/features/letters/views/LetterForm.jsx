import { useState } from 'react';
import {
  Dialog,
  Actions,
  DateField,
  Field,
  Failure,
  useAction,
} from '../../registers/components/Controls';
import { directions, letterPayload, locked, statusChoices, validateScan } from '../model/letter';
import { saveLetter, uploadScan } from '../api';
import ScanField from '../components/ScanField';

export default function LetterForm({ record, initialDirection, close, saved }) {
  const [direction, setDirection] = useState(record?.direction || initialDirection || 'IN');
  const choices = statusChoices(direction, record);
  const fixed = locked(record);
  const { run, error, busy } = useAction();
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get('scan');
    run(async () => {
      if (file?.name) validateScan(file);
      const fields = letterPayload(form, direction, record);
      const row = Object.keys(fields).length ? await saveLetter(record?.id, fields) : record;
      if (file?.name) {
        try {
          await uploadScan(row.id, file);
        } catch (err) {
          saved(row, { warning: 'Letter saved. Attachment upload failed. ' + err.message });
          return;
        }
        saved(
          { ...row, attachment_count: row.attachment_count + 1 },
          { uploaded: file.name + ' uploaded.' },
        );
      } else saved(row);
    });
  }
  return (
    <Dialog title={record ? 'Edit letter' : 'Register letter'} busy={busy} close={close}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          {record ? (
            <div className="letter-registration emp-wide">
              <strong>{record.reference}</strong>
              <div>
                {directions[direction]} · {record.date} AD · {record.date_bs} BS
              </div>
            </div>
          ) : (
            <>
              <Field label="Direction">
                <select
                  name="direction"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value)}
                >
                  <option value="IN">Incoming</option>
                  <option value="OUT">Outgoing</option>
                </select>
              </Field>
              <DateField name="date" label="Letter date" />
              <Field
                label="Office reference (optional)"
                name="reference"
                maxLength={100}
                placeholder="Auto-assign on save"
              />
            </>
          )}
          <Field label="Status">
            <select
              key={direction}
              name="status"
              disabled={choices.length === 1}
              defaultValue={choices[0]}
            >
              {choices.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          {direction === 'IN' && (
            <Field
              label="Sender reference (optional)"
              name="sender_reference"
              defaultValue={record?.sender_reference}
              maxLength={160}
              readOnly={fixed}
            />
          )}
          <Field
            label={direction === 'IN' ? 'Sender' : 'Recipient'}
            name="party"
            required
            readOnly={fixed}
            maxLength={180}
            defaultValue={record?.party}
            wide
          />
          <Field
            label="Subject"
            name="subject"
            required
            maxLength={240}
            defaultValue={record?.subject}
            readOnly={fixed}
            wide
          />
          {direction === 'OUT' && (
            <Field wide label="Letter text (optional)">
              <textarea
                name="body"
                rows={10}
                maxLength={50000}
                defaultValue={record?.body}
                readOnly={fixed}
                placeholder="Dear Sir or Madam,"
              />
              <small className="emp-muted">
                Printed in the PDF under the reference, date, recipient and subject.
              </small>
            </Field>
          )}
          <Field wide label={direction === 'OUT' ? 'Remarks (internal, not printed)' : 'Remarks (optional)'}>
            <textarea name="remarks" rows={3} defaultValue={record?.remarks} />
          </Field>
          {!record && <ScanField disabled={busy} />}
          <div className="emp-wide emp-muted">
            {!record && 'Direction, date and office reference are permanent. '}
            {fixed
              ? 'Only remarks and any available status changes can be saved. '
              : direction === 'IN'
                ? 'Closing fixes the sender, sender reference and subject. '
                : 'Sent and cancelled letters lock the recipient, subject and letter text. '}
            {direction === 'OUT' && 'Updating the register does not send mail.'}
          </div>
          <Failure message={error} />
        </fieldset>
        <Actions busy={busy} submit={record ? 'Save changes' : 'Save letter'} close={close} />
      </form>
    </Dialog>
  );
}
