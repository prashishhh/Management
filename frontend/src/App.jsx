import { useEffect, useState } from 'react';
import AdminLayout from './components/layout/AdminLayout';
import { getSession, signOut } from './api/session';
import Login, { LoginLoading } from './features/auth/Login';
import Recovery from './features/backups/Recovery';
import { recoveryMode } from './features/backups/api';

/** A failed session check may mean the office data itself is unavailable. */
async function unavailableOffice() {
  try {
    const info = await recoveryMode();
    return info.mode === 'ok' ? null : info;
  } catch {
    return null;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(null);
  useEffect(() => {
    let active = true;
    getSession()
      .then((value) => {
        if (active) setUser(value);
      })
      .catch(async () => {
        const info = await unavailableOffice();
        if (active) setRecovery(info);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const refresh = () =>
      getSession()
        .then((value) => {
          if (active) setUser(value);
        })
        .catch(() => {});
    window.addEventListener('office-session-check', refresh);
    return () => {
      active = false;
      window.removeEventListener('office-session-check', refresh);
    };
  }, []);
  if (loading) return <LoginLoading />;
  if (recovery) return <Recovery info={recovery} />;
  if (!user) return <Login onSignIn={setUser} />;
  return (
    <AdminLayout
      user={user}
      onSignOut={async () => {
        await signOut();
        setUser(null);
      }}
    />
  );
}
