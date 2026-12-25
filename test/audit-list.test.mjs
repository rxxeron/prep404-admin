import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const { auditActionLabel } = await import('../src/lib/audit-labels.ts');
const { ChangesPanel } = await import('../src/components/changes-panel.tsx');
const { OwnErrors } = await import('../src/components/own-errors.tsx');
const { changesOf, onlyLooked, pageWithChanges, whereOf } = await import('../src/lib/audit-changes.ts');
const { groupErrors } = await import('../src/lib/log-lines.ts');

test('audit codes read as what happened', () => {
  for (const [code, words] of [
    ['question.approve', 'Question approved'],
    ['coupon.deactivate', 'Coupon switched off'],
    ['cohort.member_revoke', 'Cohort member removed'],
    ['exam_schedule.update', 'Exam schedule updated'],
    ['learner.attempts_view', 'Learner attempts viewed'],
    ['payment.approve_proposed', 'Payment approve proposed'],
    ['something.new_here', 'Something new here'],
    ['content:exam.draft_edit', 'Exam draft edited'],
    ['content:exam.incident.status', 'Exam incident status changed'],
    ['billing:cohort.member_revoke', 'Cohort member removed'],
  ]) assert.equal(auditActionLabel(code), words);
});

const id = '9ce46237-0000-4000-8000-000000000000';
const row = (over = {}) => ({ id: '9', action: 'content:exam.reschedule', actor_id: 'a1', actor_name: 'Nadia', actor_role: 'content_lead', target_type: 'exam', target_id: id, before: { title: 'Daily 12', opensAt: '2026-12-22T09:30:00Z', isRanked: true }, after: { title: 'Daily 12', opensAt: '2026-12-23T09:30:00Z', isRanked: false }, ip: '10.0.0.7', at: '2026-12-22T09:30:00Z', ...over });
const page = (items, next = null) => answer({ items, next });

test('only what is different counts as a change, and nothing secret is shown', () => {
  assert.deepEqual(changesOf(row()).map((c) => [c.field, c.before === null]), [['Opens at', false], ['Is ranked', false]]); assert.deepEqual(changesOf(row()).at(-1), { field: 'Is ranked', before: 'yes', after: 'no' });
  assert.deepEqual(changesOf(row({ before: null, after: { status: 'rejected', note: 'Two right answers', tags: ['a', 'b'] } })), [{ field: 'Status', before: null, after: 'rejected' }, { field: 'Note', before: null, after: 'Two right answers' }, { field: 'Tags', before: null, after: 'a, b' }]);
  assert.deepEqual(changesOf(row({ before: { name: 'Old', price: 5 }, after: { name: 'New' } })), [{ field: 'Name', before: 'Old', after: 'New' }], 'what is not mentioned was not touched');
  assert.deepEqual(changesOf(row({ before: { deviceKey: 1, apiKey: 'abc' }, after: { apiKey: 'xyz' } })), [{ field: 'Api key', before: null, after: 'changed (not shown)' }]);
  assert.deepEqual(changesOf(row({ before: { name: 'Gone' }, after: null })), [{ field: 'Name', before: 'Gone', after: 'removed' }]); assert.deepEqual(changesOf(row({ before: null, after: null })), []);
  assert.deepEqual([whereOf('content:exam.publish'), whereOf('staff.upsert'), whereOf('ai:ai_report.review')], ['Questions & exams', 'Accounts & staff', 'AI tutor']);
});

