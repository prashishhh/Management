import { useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Pages } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { directions, registerPath } from '../model/letter';
export default function Register({ options, view, clear }) {
  const [page, setPage] = useState(1);
  const state = useRecords(registerPath({ ...options, page }), readRegister);
  if (!state.data) return <LoadState {...state} />;
  const data = state.data;
  const filtered =
    options.search.trim() || options.direction || Object.values(options.filters).some(Boolean);
  if (!data.count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="journal" />
        </span>
        <h3>
          {filtered
            ? 'No matching letters'
            : options.archived
              ? 'No archived letters'
              : 'No letters yet'}
        </h3>
        {filtered ? (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        ) : (
          !options.archived && <p>Register an incoming or outgoing letter to get started.</p>
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span>
          {data.count} {options.archived ? 'archived ' : ''}
          {data.count === 1 ? 'letter' : 'letters'}
        </span>
        <span>Newest first</span>
      </div>
      <table className="emp-table letter-table">
        <thead>
          <tr>
            {[
              'Subject',
              'Direction',
              'Sender / recipient',
              'Letter date',
              'Status',
              'Attachments',
            ].map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.results.map((row) => (
            <tr key={row.id} onClick={() => view(row)}>
              <td>
                <button className="emp-person">
                  <span>
                    {row.subject}
                    <small>{row.reference}</small>
                  </span>
                </button>
              </td>
              <td>
                <span className={'letter-direction ' + row.direction}>
                  {row.direction === 'IN' ? '↙' : '↗'} {directions[row.direction]}
                </span>
              </td>
              <td>
                {row.party}
                {row.sender_reference && <small>{row.sender_reference}</small>}
              </td>
              <td>
                {row.date}
                <small>{row.date_bs} BS</small>
              </td>
              <td className="emp-state">
                <span
                  className={
                    'emp-status ' + (['Replied', 'Delivered'].includes(row.status) ? 'active' : '')
                  }
                >
                  {row.status}
                </span>
              </td>
              <td>
                <button
                  className="emp-link"
                  aria-label={'Attachments for ' + row.reference}
                  onClick={(e) => {
                    e.stopPropagation();
                    view(row, 'Attachments');
                  }}
                >
                  {row.attachment_count
                    ? row.attachment_count + ' file' + (row.attachment_count === 1 ? '' : 's')
                    : row.archived_at
                      ? 'None'
                      : 'Add file'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pages {...{ data, page, setPage }} />
    </>
  );
}
