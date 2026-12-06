// Revisión de glosario y chuletas: detecta entradas duplicadas o cortadas (generadas desde apuntes o importadas)
// y deja quitarlas con casillas, confirmación y «Deshacer». Nunca toca el banco original ni tus chuletas propias.
let crState = { items: [], undo: null, msg: '', mode: 'gl' };

function crDefOf(kind, it) { return kind === 'gl' ? glPlain(it.def || '') : String(it.desc || '').replace(/\s+/g, ' ').trim(); }

// Devuelve [{kind:'gl'|'cs', ref, term, text, reason:'dup'|'cut'|'short', why}]
function crScan() {
 const sp = getSubjProfile();
 const cfg = getCurrentSubjectConfig();
 const out = [];
 // Glosario: primero lo del banco (se respeta), luego lo añadido por ti, en orden
 const seenG = new Map();
 glBuiltin(cfg.id).forEach(e => { const k = glNorm(e.term); if (k && !seenG.has(k)) seenG.set(k, e); });
 glUserList().forEach(e => {
  const k = glNorm(e.term);
  const text = crDefOf('gl', e);
  if (k && seenG.has(k)) { const o = seenG.get(k); out.push({ kind: 'gl', ref: e, term: e.term, text, reason: 'dup', why: o.src === 'base' ? 'Ya está en el glosario original' : 'Repetida (ya hay otra igual)' }); return; }
  if (k) seenG.set(k, e);
  if (sbLooksCut(text)) out.push({ kind: 'gl', ref: e, term: e.term, text, reason: 'cut', why: 'Definición cortada a medias' });
  else if (text.length < 12) out.push({ kind: 'gl', ref: e, term: e.term, text, reason: 'short', why: 'Definición muy corta' });
 });
 // Chuletas: las tuyas y las originales cuentan como «ya existentes»; solo se proponen las de apuntes
 const seenC = new Map();
 (typeof getCustomCheatSheets === 'function' ? getCustomCheatSheets() : []).forEach(e => { const k = glNorm(e.term); if (k && !seenC.has(k)) seenC.set(k, 'tuyas'); });
 (cfg.cheatSheet || []).forEach(e => { const k = glNorm(e.term); if (k && !seenC.has(k)) seenC.set(k, 'original'); });
 csAutoList().forEach(e => {
  const k = glNorm(e.term);
  const text = crDefOf('cs', e);
  if (k && seenC.has(k)) { out.push({ kind: 'cs', ref: e, term: e.term, text, reason: 'dup', why: seenC.get(k) === 'apuntes' ? 'Repetida (ya hay otra igual de apuntes)' : `Ya existe en tus chuletas ${seenC.get(k)}` }); return; }
  if (k) seenC.set(k, 'apuntes');
  if (sbLooksCut(text)) out.push({ kind: 'cs', ref: e, term: e.term, text, reason: 'cut', why: 'Texto cortado a medias' });
  else if (text.length < 12) out.push({ kind: 'cs', ref: e, term: e.term, text, reason: 'short', why: 'Texto muy corto' });
 });
 return out;
}

function crEnsureModal() {
 if (document.getElementById('cr-modal')) return;
 const m = document.createElement('div');
 m.id = 'cr-modal';
 m.className = 'hidden';
 m.innerHTML = `
  <div class="nt-panel" role="dialog" aria-modal="true" aria-labelledby="cr-title">
   <div class="nt-head">
    <div><h3 id="cr-title">🧹 Revisar glosario y chuletas</h3><p>Entradas repetidas o cortadas que añadiste desde apuntes o importando. Marca las que quieras quitar.</p></div>
    <div class="nt-head-actions"><button type="button" class="nt-close" onclick="crClose()" aria-label="Cerrar">✕</button></div>
   </div>
   <div class="gl-list" id="cr-list"></div>
   <div class="gl-foot" id="cr-foot"></div>
  </div>`;
 document.body.appendChild(m);
}

