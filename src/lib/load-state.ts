/**
 * Keeps "we don't know" apart from "there are none".
 * Lists and counts start empty, so a failed request used to look like a real 0 or an empty queue.
 */
/** `stale`: something loaded earlier, but the latest refresh failed. */
export type LoadState = 'loading' | 'ready' | 'stale' | 'failed';

/** A figure (the last one loaded, if a refresh failed), or a dash while it is not known. */
export function shown<T extends string | number>(state: LoadState, value: T): T | '—' {
  return state === 'ready' || state === 'stale' ? value : '—';
}

/** The line for a list with no rows: `empty` is only claimed if the latest request was answered. */
export function emptyMessage(state: LoadState, what: string, empty: string): string {
  if (state === 'ready') return empty;
  return state !== 'loading' ? `Couldn’t load ${what}. This doesn’t mean there are none.` : `Loading ${what}…`;
}

/** After a failed refresh, figures that did load earlier stay on screen under the error banner. */
export function afterFailure(previous: LoadState): LoadState {
  return previous === 'ready' || previous === 'stale' ? 'stale' : 'failed';
}
