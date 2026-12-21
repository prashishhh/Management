import { useState } from 'react';
import { saveEmployee, uploadDocument } from '../api';
import { Actions, Dialog, Failure, Field, useAction } from '../../registers/components/Controls';
import Related from '../../registers/components/Related';

function Upload({ person, close, done }) {
  const { busy, error, run } = useAction();
  const [photo, setPhoto] = useState(false);
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(async () => {
      const file = form.get('file');
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file up to 10 MiB.');
      if (photo && !/\.(png|jpe?g)$/i.test(file.name))
        throw new Error('Profile photos must be PNG or JPEG.');
      if (!form.get('title').trim()) form.set('title', file.name.slice(0, 180));
      if (photo) form.set('category', 'Photo');
      const document = await uploadDocument(person, form);
      if (!photo) return done(person);
      try {
        done(await saveEmployee(person.id, { photo: document.id }));
      } catch {
        done(person, 'The file was uploaded. Choose “Set as photo” below to retry assigning it.');
      }
    });
  }
  return (
    <Dialog title="Upload employee file" close={close} busy={busy}>
      <form onSubmit={submit}>
        <fieldset className="emp-body emp-grid" disabled={busy}>
          <Field
            wide
            label="File · PDF, JPEG or PNG up to 10 MiB"
            name="file"
            type="file"
            required
            accept=".pdf,.jpg,.jpeg,.png"
          />
          <Field
            wide
            label="Title (optional)"
            name="title"
            placeholder="Use file name"
            maxLength={180}
          />
          <label className="emp-wide emp-check">
            <input type="checkbox" checked={photo} onChange={(e) => setPhoto(e.target.checked)} />
            Use as profile photo
          </label>
          {!photo && (
            <Field
              wide
              label="Category"
              name="category"
              required
              maxLength={100}
              placeholder="e.g. Agreement"
            />
          )}
          <Field wide label="Description (optional)" name="description" />
          <Failure message={error} />
        </fieldset>
        <Actions close={close} busy={busy} submit="Upload" />
      </form>
    </Dialog>
  );
}

export default function Files({ person, readOnly, changed }) {
  const [upload, setUpload] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  function setPhoto(photo) {
    run(async () => {
      changed(await saveEmployee(person.id, { photo }));
      setNotice(
        photo ? 'Profile photo updated.' : 'Profile photo cleared. The file is still available.',
      );
    });
  }
  return (
    <>
      <div className="emp-toolbar">
        <h3>Employee files</h3>
        {!readOnly && (
          <button className="emp-primary" disabled={busy} onClick={() => setUpload(true)}>
            Upload file
          </button>
        )}
      </div>
      <Failure message={error} />
      {notice && <p role="status">{notice}</p>}
      <Related key={revision} path={'documents/?employee=' + person.id} empty="No employee files.">
        {(file) => (
          <>
            <div>
              <strong>{file.title}</strong>
              <small>
                {file.category} · {file.filename}
              </small>
            </div>
            <div className="emp-links">
              <a href={'/api/v1/documents/' + file.id + '/download/'}>Download</a>
              {!readOnly && /\.(png|jpe?g)$/i.test(file.filename) && (
                <button
                  className="emp-link"
                  disabled={busy}
                  onClick={() => setPhoto(person.photo === file.id ? null : file.id)}
                >
                  {person.photo === file.id ? 'Clear photo' : 'Set as photo'}
                </button>
              )}
            </div>
          </>
        )}
      </Related>
      {upload && (
        <Upload
          person={person}
          close={() => setUpload(false)}
          done={(result, message) => {
            setUpload(false);
            setNotice(message || 'File uploaded.');
            setRevision((n) => n + 1);
            changed(result);
          }}
        />
      )}
    </>
  );
}
