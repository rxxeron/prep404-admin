import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount, refused } from './helpers/render.mjs';

const load = (file) => import(`../src/components/${file}.tsx`);
const UNKNOWN = /Couldn’t load/;

// [file, export, props, server's "nothing here" answer, wording that may only follow a real answer]
const screens = [
  ['billing-verification-tab', 'BillingVerificationTab', {}, { payments: [], summary: {}, items: [] }, /No pending transactions found/],
  ['learners-directory-tab', 'LearnersDirectoryTab', {}, { learners: [], users: [], items: [], total: 0 }, /No candidates match/],
  ['mentor-inbox-tab', 'MentorInboxTab', {}, { requests: [], stats: {} }, /Nothing here/],
  ['question-sets-tab', 'QuestionSetsTab', {}, { items: [], sets: [] }, /No sets yet/],
  ['staff-directory', 'StaffDirectory', { currentEmail: 'qa@example.test' }, { staff: [], items: [], members: [] }, /No database-managed staff accounts yet/],
  ['cohorts-plans-panel', 'CohortsPlansPanel', {}, { batches: [], plans: [], cohorts: [], items: [] }, /No cohorts yet/],
  ['university-academics-tab', 'UniversityAcademicsTab', {}, { items: [], summary: [], institutions: [], targets: [] }, /No student target preferences recorded yet/],
  ['notification-studio', 'NotificationStudio', {}, { history: [], telemetry: [], activeDevices: [], items: [] }, /No notification history found yet/],
];

for (const [file, name, props, empty, claim] of screens) {
  test(`${name}: a refused request is not shown as an empty list`, async () => {
    const mod = await load(file);
    const ui = await mount(mod[name] ?? mod.default, props, refused);
    assert.doesNotMatch(ui.text(), claim);
    assert.match(ui.text(), UNKNOWN);
    await ui.unmount();
  });
  test(`${name}: a real empty answer still says so`, async () => {
    const mod = await load(file);
    const ui = await mount(mod[name] ?? mod.default, props, () => answer(empty));
    assert.match(ui.text(), claim);
    assert.doesNotMatch(ui.text(), UNKNOWN);
    await ui.unmount();
  });
}

test('Payments shows dashes, not 0 and ৳0, while the totals are unknown', async () => {
  const { BillingVerificationTab } = await load('billing-verification-tab');
  const ui = await mount(BillingVerificationTab, {}, refused);
  assert.match(ui.text(), /Pending Verification—/);
  assert.match(ui.text(), /Verified Payments—/);
  assert.match(ui.text(), /Verified Revenue—/);
  assert.match(ui.text(), /Waiting for 2nd Person \(—\)/);
  ui.setApi(() => answer({ payments: [], items: [], summary: {} }));
  await ui.click(ui.button('Refresh Queue'));
  assert.match(ui.text(), /Pending Verification0/);
  assert.match(ui.text(), /Verified Revenue৳0/);
  await ui.unmount();
});

test('Payments can’t save blank receiving numbers over ones it failed to load', async () => {
  const { BillingVerificationTab } = await load('billing-verification-tab');
  const ui = await mount(BillingVerificationTab, { staffRole: 'super_admin' }, refused);
  await ui.click(ui.button('Configure bKash / Nagad'));
  assert.match(ui.text(), /Couldn’t load the saved numbers/);
  assert.equal(ui.button('Save Payment Settings').disabled, true);
  ui.setApi(() => answer({ items: [{ key: 'billing.manual_accounts', value: { bkashNumber: '01700000000' } }] }));
  await ui.click(ui.button('Try again'));
  assert.equal(ui.button('Save Payment Settings').disabled, false);
  assert.ok([...ui.host.querySelectorAll('input')].some((i) => i.value === '01700000000'));
  await ui.unmount();
});

test('Monitoring shows dashes when its sources don’t answer', async () => {
  const mod = await load('observability-panel');
  const ui = await mount(mod.ObservabilityPanel ?? mod.default, {}, refused);
  assert.match(ui.text(), /Learners Active \(7d\)—/);
  assert.match(ui.text(), /AI Requests & P95—/);
  assert.match(ui.text(), /— services checked/);
  assert.doesNotMatch(ui.text(), /No behavior events recorded|No service probes returned/);
  await ui.unmount();
});

