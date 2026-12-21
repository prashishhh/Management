import { useState } from 'react';
import { signIn } from '../../api/session';
import { recoveryAction } from '../backups/api';
import PasswordField from './PasswordField';

/** First run only: create the single owner account with the one-time setup token. */
export default function OwnerSetup({ csrf, token }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const { username, password, confirm } = event.currentTarget.elements;
    const name = username.value.trim();
    if (!name) return setError('Choose a username for the owner.');
    if (password.value !== confirm.value) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      await recoveryAction(csrf, 'bootstrap', { username: name, password: password.value }, token);
      await signIn(name, password.value);
      window.location.assign('/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <form className="owner-setup" aria-label="Create owner account" onSubmit={submit}>
      <div>
        <label htmlFor="username">Owner username</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={150}
          required
          readOnly={busy}
        />
      </div>
      <PasswordField visible={visible} setVisible={setVisible} busy={busy} newPassword />
      <div>
        <label htmlFor="confirm">Confirm password</label>
        <input
          id="confirm"
          name="confirm"
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          maxLength={4096}
          required
          readOnly={busy}
        />
      </div>
      <p className="login-help owner-setup-help">
        Use at least 8 characters that are not easy to guess. Only the owner can manage payroll,
        reports, staff accounts and backups.
      </p>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="login-submit" disabled={busy}>
        {busy && <span className="login-spinner" aria-hidden="true" />}
        {busy ? 'Creating account…' : 'Create owner account'}
      </button>
    </form>
  );
}
