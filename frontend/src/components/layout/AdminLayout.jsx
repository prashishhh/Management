import '../../features/registers/registers.css';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, useLocation } from 'react-router-dom';
import { AdminIcon } from '../ui/AdminIcon';
import LoadState from '../ui/LoadState';
import RegisterSearch from '../../features/registers/components/RegisterSearch';
import Employees from '../../features/employees/Employees';
import Dashboard from '../../features/dashboard/Dashboard';
import Register from '../../features/registers/Register';
import { navigationFor } from '../../features/registers/navigation';
import useRecords from '../../hooks/useRecords';
import '../../styles/admin.css';
import wecanLogo from '../../assets/wecan-logo.svg';
import ChangePassword from '../../features/account/ChangePassword';
import '../../features/account/account.css';
import '../../styles/office.css';

export default function AdminLayout(props) {
  const { pathname } = useLocation();
  const items = navigationFor(props.user.role);
  const item = items.find((entry) => entry.path === pathname);
  if (!item) return <Navigate to="/" replace />;
  return (
    <Workspace
      key={pathname + ':' + props.user.id + ':' + props.user.role}
      {...props}
      item={item}
      items={items}
    />
  );
}

function Workspace({ user, onSignOut, item, items }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const overview = useRecords('dashboard/');
  useEffect(() => {
    function close(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const closeMenu = () => setOpen(false);
  const sidebar = (
    <>
      <div className="admin-logo-container">
        <NavLink className="admin-logo-text" to="/" onClick={closeMenu}>
          <img className="admin-logo-mark" src={wecanLogo} alt="" aria-hidden="true" />
          WeCan
        </NavLink>
      </div>
      <nav aria-label="Office navigation">
        {items.map((entry) => (
          <div key={entry.path}>
            {entry.group && <p className="admin-nav-group-title">{entry.group}</p>}
            <NavLink
              to={entry.path}
              end
              className={({ isActive }) => (isActive ? 'admin-nav-active' : undefined)}
              onClick={closeMenu}
            >
              <span className="admin-nav-link-content">
                <AdminIcon name={entry.icon} />
                <span>{entry.label}</span>
              </span>
              {entry.path === '/employee-leaves' && overview.data?.pending_leave > 0 && (
                <span className="admin-nav-badge">{overview.data.pending_leave}</span>
              )}
            </NavLink>
          </div>
        ))}
      </nav>
      <button
        className="admin-account"
        type="button"
        onClick={() => {
          closeMenu();
          setPasswordOpen(true);
        }}
      >
        <AdminIcon name="key" />
        <span>Change password</span>
      </button>
      <button
        className="admin-signout"
        onClick={() => onSignOut().catch((e) => setError(e.message))}
        type="button"
      >
        <AdminIcon name="logout" />
        <span>Sign out</span>
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
  const overviewPage = item.path === '/';
  const prompt = 'Search recent expenses';
  return (
    <main className="admin-portal emp-portal">
      <aside className="admin-sidebar">{sidebar}</aside>
      {open && <div aria-hidden="true" className="admin-drawer-overlay" onClick={closeMenu} />}
      <aside
        className={
          'admin-sidebar admin-sidebar-drawer' + (open ? ' admin-sidebar-drawer-open' : '')
        }
        inert={!open}
      >
        <button aria-label="Close menu" className="admin-drawer-close" onClick={closeMenu}>
          ×
        </button>
        {sidebar}
      </aside>
      <section className="admin-workspace">
        <header className="admin-topbar">
          <button aria-label="Open menu" className="admin-hamburger" onClick={() => setOpen(true)}>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          {!overviewPage ? (
            <RegisterSearch path={item.path} search={search} setSearch={setSearch} />
          ) : (
            <div className="admin-search-wrapper">
              <span className="admin-search-icon">
                <AdminIcon name="search" />
              </span>
              <input
                aria-label={prompt}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={prompt + '...'}
                type="search"
                value={search}
              />
            </div>
          )}
          <div className="admin-topbar-actions">
            <div className="admin-user">
              <div className="admin-user-mark">{user.username.slice(0, 1).toUpperCase()}</div>
              <div className="admin-user-info">
                <strong>{user.username}</strong>
                <small>{user.role === 'owner' ? 'Owner' : 'Staff'}</small>
              </div>
            </div>
          </div>
        </header>
        {!overviewPage ? (
          <Register
            path={item.path}
            owner={user.role === 'owner'}
            search={search}
            setSearch={setSearch}
            refreshOverview={overview.retry}
          />
        ) : overview.data ? (
          <Dashboard
            overview={overview.data}
            search={search}
            setSearch={setSearch}
            refreshOverview={overview.retry}
          />
        ) : (
          <LoadState {...overview} />
        )}
      </section>
      {passwordOpen && (
        <div className="emp account-layer">
          <ChangePassword close={() => setPasswordOpen(false)} />
        </div>
      )}
    </main>
  );
}
