/**
 * Keeps "we don't know" apart from "there are none".
 * Lists and counts start empty, so a failed request used to look like a real 0 or an empty queue.
 */
export type LoadState = 'loading' | 'ready' | 'failed';

/** A figure, or a dash while it is not known. */
export function shown<T extends string | number>(state: LoadState, value: T): T | '—' {
  return state === 'ready' ? value : '—';
}

/** The line for a list with no rows: `empty` is only claimed once the server really answered. */
export function emptyMessage(state: LoadState, what: string, empty: string): string {
  if (state === 'ready') return empty;
  return state === 'failed' ? `Couldn’t load ${what}. This doesn’t mean there are none.` : `Loading ${what}…`;
}

/** After a failed refresh, figures that did load earlier stay on screen under the error banner. */
export function afterFailure(previous: LoadState): LoadState {
  return previous === 'ready' ? 'ready' : 'failed';
}
