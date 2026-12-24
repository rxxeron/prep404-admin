import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { LogsPanel } = await import('../src/components/logs-panel.tsx');
const { ObservabilityPanel } = await import('../src/components/observability-panel.tsx');
const { addOlder, aiSummary, lineFacts, lineTitle, reasonWords, seconds } = await import('../src/lib/log-lines.ts');
const { canAccessAdminTab, PORTAL_TAB_CATALOG, adminTabForSection } = await import('../src/lib/role-access.ts');

const line = (event, message, data = {}, over = {}) => ({ at: '2026-12-24T01:07:31.000Z', source: 'identity', level: 'info', event, message, data, ...over });
const failed = line('gateway', 'POST /api/v2/exams/e1/submit 503', { method: 'POST', path: '/api/v2/exams/e1/submit', status: 503, ms: 12, reqId: 'req-1234' }, { source: 'gateway', level: 'error' });
const phone = line('client.request_failed', 'GET /api/v2/me 502', { page: '/home', userId: 'u-7', data: { status: 502, ms: 8100 } }, { source: 'app', level: 'error', at: '2026-12-24T01:07:30.000Z' });
const ai = (over) => line('ai.request', 'ai answered', { kind: 'chat', outcome: 'ok', totalMs: 8400, tries: 1, userId: 'u-7', ...over }, { source: 'ai' });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const server = (reply) => { const asked = []; return { asked, api: (url) => { const u = new URL(url, 'http://x'); if (!u.pathname.endsWith('/management/logs')) return answer({}); asked.push(Object.fromEntries(u.searchParams)); return reply(Object.fromEntries(u.searchParams)); } }; };
const page = (items, next = null) => answer({ items, next, keptDays: 30 });

test('lines read as what happened', () => {
  for (const [l, words] of [
    [failed, 'Nobody was there to answer POST /api/v2/exams/e1/submit'],
    [line('request', 'x', { method: 'GET', route: '/api/v2/exams/:id', path: '/api/v2/exams/9' }), 'GET /api/v2/exams/:id'],
    [line('request', 'x', { method: 'GET', route: 'unknown address', path: '/wp-login.php' }), 'GET /wp-login.php'],
    [line('audit', 'learner.block', { action: 'learner.block' }), 'Learner blocked'],
    [line('domain', 'exam.published', { topic: 'exam.published' }), 'Exam published'],
    [line('call', 'x', { to: 'abc.supabase.co', method: 'GET', path: '/auth/v1/user' }), 'Asked abc.supabase.co: GET /auth/v1/user'],
    [ai({ outcome: 'error', reason: 'timeout' }), 'The AI tutor gave no answer: it took too long'],
    [line(null, 'database system is ready'), 'database system is ready'],
  ]) assert.equal(lineTitle(l), words);
  assert.equal(reasonWords('http_502'), 'the AI server had an error (502)');
  assert.deepEqual([seconds(420), seconds(8449), seconds(61_200), seconds(null)], ['420 ms', '8.4 s', '61 s', null]);
  assert.deepEqual([lineFacts(failed), lineFacts(phone), lineFacts(line('call', 'x', { to: 'modal.run' }))], [['503', '12 ms'], ['502', '8.1 s', '/home'], ['no answer']]);
});

test('the page opens with what broke, and a line leads to the whole request and the person', async () => {
  const { api, asked } = server(() => page([failed, phone]));
  const ui = await mount(LogsPanel, {}, api);
  assert.equal(asked.at(-1).levels, 'error');
  assert.match(ui.text(), /Gateway.*Nobody was there to answer POST.*503 · 12 ms.*Learner app.*GET \/api\/v2\/me 502.*502 · 8\.1 s · \/home/);
  await ui.click(ui.button('Nobody was there'));
  assert.match(ui.text(), /reqIdreq-1234/);
  await ui.click(ui.button('Follow this request'));
  assert.deepEqual([asked.at(-1).requestId, asked.at(-1).levels, asked.at(-1).sources], ['req-1234', undefined, undefined], 'every place and level');
  assert.match(ui.text(), /Everything about one request req-1234/);
  await ui.click(ui.button('GET /api/v2/me 502')); await ui.click(ui.button('Everything this person did'));
  assert.deepEqual([asked.at(-1).userId, asked.at(-1).requestId], ['u-7', undefined]);
  await ui.click(ui.button('Show all again')); assert.deepEqual([asked.at(-1).levels, asked.at(-1).userId], ['error', undefined]);
  await ui.unmount();
});

