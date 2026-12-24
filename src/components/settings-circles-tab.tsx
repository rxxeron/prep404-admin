'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { ConfirmDialog, ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

const TRACKS = ['engineering', 'medical', 'du_science', 'du_business', 'du_arts', 'private_university', 'hsc'] as const;

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  eta: string;
}

export interface FeatureFlagsConfig {
  exams: boolean;
  questionBank: boolean;
  aiBhaiya: boolean;
  battles: boolean;
  leaderboard: boolean;
  mistakeVault: boolean;
  studyPlan: boolean;
  mentorSupport: boolean;
  omrScanner: boolean;
  billingCheckout: boolean;
  registration: boolean;
  community: boolean;
}

const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  title: 'Scheduled Maintenance',
  message: 'Prep404 is undergoing quick maintenance to make your experience faster and more reliable. Please check back shortly.',
  eta: '',
};

const DEFAULT_FEATURES: FeatureFlagsConfig = {
  exams: true,
  questionBank: true,
  aiBhaiya: true,
  battles: true,
  leaderboard: true,
  mistakeVault: true,
  studyPlan: true,
  mentorSupport: true,
  omrScanner: true,
  billingCheckout: true,
  registration: true,
  community: true,
};

const FEATURE_META: Array<{ key: keyof FeatureFlagsConfig; label: string; description: string }> = [
  { key: 'exams', label: 'Live & Model Tests', description: 'Starting a timed exam. Who is in one already can finish and hand in' },
  { key: 'questionBank', label: 'Question Bank & Practice', description: 'University-wise and subject-wise practice sessions' },
  { key: 'aiBhaiya', label: 'Ask Bhaiya AI Tutor', description: 'New questions to the AI tutor. Old conversations stay readable' },
  { key: 'battles', label: '1v1 Quiz Battles', description: 'Real-time multiplayer duels and rematch rooms' },
  { key: 'leaderboard', label: 'Leaderboard & Leagues', description: 'Weekly rankings, XP leagues, and global leaderboards' },
  { key: 'mistakeVault', label: 'Mistake Vault', description: 'Personalized wrong-answer review and spaced repetition' },
  { key: 'studyPlan', label: 'Study Plan & Roadmap', description: 'Daily milestones and target university study schedules' },
  { key: 'mentorSupport', label: 'Human Mentor Support', description: 'New requests to a mentor. Running conversations go on' },
  { key: 'omrScanner', label: 'OMR QR Scanner', description: 'Making and scanning printed answer sheets' },
  { key: 'billingCheckout', label: 'Billing & Checkout', description: 'New checkouts and coupons. A payment already begun can be finished' },
  { key: 'registration', label: 'New User Sign-ups', description: 'Finishing the registration of a new account' },
  { key: 'community', label: 'Community & Circles', description: 'Opening and joining study circles, and sending challenges' },
];

type PendingChange =
  | { kind: 'maintenance'; next: MaintenanceConfig }
  | { kind: 'feature'; key: keyof FeatureFlagsConfig; turnOn: boolean }
  | { kind: 'config'; key: string };

/** What the admin is asked before a change goes live for everyone. */
function questionFor(change: PendingChange | null) {
  if (change?.kind === 'maintenance') {
    return change.next.enabled
      ? {
          title: 'Close Prep404 for every student?',
          description: `Students on the web and in the apps will see only “${change.next.title}” until you turn it off. Anyone in the middle of an exam is interrupted.`,
          confirmLabel: 'Turn on maintenance',
          typeToConfirm: 'MAINTENANCE',
          danger: true,
        }
      : {
          title: 'Open Prep404 again?',
          description: 'Every student gets the app back right away.',
          confirmLabel: 'Turn off maintenance',
        };
  }
  if (change?.kind === 'feature') {
    const { label, description } = FEATURE_META.find((m) => m.key === change.key)!;
    return change.turnOn
      ? { title: `Turn on ${label}?`, description: `Every student gets it right away: ${description}.`, confirmLabel: 'Turn on' }
      : { title: `Turn off ${label} for every student?`, description: `Off within a few seconds, also in older apps: ${description}. Students see that it is switched off for a short while.`, confirmLabel: 'Turn off', danger: true };
  }
  return {
    title: `Overwrite “${change?.key ?? ''}” for every student?`,
    description: `This key runs the ${change?.key === 'features' ? 'feature switches' : 'maintenance screen'}. A wrong value can close the app or its features. The Kill-Switches & Maintenance tab is the safer place to change it.`,
    confirmLabel: 'Overwrite',
    typeToConfirm: 'OVERWRITE',
    danger: true,
  };
}

