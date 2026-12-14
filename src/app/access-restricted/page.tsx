import Link from 'next/link';

export default function AdminAccessRestrictedPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] px-4 py-12 text-slate-100">
      <section className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/[0.09] bg-[#1F2937] shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#2A1225] px-6 py-4">
          <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <span className="rounded-full bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-200">
            403 Restricted
          </span>
        </div>

        <div className="space-y-5 p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300/20 bg-amber-300/10 text-amber-200">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="2">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 1 1 8 0v4" />
              </svg>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FF7A36]">
                Authorized Operations Only
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
                Access Restricted
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                This admin area requires an elevated Prep404 operations role. Teachers, question setters, and mentors should use their dedicated portals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#e66c2d]"
            >
              Return to Admin Sign In
            </Link>
            <a
              href="https://staff.prep404.app"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.06]"
            >
              Open Staff Portal
            </a>
            <a
              href="https://mentor.prep404.app"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.06]"
            >
              Open Mentor Portal
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
