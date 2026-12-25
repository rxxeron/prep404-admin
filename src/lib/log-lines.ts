/** The server's log in plain words. A line is technical where it is written; here it becomes something a person can read. */
import { auditActionLabel, auditWords } from './audit-labels';

export type LogLevel = 'info' | 'warn' | 'error';
export interface LogLine {
  at: string;
  source: string;
  level: LogLevel;
  event: string | null;
  message: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
}
export interface LogQuery {
  sources?: string[];
  levels?: LogLevel[];
  events?: string[];
  text?: string;
  userId?: string;
  requestId?: string;
  from?: Date;
  to?: Date;
  limit?: number;
  /** The page asks again by itself: not a new look for the audit log. */
  again?: boolean;
}

export const PLACES: ReadonlyArray<{ group: string; items: ReadonlyArray<{ id: string; label: string }> }> = [
  { group: 'Apps people use', items: [
    { id: 'app', label: 'Learner app' }, { id: 'admin', label: 'Admin panel' }, { id: 'staff', label: 'Staff portal' },
    { id: 'mentor', label: 'Mentor portal' }, { id: 'landing', label: 'Website' }, { id: 'pay', label: 'Payment page' },
  ] },
  { group: 'Our services', items: [
    { id: 'identity', label: 'Accounts & staff' }, { id: 'content', label: 'Questions & exams' }, { id: 'assessment', label: 'Exam answers & marks' },
    { id: 'progress', label: 'Practice & progress' }, { id: 'battle', label: 'Duels' }, { id: 'ai', label: 'AI tutor' },
    { id: 'billing', label: 'Payments' }, { id: 'community', label: 'Circles & mentors' },
  ] },
  { group: 'Around them', items: [
    { id: 'gateway', label: 'Gateway' }, { id: 'caddy', label: 'Front door (HTTPS)' }, { id: 'postgres', label: 'Database' }, { id: 'redis', label: 'Short-term memory' },
    { id: 'pgweb', label: 'Database viewer' }, { id: 'migrate', label: 'Database updates' }, { id: 'grafana', label: 'Grafana' }, { id: 'prometheus', label: 'Prometheus' },
  ] },
];
export const APPS = PLACES[0].items.map((p) => p.id);
const PLACE_LABELS = new Map(PLACES.flatMap((g) => g.items.map((i) => [i.id, i.label] as const)));
export const placeLabel = (id: string) => PLACE_LABELS.get(id) ?? auditWords(id);

