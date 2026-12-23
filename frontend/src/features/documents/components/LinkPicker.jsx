import { useState, useEffect } from 'react';
import { Dialog, Field, Pages } from '../../registers/components/Controls';
import { readRegister } from '../../registers/api';
import { allowedLinks, collection, links, recordName } from '../model/document';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';

function Results({ kind, search, archived, select }) {
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page });
  if (search.trim()) params.set('search', search.trim());
  if (archived) params.set('archived', 'true');
  const state = useRecords(collection(kind) + '/?' + params, readRegister);
  if (!state.data) return <LoadState {...state} />;
  if (!state.data.count) return <p>No matching records.</p>;
  return (
    <>
      <div className="doc-results">
        {state.data.results.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => select({ id: row.id, kind, label: recordName(kind, row) })}
          >
            {recordName(kind, row)}
            <small>{row.party || row.vendor || row.department}</small>
          </button>
        ))}
      </div>
      <Pages data={state.data} page={page} setPage={setPage} />
    </>
  );
}
function PickerDialog({ kind, allowArchived, select, close }) {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [archived, setArchived] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 200);
    return () => clearTimeout(timer);
  }, [search]);
  return (
    <Dialog title={'Select ' + kind} close={close}>
      <div className="emp-body">
        <Field
          label={'Search ' + collection(kind)}
          type="search"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          value={search}
          autoFocus
          onChange={(e) => setSearch(e.target.value)}
        />
        {allowArchived && (
          <label className="emp-check">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />
            Search archived records
          </label>
        )}
        {search === term ? (
          <Results
            key={JSON.stringify([term, archived])}
            {...{ kind, archived, select }}
            search={term}
          />
        ) : (
          <p role="status">Searching…</p>
        )}
      </div>
    </Dialog>
  );
}
export default function LinkPicker({ value, onChange, owner, filter = false }) {
  const [open, setOpen] = useState(false);
  const kind = value?.kind || '';
  return (
    <div className="emp-wide doc-link">
      <Field label={filter ? 'Linked record' : 'Link to'}>
        <select value={kind} onChange={(e) => onChange({ kind: e.target.value })}>
          {(owner || filter) && (
            <option value="">{filter ? 'Any record' : 'Private · owner only'}</option>
          )}
          {allowedLinks(owner).map((name) => (
            <option key={name} value={name}>
              {links[name]}
            </option>
          ))}
        </select>
      </Field>
      {kind && (
        <div>
          <button className="emp-secondary" type="button" onClick={() => setOpen(true)}>
            {value?.id ? 'Change ' + kind : 'Select ' + kind}
          </button>
        </div>
      )}
      {value?.label && <strong className="emp-wide">{value.label}</strong>}
      {!filter && (
        <small className="emp-muted emp-wide">
          {['expense', 'letter'].includes(kind)
            ? 'Staff can view and download this file while the linked record is current.'
            : 'Only owners can access this file.'}{' '}
          The link cannot be changed after upload.
        </small>
      )}
      {open && (
        <PickerDialog
          kind={kind}
          allowArchived={owner && filter}
          select={(next) => {
            onChange(next);
            setOpen(false);
          }}
          close={() => setOpen(false)}
        />
      )}
    </div>
  );
}
