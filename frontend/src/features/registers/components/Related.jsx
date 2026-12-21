import { useState } from 'react';
import LoadState from '../../../components/ui/LoadState';
import useRecords from '../../../hooks/useRecords';
import { Pages } from './Controls';

export default function Related({ path, empty, children }) {
  const [page, setPage] = useState(1);
  const state = useRecords(path + '&page=' + page);
  if (!state.data) return <LoadState {...state} />;
  if (!state.data.count) return <p className="emp-muted">{empty}</p>;
  return (
    <>
      <div className="emp-related">
        {state.data.results.map((row) => (
          <article key={row.id}>{children(row)}</article>
        ))}
      </div>
      <Pages data={state.data} page={page} setPage={setPage} />
    </>
  );
}
