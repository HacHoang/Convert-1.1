const { test } = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto, generateKeyPairSync, createSign } = require('node:crypto');

test('Cloudflare auth config, signed session, Google token verification, and logout', async () => {
  globalThis.crypto ||= webcrypto;
  const { onRequest } = await import('../functions/api/auth/[route].js');
  const env = { GOOGLE_CLIENT_ID: 'example.apps.googleusercontent.com', AUTH_COOKIE_SECRET: 'a-long-random-secret-for-local-tests-only-123456789' };
  const call = (route, method = 'GET', cookie = '', body, origin = 'https://hermes.pages.dev') => onRequest({
    env, params: { route }, request: new Request(`https://hermes.pages.dev/api/auth/${route}`, {
      method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { Origin: origin, 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  });

  const config = await call('config');
  assert.equal(config.status, 200);
  const challengeCookie = config.headers.get('set-cookie').split(';')[0];
  const { csrf, nonce, configured } = await config.json();
  assert.equal(configured, true);
  assert.equal((await (await call('session')).json()).isLoggedIn, false);
  assert.equal((await call('google', 'POST', challengeCookie, { csrf, credential: 'bad' }, 'https://wrong.example')).status, 403);

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ keys: [{ ...jwk, kid: 'test-key', use: 'sig' }] }), { status: 200 });
  try {
    const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const header = base64({ alg: 'RS256', kid: 'test-key' });
    const payload = base64({ aud: env.GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', sub: 'user-1',
      email: 'reader@example.com', email_verified: true, name: 'Reader', nonce,
      iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 });
    const signed = `${header}.${payload}`;
    const signature = createSign('RSA-SHA256').update(signed).end().sign(privateKey).toString('base64url');
    const login = await call('google', 'POST', challengeCookie, { csrf, credential: `${signed}.${signature}` });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).email, 'reader@example.com');
    const sessionCookie = login.headers.getSetCookie().find(value => value.startsWith('__Host-convert_session=')).split(';')[0];
    assert.equal((await (await call('session', 'GET', sessionCookie)).json()).email, 'reader@example.com');
    assert.equal((await (await call('session', 'GET', `${sessionCookie}tampered`)).json()).isLoggedIn, false);
    const logout = await call('logout', 'POST', sessionCookie, {});
    assert.equal(logout.status, 200);
    assert.ok(logout.headers.getSetCookie().some(value => value.startsWith('__Host-convert_session=;')));
  } finally { globalThis.fetch = originalFetch; }
});