export const seconds = (ms: unknown): string | null => {
  const n = Number(ms);
  if (ms == null || !Number.isFinite(n)) return null;
  return n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} s`;
};

const REASONS: Record<string, string> = {
  timeout: 'it took too long',
  network: 'the AI server could not be reached',
  empty: 'the answer came back empty',
  no_server: 'no AI server is set up',
  bad_model_output: 'the answer could not be used',
  http_401: 'the AI server refused our key',
  http_402: 'no credit is left for the AI server',
  http_403: 'the AI server refused our key',
  http_429: 'too many questions at once',
};
/** Why the tutor gave no answer. */
export const reasonWords = (code: unknown): string => {
  const c = String(code ?? '');
  if (REASONS[c]) return REASONS[c];
  const status = /^http_(\d{3})$/.exec(c)?.[1];
  return status ? `the AI server had an error (${status})` : 'something broke while it was answering';
};

const KINDS: Record<string, string> = { chat: 'Learner chat', solve: 'Explain a question', questions: 'Make or check questions', mentor: 'Help for a mentor', hint: 'Hint', translate: 'Translate', mistakes: 'Read a student’s mistakes' };
export const kindWords = (kind: unknown) => KINDS[String(kind ?? '')] ?? auditWords(String(kind ?? 'question'));

/** What happened, in one line. */
export function lineTitle({ event, message, data }: LogLine): string {
  switch (event) {
    case 'request': return `${data.method} ${data.route === 'unknown address' ? data.path : data.route}`;
    case 'gateway': return data.status === 503 && !data.upstream ? `Nobody was there to answer ${data.method} ${data.path}` : `${data.method} ${data.path}`;
    case 'call': return `Asked ${data.to}: ${data.method} ${data.path}`;
    case 'audit': return auditActionLabel(String(data.action ?? message));
    case 'domain': return auditWords(String(data.topic ?? message));
    case 'ai.request': return data.outcome === 'ok' ? 'The AI tutor answered' : `The AI tutor gave no answer: ${reasonWords(data.reason)}`;
    case 'ai.provider_error': return `One try of the AI tutor failed: ${reasonWords(data.reason)}`;
    default: return message || auditWords(event ?? 'line');
  }
}

/** The few figures worth seeing without opening the line. */
export function lineFacts({ event, data }: LogLine): string[] {
  const status = event === 'call' && data.status == null ? 'no answer' : data.status ?? (event?.startsWith('client.') ? data.data?.status : null);
  return [status, seconds(data.ms ?? data.totalMs ?? (event?.startsWith('client.') ? data.data?.ms : null)), event?.startsWith('client.') ? data.page : null, event === 'audit' ? data.targetType && auditWords(String(data.targetType)) : null]
    .filter((v) => v != null && v !== '' && v !== false).map(String);
}

export const personOf = (l: LogLine): string | null => (typeof l.data.userId === 'string' ? l.data.userId : null);
export const requestOf = (l: LogLine): string | null => (typeof l.data.reqId === 'string' ? l.data.reqId : null);

/** Everything else in the line, for whoever has to find the cause. */
export function lineDetails(l: LogLine): Array<[string, string]> {
  return Object.entries(l.data).flatMap(([key, value]): Array<[string, string]> => {
    if (value == null || value === '') return [];
    return [[key, typeof value === 'object' ? (value.stack ?? value.message ?? JSON.stringify(value, null, 1)) : String(value)]];
  });
}

/** The part of a page that is asked for again when older lines are loaded can overlap by a moment. */
export function addOlder(shown: LogLine[], older: LogLine[]): LogLine[] {
  const key = (l: LogLine) => `${l.at}|${l.source}|${l.message}|${requestOf(l) ?? ''}`;
  const have = new Set(shown.map(key));
  return [...shown, ...older.filter((l) => !have.has(key(l)))];
}

export interface AiSummary { asked: number; answered: number; typicalMs: number | null; slowMs: number | null; woke: number; reasons: Array<{ words: string; count: number }> }
export function aiSummary(lines: LogLine[]): AiSummary {
  const asked = lines.filter((l) => l.event === 'ai.request');
  const ok = asked.filter((l) => l.data.outcome === 'ok');
  const times = ok.map((l) => Number(l.data.totalMs)).filter(Number.isFinite).sort((a, b) => a - b);
  const at = (share: number) => (times.length ? times[Math.min(times.length - 1, Math.ceil(times.length * share) - 1)] : null);
  const reasons = new Map<string, number>();
  for (const l of asked) if (l.data.outcome !== 'ok') { const w = reasonWords(l.data.reason); reasons.set(w, (reasons.get(w) ?? 0) + 1); }
  return { asked: asked.length, answered: ok.length, typicalMs: at(0.5), slowMs: at(0.95), woke: asked.filter((l) => l.data.woke === true).length,
    reasons: [...reasons].map(([words, count]) => ({ words, count })).sort((a, b) => b.count - a.count) };
}

export interface ErrorGroup { key: string; title: string; source: string; count: number; lastAt: string }
/** The same error, whatever its numbers, times and ids: counted once with how often it came. Most often first. */
export function groupErrors(lines: LogLine[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();
  for (const l of lines) {
    // nginx writes time, process and client in front of what happened
    const title = lineTitle(l).replace(/^\d{4}\/\d\d\/\d\d [\d:]+ \[\w+\] \d+#\d+: (\*\d+ )?/, '').replace(/, client: .*?(?=, request: |$)/, '').slice(0, 220);
    const key = `${l.source}|${title.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '#').replace(/\d+/g, '#')}`; const g = groups.get(key);
    if (g) { g.count += 1; if (l.at > g.lastAt) g.lastAt = l.at; } else groups.set(key, { key, title, source: l.source, count: 1, lastAt: l.at });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
}
