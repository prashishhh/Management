import { useState } from 'react';
import { Dialog, Field, Actions, Failure, useAction } from '../../registers/components/Controls';
import { metadata, uploadPayload, linkLabel } from '../model/document';
import { updateDocument, uploadDocument } from '../api';
import LinkPicker from '../components/LinkPicker';
export default function DocumentForm({ record, owner, saved, close }) {
  const [link, setLink] = useState({ kind: owner ? '' : 'expense' });
  const [title, setTitle] = useState(record?.title || '');
  const { busy, error, run } = useAction();
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    run(async () => {
      if (!record) return saved(await uploadDocument(uploadPayload(form, link, owner)));
      const changes = metadata(form, record);
      saved(Object.keys(changes).length ? await updateDocument(record.id, changes) : record);
    });
  }
  return (
    <Dialog title={record ? 'Edit document' : 'Upload document'} close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="emp-body emp-grid">
          {record ? (
            <div className="doc-summary emp-wide">
              {record.filename} · {linkLabel(record)}
              <p className="emp-help">To replace the file, archive it and upload a new document.</p>
            </div>
          ) : (
            <Field wide label="File">
              <input
                type="file"
                name="file"
                required
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file && !title.trim())
                    setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 180));
                }}
              />
              <small className="emp-muted">
                PDF, JPEG or PNG up to 10 MiB. Images must be single-frame and at most 25
                megapixels.
              </small>
            </Field>
          )}
          <Field
            label="Title"
            name="title"
            required
            maxLength={180}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Field
            label="Category"
            name="category"
            maxLength={100}
            required
            defaultValue={record?.category}
            placeholder="Enter a category"
          />
          <Field label="Description (optional)" wide>
            <textarea rows={3} name="description" defaultValue={record?.description} />
          </Field>
          {!record && <LinkPicker owner={owner} value={link} onChange={setLink} />}
          <Failure message={error} />
        </fieldset>
        <Actions close={close} busy={busy} submit={record ? 'Save changes' : 'Upload'} />
      </form>
    </Dialog>
  );
}
