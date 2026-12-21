import { Avatar, Status } from '../components/Controls';
import { useEffect, useState } from 'react';
import useRecords from '../../../hooks/useRecords';
import LoadState from '../../../components/ui/LoadState';
import { AdminIcon } from '../../../components/ui/AdminIcon';
import { Field, Pages } from '../../registers/components/Controls';
import { directoryPath, displayDate } from '../model/profile';
import { Choices } from './EmployeeForm';

export function DirectoryFilters({ owner, filters, update, clear, choices }) {
  const [expanded, setExpanded] = useState(false);
  const count = ['department', 'designation', 'from', 'to'].filter((key) => filters[key]).length;
  const statuses = owner
    ? ['All', 'Active', 'Inactive', 'Archived']
    : ['All', 'Active', 'Inactive'];
  return (
    <>
      <div className="emp-toolbar">
        <div className="emp-segments" role="group" aria-label="Employee status">
          {statuses.map((label) => (
            <button
              key={label}
              aria-pressed={filters.status === label.toLowerCase()}
              onClick={() => update({ status: label.toLowerCase() })}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="emp-secondary"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <AdminIcon name="filter" />
          Filters{count > 0 && ' (' + count + ')'}
        </button>
      </div>
      {expanded && (
        <div className="emp-filters">
          <Choices choices={choices} prefix="filter" />
          <Field
            label="Department"
            list="filter-departments"
            placeholder="Any department"
            value={filters.department || ''}
            onChange={(e) => update({ department: e.target.value })}
          />
          <Field
            label="Position"
            list="filter-positions"
            placeholder="Any position"
            value={filters.designation || ''}
            onChange={(e) => update({ designation: e.target.value })}
          />
          {owner && (
            <>
              <Field
                label="Joined from"
                type="date"
                value={filters.from || ''}
                onChange={(e) => update({ from: e.target.value })}
              />
              <Field
                label="Joined through"
                type="date"
                value={filters.to || ''}
                onChange={(e) => update({ to: e.target.value })}
              />
            </>
          )}
          <button className="emp-link" onClick={clear}>
            Reset filters
          </button>
        </div>
      )}
    </>
  );
}

export function Directory({ owner, filters, search, select, clear }) {
  const [page, setPage] = useState(1);
  const [path, setPath] = useState('');
  const target = directoryPath(search, filters, owner, page);
  useEffect(() => {
    const timer = setTimeout(() => setPath(target), 230);
    return () => clearTimeout(timer);
  }, [target]);
  if (filters.from && filters.to && filters.from > filters.to)
    return (
      <p role="alert" className="emp-error">
        Choose a start date on or before the end date.
      </p>
    );
  if (!path || target !== path)
    return (
      <div role="status" className="emp-wait">
        Finding employees…
      </div>
    );
  return <DirectoryResults {...{ owner, path, page, setPage, select, clear, filters, search }} />;
}

function DirectoryResults({ owner, path, page, setPage, select, clear, filters, search }) {
  const state = useRecords(path);
  if (!state.data) return <LoadState {...state} />;
  const { count, results } = state.data;
  const filtered =
    Boolean(search.trim()) ||
    filters.status !== 'all' ||
    Object.keys(filters).some((key) => key !== 'status' && filters[key]);
  if (!count)
    return (
      <div className="emp-empty">
        <span className="emp-illustration">
          <AdminIcon name="dealers" />
        </span>
        <h3>{filtered ? 'No matching employees' : 'No employees yet'}</h3>
        <p>
          {filtered
            ? 'Try another name, employee code, department or position.'
            : owner
              ? 'Add your first employee to start the directory.'
              : 'Employee profiles will appear here.'}
        </p>
        {filtered && (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        )}
      </div>
    );
  return (
    <>
      <div className="emp-caption">
        <span role="status">
          {count} {count === 1 ? 'employee' : 'employees'}
        </span>
        {filtered && (
          <button className="emp-link" onClick={clear}>
            Clear search and filters
          </button>
        )}
      </div>
      <table className="emp-table">
        <thead>
          <tr>
            <th>Employee</th>
            <th>Department</th>
            <th>Position</th>
            {owner && <th>Joined</th>}
            <th>Status</th>
            <th aria-label="View profile" />
          </tr>
        </thead>
        <tbody>
          {results.map((person) => (
            <tr key={person.id} onClick={() => select(person)}>
              <td>
                <button className="emp-person" aria-label={'View ' + person.full_name}>
                  <Avatar person={person} />
                  <span>
                    {person.full_name}
                    <small>{person.employee_code}</small>
                  </span>
                </button>
              </td>
              <td>{person.department}</td>
              <td>{person.designation}</td>
              {owner && <td>{displayDate(person.joined_on)}</td>}
              <td className="emp-state">
                <Status person={person} />
              </td>
              <td className="emp-chevron" aria-hidden="true">
                ›
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pages {...{ data: state.data, page, setPage }} />
    </>
  );
}
