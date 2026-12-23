import { csrfToken } from '../../api/session.js';

export function errorText(value) {
  if (Array.isArray(value)) return value.map(errorText).join(' ');
  if (value && typeof value === 'object')
    return Object.entries(value)
      .map(([field, message]) =>
        ['detail', 'non_field_errors', 'file', 'files'].includes(field)
          ? errorText(message)
          : field.replaceAll('_', ' ') + ' — ' + errorText(message),
      )
      .join(' · ');
  return String(value);
}

export async function writeRecord(path, method, body) {
  const form = body instanceof FormData;
  const headers = { Accept: 'application/json', 'X-CSRFToken': await csrfToken() };
  if (body && !form) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api/v1/' + path, {
    method,
    headers,
    body: form ? body : JSON.stringify(body),
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
    const message =
      response.status === 404
        ? 'This record is no longer available. Refresh the register.'
        : response.status >= 500
          ? 'The office service is unavailable. Check your connection and try again.'
          : errorText(data || 'Unable to save changes.');
    throw new Error(message);
  }
  return data;
}

/** Preview a chosen file without storing it. Resolves to a picture of its first page. */
export async function checkFile(file, signal) {
  const form = new FormData();
  form.set('file', file);
  const response = await fetch('/api/v1/documents/check/', {
    method: 'POST',
    headers: { 'X-CSRFToken': await csrfToken() },
    body: form,
    signal,
    cache: 'no-store',
  });
  if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw Error(
      response.status === 400 && data
        ? errorText(Array.isArray(data) ? data : Object.values(data))
        : 'Could not check this file. Please try again.',
    );
  }
  return response.blob();
}

export function changeArchive(collection, record) {
  const path = collection + '/' + record.id + '/';
  return record.archived_at ? writeRecord(path + 'restore/', 'POST') : writeRecord(path, 'DELETE');
}

export async function readRegister(path, signal) {
  const response = await fetch('/api/v1/' + path, { signal, cache: 'no-store' });
  if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
  if (!response.ok)
    throw Error(
      errorText(
        (await response.json().catch(() => null)) || 'Unable to load records. Please retry.',
      ),
    );
  return response.json();
}
export async function download(path, filename) {
  const response = await fetch('/api/v1/' + path, { cache: 'no-store' });
  if (!response.ok) throw Error('Download failed. Check your session and try again.');
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
