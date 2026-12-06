// ============================================================================
// PAQUETES DE ASIGNATURA (.zip): importar con JSZip (local, sin red) y guardar en
// IndexedDB por subjectId: preguntas/chuletas, imágenes (exhibits/) y apuntes (notes/).
// Formato documentado en docs/paquetes-asignatura.md.
// Depende de: jszip.min.js, decks.js (deckBuildSubject), subject-builder.js (sbLoadAll,
// SB_STORE_KEY, sbSyncSelects, sbDeleteSubject), notes.js (notesDbRun, notesLoad).
// ============================================================================
const PACK_DB_NAME = 'nodo_paquetes_v1';
const PACK_MAX_ZIP_BYTES = 60 * 1024 * 1024;
const PACK_MAX_FILE_BYTES = 10 * 1024 * 1024;
const PACK_MAX_NOTE_IMG_BYTES = 1024 * 1024;
const PACK_SEEDED_KEY = 'nodo_pack_notes_seeded_v1';
// Los ids base (aso, cyberops_es/sad, redes) están protegidos: un paquete con uno de ellos se importa como
// aso_privado / cyberops_privado / redes_privado y nunca pisa la asignatura de demostración (nodoPackIdFor, data.js).
// Alias aceptados (NODO_SUBJECT_ALIASES): cyberops_es / cyberops -> sad.
const PACK_ORIG = {}; // id integrada -> asignatura original (para restaurarla al borrar el paquete)
function packInstall(sid, subject) {
 if (NODO_BASE_SUBJECTS.includes(sid) && SUBJECTS_DB[sid] && !SUBJECTS_DB[sid].pack && !PACK_ORIG[sid]) PACK_ORIG[sid] = SUBJECTS_DB[sid];
 // Al sustituir una asignatura integrada se conserva su nombre de Nodo (cabecera y «Configurar Sesión» siempre coinciden)
 const orig = NODO_BASE_SUBJECTS.includes(sid) && PACK_ORIG[sid];
 if (orig) { subject.shortName = orig.shortName; subject.fullName = orig.fullName; if (orig.icon) subject.icon = orig.icon; }
 SUBJECTS_DB[sid] = subject;
 glResetBuiltinCache(sid);
 if (typeof plResync === 'function') plResync(sid); // banco nuevo: plan al día (no hace nada si no cambió)
}
async function glResetBuiltinCache(sid) { try { if (typeof glBuiltinCache === 'object') delete glBuiltinCache[sid]; } catch (e) { /* nada */ } }
async function packRestoreBase(sid) {
 const s = SUBJECTS_DB[sid];
 const ok = await showConfirmDialog({ title: `¿Quitar el paquete de «${s.shortName}»?`, message: 'Se borrarán las preguntas, imágenes y apuntes del paquete importado y volverá el banco público de Nodo. Tu progreso se conserva.', confirmText: 'Quitar paquete' });
 if (!ok) return;
 try { await packDeleteFromDb(sid); } catch (e) { /* nada */ }
 packForgetSeeded(sid);
 await packRemoveSeededNotes(sid);
 Object.keys(packBlobUrls).filter(k => k.startsWith(`pack:${sid}/`)).forEach(k => { URL.revokeObjectURL(packBlobUrls[k]); delete packBlobUrls[k]; delete EXHIBITS[k]; });
 SUBJECTS_DB[sid] = PACK_ORIG[sid] || nodoLoadJSON('data/' + sid + '.json');
 delete PACK_ORIG[sid];
 glResetBuiltinCache(sid);
 sbSyncSelects();
 if (typeof renderCustomHeaderDropdowns === 'function') renderCustomHeaderDropdowns();
 try { switchSubject(sid); } catch (e) { if (typeof renderAll === 'function') renderAll(); }
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 showToast(`🗑️ Paquete quitado: «${SUBJECTS_DB[sid].shortName}» vuelve al banco público`);
}
const PACK_IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
const packBlobUrls = {}; // clave EXHIBITS -> blob: URL (para revocarlas)

