// Second QA pass, 21 Dec: the QA account was refused on every admin and staff page ("staff role required") and the
// only Resync button sat in a list its broken role could not load. Signing in must repair a stale sign-in by itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ensureStaffAccessInSync } from '../src/lib/access-sync.ts';

const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const server = (me, resyncStatus = 200) => {
  const calls = [];
  const f = async (url, init) => {
    calls.push(`${init?.method || 'GET'} ${new URL(url).pathname} ${init.headers.Authorization}`);
    if (url.endsWith('/resync')) return res({ signInAgain: true }, resyncStatus);
    // a token issued after the resync carries the repaired role
    return res(init.headers.Authorization === 'Bearer new' ? { ...me, sessionInSync: true } : me);
  };
  return { f, calls };
};

test('a stale staff sign-in is resynced and the refreshed token is used', async () => {
  const { f, calls } = server({ isStaff: true, sessionInSync: false });
  let refreshed = 0;
  const out = await ensureStaffAccessInSync('https://api.test', 'old', async () => { refreshed++; return 'new'; }, f);
  assert.deepEqual(out, { token: 'new', repaired: true });
  assert.equal(refreshed, 1);
  assert.deepEqual(calls, ['GET /api/v2/staff/me Bearer old', 'POST /api/v2/staff/me/resync Bearer old', 'GET /api/v2/staff/me Bearer new']);
});

test('a refresh that returns a token from before the resync is not reported as repaired', async () => {
  const { f } = server({ isStaff: true, sessionInSync: false });
  const out = await ensureStaffAccessInSync('https://api.test', 'old', async () => 'stale', f);
  assert.equal(out.repaired, false);
  assert.match(out.error, /Sign out and sign in again/);
});

test('an accepted sign-in, a non-staff account or an older server is left alone', async () => {
  for (const me of [{ isStaff: true, sessionInSync: true }, { isStaff: false }, { isStaff: true }]) {
    const { f, calls } = server(me);
    const out = await ensureStaffAccessInSync('https://api.test', 'tok', async () => assert.fail('no refresh'), f);
    assert.deepEqual(out, { token: 'tok', repaired: false });
    assert.equal(calls.length, 1);
  }
});

test('a failed resync keeps the old token and says what to do', async () => {
  const { f } = server({ isStaff: true, sessionInSync: false }, 502);
  let refreshed = 0;
  const out = await ensureStaffAccessInSync('https://api.test', 'old', async () => { refreshed++; return 'new'; }, f);
  assert.equal(refreshed, 0, 'no refresh after a failed resync');
  assert.equal(out.token, 'old');
  assert.match(out.error, /Sign out and sign in again/);
});
