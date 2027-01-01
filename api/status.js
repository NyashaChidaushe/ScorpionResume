// Check a Paynow payment. When it is paid, return a signed unlock pass.
const { Paynow } = require('paynow');
const { env, settings, body, send, verify, sign } = require('./_lib/core');
const PAID = ['paid', 'awaiting delivery', 'delivered'];
const FAILED = ['cancelled', 'failed', 'disputed', 'refunded'];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  const b = await body(req).catch(() => ({}));
  const o = verify(b.order, 'order');
  if (!o) return send(res, 400, { error: 'This payment session has expired. Please start the payment again.' });
  const paynow = new Paynow(env('PAYNOW_INTEGRATION_ID'), env('PAYNOW_INTEGRATION_KEY'));
  try {
    const r = await fetch(o.poll, { method: 'POST' });
    const text = await r.text();
    const q = paynow.parseQuery(text);
    if (!paynow.verifyHash(q)) { console.error('Paynow hash mismatch', o.ref); return send(res, 502, { error: 'We could not confirm the payment yet. Please wait and check again.' }); }
    const st = String(q.status || '').toLowerCase();
    if (PAID.includes(st)) {
      if (String(q.reference) !== o.ref || Math.abs(Number(q.amount) - o.amt) > 0.001) { console.error('Paynow mismatch', o.ref, q.reference, q.amount); return send(res, 400, { error: 'The payment details did not match. Please contact us with your reference.' }); }
      const s = settings();
      const unlock = sign({ k: 'unlock', ref: o.ref, who: o.who, exp: Date.now() + s.days * 86400000 });
      console.log('PAID', o.ref, q.paynowreference, q.amount);
      return send(res, 200, { status: 'paid', unlock, ref: o.ref, until: Date.now() + s.days * 86400000 });
    }
    if (FAILED.includes(st)) return send(res, 200, { status: 'failed', message: st === 'cancelled' ? 'The payment was cancelled.' : 'The payment did not go through.' });
    return send(res, 200, { status: 'pending' });
  } catch (e) {
    console.error('Paynow poll failed', e);
    return send(res, 200, { status: 'pending' });
  }
};
