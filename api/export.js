// Build the final Word or PDF file, only with a valid unlock pass for the same person.
const { body, send, verify, nameKey, limited } = require('./_lib/core');
const CVDoc = require('../js/doc.js');
const D = require('docx');
const PdfPrinter = require('pdfmake');
const printer = new PdfPrinter({
  Times: { normal: 'Times-Roman', bold: 'Times-Bold', italics: 'Times-Italic', bolditalics: 'Times-BoldItalic' },
  Helvetica: { normal: 'Helvetica', bold: 'Helvetica-Bold', italics: 'Helvetica-Oblique', bolditalics: 'Helvetica-BoldOblique' },
});

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (limited(req, 'export', 120, 60 * 60 * 1000)) return send(res, 429, { error: 'Too many downloads. Please wait a little.' });
  const b = await body(req).catch(() => ({}));
  const pass = verify(b.unlock, 'unlock');
  if (!pass) return send(res, 402, { error: 'Your access has ended or is not valid. Unlock the bundle to download.' });
  const isCV = b.kind === 'cv';
  const model = isCV ? CVDoc.cleanCV(b.model) : CVDoc.cleanLetter(b.model);
  if (nameKey(model.name) !== pass.who) return send(res, 403, { error: 'This bundle was bought for a different name. Each bundle covers one person.' });
  const opts = { paper: b.paper === 'Letter' ? 'Letter' : 'A4', size: b.size, margin: 'narrow', template: String(b.template || '') };
  try {
    if (b.format === 'docx') {
      const buf = await D.Packer.toBuffer(isCV ? CVDoc.cvDocx(D, model, opts) : CVDoc.letterDocx(D, model, opts));
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.statusCode = 200; return res.end(buf);
    }
    const doc = printer.createPdfKitDocument(isCV ? CVDoc.cvPdf(model, opts) : CVDoc.letterPdf(model, opts));
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => { res.setHeader('Content-Type', 'application/pdf'); res.statusCode = 200; res.end(Buffer.concat(chunks)); });
    doc.end();
  } catch (e) { console.error(e); send(res, 500, { error: 'The file could not be made. Please try again.' }); }
};
