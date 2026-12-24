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
  const api = (url) => {
    if (url.endsWith('/management/ai/prometheus')) return new Response('prep404_ai_requests_total 10\nprep404_ai_latency_p50_ms 57200\nprep404_ai_latency_p95_ms 60006\n');
    return answer({ reachable: true, targets: [], summary: { targetsUp: 2, targetsTotal: 2 } });
  };
  const ui = await mount(ObservabilityPanel, { opsData: { probes: [{ service: 'identity', ok: true, latencyMs: 4 }, { service: 'battle', ok: false, latencyMs: 2000, error: 'timeout' }] } }, api);
  assert.match(ui.text(), /P95 60\.0s/); assert.match(ui.text(), /2 services checked/); assert.match(ui.text(), /identity4ms.*UP.*battletimeout.*DEGRADED/);
  await ui.unmount();
});
