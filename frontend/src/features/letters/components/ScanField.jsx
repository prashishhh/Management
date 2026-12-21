import { Field } from '../../registers/components/Controls';
export default function ScanField({ required = false }) {
  return (
    <Field wide label={required ? 'Attachment' : 'Attachment (optional)'}>
      <input name="scan" type="file" accept=".pdf,.png,.jpg,.jpeg" required={required} />
      <small className="emp-muted">
        PDF, PNG or JPEG up to 10 MiB. Add more files from the letter’s Attachments tab.
      </small>
    </Field>
  );
}
