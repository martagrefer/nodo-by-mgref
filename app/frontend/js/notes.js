// ============================================================================
// MIS APUNTES: importar .docx, ordenarlos por tema/módulo y leerlos sin conexión
// (se guardan en IndexedDB de este dispositivo, separados por usuario y asignatura)
// ============================================================================
const NOTES_DB_NAME = 'nodo_apuntes_v1';
const NOTES_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
let notesDocs = [];          // apuntes de la asignatura y usuario actuales
let notesOwnerLoaded = null; // "usuario|asignatura" cargado en notesDocs
let notesSelectedId = null;
let notesBusy = false;

function notesOwner() {
 return `${getUserProfile().id}|${getCurrentSubjectConfig().id}`;
}

function notesDbOpen() {
 return new Promise((resolve, reject) => {
  if (!window.indexedDB) { reject(new Error('Este dispositivo no permite guardar apuntes (sin IndexedDB).')); return; }
  const req = indexedDB.open(NOTES_DB_NAME, 2);
  req.onupgradeneeded = () => {
   const db = req.result;
   if (!db.objectStoreNames.contains('docs')) {
    const store = db.createObjectStore('docs', { keyPath: 'id' });
    store.createIndex('owner', 'owner', { unique: false });
   }
   // v2: PDFs originales (para abrirlos en el visor desde «Ver en mis apuntes»)
   if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'key' });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
 });
}

async function notesDbRun(mode, fn) {
 const db = await notesDbOpen();
 return new Promise((resolve, reject) => {
  const tx = db.transaction('docs', mode);
  const store = tx.objectStore('docs');
  let result;
  Promise.resolve(fn(store)).then(r => { result = r; });
  tx.oncomplete = () => { db.close(); resolve(result); };
  tx.onerror = () => { db.close(); reject(tx.error); };
  tx.onabort = () => { db.close(); reject(tx.error || new Error('Operación cancelada (¿sin espacio?)')); };
 });
}

// ---------- PDFs originales (store 'files') y visor interno ----------
function notesFileKey(owner, name) { return `${owner}|${String(name).toLowerCase()}`; }
async function notesFilesRun(mode, fn) {
 const db = await notesDbOpen();
 return new Promise((resolve, reject) => {
  const tx = db.transaction('files', mode);
  let result;
  Promise.resolve(fn(tx.objectStore('files'))).then(r => { result = r; });
  tx.oncomplete = () => { db.close(); resolve(result); };
  tx.onerror = () => { db.close(); reject(tx.error); };
  tx.onabort = () => { db.close(); reject(tx.error || new Error('Operación cancelada')); };
 });
}
async function notesFilesPrune() {
 // Borra los PDFs guardados que ya no tienen ningún apunte asociado
 try {
  const owner = notesOwner();
  const keep = new Set(notesDocs.map(d => notesFileKey(owner, d.fileName)));
  await notesFilesRun('readwrite', async store => {
   const all = await notesReq(store.getAll());
   all.filter(f => f.owner === owner && !keep.has(f.key)).forEach(f => store.delete(f.key));
  });
 } catch (e) { /* no crítico */ }
}

let pdfViewState = null;
async function notesOpenPdfRef(archivo, pagina) {
 const owner = notesOwner();
 let name = String(archivo || '').trim();
 if (!name) return;
 if (!/\.pdf$/i.test(name)) name += '.pdf';
 let rec = null;
 try { rec = await notesFilesRun('readonly', store => notesReq(store.get(notesFileKey(owner, name)))); } catch (e) { rec = null; }
 if (!rec || !rec.data) {
  showToast(`📚 No tengo «${name}» en Mis apuntes. Impórtalo (PDF) en esta asignatura para poder abrirlo.`, 6000);
  return;
 }
 try {
  const lib = await pdfLoadJs();
  const doc = await lib.getDocument({ data: new Uint8Array(rec.data.slice(0)), isEvalSupported: false, useSystemFonts: true }).promise;
  if (pdfViewState && pdfViewState.doc) { try { pdfViewState.doc.destroy(); } catch (e) { /* nada */ } }
  const n = Math.max(1, Math.min(doc.numPages, parseInt(pagina, 10) || 1));
  pdfViewState = { doc, page: n, name: rec.fileName || name };
  const m = document.getElementById('pdf-view-modal');
  m.classList.remove('hidden'); m.classList.add('flex');
  document.getElementById('pdf-view-title').textContent = pdfViewState.name;
  await notesPdfRenderPage();
 } catch (e) {
  showToast('⚠️ No se pudo abrir el PDF: ' + (e.message || e), 6000);
 }
}

async function notesPdfRenderPage() {
 const st = pdfViewState;
 if (!st) return;
 const token = st.token = (st.token || 0) + 1;
 const page = await st.doc.getPage(st.page);
 const wrap = document.getElementById('pdf-view-body');
 const canvas = document.getElementById('pdf-view-canvas');
 const base = page.getViewport({ scale: 1 });
 const scale = Math.max(0.5, Math.min(3, (wrap.clientWidth - 16) / base.width)) * (window.devicePixelRatio || 1);
 const vp = page.getViewport({ scale });
 canvas.width = vp.width; canvas.height = vp.height;
 canvas.style.width = (vp.width / (window.devicePixelRatio || 1)) + 'px';
 await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
 if (token !== st.token) return;
 document.getElementById('pdf-view-pg').textContent = `Página ${st.page} de ${st.doc.numPages}`;
 document.getElementById('pdf-view-prev').disabled = st.page <= 1;
 document.getElementById('pdf-view-next').disabled = st.page >= st.doc.numPages;
 wrap.scrollTop = 0;
}

function notesPdfStep(d) {
 const st = pdfViewState;
 if (!st) return;
 const n = st.page + d;
 if (n < 1 || n > st.doc.numPages) return;
 st.page = n;
 notesPdfRenderPage();
}

function notesPdfClose() {
 const m = document.getElementById('pdf-view-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
 if (pdfViewState && pdfViewState.doc) { try { pdfViewState.doc.destroy(); } catch (e) { /* nada */ } }
 pdfViewState = null;
}

function notesReq(req) {
 return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}

async function notesLoad(force = false) {
 const owner = notesOwner();
 if (!force && notesOwnerLoaded === owner) return notesDocs;
 try {
  const docs = await notesDbRun('readonly', store => notesReq(store.index('owner').getAll(owner)));
  notesDocs = (docs || []).sort(notesCompare);
 } catch (e) {
  notesDocs = [];
 }
 notesOwnerLoaded = owner;
 return notesDocs;
}

function notesCompare(a, b) {
 const ma = a.module || 9999, mb = b.module || 9999;
 return ma - mb || (a.addedAt - b.addedAt) || (a.order - b.order);
}

function notesModuleLabel(m) {
 const cfg = getCurrentSubjectConfig();
 if (!m) return 'Sin tema asignado';
 return topicName(m) || `Tema ${m}`;
}

function notesModuleTag(m) {
 return topicTag(m);
}

// Detecta "Tema 3", "Módulo 12", "T3", "M5", "UD 4"... dentro de los límites de la asignatura.
// Un número suelto ("3. Redes") solo cuenta en el nombre del archivo (allowBareNumber), porque
// dentro de un documento suele ser la numeración de sus apartados, no el tema.
function notesDetectModule(text, allowBareNumber = false) {
 const max = getSubjectMaxModule(getCurrentSubjectConfig().id) || 99;
 const t = String(text || '').replace(/[_]+/g, ' ');
 const pats = [
  /\b(?:tema|m[óo]dulo|module|unidad(?:\s+did[áa]ctica)?|ud|mod|cap[íi]tulo)\.?\s*[-:#nº°]*\s*(\d{1,2})(?!\d|[.,]\d)/i,
  /(?:^|[\s(\[-])(?:t|m)\s?(\d{1,2})(?![\d.,])/i
 ];
 if (allowBareNumber) pats.push(/^\s*(\d{1,2})\s*[.\-–:)]\s*\S/);
 for (const re of pats) {
  const m = t.match(re);
  if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= max) return n; }
 }
 return 0;
}

// Si no pone el número, busca el tema cuyo nombre se parece más al título (palabras clave en común)
const NOTES_STOP = new Set(('para como entre sobre desde hasta este esta estos estas pero porque cuando donde tiene tienen ' +
 'tema temas modulo módulo module apuntes introduccion introducción unidad parte capitulo capítulo with from that this ' +
 'their your what which the and los las del una unos unas que por con sin sus más mas muy todo toda todos todas').split(' '));
function notesWords(text) {
 const raw = String(text || '');
 const acronyms = (raw.match(/\b[A-Z][A-Z0-9]{1,5}\b/g) || []).map(a => '#' + a.toLowerCase()); // DNS, GPO, RAID… valen doble
 return raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !NOTES_STOP.has(w))
  .map(w => w.replace(/(es|s)$/, '')).concat(acronyms);
}
function notesGuessModuleByName(text) {
 const cfg = getCurrentSubjectConfig();
 const subjectWords = new Set(notesWords(`${cfg.shortName} ${cfg.fullName}`));
 const words = new Set(notesWords(text).filter(w => !subjectWords.has(w)));
 if (!words.size || !cfg.moduleNames) return 0;
 let best = 0, bestScore = 0, tie = false;
 Object.entries(cfg.moduleNames).forEach(([m, name]) => {
  const nameWords = new Set(notesWords(name));
  let score = 0;
  words.forEach(w => { if (nameWords.has(w)) score += w.startsWith('#') ? 2 : 1; });
  if (score > bestScore) { best = parseInt(m, 10); bestScore = score; tie = false; }
  else if (score === bestScore && score > 0) tie = true;
 });
 return bestScore >= 2 && !tie ? best : 0;
}
function notesModuleFor(text, allowBareNumber = false) {
 return notesDetectModule(text, allowBareNumber) || notesGuessModuleByName(text);
}

