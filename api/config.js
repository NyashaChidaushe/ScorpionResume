const { settings, send } = require('./_lib/core');
const P = require('./_lib/prompts');
module.exports = (req, res) => {
  const s = settings();
  send(res, 200, { brand: s.brand, price: s.price, currency: s.currency, days: s.days, whatsapp: s.whatsapp, email: s.email, testMode: s.testMode, ready: s.ready,
    letters: Object.entries(P.LETTERS).filter(([k]) => k !== 'cover').map(([value, label]) => ({ value, label })) });
};
