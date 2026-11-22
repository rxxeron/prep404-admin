'use client';

import { FormEvent, useState } from 'react';
import { AdminApiClient } from '../lib/api-client';
import { getSupabaseBrowserClient } from '../lib/supabase-client';
import { StaffUser } from '../types/admin';

export function StaffLoginForm({ onLogin }: { onLogin: (user: StaffUser) => void }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      onLogin(await AdminApiClient.login(identifier.trim(), password));
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startGoogleSignIn = async () => {
    setError(null);
    setIsGoogleSubmitting(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (oauthError) throw oauthError;
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to start Google sign-in');
      setIsGoogleSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#111827] px-4 py-12 text-slate-100 sm:px-6">
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#FF7A36]/[0.08] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 h-[30rem] w-[30rem] rounded-full bg-[#542747]/[0.15] blur-3xl" />
      <div className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/[0.09] bg-[#1F2937]/95 shadow-2xl shadow-black/50 md:grid-cols-[0.9fr_1.1fr]">
        <div className="hidden flex-col justify-between border-r border-white/[0.07] bg-gradient-to-br from-[#FF7A36]/[0.08] via-[#542747]/[0.12] to-transparent p-9 md:flex">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF2DF] overflow-hidden shadow-md shadow-[#F28C28]/20 border border-[#F28C28]/20">
              <img src="/prep404_square_logo_cream.png" alt="Prep404 Logo" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="font-semibold text-white">Prep404</div>
              <div className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-slate-400">Operations studio</div>
            </div>
          </div>
          <div>
            <div className="mb-4 h-1 w-10 rounded-full bg-[#FF7A36]" />
            <h2 className="max-w-xs text-2xl font-semibold leading-tight tracking-tight text-white">Support better learning, one exam at a time.</h2>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">Manage trusted question content, admission exams, and student results from one dedicated faculty workspace.</p>
          </div>
          <p className="text-[11px] text-slate-400">Authorized staff access only</p>
        </div>
        <form onSubmit={submit} className="space-y-5 p-6 sm:p-9">
          <div className="md:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF2DF] overflow-hidden shadow-md shadow-[#F28C28]/20 border border-[#F28C28]/20">
              <img src="/prep404_square_logo_cream.png" alt="Prep404 Logo" className="h-full w-full object-contain" />
            </div>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF7A36]">Prep404 staff</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Sign in to your workspace</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">Use your authorized Google account or staff credentials.</p>
          </div>
          <button type="button" onClick={() => void startGoogleSignIn()} disabled={isSubmitting || isGoogleSubmitting} className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/[0.12] bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]" aria-label="Continue with Google as staff">
            <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.82 46.98 31.64 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.56 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
            {isGoogleSubmitting ? 'Connecting to Google…' : 'Continue with Google'}
          </button>
          <div className="flex items-center gap-3" aria-hidden="true"><span className="h-px flex-1 bg-white/[0.08]"/><span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">or staff password</span><span className="h-px flex-1 bg-white/[0.08]"/></div>
          <div className="space-y-4">
            <div>
              <label htmlFor="staff-identifier" className="mb-1.5 block text-xs font-semibold text-slate-300">Work email or username</label>
              <input id="staff-identifier" autoComplete="username" required type="text" value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="h-12 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-4 text-sm text-white outline-none transition-colors placeholder:text-slate-400 focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]" placeholder="name@prep404.com or username" />
            </div>
            <div>
              <label htmlFor="staff-password" className="mb-1.5 block text-xs font-semibold text-slate-300">Password</label>
              <input id="staff-password" autoComplete="current-password" required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="h-12 w-full rounded-xl border border-white/[0.09] bg-[#111827] px-4 text-sm text-white outline-none transition-colors focus:border-[#FF7A36] focus-visible:ring-2 focus-visible:ring-[#FF7A36]" />
            </div>
          </div>
          {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] p-3 text-sm leading-relaxed text-rose-200">{error}</div>}
          <button disabled={isSubmitting || isGoogleSubmitting} className="h-12 w-full rounded-xl bg-[#FF7A36] px-4 text-sm font-bold text-white shadow-lg shadow-[#FF7A36]/25 transition-colors hover:bg-[#e66c2d] disabled:cursor-wait disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36]">{isSubmitting ? 'Signing in…' : 'Sign in securely'}</button>
          <p className="text-center text-[11px] text-slate-400">If you need an account, contact your Prep404 administrator.</p>
        </form>
      </div>
    </main>
  );
}
