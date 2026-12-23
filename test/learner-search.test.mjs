// The learner search box used to change nothing: what was typed never reached the server.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, mount } from './helpers/render.mjs';

const pause = () => new Promise((done) => setTimeout(done, 350));

test('a complete phone number is searched; a name is explained, not sent', async () => {
  const { LearnersDirectoryTab } = await import('../src/components/learners-directory-tab.tsx');
  const asked = [];
  const ui = await mount(LearnersDirectoryTab, {}, (url) => { asked.push(new URL(url).searchParams); return answer({ learners: [], total: 0 }); });
  const box = ui.host.querySelector('input[aria-label="Search learners"]');
  await pause(); await ui.settle();
  const before = asked.length;
  await ui.fill(box, 'Mitu');
  await pause(); await ui.settle();
  assert.equal(asked.length, before);
  assert.match(ui.text(), /Names can’t be searched/);
  await ui.fill(box, '01712-345678');
  await pause(); await ui.settle();
  assert.equal(asked.at(-1).get('q'), '01712-345678');
  assert.doesNotMatch(ui.text(), /Names can’t be searched/);
  await ui.fill(ui.host.querySelector('select'), 'nctb_bangla');
  await pause(); await ui.settle();
  assert.equal(asked.at(-1).get('curriculum'), 'nctb_bangla');
  await ui.unmount();
});
