import { useState } from 'react';
import { Dialog, Failure, Field, Pages, useAction } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { dateTime, humanize, resourceLabel } from '../model/event';
import { issues, groupIssues } from '../model/integrity';
function countLabel(count, noun) {
  return count + ' ' + noun + (count === 1 ? '' : 's');
}

function Findings({ items, history }) {
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState('');
  const selected = kind ? items.filter((item) => item.issue === kind) : items;
  const size = 10;
  return (
    <>
      <Field label="Issue type">
        <select
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All issues ({items.length})</option>
          {groupIssues(items).map(([key, count]) => (
            <option value={key} key={key}>
              {issues[key] || humanize(key)} ({count})
            </option>
          ))}
        </select>
      </Field>
      <div className="emp-related">
        {selected.slice((page - 1) * size, page * size).map((item, index) => (
          <article key={index}>
            <div>
              <strong>{issues[item.issue] || humanize(item.issue)}</strong>
              {item.resource && <small>{resourceLabel(item.resource, item.id)}</small>}
              {item.name && <small>{item.name}</small>}
              {item.fields?.length > 0 && <p>{item.fields.map(humanize).join(', ')}</p>}
            </div>
            {item.resource && item.id != null && (
              <button className="emp-link" onClick={() => history(item.resource, item.id)}>
                View history
              </button>
            )}
          </article>
        ))}
      </div>
      <Pages
        data={{ previous: page > 1, next: page * size < selected.length, count: selected.length }}
        page={page}
        setPage={setPage}
      />
    </>
  );
}
export default function Integrity({ result, setResult, history, close }) {
  const { busy, error, run } = useAction();
  function inspect() {
    run(async () => {
      setResult(null);
      setResult(await readRegister('audit/integrity/'));
    });
  }
  return (
    <Dialog title="Integrity check" busy={busy} close={close}>
      <div className="emp-body">
        <p className="audit-description">
          Check the database, linked records, available snapshots and stored files, including
          archived attachments. This read-only scan covers the entire office regardless of filters.
        </p>
        <p className="emp-muted">
          A scan cannot prove authenticity or replace backups. Large archives may take time.
        </p>
        <Failure message={error} />
        {busy && <p role="status">Checking office data…</p>}
        {result && (
          <>
            <div className="audit-heading" role="status">
              <h3>{result.status === 'ok' ? 'No issues found' : 'Review needed'}</h3>
              <div>
                {countLabel(result.records_checked, 'record')} ·{' '}
                {countLabel(result.files_checked, 'file')} ·{' '}
                {countLabel(result.issues.length, 'issue')}
              </div>
              <small>Checked {dateTime(result.checked_at)} NPT</small>
            </div>
            {result.issues.length > 0 && (
              <>
                <p>
                  Review the affected records before making changes. Preserve unlinked files and
                  check your backups.
                </p>
                <Findings items={result.issues} history={history} />
              </>
            )}
          </>
        )}
      </div>
      <footer className="emp-actions">
        <button className="emp-secondary" disabled={busy} onClick={close}>
          Done
        </button>
        <button className="emp-primary" disabled={busy} onClick={inspect}>
          {busy ? 'Checking…' : result ? 'Run again' : 'Run check'}
        </button>
      </footer>
    </Dialog>
  );
}
