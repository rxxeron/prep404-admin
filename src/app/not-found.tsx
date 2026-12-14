import Link from 'next/link';

export default function AdminNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0B1120] px-4 py-12 text-slate-100">
      <section className="w-full max-w-xl overflow-hidden rounded-3xl border border-white/[0.09] bg-[#1F2937] shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#2A1225] px-6 py-4">
          <img src="/prep404_horizontal_light_text.png" alt="Prep404" className="h-9 w-auto object-contain" />
          <span className="rounded-full bg-[#FF7A36]/20 px-3 py-1 text-[11px] font-bold text-[#FF9B66]">
            HTTP 404
          </span>
        </div>

        <div className="space-y-5 p-8 text-center">
          <div className="mx-auto inline-flex items-baseline gap-2 rounded-2xl border border-white/10 bg-[#111827] px-7 py-3.5">
            <span className="font-display text-5xl font-extrabold tracking-tight text-white">4</span>
            <span className="font-display text-5xl font-extrabold tracking-tight text-[#FF7A36]">04</span>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#FF7A36]">
              Admin route not found
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Failure not found — just this page
            </h1>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-400">
              The admin module or record you requested doesn&apos;t exist on admin.prep404.app.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#FF7A36] px-5 text-sm font-bold text-white transition hover:bg-[#e66c2d]"
            >
              Return to Admin Studio
            </Link>
            <a
              href="https://prep404.app"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 px-5 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.06]"
            >
              Go to Prep404.app
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
