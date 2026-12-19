'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';

export const SmsReceiverPanel: React.FC = () => {
  const [devices, setDevices] = useState<any[]>([]);
  const [inbox, setInbox] = useState<any[]>([]);
  const [unmatchedOnly, setUnmatchedOnly] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [wallet, setWallet] = useState<'bkash' | 'nagad'>('bkash');
  const [walletNumber, setWalletNumber] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [devList, smsList] = await Promise.all([
        AdminApiClient.fetchSmsDevices(),
        AdminApiClient.fetchSmsInbox(unmatchedOnly),
      ]);
      setDevices(devList);
      setInbox(smsList);
    } catch (err: any) {
      setError(err?.message || 'Unable to load SMS receiver devices');
    } finally {
      setLoading(false);
    }
  }, [unmatchedOnly]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setCreatedToken(null);
    try {
      const res = await AdminApiClient.registerSmsDevice({
        label: label.trim(),
        wallet,
        walletNumber: walletNumber.trim(),
      });
      setCreatedToken(res.token);
      setCopied(false);
      setLabel('');
      setWalletNumber('');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to register receiver device');
    } finally {
      setCreating(false);
    }
  };

  const handleDisable = async (id: string) => {
    setError(null);
    try {
      await AdminApiClient.disableSmsDevice(id);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to disable device');
    }
  };

  const handleResetKey = async (id: string, deviceLabel: string) => {
    if (!window.confirm(`Reset key for "${deviceLabel}"? The old token will stop working immediately and you must paste the new token into the phone.`)) {
      return;
    }
    setError(null);
    try {
      const res = await AdminApiClient.resetSmsDeviceKey(id);
      setCreatedToken(res.token);
      setCopied(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to reset receiver device key');
    }
  };

  const copyToken = async () => {
    if (!createdToken) return;
    try {
      await navigator.clipboard.writeText(createdToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Register Receiver Phone */}
      <form
        onSubmit={handleRegister}
        className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-4"
      >
        <div>
          <h3 className="text-sm font-bold text-white">Pair a Receiver Android Phone (Prep404 Pay Receiver APK)</h3>
          <p className="mt-1 text-xs text-slate-400">
            Generate a one-time <code className="text-slate-200">X-Device-Token</code> for the phone holding your bKash (16247) or Nagad (16167) SIM. Incoming SMSes auto-verify Mobile No., TrxID, Exact Amount, and Balance Chain.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <input
            required
            minLength={2}
            maxLength={60}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Phone label (e.g. Office bKash Phone)"
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
          />
          <select
            value={wallet}
            onChange={(e) => setWallet(e.target.value as 'bkash' | 'nagad')}
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
          >
            <option value="bkash">bKash (16247)</option>
            <option value="nagad">Nagad (16167)</option>
          </select>
          <input
            required
            pattern="^01[3-9]\d{8}$"
            value={walletNumber}
            onChange={(e) => setWalletNumber(e.target.value)}
            placeholder="Wallet number (01XXXXXXXXX)"
            className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
          />
          <button
            type="submit"
            disabled={creating}
            className="h-11 min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {creating ? 'Generating…' : '+ Pair Receiver Phone'}
          </button>
        </div>

        {createdToken && (
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-4 space-y-2">
            <div className="text-xs font-bold text-emerald-200">
              One-Time Device Token (shown once — paste into Prep404 Pay Receiver APK):
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 break-all rounded-lg bg-[#0B1120] px-3 py-2 font-mono text-xs text-emerald-300">
                {createdToken}
              </code>
              <button
                type="button"
                onClick={copyToken}
                className="h-11 min-h-11 rounded-xl border border-emerald-400/30 bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {copied ? 'Copied ✓' : 'Copy Token'}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Registered Devices */}
      <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-white">Paired Receiver Phones ({devices.length})</h3>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="min-h-11 rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Device</th>
              <th className="px-4 py-3">Wallet</th>
              <th className="px-4 py-3">Battery / Last Seen</th>
              <th className="px-4 py-3">Last Balance</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {devices.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No receiver phones paired yet. Register one above and paste the token into Prep404 Pay Receiver.
                </td>
              </tr>
            ) : (
              devices.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-medium text-white">{d.label}</td>
                  <td className="px-4 py-3 text-slate-300">
                    <span className="uppercase font-semibold">{d.wallet}</span> · {d.wallet_number}
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {d.battery_pct != null ? `${d.battery_pct}%` : '—'} ·{' '}
                    {d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    {d.last_balance_paisa != null ? `৳ ${(Number(d.last_balance_paisa) / 100).toLocaleString()}` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {d.is_active ? (
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-400/30 bg-slate-400/10 px-2.5 py-0.5 text-[10px] font-bold text-slate-300">
                        DISABLED
                      </span>
                    )}
                    {Number(d.broken_chain_count || 0) > 0 && (
                      <span className="ml-2 rounded-full border border-rose-400/30 bg-rose-400/10 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        {d.broken_chain_count} chain warning
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {d.is_active && (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleResetKey(d.id, d.label)}
                          className="min-h-11 rounded-lg border border-amber-400/30 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Reset key
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDisable(d.id)}
                          className="min-h-11 rounded-lg border border-rose-400/30 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                        >
                          Disable
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Live SMS Inbox */}
      <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white">Forwarded Wallet SMS Inbox ({inbox.length})</h3>
            <p className="text-xs text-slate-400">Verifies Sender Mobile No., TrxID, Exact Amount, and Balance Chain.</p>
          </div>
          <button
            type="button"
            onClick={() => setUnmatchedOnly((v) => !v)}
            className="min-h-11 rounded-lg border border-white/[0.12] px-3 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
          >
            Showing: {unmatchedOnly ? 'Unmatched Only' : 'All SMSes'}
          </button>
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Wallet</th>
              <th className="px-4 py-3">Sender Mobile No.</th>
              <th className="px-4 py-3">Transaction ID</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Balance Chain</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {inbox.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  No forwarded wallet SMSes in this view yet.
                </td>
              </tr>
            ) : (
              inbox.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 uppercase font-semibold text-slate-200">{s.wallet}</td>
                  <td className="px-4 py-3 font-mono text-white">{s.sender_number || '—'}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#FF7A36]">{s.trx_id}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-300">
                    ৳ {(Number(s.amount_paisa || 0) / 100).toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    {s.balance_chain_ok === false ? (
                      <span className="text-rose-300 font-semibold">Broken</span>
                    ) : s.balance_chain_ok === true ? (
                      <span className="text-emerald-300 font-semibold">Verified ✓</span>
                    ) : (
                      <span className="text-slate-400">First / N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {s.matched_payment_id ? (
                      <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        MATCHED
                      </span>
                    ) : (
                      <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        UNMATCHED
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
