import { useState } from 'react';
import useRecords from '../../hooks/useRecords';
import LoadState from '../../components/ui/LoadState';
import { listArchives, recoveryStatus } from './api';
import Status from './components/Status';
import Archives from './components/Archives';
import Enable from './views/Enable';
import Create from './views/Create';
import Restore from './views/Restore';
import './backups.css';

async function load() {
  const status = await recoveryStatus();
  return { ...status, archives: await listArchives(status.csrf) };
}

export default function Backups({ owner, ...props }) {
  return owner ? <Workspace {...props} /> : null;
}

function Workspace({ search, setSearch, refreshOverview }) {
  const state = useRecords('backups', load);
  const [dialog, setDialog] = useState({});
  const [notice, setNotice] = useState('');
  const data = state.data;
  const close = () => setDialog({});
  function finished(message) {
    close();
    setNotice(message);
    state.retry();
    refreshOverview?.();
  }
  return (
    <div className="admin-dashboard emp backups">
      <div className="admin-dashboard-heading">
        <div>
          <h1>Backup &amp; recovery</h1>
          <p>Encrypted, verified snapshots of every record and attachment.</p>
        </div>
        <div className="emp-links">
          <button className="emp-link" onClick={state.retry}>
            Refresh
          </button>
          <button
            className="emp-secondary"
            disabled={!data}
            onClick={() => setDialog({ mode: 'restore', point: null })}
          >
            Restore from file
          </button>
        </div>
      </div>
      {notice && (
        <p className="emp-notice" role="status">
          {notice}{' '}
          <button aria-label="Dismiss" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      )}
      {data ? (
        <>
          <Status backup={data.backup} busy={false} open={(mode) => setDialog({ mode })} />
          <section className="admin-panel emp-directory" aria-label="Restore points">
            <div className="emp-toolbar">
              <strong>Restore points</strong>
            </div>
            <Archives
              archives={data.archives}
              search={search}
              clear={() => setSearch('')}
              restore={(point) => setDialog({ mode: 'restore', point })}
            />
          </section>
          <section className="admin-panel backup-guide" aria-label="If the office cannot open">
            <h2>If the office cannot open</h2>
            <ol>
              <li>
                Reopen WeCan Management. It detects a missing or damaged database and opens a
                one-time recovery link.
              </li>
              <li>
                Choose a listed backup or import a downloaded <code>.wcb</code> file, then enter the
                recovery code.
              </li>
              <li>
                Verify and preview the counts, type RESTORE, then sign in with the restored owner
                account.
              </li>
            </ol>
            <p className="emp-help">
              Downloaded backups stay encrypted. Keep them and the recovery code in separate, safe
              places.
            </p>
          </section>
        </>
      ) : (
        <LoadState {...state} />
      )}
      {data && dialog.mode === 'enable' && (
        <Enable csrf={data.csrf} close={close} done={finished} />
      )}
      {data && dialog.mode === 'create' && (
        <Create csrf={data.csrf} close={close} done={finished} />
      )}
      {data && dialog.mode === 'restore' && (
        <Restore
          csrf={data.csrf}
          archives={data.archives}
          initial={dialog.point}
          close={close}
          done={() => window.location.assign('/')}
        />
      )}
    </div>
  );
}
