// A reviewer must see what they approve, an exam is built from approved questions only, and a refused coupon keeps the page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const question = (texts, more = {}) => ({ id: 'q-1', explanation: 'Because F = ma.', options: texts.map((text, i) => ({ id: 'ABCD'[i], text, isCorrect: i === 1 })), ...more });

test('the review card shows options, key and explanation, and names what blocks approval', async () => {
  const { ReviewQuestionBody, approvalProblem } = await import('../src/components/review-question-body.tsx');
  const ui = await mount(ReviewQuestionBody, { question: question(['joule', 'newton']) }, () => answer({}));
  assert.match(ui.text(), /A\.\s*joule.*B\.\s*newton\s*Correct.*Because F = ma/);
  assert.doesNotMatch(ui.text(), /Cannot be approved/);
  assert.equal(approvalProblem(question(['P', 'p'])), null, 'capital and small letters differ in science');
  assert.match(approvalProblem(question(['same', ' same '])), /Two of its options are the same/);
  assert.match(approvalProblem(question(['one', ''])), /empty option/);
  assert.match(approvalProblem(question(['one'])), /fewer than two/);
  assert.match(approvalProblem({ options: [{ text: 'a' }, { text: 'b' }] }), /exactly one correct/);
  const bare = await mount(ReviewQuestionBody, { question: question(['a', 'b'], { explanation: '' }) }, () => answer({}));
  assert.match(bare.text(), /No explanation/);
});

test('the exam builder asks the server for approved questions only', async () => {
  const { ExamDeployModal } = await import('../src/components/exam-deploy-modal.tsx');
  const asked = [];
  await mount(ExamDeployModal, { onClose() {}, onDeploy() {} }, (url) => { asked.push(new URL(url)); return answer({ questions: [], total: 0 }); });
  const bank = asked.filter((u) => u.pathname.endsWith('/management/questions'));
  assert.ok(bank.length > 0);
  assert.ok(bank.every((u) => u.searchParams.get('status') === 'approved' && u.searchParams.get('offset') === '0'));
});

test('a past end date is refused, and a server refusal keeps the coupon list on screen', async () => {
  const { CouponsPanel } = await import('../src/components/coupons-panel.tsx');
  let posts = 0;
  const ui = await mount(CouponsPanel, {}, (_url, init) => {
    if (init?.method === 'POST') { posts++; return new Response(JSON.stringify({ error: 'invalid_request', issues: [{ message: 'code is too short' }] }), { status: 400 }); }
    return answer({ coupons: [{ code: 'HSC26', kind: 'percent', value: 20, is_active: true, ends_at: '2099-01-01T00:00:00Z' }] });
  });
  const form = ui.host.querySelector('form');
  await ui.fill(form.querySelector('input[placeholder*="SPRING27"]'), 'ABCD');
  const ends = form.querySelector('input[type="datetime-local"]');
  await ui.fill(ends, '2020-01-01T10:00');
  await ui.submit(form);
  assert.equal(posts, 0);
  assert.match(ui.text(), /end date in the future/);
  await ui.fill(ends, '2099-01-01T10:00');
  await ui.submit(form);
  await ui.settle();
  assert.equal(posts, 1);
  assert.match(ui.text(), /code is too short/);
  assert.match(ui.text(), /HSC26/);
  assert.doesNotMatch(ui.text(), /Coupons didn't load/);
});

test('the accessibility button stays clear of the phone menu, and on screen when the screen is very short', () => {
  const bar = readFileSync(new URL('../src/components/access-bar.tsx', import.meta.url), 'utf8');
  const places = [...bar.matchAll(/className="([^"]*\baccess-bar\b[^"]*)"/g)].map((m) => m[1].split(' '));
  assert.equal(places.length, 2, 'the closed button and the open toolbar');
  for (const place of places) {
    for (const rule of ['fixed', 'bottom-[min(calc(5rem+env(safe-area-inset-bottom)),calc(100dvh-4rem))]', 'lg:bottom-4']) assert.ok(place.includes(rule), rule);
  }
});
