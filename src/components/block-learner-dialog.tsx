'use client';

import { useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

/** Block or unblock one learner. A reason is required: it goes in the audit log. */
export function BlockLearnerDialog({ learner, onClose, onDone }: {
  learner: { id: string; fullName: string; status?: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const blocked = learner.status === 'suspended';
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) return setError('Write a short reason (at least 5 characters).');
    setBusy(true);
    setError(null);
    try {
      await AdminApiClient.setLearnerStatus(learner.id, blocked ? 'active' : 'suspended', reason.trim());
      onDone();
    } catch (err: any) {
      setError(err?.message || 'That did not work. Nothing was changed.');
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="block-learner-title"
      onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onClose(); }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
    >
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.1] bg-[#161F2E] p-6">
        <h3 id="block-learner-title" className="text-base font-bold text-white">
          {blocked ? `Unblock ${learner.fullName}?` : `Block ${learner.fullName}?`}
        </h3>
        <p className="text-xs leading-relaxed text-slate-300">
          {blocked
            ? 'They can use Prep404 again right away.'
            : 'They cannot use the app or website until you unblock them. Their answers, scores and payments are kept.'}
        </p>
        <p className="font-mono text-[10px] text-slate-400">ID: {learner.id}</p>
        <label className="block text-xs font-semibold text-slate-200">
          Reason (saved in the audit log)
          <textarea
            autoFocus
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-white/[0.09] bg-[#111827] p-3 text-xs font-normal text-slate-200"
          />
        </label>
        {error && <p role="alert" className="text-xs text-rose-200">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-xl border border-white/[0.1] px-4 text-xs font-bold text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">Go back</button>
          <button type="submit" disabled={busy} className={`min-h-11 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${blocked ? 'bg-emerald-700' : 'bg-rose-700'}`}>
            {busy ? 'Saving…' : blocked ? 'Unblock learner' : 'Block learner'}
          </button>
        </div>
      </form>
    </div>
  );
}
