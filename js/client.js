{
const $ = id => document.getElementById(id);
const esc = CVDoc.esc;
const KEY = 'scv.v1';
const nameKey = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z]/g, '');
const FIELDS = ['name', 'phone', 'email', 'location', 'job', 'material', 'clCompany', 'clRole', 'clRecipient', 'clNotes', 'ltType', 'ltRecipient', 'ltNotes', 'payPhone'];

let cfg = { brand: 'Scorpion CV Builder', price: 5, currency: 'USD', days: 7, letters: [] };
let st = load(), files = [], view = 'cv', method = 'ecocash';
if (st.template && !Object.prototype.hasOwnProperty.call(CVDoc.TEMPLATES, st.template)) delete st.template;
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }, 250); }
const money = n => (cfg.currency === 'USD' ? 'US$' : cfg.currency + ' ') + Number(n).toFixed(2);
const unlocked = () => !!(st.unlock && st.until > Date.now() && st.cv && nameKey(st.cv.name) === st.who);
function setStatus(id, t, err) { const el = $(id); if (!el) return; el.textContent = t; el.classList.toggle('err', !!err); }

// ---------- server calls ----------
async function post(url, data) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('json')) { if (!r.ok) throw new Error('Something went wrong. Please try again.'); return r; }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
}
async function ai(action, data, status, btn) {
  btn && (btn.disabled = true);
  const t0 = Date.now(); setStatus(status, 'Writing… this usually takes 20 to 60 seconds.');
  const tick = setInterval(() => setStatus(status, `Writing… ${Math.round((Date.now() - t0) / 1000)} s`), 1000);
  try { return await post('/api/ai', { action, spell: 'UK', pages: '1', ...data }); }
  catch (e) { setStatus(status, e.message || 'Something went wrong. Please try again.', true); throw e; }
  finally { clearInterval(tick); btn && (btn.disabled = false); }
}

// ---------- steps ----------
function go(n, scroll = true) {
  document.querySelectorAll('.step').forEach(s => s.classList.toggle('on', s.id === 'step' + n));
  document.querySelectorAll('.steps button').forEach(b => b.dataset.step == n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  st.step = n; save();
  if (n == 4) renderPay();
  if (n == 3 && st.cover) setView('cover'); else if (n <= 2 || n == 4) setView('cv');
  if (scroll && innerWidth < 980) document.querySelector('.work').scrollIntoView({ block: 'start' });
}
document.querySelectorAll('.steps button').forEach(b => b.onclick = () => {
  if (+b.dataset.step > 1 && !st.cv) { go(1); setStatus('st1', 'Create your CV first.', true); return; }
  go(+b.dataset.step);
});
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) go(+g.dataset.go); });

// ---------- inputs ----------
for (const id of FIELDS) $(id).addEventListener('input', () => { st[id] = $(id).value; save(); });

