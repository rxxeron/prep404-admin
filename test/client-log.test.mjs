import assert from 'node:assert/strict';
import test from 'node:test';
import './helpers/render.mjs';

const { flush, logClient, startClientLog } = await import('../src/lib/client-log.ts');

test('a failed request and a crash reach the server’s log, without what was typed', async () => {
  const sent = []; let expired = true;
  globalThis.window.fetch = async (url, init) => {
    if (String(url).endsWith('/client-logs')) { sent.push({ who: init.headers.authorization, body: JSON.parse(init.body) }); return new Response(null, { status: init.headers.authorization && expired ? 401 : 204 }); }
    if (String(url).includes('/gone')) throw new TypeError('Failed to fetch');
    if (String(url).includes('/left')) throw Object.assign(new Error('x'), { name: 'AbortError' });
    return new Response('{}', { status: String(url).includes('/broken') ? 502 : String(url).includes('/refused') ? 403 : 200 });
  };
  startClientLog({ app: 'admin', api: 'https://api.test/', token: () => 'tok' });
  const f = globalThis.window.fetch; const id = '9ce46237-0000-4000-8000-000000000000';
  assert.equal((await f(`https://api.test/api/broken/${id}?q=secret`, { method: 'POST' })).status, 502, 'the page still gets its answer');
  await f('https://api.test/api/broken/1'); await f('https://api.test/api/fine'); await f('https://api.test/api/refused'); await f('https://elsewhere.test/broken');
  await assert.rejects(f('https://api.test/api/gone')); await assert.rejects(f('https://api.test/api/left'));
  globalThis.window.dispatchEvent(Object.assign(new globalThis.window.Event('error'), { message: 'x is not a function', filename: 'https://admin.test/a.js?v=1', lineno: 7 }));
  for (let i = 0; i < 5; i++) logClient('error', 'crash', 'x is not a function');
  flush(); await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(sent.map((s) => s.who), ['Bearer tok', undefined], 'an expired sign-in does not lose the lines');
  const { app, entries } = sent[1].body;
  assert.equal(app, 'admin');
  assert.deepEqual(entries.map((e) => [e.level, e.event, e.message, e.data.status]), [['error', 'request_failed', 'POST /api/broken/:id 502', 502], ['error', 'request_failed', 'GET /api/broken/1 502', 502], ['error', 'no_answer', 'GET /api/gone: no answer', undefined], ['error', 'crash', 'x is not a function', undefined]]);
  assert.equal(entries[3].data.where, 'https://admin.test/a.js:7'); assert.ok(!JSON.stringify(sent).includes('secret'));
  expired = false; flush(); assert.equal(sent.length, 2, 'nothing new, nothing sent');
});
