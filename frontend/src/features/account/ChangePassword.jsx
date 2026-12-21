import { useState } from 'react';
import { changePassword } from '../../api/session';
import { Dialog, Failure } from '../registers/components/Controls';

/** Change the signed-in user's own password. */
export default function ChangePassword({ close }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const { current, next, confirm } = event.currentTarget.elements;
    if (next.value !== confirm.value) return setError('The two new passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await changePassword(current.value, next.value);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <Dialog small title="Password changed" close={close}>
        <div className="emp-body">
          <p>Your new password is ready. Use it the next time you sign in.</p>
          <p className="emp-help">
            For safety, any other browser or device signed in to your account has been signed out.
          </p>
        </div>
        <footer className="emp-actions">
          <button className="emp-primary" onClick={close}>
            Done
          </button>
        </footer>
      </Dialog>
    );

  const type = visible ? 'text' : 'password';
  return (
    <Dialog small title="Change password" busy={busy} close={close}>
      <form className="account-password" onSubmit={submit} onInput={() => error && setError('')}>
        <div className="emp-body">
          <label>
            <span>Current password</span>
            <input
              name="current"
              type={type}
              autoComplete="current-password"
              maxLength={4096}
              required
              readOnly={busy}
            />
          </label>
          <label>
            <span>New password</span>
            <input
              name="next"
              type={type}
              autoComplete="new-password"
              maxLength={4096}
              required
              readOnly={busy}
            />
          </label>
          <label>
            <span>Confirm new password</span>
            <input
              name="confirm"
              type={type}
              autoComplete="new-password"
              maxLength={4096}
              required
              readOnly={busy}
            />
          </label>
          <label className="account-show">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            Show passwords
          </label>
          <p className="emp-help">
            Use at least 8 characters that are not easy to guess. Other devices signed in to your
            account will be signed out.
          </p>
          <Failure message={error} />
        </div>
        <footer className="emp-actions">
          <button type="button" className="emp-secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button type="submit" className="emp-primary" disabled={busy}>
            {busy ? 'Changing…' : 'Change password'}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
