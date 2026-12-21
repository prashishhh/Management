export async function office(path, signal) {
  const response = await fetch('/api/v1/' + path, {
    signal, cache: 'no-store', headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    if (response.status === 403) window.dispatchEvent(new Event('office-session-check'));
    throw new Error(response.status === 403 ? 'Access unavailable. Check your session.' :
      'Unable to load office records. Check the local service and try again.');
  }
  return response.json();
}
