// Revisión de glosario y chuletas: detecta entradas duplicadas o cortadas (generadas desde apuntes o importadas)
// y deja quitarlas con casillas, confirmación y «Deshacer». Nunca toca el banco original ni tus chuletas propias.
let crState = { items: [], undo: null, msg: '' };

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

function crOpen() {
 crEnsureModal();
 crState = { items: crScan().map(x => ({ ...x, on: x.reason !== 'short' })), undo: null, msg: '' };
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
 const s = crState.undo;
 if (!s) return;
 const sp = getSubjProfile();
 sp.glossary = s.glossary; sp.autoCheatSheet = s.auto;
 saveState();
 crState = { items: crScan().map(x => ({ ...x, on: x.reason !== 'short' })), undo: null, msg: '↩️ Cambios deshechos.' };
 crRender();
}
