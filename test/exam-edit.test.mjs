// Editing a draft exam must save what the admin changed, say what cannot change, and never wipe a paper that did not load.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';
import { marksPerQuestion, savedTotalMarks } from '../src/lib/exam-marks.ts';

const id = 'eef38053-b55a-40c8-a078-0243dce7f61d';
const exam = {
  id, slug: 'model-test', title: 'Model test', track: 'daily_live', durationMinutes: 30, totalMarks: 2, negativeMark: 0.25, questionCount: 2,
  startsAt: '2027-01-05T10:00:00.000Z', endsAt: '2027-01-05T12:00:00.000Z', status: 'draft', isDraft: true, targetUniversityId: 'BRAC',
};
const questions = ['q-1', 'q-2'].map((q) => ({ id: q, stem: `Question ${q}`, options: [{ text: 'a', isCorrect: true }, { text: 'b' }] }));

async function editor(paper) {
  const { ExamDeployModal } = await import('../src/components/exam-deploy-modal.tsx');
  const saved = [];
  const state = { paper };
  let closed = 0;
  const ui = await mount(ExamDeployModal, { initialExam: exam, targets: [{ id: 'BRAC', code: 'BRAC', name: 'BRAC University' }], onClose() { closed++; }, onDeploy() {} }, (url, init) => {
    if (init?.method === 'PUT') { saved.push(JSON.parse(init.body)); return answer({ id }); }
    if (url.endsWith(`/management/exams/${id}`)) return state.paper();
    return answer({ questions: [], total: 0, institutions: [], units: [] });
  });
  return { ui, saved, state, closed: () => closed };
}

test('marks per question follow the total, and a total that cannot be stored exactly is known', () => {
  assert.equal(marksPerQuestion(50, 25), 2);
  assert.equal(marksPerQuestion(5, 100), 0.25);
  assert.equal(marksPerQuestion(0, 10), 1);
  assert.equal(savedTotalMarks(50, 30), 50.1);
  assert.equal(savedTotalMarks(60, 30), 60);
});

test('new total marks are saved; university and track are shown as fixed', async () => {
  const { ui, saved, closed } = await editor(() => answer({ questions }));
  const locked = [...ui.host.querySelectorAll('select')].filter((s) => s.disabled);
  assert.deepEqual(locked.map((s) => s.value), ['BRAC', 'daily_live']);
  assert.match(ui.text(), /university and track are fixed/);
  assert.equal(ui.button('Save as Draft'), undefined);
  const total = ui.host.querySelector('input[max="2000"]');
  await ui.fill(total, '0.3');
  assert.match(ui.text(), /will be out of 0\.5\./);
  await ui.fill(total, '10');
  assert.doesNotMatch(ui.text(), /do not divide evenly/);
  await ui.click(ui.button('Save changes'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].marksPerCorrect, 5);
  assert.deepEqual(saved[0].questionIds, ['q-1', 'q-2']);
  assert.equal(closed(), 1);
});

test('a paper that did not load cannot be overwritten', async () => {
  const { ui, saved, state } = await editor(refused);
  assert.match(ui.text(), /questions did not load\. Saving is off/);
  assert.equal(ui.button('Save changes').disabled, true);
  state.paper = () => answer({ questions });
  await ui.click(ui.button('Try again'));
  assert.equal(ui.button('Save changes').disabled, false);
  assert.equal(saved.length, 0);
});

test('clearing the exam window is refused, not silently ignored', async () => {
  const { ui, saved } = await editor(() => answer({ questions }));
  await ui.click(ui.button('Draft Only'));
  await ui.click(ui.button('Save changes'));
  assert.match(ui.text(), /needs both an opening and a closing time/);
  assert.equal(saved.length, 0);
});
