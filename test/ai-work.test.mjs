import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const { AiWorkPanel } = await import('../src/components/ai-work-panel.tsx');
const { outcome, stepWords } = await import('../src/lib/ai-work.ts');
const { canAccessAdminTab, adminTabForSection, PORTAL_TAB_CATALOG } = await import('../src/lib/role-access.ts');

const at = '2026-12-26T04:00:00.000Z';
const q = (n) => ({ questionId: `q${n}`, version: 1, stem: `Box ${n}, $F = ma$`, options: ['4', '6', '8', '9'], correct: 1, chosen: 2 });
const check = (over = {}) => ({ id: 'c1', topicId: 7, subjectCode: 'physics', status: 'found', cause: 'formula', text: { en: 'You leave out friction.', bn: 'তুমি ঘর্ষণ বাদ দিচ্ছ।' }, evidence: ['q1', 'q2'], closed: ['q1'],
  questions: [q(1), q(2), q(3)], model: 'v4', tokens: 900, ms: 9000, createdAt: at, finishedAt: at, fixedAt: null, deniedAt: null, replaced: false,
  steps: [{ what: 'grouped', at, mistakes: 3 }, { what: 'asked', at, ms: 6200, said: 'formula' }, { what: 'predicted', at, ms: 1100, right: 2, of: 3 }, { what: 'proven', at }, { what: 'closed', at, closed: 1, of: 2 }], ...over });
const totals = { checks: 1, found: 1, unsure: 0, failed: 0, waiting: 0, fixed: 0, denied: 0 };
const tree = { tree: [{ id: 1, code: 'physics', name: 'Physics', chapters: [{ id: 1, name: 'Dynamics', topics: [{ id: 7, code: 'n', name: 'Newton’s laws' }] }] }] };
const api = (work) => (url) => (url.includes('/management/ai/mistake-checks') ? work() : url.includes('/curriculum/tree') ? answer(tree) : answer({}));

test('a check reads as a story, and every step says who did it', async () => {
  const ui = await mount(AiWorkPanel, {}, api(() => answer({ totals, items: [check()] }))); const text = ui.text();
  for (const words of [/Newton’s laws/, /Calculated3 wrong answers in this topic were put together/, /AIRead them with the options the student chose\. It says: wrong or incomplete formula \(6\.2 s\)/, /AITested: from the reason alone, .* 2 of 3 of them \(1\.1 s\)/, /CalculatedThe reason passed the test/, /StudentGot a new question right: 1 of 2/,
    /You leave out friction\./, /তুমি ঘর্ষণ/, /Chose B: 6/, /Right answer A: 4/, /Shows the cause, closed since/, /Cause found/]) assert.match(text, words);
  await ui.unmount();
});

test('nothing yet, no access and a lost connection each say so', async () => {
  let ui = await mount(AiWorkPanel, {}, api(() => answer({ totals: { ...totals, checks: 0, found: 0 }, items: [] }))); assert.match(ui.text(), /has not checked any mistakes yet/); await ui.unmount();
  ui = await mount(AiWorkPanel, {}, api(refused)); assert.match(ui.text(), /could not be read/); assert.doesNotMatch(ui.text(), /Topics checked/, 'no zeros for what is not known'); await ui.unmount();
  let down = false; ui = await mount(AiWorkPanel, {}, api(() => (down ? refused() : answer({ totals, items: [check()] })))); down = true; await ui.click(ui.button('Refresh')); assert.match(ui.text(), /from before/); assert.match(ui.text(), /Newton’s laws/); await ui.unmount();
});

test('every end and every step has words', () => {
  assert.deepEqual([check({ fixedAt: at }), check({ deniedAt: at }), check(), check({ status: 'waiting' }), check({ status: 'working' }), check({ status: 'unsure' }), check({ status: 'failed' })].map((c) => outcome(c).label), ['Fixed', 'Not their problem', 'Cause found', 'In line', 'AI is reading', 'No clear cause', 'No answer']);
  assert.match(stepWords({ what: 'asked', at, said: 'refused', problem: 'it gave an answer away' }).text, /refused, because it gave an answer away/); assert.match(stepWords({ what: 'no_answer', at, reason: 'timeout' }).text, /took too long/);
});

test('the page has its own address, for those who may read the logs', () => {
  assert.equal(adminTabForSection('ai-at-work'), 'aiWork'); assert.ok(PORTAL_TAB_CATALOG.admin.some((t) => t.id === 'aiWork')); assert.equal(typeof canAccessAdminTab, 'function');
});
