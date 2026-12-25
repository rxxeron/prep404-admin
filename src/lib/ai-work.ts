/** The AI's work on learners' mistakes, step by step, in plain words. */
import { reasonWords, seconds } from './log-lines';

export interface AiStep { what: string; at: string; ms?: number; model?: string; said?: string; problem?: string; mistakes?: number; closed?: number; of?: number; right?: number; reason?: string }
export interface AiCheck {
  id: string; topicId: number; subjectCode: string; status: 'waiting' | 'working' | 'found' | 'unsure' | 'failed'; cause: string | null; text: { en: string; bn: string } | null;
  evidence: string[]; closed: string[]; questions: Array<{ questionId: string; stem: string; options: string[]; correct: number; chosen: number }>;
  steps: AiStep[]; model: string | null; tokens: number; ms: number | null; createdAt: string; finishedAt: string | null; fixedAt: string | null; deniedAt: string | null; replaced: boolean;
}
export interface AiWork { totals: { checks: number; found: number; unsure: number; failed: number; waiting: number; fixed: number; denied: number }; items: AiCheck[] }

export const CAUSES: Record<string, string> = { idea: 'does not know the idea', formula: 'wrong or incomplete formula', slip: 'slip in the working', misread: 'misread the question' };
const said = (s: AiStep) => (s.said === 'unsure' ? 'no clear cause' : s.said === 'refused' ? `an answer we refused, because ${s.problem ?? 'it failed a check'}` : CAUSES[s.said ?? ''] ?? 'an answer');

/** Who did a step: the model, a rule in our own code, or the student. */
export type Doer = 'AI' | 'Calculated' | 'Student';
export function stepWords(s: AiStep): { who: Doer; text: string; time: string | null } {
  const time = seconds(s.ms);
  switch (s.what) {
    case 'grouped': return { who: 'Calculated', text: `${s.mistakes ?? 'Several'} wrong answers in this topic were put together`, time };
    case 'asked': return { who: 'AI', text: `Read them with the options the student chose. It says: ${said(s)}`, time };
    case 'predicted': return { who: 'AI', text: `Tested: from the reason alone, without seeing the student’s choices, it worked out ${s.right ?? 0} of ${s.of ?? 0} of them`, time };
    case 'proven': return { who: 'Calculated', text: 'The reason passed the test, so the student sees it', time };
    case 'not_shown': return { who: 'Calculated', text: 'No reason passed the test, so the student is told nothing', time };
    case 'no_answer': return { who: 'AI', text: `Gave no answer: ${reasonWords(s.reason)}`, time };
    case 'closed': return { who: 'Student', text: `Got a new question right: ${s.closed} of ${s.of} mistakes closed`, time };
    case 'fixed': return { who: 'Student', text: `Got new questions right: all ${s.of} mistakes closed`, time };
    case 'denied': return { who: 'Student', text: 'Said this is not their problem', time };
    default: return { who: 'Calculated', text: s.what.replaceAll('_', ' '), time };
  }
}
export function outcome(c: AiCheck): { label: string; tone: 'success' | 'warning' | 'neutral' | 'error' } {
  if (c.fixedAt) return { label: 'Fixed', tone: 'success' };
  if (c.deniedAt) return { label: 'Not their problem', tone: 'warning' };
  if (c.status === 'found') return { label: 'Cause found', tone: 'success' };
  if (c.status === 'waiting') return { label: 'In line', tone: 'neutral' };
  if (c.status === 'working') return { label: 'AI is reading', tone: 'neutral' };
  return c.status === 'failed' ? { label: 'No answer', tone: 'error' } : { label: 'No clear cause', tone: 'neutral' };
}
