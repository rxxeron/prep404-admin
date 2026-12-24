// A question whose printed answer contradicts the stored key: the reviewer sees why it is in the list, and settles it with one tap.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const NOTE = 'The book prints A as the answer, the bank marks D. Which one is right?';

test('only a note that names one letter each gets the two buttons', async () => {
  const { doubtfulKey } = await import('../src/components/key-choice.tsx');
  assert.deepEqual(doubtfulKey(NOTE), { book: 'A', bank: 'D' });
  for (const other of [undefined, null, '', 'The key looks wrong', 'The book prints B and D as the answer, the bank marks C. Which one is right?', 'The book prints A as the answer, the bank marks none. Which one is right?']) assert.equal(doubtfulKey(other), null);
});

test('one tap sets the key, and a refusal stays on the card', async () => {
  const { KeyChoice } = await import('../src/components/key-choice.tsx');
  const sent = [], done = []; let refuse = true;
  const ui = await mount(KeyChoice, { question: { id: 'q-1', version: 2, reviewNotes: NOTE }, onDone: (id) => done.push(id) }, (url, init) => {
    sent.push([new URL(url).pathname, JSON.parse(init.body)]);
    return refuse ? new Response(JSON.stringify({ error: 'version_changed', message: 'the question is now at version 3; reload it before reviewing' }), { status: 409 }) : answer({ version: 3 });
  });
  await ui.click(ui.button('A is right'));
  assert.deepEqual(sent, [['/api/v2/management/questions/q-1/key', { correct: 1, version: 2 }]]);
  assert.match(ui.text(), /version 3/); assert.deepEqual(done, []);
  refuse = false; await ui.click(ui.button('D is right'));
  assert.deepEqual(sent[1][1], { correct: 4, version: 2 }); assert.deepEqual(done, ['q-1']);
  const none = await mount(KeyChoice, { question: { id: 'q-2', version: 1 }, onDone() {} }, () => answer({}));
  assert.equal(none.host.querySelector('button'), null);
});

test('the review list carries the note', async () => {
  const { AdminApiClient } = await import('../src/lib/api-client.ts');
  globalThis.fetch = async () => answer({ items: [{ id: 'q-1', version: 2, stem: 'Q', status: 'in_review', options: [{ position: 1, body: 'x', isCorrect: true }], review_note: NOTE }, { id: 'q-2', version: 1, stem: 'R', status: 'in_review', options: [], review_note: null }], next: null });
  const list = await AdminApiClient.fetchOpsTab('review', { reviewStatus: 'under_review' });
  assert.deepEqual(list.questions.map((q) => q.reviewNotes), [NOTE, undefined]);
});