test('place, time and words go to the server; older lines are added once', async () => {
  const { api, asked } = server((q) => (q.to ? page([phone, { ...phone, at: '2026-12-24T01:07:29.000Z', message: 'an older one' }]) : page([failed, phone], phone.at)));
  const ui = await mount(LogsPanel, {}, api);
  await ui.click(ui.button('Everything'));
  const [time, where] = ui.host.querySelectorAll('select');
  await ui.fill(time, '60'); await ui.fill(where, 'ai'); await ui.fill(ui.host.querySelector('input[type=search]'), ' HTTP 502 '); await ui.settle(900);
  const last = asked.at(-1); assert.deepEqual([last.sources, last.text, last.levels], ['ai', 'HTTP 502', undefined]);
  assert.ok(Math.abs(Date.now() - 3_600_000 - Date.parse(last.from)) < 5_000);
  await ui.click(ui.button('Show older lines'));
  assert.equal(asked.at(-1).again, 'true'); assert.equal(Date.parse(asked.at(-1).to), Date.parse(phone.at) + 1);
  assert.equal(ui.host.querySelectorAll('li').length, 3, 'the line both pages had is there once'); assert.equal(ui.button('Show older lines'), undefined);
  assert.equal(addOlder([failed], [failed, phone]).length, 2);
  await ui.unmount();
});

test('"nothing happened" is only said when the server said so', async () => {
  const { api } = server(() => json(503, { error: 'logs_unavailable', message: 'the log store does not answer right now' }));
  const ui = await mount(LogsPanel, {}, api);
  assert.match(ui.text(), /the log store does not answer right now This does not mean that nothing happened/); assert.doesNotMatch(ui.text(), /No errors/);
  ui.setApi(() => json(404, {})); await ui.click(ui.button('Try again')); assert.match(ui.text(), /does not keep a log yet/);
  ui.setApi(() => page([])); await ui.click(ui.button('Try again')); assert.match(ui.text(), /No errors/);
  await ui.unmount();
});

test('the AI page counts answers, says why some are missing, and how long people wait', async () => {
  const questions = [ai(), ai({ totalMs: 52_000, woke: true, queueMs: 6_000, tries: 2, outputTokens: 210 }), ai({ totalMs: 9_000 }), ai({ outcome: 'error', reason: 'timeout', totalMs: 150_000 })];
  assert.deepEqual(aiSummary(questions), { asked: 4, answered: 3, typicalMs: 9_000, slowMs: 52_000, woke: 1, reasons: [{ words: 'it took too long', count: 1 }] });
  const { api, asked } = server((q) => page(q.events === 'ai.request' ? questions : []));
  const ui = await mount(LogsPanel, {}, api); await ui.click(ui.button('AI tutor'));
  assert.equal(asked.at(-1).limit, '500');
  assert.match(ui.text(), /Questions asked4.*Got an answer75%1 got none.*Usual time9\.0 sSlowest 1 in 20: 52 s.*Model was asleep1/);
  assert.match(ui.text(), /Why some got no answer1× it took too long/);
  assert.match(ui.text(), /Learner chatAnswered6\.0 s in line · the model was asleep · 2 tries · 210 word pieces52 s/);
  await ui.unmount();
});

test('admins have the page; support and learners’ teachers do not', () => {
  assert.equal(adminTabForSection('logs'), 'logs');
  assert.deepEqual(['super_admin', 'admin', 'support', 'content_lead', 'analyst'].map((r) => canAccessAdminTab(r, 'logs')), [true, true, false, false, false]);
  assert.equal(canAccessAdminTab('analyst', 'logs', null, { admin: ['logs'] }), true, 'a super admin can give it to one person');
  assert.ok(PORTAL_TAB_CATALOG.admin.some((t) => t.id === 'logs'));
});

test('the monitoring page shows the slowest answers and every service that was checked', async () => {
  let health = () => answer({ ok: false, services: [{ name: 'identity', ok: true, ms: 4 }, { name: 'battle', ok: false, ms: 2000, error: 'timeout' }] });
  const api = (url) => {
    if (url.endsWith('/management/health')) return health();
    if (url.endsWith('/management/ai/prometheus')) return new Response('prep404_ai_requests_total 10\nprep404_ai_latency_p50_ms 57200\nprep404_ai_latency_p95_ms 60006\n');
    return answer({ reachable: true, targets: [], summary: { targetsUp: 2, targetsTotal: 2 } });
  };
  const ui = await mount(ObservabilityPanel, {}, api);
  assert.match(ui.text(), /P95 60\.0s/); assert.match(ui.text(), /2 services checked/); assert.match(ui.text(), /identity4ms.*UP.*battletimeout.*DEGRADED/);
  health = () => answer({ ok: true, services: [{ name: 'identity', ok: true, ms: 4 }] });
  await ui.click(ui.button('Refresh All')); assert.match(ui.text(), /1 services checked/, 'a refresh checks the services again');
  health = () => json(502, {});
  await ui.click(ui.button('Refresh All')); assert.match(ui.text(), /1 services checked · the last check failed/);
  await ui.unmount();
});

