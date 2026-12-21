import { readRegister } from './api.js';

// Keep only the fields the owner needs to identify an employee and verify employment dates.
export async function loadEmployees(path, signal, read = readRegister) {
  const lists = await Promise.all(
    [false, true].map(async (archived) => {
      const rows = [];
      for (let page = 1; ; page++) {
        const result = await read(path + '?archived=' + archived + '&page=' + page, signal);
        for (const {
          id,
          full_name,
          employee_code,
          department,
          designation,
          active,
          joined_on,
          left_on,
          archived_at,
        } of result.results) {
          rows.push([
            id,
            {
              id,
              full_name,
              employee_code,
              department,
              designation,
              active,
              joined_on,
              left_on,
              archived_at,
            },
          ]);
        }
        if (!result.next) return rows;
      }
    }),
  );
  return new Map(lists.flat());
}
export function matchEmployees(employees, term, archived) {
  const query = term.trim().toLowerCase();
  const parts = query.split(/\s+/);
  const code = /^emp-0*(\d+)$/.exec(query);
  return Array.from(employees.values()).filter((row) => {
    if (Boolean(row.archived_at) !== archived) return false;
    if (code) return String(row.id) === code[1];
    const text = [row.full_name, row.employee_code, row.department, row.designation]
      .join(' ')
      .toLowerCase();
    return parts.every((part) => text.includes(part));
  });
}