export function SettingsAndCirclesTab() {
  const [section, setSection] = useState<'flags' | 'config' | 'circles'>('flags');
  const [configs, setConfigs] = useState<any[]>([]);
  const [circles, setCircles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Maintenance & Feature Flags state
  const [maintenance, setMaintenance] = useState<MaintenanceConfig>(DEFAULT_MAINTENANCE);
  const [features, setFeatures] = useState<FeatureFlagsConfig>(DEFAULT_FEATURES);
  const [savingMaintenance, setSavingMaintenance] = useState(false);
  const [savingFeatureKey, setSavingFeatureKey] = useState<string | null>(null);

  /** A change that reaches every learner, waiting for the admin's confirmation. */
  const [pending, setPending] = useState<PendingChange | null>(null);

  // Raw config state
  const [configKey, setConfigKey] = useState('');
  const [configValue, setConfigValue] = useState('');
  const [configPublic, setConfigPublic] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Circles state
  const [slug, setSlug] = useState('');
  const [name, setName] = useState('');
  const [track, setTrack] = useState<(typeof TRACKS)[number]>('engineering');
  const [levelBand, setLevelBand] = useState<'foundation' | 'core' | 'advanced'>('core');
  const [description, setDescription] = useState('');
  const [savingCircle, setSavingCircle] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgList, circleList] = await Promise.all([
        AdminApiClient.fetchAppConfig(),
        AdminApiClient.fetchCommunityCircles(),
      ]);
      setConfigs(cfgList);
      setCircles(circleList);

      const maintRow = cfgList.find((c: any) => c.key === 'maintenance');
      if (maintRow?.value && typeof maintRow.value === 'object') {
        setMaintenance({ ...DEFAULT_MAINTENANCE, ...maintRow.value });
      }
      const featRow = cfgList.find((c: any) => c.key === 'features');
      if (featRow?.value && typeof featRow.value === 'object') {
        setFeatures({ ...DEFAULT_FEATURES, ...featRow.value });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load app settings or community circles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveMaintenance = async (e?: React.FormEvent, nextOverride?: MaintenanceConfig) => {
    if (e) e.preventDefault();
    const payload = nextOverride ?? maintenance;
    setSavingMaintenance(true);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.updateAppConfig('maintenance', payload, true);
      setMaintenance(payload);
      setNotice(
        payload.enabled
          ? 'Maintenance Mode is now ON — students will see the Maintenance Screen.'
          : 'Maintenance Mode is OFF — Prep404 is live for all students.',
      );
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to save maintenance mode');
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleToggleFeature = async (key: keyof FeatureFlagsConfig) => {
    const next: FeatureFlagsConfig = { ...features, [key]: !features[key] };
    setSavingFeatureKey(key);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.updateAppConfig('features', next, true);
      setFeatures(next);
      const label = FEATURE_META.find((m) => m.key === key)?.label ?? key;
      setNotice(`${label} is now ${next[key] ? 'ENABLED' : 'DISABLED'} live across Prep404.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || `Unable to toggle ${key}`);
    } finally {
      setSavingFeatureKey(null);
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    if (pending.kind === 'maintenance') await handleSaveMaintenance(undefined, pending.next);
    else if (pending.kind === 'feature') await handleToggleFeature(pending.key);
    else await handleSaveConfig();
    setPending(null);
  };

  const submitConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const key = configKey.trim();
    if (key === 'maintenance' || key === 'features') setPending({ kind: 'config', key });
    else void handleSaveConfig();
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setError(null);
    setNotice(null);
    try {
      let parsed: unknown = configValue.trim();
      try {
        parsed = JSON.parse(configValue);
      } catch {
        // Keep raw string if not JSON literal
      }
      await AdminApiClient.updateAppConfig(configKey.trim(), parsed, configPublic);
      setNotice(`Saved app_config key "${configKey.trim()}".`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to save app config');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCircle(true);
    setError(null);
    setNotice(null);
    try {
      await AdminApiClient.upsertCommunityCircle({
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        track,
        levelBand,
        description: description.trim() || undefined,
        isActive: true,
      });
      setNotice(`Saved study circle "${name.trim()}".`);
      setSlug('');
      setName('');
      setDescription('');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to save community circle');
    } finally {
      setSavingCircle(false);
    }
  };

  const disabledCount = Object.values(features).filter((v) => !v).length;

  return (
    <section className="space-y-6 pb-20">
      <ConfirmDialog
        open={pending !== null}
        {...questionFor(pending)}
        busy={savingMaintenance || savingFeatureKey !== null || savingConfig}
        onConfirm={() => void confirmPending()}
        onCancel={() => setPending(null)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">App Controls, Feature Flags &amp; Circles</h2>
          <p className="mt-1 text-xs text-slate-400">
            Turn any Prep404 feature ON/OFF live, activate the global Maintenance Screen, or manage backend app_config &amp; study circles.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSection('flags')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              section === 'flags' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Kill-Switches &amp; Maintenance {disabledCount > 0 || maintenance.enabled ? `(${disabledCount + (maintenance.enabled ? 1 : 0)})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setSection('config')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              section === 'config' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Raw Config ({configs.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('circles')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              section === 'circles' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            Community Circles ({circles.length})
          </button>
        </div>
      </div>

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {loading ? (
        <LoadingRows count={4} />
      ) : error ? (
        <ErrorState title="Settings didn't load" description={error} onRetry={() => void loadAll()} />
      ) : section === 'flags' ? (
        <div className="space-y-6">
          {/* Global Maintenance Screen Card */}
          <form
            onSubmit={handleSaveMaintenance}
            className={`space-y-4 rounded-2xl border p-5 ${
              maintenance.enabled
                ? 'border-rose-500/40 bg-rose-500/[0.08]'
                : 'border-white/[0.08] bg-[#1F2937]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-white">Global Maintenance Screen</h3>
                  <ConsoleBadge tone={maintenance.enabled ? 'warning' : 'success'}>
                    {maintenance.enabled ? 'MAINTENANCE ACTIVE' : 'LIVE'}
                  </ConsoleBadge>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Immediately displays a branded maintenance screen to all students on app.prep404.app and mobile apps (delivered via /api/v2/app/bootstrap).
                </p>
              </div>
              <button
                type="button"
                disabled={savingMaintenance}
                onClick={() => setPending({ kind: 'maintenance', next: { ...maintenance, enabled: !maintenance.enabled } })}
                className={`min-h-11 rounded-xl px-4 text-xs font-bold text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                  maintenance.enabled ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {savingMaintenance ? 'Updating…' : maintenance.enabled ? 'Turn OFF Maintenance' : 'Turn ON Maintenance'}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-slate-300">
                Headline
                <input
                  value={maintenance.title}
                  onChange={(e) => setMaintenance({ ...maintenance, title: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
                />
              </label>
              <label className="text-xs text-slate-300">
                Estimated Back Online (ETA)
                <input
                  value={maintenance.eta}
                  onChange={(e) => setMaintenance({ ...maintenance, eta: e.target.value })}
                  placeholder="e.g. Today at 8:00 PM BST"
                  className="mt-1 h-10 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
                />
              </label>
              <div className="flex items-end">
                <ConsoleButton type="submit" loading={savingMaintenance} className="w-full">
                  Save Maintenance Copy
                </ConsoleButton>
              </div>
            </div>
            <label className="block text-xs text-slate-300">
              Message shown to students
              <textarea
                rows={2}
                value={maintenance.message}
                onChange={(e) => setMaintenance({ ...maintenance, message: e.target.value })}
                className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#111827] p-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
              />
            </label>
          </form>

          {/* Feature Kill-Switches Grid */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Application Feature Kill-Switches</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Instantly enable or disable any module if a bug or incident occurs. All changes are logged to the immutable audit trail.
                </p>
              </div>
              <ConsoleBadge tone={disabledCount === 0 ? 'success' : 'warning'}>
                {FEATURE_META.length - disabledCount} / {FEATURE_META.length} Enabled
              </ConsoleBadge>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURE_META.map((feat) => {
                const enabled = features[feat.key];
                const busy = savingFeatureKey === feat.key;
                return (
                  <div
                    key={feat.key}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      enabled
                        ? 'border-white/[0.07] bg-[#111827]'
                        : 'border-amber-400/35 bg-amber-400/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">{feat.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{feat.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={feat.label}
                      disabled={savingFeatureKey !== null}
                      onClick={() => setPending({ kind: 'feature', key: feat.key, turnOn: !enabled })}
                      className={`shrink-0 min-h-11 rounded-full px-3.5 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
                        enabled
                          ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                          : 'bg-rose-500/25 text-rose-200 hover:bg-rose-500/35'
                      }`}
                    >
                      {busy ? '…' : enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : section === 'config' ? (
        <div className="space-y-5">
          <form onSubmit={submitConfig} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
            <h3 className="text-sm font-bold text-white">Set Configuration Key</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                required
                value={configKey}
                onChange={(e) => setConfigKey(e.target.value)}
                placeholder="Key (e.g. billing.coupon_max_percent)"
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
              />
              <input
                required
                value={configValue}
                onChange={(e) => setConfigValue(e.target.value)}
                placeholder='JSON value (e.g. 50 or true or "text")'
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={configPublic}
                    onChange={(e) => setConfigPublic(e.target.checked)}
                    className="h-4 w-4 accent-[#FF7A36]"
                  />
                  <span>Public</span>
                </label>
                <ConsoleButton type="submit" loading={savingConfig}>
                  Save key
                </ConsoleButton>
              </div>
            </div>
          </form>

          {configs.length === 0 ? (
            <EmptyState title="No app_config keys yet" description="Add a validated setting key above." />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#1F2937]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Key</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {configs.map((c) => (
                    <tr key={c.key}>
                      <td className="px-4 py-3 font-mono font-semibold text-white">{c.key}</td>
                      <td className="max-w-md truncate px-4 py-3 font-mono text-slate-300">{JSON.stringify(c.value)}</td>
                      <td className="px-4 py-3">
                        <ConsoleBadge tone={c.is_public ? 'info' : 'neutral'}>{c.is_public ? 'Public' : 'Internal'}</ConsoleBadge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ConsoleButton
                          variant="secondary"
                          onClick={() => {
                            setConfigKey(c.key);
                            setConfigValue(JSON.stringify(c.value));
                            setConfigPublic(Boolean(c.is_public));
                          }}
                        >
                          Load
                        </ConsoleButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <form onSubmit={handleSaveCircle} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
            <h3 className="text-sm font-bold text-white">Create or Update Study Circle</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Slug (e.g. buet-physics-core)"
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 font-mono text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
              />
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Circle name"
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
              />
              <select
                value={track}
                onChange={(e) => setTrack(e.target.value as (typeof TRACKS)[number])}
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
              >
                {TRACKS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                value={levelBand}
                onChange={(e) => setLevelBand(e.target.value as 'foundation' | 'core' | 'advanced')}
                className="h-11 rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white focus:border-[#FF7A36] focus:outline-none"
              >
                <option value="foundation">Foundation</option>
                <option value="core">Core</option>
                <option value="advanced">Advanced</option>
              </select>
              <ConsoleButton type="submit" loading={savingCircle}>
                Save circle
              </ConsoleButton>
            </div>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className="h-11 w-full rounded-xl border border-white/[0.1] bg-[#111827] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FF7A36] focus:outline-none"
            />
          </form>

          {circles.length === 0 ? (
            <EmptyState title="No community circles yet" description="Create a study circle above so learners can join track-matched weekly boards." />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {circles.map((c) => (
                <div key={c.id || c.slug} className="rounded-2xl border border-white/[0.08] bg-[#1F2937] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white">{c.name}</span>
                    <ConsoleBadge tone={c.is_active ? 'success' : 'neutral'}>{c.is_active ? 'Active' : 'Off'}</ConsoleBadge>
                  </div>
                  <div className="text-xs text-slate-400">
                    <span className="font-mono text-slate-300">{c.slug}</span> · {c.track} · {c.level_band}
                  </div>
                  <div className="text-xs font-semibold text-[#FDBA74]">{c.members ?? 0} members</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
