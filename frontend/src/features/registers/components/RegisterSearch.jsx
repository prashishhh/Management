import { useEffect, useRef } from 'react';
import { AdminIcon } from '../../../components/ui/AdminIcon';

export default function RegisterSearch({ search, setSearch, path }) {
  const input = useRef(null);
  const prompt = {
    '/reports': 'Find report sections or categories',
    '/audit': 'Search actor, action, resource or reason',
    '/backups': 'Search backups by date, type or location',
    '/payroll': 'Search by employee name, reference or note',
    '/employee-leaves': 'Search by employee name or leave category',
    '/expenses': 'Search by title, code, vendor or category',
    '/income': 'Search by payer, code, reference or category',
    '/employees': 'Search by name, code, department or position',
    '/letters': 'Search references, subject, party or remarks',
    '/documents': 'Search title, filename, category or description',
  }[path];
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 760px)');
    const resize = () => {
      const compact = {
        '/reports': 'Find reports',
        '/documents': 'Search files',
        '/employee-leaves': 'Search leave',
      };
      input.current.placeholder = narrow.matches
        ? compact[path] || 'Search ' + path.slice(1)
        : prompt;
    };
    function shortcut(event) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        input.current.select();
        input.current.focus();
      }
    }
    resize();
    narrow.addEventListener('change', resize);
    window.addEventListener('keydown', shortcut);
    return () => {
      narrow.removeEventListener('change', resize);
      window.removeEventListener('keydown', shortcut);
    };
  }, [path, prompt]);
  return (
    <div className="admin-search-wrapper">
      <span className="admin-search-icon">
        <AdminIcon name="search" />
      </span>
      <input
        ref={input}
        type="search"
        aria-label={prompt}
        title={prompt}
        autoComplete="off"
        aria-keyshortcuts="Meta+k Control+k"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setSearch('');
        }}
      />
      {!search && (
        <kbd className="admin-search-shortcut" aria-hidden="true">
          {navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}
        </kbd>
      )}
    </div>
  );
}
