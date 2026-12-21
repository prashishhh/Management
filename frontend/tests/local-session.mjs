const origin = 'http://127.0.0.1:5181';
const nativeFetch = globalThis.fetch;
const cookies = new Map();
globalThis.window = new EventTarget();
globalThis.fetch = async (path, options = {}) => {
  const response = await nativeFetch(new URL(path, origin), {
    ...options,
    headers: {
      ...options.headers,
      Origin: origin,
      Cookie: [...cookies].map(([name, value]) => name + '=' + value).join('; '),
    },
  });
  for (const header of response.headers.getSetCookie()) {
    const [name, value] = header.split(';')[0].split('=');
    cookies.set(name, value);
  }
  return response;
};
