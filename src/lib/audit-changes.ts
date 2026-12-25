/** One line of the change history in words: where it happened, what it was about, and what was there before and after. */
import { auditActionLabel, auditWords } from './audit-labels';
import { placeLabel } from './log-lines';

export interface AuditRow {
  id: string; action: string; actor_id: string | null; actor_name: string | null; actor_role: string | null; target_type: string | null; target_id: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  before: Record<string, any> | null; after: Record<string, any> | null; ip: string | null; at: string;
}
export interface Change { field: string; before: string | null; after: string | null }

const SECRET = /pass(word)?|secret|token|api_?key|key_hash|otp|pin$/i;
const SKIP = new Set(['updatedAt', 'updated_at', 'createdAt', 'created_at', 'revision', 'service']);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'string' ? (() => { try { return obj(JSON.parse(v)); } catch { return { value: v }; } })() : v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : v == null ? {} : { value: v });

export function valueWords(v: unknown): string {
  if (v == null || v === '') return 'nothing';
  if (v === true) return 'yes'; if (v === false) return 'no';
  if (Array.isArray(v)) return v.length === 0 ? 'none' : v.every((x) => typeof x !== 'object') && v.length <= 8 ? v.join(', ') : `${v.length} items`;
  if (typeof v === 'object') { const t = Object.entries(v).filter(([k]) => !SECRET.test(k)).map(([k, x]) => `${fieldWords(k)}: ${typeof x === 'object' && x ? '…' : valueWords(x)}`).join(', '); return t.length > 240 ? `${t.slice(0, 240)}…` : t || 'nothing'; }
  const s = String(v); const d = /^\d{4}-\d\d-\d\dT/.test(s) ? new Date(s) : null;
  if (d && !Number.isNaN(d.getTime())) return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
  return s.length > 240 ? `${s.slice(0, 240)}…` : s;
}
export const fieldWords = (k: string) => auditWords(k.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase());

/** What is different. Without a value from before, everything that was written down is shown. */
export function changesOf(row: Pick<AuditRow, 'before' | 'after'>): Change[] {
  const before = obj(row.before), after = obj(row.after); const had = row.before != null; const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.flatMap((k) => {
    if (SKIP.has(k)) return [];
    if (SECRET.test(k)) return [{ field: fieldWords(k), before: null, after: 'changed (not shown)' }];
    if (JSON.stringify(before[k] ?? null) === JSON.stringify(after[k] ?? null)) return [];
    // a field the later record leaves out was not touched
    if (had && row.after != null && !(k in after)) return [];
    return [{ field: fieldWords(k), before: had ? valueWords(before[k]) : null, after: row.after == null ? 'removed' : valueWords(after[k]) }];
  });
}
/** "content:exam.publish" → where: Questions & exams. The account service writes its own lines without a name in front. */
export const whereOf = (action: string) => { const m = /^([a-z]+):/.exec(action); return placeLabel(m ? m[1] : 'identity'); };
/** A name for the thing, when the record has one. */
export function targetName(row: AuditRow): string {
  const a = obj(row.after), b = obj(row.before); const n = a.title ?? a.name ?? a.displayName ?? a.slug ?? b.title ?? b.name ?? b.displayName ?? b.slug;
  if (typeof n === 'string' && n) return n;
  const id = row.target_id ?? ''; return id.length > 24 ? id.slice(0, 8) : id;
}
export const actorOf = (row: AuditRow) => row.actor_name || (row.actor_id ? `account ${row.actor_id.slice(0, 8)}` : 'the system');
/** Everything a person may look for in a row. */
export const searchText = (row: AuditRow) => [auditActionLabel(row.action), row.action, actorOf(row), whereOf(row.action), targetName(row), row.target_type, row.target_id, ...changesOf(row).flatMap((c) => [c.field, c.before, c.after])].join(' ').toLowerCase();
/** Somebody looked something up, nothing was changed. Kept in the list, but it hides the changes. */
export const onlyLooked = (action: string) => /(?:^|[:.])logs?[._]|(?:^|:)targets\.learner_ids$|[._](?:search(?:ed)?|lookup|view(?:ed)?|read|export(?:ed)?|download(?:ed)?)$/.test(action);
/** Asks for older pages until there is something to see: a page can hold nothing but searches. */
export async function pageWithChanges<T extends { items: AuditRow[]; next: unknown }>(ask: (before?: string) => Promise<T>, before?: string, most = 5): Promise<{ items: AuditRow[]; next: string | null }> {
  const items: AuditRow[] = []; let from = before;
  for (let i = 0; i < most; i++) {
    let got: T;
    try { got = await ask(from); } catch (e) { if (i === 0) throw e; break; }        // what was read already is shown; the button asks again from here
    items.push(...got.items); from = got.next == null ? undefined : String(got.next);
    if (!from || items.some((r) => !onlyLooked(r.action))) break;
  }
  return { items, next: from ?? null };
}
