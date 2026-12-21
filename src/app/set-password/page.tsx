'use client';

import { FormEvent, useEffect, useState } from 'react';
import { establishSessionFromLink } from '../../lib/set-password';
import { getSupabaseBrowserClient } from '../../lib/supabase-client';

let initPromise: Promise<{ ok: true } | { ok: false; message: string }> | null = null;

function initLinkSession(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (initPromise) return initPromise;
  const supabase = getSupabaseBrowserClient();
  const clearUrl = () => {
    if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  };
  const promise = establishSessionFromLink(supabase.auth, window.location, clearUrl);
  initPromise = promise;
  return promise;
}

export default function SetPasswordPage() {
  const [status, setStatus] = useState<'verifying' | 'ready' | 'invalid'>('verifying');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void initLinkSession().then((res) => {
      if (!active) return;
      if (res.ok) {
        setStatus('ready');
      } else {
        setLinkError(res.message);
        setStatus('invalid');
      }
    });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', window.location.pathname);
        window.location.replace('/');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save your new password. Ask your admin for a new link.');
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111827] px-4 py-10 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-white/[0.09] bg-[#1F2937] p-7 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <span className="mt-3 rounded-full bg-[#FF7A36]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFB68A]">
            Admin Studio
          </span>
          <h1 className="mt-3 text-xl font-semibold text-white">Set your password</h1>
        </div>

        {status === 'verifying' && (
          <div role="status" aria-live="polite" className="py-6 text-center">
            <span aria-hidden="true" className="mx-auto block h-6 w-6 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36] motion-reduce:animate-none" />
            <p className="mt-4 text-sm text-slate-300">Verifying your link…</p>
          </div>
        )}

        {status === 'invalid' && (
          <div className="space-y-4 text-center">
            <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-4 text-sm text-rose-100">
              {linkError}
            </p>
            <a
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Return to Admin sign-in
            </a>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-slate-300">Choose a password for your Prep404 account. You will be signed in to Admin Studio right away.</p>
            <label className="block text-sm text-slate-300">
              New password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              />
            </label>
            <label className="block text-sm text-slate-300">
              Confirm password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 h-11 w-full rounded-lg border border-white/[0.1] bg-[#111827] px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
              />
            </label>
            {formError && (
              <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[0.06] p-3 text-sm text-rose-100">
                {formError}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 w-full rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]"
            >
              {saving ? 'Saving password…' : 'Save password and open Admin'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