// ---------- IndexedDB ----------
function packDbOpen() {
 return new Promise((resolve, reject) => {
  if (!window.indexedDB) { reject(new Error('Este dispositivo no permite guardar paquetes (sin IndexedDB).')); return; }
  const req = indexedDB.open(PACK_DB_NAME, 1);
  req.onupgradeneeded = () => {
   const db = req.result;
   if (!db.objectStoreNames.contains('subjects')) db.createObjectStore('subjects', { keyPath: 'subjectId' });
   if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'key' }).createIndex('subjectId', 'subjectId', { unique: false });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
 });
}
async function packDbRun(stores, mode, fn) {
 const db = await packDbOpen();
 return new Promise((resolve, reject) => {
  const tx = db.transaction(stores, mode);
  let result;
  Promise.resolve(fn(tx)).then(r => { result = r; }, e => { try { tx.abort(); } catch (x) { /* ya cerrada */ } reject(e); });
  tx.oncomplete = () => { db.close(); resolve(result); };
  tx.onerror = () => { db.close(); reject(tx.error); };
  tx.onabort = () => { db.close(); reject(tx.error || new Error('Operación cancelada (¿sin espacio?)')); };
 });
}
function packReq(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
function packGetAllSubjects() { return packDbRun('subjects', 'readonly', tx => packReq(tx.objectStore('subjects').getAll())); }
function packGetFiles(sid, kind) {
 return packDbRun('files', 'readonly', tx => packReq(tx.objectStore('files').index('subjectId').getAll(sid)))
  .then(list => (list || []).filter(f => !kind || f.kind === kind));
}
function packDeleteFromDb(sid) {
 return packDbRun(['subjects', 'files'], 'readwrite', tx => new Promise(res => {
  tx.objectStore('subjects').delete(sid);
  const req = tx.objectStore('files').index('subjectId').openCursor(IDBKeyRange.only(sid));
  req.onsuccess = () => { const c = req.result; if (!c) { res(); return; } c.delete(); c.continue(); };
  req.onerror = () => res();
 }));
}

// ---------- rutas y validación ----------
function packNormPath(p) {
 const s = String(p || '').replace(/\\/g, '/').replace(/^\.?\//, '').trim();
 if (!s || s.split('/').some(seg => seg === '..')) return '';
 return s;
}
function packExhibitKey(sid, path) { return `pack:${sid}/${path}`; }
function packExt(name) { const m = /\.([a-z0-9]+)$/i.exec(name); return m ? m[1].toLowerCase() : ''; }

// El zip puede traer todo dentro de una carpeta raíz: la detectamos por manifest.json
function packFindRoot(zip) {
 const names = Object.keys(zip.files).filter(n => !zip.files[n].dir && !/(^|\/)__MACOSX\//.test(n));
 const man = names.filter(n => /(^|\/)manifest\.json$/i.test(n)).sort((a, b) => a.length - b.length)[0];
 if (!man) throw new Error('El .zip no contiene manifest.json.');
 return { root: man.slice(0, man.length - 'manifest.json'.length), manifestPath: man, names };
}
async function packReadJson(zip, root, rel, what) {
 const p = packNormPath(rel);
 const f = p && zip.file(root + p);
 if (!f) throw new Error(`No encuentro ${what} («${rel}») dentro del paquete.`);
 try { return JSON.parse((await f.async('string')).replace(/^﻿/, '')); }
 catch (e) { throw new Error(`${what} («${rel}») no es un JSON válido.`); }
}

function packValidateManifest(m) {
 if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('manifest.json no tiene el formato esperado.');
 if (m.userAccount) throw new Error('Esto parece una copia de progreso, no un paquete de asignatura.');
 const rawSid = String(m.subjectId || '').trim();
 if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(rawSid)) throw new Error('manifest.json: "subjectId" debe tener 2-40 caracteres (minúsculas, números, _ o -).');
 const sid = nodoPackIdFor(rawSid); // ids base (aso, cyberops_es, redes) -> aso_privado, cyberops_privado, redes_privado
 const existing = SUBJECTS_DB[sid];
 if (existing && !existing.pack) throw new Error(`Ya hay una asignatura «${sid}» que no viene de un paquete. Usa otro "subjectId".`);
 if (!m.name || typeof m.name !== 'string') throw new Error('manifest.json: falta "name".');
 if (!m.questions) throw new Error('manifest.json: falta "questions" (ruta al .json de preguntas).');
 return sid;
}

// ---------- apuntes .md / .txt -> HTML seguro ----------
function packInline(t, imgs) {
 let h = escapeHtml(t);
 h = h.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (all, alt, src) => {
  const p = packNormPath(src.replace(/&amp;/g, '&'));
  const url = imgs[p] || imgs['exhibits/' + p];
  return url ? `<img${/^data:image\/svg/i.test(url) ? ' class="pack-svg"' : ''} src="${url}" alt="${alt}" style="max-width:100%;height:auto">` : `<em>[imagen: ${alt || src}]</em>`;
 });
 return h.replace(/\*\*(?=\S)(.+?\S)\*\*/g, '<strong>$1</strong>').replace(/\*(?=\S)([^*\n]*?\S)\*/g, '<em>$1</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
}
// Tablas Markdown: | a | b | + fila separadora |---|:--:|
function packTableCells(line) {
 let t = line.trim();
 if (t.startsWith('|')) t = t.slice(1);
 if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
 return t.split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim());
}
const PACK_TBL_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
function packTableHtml(rows, aligns, imgs) {
 const al = i => (aligns[i] ? ` style="text-align:${aligns[i]}"` : '');
 const tr = (cells, tag) => `<tr>${cells.map((c, i) => `<${tag}${al(i)}>${packInline(c, imgs)}</${tag}>`).join('')}</tr>`;
 return `<div class="nt-table"><table>${tr(rows[0], 'td')}${rows.slice(1).map(r => tr(r, 'td')).join('')}</table></div>`;
}
function packNoteToHtml(text, isMd, imgs, order) {
 const lines = String(text).replace(/\r/g, '').split('\n');
 const out = [], toc = [];
 let para = [], list = null, code = null, n = 0;
 const flushP = () => { if (para.length) { out.push(`<p>${para.map(l => packInline(l, imgs)).join('<br>')}</p>`); para = []; } };
 const flushL = () => { if (list) { out.push(`<ul>${list.map(i => `<li class="nt-l1">${packInline(i, imgs)}</li>`).join('')}</ul>`); list = null; } };
 for (let li = 0; li < lines.length; li++) {
  const line = lines[li];
  if (code !== null) {
   if (/^```/.test(line)) { out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`); code = null; } else code.push(line);
   continue;
  }
  if (isMd && /^```/.test(line)) { flushP(); flushL(); code = []; continue; }
  if (isMd && line.includes('|') && li + 1 < lines.length && PACK_TBL_SEP.test(lines[li + 1]) && lines[li + 1].includes('-')) {
   const head = packTableCells(line);
   const aligns = packTableCells(lines[li + 1]).map(c => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : /^:-/.test(c) ? 'left' : ''));
   const rows = [head];
   li += 2;
   while (li < lines.length && lines[li].trim() && lines[li].includes('|')) { const r = packTableCells(lines[li]); while (r.length < head.length) r.push(''); rows.push(r.slice(0, head.length)); li++; }
   li--;
   flushP(); flushL();
   out.push(packTableHtml(rows, aligns, imgs));
   continue;
  }
  const hm = isMd && /^(#{1,4})\s+(.+)$/.exec(line);
  if (hm) {
   flushP(); flushL();
   const lvl = hm[1].length, id = `nt-hp${order}-${n++}`;
   toc.push({ lvl, text: hm[2].trim(), id });
   out.push(`<h${lvl + 1} id="${id}">${packInline(hm[2].trim(), imgs)}</h${lvl + 1}>`);
   continue;
  }
  const lm = isMd && /^\s*[-*+]\s+(.+)$/.exec(line);
  if (lm) { flushP(); (list = list || []).push(lm[1]); continue; }
  if (!line.trim()) { flushP(); flushL(); continue; }
  flushL(); para.push(line);
 }
 if (code !== null) out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
 flushP(); flushL();
 return { html: out.join('\n'), toc };
}

// glossary.json: lista (o {glossary:[...]}) de {term, def|definition, exp, block, parent}
function packNormGlossary(raw) {
 const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.glossary) ? raw.glossary : (raw && Array.isArray(raw.terms) ? raw.terms : []));
 const s = (v, n) => (typeof v === 'string' || typeof v === 'number') ? String(v).trim().slice(0, n) : '';
 const out = [];
 list.slice(0, 3000).forEach(e => {
  if (!e || typeof e !== 'object') return;
  const term = s(e.term || e.termino || e.término, 160);
  const def = s(e.def || e.definition || e.definicion || e.definición || e.desc, 2000);
  if (!term || !def) return;
  const r = { term, exp: s(e.exp || e.expansion || e.expansión, 200), def, block: s(e.block || e.bloque || e.cat, 60) || 'General' };
  const parent = s(e.parent || e.padre, 160);
  if (parent) r.parent = parent;
  out.push(r);
 });
 return out;
}

// ---------- importación ----------
async function packImportZip(file) {
 if (typeof JSZip === 'undefined') throw new Error('Falta JSZip (js/jszip.min.js).');
 if (file.size > PACK_MAX_ZIP_BYTES) throw new Error('El paquete supera los 60 MB.');
 let zip;
 try { zip = await JSZip.loadAsync(file); } catch (e) { throw new Error('No es un .zip válido.'); }
 const { root, manifestPath, names } = packFindRoot(zip);
 const manifest = await packReadJson(zip, root, manifestPath.slice(root.length), 'manifest.json');
 const sid = packValidateManifest(manifest);

 // Preguntas: lista o un objeto como data/*.json (questions, moduleNames, cheatSheet…)
 const qRaw = await packReadJson(zip, root, manifest.questions, 'El archivo de preguntas');
 const src = Array.isArray(qRaw) ? { questions: qRaw } : Object.assign({}, qRaw);
 // Inglés en archivo aparte (opcional): manifest.questionsEn o questions_en.json / questions.en.json en la raíz.
 // Lista (o {questions}) con el mismo "id" que la pregunta en español; activa el botón ES/EN junto a «Pista».
 let enRaw = null;
 if (manifest.questionsEn) enRaw = await packReadJson(zip, root, manifest.questionsEn, 'El archivo de preguntas en inglés');
 else { const ef = ['questions_en.json', 'questions.en.json', 'preguntas_en.json'].find(n => zip.file(root + n)); if (ef) enRaw = await packReadJson(zip, root, ef, 'El archivo de preguntas en inglés'); }
 if (enRaw && Array.isArray(src.questions)) {
  const enList = Array.isArray(enRaw) ? enRaw : (Array.isArray(enRaw.questions) ? enRaw.questions : []);
  const byId = new Map(enList.filter(e => e && e.id !== undefined).map(e => [String(e.id), e]));
  src.questions = src.questions.map((q, i) => {
   const e = q && (byId.get(String(q.id)) || (byId.size ? null : enList[i]));
   if (!e) return q;
   const pick = (...ks) => { for (const k of ks) if (e[k] !== undefined && e[k] !== null && e[k] !== '') return e[k]; };
   const o = Object.assign({}, q);
   const set = (k, v) => { if (v !== undefined && o[k] === undefined) o[k] = v; };
   set('q_en', pick('q_en', 'q', 'question', 'enunciado'));
   set('opts_en', pick('opts_en', 'opts', 'options_en', 'options'));
   set('exp_en', pick('exp_en', 'exp', 'explanation'));
   set('hint_en', pick('hint_en', 'hint'));
   if (Array.isArray(q.pairs) && Array.isArray(e.pairs)) o.pairs = q.pairs.map((p, j) => { const ep = e.pairs[j] || {}; return Object.assign({}, p, { prompt_en: p.prompt_en || ep.prompt_en || ep.prompt, ans_en: p.ans_en || ep.ans_en || ep.ans }); });
   return o;
  });
 }
 if (manifest.cheatSheet) {
  const cs =await packReadJson(zip, root, manifest.cheatSheet, 'La chuleta');
  if (Array.isArray(cs)) src.cheatSheet = cs;
  else if (cs && typeof cs === 'object') { src.cheatSheet = cs.cheatSheet || []; if (cs.cheatSheetCategories) src.cheatSheetCategories = cs.cheatSheetCategories; }
 }
 if (manifest.topics) {
  const tp = await packReadJson(zip, root, manifest.topics, 'El archivo de temas');
  src.moduleNames = tp && tp.moduleNames ? tp.moduleNames : tp;
 }
 if (manifest.moduleNames) src.moduleNames = manifest.moduleNames;
 // Glosario: manifest.glossary o, si no, un glossary.json en la raíz del paquete
 let glossaryRaw = null;
 if (manifest.glossary) glossaryRaw = await packReadJson(zip, root, manifest.glossary, 'El glosario');
 else if (zip.file(root + 'glossary.json')) glossaryRaw = await packReadJson(zip, root, 'glossary.json', 'El glosario');
 src.shortName = manifest.name;
 src.fullName = manifest.fullName || src.fullName || manifest.name;
 if (manifest.icon) src.icon = manifest.icon;

 // Exhibits: archivos de imagen dentro de exhibits/
 const exhibitFiles = names.filter(n => n.startsWith(root + 'exhibits/') && PACK_IMG_MIME[packExt(n)]);
 const exhibitPaths = new Set(exhibitFiles.map(n => n.slice(root.length)));
 const exhibitOf = new Map(); // enunciado normalizado -> ruta del exhibit
 const norm = t => String(t || '').replace(/^\d+\.\s*/, '').trim();
 (src.questions || []).forEach(q => {
  if (!q || !q.exhibit) return;
  let p = packNormPath(q.exhibit);
  if (p && !p.startsWith('exhibits/')) p = 'exhibits/' + p;
  if (exhibitPaths.has(p)) exhibitOf.set(norm(q.q || q.question || q.pregunta || q.enunciado), p);
 });

 const { subject, skipped } = deckBuildSubject(src);
 subject.id = sid;
 subject.pack = true;
 subject.packVersion = String(manifest.version || '1');
 subject.sourceFiles = [file.name || 'paquete .zip'];
 if (glossaryRaw) {
  const gl = packNormGlossary(glossaryRaw);
  if (gl.length) subject.glossary = gl; // sustituye el glosario de la asignatura (se guarda en IndexedDB con el paquete)
 }
 // "Por qué no" en archivo aparte (mismo formato que data/wrong_why.json: {idPregunta: {opción: texto}})
 if (manifest.wrongWhy) {
  let ww = await packReadJson(zip, root, manifest.wrongWhy, 'El archivo de «por qué no»');
  const wk = ww && typeof ww[sid] === 'object' ? sid : (ww && typeof ww[manifest.subjectId] === 'object' ? manifest.subjectId : null);
  if (wk && !Array.isArray(ww[wk])) ww = ww[wk];
  subject.questions.forEach(q => { if (!q.whyNot && ww && ww[String(q.id)]) { const wn = seNormWhyNot(ww[String(q.id)]); if (wn) q.whyNot = wn; } });
 }
 subject.questions.forEach(q => { const p = exhibitOf.get(norm(q.q)); if (p) q.exhibit = packExhibitKey(sid, p); });

 // Leer binarios y apuntes antes de abrir la transacción (IndexedDB no admite esperas externas)
 const files = [];
 for (const n of exhibitFiles) {
  const data = await zip.file(n).async('arraybuffer');
  if (data.byteLength > PACK_MAX_FILE_BYTES) continue;
  const path = n.slice(root.length);
  files.push({ key: `${sid}|${path}`, subjectId: sid, kind: 'exhibit', path, mime: PACK_IMG_MIME[packExt(n)], data });
 }
 const noteFiles = names.filter(n => n.startsWith(root + 'notes/') && /\.(md|markdown|txt)$/i.test(n)).sort();
 for (const n of noteFiles) {
  const text = await zip.file(n).async('string');
  if (text.length > PACK_MAX_FILE_BYTES) continue;
  const path = n.slice(root.length);
  files.push({ key: `${sid}|${path}`, subjectId: sid, kind: 'note', path, text });
 }

 await packDeleteFromDb(sid);
 await packDbRun(['subjects', 'files'], 'readwrite', tx => {
  tx.objectStore('subjects').put({ subjectId: sid, manifest, subject, importedAt: Date.now() });
  const st = tx.objectStore('files');
  files.forEach(f => st.put(f));
 });

 // Copia ligera en localStorage para registrar la asignatura de forma síncrona al arrancar
 // (storage.js descarta el progreso de asignaturas que no estén en SUBJECTS_DB al cargar).
 if (!subject.base) { // las integradas ya existen al arrancar: no necesitan la copia
  const all = sbLoadAll();
  all[sid] = subject;
  try { localStorage.setItem(SB_STORE_KEY, JSON.stringify(all)); } catch (e) { /* se restaurará desde IndexedDB */ }
 }
 packForgetSeeded(sid);
 await packRemoveSeededNotes(sid);
 packInstall(sid, subject);
 await packResolveExhibits(sid);
 return { subject, skipped, exhibits: files.filter(f => f.kind === 'exhibit').length, notes: noteFiles.length };
}

// ---------- exhibits: IndexedDB -> blob: URL -> EXHIBITS ----------
async function packResolveExhibits(sid) {
 const list = await packGetFiles(sid, 'exhibit');
 Object.keys(packBlobUrls).filter(k => k.startsWith(`pack:${sid}/`)).forEach(k => { URL.revokeObjectURL(packBlobUrls[k]); delete packBlobUrls[k]; delete EXHIBITS[k]; });
 list.forEach(f => {
  const k = packExhibitKey(sid, f.path);
  const url = URL.createObjectURL(new Blob([f.data], { type: f.mime }));
  packBlobUrls[k] = url;
  EXHIBITS[k] = `<img${f.mime === 'image/svg+xml' ? ' class="pack-svg"' : ''} src="${url}" alt="${escapeHtml(f.path.replace(/^exhibits\//, ''))}" style="max-width:100%;height:auto;display:block;margin:0 auto">`;
 });
 return list.length;
}

// ---------- apuntes: se copian a «Mis apuntes» (notes.js) la primera vez que se abren ----------
function packSeededGet() { try { return JSON.parse(localStorage.getItem(PACK_SEEDED_KEY) || '{}') || {}; } catch (e) { return {}; } }
function packForgetSeeded(sid) {
 const s = packSeededGet();
 Object.keys(s).forEach(k => { if (k.endsWith('|' + sid)) delete s[k]; });
 try { localStorage.setItem(PACK_SEEDED_KEY, JSON.stringify(s)); } catch (e) { /* nada */ }
}
async function packRemoveSeededNotes(sid) {
 try {
  await notesDbRun('readwrite', store => new Promise(res => {
   const req = store.openCursor();
   req.onsuccess = () => { const c = req.result; if (!c) { res(); return; } if (c.value.pack === sid) c.delete(); c.continue(); };
   req.onerror = () => res();
  }));
 } catch (e) { /* sin apuntes */ }
}
const packSeeding = {}; // owner -> promesa en curso (evita duplicar apuntes si notesLoad se llama dos veces)
function packSeedNotes(owner) {
 if (!packSeeding[owner]) packSeeding[owner] = packSeedNotesNow(owner).finally(() => { delete packSeeding[owner]; });
 return packSeeding[owner];
}
async function packSeedNotesNow(owner) {
 const sid = owner.slice(owner.indexOf('|') + 1);
 const subj = SUBJECTS_DB[sid];
 if (!subj || !subj.pack) return;
 if (packSeededGet()[owner]) return;
 const all = await packGetFiles(sid);
 const notes = all.filter(f => f.kind === 'note');
 const imgs = {};
 for (const f of all) {
  if (f.kind !== 'exhibit' || f.data.byteLength > PACK_MAX_NOTE_IMG_BYTES) continue;
  imgs[f.path] = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(new Blob([f.data], { type: f.mime })); });
 }
 const now = Date.now();
 const nMods = subj.maxAllModule || 1;
 const docs = notes.map((f, i) => {
  const base = f.path.replace(/^notes\//, '').replace(/\.[^.]+$/, '');
  const mm = /^(\d+)/.exec(base);
  const mod = mm ? Math.min(Math.max(parseInt(mm[1], 10), 0), nMods) : 0;
  const isMd = !/\.txt$/i.test(f.path);
  const h1 = isMd && /^#\s+(.+)$/m.exec(f.text);
  const title = (h1 ? h1[1] : base.replace(/^\d+[\s._-]*/, '').replace(/[_-]+/g, ' ')).trim().slice(0, 120) || base;
  const { html, toc } = packNoteToHtml(f.text, isMd, imgs, i);
  return { id: `nt_pk_${now}_${i}_${Math.random().toString(36).slice(2, 7)}`, owner, pack: sid, fileName: f.path.replace(/^notes\//, ''), addedAt: now, title, module: mod, order: i, html, toc };
 });
 if (docs.length) await notesDbRun('readwrite', store => { docs.forEach(d => store.put(d)); });
 const seeded = packSeededGet();
 seeded[owner] = subj.packVersion || '1';
 try { localStorage.setItem(PACK_SEEDED_KEY, JSON.stringify(seeded)); } catch (e) { /* nada */ }
}

// ---------- UI ----------
async function importSubjectPack(event) {
 const input = event.target;
 const file = input.files && input.files[0];
 input.value = '';
 if (!file) return;
 if (!/\.zip$/i.test(file.name || '') && !/zip/.test(file.type || '')) { showToast('⚠️ Elige un paquete .zip.', 5000); return; }
 showToast('📦 Importando paquete…', 3000);
 try {
  const r = await packImportZip(file);
  // Progreso que ya había en la asignatura base equivalente (aso, cyberops_es, redes) -> este paquete
  const migrated = typeof migrateBaseProgressToPack === 'function' ? migrateBaseProgressToPack(r.subject.id) : 0;
  sbSyncSelects();
  if (typeof renderCustomHeaderDropdowns === 'function') renderCustomHeaderDropdowns();
  if (typeof toggleAppSettingsModal === 'function') toggleAppSettingsModal(false);
  if (typeof appHomeView !== 'undefined') appHomeView = 'subject';
  switchSubject(r.subject.id);
  if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
  showToast(`📦 «${r.subject.shortName}» importada: ${r.subject.questions.length} preguntas` +
   (r.exhibits ? ` · ${r.exhibits} imágenes` : '') + (r.notes ? ` · ${r.notes} apuntes` : '') +
   (r.skipped ? ` (${r.skipped} preguntas descartadas por formato)` : '') +
   (migrated ? ` · progreso anterior traspasado` : ''), 6000);
 } catch (e) {
  showToast('✕ ' + (e && e.message ? e.message : 'No pude importar el paquete'), 7000);
 }
}

// ---------- arranque ----------
async function packBoot() {
 let rows;
 try { rows = await packGetAllSubjects(); } catch (e) { return; }
 let added = false, legacy = 0;
 for (const r of rows || []) {
  // Paquetes antiguos importados con un id base (aso, redes, sad): ya no pisan la asignatura de prueba.
  // Se retiran para que vuelva la de prueba; el contenido sigue en el paquete *_privado equivalente.
  if (NODO_BASE_SUBJECTS.includes(r.subjectId)) {
   try { await packDeleteFromDb(r.subjectId); packForgetSeeded(r.subjectId); await packRemoveSeededNotes(r.subjectId); legacy++; } catch (e) { /* se reintenta al abrir */ }
   continue;
  }
  const cur = SUBJECTS_DB[r.subjectId];
  const okRow = r.subject && Array.isArray(r.subject.questions) && r.subject.questions.length;
  if (okRow && !cur) { packInstall(r.subjectId, r.subject); added = true; }
  if (SUBJECTS_DB[r.subjectId] && SUBJECTS_DB[r.subjectId].pack) { try { await packResolveExhibits(r.subjectId); } catch (e) { /* sin imágenes */ } }
 }
 if (legacy && typeof showToast === 'function') showToast('Las asignaturas de prueba vuelven a ser las de Nodo; tus paquetes importados siguen aparte (*_privado).', 6000);
 // Progreso guardado en aso / cyberops_es / redes cuando ya había paquete *_privado (respaldos importados antes): se traspasa
 let migrated = 0;
 if (typeof migrateBaseProgressToPack === 'function') Object.values(NODO_PACK_PRIVATE_IDS).forEach(p => { try { migrated += migrateBaseProgressToPack(p); } catch (e) { /* nada */ } });
 if (migrated) {
  added = true;
  if (typeof refreshAfterProgressImport === 'function') refreshAfterProgressImport();
  if (typeof showToast === 'function') showToast('✓ Tu progreso de las asignaturas de prueba se ha traspasado a tus paquetes importados', 6000);
 }
 if (added) {
  sbSyncSelects();
  if (typeof renderCustomHeaderDropdowns === 'function') renderCustomHeaderDropdowns();
  if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 }
 // Si la pregunta visible tenía un exhibit aún sin resolver, repintar
 try { const cfg = getCurrentSubjectConfig(); if (cfg && cfg.pack && typeof renderAll === 'function') renderAll(); } catch (e) { /* nada */ }
}

// Envolturas: sembrar apuntes del paquete al abrir «Mis apuntes» y limpiar IndexedDB al borrar
if (typeof notesLoad === 'function') {
 const _packNotesLoad = notesLoad;
 notesLoad = async function (force) {
  try { const owner = notesOwner(); const s = SUBJECTS_DB[owner.slice(owner.indexOf('|') + 1)]; if (s && s.pack && !packSeededGet()[owner]) { await packSeedNotes(owner); force = true; } } catch (e) { /* no crítico */ }
  return _packNotesLoad(force);
 };
}
if (typeof sbDeleteSubject === 'function') {
 const _packDelete = sbDeleteSubject;
 sbDeleteSubject = async function (sid) {
  const wasPack = !!(SUBJECTS_DB[sid] && SUBJECTS_DB[sid].pack);
  if (wasPack && NODO_BASE_SUBJECTS.includes(sid)) return packRestoreBase(sid);
  await _packDelete(sid);
  if (wasPack && !SUBJECTS_DB[sid]) {
   try { await packDeleteFromDb(sid); } catch (e) { /* nada */ }
   packForgetSeeded(sid);
   Object.keys(packBlobUrls).filter(k => k.startsWith(`pack:${sid}/`)).forEach(k => { URL.revokeObjectURL(packBlobUrls[k]); delete packBlobUrls[k]; delete EXHIBITS[k]; });
  }
 };
 window.sbDeleteSubject = sbDeleteSubject;
}

Object.assign(window, { importSubjectPack, packImportZip, packResolveExhibits });
// nodoPacksReady: se resuelve cuando los paquetes de IndexedDB ya están en SUBJECTS_DB (lo esperan los importadores de progreso)
window.nodoPacksReady = new Promise(resolve => {
 const run = () => { packBoot().then(resolve, resolve); };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
});
