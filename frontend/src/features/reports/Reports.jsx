import { useState } from 'react';
import useRecords from '../../hooks/useRecords';
import LoadState from '../../components/ui/LoadState';
import { Failure, useAction } from '../registers/components/Controls';
import { readRegister } from '../registers/api';
import { reportPath } from './model/report';
import { requestReport, exportReport } from './api';
import Analytics from './views/Analytics';
import DateRange from './components/DateRange';
import './reports.css';
export default function Reports({ owner, ...props }) {
  return owner ? <Workspace {...props} /> : null;
}
function Workspace({ search, setSearch }) {
  const initial = useRecords(reportPath(), readRegister);
  const [period, setPeriod] = useState({ calendar: 'AD' });
  const [data, setData] = useState();
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();
  const report = data || initial.data;
  function apply(next, result) {
    run(async () => {
      setPeriod(next);
      setData(result);
      setOpen(false);
    });
  }
  return (
    <div className="admin-dashboard emp reports">
      <div className="admin-dashboard-heading">
        <h1>Reports &amp; analytics</h1>
        <div className="emp-links">
          {['pdf', 'xlsx'].map((type) => (
            <button
              key={type}
              disabled={!report || busy}
              className={type === 'pdf' ? 'emp-secondary' : 'emp-primary'}
              onClick={() => run(() => exportReport(report, type))}
            >
              {type === 'pdf' ? 'Export PDF' : 'Export Excel'}
            </button>
          ))}
        </div>
      </div>
      {report ? (
        <>
          <section className="admin-panel report-toolbar">
            <div>
              <strong>
                {period.from ? 'Custom range' : 'Month to date'} · {report.calendar}
              </strong>
              <p>
                {report.from} – {report.to} AD · Inclusive
              </p>
            </div>
            <div className="emp-links">
              <button
                className="emp-link"
                disabled={busy}
                onClick={() => run(async () => setData(await requestReport(period)))}
              >
                Refresh
              </button>
              <button className="emp-secondary" disabled={busy} onClick={() => setOpen(true)}>
                Date range
              </button>
            </div>
          </section>
          <Failure message={error} />
          <Analytics {...{ report, search, setSearch }} />
          <p className="emp-help">
            Current statuses only. Archived records are excluded. Payroll and expenses may overlap
            and should be reviewed separately.
          </p>
        </>
      ) : (
        <LoadState {...initial} />
      )}
      {open && <DateRange period={period} close={() => setOpen(false)} apply={apply} />}
    </div>
  );
}
