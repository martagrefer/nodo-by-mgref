// ============================================================================
// BUSCADOR GLOBAL: chuletas, glosario, apuntes y preguntas de la asignatura
// (no confundir con la barra «Filtrar preguntas de esta tanda» de Práctica)
// ============================================================================
let gsState = { q: '', open: {} };
const GS_PER_SECTION = 6;

function gsNorm(s) { return (typeof sbNorm === 'function' ? sbNorm(String(s || '')) : String(s || '').toLowerCase()); }
function gsPlain(html) { return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim(); }

function gsEnsureModal() {
 if (document.getElementById('gs-modal')) return;
 const m = document.createElement('div');
 m.id = 'gs-modal';
 m.setAttribute('role', 'dialog');
 m.setAttribute('aria-modal', 'true');
 m.className = 'fixed inset-0 z-[60] hidden items-start justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto';
 m.innerHTML = `
  <div class="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl mt-2 sm:mt-8">
   <div class="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
    <div class="relative flex-1">
     <svg class="w-4 h-4 text-slate-400 absolute left-3 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
     <input id="gs-q" type="search" autocomplete="off" placeholder="Buscar en chuletas, glosario, apuntes y preguntas…" aria-label="Buscador global" oninput="gsState.q=this.value; gsState.open={}; gsRender();" class="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500">
    </div>
    <button type="button" onclick="closeGlobalSearch()" class="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition">Cerrar</button>
   </div>
   <div id="gs-body" class="p-3 sm:p-4 space-y-4"></div>
  </div>`;
 m.addEventListener('click', e => { if (e.target === m) closeGlobalSearch(); });
 document.body.appendChild(m);
}

function isGlobalSearchOpen() { const m = document.getElementById('gs-modal'); return !!(m && !m.classList.contains('hidden')); }

