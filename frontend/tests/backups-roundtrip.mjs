// Runs only against the disposable office created by employee-preview.py (temporary OFFICE_DATA).
import './local-session.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSession, signIn, signOut } from '../src/api/session.js';
import { saveLetter } from '../src/features/letters/api.js';
import { readRegister } from '../src/features/registers/api.js';
import {
  listArchives,
  recoveryAction,
  recoveryMode,
  recoveryStatus,
} from '../src/features/backups/api.js';
import { downloadPath, restoreFields, selection } from '../src/features/backups/model/backup.js';

const { QA_PASSWORD, OFFICE_DATA, QA_PYTHON } = process.env;
assert.ok(QA_PASSWORD && OFFICE_DATA && QA_PYTHON);
assert.ok(
  OFFICE_DATA.includes('/T/') ||
    OFFICE_DATA.startsWith('/tmp') ||
    OFFICE_DATA.includes('/var/folders/'),
  'Refusing to run outside a temporary folder: ' + OFFICE_DATA,
);
const backend = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'backend');
const letters = async () => (await readRegister('letters/?archived=false')).count;

await signIn('qastaff', QA_PASSWORD);
await assert.rejects(recoveryStatus(), /Sign in as the owner/);
assert.equal((await fetch('/api/v1/recovery/download/?source=local&name=x.wcb')).status, 403);
await signOut();

await signIn('qaowner', QA_PASSWORD);
let status = await recoveryStatus();
assert.equal(status.backup.status, 'not_configured');
const { code } = await recoveryAction(status.csrf, 'enable');
assert.ok(code.length > 20);
await assert.rejects(recoveryAction(status.csrf, 'enable'), /./);
await saveLetter(null, {
  direction: 'IN',
  date: '2025-10-01',
  subject: 'Before backup',
  party: 'QA',
});
const before = await letters();
status = await recoveryStatus();
assert.equal((await recoveryAction(status.csrf, 'create')).status, 'verified');
const [point] = await listArchives(status.csrf);
assert.equal(point.source, 'local');
assert.match(point.name, /-manual-/);
assert.equal((await readRegister('dashboard/')).backup.status, 'verified');

const download = await fetch(downloadPath(point));
assert.equal(download.status, 200);
assert.match(download.headers.get('content-disposition'), /attachment/);
const bytes = new Uint8Array(await download.arrayBuffer());
assert.equal(bytes.length, point.bytes);

await assert.rejects(
  recoveryAction(status.csrf, 'verify', selection(point, null, 'WRONG-CODE')),
  /./,
);
const manifest = await recoveryAction(status.csrf, 'verify', selection(point, null, code));
assert.equal(manifest.counts.letters_letter, before);
assert.equal(manifest.kind, 'manual');
const verified = { manifest, selection: selection(point, null, code) };
assert.throws(() => restoreFields(verified, 'restore'), /Type RESTORE/);
await assert.rejects(
  recoveryAction(status.csrf, 'restore', {
    ...verified.selection,
    confirm: 'RESTORE',
    fingerprint: '0'.repeat(64),
  }),
  /Verify this file/,
);

await saveLetter(null, {
  direction: 'OUT',
  date: '2025-10-02',
  subject: 'After backup',
  party: 'QA',
});
assert.equal(await letters(), before + 1);
const restored = await recoveryAction(status.csrf, 'restore', restoreFields(verified, 'RESTORE'));
assert.equal(restored.status, 'restored');
assert.ok(restored.previous);
assert.equal(await getSession(), null);
await signIn('qaowner', QA_PASSWORD);
assert.equal(await letters(), before);

// Disaster: the live data folder disappears. Nobody can sign in; restore uses a one-time token.
renameSync(OFFICE_DATA, OFFICE_DATA + '-lost');
const offline = await recoveryMode();
assert.equal(offline.mode, 'database_missing');
assert.equal(offline.owner, false);
assert.equal((await fetch('/api/v1/system/health/')).status, 503);
assert.equal((await fetch('/api/v1/dashboard/')).status, 503);
await assert.rejects(listArchives(offline.csrf), /fresh setup link/);
const token = execFileSync(QA_PYTHON, ['office_backup.py', 'setup-token'], {
  cwd: backend,
  env: process.env,
  encoding: 'utf8',
}).trim();
assert.ok(token);
const archives = await listArchives(offline.csrf, token);
assert.ok(archives.some((row) => row.name === point.name));
const file = new File([bytes], point.name);
const imported = selection(null, file, code);
const preview = await recoveryAction(offline.csrf, 'verify', imported, token);
assert.equal(preview.fingerprint, manifest.fingerprint);
const result = await recoveryAction(
  offline.csrf,
  'restore',
  restoreFields({ manifest: preview, selection: imported }, 'RESTORE'),
  token,
);
assert.equal(result.status, 'restored');
assert.equal((await recoveryMode()).mode, 'ok');
assert.equal((await fetch('/api/v1/system/health/')).status, 200);
await assert.rejects(listArchives(offline.csrf, token), /./);
await signIn('qaowner', QA_PASSWORD);
assert.equal(await letters(), before);
assert.equal((await recoveryStatus()).backup.status !== 'not_configured', true);
await signOut();
console.log(
  'Backup enable, create, list, download, verify, restore and offline token recovery passed.',
);
