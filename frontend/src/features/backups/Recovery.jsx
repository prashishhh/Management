import { useEffect, useState } from 'react';
import { listArchives, recoveryMode } from './api';
import { describeMode, setupToken } from './model/backup';
import Restore from './views/Restore';
import OwnerSetup from '../auth/OwnerSetup';
import { BrandMark } from '../auth/Login';
import '../registers/registers.css';
import '../auth/login.css';
import './backups.css';

/** Read the one-time recovery token from the URL fragment, then remove it from history. */
function takeToken() {
  const token = setupToken(window.location.hash);
  if (token) window.history.replaceState(null, '', window.location.pathname);
  return token;
}

/**
 * Shown instead of the sign-in page when the office database, secret or owner is unavailable.
 * Restore needs the one-time link from the app because nobody can sign in.
 */
export default function Recovery({ info: initial }) {
  const [token, setToken] = useState(takeToken);
  const [info, setInfo] = useState(initial);
  const [archives, setArchives] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const setup = info.mode === 'no_owner';
  const [title, note] = describeMode(info.mode);
  useEffect(() => {
    // A fresh recovery link may be pasted into an already open tab.
    const update = () => {
      const next = takeToken();
      if (next) setToken(next);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    if (!token) return;
    listArchives(info.csrf, token)
      .then(setArchives)
      .catch((err) => setError(err.message));
  }, [token, info.csrf]);
  async function check() {
    setError('');
    try {
      const next = await recoveryMode();
      if (next.mode === 'ok') window.location.assign('/');
      else setInfo(next);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <main className="login recovery">
      <section className="login-panel recovery-panel" aria-labelledby="recovery-title">
        <header>
          {setup ? (
            <BrandMark />
          ) : (
            <span className="recovery-badge" aria-hidden="true">
              !
            </span>
          )}
          <h1 id="recovery-title">{title}</h1>
          <p>{note}</p>
        </header>
        {token && setup && !restoring ? (
          <>
            <OwnerSetup csrf={info.csrf} token={token} />
            <button className="recovery-check" onClick={() => setRestoring(true)}>
              Restore an existing office instead
            </button>
          </>
        ) : token ? (
          <div className="recovery-body">
            {archives ? (
              <p>
                {archives.length
                  ? archives.length +
                    (archives.length === 1 ? ' backup is' : ' backups are') +
                    ' available on this Mac and its connected drives.'
                  : 'No backups were found on this Mac. You can import a downloaded .wcb file.'}
              </p>
            ) : (
              !error && <p role="status">Looking for backups…</p>
            )}
            <button className="login-submit" disabled={!archives} onClick={() => setOpen(true)}>
              Restore from a backup
            </button>
          </div>
        ) : (
          <ol className="recovery-steps">
            <li>
              {setup
                ? 'Open WeCan Management from Applications on this Mac.'
                : 'Quit and reopen WeCan Management on this Mac.'}
            </li>
            <li>
              It opens a one-time {setup ? 'setup' : 'recovery'} link in your browser. The link
              expires after 15 minutes.
            </li>
            <li>
              {setup
                ? 'Create the owner account, then enable backups and save the recovery code.'
                : 'Have your recovery code ready. Choose a backup, verify it and restore.'}
            </li>
          </ol>
        )}
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        {!(token && setup && !restoring) && (
          <button className="recovery-check" onClick={check}>
            Check again
          </button>
        )}
        {!setup && <p className="recovery-foot">Status · {info.mode.replaceAll('_', ' ')}</p>}
      </section>
      {open && archives && (
        <div className="emp">
          <Restore
            csrf={info.csrf}
            setup={token}
            archives={archives}
            initial={archives[0] || null}
            close={() => setOpen(false)}
            done={() => window.location.assign('/')}
          />
        </div>
      )}
    </main>
  );
}