test('a change says who, what, where and what it was before; older ones are added; one person can be followed', async () => {
  const asked = []; const ui = await mount(ChangesPanel, {}, (url) => { const q = Object.fromEntries(new URL(url, 'http://x').searchParams); asked.push(q); return q.before ? page([row({ id: '3', action: 'billing:coupon.create', actor_id: 'a2', actor_name: 'Omar', actor_role: 'admin', target_type: 'coupon', target_id: 'EID', before: null, after: { percent: 20 } })]) : page([row()], '9'); });
  assert.match(ui.text(), /Exam reschedule[d]?.*Nadia \(content lead\) in Questions & exams, exam Daily 12, from 10\.0\.0\.7.*Is rankedyes →became no/);
  await ui.click(ui.button('Show older changes')); assert.equal(asked.at(-1).before, '9'); assert.match(ui.text(), /Coupon created.*Omar \(admin\) in Payments, coupon EID.*Percent20/); assert.equal(ui.button('Show older changes'), undefined);
  const [who, where] = ui.host.querySelectorAll('select'); await ui.fill(where, 'Payments'); assert.doesNotMatch(ui.text(), /Exam reschedule/); await ui.fill(where, '');
  await ui.fill(ui.host.querySelector('input[type=search]'), 'daily 12'); assert.doesNotMatch(ui.text(), /Coupon created/); await ui.fill(ui.host.querySelector('input[type=search]'), '');
  await ui.fill(who, 'a1'); await ui.settle(); assert.equal(asked.at(-1).actorId, 'a1'); assert.ok([...ui.host.querySelectorAll('select')[0].options].some((o) => o.textContent === 'Omar'), 'the others can still be chosen');
  await ui.unmount();
});

test('looking something up is no change: it is left out until asked for, and older pages are read until there is one', async () => {
  const look = (id) => row({ id, action: 'logs.search', actor_name: 'Omar', target_type: 'log', target_id: null, before: null, after: { text: 'x' } }); const asked = [];
  const ui = await mount(ChangesPanel, {}, (url) => { const before = new URL(url, 'http://x').searchParams.get('before'); asked.push(before); return before === '8' ? page([row()], '3') : before === '9' ? page([look('8')], '8') : page([look('9')], '9'); });
  assert.deepEqual(asked, [null, '9', '8']); assert.match(ui.text(), /Exam reschedule/); assert.doesNotMatch(ui.text(), /Logs search/);
  await ui.click(ui.host.querySelector('input[type=checkbox]')); assert.match(ui.text(), /Logs search/); await ui.unmount();
});

test('an older page that fails does not hide what was read, and learner ids are a look too', async () => {
  const look = (action) => row({ action, before: null, after: null }); assert.deepEqual(['targets.learner_ids', 'content:targets.learner_ids', 'learner.attempts_view', 'logs.search', 'exam.export', 'exam.publish', 'targets.update'].map(onlyLooked), [true, true, true, true, true, false, false]);
  const got = await pageWithChanges(async (from) => { if (from) throw new Error('gone'); return { items: [look('logs.search')], next: '9' }; }); assert.deepEqual([got.items.length, got.next], [1, '9']);
  await assert.rejects(pageWithChanges(async () => { throw new Error('gone'); }), /gone/);
});

test('no changes, and no answer, are two different things', async () => {
  let ui = await mount(ChangesPanel, {}, () => page([])); assert.match(ui.text(), /No changes yet/); await ui.unmount();
  ui = await mount(ChangesPanel, {}, refused); assert.match(ui.text(), /could not be read/); assert.doesNotMatch(ui.text(), /No changes yet/); await ui.unmount();
});

test('our own errors are put together and counted', async () => {
  const l = (message, over = {}) => ({ at: '2026-12-25T10:00:00Z', source: 'gateway', level: 'error', event: null, message, data: {}, ...over });
  const nginx = (n, t) => l(`2026/12/25 18:45:5${n} [error] 503#503: *61${n} connect() failed (111), client: 1.2.3.${n}, server: , request: "GET /me"`, { at: t });
  assert.deepEqual(groupErrors([nginx(1, '2026-12-25T10:00:00Z'), nginx(2, '2026-12-25T11:00:00Z'), l('disk full', { source: 'ai' })]).map((g) => [g.title, g.source, g.count, g.lastAt]), [['connect() failed (111), request: "GET /me"', 'gateway', 2, '2026-12-25T11:00:00Z'], ['disk full', 'ai', 1, '2026-12-25T10:00:00Z']]);
  let ui = await mount(OwnErrors, {}, () => page([l('disk full'), l('disk full')])); assert.match(ui.text(), /disk fullGateway, last on .*2×/); await ui.unmount();
  ui = await mount(OwnErrors, {}, refused); assert.match(ui.text(), /could not be read/); assert.doesNotMatch(ui.text(), /No errors/); await ui.unmount();
});
