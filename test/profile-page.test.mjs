// Dec 2026: every person who signs in, staff included, asked for a complete profile with a picture.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { answer, mount } from './helpers/render.mjs';

process.env.NEXT_PUBLIC_API_URL = 'https://api.test';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-key';
// the sign-in library's channel and refresh timer would keep the test run from ending
delete globalThis.BroadcastChannel;
globalThis.self = globalThis; // next/link reads it
after(async () => { await (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient().auth.stopAutoRefresh(); });
const signIn = (role, id = 'u1', email = 'mitu@example.com') => {
  const jwt = [{ alg: 'HS256' }, { sub: id, exp: 4102444800 }].map((x) => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.c2ln';
  localStorage.setItem('sb-example-auth-token', JSON.stringify({
    access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id, email, app_metadata: { prep404_staff_role: role }, user_metadata: {}, aud: 'authenticated', created_at: '2026-01-01' },
  }));
};
/** Another tab signs in as someone else. */
const switchTo = async (ui, id, email, role) => {
  signIn(role, id, email);
  const { auth } = (await import('../src/lib/supabase-client.ts')).getSupabaseBrowserClient();
  await auth._notifyAllSubscribers('SIGNED_IN', JSON.parse(localStorage.getItem('sb-example-auth-token')), false);
  await ui.settle();
};
const empty = { displayName: null, email: null, phone: null, whatsapp: null, avatarUrl: null, university: null, subjects: [], dateOfBirth: null, studentId: null, address: null, missing: ['displayName', 'phone', 'avatarUrl'] };
const field = (ui, label) => [...ui.host.querySelectorAll('form label')].find((l) => l.textContent.startsWith(label))?.querySelector('input, textarea');
const { createElement } = await import('react');
const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime.js');
const { default: AdminDashboardPage } = await import('../src/app/page.tsx');
const { canAccessAdminTab, defaultWorkspaceTab, STAFF_ROLES } = await import('../src/lib/role-access.ts');

async function open({ details = empty, tab = 'profile', permissions = null, hold, down = () => false, exams } = {}) {
  signIn('reviewer');
  const sent = []; const visited = [];
  const router = { push: (p) => visited.push(p), replace: (p) => visited.push(p), prefetch() {}, refresh() {}, back() {}, forward() {} };
  const Page = () => createElement(AppRouterContext.Provider, { value: router }, createElement(AdminDashboardPage, { initialTab: tab }));
  const ui = await mount(Page, {}, async (url, init) => {
    const path = new URL(url, 'https://api.test').pathname;
    if (path === '/api/v2/staff/me') return answer({ userId: 'u1', isStaff: true, role: 'reviewer', isActive: true, sessionInSync: true, permissions: permissions ?? [], customPermissions: permissions, hasCustomPermissions: !!permissions });
    if (path === '/api/v2/me/details' && init?.method === 'PUT') { await hold; const b = JSON.parse(init.body); sent.push(b); return answer({ ...empty, ...b, missing: ['avatarUrl'] }); }
    if (path === '/api/v2/me/details') return down() ? new Response('{"message":"service unavailable"}', { status: 503 }) : answer(details);
    if (path === '/api/v2/me/avatar') { sent.push('picture'); return answer({ avatarUrl: 'https://example.test/a.jpg' }); }
    if (path === '/api/v2/management/exams' && exams) return exams();
    return new Response('{"message":"not in this test"}', { status: 404 });
  });
  await ui.settle();
  return { ui, sent, visited, save: async () => { await ui.submit(ui.host.querySelector('form[aria-label="Your profile"]')); await ui.settle(); } };
}

test('every staff role has the profile page, but never lands on it by default', () => {
  for (const role of STAFF_ROLES) assert.equal(canAccessAdminTab(role, 'profile'), true, role);
  assert.equal(canAccessAdminTab('reviewer', 'profile', []), true);
  assert.equal(canAccessAdminTab('owner', 'profile'), false, 'not for people who are not staff');
  assert.equal(defaultWorkspaceTab('reviewer', []), 'overview');
});

test('an admin site user saves a complete profile', async () => {
  const { ui, sent, save } = await open();
  assert.ok([...ui.host.querySelectorAll('aside a')].some((a) => a.getAttribute('href') === '/profile'), 'linked from the sidebar');
  assert.match(ui.text(), /Still to add: name, mobile number, picture\./);
  for (const [l, v] of [['Name', ' Mitu '], ['University', 'BUET'], ['Subjects', 'Physics, Math, '], ['Mobile', '01712345678'], ['WhatsApp', '01812345678'], ['Date of birth', '2001-02-03'], ['Student ID', '1905001'], ['Address', 'Dhaka']]) await ui.fill(field(ui, l), v);
  await save();
  assert.deepEqual(sent, [{ displayName: 'Mitu', email: 'mitu@example.com', university: 'BUET', subjects: ['Physics', 'Math'], phone: '01712345678', whatsapp: '01812345678', dateOfBirth: '2001-02-03', studentId: '1905001', address: 'Dhaka' }]);
  assert.match(ui.text(), /Saved\./);
});

// 23 Dec, live: "No active exams" was on screen for two seconds while today's exam was still being loaded.
test('the exam pages only say there are no exams once the list has loaded', async () => {
  let arrive;
  const slow = new Promise((done) => { arrive = done; });
  for (const [tab, none] of [['exams', /No active exams/], ['telemetry', /No exams to review/]]) {
    const { ui } = await open({ tab, permissions: ['exams', 'results'], exams: () => slow.then(() => answer({ exams: [] })) });
    if (tab === 'exams') { assert.match(ui.text(), /Loading exams…/); assert.doesNotMatch(ui.text(), none); }
    arrive();
    await ui.settle();
    assert.match(ui.text(), none);
    await ui.unmount();
    const { ui: failed } = await open({ tab, permissions: ['exams', 'results'], exams: () => new Response('{}', { status: 503 }) });
    assert.match(failed.text(), /Couldn’t load exams\. This doesn’t mean there are none\./);
    assert.doesNotMatch(failed.text(), none);
    await failed.unmount();
  }
});

test('staff with no admin sections still see why, and can open their profile', async () => {
  const { ui, visited } = await open({ tab: 'overview', permissions: [] });
  assert.match(ui.text(), /No Admin sections granted/);
  await ui.click(ui.button('Your profile'));
  assert.deepEqual(visited, ['/profile']);
});

test('fields are locked while saving, so later typing is not lost', async () => {
  let release; const { ui, save } = await open({ hold: new Promise((r) => { release = r; }) });
  await ui.fill(field(ui, 'Name'), 'Mitu');
  await save();
  assert.ok(field(ui, 'Address').matches(':disabled'));
  release(); await ui.settle();
  assert.ok(!field(ui, 'Address').matches(':disabled'));
});

test('a profile that did not load shows the reason, not an empty form that would erase it', async () => {
  let down = true; const { ui } = await open({ down: () => down });
  assert.equal(field(ui, 'Name'), undefined);
  assert.match(ui.text(), /service unavailable/);
  down = false; await ui.click(ui.button('Try again'));
  assert.ok(field(ui, 'Name'));
});

test('only edited fields are sent, so a change made in another window is not undone', async () => {
  const { ui, sent, save } = await open({ details: { ...empty, displayName: 'Mitu', phone: '+8801712345678', subjects: ['Physics'] } });
  await ui.fill(field(ui, 'Address'), 'Dhaka');
  await save();
  assert.deepEqual(sent[0], { address: 'Dhaka', email: 'mitu@example.com' });
});

test('a picture still being prepared is not sent to the next account that signs in', async () => {
  const { ui, sent } = await open({ details: { ...empty, displayName: 'Mitu' } });
  let ready;
  globalThis.createImageBitmap = () => new Promise((r) => { ready = () => r({ width: 60, height: 30, close() {} }); });
  const canvas = window.HTMLCanvasElement.prototype;
  canvas.getContext = () => ({ drawImage() {}, fillRect() {} });
  canvas.toBlob = (done) => done(new Blob(['x'], { type: 'image/jpeg' }));
  const choose = async () => {
    const input = ui.host.querySelector('input[type=file]');
    Object.defineProperty(input, 'files', { value: [new Blob(['x'])], configurable: true });
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    await ui.settle();
  };
  await choose(); ready(); await ui.settle();
  assert.deepEqual(sent, ['picture'], 'normally it is sent');
  await choose();
  await switchTo(ui, 'u2', 'rafi@example.com', 'reviewer');
  ready(); await ui.settle();
  assert.deepEqual(sent, ['picture']);
});
