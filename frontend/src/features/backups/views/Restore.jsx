import { useState } from 'react';
import { Dialog, Failure, useAction } from '../../registers/components/Controls';
import { recoveryAction } from '../api';
import {
  archiveInfo,
  dateTime,
  kindLabel,
  labels,
  previewRows,
  restoreFields,
  selection,
  settingRows,
  size,
} from '../model/backup';
import { useNavigationWarning } from './Enable';

const IMPORT = '';

function pointKey(point) {
  return point ? point.source + '/' + point.name : IMPORT;
}

function Preview({ verified }) {
  const { manifest } = verified;
  const rows = previewRows(manifest.counts);
  const settings = settingRows(manifest.settings);
  return (
    <section className="backup-preview" aria-label="Backup preview">
      <div className="backup-preview-head">
        <span className="emp-status active">Verified</span>
        <div>
          <strong>{dateTime(manifest.created)}</strong>
          <small>
            {kindLabel(manifest.kind)} backup · Fingerprint {manifest.fingerprint.slice(0, 12)}
          </small>
        </div>
      </div>
      <dl className="backup-counts">
        {rows.map((row) => (
          <div key={row.table}>
            <dt>{row.label}</dt>
            <dd>{row.count.toLocaleString('en-US')}</dd>
          </div>
        ))}
      </dl>
      {settings.length > 0 && (
        <details>
          <summary>Saved office settings</summary>
          <dl className="backup-settings">
            {settings.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}

/**
 * Two-step restore: verify and preview first, then confirm with RESTORE.
 * `setup` is the one-time recovery token used when the office database is unavailable.
 */
export default function Restore({ csrf, archives, initial, setup = '', close, done }) {
  const { busy, error, run } = useAction();
  const [key, setKey] = useState(pointKey(initial));
  const [file, setFile] = useState(null);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState(null);
  const [confirm, setConfirm] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [result, setResult] = useState(null);
  const point = archives.find((row) => pointKey(row) === key);
  useNavigationWarning(busy || Boolean(verified && !result));

  function reset() {
    setVerified(null);
    setConfirm('');
    setUnderstood(false);
  }
  function verify(event) {
    event.preventDefault();
    run(async () => {
      reset();
      const chosen = selection(point, file, code);
      const manifest = await recoveryAction(csrf, 'verify', chosen, setup);
      setVerified({ manifest, selection: chosen });
    });
  }
  function restore(event) {
    event.preventDefault();
    run(async () => {
      if (!understood) throw Error('Confirm that you understand the restore replaces all records.');
      setResult(await recoveryAction(csrf, 'restore', restoreFields(verified, confirm), setup));
    });
  }

  if (result)
    return (
      <Dialog small title="Office restored" busy={false} close={done}>
        <div className="emp-body">
          <p>
            The selected backup is now live. Everyone has been signed out. Sign in with the owner
            credentials from the restored backup.
          </p>
          {result.previous && (
            <p className="emp-help">
              The replaced data folder was kept on this Mac as <code>{result.previous}</code>.
            </p>
          )}
          <p className="emp-help">Check the records, then create a fresh backup.</p>
        </div>
        <footer className="emp-actions">
          <button className="emp-primary" onClick={done}>
            Continue to sign in
          </button>
        </footer>
      </Dialog>
    );

  const info = point && archiveInfo(point);
  return (
    <Dialog title="Restore office records" busy={busy} close={close}>
      <form onSubmit={verified ? restore : verify}>
        <fieldset className="emp-body emp-grid" disabled={busy}>
          <label className="emp-wide">
            <span>Restore point</span>
            <select
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                reset();
              }}
            >
              {archives.map((row) => {
                const meta = archiveInfo(row);
                return (
                  <option key={pointKey(row)} value={pointKey(row)}>
                    {meta.time} · {meta.kind} · {labels[row.source] || row.source}
                  </option>
                );
              })}
              <option value={IMPORT}>Import a .wcb file…</option>
            </select>
          </label>
          {point ? (
            <p className="emp-help emp-wide">
              {info.kind} backup on {labels[point.source] || point.source} · {size(point.bytes)}
            </p>
          ) : (
            <label className="emp-wide">
              <span>Encrypted backup file</span>
              <input
                type="file"
                accept=".wcb"
                onChange={(e) => {
                  setFile(e.target.files[0] || null);
                  reset();
                }}
              />
            </label>
          )}
          <label className="emp-wide">
            <span>Recovery code</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                reset();
              }}
              placeholder="The code shown when backups were enabled"
            />
          </label>
          {verified && (
            <div className="emp-wide">
              <Preview verified={verified} />
              <div className="backup-danger" role="note">
                <strong>This replaces everything currently in the office.</strong>
                <p>
                  All current records, attachments and settings are replaced by this backup and
                  everyone is signed out. Changes made after {dateTime(verified.manifest.created)}{' '}
                  will no longer appear. The current data folder is kept on this Mac.
                </p>
              </div>
              <label className="emp-check backup-ack">
                <input
                  type="checkbox"
                  checked={understood}
                  onChange={(e) => setUnderstood(e.target.checked)}
                />
                I understand and want to replace the current office records
              </label>
              <label>
                <span>Type RESTORE to confirm</span>
                <input
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="characters"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            </div>
          )}
          <Failure message={error} />
        </fieldset>
        <footer className="emp-actions">
          <button type="button" className="emp-secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          {verified ? (
            <button className="emp-danger" disabled={busy || !understood || confirm !== 'RESTORE'}>
              {busy ? 'Restoring…' : 'Restore this backup'}
            </button>
          ) : (
            <button className="emp-primary" disabled={busy}>
              {busy ? 'Verifying…' : 'Verify and preview'}
            </button>
          )}
        </footer>
      </form>
    </Dialog>
  );
}
