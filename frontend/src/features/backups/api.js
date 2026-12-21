const endpoint = '/api/v1/recovery/';

async function request({ setup, ...options } = {}) {
  let response;
  try {
    response = await fetch(endpoint, {
      cache: 'no-store',
      credentials: 'same-origin',
      redirect: 'error',
      ...options,
    });
  } catch {
    throw Error('Recovery service unavailable. Check the local service and storage.');
  }
  const data = await response.json().catch(() => null);
  if (response.status === 403 && !setup) window.dispatchEvent(new Event('office-session-check'));
  if (!response.ok || !data)
    throw Error(
      data?.detail || 'Recovery service unavailable. Check the local service and storage.',
    );
  return data;
}

/** Raw recovery state: works whether or not the office database is available. */
export function recoveryMode() {
  return request();
}

export async function recoveryStatus() {
  const status = await request();
  if (status.mode !== 'ok')
    throw Error(
      'Office data is unavailable. Reopen WeCan Management and use its setup or recovery link.',
    );
  if (!status.owner) {
    window.dispatchEvent(new Event('office-session-check'));
    throw Error('Sign in as the owner to manage backups.');
  }
  return status;
}

/** POST a recovery action. Pass `setup` only when the office database is unavailable. */
export async function recoveryAction(csrf, action, fields = {}, setup = '') {
  const body = new FormData();
  body.set('action', action);
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  if (setup) body.set('setup', setup);
  return request({ method: 'POST', body, headers: { 'X-CSRFToken': csrf }, setup });
}

export async function listArchives(csrf, setup = '') {
  return (await recoveryAction(csrf, 'list', {}, setup)).archives;
}
