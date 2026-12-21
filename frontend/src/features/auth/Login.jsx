import { useRef, useState } from 'react';
import { signIn } from '../../api/session';
import wecanLogo from '../../assets/wecan-logo.svg';
import PasswordField from './PasswordField';
import './login.css';

export function BrandMark({ className = 'login-mark' }) {
  return <img className={className} src={wecanLogo} alt="" aria-hidden="true" />;
}

export function LoginLoading() {
  return (
    <main className="login" aria-busy="true">
      <div className="login-loading" role="status">
        <BrandMark />
        <span className="login-spinner" aria-hidden="true" /> Checking your session…
      </div>
    </main>
  );
}

function greeting(now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'Asia/Kathmandu',
    }).format(now),
  );
  return hour < 12 ? 'Good morning.' : hour < 17 ? 'Good afternoon.' : 'Good evening.';
}

const PREVIEW_ICONS = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  expenses: <><path d="M4 5h16M4 12h16M4 19h10" /></>,
  employees: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  leave: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  letters: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  documents: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" /><path d="M14 3v5h5" /></>,
  payroll: <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>,
  reports: <><path d="M5 20V10M12 20V4M19 20v-7" /></>,
  audit: <><path d="M12 3 5 6v6c0 4.5 3 8 7 9 4-1 7-4.5 7-9V6Z" /></>,
};

function PreviewIcon({ name }) {
  return (
    <svg
      className="lp-dot"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PREVIEW_ICONS[name]}
    </svg>
  );
}

function LoginPreview() {
  return (
    <aside className="login-right" aria-hidden="true">
      <div className="login-device">
        <div className="lp-side">
          <div className="lp-brand">
            <img className="lp-logo" src={wecanLogo} alt="" />
            <span>WeCan</span>
          </div>
          <div className="lp-nav">
            <div className="lp-nav-item is-active">
              <PreviewIcon name="overview" />
              <span>Overview</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="expenses" />
              <span>Expenses</span>
            </div>
            <div className="lp-nav-group">Office</div>
            <div className="lp-nav-item">
              <PreviewIcon name="employees" />
              <span>Employees</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="leave" />
              <span>Leave</span>
              <span className="lp-badge">2</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="letters" />
              <span>Letters</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="documents" />
              <span>Documents</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="payroll" />
              <span>Payroll</span>
            </div>
            <div className="lp-nav-group">General</div>
            <div className="lp-nav-item">
              <PreviewIcon name="reports" />
              <span>Reports</span>
            </div>
            <div className="lp-nav-item">
              <PreviewIcon name="audit" />
              <span>Audit log</span>
            </div>
          </div>
        </div>
        <div className="lp-main">
          <div className="lp-header">
            <div className="lp-title">
              <span className="lp-title-mark" />
              <span>Overview</span>
            </div>
            <span className="lp-cal">AD · BS</span>
          </div>
          <div className="lp-columns">
            <div className="lp-col">
              <div className="lp-col-head">
                <span className="lp-pill lp-pill-accent">Expenses</span>
                <span className="lp-col-meta">NPR</span>
              </div>
              <div className="lp-card">
                <div className="lp-card-title">Monthly spending</div>
                <div className="lp-chart-row">
                  <span style={{ height: '38%' }} />
                  <span style={{ height: '56%' }} />
                  <span style={{ height: '44%' }} />
                  <span style={{ height: '72%' }} />
                  <span style={{ height: '60%' }} />
                  <span className="is-hi" style={{ height: '88%' }} />
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag is-accent" />
                  <span>Receipts verified</span>
                </div>
              </div>
              <div className="lp-card">
                <div className="lp-card-title">Payment methods</div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag is-accent" />
                  <span className="lp-bar w-75 is-accent" />
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag" />
                  <span className="lp-bar w-60" />
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag" />
                  <span className="lp-bar w-45" />
                </div>
              </div>
              <div className="lp-card is-skeleton">
                <span className="lp-bar w-45" />
                <span className="lp-bar w-75" />
              </div>
            </div>
            <div className="lp-col">
              <div className="lp-col-head">
                <span className="lp-pill">Office</span>
                <span className="lp-col-meta">Active</span>
              </div>
              <div className="lp-card">
                <div className="lp-card-top">
                  <span className="lp-avatar">HR</span>
                  <div>
                    <div className="lp-card-title">Team directory</div>
                    <div className="lp-card-sub">Profiles &amp; records</div>
                  </div>
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag is-accent" />
                  <span className="lp-bar w-60" />
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag" />
                  <span className="lp-bar w-45" />
                </div>
              </div>
              <div className="lp-card">
                <div className="lp-card-top">
                  <span className="lp-avatar is-dark">DC</span>
                  <div>
                    <div className="lp-card-title">Documents</div>
                    <div className="lp-card-sub">Private archive</div>
                  </div>
                </div>
                <div className="lp-line-row">
                  <span className="lp-mini-tag is-accent" />
                  <span>SHA-256 verified</span>
                </div>
              </div>
              <div className="lp-card is-skeleton">
                <span className="lp-bar w-60" />
                <span className="lp-bar w-35" />
              </div>
            </div>
            <div className="lp-col is-ghost">
              <div className="lp-col-head">
                <span className="lp-pill">Letters</span>
              </div>
              <div className="lp-card is-skeleton">
                <span className="lp-bar w-75" />
                <span className="lp-bar w-45" />
                <span className="lp-bar w-60" />
              </div>
              <div className="lp-card is-skeleton">
                <span className="lp-bar w-60" />
                <span className="lp-bar w-35" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="login-preview-fade" />
    </aside>
  );
}

export default function Login({ onSignIn }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const pending = useRef(false);
  const alert = useRef(null);

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const { username, password } = form.elements;
    if (!username.value.trim()) {
      setError('Enter your username.');
      username.focus();
      return;
    }
    pending.current = true;
    setVisible(false);
    setBusy(true);
    setError('');
    try {
      const user = await signIn(username.value.trim(), password.value);
      password.value = '';
      onSignIn(user);
    } catch (err) {
      setError(
        err instanceof TypeError || err instanceof SyntaxError
          ? 'Unable to connect to the office service. Check your connection and try again.'
          : err.message,
      );
      requestAnimationFrame(() => alert.current?.focus());
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="login login-split">
      <div className="login-left">
        <section className="login-panel" aria-labelledby="login-title">
          <header>
            <BrandMark />
            <h1 id="login-title">Welcome back</h1>
            <p>{greeting()} Sign in to your office account.</p>
          </header>
          <form
            method="post"
            aria-labelledby="login-title"
            aria-busy={busy}
            onSubmit={submit}
            onInput={() => error && setError('')}
          >
            <div>
              <label htmlFor="username">Username</label>
              <input
                id="username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={150}
                required
                readOnly={busy}
              />
            </div>
            <PasswordField visible={visible} setVisible={setVisible} busy={busy} />
            {error && (
              <p ref={alert} tabIndex={-1} role="alert" className="login-error">
                {error}
              </p>
            )}
            <button type="submit" className="login-submit" disabled={busy}>
              {busy && <span className="login-spinner" aria-hidden="true" />}
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <p className="login-help">
            Forgot your password? Ask the office owner to reset it. Owners can recover access from a
            verified backup.
          </p>
        </section>
        <footer className="login-left-foot">
          <strong>WeCan Management</strong>
          <p className="login-foot">Runs on this Mac · Records stay in your office</p>
        </footer>
      </div>
      <LoginPreview />
    </main>
  );
}
