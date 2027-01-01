// Harvard-style document builders: one model -> on-screen preview, Word (.docx) and PDF.
// Several layouts (see TEMPLATES), all one column with rule-underlined headings,
// justified body and narrow (0.5") margins. "Classic" is the Harvard house style.
(function (root) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arr = a => Array.isArray(a) ? a.filter(x => x != null && x !== '') : [];
  const str = s => String(s ?? '').trim();
  const PAPER = {
    A4: { tw: 11906, th: 16838, pw: 595.28, ph: 841.89 },
    Letter: { tw: 12240, th: 15840, pw: 612, ph: 792 },
  };
  // Layouts. All are one column with real text and standard headings, so applicant tracking systems can read them.
  const STD = ['summary', 'competencies', 'experience', 'education', 'certifications', 'additional', 'references'];
  const TEMPLATES = {
    classic: { label: 'Classic', note: 'Harvard style, suits most jobs', font: 'times', align: 'center', color: '000000', size: 10.5, bar: true, order: STD },
    modern: { label: 'Modern', note: 'Sans-serif with navy headings', font: 'sans', align: 'left', color: '1F3A5F', size: 10, order: STD },
    executive: { label: 'Executive', note: 'Experience before skills, for senior roles', font: 'times', align: 'center', color: '000000', size: 11, centerHeads: true, order: ['summary', 'experience', 'competencies', 'education', 'certifications', 'additional', 'references'] },
    compact: { label: 'Compact', note: 'Smaller type for a long work history', font: 'sans', align: 'left', color: '000000', size: 9.5, order: STD },
    graduate: { label: 'Graduate', note: 'Education first, for school and college leavers', font: 'times', align: 'left', color: '1F3A5F', size: 10.5, order: ['summary', 'education', 'competencies', 'experience', 'certifications', 'additional', 'references'] },
  };
  const opt = o => {
    const template = Object.prototype.hasOwnProperty.call(TEMPLATES, o?.template) ? o.template : 'classic', t = TEMPLATES[template];
    return { template, t, paper: PAPER[o?.paper] ? o.paper : 'A4', size: Number(o?.size) || t.size, margin: o?.margin === 'normal' ? 'normal' : 'narrow' };
  };
  const webFont = t => t.font === 'sans' ? 'Arial,Arimo,Helvetica,sans-serif' : "'Times New Roman',Tinos,Times,serif";
  const wordFont = t => t.font === 'sans' ? 'Arial' : 'Times New Roman';
  const pdfFont = t => t.font === 'sans' ? 'Helvetica' : 'Times';
  const sheetAttrs = (o, size, margin, extra = '') => `class="sheet ${extra}t-${o.template} ${o.paper}" style="--fs:${size}pt;--mg:${margin};--ff:${webFont(o.t)};--hc:#${o.t.color}"`;
  const marginTw = o => o.margin === 'normal' ? 1080 : 720;

  // Keep PDF text inside the standard Times character set.
  const pdfSafe = s => String(s ?? '')
    .replace(/[\u2010\u2011\u2012]/g, '-').replace(/\u2015/g, '\u2014')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2192\u2794\u27A4\u25B8\u25BA\u25CF\u25AA\u25A0\u2023\u2043\u2219]/g, '\u2022')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2020\u2021\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/g, '');

  // ---------- normalise ----------
  function cleanCV(m) {
    m = m || {};
    return {
      name: str(m.name), contact: str(m.contact), headline: str(m.headline), summary: str(m.summary),
      competencies: arr(m.competencies).map(str),
      experience: arr(m.experience).map(j => ({ org: str(j.org), location: str(j.location), title: str(j.title), dates: str(j.dates), bullets: arr(j.bullets).map(str) })),
      education: arr(m.education).map(e => ({ institution: str(e.institution), location: str(e.location), qualification: str(e.qualification), dates: str(e.dates), details: str(e.details) })),
      certifications: arr(m.certifications).map(c => typeof c === 'string' ? { label: '', text: str(c) } : { label: str(c.label), text: str(c.text) }),
      additional: arr(m.additional).map(c => typeof c === 'string' ? { label: '', text: str(c) } : { label: str(c.label), text: str(c.text) }),
      references: arr(m.references).map(r => ({ name: str(r.name), role: str(r.role), contact: str(r.contact) })),
      referencesNote: str(m.referencesNote),
    };
  }
  function cleanLetter(m) {
    m = m || {};
    return {
      name: str(m.name), contact: str(m.contact), date: str(m.date), recipient: arr(m.recipient).map(str),
      subject: str(m.subject), salutation: str(m.salutation) || 'Dear Hiring Manager,',
      paragraphs: arr(m.paragraphs).map(str), closing: str(m.closing) || 'Yours sincerely,', signature: str(m.signature) || str(m.name),
      after: arr(m.after).map(str),
    };
  }
  const refLine = r => [r.name, r.role, r.contact].filter(Boolean).join('  •  ');
  const titleUp = s => s.toUpperCase();

  // ---------- preview (HTML) ----------
  function previewCV(m, o) {
    m = cleanCV(m); o = opt(o);
    const two = (l, r, cls) => `<div class="tw ${cls || ''}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`;
    const h = t => `<h4>${esc(t)}</h4>`;
    const lab = c => `<p class="j">${c.label ? `<b>${esc(c.label)}:</b> ` : ''}${esc(c.text)}</p>`;
    let s = `<div class="nm">${esc(titleUp(m.name || 'Your Name'))}</div><div class="ct">${esc(m.contact)}</div>`;
    if (m.headline) s += `<div class="hl">${esc(m.headline)}</div>`;
    const sec = {
      summary: () => m.summary ? h('Professional Summary') + `<p class="j">${esc(m.summary)}</p>` : '',
      competencies: () => m.competencies.length ? h('Core Competencies') + `<div class="cg">${m.competencies.map(c => `<span>\u2022 ${esc(c)}</span>`).join('')}</div>` : '',
      experience: () => m.experience.length ? h('Professional Experience') + m.experience.map(j =>
        `<div class="job">${two(j.org, j.location, 'b')}${two(j.title, j.dates, 'i')}<ul>${j.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div>`).join('') : '',
      education: () => m.education.length ? h('Education') + m.education.map(e =>
        `<div class="job">${two(e.institution, e.location, 'b')}${two(e.qualification, e.dates, 'i')}${e.details ? `<p class="j">${esc(e.details)}</p>` : ''}</div>`).join('') : '',
      certifications: () => m.certifications.length ? h('Certifications & Training') + m.certifications.map(lab).join('') : '',
      additional: () => m.additional.length ? h('Additional Information') + m.additional.map(lab).join('') : '',
      references: () => m.references.length || m.referencesNote ? h('References') + (m.references.length ? m.references.map(r => `<p>${esc(refLine(r))}</p>`).join('') : `<p>${esc(m.referencesNote)}</p>`) : '',
    };
    s += o.t.order.map(k => sec[k]()).join('');
    return `<div ${sheetAttrs(o, o.size, o.margin === 'normal' ? '0.75in' : '0.5in')}>${s}</div>`;
  }
  function previewLetter(m, o) {
    m = cleanLetter(m); o = opt(o);
    let s = `<div class="nm">${esc(titleUp(m.name || 'Your Name'))}</div><div class="ct rule">${esc(m.contact)}</div>`;
    if (m.date) s += `<p class="gap">${esc(m.date)}</p>`;
    if (m.recipient.length) s += `<p class="gap">${m.recipient.map(esc).join('<br>')}</p>`;
    if (m.subject) s += `<p class="gap"><b>${esc(m.subject)}</b></p>`;
    s += `<p class="gap">${esc(m.salutation)}</p>` + m.paragraphs.map(p => `<p class="j gap">${esc(p)}</p>`).join('');
    s += `<p class="sig">${esc(m.closing)}</p><p><b>${esc(m.signature)}</b>${m.after.map(a => '<br>' + esc(a)).join('')}</p>`;
    return `<div ${sheetAttrs(o, Math.max(o.size, 11), '0.75in', 'letter ')}>${s}</div>`;
  }

  // ---------- Word (.docx) ----------
  function cvDocx(D, m, o) {
    m = cleanCV(m); o = opt(o);
    const { Document, Paragraph, TextRun, AlignmentType, BorderStyle, LevelFormat, TabStopType } = D;
    const P = PAPER[o.paper], MG = marginTw(o), RIGHT = P.tw - 2 * MG, J = AlignmentType.JUSTIFIED, HS = Math.round(o.size * 2);
    const line = { style: BorderStyle.SINGLE, size: 6, color: o.t.color, space: 1 };
    const TOP = o.t.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;
    const heading = t => new Paragraph({ keepNext: true, alignment: o.t.centerHeads ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { before: 150, after: 70 }, border: { bottom: line }, children: [new TextRun({ text: t.toUpperCase(), bold: true, size: HS + 1, color: o.t.color })] });
    const two = (l, r, x = {}) => new Paragraph({ keepNext: true, spacing: { before: x.before || 0, after: x.after || 0 }, tabStops: [{ type: TabStopType.RIGHT, position: RIGHT }],
      children: [new TextRun({ text: l, bold: x.bold, italics: x.italics }), new TextRun({ text: '\t' + r, bold: x.bold, italics: x.italics })] });
    const bullet = t => new Paragraph({ numbering: { reference: 'b', level: 0 }, alignment: J, spacing: { after: 20 }, children: [new TextRun(t)] });
    const lab = c => new Paragraph({ alignment: J, spacing: { after: 40 }, children: [...(c.label ? [new TextRun({ text: c.label + ': ', bold: true })] : []), new TextRun(c.text)] });
    const COL = Math.floor(RIGHT / 3);
    const k = [
      new Paragraph({ alignment: TOP, spacing: { after: 20 }, children: [new TextRun({ text: m.name.toUpperCase(), bold: true, size: HS + 9, color: o.t.color })] }),
      new Paragraph({ alignment: TOP, spacing: { after: 60 }, children: [new TextRun(m.contact)] }),
    ];
    if (m.headline) k.push(new Paragraph({ alignment: TOP, spacing: { after: 60 }, ...(o.t.bar ? { border: { top: { ...line, space: 3 }, bottom: { ...line, space: 3 } } } : {}), children: [new TextRun({ text: m.headline, bold: true, size: o.t.bar ? HS - 1 : HS + 1 })] }));
    const sec = {
      summary: () => { if (m.summary) k.push(heading('Professional Summary'), new Paragraph({ alignment: J, spacing: { after: 40 }, children: [new TextRun(m.summary)] })); },
      competencies: () => {
        if (!m.competencies.length) return;
        k.push(heading('Core Competencies'));
        for (let i = 0; i < m.competencies.length; i += 3) {
          const row = m.competencies.slice(i, i + 3).map(c => '\u2022  ' + c).join('\t');
          k.push(new Paragraph({ spacing: { after: 30 }, tabStops: [{ type: TabStopType.LEFT, position: COL }, { type: TabStopType.LEFT, position: COL * 2 }], children: [new TextRun(row)] }));
        }
      },
      experience: () => { if (!m.experience.length) return; k.push(heading('Professional Experience')); m.experience.forEach((j, i) => k.push(two(j.org, j.location, { bold: true, before: i ? 100 : 20 }), two(j.title, j.dates, { italics: true, after: 30 }), ...j.bullets.map(bullet))); },
      education: () => { if (!m.education.length) return; k.push(heading('Education')); m.education.forEach((e, i) => { k.push(two(e.institution, e.location, { bold: true, before: i ? 60 : 20 }), two(e.qualification, e.dates, { italics: true, after: 20 })); if (e.details) k.push(new Paragraph({ alignment: J, spacing: { after: 20 }, children: [new TextRun(e.details)] })); }); },
      certifications: () => { if (m.certifications.length) k.push(heading('Certifications & Training'), ...m.certifications.map(lab)); },
      additional: () => { if (m.additional.length) k.push(heading('Additional Information'), ...m.additional.map(lab)); },
      references: () => { if (m.references.length || m.referencesNote) { k.push(heading('References')); (m.references.length ? m.references.map(refLine) : [m.referencesNote]).forEach(t => k.push(new Paragraph({ spacing: { after: 30 }, children: [new TextRun(t)] }))); } },
    };
    o.t.order.forEach(key => sec[key]());
    return new Document({
      creator: m.name, title: m.name + ' CV',
      styles: { default: { document: { run: { font: wordFont(o.t), size: HS } } } },
      numbering: { config: [{ reference: 'b', levels: [{ level: 0, format: LevelFormat.BULLET, text: '\u2022', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 270 } } } }] }] },
      sections: [{ properties: { page: { size: { width: P.tw, height: P.th }, margin: { top: MG, bottom: MG, left: MG, right: MG } } }, children: k }],
    });
  }
  function letterDocx(D, m, o) {
    m = cleanLetter(m); o = opt(o);
    const { Document, Paragraph, TextRun, AlignmentType, BorderStyle } = D;
    const P = PAPER[o.paper], HS = Math.round(Math.max(o.size, 11) * 2), J = AlignmentType.JUSTIFIED;
    const ln = (t, after = 0, x = {}) => new Paragraph({ spacing: { after }, children: [new TextRun({ text: t, ...x })] });
    const TOP = o.t.align === 'center' ? AlignmentType.CENTER : AlignmentType.LEFT;
    const k = [
      new Paragraph({ alignment: TOP, spacing: { after: 20 }, children: [new TextRun({ text: m.name.toUpperCase(), bold: true, size: HS + 8, color: o.t.color })] }),
      new Paragraph({ alignment: TOP, spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: o.t.color, space: 4 } }, children: [new TextRun(m.contact)] }),
    ];
    if (m.date) k.push(ln(m.date, 240));
    m.recipient.forEach((r, i) => k.push(ln(r, i === m.recipient.length - 1 ? 240 : 0)));
    if (m.subject) k.push(ln(m.subject, 200, { bold: true }));
    k.push(ln(m.salutation, 200));
    m.paragraphs.forEach(p => k.push(new Paragraph({ alignment: J, spacing: { after: 180, line: 264 }, children: [new TextRun(p)] })));
    k.push(ln(m.closing, 480), ln(m.signature, 0, { bold: true }), ...m.after.map(a => ln(a)));
    return new Document({
      creator: m.name, title: (m.subject || 'Letter') + ' - ' + m.name,
      styles: { default: { document: { run: { font: wordFont(o.t), size: HS } } } },
      sections: [{ properties: { page: { size: { width: P.tw, height: P.th }, margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } }, children: k }],
    });
  }

  // ---------- PDF (pdfmake definition) ----------
  function rule(w, color = '000000', y = 1) { return { canvas: [{ type: 'line', x1: 0, y1: y, x2: w, y2: y, lineWidth: 0.6, lineColor: '#' + color }] }; }
  function cvPdf(m, o) {
    m = cleanCV(m); o = opt(o);
    const P = PAPER[o.paper], MG = o.margin === 'normal' ? 54 : 36, W = P.pw - 2 * MG, fs = o.size, S = pdfSafe;
    const c = [];
    const hc = '#' + o.t.color, top = o.t.align;
    const heading = t => { c.push({ text: S(t.toUpperCase()), bold: true, fontSize: fs + 0.5, color: hc, alignment: o.t.centerHeads ? 'center' : 'left', margin: [0, 7, 0, 0] }, { ...rule(W, o.t.color), margin: [0, 1, 0, 4] }); };
    const two = (l, r, x = {}) => ({ columns: [{ text: S(l), bold: x.bold, italics: x.italics, width: '*' }, { text: S(r), bold: x.bold, italics: x.italics, alignment: 'right', width: 'auto' }], columnGap: 8, margin: [0, x.top || 0, 0, x.bottom || 0] });
    const lab = q => ({ text: [...(q.label ? [{ text: S(q.label) + ': ', bold: true }] : []), S(q.text)], alignment: 'justify', margin: [0, 0, 0, 2] });
    c.push({ text: S(m.name.toUpperCase()), bold: true, fontSize: fs + 4.5, color: hc, alignment: top }, { text: S(m.contact), alignment: top, margin: [0, 1, 0, 3] });
    if (m.headline && o.t.bar) c.push(rule(W), { text: S(m.headline), bold: true, fontSize: fs - 0.5, alignment: top, margin: [0, 2, 0, 2] }, { ...rule(W), margin: [0, 0, 0, 1] });
    else if (m.headline) c.push({ text: S(m.headline), bold: true, fontSize: fs + 0.5, alignment: top, margin: [0, 0, 0, 2] });
    const ul = b => ({ ul: b.map(t => ({ text: S(t), alignment: 'justify', margin: [0, 0, 0, 1] })), margin: [6, 1, 0, 0] });
    const sec = {
      summary: () => { if (m.summary) { heading('Professional Summary'); c.push({ text: S(m.summary), alignment: 'justify' }); } },
      competencies: () => {
        if (!m.competencies.length) return;
        heading('Core Competencies');
        const rows = []; for (let i = 0; i < m.competencies.length; i += 3) rows.push([0, 1, 2].map(j => ({ text: m.competencies[i + j] ? '\u2022  ' + S(m.competencies[i + j]) : '', margin: [0, 0, 0, 1] })));
        c.push({ table: { widths: ['*', '*', '*'], body: rows }, layout: 'noBorders' });
      },
      experience: () => { if (m.experience.length) { heading('Professional Experience'); m.experience.forEach((j, i) => c.push({ stack: [two(j.org, j.location, { bold: true, top: i ? 5 : 0 }), two(j.title, j.dates, { italics: true, bottom: 1 })], unbreakable: true }, ul(j.bullets))); } },
      education: () => { if (m.education.length) { heading('Education'); m.education.forEach((e, i) => c.push({ stack: [two(e.institution, e.location, { bold: true, top: i ? 3 : 0 }), two(e.qualification, e.dates, { italics: true }), ...(e.details ? [{ text: S(e.details), alignment: 'justify', margin: [0, 1, 0, 0] }] : [])], unbreakable: true })); } },
      certifications: () => { if (m.certifications.length) { heading('Certifications & Training'); m.certifications.forEach(q => c.push(lab(q))); } },
      additional: () => { if (m.additional.length) { heading('Additional Information'); m.additional.forEach(q => c.push(lab(q))); } },
      references: () => { if (m.references.length || m.referencesNote) { heading('References'); (m.references.length ? m.references.map(refLine) : [m.referencesNote]).forEach(t => c.push({ text: S(t), margin: [0, 0, 0, 1] })); } },
    };
    o.t.order.forEach(k => sec[k]());
    return { pageSize: { width: P.pw, height: P.ph }, pageMargins: [MG, MG, MG, MG], content: c, defaultStyle: { font: pdfFont(o.t), fontSize: fs, lineHeight: 1.14 }, info: { title: S(m.name + ' CV'), author: S(m.name) } };
  }
  function letterPdf(m, o) {
    m = cleanLetter(m); o = opt(o);
    const P = PAPER[o.paper], MG = 54, W = P.pw - 2 * MG, fs = Math.max(o.size, 11), S = pdfSafe;
    const c = [
      { text: S(m.name.toUpperCase()), bold: true, fontSize: fs + 4, color: '#' + o.t.color, alignment: o.t.align },
      { text: S(m.contact), alignment: o.t.align, margin: [0, 1, 0, 3] }, { ...rule(W, o.t.color), margin: [0, 0, 0, 14] },
    ];
    if (m.date) c.push({ text: S(m.date), margin: [0, 0, 0, 12] });
    if (m.recipient.length) c.push({ text: m.recipient.map(S).join('\n'), margin: [0, 0, 0, 12] });
    if (m.subject) c.push({ text: S(m.subject), bold: true, margin: [0, 0, 0, 10] });
    c.push({ text: S(m.salutation), margin: [0, 0, 0, 10] });
    m.paragraphs.forEach(p => c.push({ text: S(p), alignment: 'justify', margin: [0, 0, 0, 9] }));
    c.push({ text: S(m.closing), margin: [0, 4, 0, 26] }, { text: S(m.signature), bold: true }, ...m.after.map(a => ({ text: S(a) })));
    return { pageSize: { width: P.pw, height: P.ph }, pageMargins: [MG, MG, MG, MG], content: c, defaultStyle: { font: pdfFont(o.t), fontSize: fs, lineHeight: 1.12 }, info: { title: S(m.subject || 'Letter'), author: S(m.name) } };
  }

  // ---------- plain text (for copying into forms) ----------
  function cvText(m) {
    m = cleanCV(m);
    const L = [m.name.toUpperCase(), m.contact, m.headline, ''];
    const sec = t => L.push(t.toUpperCase(), '');
    if (m.summary) { sec('Professional Summary'); L.push(m.summary, ''); }
    if (m.competencies.length) { sec('Core Competencies'); L.push(m.competencies.map(c => '• ' + c).join('\n'), ''); }
    if (m.experience.length) { sec('Professional Experience'); m.experience.forEach(j => L.push(`${j.org}, ${j.location}`, `${j.title} | ${j.dates}`, ...j.bullets.map(b => '• ' + b), '')); }
    if (m.education.length) { sec('Education'); m.education.forEach(e => L.push(`${e.institution}, ${e.location}`, `${e.qualification} | ${e.dates}`, ...(e.details ? [e.details] : []), '')); }
    if (m.certifications.length) { sec('Certifications & Training'); m.certifications.forEach(q => L.push((q.label ? q.label + ': ' : '') + q.text)); L.push(''); }
    if (m.additional.length) { sec('Additional Information'); m.additional.forEach(q => L.push((q.label ? q.label + ': ' : '') + q.text)); L.push(''); }
    if (m.references.length || m.referencesNote) { sec('References'); (m.references.length ? m.references.map(refLine) : [m.referencesNote]).forEach(t => L.push(t)); }
    return L.filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n').trim();
  }
  function letterText(m) {
    m = cleanLetter(m);
    return [m.date, '', ...m.recipient, '', m.subject, '', m.salutation, '', ...m.paragraphs.flatMap(p => [p, '']), m.closing, '', m.signature, ...m.after].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  root.CVDoc = { cleanCV, cleanLetter, previewCV, previewLetter, cvDocx, letterDocx, cvPdf, letterPdf, cvText, letterText, esc, TEMPLATES };
  if (typeof module !== 'undefined') module.exports = root.CVDoc;
})(typeof window !== 'undefined' ? window : globalThis);
