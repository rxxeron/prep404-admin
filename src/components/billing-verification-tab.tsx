'use client';

import { emptyMessage, shown, type LoadState } from '../lib/load-state';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import type { BillingReviewItem, BillingSettings, BillingSummary, BillingTransactionItem, SmsCandidate, StaffRole } from '../types/admin';
import { CohortsPlansPanel } from './cohorts-plans-panel';
import { CouponsPanel } from './coupons-panel';
import { SmsReceiverPanel } from './sms-receiver-panel';

const STATUS_BADGE: Record<string, string> = {
  pending: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  verified: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  failed: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
  refunded: 'border-slate-400/30 bg-slate-400/10 text-slate-300',
};

// What the forwarded wallet SMS says about this payment.
const SMS_MATCH: Record<string, { label: string; cls: string }> = {
  matched: { label: 'SMS matched', cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' },
  found: { label: 'SMS found', cls: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' },
  amount_short: { label: 'SMS amount short', cls: 'border-amber-400/30 bg-amber-400/10 text-amber-200' },
  suspicious: { label: 'Balance mismatch', cls: 'border-rose-400/30 bg-rose-400/10 text-rose-200' },
  duplicate: { label: 'TrxID already used', cls: 'border-rose-400/30 bg-rose-400/10 text-rose-200' },
  none: { label: 'No SMS yet', cls: 'border-white/10 bg-white/[0.04] text-slate-300' },
};

export const BillingVerificationTab: React.FC<{ staffRole: StaffRole; currentUserId?: string }> = ({ staffRole, currentUserId }) => {
  const isSuperAdmin = staffRole === 'super_admin';
  const [subView, setSubView] = useState<'payments' | 'second_approver' | 'receivers' | 'coupons' | 'cohorts'>('payments');
  const [reviewQueue, setReviewQueue] = useState<BillingReviewItem[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [transactions, setTransactions] = useState<BillingTransactionItem[]>([]);
  const [txState, setTxState] = useState<LoadState>('loading');
  const [queueState, setQueueState] = useState<LoadState>('loading');
  const [settingsState, setSettingsState] = useState<LoadState>('loading');
  const txReqRef = useRef(0);
  // a save can finish after the filter changed, so it reloads through the latest callback
  const loadTxRef = useRef<() => Promise<void>>(async () => {});
  const [summary, setSummary] = useState<BillingSummary>({
    pendingCount: 0,
    verifiedCount: 0,
    rejectedCount: 0,
    verifiedRevenueBdt: 0,
  });
  const [statusFilter, setStatusFilter] = useState<'pending' | 'verified' | 'failed' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [smsFor, setSmsFor] = useState<string | null>(null);
  const [smsCandidates, setSmsCandidates] = useState<SmsCandidate[] | null>(null);
  const smsReqRef = useRef(0);

  const closeSmsCandidates = () => {
    smsReqRef.current += 1;
    setSmsFor(null);
    setSmsCandidates(null);
  };

  const openSmsCandidates = async (tx: BillingTransactionItem) => {
    if (smsFor === tx.id) {
      closeSmsCandidates();
      return;
    }
    const reqId = ++smsReqRef.current;
    setSmsFor(tx.id);
    setSmsCandidates(null);
    try {
      const candidates = await AdminApiClient.fetchSmsCandidates(tx.id);
      if (smsReqRef.current !== reqId) return;
      setSmsCandidates(candidates);
    } catch (err: any) {
      if (smsReqRef.current !== reqId) return;
      setError(err?.message || 'Unable to load matching SMS');
      setSmsFor(null);
    }
  };

  const linkSms = async (tx: BillingTransactionItem, sms: SmsCandidate) => {
    if (tx.status !== 'pending') return;
    setBusyId(tx.id);
    setError(null);
    try {
      const res = await AdminApiClient.linkSmsToTransaction(tx.id, sms.id, `Learner typed ${tx.providerTrxId || '—'}, SMS says ${sms.trxId}`);
      if (res?.status === 'awaiting_second_approval') {
        setNotice(`Proposed SMS link for ${tx.invoiceNumber} (${sms.wallet} ${sms.trxId}) — awaiting second finance approver.`);
      } else {
        setNotice(`Linked ${tx.invoiceNumber} to ${sms.wallet} SMS ${sms.trxId} and activated ${tx.planName || tx.planSlug}.`);
      }
      closeSmsCandidates();
      await Promise.all([loadTxRef.current(), loadReviewQueue()]);
    } catch (err: any) {
      setError(err?.message || 'Unable to link SMS');
    } finally {
      setBusyId(null);
    }
  };

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<BillingSettings>({
    checkoutMode: 'manual_trxid',
    bkashNumber: '',
    bkashAccountType: 'Send Money (Personal)',
    nagadNumber: '',
    nagadAccountType: 'Send Money (Personal)',
    instructions: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const loadTransactions = useCallback(async () => {
    const reqId = ++txReqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await AdminApiClient.fetchBillingTransactions({
        status: statusFilter,
        search: search.trim() || undefined,
      });
      if (txReqRef.current !== reqId) return;
      setTransactions(res.transactions);
      setSummary(res.summary);
      setTxState('ready');
    } catch (err: any) {
      if (txReqRef.current !== reqId) return;
      // the old rows may belong to another filter, so they can't stay
      setTransactions([]);
      setTxState('failed');
      setError(err?.message || 'Unable to load payment transactions');
    } finally {
      if (txReqRef.current === reqId) setLoading(false);
    }
  }, [statusFilter, search]);

  const settingsBusyRef = useRef(false);
  const loadSettings = useCallback(async () => {
    // a second answer arriving later would replace what the admin has typed since the first
    if (settingsBusyRef.current) return;
    settingsBusyRef.current = true;
    try {
      const data = await AdminApiClient.fetchBillingSettings();
      setSettings(data);
      setSettingsState('ready');
    } catch {
      // Numbers never saved still load (as blanks); this is a failed request, so the form must not be saved over them
      setSettingsState('failed');
    } finally {
      settingsBusyRef.current = false;
    }
  }, []);

  const queueReqRef = useRef(0);
  const loadReviewQueue = useCallback(async () => {
    const reqId = ++queueReqRef.current;
    setReviewLoading(true);
    setReviewError(null);
    try {
      const items = await AdminApiClient.fetchBillingReviewQueue();
      if (queueReqRef.current !== reqId) return;
      setReviewQueue(items);
      setQueueState('ready');
    } catch (err: any) {
      if (queueReqRef.current !== reqId) return;
      setReviewQueue([]);
      setQueueState('failed');
      setReviewError(err?.message || 'Unable to load second-approver review queue');
    } finally {
      if (queueReqRef.current === reqId) setReviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTxRef.current = loadTransactions;
    const timer = setTimeout(() => {
      void loadTransactions();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadTransactions]);

  useEffect(() => {
    void loadSettings();
    void loadReviewQueue();
  }, [loadSettings, loadReviewQueue]);

  const handleVerify = async (tx: BillingTransactionItem) => {
    setBusyId(tx.id);
    setError(null);
    setNotice(null);
    try {
      const res = await AdminApiClient.verifyBillingTransaction(tx.id);
      if (smsFor === tx.id) closeSmsCandidates();
      if (res?.awaitingSecondApproval || res?.status === 'awaiting_second_approval') {
        setNotice(`Approval proposed for ${tx.invoiceNumber} — now waiting for a second finance person to confirm.`);
      } else {
        setNotice(`Verified ${tx.invoiceNumber} (${tx.providerTrxId || 'N/A'}) and activated ${tx.planName || tx.planSlug}.`);
      }
      await Promise.all([loadTxRef.current(), loadReviewQueue()]);
    } catch (err: any) {
      setError(err?.message || 'Verification failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async (tx: BillingTransactionItem) => {
    setBusyId(tx.id);
    setError(null);
    setNotice(null);
    try {
      const res = await AdminApiClient.rejectBillingTransaction(
        tx.id,
        rejectReason.trim() || 'Transaction ID could not be matched with bKash/Nagad statement.',
      );
      if (smsFor === tx.id) closeSmsCandidates();
      setRejectingId(null);
      setRejectReason('');
      if (res?.awaitingSecondApproval || res?.status === 'awaiting_second_approval') {
        setNotice(`Rejection proposed for ${tx.invoiceNumber} — now waiting for a second finance person to confirm.`);
      } else {
        setNotice(`Rejected ${tx.invoiceNumber}.`);
      }
      await Promise.all([loadTxRef.current(), loadReviewQueue()]);
    } catch (err: any) {
      setError(err?.message || 'Rejection failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSecondApproval = async (item: BillingReviewItem) => {
    if (!item.decisionAction) return;
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      if (item.decisionAction === 'approve') {
        await AdminApiClient.verifyBillingTransaction(item.id, 'Confirmed by second finance approver');
        setNotice(`Confirmed approval for ${item.providerTxnId || item.id.slice(0, 8)} (৳ ${item.amountBdt}) — payment settled.`);
      } else if (item.decisionAction === 'reject') {
        await AdminApiClient.rejectBillingTransaction(item.id, item.decisionNote || 'Confirmed rejection by second finance approver');
        setNotice(`Confirmed rejection for ${item.providerTxnId || item.id.slice(0, 8)}.`);
      } else if (item.decisionAction === 'link_sms') {
        if (!item.decisionSmsId) {
          throw new Error('Missing SMS reference on pending link_sms proposal');
        }
        await AdminApiClient.linkSmsToTransaction(
          item.id,
          item.decisionSmsId,
          item.decisionNote || 'Confirmed SMS link by second finance approver',
        );
        setNotice(`Confirmed SMS link for ${item.providerTxnId || item.id.slice(0, 8)} (৳ ${item.amountBdt}) — payment settled.`);
      }
      await Promise.all([loadTxRef.current(), loadReviewQueue()]);
    } catch (err: any) {
      setError(err?.message || 'Unable to confirm second approval');
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawProposal = async (item: BillingReviewItem) => {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.withdrawBillingDecision(item.id);
      setNotice(`Proposal withdrawn for ${item.providerTxnId || item.id.slice(0, 8)} — payment returned to Needs Review.`);
      await Promise.all([loadTxRef.current(), loadReviewQueue()]);
    } catch (err: any) {
      setError(err?.message || 'Unable to withdraw proposal');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || settingsState !== 'ready') return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await AdminApiClient.saveBillingSettings(settings);
      setSettings(updated);
      setNotice('Official receiving numbers saved.');
    } catch (err: any) {
      setError(err?.message || 'Unable to save payment settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? '—'
      : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">Manual Billing & Payment Verification</h2>
          <p className="mt-1 text-sm text-slate-400">
            Verify student bKash / Nagad TrxIDs submitted on the web checkout portal and configure receiving numbers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('payments')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              subView === 'payments' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Payments &amp; Wallets
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView('second_approver');
              void loadReviewQueue();
            }}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              subView === 'second_approver' ? 'bg-[#542747] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Waiting for 2nd Person ({shown(queueState, reviewQueue.filter((i) => i.decisionId).length)})
          </button>
          <button
            type="button"
            onClick={() => setSubView('receivers')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              subView === 'receivers' ? 'bg-emerald-600 text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Receiver Phones &amp; SMS
          </button>
          <button
            type="button"
            onClick={() => setSubView('coupons')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              subView === 'coupons' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Coupons
          </button>
          <button
            type="button"
            onClick={() => setSubView('cohorts')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              subView === 'cohorts' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Batches, Plans &amp; Cohorts
          </button>
          {subView === 'payments' && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (!showSettings && settingsState === 'failed') void loadSettings();
                  setShowSettings((prev) => !prev);
                }}
                className="min-h-11 rounded-xl border border-white/[0.12] bg-[#1F2937] px-4 text-xs font-semibold text-slate-200 hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {showSettings ? 'Hide Payment Accounts' : 'Configure bKash / Nagad'}
              </button>
              <button
                type="button"
                onClick={() => void loadTransactions()}
                disabled={loading}
                className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {loading ? 'Refreshing…' : 'Refresh Queue'}
              </button>
            </>
          )}
        </div>
      </div>

      {subView === 'cohorts' ? (
        <CohortsPlansPanel />
      ) : subView === 'coupons' ? (
        <CouponsPanel />
      ) : subView === 'receivers' ? (
        <SmsReceiverPanel />
      ) : subView === 'second_approver' ? (
        <div className="space-y-4">
          {(error || reviewError) && (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-3.5 text-xs text-rose-200">
              {error || reviewError}
            </div>
          )}
          {notice && (
            <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
              {notice}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-4">
            <div>
              <h3 className="text-sm font-bold text-white">Two-Person Finance Verification Queue</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Each manual bKash/Nagad payment requires two different finance staff. You cannot confirm a payment you proposed yourself.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadReviewQueue()}
              disabled={reviewLoading}
              className="min-h-11 rounded-xl border border-white/[0.12] bg-[#111827] px-4 text-xs font-semibold text-slate-200 hover:border-[#FF7A36]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {reviewLoading ? 'Refreshing…' : 'Refresh Proposals'}
            </button>
          </div>

          {reviewQueue.filter((i) => i.decisionId).length === 0 ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-8 text-center text-xs text-slate-400">
              {emptyMessage(queueState, 'the second-approver queue', 'No payments are waiting for a second finance approver right now.')}
            </div>
          ) : (
            <div className="space-y-3">
              {reviewQueue
                .filter((i) => i.decisionId)
                .map((item) => {
                  const isOwnProposal = Boolean(currentUserId && item.decisionProposedBy === currentUserId);
                  const isApprove = item.decisionAction === 'approve';
                  return (
                    <div key={item.id} className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-white">
                              ৳ {item.amountBdt.toLocaleString()} · {item.planCode}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                isApprove
                                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                                  : 'border-rose-400/30 bg-rose-400/10 text-rose-200'
                              }`}
                            >
                              Proposed {item.decisionAction}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Wallet: <span className="uppercase text-slate-200">{item.wallet || item.provider}</span> · TrxID:{' '}
                            <span className="font-mono text-slate-200">{item.providerTxnId || '—'}</span> · Payer:{' '}
                            <span className="font-mono text-slate-200">{item.payerPhone || '—'}</span>
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            Proposed by: <span className="font-mono text-slate-200">{isOwnProposal ? 'You' : item.decisionProposedBy?.slice(0, 8) || 'Finance'}</span> ·{' '}
                            {formatDateTime(item.decisionProposedAt)}
                            {item.decisionNote ? ` · Note: "${item.decisionNote}"` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === item.id || isOwnProposal}
                            title={isOwnProposal ? 'You cannot confirm your own proposal' : undefined}
                            onClick={() => void handleConfirmSecondApproval(item)}
                            className="min-h-11 rounded-xl bg-[#FF7A36] px-4 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            {busyId === item.id
                              ? 'Processing…'
                              : isApprove
                                ? 'Confirm approval'
                                : item.decisionAction === 'link_sms'
                                  ? 'Confirm SMS link'
                                  : 'Confirm rejection'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleWithdrawProposal(item)}
                            className="min-h-11 rounded-xl border border-white/[0.15] bg-[#111827] px-4 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Send back (Withdraw)
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <span className={`rounded-lg border px-2.5 py-1 ${item.smsAmountBdt != null && item.smsAmountBdt >= item.amountBdt ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-amber-400/30 bg-amber-400/10 text-amber-200'}`}>
                          SMS Amount: {item.smsAmountBdt != null ? `৳ ${item.smsAmountBdt}` : 'No SMS matched'}
                        </span>
                        <span className={`rounded-lg border px-2.5 py-1 ${item.smsSenderMatches ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-white/[0.04] text-slate-300'}`}>
                          Sender: {item.smsSender || '—'} {item.smsSenderMatches ? '✓' : ''}
                        </span>
                        {item.smsChainOk != null && (
                          <span className={`rounded-lg border px-2.5 py-1 ${item.smsChainOk ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-rose-400/30 bg-rose-400/10 text-rose-200'}`}>
                            Balance chain: {item.smsChainOk ? 'OK ✓' : 'Mismatch'}
                          </span>
                        )}
                        {isOwnProposal && (
                          <span className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-amber-200">
                            You proposed this — a second finance person must confirm.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-3.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-amber-400/20 bg-[#1F2937] p-4">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">Pending Verification</div>
          <div className="mt-2 text-2xl font-bold text-white">{shown(txState, summary.pendingCount)}</div>
        </div>
        <div className="rounded-2xl border border-emerald-400/20 bg-[#1F2937] p-4">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300">Verified Payments</div>
          <div className="mt-2 text-2xl font-bold text-white">{shown(txState, summary.verifiedCount)}</div>
        </div>
        <div className="rounded-2xl border border-rose-400/20 bg-[#1F2937] p-4">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-rose-300">Rejected / Failed</div>
          <div className="mt-2 text-2xl font-bold text-white">{shown(txState, summary.rejectedCount)}</div>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-4">
          <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Verified Revenue</div>
          <div className="mt-2 text-2xl font-bold text-white">{shown(txState, `৳${summary.verifiedRevenueBdt.toLocaleString()}`)}</div>
        </div>
      </div>

      {/* Payment Accounts & Mode Config */}
      {showSettings && (
        <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-white/[0.09] bg-[#1F2937] p-5">
          {settingsState === 'failed' && (
            <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-3.5 text-xs text-rose-200">
              Couldn’t load the saved numbers, so the boxes below may be blank even though numbers are set. Saving is off until they load.{' '}
              <button type="button" onClick={() => void loadSettings()} className="min-h-11 px-2 font-bold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">
                Try again
              </button>
            </p>
          )}
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Official Receiving Numbers</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Displayed on the public web checkout page. {isSuperAdmin ? 'Only super admins can edit these numbers.' : 'Read-only for non-super-admin roles.'}
              </p>
            </div>
            <span className="rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 py-1 text-[11px] font-mono text-slate-300">
              manual bKash/Nagad + auto SSLCommerz
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#111827]/70 p-3 text-xs text-slate-300">
              <div className="font-semibold text-white">Checkout Mode</div>
              <p className="mt-1 text-[11px] text-slate-400">
                Manual bKash/Nagad TrxID verification is always available. Online card/MFS checkout activates automatically when SSLCommerz credentials are configured on the backend.
              </p>
            </div>
            <label className="block text-xs text-slate-300">
              bKash Number
              <input
                disabled={!isSuperAdmin}
                value={settings.bkashNumber}
                onChange={(e) => setSettings({ ...settings, bkashNumber: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="mt-1.5 block h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white disabled:opacity-60"
              />
            </label>
            <label className="block text-xs text-slate-300">
              bKash Account Type
              <input
                disabled={!isSuperAdmin}
                value={settings.bkashAccountType}
                onChange={(e) => setSettings({ ...settings, bkashAccountType: e.target.value })}
                placeholder="Send Money (Personal)"
                className="mt-1.5 block h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white disabled:opacity-60"
              />
            </label>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-xs text-slate-300">
              Nagad Number
              <input
                disabled={!isSuperAdmin}
                value={settings.nagadNumber}
                onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="mt-1.5 block h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white disabled:opacity-60"
              />
            </label>
            <label className="block text-xs text-slate-300">
              Nagad Account Type
              <input
                disabled={!isSuperAdmin}
                value={settings.nagadAccountType}
                onChange={(e) => setSettings({ ...settings, nagadAccountType: e.target.value })}
                placeholder="Send Money (Personal)"
                className="mt-1.5 block h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white disabled:opacity-60"
              />
            </label>
          </div>

          <label className="block text-xs text-slate-300">
            Student Payment Instructions
            <textarea
              disabled={!isSuperAdmin}
              rows={3}
              value={settings.instructions}
              onChange={(e) => setSettings({ ...settings, instructions: e.target.value })}
              className="mt-1.5 block w-full rounded-xl border border-white/[0.1] bg-[#111827] p-3 text-xs text-white disabled:opacity-60"
            />
          </label>

          {isSuperAdmin && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSettings || settingsState !== 'ready'}
                className="min-h-11 rounded-xl bg-[#FF7A36] px-5 text-xs font-bold text-white hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {savingSettings ? 'Saving…' : 'Save Payment Settings'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(['pending', 'verified', 'failed', 'all'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`min-h-11 rounded-xl border px-3.5 text-xs font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                statusFilter === status
                  ? 'border-[#FF7A36] bg-[#FF7A36]/15 text-[#FF7A36]'
                  : 'border-white/[0.08] bg-[#1F2937] text-slate-300 hover:border-white/20'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search TrxID, invoice, phone, student email..."
          className="h-10 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-3.5 text-xs text-slate-200 outline-none focus:border-[#FF7A36] sm:w-80"
        />
      </div>

      {/* Transactions List */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1F2937]">
        {loading && transactions.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading payment queue…</div>
        ) : transactions.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            {emptyMessage(txState, 'payments', statusFilter === 'all' ? 'No transactions found.' : `No ${statusFilter} transactions found.`)}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {transactions.map((tx) => {
              const isPending = tx.status === 'pending';
              const isBusy = busyId === tx.id;
              return (
                <article key={tx.id} className="space-y-3 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-white">{tx.invoiceNumber}</span>
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[tx.status] || STATUS_BADGE.refunded}`}>
                          {tx.status}
                        </span>
                        <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                          {tx.paymentMethod}
                        </span>
                        <span className="text-sm font-bold text-[#FF7A36]">৳{tx.amountBdt}</span>
                        {tx.smsMatch && SMS_MATCH[tx.smsMatch] && ['bkash', 'nagad'].includes((tx.paymentMethod || '').toLowerCase()) ? (
                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${SMS_MATCH[tx.smsMatch].cls}`}>
                            {SMS_MATCH[tx.smsMatch].label}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-200">
                        <span className="font-semibold">{tx.userName || 'Student'}</span>
                        {tx.userEmail ? <span className="text-slate-400"> · {tx.userEmail}</span> : null}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span>Plan: <strong className="text-slate-200">{tx.planName || tx.planSlug}</strong></span>
                        <span>Sender: <strong className="font-mono text-slate-200">{tx.payerAccount || '—'}</strong></span>
                        <span>TrxID: <strong className="font-mono text-emerald-300">{tx.providerTrxId || '—'}</strong></span>
                        <span>Submitted: {formatDateTime(tx.createdAt)}</span>
                      </div>
                      {tx.reviewedByEmail && (
                        <div className="text-[11px] text-slate-400">
                          Reviewed by {tx.reviewedByEmail} ({formatDateTime(tx.reviewedAt)})
                          {tx.reviewNote ? ` — "${tx.reviewNote}"` : ''}
                        </div>
                      )}
                    </div>

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleVerify(tx)}
                          className="min-h-11 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          {isBusy ? 'Processing…' : 'Verify & Activate'}
                        </button>
                        {(tx.paymentMethod === 'bKash' || tx.paymentMethod === 'Nagad') && tx.smsMatch !== 'found' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-expanded={smsFor === tx.id}
                            onClick={() => void openSmsCandidates(tx)}
                            className="min-h-11 rounded-xl border border-white/[0.12] px-3.5 text-xs font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
                          >
                            Find SMS
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(rejectingId === tx.id ? null : tx.id);
                            setRejectReason('');
                          }}
                          className="min-h-11 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {isPending && smsFor === tx.id && (
                    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/25 p-3">
                      <p className="text-[11px] text-slate-400">
                        Unmatched {tx.paymentMethod} SMS from 3 days around this payment that look close (TrxID typo, same sender, amount covers the plan).
                      </p>
                      {smsCandidates === null ? (
                        <p className="text-xs text-slate-300">Searching…</p>
                      ) : smsCandidates.length === 0 ? (
                        <p className="text-xs text-slate-300">No close SMS. Ask the learner for a screenshot, or reject.</p>
                      ) : (
                        smsCandidates.map((c) => (
                          <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.06] p-2.5">
                            <div className="space-y-0.5 text-[11px] text-slate-300">
                              <div>
                                <strong className="font-mono text-emerald-300">{c.trxId}</strong>
                                {c.trxDistance > 0 ? <span className="text-amber-200"> · {c.trxDistance} char off</span> : <span> · exact</span>}
                                <span> · ৳{c.amountBdt}{c.amountOk ? '' : ' (short)'}</span>
                                <span> · {c.senderNumber || 'unknown sender'}{c.senderOk ? ' ✓' : ''}</span>
                              </div>
                              <div className="text-slate-400">
                                {formatDateTime(c.receivedAt)}
                                {c.balanceChainOk === false ? <span className="text-rose-200"> · balance doesn’t add up — check the wallet app</span> : null}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isBusy || !c.amountOk}
                              onClick={() => void linkSms(tx, c)}
                              className="min-h-11 rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                            >
                              Link & activate
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {rejectingId === tx.id && (
                    <div className="flex flex-col gap-2 rounded-xl border border-rose-400/20 bg-black/25 p-3 sm:flex-row sm:items-center">
                      <input
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason (e.g. TrxID not received or amount mismatch)"
                        className="h-11 flex-1 rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-xs text-white outline-none focus:border-rose-400"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRejectSubmit(tx)}
                          className="min-h-11 rounded-lg bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                        >
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingId(null)}
                          className="min-h-11 rounded-lg border border-white/[0.1] px-3 text-xs text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </section>
  );
};