for (const [file, name, props, empty, button, claim] of [
  ['staff-directory', 'StaffDirectory', { currentEmail: 'qa@example.test' }, { staff: [], items: [], members: [] }, 'Refresh directory', /No database-managed staff accounts yet/],
  ['cohorts-plans-panel', 'CohortsPlansPanel', {}, { batches: [], plans: [], cohorts: [], items: [] }, 'Reload', /No cohorts yet/],
  ['university-academics-tab', 'UniversityAcademicsTab', {}, { items: [], summary: [], institutions: [], targets: [] }, 'Refresh', /No student target preferences recorded yet/],
]) {
  test(`${name}: an empty list whose refresh fails no longer claims to be empty`, async () => {
    const ui = await mount((await load(file))[name], props, () => answer(empty));
    assert.match(ui.text(), claim);
    ui.setApi(refused);
    await ui.click(ui.button(button));
    assert.doesNotMatch(ui.text(), claim);
    assert.match(ui.text(), UNKNOWN);
    await ui.unmount();
  });
}

test('Learners: the page footer does not keep an old range after a failed reload', async () => {
  const { LearnersDirectoryTab } = await load('learners-directory-tab');
  const ui = await mount(LearnersDirectoryTab, {}, () => answer({ learners: [], total: 90 }));
  assert.match(ui.text(), /Showing 1–30 of 90 candidates/);
  ui.setApi(refused);
  await ui.click(ui.button('Next'));
  assert.match(ui.text(), /Showing — of — candidates/);
  assert.equal(ui.button('Previous').disabled, false);
  await ui.unmount();
});

test('Universities: the target count is a dash when targets fail to load', async () => {
  const { UniversityAcademicsTab } = await load('university-academics-tab');
  const ui = await mount(UniversityAcademicsTab, {}, refused);
  assert.match(ui.text(), /\(— Target Preferences\)/);
  await ui.unmount();
});

test('Monitoring: metrics that answer with nothing are a real zero', async () => {
  const { ObservabilityPanel } = await load('observability-panel');
  const ui = await mount(ObservabilityPanel, {}, (url) => (/management\/ai\/prometheus/.test(url) ? new Response('') : refused()));
  assert.match(ui.text(), /AI Requests & P950/);
  await ui.unmount();
});

test('Mentor inbox: a new filter says loading, not "Nothing here", until it answers', async () => {
  const { MentorInboxTab } = await load('mentor-inbox-tab');
  const ui = await mount(MentorInboxTab, {}, () => answer({ requests: [], stats: {} }));
  ui.setApi(() => new Promise(() => {}));
  await ui.click([...ui.host.querySelectorAll('[role=tab]')].find((t) => t.getAttribute('aria-selected') !== 'true'));
  assert.doesNotMatch(ui.text(), /Nothing here/);
  assert.match(ui.text(), /Loading mentor requests/);
  await ui.unmount();
});

test('Payments: an older queue request that fails late does not wipe the newer answer', async () => {
  const { BillingVerificationTab } = await load('billing-verification-tab');
  const queue = [];
  const ui = await mount(BillingVerificationTab, {}, (url) =>
    (/billing\/review$/.test(url) ? new Promise((done) => queue.push(done)) : answer({ payments: [], summary: {}, items: [] })));
  await ui.click(ui.button('Waiting for 2nd Person'));
  assert.equal(queue.length, 2);
  queue[1](answer({ items: [], payments: [] }));
  await ui.settle(50);
  queue[0](refused());
  await ui.settle(50);
  assert.match(ui.text(), /Waiting for 2nd Person \(0\)/);
  await ui.unmount();
});

test('Payments: opening or retrying the numbers form never runs two loads at once', async () => {
  const { BillingVerificationTab } = await load('billing-verification-tab');
  const ui = await mount(BillingVerificationTab, { staffRole: 'super_admin' }, refused);
  let calls = 0;
  ui.setApi((url) => { if (/app-config/.test(url)) calls += 1; return new Promise(() => {}); });
  await ui.click(ui.button('Configure bKash / Nagad'));
  await ui.click(ui.button('Try again'));
  assert.equal(calls, 1);
  await ui.unmount();
});
