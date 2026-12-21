import { useState } from 'react';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import LoadState from '../../../components/ui/LoadState';
import useRecords from '../../../hooks/useRecords';
import { Pages } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { documentPath, linkLabel, uploadedOn } from '../model/document';
export default function Register({ options, view, clear, filtered }) {
  const [page, setPage] = useState(1);
  const state = useRecords(documentPath({ ...options, page }), readRegister);
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="audit" />
        </span>
        <h3>
          {filtered
            ? 'No matching documents'
            : options.archived
              ? 'No archived documents'
              : 'No documents yet'}
        </h3>
        {filtered ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !options.archived && (
            <p>
              {options.owner
                ? 'Upload a file or add an attachment from a register.'
                : 'Attach a file to an expense or letter to get started.'}
            </p>
          )
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {data.count} {data.count === 1 ? 'document' : 'documents'}
        </span>
        <span>Newest first</span>
      </div>
      <table className="emp-table doc-table">
        <thead>
          <tr>
            {['Document', 'Category', 'Linked to', 'Uploaded', 'Action'].map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => {
            const ext = row.filename.split('.').pop().toUpperCase();
            return (
              <tr key={row.id} onClick={() => view(row)}>
                <td>
                  <button className="emp-person">
                    <span className={'doc-kind ' + ext}>{ext === 'JPEG' ? 'JPG' : ext}</span>
                    <span>
                      {row.title}
                      <small>{row.filename}</small>
                    </span>
                  </button>
                </td>
                <td>{row.category}</td>
                <td>{linkLabel(row)}</td>
                <td>{uploadedOn(row.created_at)}</td>
                <td className="emp-state">
                  <button
                    className="emp-link"
                    aria-label={(options.archived ? 'Details for ' : 'Preview ') + row.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      view(row, options.archived ? 'Details' : 'Preview');
                    }}
                  >
                    {options.archived ? 'Details' : 'Preview'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Pages {...{ data, page, setPage }} />
    </>
  );
}
