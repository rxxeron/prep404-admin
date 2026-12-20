'use client';

import { useEffect, useState } from 'react';
import { AdminApiClient } from '../../../lib/api-client';
import { getSupabaseBrowserClient } from '../../../lib/supabase-client';

let googleStaffCallback: Promise<void> | null = null;

function completeGoogleStaffSignIn(): Promise<void> {
  if (googleStaffCallback) return googleStaffCallback;

  const callback = (async () => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('error')) {
      throw new Error('Google sign-in was cancelled or could not be completed.');
    }
    const code = params.get('code');
    if (!code) throw new Error('Google did not return a sign-in code. Start again from the Admin sign-in page.');

    const supabase = getSupabaseBrowserClient();
    const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;
    if (!data.session?.access_token) throw new Error('Supabase did not return a verified Google session.');

    try {
      // Google sign-in repairs a stale staff role too, like email sign-in
      AdminApiClient.setSessionFromSupabase(await AdminApiClient.syncedSession(data.session));
    } catch (loginError) {
      await supabase.auth.signOut({ scope: 'local' });
      throw loginError;
    }

    window.location.replace('/');
  })();

  googleStaffCallback = callback;
  void callback.catch(() => {
    if (googleStaffCallback === callback) googleStaffCallback = null;
  });
  return callback;
}

export default function GoogleStaffCallbackPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void completeGoogleStaffSignIn().catch((callbackError: unknown) => {
      if (active) setError(callbackError instanceof Error ? callbackError.message : 'Google staff sign-in failed.');
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#111827] px-4 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-white/[0.09] bg-[#1F2937] p-7 text-center shadow-2xl">
        {error ? (
          <>
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-300/10 text-lg font-bold text-rose-200" aria-hidden="true">!</div>
            <h1 className="mt-4 text-lg font-semibold text-white">Staff access not completed</h1>
            <p role="alert" className="mt-2 text-sm leading-relaxed text-rose-100">{error}</p>
            <a href="/" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white shadow-md shadow-[#FF7A36]/20 hover:bg-[#e66c2d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">Return to Admin sign-in</a>
          </>
        ) : (
          <div role="status" aria-live="polite">
            <span aria-hidden="true" className="mx-auto block h-6 w-6 animate-spin rounded-full border-2 border-[#FF7A36]/30 border-t-[#FF7A36] motion-reduce:animate-none" />
            <h1 className="mt-4 text-lg font-semibold text-white">Verifying staff access</h1>
            <p className="mt-2 text-sm text-slate-400">Checking your Google identity against the active staff directory…</p>
          </div>
        )}
      </section>
    </main>
  );
}
