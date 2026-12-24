/** The panda's events and gifts: what the page shows and checks. The server counts, gives the prizes and checks everything again. */

export const PANDA_HOST = 'https://panda.prep404.app';

export type PandaCount = 'questions' | 'goalDays' | 'reviews';
export interface PandaTask { count: PandaCount; goal: number }
export interface PandaEvent {
  id: string; name: { en: string; bn: string }; startsOn: string; endsOn: string;
  tasks: PandaTask[]; prize: string; active: boolean; winners: number;
}
export interface PandaEventInput { nameEn: string; nameBn: string; startsOn: string; endsOn: string; tasks: PandaTask[]; prize: string; active: boolean }
export interface PandaGiftInput { thingId: string; audience: 'all' | 'active' | 'users'; activeDays?: number; userIds?: string[]; title?: string; body?: string }
/** Something the panda can wear, live in or do that a student does not have from the start. */
export interface PandaThing { id: string; name: string; nameBn: string; kind: 'outfit' | 'room' | 'move'; from: 'event' | 'gift' | 'streak'; days: number }

export const COUNTS: ReadonlyArray<{ id: PandaCount; label: string; usual: number }> = [
  { id: 'questions', label: 'Answer questions', usual: 50 },
  { id: 'goalDays', label: 'Meet the daily goal, in days', usual: 3 },
  { id: 'reviews', label: 'Review cards', usual: 20 },
];

/** What the panda's published content can give away. Free things are left out: everybody has them. */
export function readThings(pack: any): PandaThing[] {
  const out: PandaThing[] = [];
  const groups = [['items', 'outfit'], ['rooms', 'room'], ['moves', 'move']] as const;
  for (const [group, kind] of groups) {
    for (const [id, v] of Object.entries<any>(pack?.[group] ?? {})) {
      const from = v?.get?.by;
      if (typeof v?.name?.en !== 'string' || !['event', 'gift', 'streak'].includes(from)) continue;
      out.push({ id, name: v.name.en, nameBn: v.name.bn || v.name.en, kind, from, days: Number(v.get.days) || 0 });
    }
  }
  return out.sort((a, b) => Number(a.from === 'streak') - Number(b.from === 'streak') || a.days - b.days);
}

export async function fetchThings(): Promise<PandaThing[]> {
  const load = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('The panda’s content could not be loaded.');
    return res.json();
  };
  const manifest = await load(`${PANDA_HOST}/content/manifest.json`);
  return readThings(await load(`${PANDA_HOST}/content/${encodeURIComponent(String(manifest.pack))}`));
}

/** Events run on calendar days in Bangladesh, wherever the admin is. */
export const dhakaDay = (at = new Date()) => new Date(at.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysOf = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
export const dayWords = (day: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));

export type EventState = 'running' | 'coming' | 'over' | 'off';
export function stateOf(e: Pick<PandaEvent, 'startsOn' | 'endsOn' | 'active'>, today = dhakaDay()): EventState {
  if (!e.active) return 'off';
  return today < e.startsOn ? 'coming' : today > e.endsOn ? 'over' : 'running';
}

export function taskWords({ count, goal }: PandaTask): string {
  const s = goal === 1 ? '' : 's';
  if (count === 'questions') return `answer ${goal} question${s}`;
  if (count === 'reviews') return `review ${goal} card${s}`;
  return `meet the daily goal on ${goal} day${s}`;
}

/** An address for a new event. Saving to one that exists would change that event, so a used one gets a number. */
export function newEventId(name: string, startsOn: string, used: Iterable<string>): string {
  const taken = new Set(used);
  const words = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28).replace(/_+$/, '') || 'event';
  const base = `${words}_${startsOn.slice(0, 4)}`;
  for (let n = 1; ; n++) { const id = n === 1 ? base : `${base}_${n}`; if (!taken.has(id)) return id; }
}

/** What stops this event from being saved, or null. */
export function eventProblem(e: PandaEventInput): string | null {
  if (!e.nameEn.trim() || !e.nameBn.trim()) return 'Give the event a name in English and in Bangla.';
  if (!e.startsOn || !e.endsOn) return 'Choose the first and the last day.';
  const days = daysOf(e.startsOn, e.endsOn);
  if (!(days >= 1)) return 'The last day is before the first day.';
  if (days > 92) return 'An event can last 92 days at most.';
  if (!e.tasks.length) return 'Choose at least one task.';
  if (e.tasks.some((t) => !Number.isInteger(t.goal) || t.goal < 1 || t.goal > 5000)) return 'Each task needs a whole number from 1 to 5000.';
  const goalDays = e.tasks.find((t) => t.count === 'goalDays');
  if (goalDays && goalDays.goal > days) return `The event has only ${days} day${days === 1 ? '' : 's'}, so nobody could meet the goal on ${goalDays.goal}.`;
  if (!e.prize) return 'Choose a prize.';
  return null;
}
