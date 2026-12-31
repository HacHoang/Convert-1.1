const anonymous = { isLoggedIn: false, email: '', name: '' };
const encoder = new TextEncoder();
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const bytesToBase64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const base64urlToBytes = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), char => char.charCodeAt(0));
const encode = value => bytesToBase64url(encoder.encode(JSON.stringify(value)));
const decode = value => JSON.parse(new TextDecoder().decode(base64urlToBytes(value)));
const random = () => bytesToBase64url(crypto.getRandomValues(new Uint8Array(32)));
const cookieValue = (request, name) => request.headers.get('Cookie')?.split(';').map(item => item.trim()).find(item => item.startsWith(`${name}=`))?.slice(name.length + 1);
const cookie = (name, value, age) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;

async function signingKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function sign(data, secret) {
  const payload = encode(data);
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), encoder.encode(payload));
  return `${payload}.${bytesToBase64url(new Uint8Array(signature))}`;
}

async function readSigned(value, secret) {
  if (!value || !secret) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify('HMAC', await signingKey(secret), base64urlToBytes(signature), encoder.encode(payload));
    if (!valid) return null;
    const data = decode(payload);
    return typeof data.exp === 'number' && data.exp > Date.now() ? data : null;
  } catch { return null; }
}

async function verifyGoogleIdToken(token, clientId) {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !part) || token.length > 16000) throw new Error('Invalid token');
  const header = decode(parts[0]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('Invalid algorithm');
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!response.ok) throw new Error('Google keys unavailable');
  const { keys } = await response.json();
  const jwk = keys?.find(key => key.kid === header.kid && key.kty === 'RSA' && key.use === 'sig');
  if (!jwk) throw new Error('Unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64urlToBytes(parts[2]), encoder.encode(`${parts[0]}.${parts[1]}`));
  if (!valid) throw new Error('Invalid signature');
  const payload = decode(parts[1]);
  if (payload.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss) ||
      !payload.sub || !payload.email || payload.email_verified !== true ||
      typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now() ||
      typeof payload.iat !== 'number' || payload.iat * 1000 > Date.now() + 60_000) throw new Error('Invalid claims');
  return payload;
}

export async function onRequest({ request, env, params }) {
  const route = params.route;
  const url = new URL(request.url);
  const secret = env.AUTH_COOKIE_SECRET;
  const clientId = env.GOOGLE_CLIENT_ID;
  const configured = typeof clientId === 'string' && clientId.length > 0 && typeof secret === 'string' && secret.length >= 32;
  const challengeName = '__Host-convert_login';
  const sessionName = '__Host-convert_session';

  if (request.method === 'GET' && route === 'config') {
    if (!configured) return json({ configured: false });
    const csrf = random();
    const nonce = random();
    const challenge = await sign({ csrf, nonce, exp: Date.now() + 10 * 60_000 }, secret);
    return json({ configured: true, clientId, csrf, nonce }, 200, { 'Set-Cookie': cookie(challengeName, challenge, 600) });
  }
  if (request.method === 'GET' && route === 'session') {
    const session = await readSigned(cookieValue(request, sessionName), secret);
    return json(session?.user || anonymous);
  }
  if (request.method === 'POST' && ['google', 'logout'].includes(route)) {
    if (request.headers.get('Origin') !== url.origin || !request.headers.get('Content-Type')?.startsWith('application/json'))
      return json({ error: 'Yêu cầu đăng nhập không hợp lệ. Hãy tải lại trang.' }, 403);
    if (route === 'logout') {
      const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      headers.append('Set-Cookie', cookie(sessionName, '', 0));
      headers.append('Set-Cookie', cookie(challengeName, '', 0));
      return new Response(JSON.stringify(anonymous), { headers });
    }
    if (!configured) return json({ error: 'Đăng nhập Google chưa được cấu hình.' }, 503);
    const challenge = await readSigned(cookieValue(request, challengeName), secret);
    let body;
    try {
      if (Number(request.headers.get('Content-Length') || 0) > 16000) throw new Error('Too large');
      body = await request.json();
    } catch { return json({ error: 'Yêu cầu đăng nhập không hợp lệ.' }, 400); }
    if (!challenge || !body || body.csrf !== challenge.csrf || typeof body.credential !== 'string')
      return json({ error: 'Phiên đăng nhập đã hết hạn. Đóng và mở lại menu để thử lại.' }, 403);
    try {
      const payload = await verifyGoogleIdToken(body.credential, clientId);
      if (payload.nonce !== challenge.nonce) throw new Error('Invalid nonce');
      const user = { isLoggedIn: true, id: payload.sub, email: payload.email, name: payload.name || payload.email,
        ...(typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? { avatarUrl: payload.picture } : {}) };
      const session = await sign({ user, exp: Date.now() + 8 * 60 * 60_000 }, secret);
      const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      headers.append('Set-Cookie', cookie(sessionName, session, 8 * 3600));
      headers.append('Set-Cookie', cookie(challengeName, '', 0));
      return new Response(JSON.stringify(user), { headers });
    } catch { return json({ error: 'Không xác minh được tài khoản Google. Đóng và mở lại menu để thử lại.' }, 401); }
  }
  return json({ error: 'Không tìm thấy.' }, 404);
}
