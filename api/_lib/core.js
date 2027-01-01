// Shared server helpers: settings, signed tokens, rate limits, Claude calls.
const crypto = require('crypto');

const env = (k, d = '') => (process.env[k] ?? d).toString().trim();
const settings = () => ({
  brand: env('BRAND_NAME', 'Scorpion CV Builder'),
  price: Number(env('BUNDLE_PRICE', '5')) || 5,
  currency: env('CURRENCY', 'USD'),
  days: Number(env('UNLOCK_DAYS', '7')) || 7,
  whatsapp: env('SUPPORT_WHATSAPP', ''),
  email: env('SUPPORT_EMAIL', ''),
  testMode: env('PAYNOW_TEST_MODE', 'true') !== 'false',
  ready: { ai: !!env('ANTHROPIC_API_KEY'), pay: !!(env('PAYNOW_INTEGRATION_ID') && env('PAYNOW_INTEGRATION_KEY') && env('PAYNOW_AUTH_EMAIL')) },
});

// ---------- signed tokens (no database needed) ----------
function secret() {
  const s = env('SIGNING_SECRET');
  if (s) return s;
  const k = env('PAYNOW_INTEGRATION_KEY') || env('ANTHROPIC_API_KEY');
  if (!k) throw new Error('SIGNING_SECRET is not set');
  return crypto.createHmac('sha256', k).update('scorpion-cv-tokens').digest('hex');
}
const b64 = s => Buffer.from(s).toString('base64url');
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return body + '.' + mac;
}
function verify(token, kind) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const good = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (kind && p.k !== kind) return null;
    if (p.exp && Date.now() > p.exp) return null;
    return p;
  } catch (e) { return null; }
}
// The bundle belongs to one person: downloads must carry the name it was bought for.
const nameKey = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');

// ---------- small in-memory rate limit (per server instance) ----------
const hits = new Map();
function limited(req, bucket, max, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'x';
  const key = bucket + ':' + ip, now = Date.now();
  const h = hits.get(key);
  if (!h || now > h.reset) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
  h.n++;
  if (hits.size > 5000) for (const [k, v] of hits) if (now > v.reset) hits.delete(k);
  return h.n > max;
}

// ---------- request / response ----------
async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 6e6) throw new Error('too large'); }
  return raw ? JSON.parse(raw) : {};
}
function send(res, code, data) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); }

// ---------- Claude ----------
async function claude(prompt, images = []) {
  const key = env('ANTHROPIC_API_KEY');
  if (!key) { const e = new Error('The AI service is not set up yet.'); e.code = 503; throw e; }
  const content = [];
  for (const im of images.slice(0, 4)) {
    const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(im || '');
    if (m) content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
  }
  content.push({ type: 'text', text: prompt });
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: env('CLAUDE_MODEL', 'claude-sonnet-5-5'), max_tokens: 8000, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) { const t = await r.text(); console.error('Claude error', r.status, t.slice(0, 500)); const e = new Error(r.status === 429 || r.status === 529 ? 'The writing service is busy. Try again in a minute.' : 'The writing service had a problem. Try again.'); e.code = 502; throw e; }
  const j = await r.json();
  const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  return parseJSON(text);
}
function parseJSON(t) {
  const tryP = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };
  let v = tryP(t.trim());
  if (v === undefined) { const f = /```(?:json)?\s*([\s\S]*?)```/.exec(t); if (f) v = tryP(f[1]); }
  if (v === undefined) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) v = tryP(t.slice(a, b + 1)); }
  if (v === undefined) { const e = new Error('The answer came back in the wrong shape. Try again.'); e.code = 502; throw e; }
  return v;
}

module.exports = { env, settings, sign, verify, nameKey, limited, body, send, claude };
