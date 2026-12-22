import assert from 'node:assert/strict';
import test from 'node:test';
import { establishSessionFromLink, parseSetPasswordLink } from '../src/lib/set-password.ts';

test('parseSetPasswordLink detects hash tokens, token_hash OTP, PKCE code, and errors', () => {
  assert.deepEqual(
    parseSetPasswordLink({ search: '', hash: '#access_token=at1&refresh_token=rt1&type=invite' }),
    { kind: 'tokens', accessToken: 'at1', refreshToken: 'rt1' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?token_hash=th123&type=invite', hash: '' }),
    { kind: 'otp', tokenHash: 'th123', type: 'invite' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?token_hash=th456&type=recovery', hash: '' }),
    { kind: 'otp', tokenHash: 'th456', type: 'recovery' },
  );
  assert.deepEqual(
    parseSetPasswordLink({ search: '?code=pkce-code-1', hash: '' }),
    { kind: 'code', code: 'pkce-code-1' },
  );
  const err = parseSetPasswordLink({
    search: '',
    hash: '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
  });
  assert.equal(err.kind, 'error');
});

test('establishSessionFromLink calls the right Supabase auth method and clears URL', async () => {
  const calls = [];
  let cleared = 0;
  const auth = {
    setSession: async (arg) => { calls.push(['setSession', arg]); return { data: { session: { access_token: 'ok' } }, error: null }; },
    verifyOtp: async (arg) => { calls.push(['verifyOtp', arg]); return { data: { session: { access_token: 'ok' } }, error: null }; },
    exchangeCodeForSession: async (arg) => { calls.push(['exchangeCodeForSession', arg]); return { data: { session: { access_token: 'ok' } }, error: null }; },
    getSession: async () => ({ data: { session: null }, error: null }),
  };

  let res = await establishSessionFromLink(auth, { search: '', hash: '#access_token=a&refresh_token=r' }, () => { cleared++; });
  assert.equal(res.ok, true);
  assert.deepEqual(calls.at(-1), ['setSession', { access_token: 'a', refresh_token: 'r' }]);

  res = await establishSessionFromLink(auth, { search: '?token_hash=h1&type=invite', hash: '' }, () => { cleared++; });
  assert.equal(res.ok, true);
  assert.deepEqual(calls.at(-1), ['verifyOtp', { token_hash: 'h1', type: 'invite' }]);

  res = await establishSessionFromLink(auth, { search: '?code=c1', hash: '' }, () => { cleared++; });
  assert.equal(res.ok, true);
  assert.deepEqual(calls.at(-1), ['exchangeCodeForSession', 'c1']);

  assert.equal(cleared, 3);
});

test('establishSessionFromLink reports expired or used links with admin guidance', async () => {
  const auth = {
    setSession: async () => ({ data: { session: null }, error: { message: 'Token has expired or is invalid' } }),
    verifyOtp: async () => ({ data: { session: null }, error: { message: 'Token has expired or is invalid' } }),
    exchangeCodeForSession: async () => ({ data: { session: null }, error: { message: 'expired' } }),
    getSession: async () => ({ data: { session: null }, error: null }),
  };

  const expired = await establishSessionFromLink(auth, { search: '?token_hash=old&type=invite', hash: '' }, () => {});
  assert.equal(expired.ok, false);
  assert.match(expired.message, /expired|already been used/i);
  assert.match(expired.message, /admin/i);

  const hashErr = await establishSessionFromLink(auth, { search: '', hash: '#error=access_denied&error_code=otp_expired' }, () => {});
  assert.equal(hashErr.ok, false);
  assert.match(hashErr.message, /admin/i);
});
