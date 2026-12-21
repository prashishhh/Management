import { useEffect, useState } from 'react';
import { fileBlob } from '../api';
import { Failure } from '../../registers/components/Controls';
function RenderPage({ id, page }) {
  const [src, setSrc] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let url;
    fileBlob(id, page, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob);
          setSrc(url);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, page]);
  if (error) return <Failure message={error} />;
  return src ? (
    <img
      alt={'Document page ' + page}
      className="doc-preview"
      src={src}
      onError={() => setError('Unable to display this preview.')}
    />
  ) : (
    <p role="status">Loading preview…</p>
  );
}
export default function Preview({ record }) {
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  return (
    <>
      {/\.pdf$/i.test(record.filename) && (
        <form
          className="doc-paging"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(Number(e.currentTarget.elements.page.value));
            retry((n) => n + 1);
          }}
        >
          <button
            type="button"
            disabled={page === 1}
            className="emp-secondary"
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <input
            aria-label="PDF page"
            key={page}
            name="page"
            type="number"
            min="1"
            max="100000"
            required
            defaultValue={page}
          />
          <button className="emp-link">Go</button>
          <button
            type="button"
            className="emp-secondary"
            disabled={page === 100000}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </form>
      )}
      <RenderPage key={page + '-' + attempt} id={record.id} page={page} />
    </>
  );
}
