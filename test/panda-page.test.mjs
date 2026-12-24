// Staff make panda events and give gifts here. A new event must never replace another one, and a gift to many is asked twice.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const { PandaPanel } = await import('../src/components/panda-panel.tsx');
const { addDays, dhakaDay, eventProblem, newEventId, readThings, stateOf, taskWords } = await import('../src/lib/panda.ts');
const { adminTabForSection, canAccessAdminTab, PORTAL_TAB_CATALOG } = await import('../src/lib/role-access.ts');

const today = dhakaDay();
const event = (more = {}) => ({ id: 'victory', name: { en: 'Victory Day', bn: 'বিজয় দিবস' }, startsOn: addDays(today, -2), endsOn: addDays(today, 5), tasks: [{ count: 'questions', goal: 71 }], prize: 'band', active: true, winners: 3, ...more });
const pack = { items: { band: { slot: 'head', get: { by: 'event' }, name: { en: 'Victory band' } }, hat: { slot: 'head', get: { by: 'gift' }, name: { en: 'Party hat', bn: 'হ্যাট' } }, glasses: { slot: 'face', get: { by: 'free' }, name: { en: 'Glasses' } } },
  rooms: { night: { get: { by: 'streak', days: 7 }, name: { en: 'Night sky' } } }, moves: { cheer: { secs: 1 } } };

/** The server and the panda's content; `sent` keeps what was written. */
function server(events = [event()], { put, gift } = {}) {
  const sent = []; const state = { events };
  const api = (url, init) => {
    const { pathname } = new URL(url); const body = init?.body ? JSON.parse(init.body) : undefined;
    if (pathname.endsWith('/manifest.json')) return answer({ pack: 'pack-9.json' });
    if (pathname.endsWith('/pack-9.json')) return answer(pack);
    if (init?.method) sent.push({ method: init.method, path: pathname, body });
    if (init?.method === 'PUT') return put?.() ?? answer({});
    if (init?.method === 'POST') return gift?.() ?? answer({ recipients: 1 });
    if (pathname.endsWith('/management/learners')) return answer({ learners: [{ id: 'u-1', display_name: 'Ayesha', phone_last_four: '1234' }] });
    return answer({ events: state.events });
  };
  return { api, sent, state };
}
const box = (ui, name) => [...ui.host.querySelectorAll('label')].find((l) => l.textContent.startsWith(name)).querySelector('input, select');
const pick = (ui, group, name) => ui.click([...ui.host.querySelectorAll(`[aria-label="${group}"] [role=radio]`)].find((b) => b.textContent.includes(name)));
const eventForm = (ui) => ui.host.querySelectorAll('form')[0];

test('days, states and what can be given', () => {
  assert.equal(dhakaDay(new Date('2026-12-24T18:30:00Z')), '2026-12-25', 'already the next day in Bangladesh');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  const at = (day) => stateOf({ startsOn: '2027-01-02', endsOn: '2027-01-04', active: true }, day);
  assert.deepEqual([at('2027-01-01'), at('2027-01-02'), at('2027-01-04'), at('2027-01-05')], ['coming', 'running', 'running', 'over']);
  assert.equal(stateOf(event({ active: false })), 'off');
  assert.deepEqual(readThings(pack).map((t) => [t.id, t.nameBn]), [['band', 'Victory band'], ['hat', 'হ্যাট'], ['night', 'Night sky']], 'free and nameless things are not offered');
  assert.deepEqual(readThings(null), []);
  assert.deepEqual([taskWords({ count: 'goalDays', goal: 1 }), taskWords({ count: 'reviews', goal: 20 })], ['meet the daily goal on 1 day', 'review 20 cards']);
});

test('a new event gets an address nobody uses', () => {
  assert.equal(newEventId('Victory Day!', '2027-12-16', []), 'victory_day_2027');
  assert.equal(newEventId('Victory Day', '2027-12-16', ['victory_day_2027', 'victory_day_2027_2']), 'victory_day_2027_3');
  for (const name of ['বিজয়', 'A very long name for an event that goes on and on and on']) assert.match(newEventId(name, '2027-01-01', []), /^[a-z0-9_]{2,40}$/);
});

test('what cannot work is said before it is sent', () => {
  const good = { nameEn: 'A', nameBn: 'ক', startsOn: '2027-01-01', endsOn: '2027-01-03', tasks: [{ count: 'goalDays', goal: 3 }], prize: 'hat', active: true };
  assert.equal(eventProblem(good), null);
  const say = (more) => eventProblem({ ...good, ...more });
  assert.match(say({ nameBn: ' ' }), /Bangla/); assert.match(say({ endsOn: '2026-12-31' }), /before the first/); assert.match(say({ endsOn: '2027-06-01' }), /92 days/);
  assert.match(say({ tasks: [] }), /at least one task/); assert.match(say({ tasks: [{ count: 'questions', goal: NaN }] }), /whole number/);
  assert.match(say({ tasks: [{ count: 'goalDays', goal: 4 }] }), /only 3 days/); assert.match(say({ prize: '' }), /prize/); assert.match(say({ endsOn: '' }), /last day/);
});

