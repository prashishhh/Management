import { useEffect, useState } from 'react';

export default function PasswordField({ visible, setVisible, busy, newPassword = false }) {
  const [capsLock, setCapsLock] = useState(false);

  useEffect(() => {
    const hide = () => setVisible(false);
    window.addEventListener('blur', hide);
    return () => window.removeEventListener('blur', hide);
  }, [setVisible]);

  function checkCaps(event) {
    setCapsLock(event.getModifierState('CapsLock'));
  }

  return (
    <div>
      <label htmlFor="password">Password</label>
      <div className="login-password">
        <input
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          readOnly={busy}
          maxLength={4096}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCapsLock(false)}
        />
        <button
          type="button"
          className="login-visibility"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-controls="password"
          disabled={busy}
          onClick={() => setVisible(!visible)}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12q10-15 20 0-10 15-20 0Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3 21 21" />}
          </svg>
        </button>
      </div>
      {capsLock && <p role="status" className="login-caps">Caps Lock is on.</p>}
    </div>
  );
}