// ---------- files ----------
function renderFiles() { $('fileList').innerHTML = files.map((f, i) => `<span class="chip">${esc(f.name)}${f.note ? ' · ' + esc(f.note) : ''}<button data-i="${i}" aria-label="Remove ${esc(f.name)}">×</button></span>`).join(''); }
$('fileList').onclick = e => { const b = e.target.closest('button'); if (b) { files.splice(+b.dataset.i, 1); renderFiles(); } };
$('drop').onclick = () => $('file').click();
$('drop').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file').click(); } };
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = e => { e.preventDefault(); $('drop').classList.remove('over'); addFiles(e.dataTransfer.files); };
$('file').onchange = () => { addFiles($('file').files); $('file').value = ''; };
const loaded = {};
const script = src => loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; no(new Error('load')); }; document.head.append(s); }));
const LIB = { mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.9.0/mammoth.browser.min.js', pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js' };
async function shrink(src) { // any image or canvas -> JPEG data URL, max 1600px
  const img = src instanceof HTMLCanvasElement ? src : await createImageBitmap(src);
  const sc = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
async function addFiles(list) {
  for (const f of list) {
    const it = { name: f.name, note: 'reading…' }; files.push(it); renderFiles();
    try {
      const n = f.name.toLowerCase();
      if (n.endsWith('.docx')) { await script(LIB.mammoth); it.text = (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value; it.note = 'ready'; }
      else if (n.endsWith('.pdf')) await readPdf(f, it);
      else if (f.type.startsWith('image/')) { it.image = await shrink(f); it.note = 'photo'; }
      else { it.text = await f.text(); it.note = 'ready'; }
    } catch (e) { it.note = 'could not read this file'; }
    renderFiles();
  }
}
async function readPdf(f, it) {
  await script(LIB.worker); await script(LIB.pdfjs);
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
  let text = '';
  for (let p = 1; p <= Math.min(pdf.numPages, 8); p++) { const tc = await (await pdf.getPage(p)).getTextContent(); text += tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n'; }
  if (text.replace(/\s/g, '').length > 80) { it.text = text; it.note = 'ready'; return; }
  it.note = 'scanned: sent as pictures';
  for (let p = 1; p <= Math.min(pdf.numPages, 3); p++) {
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1.6 }), c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const url = await shrink(c);
    if (p === 1) it.image = url; else files.push({ name: `${f.name} page ${p}`, image: url, note: 'page' });
  }
}
const fileText = () => files.filter(f => f.text).map(f => `--- ${f.name} ---\n${f.text.slice(0, 30000)}`).join('\n\n');
const fileImages = () => files.filter(f => f.image).map(f => f.image).slice(0, 4);

// ---------- free review of an uploaded CV (front page) ----------
let heroItems = [];
async function heroAdd(list) {
  if (!list.length) return;
  const before = files.length; setStatus('stHero', 'Reading your file…'); $('heroOut').innerHTML = '';
  await addFiles([list[0]]);
  heroItems = files.slice(before);
  const ok = heroItems.some(f => f.text || f.image);
  setStatus('stHero', ok ? `${list[0].name} is ready.` : 'We could not read that file. Try Word (.docx), PDF or a photo.', !ok);
}
$('heroDrop').onclick = () => $('heroFile').click();
$('heroDrop').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('heroFile').click(); } };
$('heroDrop').ondragover = e => { e.preventDefault(); $('heroDrop').classList.add('over'); };
$('heroDrop').ondragleave = () => $('heroDrop').classList.remove('over');
$('heroDrop').ondrop = e => { e.preventDefault(); $('heroDrop').classList.remove('over'); heroAdd(e.dataTransfer.files); };
$('heroFile').onchange = () => { heroAdd([...$('heroFile').files]); $('heroFile').value = ''; };
$('heroReview').onclick = async () => {
  const text = heroItems.filter(f => f.text).map(f => f.text.slice(0, 30000)).join('\n\n');
  const images = heroItems.filter(f => f.image).map(f => f.image).slice(0, 4);
  if (!text.trim() && !images.length) { $('heroFile').click(); return; }
  try {
    const { review: r } = await ai('review', { cvText: text, images, job: st.job }, 'stHero', $('heroReview'));
    setStatus('stHero', '');
    const order = { high: 0, medium: 1, low: 2 };
    const fixes = (r.issues || []).slice().sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3)).slice(0, 4).map(i => `${i.problem} ${i.fix}`);
    $('heroOut').innerHTML = `<div class="score"><b>${Math.max(0, Math.min(100, Number(r.score) || 0))}</b><div><strong>out of 100</strong><br>${esc(r.verdict || '')}</div></div>${list('Fix these first', fixes)}<div class="row"><a class="btn main" href="#builder" id="heroNext">Rewrite my CV</a></div>`;
    $('heroNext').onclick = () => { go(1, false); setStatus('st1', 'Your file is attached. Add your name, then press Create my CV.'); };
  } catch (e) {}
};
document.querySelector('[data-home]').onclick = () => { $('hero').hidden = false; };

