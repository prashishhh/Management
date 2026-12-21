export default function LoadState({ error, retry }) {
  if (error) return <section role="alert" className="admin-panel">
    <p>{error}</p><button type="button" onClick={retry}>Try again</button>
  </section>;
  return <section className="admin-dashboard-loading" role="status" aria-label="Loading records">
    <span /><span /><span /><span />
  </section>;
}