test('a check of the services that is still running is not a failed one, and an empty reply with an error is', async () => {
  const waiting = await mount(ObservabilityPanel, {}, (url) => (url.endsWith('/management/health') ? new Promise(() => {}) : answer({})));
  assert.match(waiting.text(), /Loading service probes/); await waiting.unmount();
  const broken = await mount(ObservabilityPanel, {}, (url) => (url.endsWith('/management/health') ? json(502, {}) : answer({})));
  assert.match(broken.text(), /— services checked.*Couldn’t load service probes/); await broken.unmount();
});

test('older lines stay while the page is live, and a failed request for them is told', async () => {
  let down = false; const old = { ...phone, at: '2026-12-24T01:07:20.000Z', message: 'an older one' }; const fresh = { ...failed, at: '2026-12-24T01:08:00.000Z', message: 'a new one' };
  let newest = [failed, phone];
  const { api } = server((q) => (q.to ? (down ? json(503, {}) : page([old])) : page(newest, phone.at)));
  const ui = await mount(LogsPanel, {}, api); const count = () => ui.host.querySelectorAll('li').length;
  down = true; await ui.click(ui.button('Show older lines')); assert.match(ui.text(), /The older lines are not shown; try again/); assert.equal(count(), 2);
  down = false; await ui.click(ui.button('Show older lines')); assert.doesNotMatch(ui.text(), /not shown; try again/); assert.equal(count(), 3);
  const real = globalThis.setInterval; let tick; globalThis.setInterval = (f, ms) => (ms === 10_000 ? (tick = f, 0) : real(f, ms));
  try { await ui.click(ui.button('Live: off')); } finally { globalThis.setInterval = real; }
  newest = [fresh, failed, phone]; tick(); await ui.settle();
  assert.equal(count(), 4, 'the new line is added and the older one is still there'); assert.equal(ui.button('Show older lines'), undefined, 'and it goes on where it was');
  await ui.click(ui.button('Refresh')); assert.equal(count(), 3, 'Refresh starts again');
  await ui.unmount();
});

test('an answer slower than the live timer still counts', async () => {
  const held = []; let slow = false; const { api, asked } = server(() => (slow ? new Promise((done) => held.push(done)) : page([failed])));
  const ui = await mount(LogsPanel, {}, api);
  const real = globalThis.setInterval; let tick; globalThis.setInterval = (f, ms) => (ms === 10_000 ? (tick = f, 0) : real(f, ms));
  try { await ui.click(ui.button('Live: off')); } finally { globalThis.setInterval = real; }
  slow = true; const before = asked.length; tick(); tick(); tick(); assert.equal(asked.length, before + 1, 'one request at a time');
  held[0](page([phone, failed])); await ui.settle(); assert.equal(ui.host.querySelectorAll('li').length, 2);
  tick(); assert.equal(asked.length, before + 2); await ui.unmount();

  let checks = 0, reply; const health = (url) => (url.endsWith('/management/health') ? (checks += 1, new Promise((done) => { reply = done; })) : answer({}));
  const services = await mount(ObservabilityPanel, {}, health);
  await services.click(services.button('Refresh All')); assert.equal(checks, 1);
  reply(answer({ ok: true, services: [{ name: 'identity', ok: true, ms: 20_000 }] })); await services.settle(); assert.match(services.text(), /1 services checked/);
  await services.unmount();
});

test('an empty list whose live update fails no longer says that nothing broke', async () => {
  let down = false; const { api } = server(() => (down ? json(503, {}) : page([])));
  const ui = await mount(LogsPanel, {}, api); assert.match(ui.text(), /No errors/);
  const real = globalThis.setInterval; let tick; globalThis.setInterval = (f, ms) => (ms === 10_000 ? (tick = f, 0) : real(f, ms));
  try { await ui.click(ui.button('Live: off')); } finally { globalThis.setInterval = real; }
  down = true; tick(); await ui.settle();
  assert.doesNotMatch(ui.text(), /No errors|Nothing of this kind happened/); assert.match(ui.text(), /Not known right now/);
  await ui.unmount();
});
