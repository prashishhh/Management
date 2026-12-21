import { useState } from 'react';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';

const SIZE = 10;
import { archiveInfo, downloadPath, labels, matches, size } from '../model/backup';

export default function Archives({ archives, search, clear, restore }) {
  const [requested, setPage] = useState(1);
  const rows = archives.filter((row) => matches(row, search));
  const pages = Math.max(1, Math.ceil(rows.length / SIZE));
  const page = Math.min(requested, pages);
  const visible = rows.slice((page - 1) * SIZE, page * SIZE);
  if (!rows.length)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="inventory" />
        </span>
        <h3>{archives.length ? 'No matching backups' : 'No backups yet'}</h3>
        {archives.length ? (
          <button className="emp-link" onClick={clear}>
            Clear search
          </button>
        ) : (
          <p>Create a verified backup to see it here.</p>
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {rows.length} {rows.length === 1 ? 'restore point' : 'restore points'}
        </span>
        <span>Newest first · Nepal time</span>
      </div>
      <table className="emp-table backup-table">
        <thead>
          <tr>
            {['Created', 'Location', 'Size', 'Actions'].map((field) => (
              <th key={field}>{field}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => {
            const info = archiveInfo(row);
            return (
              <tr key={row.source + '/' + row.name}>
                <td>
                  {info.time}
                  <small>
                    {info.kind} · {row.name}
                  </small>
                </td>
                <td>{labels[row.source] || row.source}</td>
                <td>{size(row.bytes)}</td>
                <td>
                  <div className="emp-links backup-row-actions">
                    <a
                      className="emp-link"
                      href={downloadPath(row)}
                      download={row.name}
                      aria-label={'Download ' + row.name}
                    >
                      Download
                    </a>
                    <button
                      className="emp-secondary"
                      aria-label={'Restore ' + row.name}
                      onClick={() => restore(row)}
                    >
                      Restore
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Pages
        data={{ count: rows.length, previous: page > 1, next: page < pages }}
        page={page}
        setPage={setPage}
        size={SIZE}
      />
    </>
  );
}
