// ---------------------------------------------------------------------------
// Banco de preguntas: mapa de TODAS las preguntas de la asignatura (no solo la sesión),
// coloreadas por su último resultado, con filtros, buscador y «Practicar las N».
// ---------------------------------------------------------------------------
let bankFilter = 'all';
let bankQuery = '';
let bankSearchOpen = false;

function bankStatusOf(q, sp) {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 if (!s || !s.attempts) return 'unseen';
 if (s.lastResult === 'correct') return 'correct';
 if (s.lastResult === 'partial') return 'partial';
 return 'wrong';
}

function bankItems() {
 const sp = getSubjProfile();
 const qn = bankQuery.trim().toLowerCase();
 return getActiveBankQuestions().map(q => {
  const status = bankStatusOf(q, sp);
  const trap = !!(sp.trapQuestions && sp.trapQuestions[q.id]);
  return { q, status, trap };
 }).filter(x => {
  if (bankFilter === 'fails' && !(x.status === 'wrong' || x.status === 'partial')) return false;
  if (bankFilter === 'unseen' && x.status !== 'unseen') return false;
  if (bankFilter === 'correct' && x.status !== 'correct') return false;
  if (bankFilter === 'trap' && !x.trap) return false;
  if (qn) {
   const hay = [x.q.id, x.q.topic, x.q.q, (x.q.opts || []).join(' ')].join(' ').toLowerCase();
   if (!hay.includes(qn)) return false;
  }
  return true;
 });
}

function toggleBankModal(show) {
 let m = document.getElementById('bank-modal');
 if (!show) { if (m) { m.classList.add('hidden'); m.classList.remove('flex'); } return; }
 if (!m) {
  m = document.createElement('div');
  m.id = 'bank-modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4';
  document.body.appendChild(m);
 }
 bankFilter = 'all'; bankQuery = ''; bankSearchOpen = false;
 renderBank();
 m.classList.remove('hidden');
 m.classList.add('flex');
}

function bankSetFilter(f) { bankFilter = f; renderBank(); }
function bankToggleSearch() { bankSearchOpen = !bankSearchOpen; if (!bankSearchOpen) bankQuery = ''; renderBank(); if (bankSearchOpen) { const i = document.getElementById('bank-q'); if (i) i.focus(); } }
function bankSetQuery(v) { bankQuery = v; renderBank(true); }

function bankOpenQuestion(id) {
 toggleBankModal(false);
 const st = getState();
 const idx = st.filteredIds ? st.filteredIds.indexOf(id) : -1;
 if (idx >= 0 && st.mode !== 'exam') { hideAppHome(); renderAll(); jumpToFilteredIndex(idx); return; }
 hideAppHome();
 startReviewSession([id], `Pregunta #${id}`);
}

function bankPracticeFiltered() {
 const ids = bankItems().map(x => x.q.id);
 if (!ids.length) { showToast('No hay preguntas con este filtro.'); return; }
 toggleBankModal(false);
 hideAppHome();
 startReviewSession(ids, `Banco · ${ids.length} preg.`);
}

function bankEdit() {
 toggleBankModal(false);
 openSubjectEditor(getCurrentSubjectConfig().id);
}

function renderBank(keepFocus) {
 const m = document.getElementById('bank-modal');
 if (!m) return;
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const all = getActiveBankQuestions();
 const cnt = { all: all.length, fails: 0, unseen: 0, correct: 0, trap: 0 };
 all.forEach(q => {
  const s = bankStatusOf(q, sp);
  if (s === 'wrong' || s === 'partial') cnt.fails++;
  if (s === 'unseen') cnt.unseen++;
  if (s === 'correct') cnt.correct++;
  if (sp.trapQuestions && sp.trapQuestions[q.id]) cnt.trap++;
 });
 const items = bankItems();
 const chip = (f, label, n) => `<button type="button" class="bank-chip ${bankFilter === f ? 'is-on' : ''}" onclick="bankSetFilter('${f}')">${label}${n === null ? '' : ' ' + n}</button>`;
 const byMod = {};
 items.forEach(x => { (byMod[x.q.module || 0] = byMod[x.q.module || 0] || []).push(x); });
 const mods = Object.keys(byMod).map(Number).sort((a, b) => a - b);
 const cls = { correct: 'is-ok', partial: 'is-part', wrong: 'is-bad', unseen: '' };
 const sections = mods.map(mod => `<div class="bank-sec"><div class="bank-sec-h"><span>${escapeHtml(cfg.moduleNames[mod] || 'General')}</span><span>${byMod[mod].length} preg.</span></div><div class="bank-grid">${byMod[mod].map(x => `<button type="button" class="bank-q ${cls[x.status]}" onclick="bankOpenQuestion(${x.q.id})" title="Pregunta #${x.q.id}${x.trap ? ' · trampa' : ''}">${x.q.id}${x.trap ? '<i aria-hidden="true">!</i>' : ''}</button>`).join('')}</div></div>`).join('');
 const nFails = items.filter(x => x.status === 'wrong' || x.status === 'partial').length;
 const ctaLabel = bankFilter === 'fails' ? `Practicar las ${items.length} falladas` : (bankFilter === 'all' && !bankQuery ? `Practicar las ${items.length} preguntas` : `Practicar estas ${items.length}`);
 m.innerHTML = `<div class="bank-box">
  <div class="bank-head"><div><h3>Banco de preguntas</h3><div class="bank-legend"><span class="is-ok">■ Correcta</span><span class="is-part">■ Parcial</span><span class="is-bad">■ Fallada</span><span>■ Sin ver</span></div></div>
   <button type="button" aria-label="Cerrar" class="bank-x" onclick="toggleBankModal(false)">✕</button></div>
  <div class="bank-chips">${chip('all', 'Todas', cnt.all)}${chip('fails', 'Falladas', cnt.fails)}${chip('unseen', 'Sin ver', cnt.unseen)}${chip('correct', 'Dominadas', cnt.correct)}${chip('trap', 'Trampa', cnt.trap)}<button type="button" class="bank-chip ${bankSearchOpen ? 'is-on' : ''}" onclick="bankToggleSearch()">${ni('search')} Buscar</button></div>
  ${bankSearchOpen ? `<input id="bank-q" class="bank-search" type="search" placeholder="Buscar en las preguntas…" value="${escapeHtml(bankQuery)}" oninput="bankSetQuery(this.value)">` : ''}
  <div class="bank-bar"><span>Toca una pregunta para abrirla</span><button type="button" class="bank-edit" onclick="bankEdit()">Editar preguntas ›</button></div>
  <div class="bank-body">${sections || '<p class="bank-empty">No hay preguntas con este filtro.</p>'}</div>
  <div class="bank-foot"><button type="button" class="bank-cta" onclick="bankPracticeFiltered()" ${items.length ? '' : 'disabled'}>${ctaLabel} →</button></div>
 </div>`;
 if (keepFocus && bankSearchOpen) { const i = document.getElementById('bank-q'); if (i) { i.focus(); const l = i.value.length; i.setSelectionRange(l, l); } }
}
