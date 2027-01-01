// Start an EcoCash / OneMoney express payment through Paynow.
const crypto = require('crypto');
const { Paynow } = require('paynow');
const { env, settings, body, send, limited, sign, nameKey } = require('./_lib/core');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (limited(req, 'pay', 8, 30 * 60 * 1000)) return send(res, 429, { error: 'Too many payment attempts. Please wait a few minutes.' });
  const s = settings();
  if (!s.ready.pay) return send(res, 503, { error: 'Payments are not set up yet. Please contact us.' });
  const b = await body(req).catch(() => ({}));
  const method = b.method === 'onemoney' ? 'onemoney' : 'ecocash';
  let phone = String(b.phone || '').replace(/[\s-]/g, '').replace(/^\+?263/, '0');
  if (!/^07\d{8}$/.test(phone)) return send(res, 400, { error: 'Enter your mobile number like 0771234567.' });
  const who = nameKey(b.name);
  if (who.length < 3) return send(res, 400, { error: 'Add your full name to your CV before paying.' });
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '') ? b.email : '';

  const host = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const ref = 'CV-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
  const paynow = new Paynow(env('PAYNOW_INTEGRATION_ID'), env('PAYNOW_INTEGRATION_KEY'), host + '/api/paynow-result', host + '/?paid=' + ref);
  // In Paynow test mode the auth email must be the merchant's own email.
  const payment = paynow.createPayment(ref, s.testMode ? env('PAYNOW_AUTH_EMAIL') : (email || env('PAYNOW_AUTH_EMAIL')));
  payment.add(`${s.brand} bundle (${s.days} days)`, s.price);
  try {
    const r = await paynow.sendMobile(payment, phone, method);
    if (!r || !r.success) return send(res, 400, { error: friendly(r && r.error) });
    const order = sign({ k: 'order', ref, poll: r.pollUrl, amt: s.price, who, exp: Date.now() + 60 * 60 * 1000 });
    return send(res, 200, { order, ref, instructions: r.instructions || `Check your phone: a ${method === 'ecocash' ? 'EcoCash' : 'OneMoney'} prompt will ask for your PIN to pay ${s.currency} ${s.price.toFixed(2)}.` });
  } catch (e) {
    console.error('Paynow start failed', e);
    return send(res, 502, { error: 'We could not reach Paynow. Please try again in a minute.' });
  }
};
function friendly(err) {
  const t = String(err || '').toLowerCase();
  if (t.includes('insufficient')) return 'There is not enough money in the wallet. Top up and try again.';
  if (t.includes('phone') || t.includes('number')) return 'That number was not accepted. Check it and try again.';
  return err ? 'Paynow said: ' + String(err).slice(0, 160) : 'The payment could not be started. Please try again.';
}
