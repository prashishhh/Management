import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateTime,
  eventPath,
  resourceLabel,
  snapshot,
} from '../src/features/activity/model/event.js';
import { groupIssues } from '../src/features/activity/model/integrity.js';

test('audit filters preserve supported values and omit unknown keys', () => {
  const url = eventPath({
    search: ' name & reason ',
    filters: {
      from: 'BS:2081-01-01',
      to: '',
      actor: 1,
      record_id: 4,
      resource: 'employees.leave',
      action: 'update',
      archived: true,
    },
    page: 3,
  });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(url.split('?')[1])), {
    search: 'name & reason',
    from: 'BS:2081-01-01',
    actor: '1',
    record_id: '4',
    resource: 'employees.leave',
    action: 'update',
    page: '3',
  });
});
test('activity time follows the office calendar and labels preserve record scope', () => {
  assert.match(dateTime('2024-02-01T18:30:00Z'), /2 Feb 2024/);
  assert.equal(resourceLabel('reports.summary', null), 'Office report');
  assert.equal(resourceLabel('employees.leave', 12), 'Leave #12');
  assert.equal(resourceLabel('old.module', 3), 'old.module #3');
});
test('snapshot highlights server changes and preserves hidden or blank fields', () => {
  const result = snapshot(
    {
      before: { name: 'A', fee: 0, archived: null },
      after: { archived: false, name: '' },
      password_reset: false,
    },
    ['archived', 'name'],
  );
  assert.deepEqual(
    result.rows.map((row) => [row.field, row.before, row.after, row.changed]),
    [
      ['archived', 'None', 'No', true],
      ['name', 'A', 'Empty', true],
      ['fee', '0', 'Not recorded', false],
    ],
  );
  assert.deepEqual(result.extra, { password_reset: false });
  assert.deepEqual(snapshot({}, []).rows, []);
});
test('integrity review counts findings and retains unfamiliar issue types', () => {
  assert.deepEqual(
    groupIssues([{ issue: 'missing_history' }, { issue: 'future' }, { issue: 'missing_history' }]),
    [
      ['missing_history', 2],
      ['future', 1],
    ],
  );
});
