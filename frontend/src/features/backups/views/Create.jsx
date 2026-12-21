import { Dialog, Failure, useAction } from '../../registers/components/Controls';
import { recoveryAction } from '../api';
import { useNavigationWarning } from './Enable';

export default function Create({ csrf, close, done }) {
  const { busy, error, run } = useAction();
  useNavigationWarning(busy);
  return (
    <Dialog small title="Create backup" busy={busy} close={close}>
      <div className="emp-body">
        <p>
          This makes an encrypted snapshot of all records, attachments and settings, test-restores
          it, then copies it to every available destination.
        </p>
        <p className="emp-help">
          Manual backups are never removed automatically. Large offices may take a minute.
        </p>
        <Failure message={error} />
      </div>
      <footer className="emp-actions">
        <button className="emp-secondary" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          className="emp-primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const status = await recoveryAction(csrf, 'create');
              done(
                status.status === 'verified'
                  ? 'Backup created and verified.'
                  : 'Backup created. Check the destination status.',
              );
            })
          }
        >
          {busy ? 'Creating and verifying…' : 'Create and verify'}
        </button>
      </footer>
    </Dialog>
  );
}