function openGlobalSearch(prefill) {
 gsEnsureModal();
 if (typeof closeAllHeaderDropdowns === 'function') { try { closeAllHeaderDropdowns(); } catch (e) {} }
 gsState = { q: prefill ? String(prefill) : '', open: {} };
 const m = document.getElementById('gs-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
 const inp = document.getElementById('gs-q');
 inp.value = gsState.q;
 gsRender();
 setTimeout(() => { inp.focus(); inp.select(); }, 50);
 // Los apuntes viven en IndexedDB: se cargan al abrir y se repinta
 if (typeof notesLoad === 'function') notesLoad().then(() => { if (isGlobalSearchOpen()) gsRender(); }).catch(() => {});
}

function closeGlobalSearch() {
 const m = document.getElementById('gs-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
}

function gsTerms() { return gsNorm(gsState.q).split(/\s+/).filter(Boolean); }
function gsMatch(text, terms) { const t = gsNorm(text); return terms.every(w => t.includes(w)); }
function gsSnippet(text, terms, len) {
 const plain = gsPlain(text);
 const n = gsNorm(plain);
 let i = -1;
 for (const w of terms) { i = n.indexOf(w); if (i >= 0) break; }
 const start = Math.max(0, i - 40);
 const s = plain.slice(start, start + len);
 return (start > 0 ? '…' : '') + s + (start + len < plain.length ? '…' : '');
}
function gsHi(text, terms) {
 let out = escapeHtml(text);
 terms.forEach(w => {
  if (w.length < 2) return;
  const re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
  out = out.replace(re, '<mark class="bg-amber-300/60 dark:bg-amber-400/30 text-inherit rounded px-0.5">$1</mark>');
 });
 return out;
}

function gsCollect(terms) {
 const cfg = getCurrentSubjectConfig();
 const res = { chuletas: [], glosario: [], apuntes: [], preguntas: [] };

 let items = [];
 try {
  items = [...getCustomCheatSheets(), ...(cfg.cheatSheet || []), ...(typeof csAutoList === 'function' ? csAutoList() : [])];
 } catch (e) {}
 items.forEach(it => {
  if (!it || !it.term) return;
  if (gsMatch(`${it.term} ${it.mod || ''} ${it.desc || ''}`, terms)) {
   res.chuletas.push({ title: it.term, sub: it.mod || '', text: it.desc || '', term: it.term });
  }
 });

 try {
  if (typeof glAll === 'function') glAll().forEach(e => {
   if (gsMatch(`${e.term} ${e.def || ''} ${e.exp || ''} ${e.parent || ''}`, terms)) {
    res.glosario.push({ title: e.term, sub: e.parent || '', text: e.def || e.exp || '', term: e.term });
   }
  });
 } catch (e) {}

 try {
  if (typeof notesDocs !== 'undefined' && Array.isArray(notesDocs)) notesDocs.forEach(d => {
   const name = d.title || d.fileName || d.name || 'Apunte';
   const modLbl = d.module ? `Tema ${d.module}` : '';
   // Se trocea el HTML por secciones (cada <hN id="nt-h…">) para saltar a la que contiene el término
   const parts = String(d.html || '').split(/(?=<h[1-6] id="nt-h)/);
   let found = 0;
   for (const part of parts) {
    const m = part.match(/^<h[1-6] id="(nt-h[^"]+)"[^>]*>([\s\S]*?)<\/h[1-6]>/);
    const hid = m ? m[1] : '';
    const head = m ? gsPlain(m[2]) : '';
    const plain = gsPlain(part);
    if (!gsMatch(plain, terms)) continue;
    res.apuntes.push({ title: name, sec: head, sub: [modLbl, head].filter(Boolean).join(' · '), text: plain, id: d.id, hid });
    if (++found >= 5) break;
   }
   if (!found && gsMatch(name, terms)) res.apuntes.push({ title: name, sec: '', sub: modLbl, text: '', id: d.id, hid: '' });
  });
 } catch (e) {}

 const maxMod = (getSubjProfile().studiedMaxModule || cfg.defaultMaxModule);
 (cfg.questions || []).forEach(q => {
  const hay = [q.id, q.topic, q.q, (q.opts || []).join(' '), (q.pairs || []).map(p => `${p.prompt} ${p.ans}`).join(' '), q.exp].join(' ');
  if (gsMatch(hay, terms)) {
   res.preguntas.push({ title: `Nº ${q.id}${q.module ? ' · ' + (cfg.moduleNames[q.module] || 'Tema ' + q.module) : ''}`, sub: q.module > maxMod ? 'Fuera de lo estudiado' : '', text: q.q, id: q.id });
  }
 });
 return res;
}

function gsRender() {
 const body = document.getElementById('gs-body');
 if (!body) return;
 const terms = gsTerms();
 if (!terms.length) {
  body.innerHTML = `<div class="text-center text-sm text-slate-500 dark:text-slate-400 py-8">Escribe una palabra, sigla, comando o número de pregunta.<br><span class="text-xs">Busca a la vez en chuletas, glosario, apuntes y preguntas de esta asignatura.</span></div>`;
  return;
 }
 const res = gsCollect(terms);
 const sections = [
  ['chuletas', '📖 Chuletas', 'chuleta'],
  ['glosario', '🔤 Glosario', 'glosario'],
  ['apuntes', '📄 Apuntes', 'apunte'],
  ['preguntas', '❓ Preguntas', 'pregunta']
 ];
 const total = sections.reduce((n, s) => n + res[s[0]].length, 0);
 if (!total) {
  body.innerHTML = `<div class="text-center text-sm text-slate-500 dark:text-slate-400 py-8">No hay resultados para «${escapeHtml(gsState.q)}» en esta asignatura.</div>`;
  return;
 }
 body.innerHTML = sections.filter(s => res[s[0]].length).map(([key, label, kind]) => {
  const list = res[key];
  const shown = gsState.open[key] ? list : list.slice(0, GS_PER_SECTION);
  const rows = shown.map((r, i) => `
   <button type="button" onclick="gsGo('${kind}', ${key === 'preguntas' ? JSON.stringify(r.id).replace(/"/g, '&quot;') : i}, '${key}')" class="w-full text-left p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 transition">
    <div class="flex items-baseline justify-between gap-2"><span class="text-sm font-bold">${gsHi(r.title, terms)}</span>${r.sub ? `<span class="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">${escapeHtml(r.sub)}</span>` : ''}</div>
    ${r.text ? `<div class="text-xs text-slate-600 dark:text-slate-300 mt-0.5">${gsHi(gsSnippet(r.text, terms, 140), terms)}</div>` : ''}
   </button>`).join('');
  const more = list.length > shown.length
   ? `<button type="button" onclick="gsState.open['${key}']=true; gsRender();" class="w-full py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">Mostrar ${list.length - shown.length} más</button>` : '';
  return `<section class="space-y-1.5"><h3 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">${label} <span class="font-mono">(${list.length})</span></h3>${rows}${more}</section>`;
 }).join('');
 // los resultados de chuletas/glosario se identifican por posición en la lista completa
 gsLast = res;
}
let gsLast = null;

function gsGo(kind, ref, key) {
 const res = gsLast || { chuletas: [], glosario: [], apuntes: [], preguntas: [] };
 const q = gsState.q;
 if (kind === 'chuleta' || kind === 'glosario') {
  const item = (res[key] || [])[ref];
  const term = item ? item.term : q;
  closeGlobalSearch();
  if (kind === 'chuleta') {
   cheatSheetCategory = 'all';
   toggleCheatSheetModal(true);
   const inp = document.getElementById('cheatsheet-search');
   if (inp) inp.value = term;
   renderCheatSheetCategoryTabs();
   renderCheatSheetList();
  } else {
   openGlossary();
   const inp = document.getElementById('gl-q');
   if (inp) inp.value = term;
   glState.q = term;
   glRenderList();
  }
  return;
 }
 if (kind === 'apunte') {
  closeGlobalSearch();
  Promise.resolve(toggleNotesModal(true)).then(() => {
   const item = (res.apuntes || [])[ref];
   if (!item) return;
   notesSelectedId = item.id;
   notesRender();
   if (typeof notesFocusHit === 'function') notesFocusHit(item.hid, gsTerms());
  });
  return;
 }
 if (kind === 'pregunta') {
  closeGlobalSearch();
  const st = getState();
  if (typeof isAppHomeOpen === 'function' && isAppHomeOpen() && typeof hideAppHome === 'function') { try { hideAppHome(); } catch (e) {} }
  if (st.sessionIds.includes(ref)) {
   resetFilters();
   const idx = st.filteredIds.indexOf(ref);
   if (idx >= 0) { st.currentIndex = idx; saveState(); renderAll(); }
   return;
  }
  // Fuera de la tanda actual: se abre una tanda de práctica con solo esa pregunta
  stopTimer();
  st.mode = 'practice';
  st.sessionLabel = `Pregunta ${ref} (desde el buscador)`;
  st.sessionStartedAt = Date.now();
  st.sessionSavedToHistory = false;
  st.historyEntryId = null;
  st.examSubmitted = false;
  st.practiceCompleted = false;
  st.resultsCardDismissed = false;
  st.sessionIds = [ref];
  st.filteredIds = [ref];
  st.currentIndex = 0;
  delete st.answers[ref];
  delete st.checked[ref];
  if (typeof resetSessionExtras === 'function') resetSessionExtras(st);
  document.getElementById('filter-module').value = 'all';
  document.getElementById('filter-type').value = 'all';
  document.getElementById('filter-history').value = 'all';
  document.getElementById('search-input').value = '';
  document.getElementById('exam-results-card').classList.add('hidden');
  saveState();
  renderAll();
 }
}
