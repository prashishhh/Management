import test from 'node:test';
import assert from 'node:assert/strict';
import {
  archiveInfo,
  describe,
  describeMode,
  downloadPath,
  matches,
  previewRows,
  restoreFields,
  selection,
  settingRows,
  setupToken,
  size,
} from '../src/features/backups/model/backup.js';
import { listArchives, recoveryAction, recoveryStatus } from '../src/features/backups/api.js';

const point = { source: 'local', name: '20261221T041500Z-manual-0123456789ab.wcb', bytes: 2048 };

test('archive names show Nepal time and type, unknown names stay safe', () => {
  const info = archiveInfo(point);
  assert.equal(info.kind, 'Manual');
  assert.match(info.time, /21 Dec 2026, 10:00:00 NPT/);
  assert.deepEqual(archiveInfo({ name: 'other.wcb' }), { kind: 'Archive', time: 'Unknown time' });
  assert.equal(
    archiveInfo({ ...point, name: point.name.replace('manual', 'preupdate') }).kind,
    'Before update',
  );
});

test('search matches every word across name, location and type', () => {
  assert.ok(matches(point, 'this mac manual'));
  assert.ok(matches(point, '  '));
  assert.ok(!matches(point, 'icloud'));
});

test('sizes and download paths are encoded', () => {
  assert.equal(size(512), '512 B');
  assert.equal(size(2048), '2.0 KiB');
  assert.equal(size(5 * 1024 ** 3), '5.0 GiB');
  assert.equal(
    downloadPath({ source: 'ssd', name: 'a&b.wcb' }),
    '/api/v1/recovery/download/?source=ssd&name=a%26b.wcb',
  );
});

test('restore requires a code, a .wcb file or listed point, prior verification and RESTORE', () => {
  assert.throws(() => selection(point, null, ' '), /recovery code/);
  assert.deepEqual(selection(point, null, ' CODE '), {
    code: 'CODE',
    source: 'local',
    name: point.name,
  });
  assert.throws(() => selection(null, { size: 3, name: 'x.zip' }, 'C'), /\.wcb/);
  assert.throws(() => selection(null, { size: 0, name: 'x.wcb' }, 'C'), /nonempty/);
  const file = { size: 3, name: 'Office.WCB' };
  assert.equal(selection(null, file, 'C').archive, file);
  assert.throws(() => restoreFields(null, 'RESTORE'), /Verify/);
  const verified = {
    manifest: { fingerprint: 'f'.repeat(64) },
    selection: { code: 'C', source: 'local', name: 'n' },
  };
  assert.throws(() => restoreFields(verified, 'restore'), /Type RESTORE/);
  assert.deepEqual(restoreFields(verified, 'RESTORE'), {
    code: 'C',
    source: 'local',
    name: 'n',
    confirm: 'RESTORE',
    fingerprint: 'f'.repeat(64),
  });
});

test('preview counts use readable labels in a stable order', () => {
  const rows = previewRows({
    audit_event: '9',
    accounts_user: 2,
    letters_letter: 4,
    custom_table: 1,
  });
  assert.deepEqual(
    rows.map((row) => [row.label, row.count]),
    [
      ['User accounts', 2],
      ['Letters', 4],
      ['Audit events', 9],
      ['custom table', 1],
    ],
  );
  assert.deepEqual(settingRows({ LETTER_PREFIX: 'WECAN', LETTER_DIGITS: 6 }), [
    ['Letter prefix', 'WECAN'],
    ['Letter digits', '6'],
  ]);
});

test('status and unavailable modes always produce readable text', () => {
  assert.equal(describe('verified')[0], 'Local backup verified');
  assert.equal(describe('toString')[0], 'Status unknown');
  assert.equal(describeMode('database_missing')[0], 'Office database missing');
  assert.match(describeMode('strange_state')[1], /strange state/);
  assert.equal(setupToken('#setup=abc-123&x=1'), 'abc-123');
  assert.equal(setupToken(''), '');
});

test('recovery API sends setup tokens only when given and reports server detail', async (t) => {
  globalThis.window ??= new EventTarget();
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push(options);
    if (options.method !== 'POST') return Response.json({ mode: 'ok', owner: false, csrf: 'c' });
    const action = options.body.get('action');
    if (action === 'list') return Response.json({ archives: [point] });
    return Response.json({ detail: 'Incorrect recovery code.' }, { status: 400 });
  });
  assert.deepEqual(await listArchives('c', 'token'), [point]);
  assert.equal(calls[0].body.get('setup'), 'token');
  assert.equal(calls[0].headers['X-CSRFToken'], 'c');
  assert.equal('setup' in calls[0], false);
  await listArchives('c');
  assert.equal(calls[1].body.get('setup'), null);
  await assert.rejects(recoveryAction('c', 'verify', { code: 'x' }), /Incorrect recovery code/);
  await assert.rejects(recoveryStatus(), /Sign in as the owner/);
});
