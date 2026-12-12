const MAX_CONFIG_BYTES = 16 * 1024;
export const UNAVAILABLE = Symbol('unavailable');

export type BrandingSurface = 'navigation' | 'login';

const readConfig = async (path: string, signal: AbortSignal): Promise<unknown> => {
  try {
    const response = await fetch(path, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      await response.body?.cancel();
      // A proxy can briefly return the SPA document with status 200.
      const transient = response.ok || [408, 429].includes(response.status) || response.status >= 500;
      return transient ? UNAVAILABLE : null;
    }
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '';
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_CONFIG_BYTES) {
          await reader.cancel();
          return null;
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
      return JSON.parse(text);
    } finally {
      reader.releaseLock();
    }
  } catch (error) {
    return error instanceof SyntaxError ? null : UNAVAILABLE;
  }
};

// A 404 is a normal inheritance decision. A timeout, connection failure or
// busy server can't tell us whether this workspace uses the native list.
export const readBrandingDocument = async (
  path: string, signal: AbortSignal, surface: BrandingSurface, deadline = Infinity,
): Promise<unknown> => {
  const timeouts = surface === 'login' ? [2000] : [3000, 4000];
  for (const [attempt, timeout] of timeouts.entries()) {
    if (attempt > 0) {
      if (signal.aborted || deadline - Date.now() <= 200) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const remaining = Math.min(timeout, deadline - Date.now());
    if (signal.aborted || remaining <= 0) break;
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort);
    const timer = setTimeout(abort, remaining);
    try {
      const result = await readConfig(path, controller.signal);
      if (result !== UNAVAILABLE && !controller.signal.aborted) return result;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
  return UNAVAILABLE;
};
