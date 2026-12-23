'use client';

import React from 'react';
import { auditActionLabel, auditWords } from '../lib/audit-labels';

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  actorRole: string | null;
  createdAt: string;
  metadata?: { reason?: unknown; note?: unknown };
}

const when = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

/** Who did what, to what, and when. */
export function AuditList({ entries }: { entries: AuditEntry[] }) {
  return (
    <ul className="divide-y divide-white/[0.05]">
      {entries.map((e) => {
        // a note is the reviewer's own words; a reason can be a code such as wrong_answer
        const reason = e.metadata?.note || String(e.metadata?.reason ?? '').replaceAll('_', ' ');
        return (
          <li key={e.id} className="px-5 py-4 text-sm">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span className="font-semibold text-slate-200">{auditActionLabel(e.action)}</span>
              <time dateTime={e.createdAt} className="text-xs text-slate-400">{when(e.createdAt)}</time>
            </div>
            <p className="mt-1 break-words text-xs text-slate-400">
              By {e.actorName}{e.actorRole && ` (${e.actorRole.replaceAll('_', ' ')})`}
              {e.entityType && <> · {auditWords(e.entityType)} <span className="font-mono" title={e.entityId}>{e.entityId.length > 24 ? e.entityId.slice(0, 8) : e.entityId}</span></>}
            </p>
            {Boolean(reason) && <p className="mt-1 text-xs text-amber-100">Reason: {String(reason)}</p>}
          </li>
        );
      })}
    </ul>
  );
}
