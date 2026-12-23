import { Field } from '../../registers/components/Controls';
import FileChooser from '../../registers/components/FileChooser';
export function Suggestions({ names }) {
  return (
    <>
      <datalist id="expense-categories">
        {names.map((name) => (
          <option value={name} key={name} />
        ))}
      </datalist>
      <datalist id="expense-methods">
        {['Cash', 'Bank transfer', 'Card', 'Cheque', 'eSewa', 'Khalti'].map((name) => (
          <option value={name} key={name} />
        ))}
      </datalist>
    </>
  );
}
export function Amount({ label, name, value, required }) {
  return (
    <Field
      label={label}
      name={name}
      defaultValue={value}
      type="number"
      required={required}
      step="0.01"
      min={required ? '0.01' : '0'}
      max="999999999999.99"
      placeholder="0.00"
      inputMode="decimal"
    />
  );
}
export function ReceiptInput({ book, upload, disabled }) {
  return (
    <FileChooser
      multiple
      name="files"
      label={book.files + (upload ? '' : ' (optional)')}
      help="Up to 10 PDF, PNG or JPEG files, 10 MB each."
      {...{ upload, disabled }}
    />
  );
}
