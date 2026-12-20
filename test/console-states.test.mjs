// Console redesign review of the 20 Dec 2026 QA report: stat cards must say when they did not load (never 0),
// an admin needs a way to resync someone's staff access, and a mentor's name must be editable after approval.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const load = (file) => import(`../src/components/${file}.tsx`);

test('a stat card that did not load says so, with a dash and no 0', async () => {
  const { StatCard } = await load('stat-card');
  let retried = 0;
  const ui = await mount(StatCard, { title: 'Active questions', value: 0, state: 'failed', onRetry: () => { retried++; } }, () => answer({}));
  assert.match(ui.text(), /Couldn’t load\. This is not a 0\./);
  assert.doesNotMatch(ui.host.querySelector('[aria-label="Not loaded"]').textContent, /0/);
  await ui.click(ui.button('Try again'));
  assert.equal(retried, 1);
  await ui.unmount();
  const loading = await mount(StatCard, { title: 'Active questions', value: 0, state: 'loading' }, () => answer({}));
  assert.doesNotMatch(loading.text(), /0/);
  await loading.unmount();
  const stale = await mount(StatCard, { title: 'Active questions', value: 12, state: 'stale' }, () => answer({}));
  assert.match(stale.text(), /12.*Last loaded figure; refresh failed/);
});

test('Resync access calls the server for that person and tells the admin they must sign in again', async () => {
  const { StaffDirectory } = await load('staff-directory');
  const posts = [];
  const member = { user_id: 'u-qa', email: 'qa@example.test', display_name: 'Prep404 QA Bot', role: 'reviewer', is_active: true, permissions: null };
  const ui = await mount(StaffDirectory, { currentEmail: 'boss@example.test' }, (url, init) => {
    if (init?.method === 'POST') { posts.push(url); return answer({ userId: 'u-qa', role: 'reviewer', tokenVersion: 4, signInAgain: true }); }
    return answer({ items: [member] });
  });
  await ui.click(ui.button('Resync access'));
  assert.deepEqual(posts.map((u) => new URL(u).pathname), ['/api/v2/management/staff/u-qa/resync']);
  assert.match(ui.text(), /Access resynced for qa@example\.test\. Ask them to sign out and sign in again/);
});

test('a failed resync is reported, not shown as done', async () => {
  const { StaffDirectory } = await load('staff-directory');
  const member = { user_id: 'u-qa', email: 'qa@example.test', role: 'reviewer', is_active: true };
  const ui = await mount(StaffDirectory, { currentEmail: 'boss@example.test' }, (url, init) =>
    init?.method === 'POST'
      ? new Response('{"message":"access could not be updated"}', { status: 502, headers: { 'content-type': 'application/json' } })
      : answer({ items: [member] }));
  await ui.click(ui.button('Resync access'));
  assert.match(ui.text(), /access could not be updated/);
  assert.doesNotMatch(ui.text(), /Access resynced/);
});

test('an admin can rename an approved mentor', async () => {
  const { EducatorApplicationsTab } = await load('educator-applications-tab');
  let sent;
  const item = { user_id: 'u-m', role: 'mentor', status: 'approved', display_name: 'QA E2E Bot', languages: ['en'], subjects: [] };
  const ui = await mount(EducatorApplicationsTab, {}, (url, init) => {
    if (init?.method === 'PATCH') { sent = { path: new URL(url).pathname, body: JSON.parse(init.body) }; item.display_name = sent.body.displayName; return answer({ display_name: item.display_name }); }
    return answer({ items: [item] });
  });
  const input = [...ui.host.querySelectorAll('input')].find((i) => i.value === 'QA E2E Bot');
  assert.ok(input, 'the name is editable');
  await ui.fill(input, ' Prep404 QA Bot ');
  await ui.click(ui.button('Save name'));
  assert.deepEqual(sent, { path: '/api/v2/management/educators/u-m/mentor', body: { displayName: 'Prep404 QA Bot' } });
  assert.match(ui.text(), /Renamed QA E2E Bot to Prep404 QA Bot/);
});

test('a name that cannot be saved is reported on its row and the list stays', async () => {
  const { EducatorApplicationsTab } = await load('educator-applications-tab');
  const item = { user_id: 'u-m', role: 'mentor', status: 'approved', display_name: 'QA E2E Bot', languages: ['en'], subjects: [] };
  const ui = await mount(EducatorApplicationsTab, {}, () => answer({ items: [item] }));
  const input = [...ui.host.querySelectorAll('input')].find((i) => i.value === 'QA E2E Bot');
  await ui.fill(input, 'A');
  await ui.click(ui.button('Save name'));
  assert.match(ui.text(), /A name needs at least 2 characters/);
  assert.doesNotMatch(ui.text(), /Applications didn't load/);
  assert.equal(input.isConnected && input.value, 'A', 'the draft stays for correcting');
});
