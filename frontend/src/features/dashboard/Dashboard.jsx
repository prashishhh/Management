import { useState } from 'react';
import { Link } from 'react-router-dom';
import LoadState from '../../components/ui/LoadState';
import useRecords from '../../hooks/useRecords';
import {
  attentionItems,
  comparison,
  greeting,
  loadPeople,
  loadPeriod,
  topGroups,
  upcomingEvents,
} from './data';
import { formatMoney } from './Charts';
import { subtract } from '../expenses/model/expense';
import RecentExpenses from './RecentExpenses';
import { Calendar, CashFlow, Donut, GroupList, MiniBars, Team, Todo, Trend, Upcoming } from './Widgets';
import './dashboard.css';

function Card({ title, note, action, className = '', children }) {
  return (
    <article className={'admin-panel dash-card ' + className}>
      {(title || action) && (
        <header className="dash-card-head">
          <div>
            {title && <h2>{title}</h2>}
            {note && <p>{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </article>
  );
}

function Flow({ data: { income, current, series }, period }) {
  const net = subtract(income.total_npr, current.total_npr);
  return (
    <Card
      title="Income and expenses"
      note={'Last ' + period + ' months · Payroll is not included'}
      className="dash-flow"
      action={
        <Link className="emp-link" to="/income">
          Open income
        </Link>
      }
    >
      <dl className="dash-totals">
        <div>
          <dt>Income</dt>
          <dd>{formatMoney(income.total_npr)}</dd>
        </div>
        <div>
          <dt>Expenses</dt>
          <dd>{formatMoney(current.total_npr)}</dd>
        </div>
        <div>
          <dt>Net</dt>
          <dd className={net.startsWith('-') ? 'dash-minus' : 'dash-plus'}>{formatMoney(net)}</dd>
        </div>
      </dl>
      <CashFlow income={income.series} spent={series} />
    </Card>
  );
}

function Spending({ data, overview, period }) {
  const { current, previous, missing, series } = data;
  const categories = topGroups(current.categories, 4);
  const methods = topGroups(current.payment_methods, 4).map((row) => ({
    ...row,
    name: row.name.charAt(0).toUpperCase() + row.name.slice(1),
  }));
  return (
    <>
      <Card
        title="Spending"
        note={'By category · last ' + period + ' months'}
        className="dash-spending"
      >
        <Donut
          groups={categories}
          count={current.count}
          label={current.count === 1 ? 'Expense' : 'Expenses'}
        />
      </Card>
      <Card className="dash-stat">
        <small>Total spent</small>
        <div className="dash-stat-value">
          <strong>{formatMoney(current.total_npr)}</strong>
          <Trend {...comparison(current.total_npr, previous.total_npr)} />
        </div>
        <MiniBars series={series} />
      </Card>
      <Card className="dash-stat">
        <small>This month</small>
        <div className="dash-stat-value">
          <strong>{formatMoney(overview.month_npr)}</strong>
        </div>
        <dl className="dash-facts">
          <div>
            <dt>Entries this period</dt>
            <dd>{current.count}</dd>
          </div>
          <div>
            <dt>Missing receipts</dt>
            <dd className={missing.count ? 'dash-warn' : ''}>{missing.count}</dd>
          </div>
        </dl>
      </Card>
      <Card title="Payment methods" className="dash-methods">
        <GroupList
          groups={methods}
          total={current.total_npr}
          title="Spent this period"
          note={current.count + ' entries'}
        />
      </Card>
    </>
  );
}

export default function Dashboard({ overview, search, setSearch, refreshOverview }) {
  const owner = overview.pending_leave !== undefined;
  const [period, setPeriod] = useState(6);
  const state = useRecords(
    overview.date + '/' + period + (owner ? '/owner' : ''),
    loadPeriod,
  );
  const people = useRecords('people/' + (owner ? 'owner' : 'staff'), loadPeople);
  const names = Object.fromEntries((people.data?.employees || []).map((e) => [e.id, e.full_name]));
  const events = upcomingEvents(overview, people.data?.leave, names);
  const todo = owner ? attentionItems(overview, state.data?.missing.count) : [];
  const recent = state.data && (
    <RecentExpenses
      expenses={state.data.recent}
      today={overview.date}
      {...{ period, search, setSearch }}
    />
  );
  return (
    <div className="admin-dashboard emp overview dash">
      <div className="dash-heading">
        <div>
          <h1>Dashboard</h1>
          <p>
            {greeting()} · {overview.date} AD · {overview.date_bs} BS
          </p>
        </div>
        <div className="dash-controls">
          <button className="emp-link" onClick={refreshOverview}>
            Refresh
          </button>
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
          >
            {[3, 6, 12].map((n) => (
              <option key={n} value={n}>
                Last {n} months
              </option>
            ))}
          </select>
        </div>
      </div>
      {search.trim() && recent}
      <div className="dash-layout">
        <div className="dash-main">
          {state.data ? (
            <section className="dash-grid" aria-label="Income and expense summary">
              {state.data.income && <Flow data={state.data} period={period} />}
              <Spending data={state.data} overview={overview} period={period} />
              <Card title="Team" note="Active employees" className="dash-team-card">
                {people.data ? (
                  <Team employees={people.data.employees} total={overview.employees} />
                ) : (
                  <LoadState {...people} />
                )}
              </Card>
            </section>
          ) : (
            <LoadState {...state} />
          )}
          {!search.trim() && recent}
        </div>
        <aside className="dash-rail" aria-label="Schedule">
          <Card>
            <Calendar today={overview.date} events={events} />
            <h2 className="dash-rail-title">Upcoming</h2>
            {owner ? (
              <Upcoming events={events} today={overview.date} />
            ) : (
              <p className="dash-quiet">Payroll and leave schedules are visible to the owner.</p>
            )}
          </Card>
          {owner && (
            <Card title="To do">
              <Todo items={todo} />
            </Card>
          )}
          <Card title="Recent letters" className="dash-letters">
            {overview.recent_letters.length ? (
              <ul className="dash-plain">
                {overview.recent_letters.slice(0, 4).map((row) => (
                  <li key={row.id}>
                    <strong>{row.subject}</strong>
                    <small>
                      {row.reference} · {row.date}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dash-quiet">No letters yet.</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
