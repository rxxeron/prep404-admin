'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { ConsoleBadge, ConsoleButton, EmptyState, ErrorState, LoadingRows } from './console-ui';

const TRACKS = ['engineering', 'medical', 'du_science', 'du_business', 'du_arts', 'private_university', 'hsc'] as const;

export function SettingsAndCirclesTab() {
  const [section, setSection] = useState<'config' | 'circles'>('config');
  const [configs, setConfigs] = useState<any[]>([]);
  const [circles, setCircles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [configKey, setConfigKey] = useState('');
  const [configValue, setConfigValue] = useState('');
  const [configPublic, setConfigPublic] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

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
    } catch (err: any) {
      setError(err?.message || 'Unable to load app settings or community circles');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-white">App Settings &amp; Community Circles</h2>
          <p className="mt-1 text-xs text-slate-400">
            Manage live backend feature settings (/api/v2/management/app-config) and study circles (/api/v2/management/community/circles).
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSection('config')}
            className={`min-h-11 rounded-xl px-4 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] ${
              section === 'config' ? 'bg-[#FF7A36] text-white' : 'border border-white/[0.12] bg-[#1F2937] text-slate-200'
            }`}
          >
            App Settings ({configs.length})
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
      ) : section === 'config' ? (
        <div className="space-y-5">
          <form onSubmit={handleSaveConfig} className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#1F2937] p-5">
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
                placeholder="JSON value (e.g. 50 or true or &quot;text&quot;)"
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
