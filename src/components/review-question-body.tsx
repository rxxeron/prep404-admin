import { KaTeXPreview } from './katex-preview';

const plain = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Why a question must not be approved as it stands, or null. */
export function approvalProblem(question: any): string | null {
  const options: any[] = question?.options || [];
  if (options.length < 2) return 'It has fewer than two options.';
  if (options.some((o) => !plain(o.text || ''))) return 'It has an empty option.';
  if (new Set(options.map((o) => plain(o.text))).size < options.length) return 'Two of its options are the same.';
  if (options.filter((o) => o.isCorrect).length !== 1) return 'It does not have exactly one correct option.';
  return null;
}

/** Everything a reviewer has to see before approving: the options, the key and the explanation. */
export function ReviewQuestionBody({ question }: { question: any }) {
  const problem = approvalProblem(question);
  return (
    <div className="mt-3 space-y-2">
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {(question.options || []).map((o: any, i: number) => (
          <li
            key={o.id ?? i}
            className={`flex gap-2 rounded-lg border px-3 py-2 text-xs ${o.isCorrect ? 'border-emerald-300/30 bg-emerald-300/[0.06] text-emerald-100' : 'border-white/[0.07] text-slate-300'}`}
          >
            <span className="font-bold">{String.fromCharCode(65 + i)}.</span>
            <KaTeXPreview content={o.text || '(empty)'} className="min-w-0" />
            {o.isCorrect && <span className="ml-auto shrink-0 font-bold">Correct</span>}
          </li>
        ))}
      </ul>
      {question.explanation
        ? <div className="text-xs leading-relaxed text-slate-300"><span className="font-semibold">Explanation: </span><KaTeXPreview content={question.explanation} className="inline" /></div>
        : <p className="text-xs text-amber-100">No explanation. Learners will not see why the answer is right.</p>}
      {problem && <p role="alert" className="text-xs font-semibold text-rose-200">Cannot be approved: {problem}</p>}
    </div>
  );
}