// Clasificador por contenido: compara el apartado con lo que la asignatura ya sabe de cada tema
// (nombre del tema, preguntas, explicaciones, pistas y chuletas), dando más peso a las palabras raras.
let notesIdx = null, notesIdxSid = null;
function notesIndex() {
 const cfg = getCurrentSubjectConfig();
 if (notesIdxSid === cfg.id && notesIdx) return notesIdx;
 const mods = {};
 const add = (m, text, w) => {
  if (!(m >= 1)) return;
  const c = mods[m] = mods[m] || new Map();
  notesWords(text).forEach(x => c.set(x, (c.get(x) || 0) + w));
 };
 Object.entries(cfg.moduleNames || {}).forEach(([m, n]) => add(parseInt(m, 10), n, 4));
 (cfg.questions || []).forEach(q => add(parseInt(q.module, 10), [q.topic, q.q, (q.opts || []).join(' '), q.exp, q.hint,
  (q.choices || []).join(' '), (q.pairs || []).map(p => p.prompt).join(' ')].join(' '), 1));
 (cfg.cheatSheet || []).forEach(c => { const m = String(c.mod || '').match(/\d+/); if (m) add(parseInt(m[0], 10), `${c.term} ${c.desc}`, 1); });
 const df = new Map();
 Object.values(mods).forEach(c => c.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
 const M = Object.keys(mods).length;
 const subjectWords = new Set(notesWords(`${cfg.shortName} ${cfg.fullName}`));
 notesIdx = { mods, df, M, subjectWords };
 notesIdxSid = cfg.id;
 return notesIdx;
}
function notesClassify(headText, bodyText) {
 const { mods, df, M, subjectWords } = notesIndex();
 if (!M) return { m: 0, conf: 0 };
 const sw = new Map();
 notesWords(headText).forEach(w => sw.set(w, (sw.get(w) || 0) + 4));
 notesWords(String(bodyText || '').slice(0, 30000)).forEach(w => sw.set(w, (sw.get(w) || 0) + 1));
 const scores = Object.entries(mods).map(([m, c]) => {
  let s = 0;
  sw.forEach((f, w) => {
   if (subjectWords.has(w)) return;
   const cm = c.get(w);
   if (cm) s += Math.log(1 + f) * Math.log((M + 1) / (df.get(w) || 1)) * Math.log(1 + cm);
  });
  return [parseInt(m, 10), s];
 }).sort((a, b) => b[1] - a[1]);
 const [b1, b2] = [scores[0], scores[1] || [0, 0]];
 if (!b1 || b1[1] < 2) return { m: 0, conf: 0 };
 return { m: b1[0], conf: b1[1] / Math.max(b2[1], 0.01) };
}
function notesBlocksText(bs) {
 return bs.map(b => b.heading ? b.text : String(b.html || '').replace(/<img[^>]*>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&[a-z#0-9]+;/gi, ' ')).join(' ');
}

// ---------- lectura de .docx (zip + WordprocessingML) ----------
async function notesUnzip(buf) {
 const dv = new DataView(buf);
 let eocd = -1;
 for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--) {
  if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
 }
 if (eocd < 0) throw new Error('El archivo no es un .docx válido.');
 const count = dv.getUint16(eocd + 10, true);
 let off = dv.getUint32(eocd + 16, true);
 const entries = {};
 const dec = new TextDecoder();
 for (let k = 0; k < count; k++) {
  if (dv.getUint32(off, true) !== 0x02014b50) break;
  const method = dv.getUint16(off + 10, true);
  const csize = dv.getUint32(off + 20, true);
  const usize = dv.getUint32(off + 24, true);
  const nlen = dv.getUint16(off + 28, true), elen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
  const lho = dv.getUint32(off + 42, true);
  const name = dec.decode(new Uint8Array(buf, off + 46, nlen));
  entries[name] = { method, csize, usize, lho };
  off += 46 + nlen + elen + clen;
 }
 return {
  entries,
  async bytes(name) {
   const e = entries[name];
   if (!e) return null;
   const ln = dv.getUint16(e.lho + 26, true), le = dv.getUint16(e.lho + 28, true);
   const data = new Uint8Array(buf, e.lho + 30 + ln + le, e.csize);
   if (e.method === 0) return data;
   if (e.method !== 8) throw new Error('Compresión no soportada en el .docx');
   if (typeof DecompressionStream === 'undefined') throw new Error('Este dispositivo no puede descomprimir .docx (actualiza Android System WebView).');
   const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
   return new Uint8Array(out);
  },
  async text(name) {
   const b = await this.bytes(name);
   return b ? new TextDecoder('utf-8').decode(b) : null;
  }
 };
}

function notesXml(str) {
 if (!str) return null;
 const d = new DOMParser().parseFromString(str, 'application/xml');
 return d.getElementsByTagName('parsererror').length ? null : d;
}
function nKids(el, name) { return el ? Array.from(el.childNodes).filter(n => n.nodeType === 1 && (!name || n.localName === name)) : []; }
function nKid(el, name) { return nKids(el, name)[0] || null; }
function nAttr(el, name) { return el ? (el.getAttribute('w:' + name) || el.getAttribute(name)) : null; }
function nOn(el) { if (!el) return false; const v = nAttr(el, 'val'); return v === null || !/^(false|0|off|none)$/i.test(v); }
function nDesc(el, name) { return el ? Array.from(el.getElementsByTagNameNS('*', name)) : []; }

function notesBytesToB64(bytes) {
 let s = '';
 for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
 return btoa(s);
}

async function notesParseDocx(file) {
 const zip = await notesUnzip(await file.arrayBuffer());
 const doc = notesXml(await zip.text('word/document.xml'));
 if (!doc) throw new Error('No encuentro el texto del documento (¿es un .docx de Word?).');

 // Estilos: qué estilo es un título y de qué nivel
 const headingOf = {};
 const titleOf = {};
 const styles = notesXml(await zip.text('word/styles.xml'));
 if (styles) {
  nDesc(styles, 'style').forEach(st => {
   const id = nAttr(st, 'styleId');
   const name = (nAttr(nKid(st, 'name'), 'val') || '').toLowerCase();
   let lvl = 0;
   const m = name.match(/(?:heading|t[íi]tulo|encabezado|titre|überschrift)\s*(\d)/);
   if (m) lvl = parseInt(m[1], 10);
   else if (/^(title|t[íi]tulo)$/.test(name)) lvl = 1;
   const ol = nKid(nKid(st, 'pPr'), 'outlineLvl');
   if (!lvl && ol) { const v = parseInt(nAttr(ol, 'val'), 10); if (v >= 0 && v < 6) lvl = v + 1; }
   if (id && lvl) headingOf[id] = Math.min(lvl, 4);
   if (id && /^(title|t[íi]tulo)$/.test(name)) titleOf[id] = true;
  });
 }

 // Numeración: viñetas o listas numeradas
 const numFmt = {};
 const numbering = notesXml(await zip.text('word/numbering.xml'));
 if (numbering) {
  const abs = {};
  nDesc(numbering, 'abstractNum').forEach(a => {
   const lv = {};
   nKids(a, 'lvl').forEach(l => { lv[nAttr(l, 'ilvl')] = nAttr(nKid(l, 'numFmt'), 'val') || 'bullet'; });
   abs[nAttr(a, 'abstractNumId')] = lv;
  });
  nDesc(numbering, 'num').forEach(n => {
   const a = abs[nAttr(nKid(n, 'abstractNumId'), 'val')];
   if (a) numFmt[nAttr(n, 'numId')] = a;
  });
 }

 // Imágenes
 const images = {};
 const rels = notesXml(await zip.text('word/_rels/document.xml.rels'));
 let skippedImages = 0;
 if (rels) {
  for (const r of nDesc(rels, 'Relationship')) {
   if (!/\/image$/.test(r.getAttribute('Type') || '') || r.getAttribute('TargetMode') === 'External') continue;
   const target = (r.getAttribute('Target') || '').replace(/^\.?\//, '');
   const path = target.startsWith('word/') ? target : 'word/' + target.replace(/^(\.\.\/)+/, '');
   const e = zip.entries[path];
   if (!e) continue;
   if (e.usize > NOTES_MAX_IMAGE_BYTES) { images[r.getAttribute('Id')] = null; skippedImages++; continue; }
   const ext = (path.split('.').pop() || '').toLowerCase();
   const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
   if (!mime) { images[r.getAttribute('Id')] = null; continue; }
   try { images[r.getAttribute('Id')] = `data:${mime};base64,${notesBytesToB64(await zip.bytes(path))}`; }
   catch (err) { images[r.getAttribute('Id')] = null; }
  }
 }

 const blocks = [];
 let list = null; // { tag, html }
 const closeList = () => { if (list) { blocks.push({ html: `<${list.tag}>${list.html}</${list.tag}>` }); list = null; } };

 const imgHtml = el => {
  let h = '';
  nDesc(el, 'blip').forEach(b => {
   const id = b.getAttribute('r:embed') || b.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
   if (id in images) h += images[id] ? `<img src="${images[id]}" alt="">` : '<span class="nt-img-skip">[imagen no incluida]</span>';
  });
  nDesc(el, 'imagedata').forEach(b => {
   const id = b.getAttribute('r:id');
   if (id && images[id]) h += `<img src="${images[id]}" alt="">`;
  });
  return h;
 };

 const runHtml = r => {
  let t = '';
  nKids(r).forEach(c => {
   const ln = c.localName;
   if (ln === 't') t += escapeHtml(c.textContent);
   else if (ln === 'tab') t += ' &emsp;';
   else if (ln === 'br' || ln === 'cr') t += '<br>';
   else if (ln === 'noBreakHyphen') t += '‑';
   else if (ln === 'sym') t += '•';
   else if (ln === 'drawing' || ln === 'pict' || ln === 'object') t += imgHtml(c);
  });
  if (!t) return '';
  const pr = nKid(r, 'rPr');
  if (pr) {
   if (nOn(nKid(pr, 'b'))) t = `<b>${t}</b>`;
   if (nOn(nKid(pr, 'i'))) t = `<i>${t}</i>`;
   const u = nKid(pr, 'u'); if (u && nAttr(u, 'val') !== 'none') t = `<u>${t}</u>`;
   if (nOn(nKid(pr, 'strike'))) t = `<s>${t}</s>`;
   const va = nAttr(nKid(pr, 'vertAlign'), 'val');
   if (va === 'superscript') t = `<sup>${t}</sup>`; else if (va === 'subscript') t = `<sub>${t}</sub>`;
   if (nKid(pr, 'highlight')) t = `<mark>${t}</mark>`;
  }
  return t;
 };

 const inlineHtml = p => nKids(p).map(c => {
  const ln = c.localName;
  if (ln === 'r') return runHtml(c);
  if (['hyperlink', 'smartTag', 'ins', 'sdt', 'sdtContent', 'fldSimple', 'customXml'].includes(ln)) return inlineHtml(c);
  return '';
 }).join('');

 const paraText = p => nDesc(p, 't').map(t => t.textContent).join('').trim();

 const tableHtml = tbl => {
  const rows = nKids(tbl, 'tr').map(tr => {
   const cells = nKids(tr, 'tc').map(tc => {
    const inner = nKids(tc).filter(x => x.localName === 'p' || x.localName === 'tbl')
     .map(x => x.localName === 'tbl' ? tableHtml(x) : inlineHtml(x)).filter(Boolean).join('<br>');
    const span = parseInt(nAttr(nKid(nKid(tc, 'tcPr'), 'gridSpan'), 'val'), 10);
    return `<td${span > 1 ? ` colspan="${span}"` : ''}>${inner}</td>`;
   }).join('');
   return `<tr>${cells}</tr>`;
  }).join('');
  return `<div class="nt-table"><table>${rows}</table></div>`;
 };

 const walk = parent => nKids(parent).forEach(el => {
  const ln = el.localName;
  if (ln === 'sdt') { walk(nKid(el, 'sdtContent') || el); return; }
  if (ln === 'tbl') { closeList(); blocks.push({ html: tableHtml(el) }); return; }
  if (ln !== 'p') return;
  const pPr = nKid(el, 'pPr');
  const styleId = nAttr(nKid(pPr, 'pStyle'), 'val');
  let lvl = headingOf[styleId] || 0;
  const ol = nKid(pPr, 'outlineLvl');
  if (!lvl && ol) { const v = parseInt(nAttr(ol, 'val'), 10); if (v >= 0 && v < 6) lvl = Math.min(v + 1, 4); }
  const html = inlineHtml(el);
  const text = paraText(el);
  if (lvl && text) {
   closeList();
   blocks.push({ heading: lvl, text, html: escapeHtml(text), title: !!titleOf[styleId] });
   return;
  }
  if (!html.replace(/<br>|&emsp;|\s/g, '')) { return; }
  const numPr = nKid(pPr, 'numPr');
  if (numPr) {
   const numId = nAttr(nKid(numPr, 'numId'), 'val');
   const ilvl = parseInt(nAttr(nKid(numPr, 'ilvl'), 'val'), 10) || 0;
   if (numId && numId !== '0') {
    const fmt = (numFmt[numId] && numFmt[numId][String(ilvl)]) || 'bullet';
    const tag = fmt === 'bullet' || fmt === 'none' ? 'ul' : 'ol';
    if (!list || list.tag !== tag) { closeList(); list = { tag, html: '' }; }
    list.html += `<li class="nt-l${Math.min(ilvl, 4)}">${html}</li>`;
    return;
   }
  }
  closeList();
  const jc = nAttr(nKid(pPr, 'jc'), 'val');
  blocks.push({ html: `<p${jc === 'center' ? ' class="nt-center"' : ''}>${html}</p>` });
 });

 walk(nDesc(doc, 'body')[0]);
 closeList();
 return { blocks, skippedImages };
}

// ---------- lectura de .pdf (beta, con pdf.js; solo PDFs con texto, sin OCR) ----------
let pdfJsPromise = null;
function pdfLoadJs() {
 if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
 if (pdfJsPromise) return pdfJsPromise;
 const b64Url = id => {
  const el = document.getElementById(id);
  if (!el) return null;
  const bin = atob(el.textContent.replace(/\s+/g, ''));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([u8], { type: 'text/javascript' }));
 };
 const readText = url => new Promise((res, rej) => {
  const x = new XMLHttpRequest();
  x.open('GET', url);
  x.onload = () => (x.status === 200 || x.status === 0) && x.responseText ? res(x.responseText) : rej(new Error('No encuentro el lector de PDF'));
  x.onerror = () => rej(new Error('No encuentro el lector de PDF'));
  x.send();
 });
 const addScript = src => new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de PDF'));
  document.head.appendChild(s);
 });
 pdfJsPromise = (async () => {
  const libUrl = b64Url('pdfjs-src-lib') || 'pdfjs/pdf.min.js';
  await addScript(libUrl);
  const lib = window.pdfjsLib;
  if (!lib) throw new Error('No se pudo cargar el lector de PDF');
  let workerUrl = b64Url('pdfjs-src-worker');
  if (!workerUrl) {
   try { workerUrl = URL.createObjectURL(new Blob([await readText('pdfjs/pdf.worker.min.js')], { type: 'text/javascript' })); }
   catch (e) { workerUrl = 'pdfjs/pdf.worker.min.js'; }
  }
  lib.GlobalWorkerOptions.workerSrc = workerUrl;
  return lib;
 })();
 pdfJsPromise.catch(() => { pdfJsPromise = null; });
 return pdfJsPromise;
}

async function notesParsePdf(file) {
 const lib = await pdfLoadJs();
 let pdf;
 try { pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: true }).promise; }
 catch (e) {
  if (e && e.name === 'PasswordException') throw new Error('el PDF está protegido con contraseña');
  throw new Error('no es un PDF válido o está dañado');
 }
 const BULLET = /^\s*([•●▪■◦○◆◇►▸➢➤✓✔·\-–—*]|||||o(?=\s))\s*/;
 const NUMBER = /^\s*(\d{1,2}[.)]|[a-z][.)])\s+/i;
 const pages = [];
 let chars = 0;
 for (let p = 1; p <= pdf.numPages; p++) {
  const page = await pdf.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  let fontNames = {};
  try {
   await page.getOperatorList();
   tc.items.forEach(it => { if (it.fontName && !(it.fontName in fontNames)) { try { const f = page.commonObjs.get(it.fontName); fontNames[it.fontName] = (f && (f.name || f.loadedName)) || ''; } catch (e) { fontNames[it.fontName] = ''; } } });
  } catch (e) { fontNames = {}; }
  // Agrupar trozos de texto en líneas
  const items = tc.items.filter(it => it.str !== undefined && (it.str.trim() || it.width > 0)).map(it => {
   const t = it.transform;
   const size = Math.round(Math.hypot(t[2], t[3]) * 10) / 10 || it.height || 10;
   const fn = (fontNames[it.fontName] || '') + ' ' + ((tc.styles[it.fontName] || {}).fontFamily || '');
   return { str: it.str, x: t[4], y: t[5], w: it.width, size, bold: /bold|black|heavy|semibold|demi|,b\b/i.test(fn), italic: /italic|oblique/i.test(fn) };
  });
  items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const lines = [];
  items.forEach(it => {
   const ln = lines.find(l => Math.abs(l.y - it.y) <= Math.max(2, it.size * 0.35));
   if (ln) ln.items.push(it); else lines.push({ y: it.y, items: [it] });
  });
  lines.forEach(l => {
   l.items.sort((a, b) => a.x - b.x);
   let txt = '', html = '', lastEnd = null, run = null;
   const flush = () => { if (run) { let h = escapeHtml(run.t); if (run.b) h = `<b>${h}</b>`; if (run.i) h = `<i>${h}</i>`; html += h; run = null; } };
   l.items.forEach(it => {
    let s = it.str;
    if (lastEnd !== null && it.x - lastEnd > it.size * 0.2 && !/\s$/.test(txt) && !/^\s/.test(s)) s = ' ' + s;
    txt += s;
    if (run && run.b === it.bold && run.i === it.italic) run.t += s;
    else { flush(); run = { t: s, b: it.bold, i: it.italic }; }
    lastEnd = it.x + it.w;
   });
   flush();
   l.text = txt.replace(/\s+/g, ' ').trim();
   l.html = html.replace(/\s+/g, ' ').trim();
   const nonEmpty = l.items.filter(i => i.str.trim());
   const cs = nonEmpty.reduce((a, i) => a + i.str.trim().length, 0) || 1;
   l.size = Math.round(nonEmpty.reduce((a, i) => a + i.size * i.str.trim().length, 0) / cs * 2) / 2 || 10;
   l.bold = nonEmpty.length > 0 && nonEmpty.every(i => i.bold || !/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(i.str));
   l.x = l.items[0].x;
   l.page = p;
   l.top = vp.height - l.y;
   l.pageH = vp.height;
  });
  const real = lines.filter(l => l.text);
  real.forEach(l => { chars += l.text.length; });
  pages.push(real);
  page.cleanup && page.cleanup();
 }
 if (chars < Math.max(40, pdf.numPages * 25)) {
  throw new Error('no tiene texto seleccionable (parece escaneado o hecho de imágenes). Nodo solo lee PDFs con texto, no hace OCR');
 }
 // Quitar cabeceras y pies repetidos, y números de página
 const keyOf = t => t.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
 const freq = {};
 pages.forEach(ls => {
  const seen = new Set();
  ls.forEach(l => { if (l.top < l.pageH * 0.1 || l.top > l.pageH * 0.9) { const k = keyOf(l.text); if (!seen.has(k)) { seen.add(k); freq[k] = (freq[k] || 0) + 1; } } });
 });
 const minRep = Math.max(3, Math.ceil(pages.length * 0.4));
 const all = [];
 pages.forEach(ls => ls.forEach(l => {
  const edge = l.top < l.pageH * 0.1 || l.top > l.pageH * 0.9;
  if (edge && (freq[keyOf(l.text)] >= minRep || /^(p[áa]g(ina)?\.?\s*)?\d+(\s*(\/|de)\s*\d+)?$/i.test(l.text))) return;
  // Líneas de índice («Tema ........ 3», «Apartado ____ 2»)
  if (/(\.{5,}|_{5,}|…{3,}|(\.\s){4,})\s*\d{0,4}\s*$/.test(l.text)) return;
  all.push(l);
 }));
 // Tamaño del texto normal = el más usado
 const bySize = {};
 all.forEach(l => { bySize[l.size] = (bySize[l.size] || 0) + l.text.length; });
 const body = Number(Object.keys(bySize).sort((a, b) => bySize[b] - bySize[a])[0]) || 10;
 const isHeadingLine = l => l.text.length <= 120 && !/[.,;:]$/.test(l.text) || /^(tema|unidad|m[óo]dulo|cap[íi]tulo|bloque)\s+\d+/i.test(l.text) && l.text.length <= 120;
 const headSizes = [...new Set(all.filter(l => l.size >= body * 1.15 && isHeadingLine(l)).map(l => l.size))].sort((a, b) => b - a);
 const levelOf = l => {
  if (l.size >= body * 1.15 && isHeadingLine(l)) return Math.min(headSizes.indexOf(l.size) + 1, 3) || 3;
  if (l.bold && l.text.length <= 90 && !/[.,;]$/.test(l.text) && !BULLET.test(l.text) && /[A-Za-zÁÉÍÓÚáéíóú]/.test(l.text)) return 4;
  return 0;
 };
 const leftOf = {};
 all.forEach(l => { const k = Math.round(l.x); if (l.size <= body * 1.05) leftOf[k] = (leftOf[k] || 0) + 1; });
 const margin = Number(Object.keys(leftOf).sort((a, b) => leftOf[b] - leftOf[a])[0]) || 0;

 const blocks = [];
 let para = null, list = null, prev = null;
 const closePara = () => { if (para) { blocks.push({ html: `<p>${para.html}</p>` }); para = null; } };
 const closeList = () => { if (list) { blocks.push({ html: `<${list.tag}>${list.items.map(i => `<li class="nt-l${i.lvl}">${i.html}</li>`).join('')}</${list.tag}>` }); list = null; } };
 all.forEach(l => {
  const gap = prev && prev.page === l.page ? (prev.y - l.y) : 999;
  const bigGap = gap > Math.max(l.size, prev ? prev.size : l.size) * 1.75;
  const lvl = levelOf(l);
  if (lvl) {
   const last = blocks[blocks.length - 1];
   // Título partido en dos líneas
   const isUp = t => !!t && t === t.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(t);
   const continues = /^[a-záéíóúñü(]/.test(l.text) || /^(y|e|o|u|de|del|en|para|con|al|por)\s/i.test(l.text) ||
    (last && isUp(last.text) && isUp(l.text) && !/^\d/.test(l.text) && !/^\p{Extended_Pictographic}/u.test(l.text)) ||/(\b(y|e|o|u|de|del|la|las|el|los|en|para|con|a|al|por)|[,\-–—])$/i.test(last && last.text || '');
   if (!para && !list && last && last.heading === lvl && prev && prev.page === l.page && !bigGap && last.text.length < 90 && continues) {
    last.text += ' ' + l.text; last.html = escapeHtml(last.text);
   } else {
    closePara(); closeList();
    blocks.push({ heading: lvl, text: l.text, html: escapeHtml(l.text) });
   }
   prev = l; return;
  }
  const mb = l.text.match(BULLET), mn = !mb && l.text.match(NUMBER);
  if (mb || mn) {
   closePara();
   const tag = mb ? 'ul' : 'ol';
   const ind = Math.max(0, Math.min(4, Math.round((l.x - margin) / 18)));
   if (!list || list.tag !== tag) { closeList(); list = { tag, items: [], x: l.x }; }
   const strip = mb ? mb[0] : (tag === 'ol' ? mn[0] : '');
   let h = l.html;
   const plainStart = escapeHtml(strip.trim());
   const idx = h.indexOf(plainStart);
   if (idx >= 0 && idx < 10) h = (h.slice(0, idx) + h.slice(idx + plainStart.length)).replace(/^(<[bi]>)?\s+/, '$1').trim();
   list.items.push({ lvl: ind, html: h, x: l.x });
   prev = l; return;
  }
  // Continuación de una viñeta: línea sangrada, o que empieza en minúscula (la frase sigue en la línea de abajo)
  if (list && !bigGap && list.items.length && (l.x > margin + 4 || /^[a-záéíóúñü(]/.test(l.text))) {
   const it = list.items[list.items.length - 1];
   it.html += (/-$/.test(it.html) ? '' : ' ') + l.html; prev = l; return;
  }
  closeList();
  const newPara = !para || bigGap || (prev && prev.page !== l.page && /[.:!?]$/.test(prev.text)) || (prev && /[.:!?]$/.test(prev.text) && l.x > margin + 8);
  if (newPara) { closePara(); para = { html: l.html }; }
  else para.html += (/[-‐]$/.test(para.html) ? '' : ' ') + l.html;
  prev = l;
 });
 closePara(); closeList();
 // Si antes del primer título grande hay mucho contenido con títulos menores,
 // ese bloque también es un tema (p. ej. «1. Introducción» antes de «Tema 3»).
 const i1 = blocks.findIndex(b => b.heading === 1);
 if (i1 > 20) {
  const before = blocks.slice(0, i1).filter(b => b.heading);
  if (before.length) {
   const minL = Math.min(...before.map(b => b.heading));
   const tops = before.filter(b => b.heading === minL);
   if (tops.length <= 3) tops.forEach(b => { b.heading = 1; });
  }
 }
 // El primer título grande del documento, si va solo, es el título
 const firstH = blocks.find(b => b.heading);
 if (firstH && firstH.heading === 1 && blocks.filter(b => b.heading === 1).length === 1) firstH.title = true;
 pdf.destroy && pdf.destroy();
 return { blocks, skippedImages: 0 };
}

const NOTES_FILE_RE = /\.(docx|pdf)$/i;
function notesParseFile(file) {
 return /\.pdf$/i.test(file.name) ? notesParsePdf(file) : notesParseDocx(file);
}

// Divide en un apunte por tema cuando el documento trae varios títulos «Tema 1», «Tema 2»…
function notesSplit(blocks, fileName) {
 const baseTitle = fileName.replace(/\.(docx|pdf)$/i, '').replace(/[_]+/g, ' ').trim();
 const headings = blocks.filter(b => b.heading);
 const build = (bs, title, module, order) => {
  let n = 0;
  const toc = [];
  const html = bs.map(b => {
   if (!b.heading) return b.html;
   const id = `nt-h${order}-${n++}`;
   toc.push({ lvl: b.heading, text: b.text, id });
   return `<h${b.heading + 1} id="${id}">${b.html}</h${b.heading + 1}>`;
  }).join('\n');
  return { title, module, order, html, toc };
 };
 if (headings.length) {
  // Nivel de corte: el título más alto que aparece al menos dos veces
  const levels = [1, 2, 3, 4].filter(l => headings.filter(h => h.heading === l).length >= 2);
  const top = levels.length ? levels[0] : Math.min(...headings.map(h => h.heading));
  const sections = [];
  let cur = { head: null, blocks: [] };
  blocks.forEach(b => {
   if (b.heading === top) { if (cur.head || cur.blocks.length) sections.push(cur); cur = { head: b, blocks: [b] }; }
   else cur.blocks.push(b);
  });
  sections.push(cur);

  // Modo secuencia: documentos con pestañas («Pestaña: 5. …») o con títulos «Módulo N».
  // Dentro de cada módulo la numeración («Tema 1», «1.», …) vuelve a empezar: cada reinicio = siguiente módulo.
  const max = getSubjectMaxModule(getCurrentSubjectConfig().id) || 99;
  const TAB_RE = /^\W*pesta[ñn]a\s*:?\s*(\d{1,2})(?!\d)/i;
  const MOD_RE = /\b(?:m[óo]dulo|module|unidad(?:\s+did[áa]ctica)?|ud)\.?\s*[-:#nº°]*\s*(\d{1,2})(?!\d)/i;
  const TEMA_RE = /\btema\.?\s*[-:#nº°]*\s*(\d{1,2})(?!\d)/i;
  const NUM_RE = /^\W*(\d{1,2})(?:\s*[.)\-–:]\s+|\s+)(?=\D)/;
  const textOf = s => (s.head ? s.head.text : '');
  const tabSeq = sections.map(s => textOf(s).match(TAB_RE)).filter(Boolean).map(m => parseInt(m[1], 10)).filter(n => n >= 1 && n <= max);
  const hasModMarkers = sections.some(s => MOD_RE.test(textOf(s)));
  if (tabSeq.length >= 2 || hasModMarkers) {
   const out = [];
   const intro = [];
   let tabIdx = -1, module = 0, prev = 0;
   const advance = () => { tabIdx++; module = tabIdx < tabSeq.length ? tabSeq[tabIdx] : Math.min(max, module + 1); };
   sections.forEach(s => {
    const t = textOf(s);
    if (!s.head || TAB_RE.test(t)) { intro.push(...s.blocks); return; }
    const mm = t.match(MOD_RE);
    if (mm && parseInt(mm[1], 10) >= 1 && parseInt(mm[1], 10) <= max) {
     module = parseInt(mm[1], 10);
     const j = tabSeq.indexOf(module, Math.max(0, tabIdx));
     if (j >= 0) tabIdx = j;
     prev = 0;
    } else {
     const nm = t.match(TEMA_RE) || t.match(NUM_RE);
     if (nm) {
      const n = parseInt(nm[1], 10);
      if (module === 0 || n <= prev) advance();
      prev = n;
     } else if (module === 0) { intro.push(...s.blocks); return; }
    }
    if (s.blocks.length <= 1) return; // título sin contenido (p. ej. «Módulo 3: Windows OS»)
    out.push(build(s.blocks, t, module, out.length));
   });
   if (intro.length && intro.some(b => !b.heading)) out.unshift(build(intro, 'Índice y portada', 0, -1));
   if (out.length) return out;
  }

  const fileModule = notesModuleFor(baseTitle, true);
  // Por apartado: número explícito («Tema 5») o, si no, el tema cuyo contenido más se parece.
  // Con poca seguridad, se queda en el tema del apartado anterior (los apuntes suelen ir en orden).
  let carry = 0;
  const secModules = sections.map(s => {
   if (!s.head) return 0;
   const explicit = notesDetectModule(s.head.text) || notesGuessModuleByName(s.head.text);
   if (explicit) { carry = explicit; return explicit; }
   const c = notesClassify(s.head.text, notesBlocksText(s.blocks));
   if (c.m && (c.conf >= 1.1 || !carry)) { carry = c.m; return c.m; }
   return carry;
  });
  const distinct = new Set(secModules.filter(Boolean));
  if (sections.length >= 2 && distinct.size >= 2) {
   const out = [];
   let lastModule = 0;
   sections.forEach((s, i) => {
    const m = secModules[i];
    if (m) lastModule = m;
    const target = m || lastModule || fileModule;
    if (!s.head && out.length === 0 && sections[i + 1]) { sections[i + 1].blocks = s.blocks.concat(sections[i + 1].blocks); return; }
    out.push(build(s.blocks, s.head ? s.head.text : baseTitle, target, out.length));
   });
   return out;
  }
 }
 const firstHeading = headings[0] ? headings[0].text : '';
 const module = notesModuleFor(baseTitle, true) || notesDetectModule(firstHeading) ||
  (c => (c.conf >= 1.2 ? c.m : 0))(notesClassify(`${baseTitle} ${firstHeading}`, notesBlocksText(blocks)));
 return [build(blocks, baseTitle || firstHeading || 'Apuntes', module, 0)];
}

async function notesImportFiles(fileList) {
 const files = Array.from(fileList || []);
 if (!files.length || notesBusy) return;
 notesBusy = true;
 notesRender();
 const owner = notesOwner();
 const added = [];
 const errors = [];
 let skippedImages = 0;
 for (const f of files) {
  if (!NOTES_FILE_RE.test(f.name)) { errors.push(`${f.name}: solo se admiten archivos .docx o .pdf`); continue; }
  try {
   const parsed = await notesParseFile(f);
   skippedImages += parsed.skippedImages;
   if (/\.pdf$/i.test(f.name) && parsed.blocks.length) {
    try { await notesFilesRun('readwrite', async store => { store.put({ key: notesFileKey(owner, f.name), owner, fileName: f.name, data: await f.arrayBuffer() }); }); } catch (e) { /* sin visor para este PDF */ }
   }
   if (!parsed.blocks.length) { errors.push(`${f.name}: está vacío`); continue; }
   const now = Date.now() + added.length;
   notesSplit(parsed.blocks, f.name).forEach(part => {
    added.push({ id: `nt_${now}_${Math.random().toString(36).slice(2, 8)}`, owner, fileName: f.name, addedAt: now, ...part });
   });
  } catch (e) {
   errors.push(`${f.name}: ${e.message || e}`);
  }
 }
 try {
  if (added.length) await notesDbRun('readwrite', store => { added.forEach(d => store.put(d)); });
 } catch (e) {
  errors.push(`No se pudieron guardar: ${e.message || e}`);
  added.length = 0;
 }
 notesBusy = false;
 await notesLoad(true);
 if (added.length) notesSelectedId = added[0].id;
 notesRender();
 if (typeof renderAppHome === 'function' && typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 const unassigned = added.filter(d => !d.module).length;
 if (added.length) {
  // Con apuntes nuevos: más preguntas (asignaturas propias), chuletas y glosario, sin preguntar
  let extra = '';
  if (typeof csExpandFromNotes === 'function') {
   try { const r = await csExpandFromNotes({ auto: true }); if (r) extra = csExpandSummary(r); } catch (e) { /* no crítico */ }
  }
  showToast(`📚 ${added.length} apunte${added.length > 1 ? 's' : ''} añadido${added.length > 1 ? 's' : ''}` + (extra ? ` · ${extra}` : '') +
   (unassigned ? ` · ${unassigned} sin tema: elígelo arriba` : '') + (skippedImages ? ` · ${skippedImages} imagen(es) muy grandes omitidas` : ''), 6500);
 }
 if (errors.length) showToast('⚠️ ' + errors.join(' · '), 7000);
}

async function notesSetModule(id, module) {
 const d = notesDocs.find(x => x.id === id);
 if (!d) return;
 if (module === 'new') {
  const v = window.prompt('Nombre del tema nuevo (déjalo vacío para solo numerarlo)', '');
  if (v === null) { notesRender(); return; }
  module = topicAdd(v);
 }
 d.module = parseInt(module, 10) || 0;
 await notesDbRun('readwrite', store => { store.put(d); });
 notesDocs.sort(notesCompare);
 notesRender();
 updateHintNotesButton();
 // Al darle tema a un apunte, sus conceptos ya pueden ir a ese módulo
 if (d.module && typeof csExpandFromNotes === 'function') {
  try { const r = await csExpandFromNotes({ auto: true }); const t = r && csExpandSummary(r); if (t) showToast(`📚 Con este apunte: ${t}`, 5000); } catch (e) { /* no crítico */ }
 }
}

async function notesRename(id) {
 const d = notesDocs.find(x => x.id === id);
 if (!d) return;
 const v = window.prompt('Nuevo título del apunte', d.title);
 if (v === null || !v.trim()) return;
 d.title = v.trim().slice(0, 140);
 await notesDbRun('readwrite', store => { store.put(d); });
 notesRender();
}

async function notesDelete(id) {
 const d = notesDocs.find(x => x.id === id);
 if (!d) return;
 const ok = await showConfirmDialog({ title: `¿Eliminar «${d.title}»?`, message: 'Se borrará este apunte de la app. Tu archivo .docx original no se toca.', confirmText: 'Eliminar apunte' });
 if (!ok) return;
 await notesDbRun('readwrite', store => { store.delete(id); });
 if (notesSelectedId === id) notesSelectedId = null;
 await notesLoad(true);
 notesFilesPrune();
 notesRender();
 updateHintNotesButton();
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
}

async function notesDeleteAll() {
 const cfg = getCurrentSubjectConfig();
 const n = notesDocs.length;
 if (!n) return;
 const ok = await showConfirmDialog({ title: `¿Borrar los ${n} apunte${n > 1 ? 's' : ''} de «${cfg.shortName}»?`, message: 'Se borrarán de la app todos tus apuntes de esta asignatura (solo los de tu perfil). La asignatura, las preguntas y tu progreso se mantienen, y tus archivos .docx originales no se tocan.', confirmText: 'Borrar apuntes' });
 if (!ok) return;
 const ids = notesDocs.map(d => d.id);
 await notesDbRun('readwrite', store => { ids.forEach(id => store.delete(id)); });
 notesSelectedId = null;
 await notesLoad(true);
 notesFilesPrune();
 notesRender();
 updateHintNotesButton();
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 showToast(`🗑️ ${n} apunte${n > 1 ? 's' : ''} borrado${n > 1 ? 's' : ''}`);
}

function notesSelect(id) {
 notesSelectedId = id;
 notesManageOpen = false;
 notesRender();
 const r = document.getElementById('nt-reader');
 if (r) r.scrollTop = 0;
 if (notesHits.length) notesFindShow(0);
}

function notesBackToList() {
 notesSelectedId = null;
 notesManageOpen = false;
 notesRender();
}

function notesJump(hid) {
 const el = document.getElementById(hid);
 if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---- Búsqueda de palabras dentro de Mis apuntes ----
let notesQuery = '';
let notesHits = [];     // <mark> del apunte abierto
let notesHitIdx = -1;
let notesSearchTimer = null;
const notesNz = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function notesTerms() { return notesNz(notesQuery).split(/\s+/).filter(w => w.length > 1); }
function notesPlain(d) {
 if (!d._plain || d._plainLen !== (d.html || '').length) {
  d._plain = String(d.html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
  d._plainLen = (d.html || '').length;
 }
 return d._plain;
}
// Recuento de coincidencias de un apunte; null si no contiene TODAS las palabras
function notesCount(d, ts) {
 const low = notesNz(notesPlain(d) + ' ' + (d.title || ''));
 let n = 0;
 for (const w of ts) {
  let i = low.indexOf(w), c = 0;
  if (i < 0) return null;
  while (i >= 0) { c++; i = low.indexOf(w, i + w.length); }
  n += c;
 }
 return n;
}
function notesSnippet(d, ts) {
 const plain = notesPlain(d);
 const low = Array.from(plain).map(notesNz).join('');
 if (low.length !== plain.length) return '';
 let at = -1;
 ts.forEach(w => { const i = low.indexOf(w); if (i >= 0 && (at < 0 || i < at)) at = i; });
 if (at < 0) return '';
 const from = Math.max(0, at - 40), to = Math.min(plain.length, at + 90);
 let html = escapeHtml(plain.slice(from, to));
 ts.forEach(w => { html = html.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark class="nt-hit">${m}</mark>`); });
 return (from > 0 ? '…' : '') + html + (to < plain.length ? '…' : '');
}
// Envuelve en <mark> todas las coincidencias (sin tildes ni mayúsculas) y devuelve los <mark>
function notesHighlight(art, terms) {
 const marks = [];
 const ts = (terms || []).filter(w => w.length > 1);
 if (!art || !ts.length) return marks;
 const walker = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
 const nodes = [];
 while (walker.nextNode()) nodes.push(walker.currentNode);
 nodes.forEach(node => {
  const txt = node.nodeValue;
  const low = Array.from(txt).map(notesNz).join('');
  if (low.length !== txt.length) return;
  const ranges = [];
  ts.forEach(w => { let i = low.indexOf(w); while (i >= 0) { ranges.push([i, i + w.length]); i = low.indexOf(w, i + w.length); } });
  if (!ranges.length) return;
  ranges.sort((a, b) => a[0] - b[0]);
  const frag = document.createDocumentFragment();
  let pos = 0;
  ranges.forEach(([a, b]) => {
   if (a < pos) return;
   if (a > pos) frag.appendChild(document.createTextNode(txt.slice(pos, a)));
   const mk = document.createElement('mark');
   mk.className = 'nt-hit';
   mk.textContent = txt.slice(a, b);
   frag.appendChild(mk);
   marks.push(mk);
   pos = b;
  });
  if (pos < txt.length) frag.appendChild(document.createTextNode(txt.slice(pos)));
  node.parentNode.replaceChild(frag, node);
 });
 return marks;
}
function notesFindShow(i, scroll = true) {
 if (!notesHits.length) { notesHitIdx = -1; notesFindLabel(); return; }
 notesHitIdx = ((i % notesHits.length) + notesHits.length) % notesHits.length;
 notesHits.forEach((m, k) => m.classList.toggle('nt-hit-cur', k === notesHitIdx));
 if (scroll) notesHits[notesHitIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
 notesFindLabel();
}
function notesFindStep(d) { if (notesHits.length) notesFindShow(notesHitIdx + d); }
function notesFindLabel() {
 const find = document.getElementById('nt-find'), n = document.getElementById('nt-find-n');
 if (!find || !n) return;
 const reading = !!(notesSelectedId && notesTerms().length);
 find.classList.toggle('hidden', !reading);
 n.textContent = notesHits.length ? `${notesHitIdx + 1} de ${notesHits.length}` : 'Sin coincidencias';
}
function notesSearchInput(v) {
 notesQuery = v;
 clearTimeout(notesSearchTimer);
 notesSearchTimer = setTimeout(notesRender, 180);
}
function notesSearchKey(e) {
 if (e.key === 'Enter') {
  e.preventDefault();
  clearTimeout(notesSearchTimer);
  if (notesQuery !== e.target.value) { notesQuery = e.target.value; notesRender(); }
  else if (notesHits.length) notesFindStep(e.shiftKey ? -1 : 1);
 } else if (e.key === 'Escape' && notesQuery) { e.stopPropagation(); notesSearchClear(); }
}
function notesSearchClear() {
 notesQuery = '';
 const i = document.getElementById('nt-q');
 if (i) { i.value = ''; i.focus(); }
 notesRender();
}
// Desde el buscador global: abre el apunte con la búsqueda aplicada y salta a la sección
function notesFocusHit(hid, terms) {
 notesQuery = (terms || []).join(' ');
 const i = document.getElementById('nt-q');
 if (i) i.value = notesQuery;
 notesRender();
 if (!notesHits.length) {
  const el = hid && document.getElementById(hid);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
 }
}

function notesRender() {
 const modal = document.getElementById('notes-modal');
 if (!modal || modal.classList.contains('hidden')) return;
 const cfg = getCurrentSubjectConfig();
 document.getElementById('nt-sub').textContent = `${cfg.icon} ${cfg.shortName} · ${getUserProfile().userName}`;
 const delAll = document.getElementById('nt-del-all');
 if (delAll) delAll.classList.toggle('hidden', !notesDocs.length);
 const listEl = document.getElementById('nt-list');
 const readerEl = document.getElementById('nt-reader');
 const panel = modal.querySelector('.nt-panel');
 const searchBar = document.getElementById('nt-search');
 if (searchBar) searchBar.classList.toggle('hidden', !notesDocs.length || notesBusy);
 const qClear = document.getElementById('nt-q-clear');
 if (qClear) qClear.classList.toggle('hidden', !notesQuery);
 const qTerms = notesTerms();
 const qCounts = {};
 if (qTerms.length) notesDocs.forEach(d => { qCounts[d.id] = notesCount(d, qTerms); });
 notesHits = []; notesHitIdx = -1;
 const max = topicsMax(cfg.id);

 if (notesBusy) {
  listEl.innerHTML = '<div class="nt-empty"><div class="nt-spin"></div>Leyendo tus apuntes…</div>';
  readerEl.innerHTML = '';
  panel.classList.remove('is-reading');
  return;
 }

 if (notesManageOpen && !notesDocs.length) {
  listEl.innerHTML = `<div class="nt-cover"><button type="button" class="nt-btn nt-btn-sm" onclick="notesBackToList()">← Volver a los apuntes</button></div>`;
  notesRenderManage(panel, readerEl);
  return;
 }

 if (!notesDocs.length) {
  panel.classList.remove('is-reading');
  listEl.innerHTML = '';
  readerEl.innerHTML = `<div class="nt-empty nt-empty-big">
   <div class="nt-empty-ic">${ni('books')}</div>
   <b>Aún no tienes apuntes de ${escapeHtml(cfg.shortName)}</b>
   <p>Pulsa <b>«Añadir .docx / .pdf»</b> y elige uno o varios archivos de Word o PDF. Se ordenan solos por tema:</p>
   <p class="nt-pdf-note"><span class="nt-beta">Beta</span> <b>PDF:</b> solo se admiten PDFs con texto seleccionable (que puedas copiar y pegar). Los escaneados o hechos de fotos necesitan OCR y no se pueden leer. Con PDF el formato puede salir menos fiel que con Word y no se importan las imágenes.</p>
   <ul>
    <li>Por el nombre del archivo: <code>Tema 3 - DHCP.docx</code>, <code>M5_Protocolos.docx</code>…</li>
    <li>Por sus títulos: si un mismo documento tiene «Tema 1», «Tema 2»… se divide en un apunte por tema.</li>
    <li>Si no lo detecta, lo dejas en «Sin tema asignado» y lo eliges tú.</li>
    <li>Cada vez que añades apuntes, Nodo amplía solo ${cfg.custom ? 'el banco de preguntas, ' : ''}las chuletas y el glosario con lo nuevo que encuentre.</li>
   </ul>
   <p class="nodo-legal-note"><b>Derechos de autor:</b> no importes material de Cisco con derechos de autor (temarios, presentaciones, exámenes o preguntas oficiales). Usa solo tus propios apuntes.</p>
   <p class="nt-muted">Se guardan solo en este dispositivo.</p>
   <p><button type="button" class="nt-btn" onclick="notesManageTopics(true)">🗂️ Gestionar temas</button></p>
  </div>`;
  return;
 }

 const groups = {};
  const shownDocs = qTerms.length ? notesDocs.filter(d => qCounts[d.id] !== null) : notesDocs;
  shownDocs.forEach(d => { (groups[d.module || 0] = groups[d.module || 0] || []).push(d); });
  const td = topicsData(cfg.id);
  if (!qTerms.length) td.extra.forEach(n => { if (!td.hidden.includes(n) && !groups[n]) groups[n] = []; });
  const tl = topicsList(cfg.id);
  const pos = m => { const i = tl.indexOf(m); return i >= 0 ? i : 1000 + m; };
  const order = Object.keys(groups).map(Number).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || pos(a) - pos(b));
  const covered = order.filter(m => m && groups[m].length).length;
  const total = tl.length || max;
  const manageBtn = ' <button type="button" class="nt-btn nt-btn-sm" onclick="notesManageTopics(true)">🗂️ Gestionar temas</button>';
  const coverTxt = qTerms.length
   ? (shownDocs.length ? `${shownDocs.length} apunte${shownDocs.length > 1 ? 's' : ''} con «${escapeHtml(notesQuery.trim())}»` : `Ningún apunte contiene «${escapeHtml(notesQuery.trim())}»`)
   : (notesQuery.trim() ? 'Escribe al menos 2 letras para buscar' : `${covered} de ${total} temas con apuntes`) + manageBtn;
  listEl.innerHTML = `<div class="nt-cover">${coverTxt}</div>` + order.map(m => `
  <div class="nt-group">
   <div class="nt-group-head"><span class="nt-tag">${notesModuleTag(m)}</span><span>${escapeHtml(notesModuleLabel(m))}</span></div>
   ${m === 0 ? '<div class="nt-muted nt-group-note">Sin tema: ábrelos y elige uno en el desplegable.</div>' : ''}
   ${!groups[m].length ? '<div class="nt-muted nt-group-note">Tema sin apuntes todavía. Asígnale alguno desde su desplegable.</div>' : ''}
   ${groups[m].map(d => `<button type="button" class="nt-item ${d.id === notesSelectedId ? 'is-on' : ''}" onclick="notesSelect('${d.id}')">
     <span class="nt-item-title">${escapeHtml(d.title)}</span>
     <span class="nt-item-sub">${escapeHtml(d.fileName)}</span>
     ${qTerms.length ? `<span class="nt-item-count">${qCounts[d.id]} coincidencia${qCounts[d.id] > 1 ? 's' : ''}</span><span class="nt-item-snip">${notesSnippet(d, qTerms)}</span>` : ''}
    </button>`).join('')}
  </div>`).join('');

 if (notesManageOpen) { notesRenderManage(panel, readerEl); return; }
 const d = notesDocs.find(x => x.id === notesSelectedId);
 if (!d) {
  panel.classList.remove('is-reading');
  readerEl.innerHTML = '<div class="nt-empty">Elige un apunte de la lista para leerlo.</div>';
  notesFindLabel();
  return;
 }
 panel.classList.add('is-reading');
 const opts = ['<option value="0">Sin tema asignado</option>'];
 topicsList(cfg.id).forEach(i => opts.push(`<option value="${i}" ${d.module === i ? 'selected' : ''}>${escapeHtml(topicTag(i) + ' · ' + notesModuleLabel(i))}</option>`));
 opts.push('<option value="new">➕ Crear tema nuevo…</option>');
 const toc = (d.toc || []).filter(h => h.lvl <= 3);
 readerEl.innerHTML = `
  <div class="nt-read-head">
   <button type="button" class="nt-back" onclick="notesBackToList()">← Apuntes</button>
   <h4 class="nt-read-title">${escapeHtml(d.title)}</h4>
   <div class="nt-read-tools">
    <select class="nt-select" aria-label="Tema del apunte" onchange="notesSetModule('${d.id}', this.value)">${opts.join('')}</select>
    <button type="button" class="nt-btn" onclick="notesRename('${d.id}')">✏️ Renombrar</button>
    <button type="button" class="nt-btn nt-btn-danger" onclick="notesDelete('${d.id}')">🗑️ Eliminar</button>
   </div>
  </div>
  ${toc.length > 2 ? `<details class="nt-toc"><summary>Índice (${toc.length})</summary>${toc.map(h => `<button type="button" class="nt-toc-l${h.lvl}" onclick="notesJump('${h.id}')">${escapeHtml(h.text)}</button>`).join('')}</details>` : ''}
  <article class="nt-doc">${d.html}</article>`;
 const on = listEl.querySelector('.nt-item.is-on');
 if (on) on.scrollIntoView({ block: 'nearest' });
 if (qTerms.length) notesHits = notesHighlight(readerEl.querySelector('.nt-doc'), qTerms);
 notesFindShow(0, notesHits.length > 0);
 if (!qTerms.length) notesFindLabel();
}

async function toggleNotesModal(show, opts = {}) {
 const modal = document.getElementById('notes-modal');
 if (!modal) return;
 if (!show) { modal.classList.add('hidden'); modal.classList.remove('flex'); notesQuery = ''; const qi = document.getElementById('nt-q'); if (qi) qi.value = ''; return; }
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 await notesLoad();
 if (opts.module) {
  const first = notesDocs.find(x => x.module === opts.module);
  notesSelectedId = first ? first.id : null;
 } else if (!notesDocs.find(x => x.id === notesSelectedId)) {
  notesSelectedId = null;
 }
 notesRender();
}

let notesHomeRefreshPending = false;
function notesCountForCurrent() {
 if (notesOwnerLoaded === notesOwner()) return notesDocs.length;
 // Aún no cargados para este usuario/asignatura: se cargan y se repinta Inicio
 if (!notesHomeRefreshPending) {
  notesHomeRefreshPending = true;
  notesLoad().then(() => {
   notesHomeRefreshPending = false;
   if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
  });
 }
 return null;
}

function notesOpenForCurrentQuestion() {
 try {
  const st = getState();
  const qId = st.filteredIds[st.currentIndex];
  const q = getCurrentSubjectConfig().questions.find(x => x.id === qId);
  toggleNotesModal(true, { module: q ? q.module : 0 });
 } catch (e) { toggleNotesModal(true); }
}

async function updateHintNotesButton() {
 const btn = document.getElementById('hint-notes-btn');
 if (!btn) return;
 try {
  await notesLoad();
  const st = getState();
  const qId = st.filteredIds[st.currentIndex];
  const q = getCurrentSubjectConfig().questions.find(x => x.id === qId);
  const has = q && notesDocs.some(d => d.module === q.module);
  btn.classList.toggle('hidden', !has);
  if (has) btn.textContent = `📚 Ver mis apuntes del tema ${q.module}`;
 } catch (e) { btn.classList.add('hidden'); }
}

(function initNotesHooks() {
 const hint = document.getElementById('hint-box');
 if (hint && window.MutationObserver) {
  new MutationObserver(() => { if (!hint.classList.contains('hidden')) updateHintNotesButton(); })
   .observe(hint, { attributes: true, attributeFilter: ['class'] });
 }
 // Al cambiar de usuario o asignatura, recarga los apuntes para Inicio
 if (typeof switchSubject === 'function') {
  const base = switchSubject;
  switchSubject = function () { const r = base.apply(this, arguments); notesLoad().then(() => { if (isAppHomeOpen()) renderAppHome(); }); return r; };
 }
 if (typeof switchUser === 'function') {
  const baseU = switchUser;
  switchUser = function () { const r = baseU.apply(this, arguments); notesLoad().then(() => { if (isAppHomeOpen()) renderAppHome(); }); return r; };
 }
})();


// ---- Gestionar temas (nombre, orden, crear y quitar) ----
let notesManageOpen = false;

function notesManageTopics(open) {
 notesManageOpen = !!open;
 if (open) notesSelectedId = null;
 notesRender();
}

function notesRenderManage(panel, readerEl) {
 const cfg = getCurrentSubjectConfig();
 const list = topicsList(cfg.id);
 const cnt = n => notesDocs.filter(d => d.module === n).length;
 panel.classList.add('is-reading');
 readerEl.innerHTML = `
  <div class="nt-read-head">
   <button type="button" class="nt-back" onclick="notesBackToList()">← Apuntes</button>
   <h4 class="nt-read-title">🗂️ Temas de ${escapeHtml(cfg.shortName)}</h4>
   <div class="nt-read-tools"><button type="button" class="nt-btn nt-btn-primary" onclick="notesAddTopic()">➕ Nuevo tema</button></div>
  </div>
  <p class="nt-muted" style="margin:6px 0 10px">Cambia el nombre, el orden en esta lista o crea temas que no salieron al importar. El número (T1, T2…) no cambia, así que tu progreso y tus copias siguen valiendo.</p>
  <ul class="nt-topics">${list.map((n, i) => {
   const q = topicQuestionCount(n), a = cnt(n);
   return `<li class="nt-topic-row">
    <span class="nt-tag">${topicTag(n)}</span>
    <input type="text" class="nt-topic-input" maxlength="80" value="${escapeHtml(topicName(n))}" placeholder="Tema ${n}" aria-label="Nombre de ${topicTag(n)}" onchange="notesTopicRename(${n}, this.value)">
    <span class="nt-topic-act"><span class="nt-topic-meta">${a} apunte${a === 1 ? '' : 's'} · ${q} preg.</span>
    <button type="button" class="nt-btn nt-btn-sm" ${i === 0 ? 'disabled' : ''} onclick="notesTopicMove(${n}, -1)" aria-label="Subir ${topicTag(n)}">▲</button>
    <button type="button" class="nt-btn nt-btn-sm" ${i === list.length - 1 ? 'disabled' : ''} onclick="notesTopicMove(${n}, 1)" aria-label="Bajar ${topicTag(n)}">▼</button>
    <button type="button" class="nt-btn nt-btn-sm nt-btn-danger" ${q ? 'disabled title="Tiene preguntas: no se puede quitar, solo renombrar o mover"' : ''} onclick="notesTopicRemove(${n})" aria-label="Quitar ${topicTag(n)}">🗑️</button></span>
   </li>`;
  }).join('')}</ul>`;
}

function notesAddTopic() {
 const v = window.prompt('Nombre del tema nuevo (puede quedar vacío)', '');
 if (v === null) return;
 topicAdd(v);
 notesRender();
 showToast('✅ Tema creado');
}

function notesTopicRename(n, v) {
 topicRename(n, v);
 notesRender();
}

function notesTopicMove(n, dir) {
 topicMove(n, dir);
 notesRender();
}

async function notesTopicRemove(n) {
 const a = notesDocs.filter(d => d.module === n);
 const ok = await showConfirmDialog({ title: `¿Quitar ${topicTag(n)}?`, message: a.length ? `Sus ${a.length} apunte${a.length > 1 ? 's' : ''} pasarán a «Sin tema asignado» y podrás asignarles otro tema.` : 'El tema está vacío.', confirmText: 'Quitar tema' });
 if (!ok) return;
 if (a.length) {
  a.forEach(d => { d.module = 0; });
  await notesDbRun('readwrite', store => { a.forEach(d => store.put(d)); });
  notesDocs.sort(notesCompare);
 }
 topicRemove(n);
 notesRender();
 updateHintNotesButton();
}
