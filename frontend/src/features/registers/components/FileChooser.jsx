import { useEffect, useRef, useState } from 'react';
import { checkFile } from '../api';
import { countFiles, fileProblem, fileSize, MAX_FILES } from '../files';
import { Dialog, Failure, Field, useAction } from './Controls';
import './files.css';

/** One chosen file: picture of the first page, name, size, and whether it can be used. */
function Preview({ file, checked }) {
  const [src, setSrc] = useState('');
  const [problem, setProblem] = useState(() => fileProblem(file));
  useEffect(() => {
    const reason = fileProblem(file);
    if (reason) {
      checked(file, false);
      return;
    }
    const controller = new AbortController();
    let url;
    checkFile(file, controller.signal)
      .then((image) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(image);
        setSrc(url);
        checked(file, true);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setProblem(error.message);
        checked(file, false);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, checked]);
  return (
    <li className={problem ? 'file-bad' : ''}>
      <span className="file-thumb">
        {src ? <img src={src} alt={'Preview of ' + file.name} /> : problem ? '!' : '…'}
      </span>
      <span>
        <strong>{file.name}</strong>
        <small role={problem ? 'alert' : undefined}>
          {fileSize(file.size)}
          {problem ? ' · ' + problem : src ? '' : ' · Checking…'}
        </small>
      </span>
    </li>
  );
}

function Confirm({ files, upload, accept, cancel }) {
  const [results, setResults] = useState(() => new Map());
  const [mark] = useState(
    () => (file, usable) => setResults((old) => new Map(old).set(file, usable)),
  );
  const { busy, error, run } = useAction();
  const tooMany = files.length > MAX_FILES;
  const values = [...results.values()];
  const ready = !tooMany && results.size === files.length && values.every(Boolean);
  const failed = tooMany || values.includes(false);
  const title = upload
    ? files.length === 1
      ? 'Upload this file?'
      : 'Upload these ' + files.length + ' files?'
    : files.length === 1
      ? 'Use this file?'
      : 'Use these ' + files.length + ' files?';
  return (
    <Dialog small title={title} close={cancel} busy={busy}>
      <div className="emp-body">
        {tooMany ? (
          <Failure message={'Choose up to ' + MAX_FILES + ' files at once.'} />
        ) : (
          <ul className="file-list">
            {files.map((file, index) => (
              <Preview key={index} file={file} checked={mark} />
            ))}
          </ul>
        )}
        <p className="emp-help">
          {failed
            ? 'Press Cancel and choose again.'
            : upload
              ? 'Nothing is uploaded until you press OK.'
              : 'Press OK to add it. It uploads when you save the form.'}
        </p>
        <Failure message={error} />
      </div>
      <footer className="emp-actions">
        <button type="button" className="emp-secondary" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          type="button"
          className="emp-primary"
          disabled={busy || !ready}
          onClick={() => run(() => accept(files))}
        >
          {busy ? 'Uploading…' : upload ? 'OK, upload' : 'OK'}
        </button>
      </footer>
    </Dialog>
  );
}

/**
 * A file input that always asks for confirmation.
 * With `upload`, OK uploads straight away. Without it, OK keeps the files in the
 * surrounding form, which uploads them when it is saved.
 */
export default function FileChooser({
  label,
  name,
  help,
  multiple = false,
  required = false,
  disabled = false,
  upload,
  onAccept,
}) {
  const input = useRef(null);
  const [pending, setPending] = useState(null);
  const [accepted, setAccepted] = useState([]);
  function put(files) {
    const kept = new DataTransfer();
    for (const file of files) kept.items.add(file);
    input.current.files = kept.files;
  }
  return (
    <div className="emp-wide file-chooser">
      <Field label={label}>
        <input
          ref={input}
          name={name}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          {...{ multiple, required, disabled }}
          onChange={(event) => {
            const files = Array.from(event.target.files);
            if (files.length) setPending(files);
            else setAccepted([]);
          }}
        />
        <small className="emp-muted">{help}</small>
      </Field>
      {accepted.length > 0 && (
        <div className="file-ready" role="status">
          <span>
            <span aria-hidden="true">✓</span> {countFiles(accepted.length)} ready ·{' '}
            {accepted.map((file) => file.name + ' (' + fileSize(file.size) + ')').join(', ')}
          </span>
          <button
            type="button"
            className="emp-link"
            disabled={disabled}
            onClick={() => {
              put([]);
              setAccepted([]);
            }}
          >
            Remove
          </button>
        </div>
      )}
      {pending && (
        <Confirm
          files={pending}
          upload={Boolean(upload)}
          cancel={() => {
            put(accepted);
            setPending(null);
          }}
          accept={async (files) => {
            if (upload) {
              await upload(files);
              if (input.current) put([]);
            } else {
              setAccepted(files);
              onAccept?.(files);
            }
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
