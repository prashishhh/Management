import FileChooser from '../../registers/components/FileChooser';
export default function ScanField({ upload, disabled }) {
  return (
    <FileChooser
      name="scan"
      label={upload ? 'Add attachment' : 'Attachment (optional)'}
      help={
        'PDF, PNG or JPEG up to 10 MB.' +
        (upload ? '' : ' Add more files from the letter’s Attachments tab.')
      }
      {...{ upload, disabled }}
    />
  );
}
