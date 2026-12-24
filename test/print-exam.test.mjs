// 23 Dec, live: "Print OMR & Paper" printed two rejected test questions from the bank instead of the exam.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const exam = {
  id: 'eef38053-b55a-40c8-a078-0243dce7f61d', slug: 'daily-sprint', title: 'Daily sprint', track: 'daily_live', durationMinutes: 40, totalMarks: 40,
  negativeMark: 0, questionCount: 40, startsAt: '2027-01-05T10:00:00.000Z', endsAt: '2027-01-05T12:00:00.000Z', status: 'live',
};
const own = ['one', 'two'].map((n) => ({ id: n, stem: `Exam question ${n}`, options: [{ text: 'a', isCorrect: true }, { text: 'b' }] }));

async function print(paper) {
  const { OMRPrintModal } = await import('../src/components/omr-print-modal.tsx');
  const asked = [];
  const ui = await mount(OMRPrintModal, { exam, onClose() {} }, (url) => {
    asked.push(url);
    if (url.endsWith(`/management/exams/${exam.id}`)) return paper();
    return answer({ questions: [{ id: 'bank', stem: 'A question from the bank', options: [] }], total: 1 });
  });
  const [, mode] = ui.host.querySelectorAll('select');
  return { ui, asked, mode, choices: () => [...mode.options].filter((o) => !o.disabled).map((o) => o.value) };
}

test('an exam with its own paper prints exactly that paper', async () => {
  const { ui, mode, choices } = await print(() => answer({ questions: own }));
  assert.match(ui.text(), /Exam question one/); assert.match(ui.text(), /There are 2 questions/);
  assert.deepEqual([mode.value, choices()], ['both', ['both', 'omr', 'booklet']]);
});

test('an exam that draws a paper per learner offers the answer sheet only, and says why', async () => {
  const { ui, asked, mode, choices } = await print(() => answer({ questions: [] }));
  assert.match(ui.text(), /different set of questions/);
  assert.deepEqual([mode.value, choices()], ['omr', ['omr']]);
  assert.doesNotMatch(ui.text(), /from the bank|sample stem|There are/);
  assert.equal(asked.length, 1, 'the bank is not asked for other questions');
});

test('when the paper does not load, no other questions are printed in its place', async () => {
  const { ui, choices } = await print(() => refused());
  assert.match(ui.text(), /booklet can’t be printed/);
  assert.deepEqual(choices(), ['omr']);
  assert.doesNotMatch(ui.text(), /from the bank|sample stem/);
});