// ---------- write CV ----------
$('writeCV').onclick = async () => {
  if (!$('name').value.trim()) { setStatus('st1', 'Add your full name.', true); $('name').focus(); return; }
  const material = [$('material').value, fileText()].filter(Boolean).join('\n\n');
  if (!material.trim() && !fileImages().length) { setStatus('st1', 'Upload your old CV or type your work history and education.', true); return; }
  try {
    const r = await ai('write', { name: st.name, phone: st.phone, email: st.email, location: st.location, job: st.job, material, images: fileImages() }, 'st1', $('writeCV'));
    applyCV(r); setStatus('st1', ''); go(2);
  } catch (e) {}
};
function applyCV(r) {
  st.cv = CVDoc.cleanCV(r.cv);
  st.questions = r.questions || []; st.flags = r.flags || []; st.changes = r.changes || [];
  save(); renderQ(); renderEditor(); preview();
}
$('applyChange').onclick = async () => {
  const want = $('change').value.trim();
  if (!want) { setStatus('stChange', 'Type what you want to change.', true); return; }
  try { const r = await ai('change', { cv: st.cv, request: want, job: st.job }, 'stChange', $('applyChange')); applyCV(r); $('change').value = ''; setStatus('stChange', 'Done. Check the preview.'); } catch (e) {}
};
const list = (title, items, cls) => items?.length ? `<div class="box ${cls || ''}"><h3>${esc(title)}</h3><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '';
function renderQ() {
  const hasPh = st.cv && /\[[^\]]+\]/.test(CVDoc.cvText(st.cv));
  $('qBox').innerHTML = list('Please add or check', st.questions) + list('Worth a look', st.flags, 'flag') +
    (hasPh ? `<p class="hint">Words in [square brackets] are gaps to fill in. Type the details in the boxes below, or use Ask for changes.</p>` : '');
}

// ---------- CV editor ----------
const lines = t => String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
const labLines = a => (a || []).map(x => x.label ? `${x.label}: ${x.text}` : x.text).join('\n');
const parseLab = t => lines(t).map(l => { const i = l.indexOf(':'); return i > 0 && i < 40 ? { label: l.slice(0, i).trim(), text: l.slice(i + 1).trim() } : { label: '', text: l }; });
const refLines = a => (a || []).map(r => [r.name, r.role, r.contact].join(' | ')).join('\n');
const parseRefs = t => lines(t).map(l => { const [name = '', role = '', contact = ''] = l.split('|').map(s => s.trim()); return { name, role, contact }; });
function field(path, label, val, rows) {
  const id = 'f-' + path.replace(/\W/g, '_');
  return `<label for="${id}">${esc(label)}</label>` + (rows ? `<textarea id="${id}" data-p="${esc(path)}" rows="${rows}">${esc(val)}</textarea>` : `<input id="${id}" data-p="${esc(path)}" value="${esc(val)}">`);
}
function renderEditor() {
  if (!st.cv) { $('editor').innerHTML = ''; return; }
  const cv = CVDoc.cleanCV(st.cv);
  const tools = (s, i) => `<div class="tools"><button data-mv="${s}:${i}:-1" aria-label="Move up">↑</button><button data-mv="${s}:${i}:1" aria-label="Move down">↓</button><button data-rm="${s}:${i}" aria-label="Remove">✕</button></div>`;
  const jobs = cv.experience.map((j, i) => `<div class="card">${tools('experience', i)}<div class="g2"><div>${field(`experience.${i}.org`, 'Employer', j.org)}</div><div>${field(`experience.${i}.location`, 'Town, country', j.location)}</div><div>${field(`experience.${i}.title`, 'Job title', j.title)}</div><div>${field(`experience.${i}.dates`, 'Dates', j.dates)}</div></div>${field(`experience.${i}.bullets`, 'What you did (one per line)', j.bullets.join('\n'), 5)}</div>`).join('');
  const edu = cv.education.map((e, i) => `<div class="card">${tools('education', i)}<div class="g2"><div>${field(`education.${i}.institution`, 'School / college', e.institution)}</div><div>${field(`education.${i}.location`, 'Town, country', e.location)}</div><div>${field(`education.${i}.qualification`, 'Qualification', e.qualification)}</div><div>${field(`education.${i}.dates`, 'Years', e.dates)}</div></div>${field(`education.${i}.details`, 'Extra line (optional)', e.details)}</div>`).join('');
  $('editor').innerHTML = `
  <details class="ed"><summary>Edit name, headline and summary</summary><div class="in">${field('name', 'Full name', cv.name)}${field('contact', 'Contact line', cv.contact)}${field('headline', 'Headline', cv.headline)}${field('summary', 'Summary', cv.summary, 6)}${field('competencies', 'Skills (one per line, 9 or 12 work best)', cv.competencies.join('\n'), 6)}</div></details>
  <details class="ed"><summary>Edit experience (${cv.experience.length})</summary><div class="in">${jobs}<div class="row"><button class="btn" data-add="experience">Add a job</button></div></div></details>
  <details class="ed"><summary>Edit education (${cv.education.length})</summary><div class="in">${edu}<div class="row"><button class="btn" data-add="education">Add education</button></div></div></details>
  <details class="ed"><summary>Edit certificates, extras and references</summary><div class="in">${field('certifications', 'Certificates and training (one per line, "Label: details")', labLines(cv.certifications), 4)}${field('additional', 'Extra information (e.g. "Languages: English, Shona")', labLines(cv.additional), 4)}${field('references', 'References (Name | Role, Organisation | Phone)', refLines(cv.references), 3)}<p class="hint">Leave references empty to leave the section out.</p></div></details>`;
}
function setPath(m, path, v) {
  const p = path.split('.');
  if (p.length === 1) { if (p[0] === 'competencies') m.competencies = lines(v); else if (p[0] === 'certifications' || p[0] === 'additional') m[p[0]] = parseLab(v); else if (p[0] === 'references') m.references = parseRefs(v); else m[p[0]] = v; }
  else { const [s, i, k] = p; m[s][+i][k] = k === 'bullets' ? lines(v) : v; }
}
$('editor').addEventListener('input', e => { const p = e.target.dataset.p; if (!p) return; st.cv = CVDoc.cleanCV(st.cv); setPath(st.cv, p, e.target.value); save(); preview(); if (p === 'name') renderPay(); });
$('editor').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const cv = st.cv = CVDoc.cleanCV(st.cv);
  if (b.dataset.add) cv[b.dataset.add].push(b.dataset.add === 'experience' ? { org: '', location: '', title: '', dates: '', bullets: [] } : { institution: '', location: '', qualification: '', dates: '', details: '' });
  else if (b.dataset.rm) { const [s, i] = b.dataset.rm.split(':'); cv[s].splice(+i, 1); }
  else if (b.dataset.mv) { const [s, i, d] = b.dataset.mv.split(':'), a = cv[s], j = +i + +d; if (j < 0 || j >= a.length) return; [a[+i], a[j]] = [a[j], a[+i]]; }
  else return;
  const open = [...$('editor').querySelectorAll('details')].map(d => d.open);
  renderEditor(); [...$('editor').querySelectorAll('details')].forEach((d, i) => d.open = open[i]); save(); preview();
});

// ---------- review ----------
$('runReview').onclick = async () => {
  try { const r = await ai('review', { cv: st.cv, job: st.job }, 'stReview', $('runReview')); st.review = r.review; save(); renderReview(); setStatus('stReview', ''); } catch (e) {}
};
function renderReview() {
  const r = st.review; if (!r) { $('reviewOut').innerHTML = ''; return; }
  const sc = Math.max(0, Math.min(100, Number(r.score) || 0));
  const areas = (r.scores || []).map(a => { const v = Math.max(0, Math.min(10, Number(a.score) || 0)); return `<div class="ar"><span>${esc(a.area)}</span><span class="bar"><i style="width:${v * 10}%"></i></span><b>${v}/10</b>${a.note ? `<small>${esc(a.note)}</small>` : ''}</div>`; }).join('');
  const issues = (r.issues || []).map(i => `<tr><td>${esc({ high: 'High', medium: 'Medium', low: 'Low' }[i.severity] || '')}</td><td>${esc(i.problem || '')}</td><td>${esc(i.fix || '')}</td></tr>`).join('');
  $('reviewOut').innerHTML = `<div class="score"><b>${sc}</b><div><strong>out of 100</strong><br>${esc(r.verdict || '')}</div></div>${areas ? `<div class="box">${areas}</div>` : ''}${list('What works', r.strengths)}${issues ? `<div class="box flag"><h3>What to improve</h3><div class="scroll"><table><thead><tr><th>Priority</th><th>Problem</th><th>Fix</th></tr></thead><tbody>${issues}</tbody></table></div></div>` : ''}${list('Details to add', r.missing)}<div class="row"><button class="btn main" id="fixAll">Improve my CV with these fixes</button></div><div class="status" id="stFix"></div>`;
  $('fixAll').onclick = async () => { try { const out = await ai('fix', { cv: st.cv, job: st.job, findings: { issues: r.issues, missing: r.missing } }, 'stFix', $('fixAll')); applyCV(out); st.review = null; save(); renderReview(); setStatus('stReview', 'Your CV has been improved. Review it again to see the new score.'); } catch (e) {} };
}

// ---------- letters ----------
function letterEditor(key, model) {
  if (!model) return '';
  const m = CVDoc.cleanLetter(model);
  const f = (k, label, v, rows) => { const id = `l-${key}-${k}`; return `<label for="${id}">${esc(label)}</label>` + (rows ? `<textarea id="${id}" data-k="${k}" rows="${rows}">${esc(v)}</textarea>` : `<input id="${id}" data-k="${k}" value="${esc(v)}">`); };
  return `<details class="ed"><summary>Edit this letter</summary><div class="in" data-letter="${key}"><div class="g2"><div>${f('date', 'Date', m.date)}</div><div>${f('salutation', 'Greeting', m.salutation)}</div></div>${f('recipient', 'Addressed to (one line each)', m.recipient.join('\n'), 3)}${f('subject', 'Subject line', m.subject)}${f('paragraphs', 'Letter (blank line between paragraphs)', m.paragraphs.join('\n\n'), 12)}<div class="g2"><div>${f('closing', 'Sign-off', m.closing)}</div><div>${f('signature', 'Your name', m.signature)}</div></div></div></details>`;
}
function renderLetters() {
  $('coverQ').innerHTML = list('Please check before sending', st.coverQ); $('coverEd').innerHTML = letterEditor('cover', st.cover);
  $('letterQ').innerHTML = list('Please check before sending', st.letterQ); $('letterEd').innerHTML = letterEditor('letter', st.letter);
}
document.addEventListener('input', e => {
  const box = e.target.closest('[data-letter]'); if (!box) return;
  const key = box.dataset.letter, k = e.target.dataset.k, v = e.target.value, m = st[key] = CVDoc.cleanLetter(st[key]);
  m[k] = k === 'paragraphs' ? v.split(/\n\s*\n/).map(s => s.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean) : k === 'recipient' ? lines(v) : v;
  save(); preview();
});
async function writeLetter(isCover) {
  const status = isCover ? 'stCover' : 'stLetter';
  if (!st.cv) { setStatus(status, 'Create your CV first.', true); return; }
  const data = isCover ? { type: 'cover', company: st.clCompany, role: st.clRole, recipient: st.clRecipient, notes: st.clNotes, job: st.job } : { type: $('ltType').value, recipient: st.ltRecipient, notes: st.ltNotes, job: st.job };
  try {
    const r = await ai('letter', { cv: st.cv, ...data }, status, $(isCover ? 'writeCover' : 'writeLetter'));
    if (isCover) { st.cover = r.letter; st.coverQ = r.questions; } else { st.letter = r.letter; st.letterQ = r.questions; st.letterType = data.type; }
    save(); renderLetters(); setView(isCover ? 'cover' : 'letter'); setStatus(status, 'Done. Read it once and change anything that doesn\'t sound like you.');
  } catch (e) {}
}
$('writeCover').onclick = () => writeLetter(true);
$('writeLetter').onclick = () => writeLetter(false);

// ---------- layouts ----------
const look = () => ({ paper: 'A4', template: st.template || 'classic' });
const SAMPLE = { name: 'Tendai Moyo', contact: 'Harare, Zimbabwe  •  +263 77 000 0000  •  tendai@example.com', headline: 'Customer Service Agent  |  Cash handling  |  Marketing certificate',
  summary: 'Customer service worker with retail and call handling experience. Known for calm problem solving and accurate cash handling. Keeps clear records and helps new colleagues settle in.',
  competencies: ['Customer care', 'Cash handling', 'Call handling', 'Record keeping', 'Microsoft Office', 'Teamwork', 'Stock checks', 'Complaint handling', 'Sales support'],
  experience: [{ org: 'Example Supermarket', location: 'Harare', title: 'Cashier', dates: 'March 2022 – May 2024', bullets: ['Served customers at a busy front till', 'Balanced the till at the end of every shift', 'Resolved pricing queries and returns', 'Trained new cashiers on till procedure'] },
    { org: 'Example Call Centre', location: 'Harare', title: 'Call Agent', dates: 'January 2021 – February 2022', bullets: ['Answered account and billing calls', 'Logged each query and followed up open cases'] }],
  education: [{ institution: 'Example Polytechnic', location: 'Harare', qualification: 'National Certificate in Marketing', dates: '2020' }, { institution: 'Example High School', location: 'Harare', qualification: 'O Levels', dates: '2017' }],
  additional: [{ label: 'Languages', text: 'English, Shona' }] };
function renderTemplates() {
  const cur = look().template;
  $('tpls').innerHTML = Object.entries(CVDoc.TEMPLATES).map(([k, t]) => `<button type="button" data-tpl="${k}" aria-pressed="${k === cur}"><span class="mini" aria-hidden="true">${CVDoc.previewCV(SAMPLE, { template: k })}</span><span>${esc(t.label)}</span></button>`).join('');
  $('tplNote').textContent = CVDoc.TEMPLATES[cur].note + '.';
}
$('tpls').onclick = e => {
  const b = e.target.closest('[data-tpl]'); if (!b) return;
  st.template = b.dataset.tpl; save();
  $('tpls').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('tplNote').textContent = CVDoc.TEMPLATES[st.template].note + '.';
  preview();
};

// ---------- preview ----------
function setView(v) { view = v; [['cv', 'vCV'], ['cover', 'vCover'], ['letter', 'vLetter']].forEach(([k, id]) => $(id).setAttribute('aria-pressed', k === v)); preview(); }
$('vCV').onclick = () => setView('cv'); $('vCover').onclick = () => setView('cover'); $('vLetter').onclick = () => setView('letter');
function docFor(v) {
  if (v === 'cv') return st.cv ? { kind: 'cv', model: CVDoc.cleanCV(st.cv) } : null;
  if (!st[v]) return null;
  const cv = CVDoc.cleanCV(st.cv), l = CVDoc.cleanLetter(st[v]);
  l.name = cv.name; l.contact = l.contact || cv.contact; if (!l.signature) l.signature = cv.name;
  return { kind: 'letter', model: l };
}
function preview() {
  const d = docFor(view), stage = $('stage');
  stage.classList.toggle('locked', !unlocked());
  if (!d && view !== 'cv') { stage.innerHTML = '<div class="empty"><b>No letter yet</b>Write it on the Letters step.</div>'; stage.style.height = ''; $('pages').textContent = ''; return; }
  if (!d) { stage.classList.remove('locked'); stage.innerHTML = CVDoc.previewCV(SAMPLE, look()) + '<div class="sample">Example only</div>'; fit(); $('pages').textContent = 'Example'; $('pages').classList.remove('over'); return; }
  stage.innerHTML = (d.kind === 'cv' ? CVDoc.previewCV(d.model, look()) : CVDoc.previewLetter(d.model, look())) +
    (unlocked() ? '' : `<div class="lockcard"><b>Your ${d.kind === 'cv' ? 'CV' : 'letter'} is ready</b><p>Pay ${esc(money(cfg.price))} once to see it clearly and download it in Word and PDF.</p><button class="btn main" data-go="4">Unlock now</button></div>`);
  fit();
}
function fit() {
  const sh = $('stage').querySelector('.sheet'); if (!sh) return;
  sh.style.transform = 'none';
  const sc = Math.min(1, $('stage').clientWidth / sh.offsetWidth);
  sh.style.transform = `scale(${sc})`; $('stage').style.height = sh.offsetHeight * sc + 'px';
  const n = sh.scrollHeight / 1123;
  $('pages').textContent = n <= 1.01 ? '1 page' : `about ${n.toFixed(1)} pages`;
  $('pages').classList.toggle('over', view === 'cv' && n > 1.01);
}
const ro = new ResizeObserver(fit); ro.observe($('stage'));

// ---------- pay & download ----------
function renderPay() {
  const cv = st.cv ? CVDoc.cleanCV(st.cv) : null;
  $('priceTag').textContent = money(cfg.price);
  $('priceNote').textContent = `one payment · ${cfg.days} days access`;
  $('incl').innerHTML = [`Your CV in Word and PDF`, `A cover letter, and any other letters you need`, `Review by a professional consultant, on request`, `Unlimited edits and downloads for ${cfg.days} days`].map(x => `<li>${esc(x)}</li>`).join('');
  $('nameNote').textContent = cv?.name ? `Your bundle is for ${cv.name}. Check your name is spelled correctly before you pay.` : 'Create your CV first.';
  const ok = unlocked();
  $('lockedBox').hidden = ok; $('unlockedBox').hidden = !ok;
  $('dlTitle').textContent = ok ? 'Download your documents' : 'Unlock your downloads';
  if (ok) {
    $('paidNote').textContent = `Paid. Reference ${st.ref}. Access until ${new Date(st.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    const items = [['cv', 'CV'], ['cover', 'Cover letter'], ['letter', (cfg.letters.find(l => l.value === st.letterType)?.label || 'Other letter')]].filter(([k]) => docFor(k));
    $('dlList').innerHTML = items.map(([k, t]) => `<span>${esc(t)}</span><button class="btn" data-dl="${k}:docx">Word</button><button class="btn main" data-dl="${k}:pdf">PDF</button>`).join('');
  }
  const msg = `Hello, please review my CV. Name: ${cv?.name || ''}. Payment reference: ${st.ref || ''}.`;
  const wa = String(cfg.whatsapp || '').replace(/\D/g, '');
  const href = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}` : cfg.email ? `mailto:${cfg.email}?subject=${encodeURIComponent('CV review ' + (st.ref || ''))}&body=${encodeURIComponent(msg)}` : '';
  $('consult').hidden = !(ok && href); if (href) $('consultLink').href = href;
  if (st.order && !ok) { $('checkBtn').hidden = false; }
  const s = [cfg.whatsapp && `WhatsApp ${cfg.whatsapp}`, cfg.email].filter(Boolean).join(' or ');
  $('support').textContent = s ? `Need help with a payment? Contact us on ${s}${st.ref ? ` and quote reference ${st.ref}` : ''}.` : '';
  preview();
}
$('mEco').onclick = () => { method = 'ecocash'; $('mEco').setAttribute('aria-pressed', true); $('mOne').setAttribute('aria-pressed', false); };
$('mOne').onclick = () => { method = 'onemoney'; $('mOne').setAttribute('aria-pressed', true); $('mEco').setAttribute('aria-pressed', false); };
$('payBtn').onclick = async () => {
  if (!st.cv) { setStatus('stPay', 'Create your CV first.', true); return; }
  const cv = CVDoc.cleanCV(st.cv);
  if (nameKey(cv.name).length < 3) { setStatus('stPay', 'Add your full name to your CV first.', true); return; }
  $('payBtn').disabled = true; setStatus('stPay', 'Sending the payment request to your phone…');
  try {
    const r = await post('/api/pay', { phone: $('payPhone').value, method, name: cv.name, email: st.email });
    st.order = r.order; st.ref = r.ref; st.orderAt = Date.now(); save();
    setStatus('stPay', r.instructions + ' Keep this page open: it unlocks by itself once you\'ve paid.');
    $('checkBtn').hidden = false; poll(0);
  } catch (e) { setStatus('stPay', e.message, true); }
  finally { $('payBtn').disabled = false; }
};
let pollT;
async function poll(n) {
  clearTimeout(pollT);
  if (!st.order) return;
  try {
    const r = await post('/api/status', { order: st.order });
    if (r.status === 'paid') { st.unlock = r.unlock; st.until = r.until; st.ref = r.ref; st.who = nameKey(st.cv?.name); st.order = null; save(); setStatus('stPay', ''); renderPay(); return; }
    if (r.status === 'failed') { st.order = null; save(); $('checkBtn').hidden = true; setStatus('stPay', r.message + ' You can try again.', true); return; }
  } catch (e) { if (/expired/i.test(e.message)) { st.order = null; save(); $('checkBtn').hidden = true; setStatus('stPay', e.message, true); return; } }
  if (n < 36) pollT = setTimeout(() => poll(n + 1), 5000);
  else setStatus('stPay', 'We haven\'t seen your payment yet. If you paid, press "I\'ve paid: check again".');
}
$('checkBtn').onclick = () => { setStatus('stPay', 'Checking…'); poll(30); };
$('dlList').onclick = async e => {
  const b = e.target.closest('[data-dl]'); if (!b) return;
  const [k, format] = b.dataset.dl.split(':'), d = docFor(k); if (!d) return;
  b.disabled = true; setStatus('stDl', 'Preparing your file…');
  try {
    const r = await post('/api/export', { unlock: st.unlock, kind: d.kind, format, model: d.model, ...look() });
    const blob = await r.blob(), a = document.createElement('a');
    const label = k === 'cv' ? 'CV' : k === 'cover' ? 'Cover_Letter' : 'Letter';
    a.href = URL.createObjectURL(blob); a.download = `${CVDoc.cleanCV(st.cv).name.replace(/[^\p{L}\p{N}]+/gu, '_')}_${label}.${format}`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setStatus('stDl', 'Downloaded. Check your Downloads folder.');
  } catch (err) { setStatus('stDl', err.message, true); if (/ended|not valid/i.test(err.message)) { st.unlock = null; save(); renderPay(); } }
  finally { b.disabled = false; }
};

// ---------- boot ----------
for (const id of FIELDS) if (st[id] != null && $(id)) $(id).value = st[id];
renderTemplates(); renderQ(); renderEditor(); renderReview(); renderLetters(); preview();
$('hero').hidden = !!st.cv;
go(st.cv ? (st.step || 2) : 1, false);
fetch('/api/config').then(r => r.json()).then(c => {
  cfg = { ...cfg, ...c };
  document.title = cfg.brand;
  $('offer').textContent = `Create and review your CV free. Pay ${money(cfg.price)} once with EcoCash or OneMoney to download your CV, cover letter and job letters in Word and PDF, with ${cfg.days} days of edits.`;
  $('ltType').innerHTML = (cfg.letters || []).map(l => `<option value="${esc(l.value)}">${esc(l.label)}</option>`).join('');
  if (st.ltType) $('ltType').value = st.ltType;
  $('homePrice').textContent = money(cfg.price);
  $('homeNote').textContent = `one payment · ${cfg.days} days access`;
  renderPay();
  if (st.order && Date.now() - (st.orderAt || 0) < 3600000) poll(20);
}).catch(() => {});
}
