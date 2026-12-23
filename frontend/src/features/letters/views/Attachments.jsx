import { useState } from 'react';
import Related from '../../registers/components/Related';
import { Confirmation, Dialog, Done, Failure, Success } from '../../registers/components/Controls';
import { download, changeArchive } from '../../registers/api';
import { uploadScan } from '../api';
import ScanField from '../components/ScanField';

function Preview({ file, close }) {
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  return (
    <Dialog title="Attachment preview" close={close}>
      <div className="emp-body">
        <h3>{file.filename}</h3>
        {failed ? (
          <p role="alert">Page unavailable. Check the page number or download the original.</p>
        ) : (
          <img
            key={page}
            className="letter-preview"
            alt={'Page ' + page}
            src={'/api/v1/documents/' + file.id + '/preview/?page=' + page}
            onError={() => setFailed(true)}
          />
        )}
        {/\.pdf$/i.test(file.filename) && (
          <form
            className="emp-toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              setFailed(false);
              setPage(Number(e.currentTarget.elements.pageNumber.value));
            }}
          >
            <label>
              PDF page
              <input
                name="pageNumber"
                type="number"
                min="1"
                max="100000"
                defaultValue="1"
                required
              />
            </label>
            <button className="emp-secondary">View page</button>
          </form>
        )}
      </div>
      <footer className="emp-actions">
        <Done close={close} />
      </footer>
    </Dialog>
  );
}

export default function Attachments({ record, owner, changed, action, warning, notice }) {
  const [archived, setArchived] = useState(false);
  const [target, setTarget] = useState();
  const [preview, setPreview] = useState();
  const { run, error, busy } = action;
  return (
    <>
      <Failure message={error || warning} />
      <Success message={error ? '' : notice} />
      {!record.archived_at && !archived && (
        <div className="letter-upload">
          <ScanField
            disabled={busy}
            upload={async ([file]) => {
              await uploadScan(record.id, file);
              changed(1, file.name + ' uploaded.');
            }}
          />
        </div>
      )}
      {owner && (
        <button disabled={busy} className="emp-link" onClick={() => setArchived(!archived)}>
          {archived ? 'Show current files' : 'Show archived files'}
        </button>
      )}
      <Related
        key={String(archived)}
        path={'documents/?letter=' + record.id + '&archived=' + archived}
        empty="No attachments here."
      >
        {(file) => (
          <>
            <div>
              <strong>{file.filename}</strong>
              <small>
                {file.category} · {file.created_at.slice(0, 10)}
              </small>
            </div>
            <div className="emp-links">
              {!archived && (
                <>
                  <button className="emp-link" disabled={busy} onClick={() => setPreview(file)}>
                    Preview
                  </button>
                  <button
                    className="emp-link"
                    disabled={busy}
                    onClick={() =>
                      run(() => download('documents/' + file.id + '/download/', file.filename))
                    }
                  >
                    Download
                  </button>
                </>
              )}
              {owner && !record.archived_at && (
                <button className="emp-link" disabled={busy} onClick={() => setTarget(file)}>
                  {archived ? 'Restore' : 'Archive'}
                </button>
              )}
            </div>
          </>
        )}
      </Related>
      {preview && <Preview file={preview} close={() => setPreview(null)} />}
      {target && (
        <Confirmation
          title={archived ? 'Restore attachment?' : 'Archive attachment?'}
          description={target.filename}
          submit={archived ? 'Restore' : 'Archive'}
          danger={!archived}
          close={() => setTarget(null)}
          action={async () => {
            await changeArchive('documents', target);
            changed(archived ? 1 : -1, target.filename + (archived ? ' restored.' : ' archived.'));
          }}
        />
      )}
    </>
  );
}
