// An action that reaches every learner must be confirmed first, and must reach only the people it names.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const student = '95ff3815-df7a-4fc2-93c8-586d47094f6c';

async function studio() {
  const { NotificationStudio } = await import('../src/components/notification-studio.tsx');
  const sent = [];
  const ui = await mount(NotificationStudio, {}, (_url, init) => {
    if (init?.method === 'POST') { sent.push(JSON.parse(init.body)); return answer({ recipients: 1 }); }
    return answer({ broadcasts: [] });
  });
  await ui.fill(ui.host.querySelector('input[placeholder*="Live Drill"]'), 'Mock test tonight');
  await ui.fill(ui.host.querySelector('textarea'), 'Starts at 9 PM');
  return { ui, sent, review: async () => { await ui.submit(ui.host.querySelector('form')); await ui.settle(); } };
}

test('a message to everyone is sent only after SEND is typed', async () => {
  const { ui, sent, review } = await studio();
  await review();
  const dialog = ui.host.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /every Prep404 learner.*Mock test tonight.*Starts at 9 PM/);
  await ui.click(ui.button('Send message'));
  assert.equal(sent.length, 0);
  await ui.click(ui.button('Cancel'));
  assert.equal(sent.length, 0);
  await review();
  await ui.fill(ui.host.querySelector('[role="dialog"] input'), 'send');
  await ui.click(ui.button('Send message'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].audience, 'all');
  assert.equal(ui.host.querySelector('[role="dialog"]'), null);
});

test('a message to one student never goes to everyone when the ID is missing', async () => {
  const { ui, sent, review } = await studio();
  await ui.click(ui.button('Single Student'));
  await review();
  assert.equal(ui.host.querySelector('[role="dialog"]'), null);
  assert.match(ui.text(), /Nothing was sent/);
  await ui.fill(ui.host.querySelector('input[placeholder*="95ff3815"]'), student);
  await review();
  await ui.click(ui.button('Send message'));
  assert.deepEqual(sent.map((b) => [b.audience, b.userIds]), [['users', [student]]]);

  const { AdminApiClient } = await import('../src/lib/api-client.ts');
  const message = { title: 'a', body: 'b', eventType: 'exam', actionType: 'app_open' };
  await assert.rejects(AdminApiClient.broadcastNotification({ ...message, audience: 'user', userId: ' ' }), /Nothing was sent/);
  await assert.rejects(AdminApiClient.broadcastNotification({ ...message, audience: 'university' }), /Nothing was sent/);
  assert.equal(sent.length, 1);
});

test('maintenance, feature switches and their raw keys all ask first', async () => {
  const { SettingsAndCirclesTab } = await import('../src/components/settings-circles-tab.tsx');
  const writes = [];
  const ui = await mount(SettingsAndCirclesTab, {}, (url, init) => {
    if (init?.method && init.method !== 'GET') { writes.push([new URL(url).pathname.split('/').pop(), JSON.parse(init.body)]); return answer({}); }
    return answer({ configs: [], config: [], items: [], circles: [] });
  });
  const dialog = () => ui.host.querySelector('[role="dialog"]');

  await ui.click(ui.button('Turn ON Maintenance'));
  await ui.click(ui.button('Turn on maintenance'));
  assert.equal(writes.length, 0);
  await ui.fill(dialog().querySelector('input'), 'MAINTENANCE');
  await ui.click(ui.button('Turn on maintenance'));
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].value.enabled, true);
  assert.equal(dialog(), null);

  await ui.click(ui.host.querySelector('[role="switch"][aria-label="1v1 Quiz Battles"]'));
  assert.match(dialog().textContent, /Turn off 1v1 Quiz Battles for every student/);
  assert.equal(writes.length, 1);
  await ui.click(ui.button('Cancel'));
  assert.equal(writes.length, 1);
  await ui.click(ui.host.querySelector('[role="switch"][aria-label="1v1 Quiz Battles"]'));
  await ui.click([...dialog().querySelectorAll('button')].find((b) => b.textContent.includes('Turn off')));
  assert.equal(writes.length, 2);
  assert.equal(writes[1][1].value.battles, false);

  await ui.click(ui.button('Raw Config'));
  const [key, value] = ui.host.querySelectorAll('form input');
  await ui.fill(key, ' maintenance ');
  await ui.fill(value, '{"enabled":true}');
  await ui.submit(ui.host.querySelector('form'));
  assert.match(dialog().textContent, /Overwrite “maintenance”/);
  assert.equal(writes.length, 2);
  await ui.click(ui.button('Cancel'));
  await ui.fill(key, 'billing.coupon_max_percent');
  await ui.fill(value, '50');
  await ui.submit(ui.host.querySelector('form'));
  await ui.settle();
  assert.equal(dialog(), null);
  assert.equal(writes.length, 3);
});
