'use client';

const STAGES = [
  { label: 'Paste data', note: 'CSV, TSV or JSON array' },
  { label: 'Sanitize LaTeX', note: 'Auto-wrap Bengali math' },
  { label: 'Map taxonomy', note: 'Defaults + item overrides' },
  { label: 'Validate', note: 'Preview parsed questions' },
  { label: 'Human review', note: 'Required before publish' },
  { label: 'Publish', note: 'Only after approval' },
];

const CAPABILITIES = ['CSV / TSV / JSON paste', 'Auto-wrap Bengali LaTeX', 'Taxonomy defaults', 'Validation preview', 'Review before publish'];

/** Data ingestion studio (Figma W5). Imports run through the bulk-import modal. */
export function DataIngestionTab({ onStartImport, lastImportNotice }: { onStartImport: () => void; lastImportNotice?: string | null }) {
  return (
    <section aria-labelledby="ingestion-heading" className="space-y-5">
      <header>
        <h2 id="ingestion-heading" className="font-display text-2xl font-bold text-[#2A1225] dark:text-white">Data ingestion</h2>
        <p className="mt-1 text-sm text-[#7A6470] dark:text-slate-400">Import structured questions by pasting CSV, TSV, or JSON arrays. Nothing goes live without a human review.</p>
      </header>

      <button
        type="button"
        onClick={onStartImport}
        className="block w-full rounded-3xl border-2 border-dashed border-[#FF7A36]/70 bg-[#FFF3E6] p-7 text-left transition-colors hover:bg-[#FFEBD6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF7A36] dark:bg-white/[0.03] dark:hover:bg-white/[0.05] min-h-11"
      >
        <span className="font-display block text-xl font-bold text-[#2A1225] dark:text-white">Paste CSV, TSV, or JSON data</span>
        <span className="mt-1 block text-sm text-[#7A6470] dark:text-slate-400">Opens Bulk Question Ingestion & LaTeX Sanitizer modal · Comma, tab, or JSON arrays supported</span>
        <span className="mt-4 flex flex-wrap gap-2">
          {CAPABILITIES.map((c) => (
            <span key={c} className="rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#542747] shadow-sm dark:bg-white/[0.06] dark:text-slate-200">{c}</span>
          ))}
        </span>
      </button>

      <ol className="grid grid-cols-2 gap-3 rounded-2xl border border-[#F1E4D6] bg-white p-4 sm:grid-cols-3 xl:grid-cols-6 dark:border-white/[0.08] dark:bg-[#1A0E18]" aria-label="Pipeline stages">
        {STAGES.map((stage, i) => (
          <li key={stage.label} className={`rounded-xl p-3 ${i === 4 ? 'bg-[#FFE9D6] dark:bg-[#FF7A36]/15' : i === 5 ? 'bg-[#FBF5EF] dark:bg-white/[0.04]' : 'bg-[#E3F5EA] dark:bg-emerald-400/10'}`}>
            <span className="block text-sm font-semibold text-[#2A1225] dark:text-white">{stage.label}</span>
            <span className="mt-0.5 block text-[11px] text-[#7A6470] dark:text-slate-400">{stage.note}</span>
          </li>
        ))}
      </ol>

      <div className="rounded-2xl border border-[#F1E4D6] bg-white p-5 dark:border-white/[0.08] dark:bg-[#1A0E18]">
        <h3 className="font-display text-base font-bold text-[#2A1225] dark:text-white">Recent batches</h3>
        {lastImportNotice ? (
          <p role="status" className="mt-3 rounded-xl bg-[#E3F5EA] p-3 text-sm text-[#17663F]">{lastImportNotice}</p>
        ) : (
          <p className="mt-3 text-sm text-[#7A6470] dark:text-slate-400">No batches in this session yet. Imported questions land in the review queue, where a reviewer approves them before they publish.</p>
        )}
      </div>
    </section>
  );
}
