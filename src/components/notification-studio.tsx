'use client';

import { emptyMessage, shown, type LoadState } from '../lib/load-state';
import { useState, useEffect } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { BroadcastNotificationPayload, NotificationHistoryResponse } from '../types/admin';
import { ConfirmDialog } from './console-ui';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function NotificationStudio() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<NotificationHistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form State
  const [audience, setAudience] = useState<'all' | 'university' | 'user'>('all');
  const [universityCode, setUniversityCode] = useState('BRAC');
  const [userId, setUserId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [eventType, setEventType] = useState('exam');
  const [actionType, setActionType] = useState<'deep_link' | 'web_link' | 'app_open'>('deep_link');
  const [targetRoute, setTargetRoute] = useState('/exams/daily');
  const [externalUrl, setExternalUrl] = useState('');
  /** The message waiting for the admin's confirmation, exactly as it will be sent. */
  const [pending, setPending] = useState<BroadcastNotificationPayload | null>(null);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const res = await AdminApiClient.fetchNotificationHistory();
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load notifications history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError('Title and Body are required.');
      return;
    }
    if (audience === 'user' && !UUID.test(userId.trim())) {
      setError('Enter the student’s full user ID. Nothing was sent.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setPending({
      audience,
      universityCode: audience === 'university' ? universityCode : undefined,
      userId: audience === 'user' ? userId.trim() : undefined,
      title: title.trim(),
      body: body.trim(),
      imageUrl: imageUrl.trim() || undefined,
      eventType,
      actionType,
      targetRoute: actionType === 'deep_link' ? targetRoute.trim() : undefined,
      externalUrl: actionType === 'web_link' ? externalUrl.trim() : undefined,
    });
  };

  const handleSend = async () => {
    if (!pending) return;
    try {
      setLoading(true);
      const res = await AdminApiClient.broadcastNotification(pending);
      setSuccessMsg(`Notification successfully dispatched to ${res.dispatchedCount} learner(s)!`);
      
      // Reset text fields
      setTitle('');
      setBody('');
      setImageUrl('');
      await loadHistory();
    } catch (err: any) {
      setError(err?.message || 'Failed to send notification');
    } finally {
      setPending(null);
      setLoading(false);
    }
  };

  const recipients = pending?.audience === 'user'
    ? `the student with ID ${pending.userId}`
    : pending?.audience === 'university'
    ? `every learner targeting ${pending.universityCode}`
    : 'every Prep404 learner';
  const dataState: LoadState = data ? 'ready' : loading ? 'loading' : error ? 'failed' : 'loading';
  const totalOpened = data?.telemetry?.find(t => t.event === 'opened')?.count || 0;
  const androidDevices = data?.activeDevices?.find(d => d.platform === 'android')?.count || 0;
  const webDevices = data?.activeDevices?.find(d => d.platform === 'web')?.count || 0;

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={pending !== null}
        title={pending?.audience === 'user' ? 'Send this message to one student?' : 'Send this message to many learners?'}
        description={
          <>
            <p>It goes to <strong>{recipients}</strong> right away and cannot be taken back.</p>
            <p><strong>{pending?.title}</strong></p>
            <p className="whitespace-pre-wrap break-words">{pending?.body}</p>
          </>
        }
        typeToConfirm={pending?.audience === 'user' ? undefined : 'SEND'}
        confirmLabel="Send message"
        danger
        busy={loading}
        onConfirm={() => void handleSend()}
        onCancel={() => setPending(null)}
      />

      {/* Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Push Notifications & Learner Broadcast Studio</h1>
          <p className="text-sm text-slate-400">
            Dispatch real-time FCM notifications and in-app inbox alerts to all candidates or targeted cohorts.
          </p>
        </div>
        <button
          onClick={loadHistory}
          disabled={loading}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
        >
          🔄 Refresh Metrics
        </button>
      </div>

      {/* Metrics Ribbon */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Registered Android Devices</div>
          <div className="mt-1 text-2xl font-bold text-orange-600">{shown(dataState, androidDevices)}</div>
          <div className="text-[11px] text-gray-400">Push token authenticated</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Registered Web Browsers</div>
          <div className="mt-1 text-2xl font-bold text-blue-600">{shown(dataState, webDevices)}</div>
          <div className="text-[11px] text-gray-400">Service workers subscribed</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Total Notification Opens</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{shown(dataState, totalOpened)}</div>
          <div className="text-[11px] text-gray-400">Engagement clicks tracked</div>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-gray-500">Campaigns Dispatched</div>
          <div className="mt-1 text-2xl font-bold text-purple-600">{shown(dataState, data?.history?.length || 0)}</div>
          <div className="text-[11px] text-gray-400">Lifetime broadcasts</div>
        </div>
      </div>

      {/* Alert Banners */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          ⚠️ {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          ✅ {successMsg}
        </div>
      )}

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Composer Form (7 cols) */}
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="text-base font-semibold text-gray-900">Compose Push Notification</h2>
          <p className="mt-0.5 text-xs text-gray-500">Delivered via FCM to active system trays and in-app notification center.</p>

          <form onSubmit={handleReview} className="mt-5 space-y-4">
            {/* Audience Segment */}
            <div>
              <label className="block text-xs font-semibold text-gray-700">Target Audience Cohort</label>
              <div className="mt-1 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setAudience('all')}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                    audience === 'all'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  🌐 All Learners
                </button>
                <button
                  type="button"
                  onClick={() => setAudience('university')}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                    audience === 'university'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  🏛️ University Track
                </button>
                <button
                  type="button"
                  onClick={() => setAudience('user')}
                  className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                    audience === 'user'
                      ? 'border-orange-500 bg-orange-50 text-orange-700'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  👤 Single Student
                </button>
              </div>
            </div>

            {/* University Selection (if audience is university) */}
            {audience === 'university' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700">Target University Code</label>
                <select
                  value={universityCode}
                  onChange={(e) => setUniversityCode(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="BRAC">BRAC University (BRACU)</option>
                  <option value="NSU">North South University (NSU)</option>
                  <option value="AIUB">American International University (AIUB)</option>
                  <option value="AUST">Ahsanullah University of S&T (AUST)</option>
                  <option value="EWU">East West University (EWU)</option>
                  <option value="UIU">United International University (UIU)</option>
                  <option value="DIU">Daffodil International University (DIU)</option>
                  <option value="UAP">University of Asia Pacific (UAP)</option>
                </select>
              </div>
            )}

            {/* User ID (if audience is user) */}
            {audience === 'user' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700">Recipient User ID (UUID)</label>
                <input
                  type="text"
                  placeholder="e.g. 95ff3815-df7a-4fc2-93c8-586d47094f6c"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            )}

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-gray-700">Notification Title *</label>
              <input
                type="text"
                placeholder="e.g. ⚡ Today's BRAC Live Drill is Open!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-900 focus:border-orange-500 focus:outline-none"
                required
              />
            </div>

            {/* Body */}
            <div>
              <label className="block text-xs font-semibold text-gray-700">Notification Message Body *</label>
              <textarea
                rows={3}
                placeholder="e.g. 25 Questions • 45 Mins. Test your preparation today before the exam window closes at 10:00 PM!"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                required
              />
            </div>

            {/* Image Attachment URL */}
            <div>
              <label className="block text-xs font-semibold text-gray-700">
                Rich Image Attachment URL <span className="text-gray-400 font-normal">(Optional HTTPS URL)</span>
              </label>
              <input
                type="url"
                placeholder="e.g. https://images.unsplash.com/photo-1523050854058-8df90110c9f1"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
              />
            </div>

            {/* Event Type & Action Type Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700">Event Category</label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="exam">🎯 Exam & Live Drill</option>
                  <option value="streak">🔥 Study Streak Alert</option>
                  <option value="battle">⚡ 1v1 PvP Battle</option>
                  <option value="announcement">📢 Announcement</option>
                  <option value="promo">🎁 Promotion / Update</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700">Action On Tap</label>
                <select
                  value={actionType}
                  onChange={(e: any) => setActionType(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                >
                  <option value="deep_link">🔗 In-App Deep Link</option>
                  <option value="app_open">📱 Open Application</option>
                  <option value="web_link">🌐 Open External Website</option>
                </select>
              </div>
            </div>

            {/* Target Route (if deep_link) */}
            {actionType === 'deep_link' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700">App Target Route</label>
                <div className="mt-1 flex gap-2">
                  <select
                    value={targetRoute}
                    onChange={(e) => setTargetRoute(e.target.value)}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                  >
                    <option value="/exams/daily">/exams/daily (Daily Live Exam Arena)</option>
                    <option value="/dashboard/streak-detail">/dashboard/streak-detail (Streak & Consistency)</option>
                    <option value="/battle">/battle (1v1 Live PvP Duel)</option>
                    <option value="/roadmap">/roadmap (Admission Hiking Trail)</option>
                    <option value="/question-bank">/question-bank (Topic Question Vault)</option>
                  </select>
                </div>
              </div>
            )}

            {/* External URL (if web_link) */}
            {actionType === 'web_link' && (
              <div>
                <label className="block text-xs font-semibold text-gray-700">External Web URL</label>
                <input
                  type="url"
                  placeholder="https://prep404.app/live-admission-guide"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs text-gray-900 focus:border-orange-500 focus:outline-none"
                />
              </div>
            )}

            {/* Submit CTA */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-11 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              >
                {loading ? 'Dispatching Push Notification...' : 'Review & send'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Live Mobile Notification Preview (5 cols) */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Live Device Preview</h3>
            <p className="mt-1 text-xs text-gray-500">Real-time simulation of how the push alert displays on the user&apos;s phone.</p>

            {/* Simulated Android Notification Card */}
            <div className="mt-4 overflow-hidden rounded-2xl border border-gray-300 bg-gray-50 p-4 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-5 w-5 items-center justify-center rounded-md bg-orange-500 text-[10px] font-bold text-white">
                    404
                  </div>
                  <span className="text-xs font-semibold text-gray-800">Prep404</span>
                  <span className="text-[10px] text-gray-400">• now</span>
                </div>
                <span className="text-[10px] text-gray-400">▼</span>
              </div>

              <div className="mt-2.5">
                <div className="text-xs font-bold text-gray-900">
                  {title || 'Daily Exam Arena is Open!'}
                </div>
                <div className="mt-0.5 text-xs text-gray-600 line-clamp-2">
                  {body || 'Test your skills against national peers and maintain your daily streak flame.'}
                </div>
              </div>

              {imageUrl && (
                <div className="mt-3 overflow-hidden rounded-lg border border-gray-200">
                  <img
                    src={imageUrl}
                    alt="Preview"
                    className="h-28 w-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
              )}

              <div className="mt-3 flex items-center justify-between border-t border-gray-200 pt-2 text-[11px] font-semibold text-orange-600">
                <span>{actionType === 'deep_link' ? 'OPEN IN APP' : actionType === 'web_link' ? 'VISIT LINK' : 'DISMISS'}</span>
                <span className="text-gray-400 text-[10px] font-normal uppercase">{eventType}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Broadcast History Table */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">Notification Broadcast History</h2>
        <p className="mt-0.5 text-xs text-gray-500">Live delivery counts and reader open rates from Supabase & PostgreSQL.</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-600">
            <thead className="border-b border-gray-200 bg-gray-50 font-semibold text-gray-700">
              <tr>
                <th className="py-2.5 px-3">Title & Message</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Recipients</th>
                <th className="py-2.5 px-3">Read / Opened</th>
                <th className="py-2.5 px-3">Sent At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data?.history && data.history.length > 0 ? (
                data.history.map((item, idx) => (
                  <tr key={idx} className="hover:bg-gray-50">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-gray-900">{item.title}</div>
                      <div className="text-[11px] text-gray-500 max-w-sm truncate">{item.body}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-block rounded-md bg-gray-100 px-2 py-0.5 text-[10px] font-bold uppercase text-gray-700">
                        {item.eventType}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-gray-800">{item.actionType}</div>
                      {item.targetRoute && (
                        <div className="text-[10px] text-gray-400 font-mono">{item.targetRoute}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-semibold text-gray-800">{item.recipientCount}</td>
                    <td className="py-3 px-3">
                      <span className="font-bold text-emerald-600">{item.readCount}</span>
                      <span className="text-gray-400 text-[10px] ml-1">
                        ({Math.round((item.readCount / Math.max(item.recipientCount, 1)) * 100)}%)
                      </span>
                    </td>
                    <td className="py-3 px-3 text-gray-500 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-gray-400">
                    {emptyMessage(dataState, 'notification history', 'No notification history found yet.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
