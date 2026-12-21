import { display, humanize, snapshot } from '../model/event';
export default function Snapshot({ event }) {
  const { rows, extra, hasBefore, hasAfter } = snapshot(event.changes, event.changed_fields);
  const changed = rows.filter((row) => row.changed);
  const other = rows.filter((row) => !row.changed);
  function fields(entries) {
    return (
      <div className="audit-data">
        {entries.map(({ field, before, after }) => (
          <div className="audit-field" key={field}>
            <strong>{humanize(field)}</strong>
            {hasBefore && (
              <div>
                <small>Before</small>
                {before}
              </div>
            )}
            {hasAfter && (
              <div>
                <small>{hasBefore ? 'After' : 'Recorded value'}</small>
                {after}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      {Object.keys(extra).length > 0 && (
        <dl className="emp-details emp-grid">
          {Object.entries(extra).map(([key, value]) => (
            <div key={key}>
              <dt>{humanize(key)}</dt>
              <dd>{display(value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {changed.length > 0 && (
        <>
          <h3>Changed fields ({changed.length})</h3>
          {fields(changed)}
        </>
      )}
      {other.length > 0 && (
        <details open={!changed.length}>
          <summary>Snapshot fields ({other.length})</summary>
          {fields(other)}
        </details>
      )}
      {!rows.length && !Object.keys(extra).length && (
        <p className="emp-muted">No field values were recorded for this event.</p>
      )}
    </>
  );
}