test('the list shows what runs, and a new event does not replace one with the same name', async () => {
  const { api, sent, state } = server(); const ui = await mount(PandaPanel, {}, api);
  assert.match(ui.text(), /Victory Day.*Running.*answer 71 questions.*Prize: Victory band · 3 winners/);
  await ui.click(ui.button('New event'));
  await ui.fill(box(ui, 'Name in English'), 'Language week');
  await ui.submit(eventForm(ui)); assert.match(ui.text(), /English and in Bangla/); assert.equal(sent.length, 0);
  assert.match(eventForm(ui).querySelector('[role=alert]').textContent, /English and in Bangla/, 'beside the button: the top of the page is out of sight');
  await ui.fill(box(ui, 'Name in Bangla'), 'ভাষা সপ্তাহ'); await pick(ui, 'Prize', 'Party hat');
  await ui.click([...ui.host.querySelectorAll('input[type=checkbox]')][1]);
  state.events = [event(), event({ id: `language_week_${today.slice(0, 4)}` })];   // a colleague was faster
  await ui.submit(eventForm(ui)); await ui.settle();
  assert.deepEqual(sent, [{ method: 'PUT', path: `/api/v2/management/panda/events/language_week_${today.slice(0, 4)}_2`,
    body: { nameEn: 'Language week', nameBn: 'ভাষা সপ্তাহ', startsOn: today, endsOn: addDays(today, 6), tasks: [{ count: 'questions', goal: 50 }, { count: 'goalDays', goal: 3 }], prize: 'hat', active: true } }]);
  assert.match(ui.text(), /Language week is made\. Students see it now/);
});

test('changing keeps the address, a refusal keeps the form, and stopping is asked first', async () => {
  let refuse = true;
  const { api, sent } = server([event()], { put: () => (refuse ? new Response(JSON.stringify({ error: 'invalid_request', message: 'not today' }), { status: 400 }) : answer({})) });
  const ui = await mount(PandaPanel, {}, api); await ui.click(ui.button('Change'));
  assert.match(ui.text(), /3 students have won this already/);
  await ui.fill(ui.host.querySelector('input[type=number]'), '80'); await ui.submit(eventForm(ui)); await ui.settle();
  assert.match(ui.text(), /not today/); assert.equal(box(ui, 'Name in English').value, 'Victory Day');
  refuse = false; await ui.submit(eventForm(ui)); await ui.settle();
  assert.equal(sent.at(-1).path, '/api/v2/management/panda/events/victory'); assert.deepEqual(sent.at(-1).body.tasks, [{ count: 'questions', goal: 80 }]);
  const before = sent.length; await ui.click(ui.button('Stop')); assert.match(ui.text(), /Everybody who won keeps the prize/); assert.equal(sent.length, before);
  await ui.click(ui.button('Stop event')); assert.equal(sent.at(-1).body.active, false); assert.match(ui.text(), /Victory Day is stopped/);
});

test('a gift goes to the chosen student; one for everybody needs the word typed', async () => {
  const { api, sent } = server(); const ui = await mount(PandaPanel, {}, api); const form = () => ui.host.querySelector('form[aria-label="Give a gift"]');
  await ui.submit(form()); assert.match(ui.text(), /Choose what to give/);
  await pick(ui, 'Gift', 'Party hat'); await ui.submit(form()); assert.match(ui.text(), /Choose the student first/);
  await ui.fill(box(ui, 'Find a student'), 'Aye'); await ui.click(ui.button('Search')); await ui.click(ui.button('Ayesha'));
  await ui.submit(form()); assert.match(ui.text(), /It goes to Ayesha/); assert.equal(sent.length, 0);
  await ui.click(ui.button('Give it'));
  assert.deepEqual(sent, [{ method: 'POST', path: '/api/v2/management/panda/gifts', body: { thingId: 'hat', audience: 'users', userIds: ['u-1'] } }]);
  assert.match(ui.text(), /Party hat given to 1 student\./);

  await pick(ui, 'Gift', 'Night sky'); await ui.fill(box(ui, 'Who gets it'), 'all'); await ui.submit(form());
  assert.equal(ui.button('Give it').disabled, true); await ui.fill(ui.host.querySelector('[role=dialog] input'), 'give');
  assert.equal(ui.button('Give it').disabled, false); await ui.click(ui.button('Give it'));
  assert.deepEqual(sent.at(-1).body, { thingId: 'night', audience: 'all' });
});

test('a failed load says so and can be tried again', async () => {
  const { api } = server(); const ui = await mount(PandaPanel, {}, () => new Response('{}', { status: 503 }));
  assert.match(ui.text(), /didn’t load/); assert.doesNotMatch(ui.text(), /No events yet/);
  ui.setApi(api); await ui.click(ui.button('Try again')); assert.match(ui.text(), /Victory Day/);
});

test('admins have the page, and a super admin can give it to one person', () => {
  assert.equal(adminTabForSection('panda'), 'panda');
  assert.deepEqual(['super_admin', 'admin', 'support', 'analyst'].map((r) => canAccessAdminTab(r, 'panda')), [true, true, false, false]);
  assert.equal(canAccessAdminTab('analyst', 'panda', null, { admin: ['panda'] }), true); assert.ok(PORTAL_TAB_CATALOG.admin.some((t) => t.id === 'panda'));
});
