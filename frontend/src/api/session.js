const endpoint = '/api/v1/auth/session/';
let csrf = '';

async function request(method, body) {
  const headers = { Accept: 'application/json' };
  if (body) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRFToken'] = csrf;
  const response = await fetch(endpoint, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    if (response.status === 403) csrf = '';
    throw new Error(
      response.status === 429
        ? 'Too many attempts. Try again later.'
        : response.status === 403
          ? 'Session verification failed. Please try again.'
          : response.status === 400
            ? 'Check your username and password.'
            : 'Unable to connect to the office service.',
    );
  }
  if (response.status === 204) {
    csrf = '';
    return null;
  }
  const data = await response.json();
  csrf = data.csrf;
  return data.user;
}

export const getSession = () => request('GET');
export async function signIn(username, password) {
  if (!csrf) await getSession();
  return request('POST', { username, password });
}

export async function signOut() {
  if (!csrf) await getSession();
  return request('DELETE');
}

export async function csrfToken() {
  if (!csrf) await getSession();
  return csrf;
}

/** Change the signed-in user's password. Other sessions of this user are signed out. */
export async function changePassword(current, next) {
  const response = await fetch('/api/v1/auth/password/', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-CSRFToken': await csrfToken(),
    },
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    body: JSON.stringify({ current_password: current, new_password: next }),
  });
  if (response.ok) return;
  if (response.status === 403) csrf = '';
  if (response.status === 429) throw new Error('Too many attempts. Try again later.');
  if (response.status !== 400) throw new Error('Unable to change the password. Try again.');
  const body = await response.json().catch(() => ({}));
  const first = (value) => (Array.isArray(value) ? value.join(' ') : value);
  throw new Error(
    first(body.current_password) ||
      first(body.new_password) ||
      first(body.non_field_errors) ||
      'Unable to change the password.',
  );
}
