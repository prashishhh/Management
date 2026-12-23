import { useEffect, useRef, useState } from 'react';
import { pageList } from '../pages.js';

export function Dialog({ title, close, children, busy, small = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={'emp-dialog' + (small ? ' emp-small' : '')}
      onCancel={(e) => {
        // Dismissing the Mac's file window also sends "cancel" from the file input.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button
          type="button"
          className="emp-close"
          disabled={busy}
          aria-label="Close"
          onClick={close}
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function Field({ label, children, wide, ...props }) {
  return (
    <label className={wide ? 'emp-wide' : ''}>
      <span>{label}</span>
      {children || <input {...props} />}
    </label>
  );
}

export function DateField({ name, label, record, optional = false, initialBS = false }) {
  const [bs, setBs] = useState(initialBS);
  const [value, setValue] = useState(record?.[name + (initialBS ? '_bs' : '')] || '');
  return (
    <div className="emp-date">
      <label>
        <span>{label}</span>
        <input
          required={!optional}
          type={bs ? 'text' : 'date'}
          value={value}
          placeholder="YYYY-MM-DD"
          pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}"
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <select
        aria-label={label + ' calendar'}
        value={bs ? 'BS' : 'AD'}
        onChange={(event) => {
          const next = event.target.value === 'BS';
          setBs(next);
          setValue(record?.[name + (next ? '_bs' : '')] || '');
        }}
      >
        <option>AD</option>
        <option>BS</option>
      </select>
      <input type="hidden" name={name} value={value && bs ? 'BS:' + value : value} />
    </div>
  );
}

export const PAGE_SIZE = 25;

export function Pages({ data, page, setPage, size = PAGE_SIZE }) {
  if (!data?.count) return null;
  const total = Math.max(1, Math.ceil(data.count / size));
  const first = (page - 1) * size + 1;
  const last = Math.min(data.count, page * size);
  return (
    <nav className="office-pages" aria-label="Pagination">
      <span>
        {total > 1 ? 'Page ' + page + ' · ' : ''}Showing {first}–{last} of {data.count}
      </span>
      {total > 1 && (
        <div>
          <button
            type="button"
            aria-label="Previous"
            disabled={!data.previous}
            onClick={() => setPage(page - 1)}
          >
            ‹
          </button>
          {pageList(page, total).map((n, i) =>
            n === null ? (
              <span key={'gap' + i} className="office-pages-gap">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                aria-label={'Go to page ' + n}
                aria-current={n === page ? 'page' : undefined}
                className={n === page ? 'office-page-current' : ''}
                onClick={() => n !== page && setPage(n)}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            aria-label="Next"
            disabled={!data.next}
            onClick={() => setPage(page + 1)}
          >
            ›
          </button>
        </div>
      )}
    </nav>
  );
}

export function Failure({ message }) {
  const ref = useRef(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  return message ? (
    <p className="emp-error" role="alert" ref={ref} tabIndex={-1}>
      {message}
    </p>
  ) : null;
}

export function Success({ message }) {
  return message ? (
    <p className="emp-success" role="status">
      <span aria-hidden="true">✓</span> {message}
    </p>
  ) : null;
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function run(task) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (err) {
      setError(err.message || 'Unable to complete this action.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function Actions({ close, busy, submit, danger = false }) {
  return (
    <footer className="emp-actions">
      <button className="emp-secondary" type="button" disabled={busy} onClick={close}>
        Cancel
      </button>
      <button className={danger ? 'emp-danger' : 'emp-primary'} disabled={busy} type="submit">
        {busy ? 'Saving…' : submit}
      </button>
    </footer>
  );
}

// Every window that stays open ends with this button.
export function Done({ close, busy }) {
  return (
    <button type="button" className="emp-primary" disabled={busy} onClick={close}>
      Done
    </button>
  );
}

export function Confirmation({ title, description, action, submit, close, danger }) {
  const { busy, error, run } = useAction();
  return (
    <Dialog small title={title} close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(action);
        }}
      >
        <div className="emp-body">
          <p>{description}</p>
          <Failure message={error} />
        </div>
        <Actions close={close} busy={busy} submit={submit} danger={danger} />
      </form>
    </Dialog>
  );
}
