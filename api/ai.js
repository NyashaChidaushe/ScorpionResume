// One endpoint for every free AI action: write, change, review, fix, letter.
const { body, send, limited, claude } = require('./_lib/core');
const P = require('./_lib/prompts');
const CVDoc = require('../js/doc.js');
const arr = a => Array.isArray(a) ? a.map(String) : [];

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (limited(req, 'ai', 25, 60 * 60 * 1000)) return send(res, 429, { error: 'You have made a lot of requests in the last hour. Please wait a while and try again.' });
  let b;
  try { b = await body(req); } catch (e) { return send(res, 413, { error: 'That is too much to send at once. Remove some text or photos.' }); }
  const o = { ...b, spell: b.spell === 'US' ? 'US' : 'UK', pages: b.pages === '2' ? '2' : '1' };
  try {
    switch (b.action) {
      case 'write': {
        if (!String(b.material || '').trim() && !(b.images || []).length) return send(res, 400, { error: 'Add your old CV or some details about yourself first.' });
        const r = await claude(P.write(o), b.images || []);
        return send(res, 200, cvResult(r));
      }
      case 'change': {
        if (!b.cv || !String(b.request || '').trim()) return send(res, 400, { error: 'Type the changes you want.' });
        return send(res, 200, cvResult(await claude(P.change(o))));
      }
      case 'review': {
        const cvText = b.cvText || (b.cv ? CVDoc.cvText(b.cv) : '');
        if (!cvText.trim() && !(b.images || []).length) return send(res, 400, { error: 'Add a CV to review first.' });
        const r = await claude(P.review({ ...o, cvText: cvText || '(see attached images)' }), b.images || []);
        return send(res, 200, { review: r });
      }
      case 'fix': {
        const cvText = b.cvText || (b.cv ? CVDoc.cvText(b.cv) : '');
        return send(res, 200, cvResult(await claude(P.fix({ ...o, cvText, findings: b.findings || {} }))));
      }
      case 'letter': {
        if (!b.cv) return send(res, 400, { error: 'Create your CV first: letters are written from it.' });
        const r = await claude(P.letter({ ...o, cvText: CVDoc.cvText(b.cv) }));
        if (!r || !r.letter) throw Object.assign(new Error('The answer came back in the wrong shape. Try again.'), { code: 502 });
        const cv = CVDoc.cleanCV(b.cv);
        return send(res, 200, { letter: CVDoc.cleanLetter({ name: cv.name, contact: cv.contact, signature: cv.name, ...r.letter }), questions: arr(r.questions) });
      }
      default: return send(res, 400, { error: 'Unknown action' });
    }
  } catch (e) {
    console.error(e);
    return send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.code ? e.message : 'Something went wrong. Please try again.' });
  }
};
function cvResult(r) {
  if (!r || !r.cv) throw Object.assign(new Error('The answer came back in the wrong shape. Try again.'), { code: 502 });
  return { cv: CVDoc.cleanCV(r.cv), questions: arr(r.questions), flags: arr(r.flags), changes: arr(r.changes) };
}