function crSetTitle(h, p) { const t = document.getElementById('cr-title'); if (t) { t.textContent = h; t.nextElementSibling.textContent = p; } }
function crOpen() {
 crEnsureModal();
 crSetTitle('🧹 Revisar glosario y chuletas', 'Entradas repetidas o cortadas que añadiste desde apuntes o importando. Marca las que quieras quitar.');
 crState = { items: crScan().map(x => ({ ...x, on: x.reason !== 'short' })), undo: null, msg: '', mode: 'gl' };
 const m = document.getElementById('cr-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
 crRender();
}
function crClose() {
 const m = document.getElementById('cr-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
 crState.undo = null;
 if (typeof renderCheatSheetCategoryTabs === 'function' && document.getElementById('cheatsheet-list')) { try { renderCheatSheetCategoryTabs(); renderCheatSheetList(); } catch (e) {} }
 if (document.getElementById('gl-modal') && !document.getElementById('gl-modal').classList.contains('hidden')) glRender();
}

function crRender() {
 if (crState.mode === 'q') return crRenderQ();
 const list = document.getElementById('cr-list');
 const foot = document.getElementById('cr-foot');
 const items = crState.items;
 const sel = items.filter(i => i.on).length;
 const note = crState.msg ? `<div class="cr-msg">${escapeHtml(crState.msg)}${crState.undo ? ' <button type="button" class="nt-btn" onclick="crUndo()">↩️ Deshacer</button>' : ''}</div>` : '';
 if (!items.length) {
  list.innerHTML = note + `<div class="gl-empty">${crState.msg ? '' : '✅ No hay entradas repetidas ni cortadas. '}Solo se revisan las de apuntes o importadas; el material original y tus chuletas propias no se tocan.</div>`;
  foot.innerHTML = `<button type="button" class="nt-btn" onclick="crClose()">Cerrar</button>`;
  return;
 }
 const groups = [['gl', '🔤 Glosario'], ['cs', '📖 Chuletas de apuntes']];
 let html = note;
 groups.forEach(([kind, label]) => {
  const rows = items.map((it, i) => ({ it, i })).filter(r => r.it.kind === kind);
  if (!rows.length) return;
  html += `<div class="gl-block">${label} (${rows.length})</div>`;
  rows.forEach(({ it, i }) => {
   const tag = it.reason === 'dup' ? 'Repetida' : it.reason === 'cut' ? 'Cortada' : 'Muy corta';
   html += `<label class="gl-item cr-row"><input type="checkbox" ${it.on ? 'checked' : ''} onchange="crState.items[${i}].on=this.checked; crRender();" aria-label="Quitar ${escapeHtml(it.term)}">
    <span class="cr-body"><span class="gl-head"><span class="gl-term">${escapeHtml(it.term)}</span><span class="gl-tag ${it.reason === 'dup' ? 'is-src' : 'is-acr'}">${tag}</span></span>
    <span class="cr-why">${escapeHtml(it.why)}</span>
    <span class="gl-def">${escapeHtml(it.text.length > 220 ? it.text.slice(0, 220) + '…' : it.text)}</span></span></label>`;
  });
 });
 list.innerHTML = html;
 foot.innerHTML = `<button type="button" class="nt-btn" onclick="crSetAll(true)">Marcar todas</button><button type="button" class="nt-btn" onclick="crSetAll(false)">Desmarcar</button>
  <button type="button" class="nt-btn nt-btn-primary" ${sel ? '' : 'disabled'} onclick="crApply()">🗑️ Quitar ${sel} marcada${sel === 1 ? '' : 's'}</button>`;
}
function crSetAll(v) { crState.items.forEach(i => { i.on = v; }); crRender(); }

async function crApply() {
 if (crState.mode === 'q') return crApplyQ();
 const chosen = crState.items.filter(i => i.on);
 if (!chosen.length) return;
 const nG = chosen.filter(i => i.kind === 'gl').length, nC = chosen.length - nG;
 const parts = [nG ? `${nG} del glosario` : '', nC ? `${nC} chuleta${nC === 1 ? '' : 's'}` : ''].filter(Boolean).join(' y ');
 if (!(await showConfirmDialog({ title: `¿Quitar ${chosen.length} entradas?`, message: `Se quitarán ${parts}. Solo de esta asignatura y perfil; el material original no se toca. Podrás deshacerlo mientras no cierres esta ventana.`, confirmText: 'Quitar' }))) return;
 const sp = getSubjProfile();
 const snap = { glossary: (sp.glossary || []).slice(), auto: (sp.autoCheatSheet || []).slice() };
 const gone = new Set(chosen.map(i => i.ref));
 sp.glossary = glUserList().filter(e => !gone.has(e));
 sp.autoCheatSheet = csAutoList().filter(e => !gone.has(e));
 saveState();
 crState = { items: crScan().map(x => ({ ...x, on: x.reason !== 'short' })), undo: snap, msg: `✅ Quitadas ${chosen.length} entradas.` };
 crRender();
}
function crUndo() {
 if (crState.mode === 'q') return crUndoQ();
 const s = crState.undo;
 if (!s) return;
 const sp = getSubjProfile();
 sp.glossary = s.glossary; sp.autoCheatSheet = s.auto;
 saveState();
 crState = { items: crScan().map(x => ({ ...x, on: x.reason !== 'short' })), undo: null, msg: '↩️ Cambios deshechos.' };
 crRender();
}

// ---------- Preguntas: repetidas y cortadas en cualquier asignatura ----------
// Se proponen repetidas (se conserva la del banco original o, si no, la primera) y cortadas.
// Las que vienen del banco original salen sin marcar: solo se quitan si las marcas tú.
function crQuestionScan(s) {
 const out = [];
 const qs = (s && s.questions) || [];
 const key = q => {
  const t = sbNorm(seStripNum(q.q));
  return q.type === 'single' || !q.type ? t : t + '|' + sbNorm(String(q.exp || '')).slice(0, 120);
 };
 // Repetida = mismo enunciado, o muy parecida: mismas palabras clave en enunciado y respuesta correcta
 const toks = q => {
  const right = (q.opts || []).filter((_, i) => (q.ans || []).includes(i)).join(' ');
  return new Set(sbNorm(seStripNum(q.q) + ' ' + right).split(/\s+/).filter(w => w.length > 3));
 };
 const sets = qs.map(toks);
 const sim = (a, b) => { if (a.size < 5 || b.size < 5) return 0; let n = 0; a.forEach(w => { if (b.has(w)) n++; }); return n / (a.size + b.size - n); };
 const dupOf = new Map();
 const keeps = [];
 qs.forEach((q, i) => {
  const k = key(q);
  let hit = null;
  for (const j of keeps) {
   if (key(qs[j]) === k || sim(sets[i], sets[j]) >= 0.8) { hit = j; break; }
  }
  if (hit === null) { keeps.push(i); return; }
  // se conserva la del banco original; si no, la primera
  if (seOrigin(q) === 'orig' && seOrigin(qs[hit]) !== 'orig') { keeps[keeps.indexOf(hit)] = i; dupOf.set(qs[hit], q); }
  else dupOf.set(q, qs[hit]);
 });
 qs.forEach(q => {
  const origin = seOrigin(q);
  const text = seStripNum(q.q).replace(/\s+/g, ' ').trim();
  const base = { kind: 'q', ref: q, term: 'Q#' + q.id, text, origin, orig: origin === 'orig' };
  if (dupOf.has(q)) out.push({ ...base, reason: 'dup', why: `Igual o muy parecida a la Q#${dupOf.get(q).id}` });
  else if (sbQuestionLooksCut(q)) out.push({ ...base, reason: 'cut', why: 'Tiene una opción o explicación cortada a medias' });
 });
 return out;
}
function crQScanItems() {
 const s = seSubject();
 return crQuestionScan(s).map(x => ({ ...x, on: !x.orig }));
}
function crOpenQuestions() {
 crEnsureModal();
 crSetTitle('🧹 Revisar preguntas repetidas y cortadas', 'Repetidas y cortadas de cualquier origen. Las del banco original salen sin marcar: solo se quitan si las marcas tú.');
 crState = { items: crQScanItems(), undo: null, msg: '', mode: 'q' };
 const m = document.getElementById('cr-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
 crRender();
}
function crRenderQ() {
 const list = document.getElementById('cr-list'), foot = document.getElementById('cr-foot');
 const items = crState.items;
 const sel = items.filter(i => i.on).length;
 const note = crState.msg ? `<div class="cr-msg">${escapeHtml(crState.msg)}${crState.undo ? ' <button type="button" class="nt-btn" onclick="crUndo()">↩️ Deshacer</button>' : ''}</div>` : '';
 if (!items.length) {
  list.innerHTML = note + `<div class="gl-empty">${crState.msg ? '' : '✅ No hay preguntas repetidas ni cortadas. '}</div>`;
  foot.innerHTML = `<button type="button" class="nt-btn" onclick="crClose()">Cerrar</button>`;
  return;
 }
 const names = { orig: 'Banco original', ai: 'Importada con IA', notes: 'Generada desde apuntes' };
 const nDup = items.filter(i => i.reason === 'dup' && !i.orig).length, nCut = items.filter(i => i.reason === 'cut' && !i.orig).length;
 let html = note + `<div class="cr-quick"><button type="button" class="nt-btn" ${nDup ? '' : 'disabled'} onclick="crQuickQ('dup')">🧹 Quitar todas las duplicadas (${nDup})</button>
  <button type="button" class="nt-btn" ${nCut ? '' : 'disabled'} onclick="crQuickQ('cut')">🧹 Quitar todas las cortadas (${nCut})</button></div>
  <div class="cr-hint">O marca abajo las que quieras quitar. Las del banco original no entran en los botones de arriba.</div>
  <div class="gl-block">❓ Encontradas (${items.length})</div>`;
 items.forEach((it, i) => {
  const tag = it.reason === 'dup' ? 'Repetida' : 'Cortada';
  html += `<label class="gl-item cr-row"><input type="checkbox" ${it.on ? 'checked' : ''} onchange="crState.items[${i}].on=this.checked; crRender();" aria-label="Quitar ${it.term}">
   <span class="cr-body"><span class="gl-head"><span class="gl-term">${it.term}</span><span class="gl-tag ${it.reason === 'dup' ? 'is-src' : 'is-acr'}">${tag}</span><span class="gl-tag">${names[it.origin]}</span></span>
   <span class="cr-why">${escapeHtml(it.why)}</span>
   <span class="gl-def">${escapeHtml(it.text.length > 220 ? it.text.slice(0, 220) + '…' : it.text)}</span></span></label>`;
 });
 list.innerHTML = html;
 foot.innerHTML = `<button type="button" class="nt-btn" onclick="crSetAll(true)">Marcar todas</button><button type="button" class="nt-btn" onclick="crSetAll(false)">Desmarcar</button>
  <button type="button" class="nt-btn nt-btn-primary" ${sel ? '' : 'disabled'} onclick="crApply()">🗑️ Quitar ${sel} marcada${sel === 1 ? '' : 's'}</button>`;
}
function crQuickQ(reason) { crState.items.forEach(i => { i.on = i.reason === reason && !i.orig; }); crApplyQ(); }
function crSnapQ(s, ids) {
 const users = {};
 Object.entries(appStore.users || {}).forEach(([uid, u]) => {
  const sp = u.subjects && u.subjects[s.id];
  users[uid] = { sp: sp ? JSON.stringify({ questionStats: sp.questionStats, trapQuestions: sp.trapQuestions, questionNotes: sp.questionNotes }) : null, ss: u.sessions && u.sessions[s.id] ? JSON.stringify(u.sessions[s.id]) : null };
 });
 return { sid: s.id, questions: s.questions.slice(), users };
}
async function crApplyQ() {
 const s = seSubject();
 const chosen = crState.items.filter(i => i.on);
 if (!s || !chosen.length) return;
 if (chosen.length >= s.questions.length) { showToast('⚠️ La asignatura tiene que conservar al menos una pregunta.', 5000); return; }
 const nOrig = chosen.filter(i => i.orig).length;
 const ok = await showConfirmDialog({ title: `¿Quitar ${chosen.length} pregunta${chosen.length === 1 ? '' : 's'}?`,
  message: `Se quitan de la asignatura junto con su progreso, notas y marcas.${nOrig ? ` Incluye ${nOrig} del banco original que has marcado tú.` : ' El banco original no se toca.'} Podrás deshacerlo mientras no cierres esta ventana.`, confirmText: 'Quitar' });
 if (!ok) return;
 const ids = chosen.map(i => i.ref.id);
 const snap = crSnapQ(s, ids);
 const set = new Set(ids);
 s.questions = s.questions.filter(q => !set.has(q.id));
 seResetQuestionProgress(s.id, ids, true);
 if (!sePersist(s)) { s.questions = snap.questions; return; }
 ids.forEach(id => seSetMark(s.id, id, false));
 crState = { items: crQScanItems(), undo: snap, msg: `✅ Quitada${ids.length === 1 ? "" : "s"} ${ids.length} pregunta${ids.length === 1 ? "" : "s"}.`, mode: 'q' };
 crRender(); if (typeof seRender === 'function') seRender();
}
function crUndoQ() {
 const snap = crState.undo, s = seSubject();
 if (!snap || !s || s.id !== snap.sid) return;
 s.questions = snap.questions;
 Object.entries(snap.users).forEach(([uid, d]) => {
  const u = appStore.users[uid]; if (!u) return;
  if (d.sp) { u.subjects = u.subjects || {}; u.subjects[s.id] = Object.assign(u.subjects[s.id] || {}, JSON.parse(d.sp)); }
  if (d.ss) { u.sessions = u.sessions || {}; u.sessions[s.id] = JSON.parse(d.ss); }
 });
 sePersist(s);
 crState = { items: crQScanItems(), undo: null, msg: '↩️ Cambios deshechos.', mode: 'q' };
 crRender(); if (typeof seRender === 'function') seRender();
}
