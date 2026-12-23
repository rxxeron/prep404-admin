'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { ConfirmDialog, ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

export function CouponsPanel() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** A refused create or switch-off: shown above the form, so the list stays on screen. */
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('15');
  const [endsAt, setEndsAt] = useState(() => {
    const d = new Date(Date.now() + 30 * 86_400_000);
    return d.toISOString().slice(0, 16);
  });
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [perUser, setPerUser] = useState('1');
  const [creating, setCreating] = useState(false);

  const [deactivateTarget, setDeactivateTarget] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await AdminApiClient.fetchCoupons();
      setCoupons(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load coupons');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setNotice(null);
    if (!(new Date(endsAt).getTime() > Date.now())) {
      setActionError('Choose an end date in the future. The coupon was not created.');
      return;
    }
    setCreating(true);
    try {
      const numVal = Number(value);
      const rawValue = kind === 'fixed' ? Math.round(numVal * 100) : Math.round(numVal);
      await AdminApiClient.createCoupon({
        code: code.trim().toUpperCase(),
        kind,
        value: rawValue,
        endsAt: new Date(endsAt).toISOString(),
        maxRedemptions: maxRedemptions.trim() ? Number(maxRedemptions) : undefined,
        perUser: Math.max(1, Number(perUser) || 1),
      });
      setNotice(`Created coupon ${code.trim().toUpperCase()}.`);
      setCode('');
      await loadCoupons();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to create coupon');
    } finally {
      setCreating(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    setActionError(null);
    setNotice(null);
    try {
      await AdminApiClient.deactivateCoupon(deactivateTarget);
      setNotice(`Deactivated coupon ${deactivateTarget}.`);
      setDeactivateTarget(null);
      await loadCoupons();
    } catch (err: any) {
      setActionError(err?.message || 'Unable to deactivate coupon');
      setDeactivateTarget(null);
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={deactivateTarget !== null}
        title={`Switch off coupon ${deactivateTarget ?? ''}?`}
        description="Learners will no longer be able to apply this coupon code at checkout. Existing settled payments are unaffected."
        confirmLabel="Deactivate coupon"
        danger
        busy={deactivating}
        onConfirm={() => void confirmDeactivate()}
        onCancel={() => setDeactivateTarget(null)}
      />

      {actionError && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/[0.08] p-3.5 text-xs text-rose-200">
          {actionError}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
        <div>
          <h3 className="text-sm font-bold text-white">Create Checkout Coupon</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Codes are never reused once created. Fixed discounts are entered in BDT (৳); percentage discounts respect the configured max cap.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Code (e.g. SPRING27)"
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as 'percent' | 'fixed')}
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
          >
            <option value="percent">Percent (%)</option>
            <option value="fixed">Fixed (৳ BDT)</option>
          </select>
          <input
            required
            type="number"
            min={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={kind === 'percent' ? '% off' : '৳ off'}
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
          />
          <input
            required
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            aria-label="Coupon expiration date"
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
          />
          <input
            type="number"
            min={1}
            value={maxRedemptions}
            onChange={(e) => setMaxRedemptions(e.target.value)}
            placeholder="Max uses (optional)"
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
          />
          <ConsoleButton type="submit" loading={creating} loadingLabel="Creating…">
            Create coupon
          </ConsoleButton>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <label className="flex items-center gap-2">
            <span>Uses per learner:</span>
            <input
              type="number"
              min={1}
              max={10}
              value={perUser}
              onChange={(e) => setPerUser(e.target.value)}
              className="h-9 w-16 rounded-lg border border-white/[0.1] bg-[#111827] px-2 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
            />
          </label>
        </div>
      </form>

      {loading ? (
        <LoadingRows count={4} />
      ) : error ? (
        <ErrorState title="Coupons didn't load" description={error} onRetry={() => void loadCoupons()} />
      ) : coupons.length === 0 ? (
        <EmptyState
          title="No coupons created yet"
          description="Create a percentage or fixed BDT discount code above to enable promo codes on pay.prep404.app and the student app."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Redemptions</th>
                <th className="px-4 py-3">Total Given</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {coupons.map((c) => {
                const expired = c.ends_at && new Date(c.ends_at) < new Date();
                const active = Boolean(c.is_active) && !expired;
                return (
                  <tr key={c.code}>
                    <td className="px-4 py-3 font-mono font-bold text-white">{c.code}</td>
                    <td className="px-4 py-3 text-slate-200">
                      {c.kind === 'percent' ? `${c.value}% off` : `৳ ${Math.round(Number(c.value) / 100)} off`}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {c.redeemed ?? 0}
                      {c.max_redemptions ? ` / ${c.max_redemptions}` : ''}
                      {Number(c.held || 0) > 0 ? ` (${c.held} held)` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">
                      ৳ {Math.round(Number(c.discount_given_paisa || 0) / 100).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {c.ends_at ? new Date(c.ends_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <ConsoleBadge tone={active ? 'success' : expired ? 'warning' : 'neutral'}>
                        {active ? 'Active' : expired ? 'Expired' : 'Off'}
                      </ConsoleBadge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.is_active && (
                        <ConsoleButton variant="danger" onClick={() => setDeactivateTarget(c.code)}>
                          Switch off
                        </ConsoleButton>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
