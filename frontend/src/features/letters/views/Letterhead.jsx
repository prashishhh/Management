import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { Dialog, Failure, Success, useAction } from '../../registers/components/Controls';
import FileChooser from '../../registers/components/FileChooser';
import { writeRecord } from '../../registers/api';

export default function Letterhead({ close }) {
  const state = useRecords('letters/letterhead/');
  const [notice, setNotice] = useState('');
  const { busy, error, run } = useAction();
  const current = state.data?.letterhead;
  return (
    <Dialog title="Letterhead" close={close} busy={busy}>
      <div className="emp-body">
        <p>
          Outgoing letter PDFs are printed on this page. The text stays between its header and
          footer on every page.
        </p>
        <Success message={notice} />
        <Failure message={error} />
        {!state.data ? (
          <LoadState {...state} />
        ) : current ? (
          <img
            className="letter-preview letterhead-page"
            alt="Current letterhead"
            src={'/api/v1/documents/' + current.id + '/preview/'}
          />
        ) : (
          <p className="emp-muted">No letterhead yet. Letters print on a plain page.</p>
        )}
        <FileChooser
          name="letterhead"
          label={current ? 'Replace letterhead' : 'Add letterhead'}
          help="One A4 portrait page as PDF, PNG or JPEG. In PowerPoint, use File, Export, PDF."
          disabled={busy}
          upload={async ([file]) => {
            const form = new FormData();
            form.set('file', file);
            await writeRecord('letters/letterhead/', 'POST', form);
            setNotice('Letterhead saved. New PDFs use it from now on.');
            state.retry();
          }}
        />
      </div>
      <footer className="emp-actions">
        {current && (
          <button
            className="emp-warning"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await writeRecord('letters/letterhead/', 'DELETE');
                setNotice('Letterhead removed. The file stays in archived documents.');
                state.retry();
              })
            }
          >
            Stop using it
          </button>
        )}
        <button className="emp-primary" disabled={busy} onClick={close}>
          Done
        </button>
      </footer>
    </Dialog>
  );
}
