import { writeRecord, errorText } from '../registers/api.js';
export const uploadDocument = (payload) => writeRecord('documents/', 'POST', payload);
export const updateDocument = (id, data) => writeRecord('documents/' + id + '/', 'PATCH', data);

export async function fileBlob(id, page, signal) {
  const action = page ? 'preview/?page=' + page : 'download/';
  const response = await fetch('/api/v1/documents/' + id + '/' + action, {
    signal,
    cache: 'no-store',
    redirect: 'error',
  });
  if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
  if (!response.ok) {
    if (response.status === 409)
      throw Error('File verification failed. Ask the owner to check the original file.');
    if (response.status === 404) throw Error('This file is missing or no longer available to you.');
    throw Error(
      errorText(
        (await response.json().catch(() => null)) || 'Could not open the file. Please try again.',
      ),
    );
  }
  return response.blob();
}
export async function downloadDocument(record) {
  const file = await fileBlob(record.id);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = record.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
