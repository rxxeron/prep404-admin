'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { groupErrors, placeLabel, type ErrorGroup } from '../lib/log-lines';
import { ConsoleButton, ErrorState, LoadingRows } from './console-ui';

/** The errors of the last week from our own log: there also when Sentry is not connected. */
export function OwnErrors() {
  const [groups, setGroups] = useState<ErrorGroup[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError(''); setGroups(null);
    try { const got = await AdminApiClient.fetchLogs({ levels: ['error'], from: new Date(Date.now() - 7 * 86_400_000), limit: 500, again: true }); setGroups(groupErrors(got.items)); }
    catch (e) { setError(e instanceof Error ? e.message : 'The log could not be read.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-[#2A1225] dark:text-white">Errors from our own log, last 7 days</h4>
          <p className="mt-1 text-sm text-[#5C5650] dark:text-slate-300">The newest 500 lines, the same errors put together. Logs has every line.</p>
        </div>
        <ConsoleButton variant="secondary" onClick={() => void load()}>Refresh</ConsoleButton>
      </div>
      <div className="mt-4">
        {error ? <ErrorState title="The errors could not be read" description={error} onRetry={() => void load()} />
          : !groups ? <LoadingRows count={4} />
            : groups.length === 0 ? <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm font-semibold text-emerald-700 dark:text-emerald-200">No errors in the last 7 days.</p>
              : (
                <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {groups.slice(0, 25).map((g) => (
                    <li key={g.key} className="flex flex-wrap items-start justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm font-semibold text-[#2A1225] dark:text-white">{g.title}</p>
                        <p className="mt-0.5 text-sm text-[#5C5650] dark:text-slate-300">{placeLabel(g.source)}, last on {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(g.lastAt))}</p>
                      </div>
                      <p className="text-sm font-bold text-[#2A1225] dark:text-white">{g.count}×</p>
                    </li>
                  ))}
                </ul>
              )}
      </div>
    </div>
  );
}
