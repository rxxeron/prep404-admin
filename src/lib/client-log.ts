/**
 * Sends what went wrong in this browser to the server's log: errors, and requests that failed or got no answer.
 * Never what somebody typed, and nothing that stands behind a "?" in an address. If it cannot be sent, it is dropped.
 */
type Level = 'info' | 'warn' | 'error';
type Small = string | number | boolean | null;
interface Entry { at: string; level: Level; event: string; message: string; page: string; data: Record<string, Small> }

let send: typeof fetch | null = null;
let api = '';
let app = '';
let who: () => string | null = () => null;
let queue: Entry[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let left = 200; // for one visit: a page that fails over and over must not fill the log
const seen = new Map<string, { at: number; times: number }>();

export function logClient(level: Level, event: string, message: string, data: Record<string, Small> = {}): void {
  if (!send || left <= 0) return;
  const key = `${event}|${message}`;
  const before = seen.get(key);
  if (before && Date.now() - before.at < 60_000) { before.times++; return; }
  seen.set(key, { at: Date.now(), times: 1 });
  left--;
  queue.push({ at: new Date().toISOString(), level, event, message: message.slice(0, 1000), page: window.location.pathname.slice(0, 200), data: before && before.times > 1 ? { ...data, times: before.times } : data });
  if (queue.length >= 20) flush(); else timer ??= setTimeout(flush, 3000);
}

export function flush(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const entries = queue.splice(0, 30);
  if (!entries.length || !send) return;
  const post = (token: string | null) => send!(`${api}/api/v2/client-logs`, { method: 'POST', keepalive: true, body: JSON.stringify({ app, entries }),
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const token = who();
  // an expired sign-in is refused; what happened is still worth knowing
  post(token).then((r) => (r.status === 401 && token ? post(null) : r)).catch(() => {});
}

/** Call once, when the page starts. `token` gives the current sign-in, so staff can find everything of one person. */
export function startClientLog(options: { app: string; api: string; token?: () => string | null }): void {
  if (send || typeof window === 'undefined') return;
  const real = window.fetch.bind(window);
  send = real; app = options.app; api = options.api.replace(/\/+$/, ''); who = options.token ?? who;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith(`${api}/`)) return real(input, init);
    const what = `${init?.method ?? (input instanceof Request ? input.method : 'GET')} ${url.slice(api.length).split(/[?#]/)[0].replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id')}`;
    const began = Date.now();
    try {
      const r = await real(input, init);
      if (r.status >= 500) logClient('error', 'request_failed', `${what} ${r.status}`, { status: r.status, ms: Date.now() - began });
      return r;
    } catch (e) {
      // leaving the page or a newer search ends a request on purpose
      if ((e as Error)?.name !== 'AbortError') logClient('error', 'no_answer', `${what}: no answer`, { ms: Date.now() - began, online: navigator.onLine });
      throw e;
    }
  };
  window.addEventListener('error', (e) => logClient('error', 'crash', e.message || 'unknown error', { where: `${(e.filename || '').split(/[?#]/)[0]}:${e.lineno}`.slice(0, 300), stack: String(e.error?.stack ?? '').slice(0, 300) }));
  window.addEventListener('unhandledrejection', (e) => {
    const reason = (e as PromiseRejectionEvent).reason;
    if (reason?.name !== 'AbortError') logClient('error', 'crash', String(reason?.message ?? reason), { stack: String(reason?.stack ?? '').slice(0, 300) });
  });
  window.addEventListener('pagehide', flush);
}
