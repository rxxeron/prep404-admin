// Blocking asks for a reason first, and a refusal is shown instead of looking like success.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

test('block and unblock', async () => {
  const { LearnersDirectoryTab } = await import('../src/components/learners-directory-tab.tsx');
  const id = '11111111-1111-4111-8111-111111111111';
  let status = 'active'; let refuse = true; const sent = [];
  const ui = await mount(LearnersDirectoryTab, {}, (url, init) => {
    if (init?.method !== 'POST') return answer({ learners: [{ id, display_name: 'Mitu', status }], total: 1 });
    sent.push([new URL(url).pathname, JSON.parse(init.body)]);
    if (refuse) return new Response(JSON.stringify({ error: 'is_staff', message: 'this person is staff' }), { status: 409 });
    status = JSON.parse(init.body).status;
    return answer({ status });
  });
  await new Promise((done) => setTimeout(done, 350)); await ui.settle();
  const form = () => ui.host.querySelector('[role="dialog"] form');
  await ui.click(ui.button('Block'));
  await ui.submit(form());
  assert.equal(sent.length, 0, 'no reason, nothing sent');
  await ui.fill(form().querySelector('textarea'), 'cheating in exams');
  await ui.submit(form()); await ui.settle();
  assert.match(form().textContent, /this person is staff/);
  refuse = false;
  await ui.submit(form()); await ui.settle();
  assert.equal(form(), null);
  assert.deepEqual(sent.at(-1), [`/api/v2/management/learners/${id}/status`, { status: 'suspended', reason: 'cheating in exams' }]);
  assert.match(ui.text(), /Blocked/);
  assert.ok(ui.button('Unblock'));
  await ui.unmount();
});
