// ---------------------------------------------------------------------------
// Editar una asignatura creada desde tus apuntes: nombre, icono, nombres de los
// módulos y sus preguntas (editar enunciado, opciones, respuesta correcta,
// explicación y pista, o eliminarlas). Se guarda en este dispositivo.
// ---------------------------------------------------------------------------
const SE_ICONS = SB_ICONS;
let seState = null; // { sid, view: 'main' | 'edit', qid, filterMod, search, name, icon, modNames, err }

function seSubject() { return seState && SUBJECTS_DB[seState.sid]; }
function seStripNum(t) { return String(t || '').replace(/^\d+\.\s*/, ''); }

function seEnsureModal() {
 if (document.getElementById('se-modal')) return;
 const m = document.createElement('div');
 m.id = 'se-modal';
 m.className = 'hidden';
 m.innerHTML = `
  <div class="nt-panel" role="dialog" aria-modal="true" aria-labelledby="se-title">
   <div class="nt-head">
    <div><h3 id="se-title">Ajustes de la asignatura</h3><p id="se-sub"></p></div>
    <div class="nt-head-actions"><button type="button" class="nt-close" onclick="closeSubjectEditor()" aria-label="Cerrar">✕</button></div>
   </div>
   <div class="se-body" id="se-body"></div>
  </div>`;
 document.body.appendChild(m);
}

function openSubjectEditor(sid, qid) {
 const s = SUBJECTS_DB[sid];
 if (!s) return;
 if (typeof sbEnsureStyles === 'function') sbEnsureStyles();
 seEnsureModal();
 const modNames = {};
 for (let n = 1; n <= s.maxAllModule; n++) modNames[n] = String((s.moduleNames || {})[n] || `Módulo ${n}`).replace(/^(?:Módulo|Tema)\s+\d+:\s*/, '');
 // Si hay preguntas marcadas «para editar», se abre directamente en ellas
 const hasMarks = seEditMarks(sid).some(id => s.questions.some(q => q.id === id));
 seState = { sid, view: qid ? 'edit' : 'main', qid: qid || null, filterMod: hasMarks ? 'marked' : 'all', filterOrigin: 'all', search: '', name: s.shortName, icon: s.icon || '📘', modNames, err: '' };
 seState.savedSnap = seSettingsSnap();
 const m = document.getElementById('se-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
 seRender();
 if (hasMarks && !qid) { const sec = document.getElementById('se-bank'); if (sec) sec.scrollIntoView({ block: 'start' }); }
}

// Al cerrar se guardan solos el nombre, el icono y los módulos que se hayan cambiado
// (antes se perdían si no se pulsaba «Guardar»). Si falta algo, se queda abierto con el aviso.
async function closeSubjectEditor() {
 if (seState && seState.view === 'edit' && seQuestionDirty() && !(await seConfirmDiscardQuestion())) return;
 if (seState && seSettingsDirty()) {
  if (!seSaveSettings()) {
   seState.view = 'main'; seState.qid = null; seState.qSnapFor = null; seRender();
   const b = document.getElementById('se-body'); if (b) b.scrollTop = 0;
   return;
  }
 }
 const m = document.getElementById('se-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
 seState = null;
 // Refresca el contador «para editar» del inicio y el botón de la pregunta
 const h = document.getElementById('app-home');
 if (h && !h.classList.contains('hidden') && typeof renderAppHome === 'function') { try { renderAppHome(); } catch (e) {} }
 seSyncEditMarkBtn();
}
function isSubjectEditorOpen() { const m = document.getElementById('se-modal'); return !!(m && !m.classList.contains('hidden')); }
// Atrás: de editar una pregunta vuelve a la lista; desde la lista cierra
// (force: «Cancelar» descarta sin preguntar; «Volver» y el botón Atrás avisan si hay cambios sin guardar)
async function seBack(force) {
 if (seState && seState.view === 'edit') {
  if (!force && seQuestionDirty() && !(await seConfirmDiscardQuestion())) return;
  seState.view = 'main'; seState.qid = null; seState.err = ''; seState.qSnapFor = null; seRender(); return;
 }
 closeSubjectEditor();
}
// Cambios pendientes en nombre, icono y nombres de módulos
function seSettingsSnap() {
 if (!seState) return '';
 return JSON.stringify({ name: String(seState.name || '').replace(/\s+/g, ' ').trim(), icon: seState.icon, mods: seState.modNames });
}
function seSettingsDirty() { return !!seState && seState.savedSnap !== undefined && seSettingsSnap() !== seState.savedSnap; }
function seSyncDirty() {
 const d = seSettingsDirty();
 document.querySelectorAll('#se-body .se-dirty').forEach(el => { el.hidden = !d; });
}
// Cambios pendientes en la pregunta que se está editando
function seQuestionDirty() {
 if (!seState || seState.view !== 'edit' || seState.qSnapFor !== seState.qid || !document.getElementById('se-q')) return false;
 return JSON.stringify(seCollectDraft()) !== seState.qSnap;
}
function seConfirmDiscardQuestion() {
 return showConfirmDialog({ title: '¿Salir sin guardar la pregunta?', message: 'Has cambiado esta pregunta y aún no la has guardado. Si sales, se pierden esos cambios.', confirmText: 'Salir sin guardar', cancelText: 'Seguir editando' });
}

// «Para editar»: marcas que se ponen al practicar o en el simulacro y que
// aparecen destacadas en el banco de preguntas del editor. Son de este dispositivo.
const SE_MARKS_KEY = 'nodo_edit_marks_v1';
function seLoadMarks() { try { return JSON.parse(localStorage.getItem(SE_MARKS_KEY) || '{}') || {}; } catch (e) { return {}; } }
function seEditMarks(sid) { const all = seLoadMarks(); return Array.isArray(all[sid]) ? all[sid].map(Number) : []; }
function seSetMark(sid, qid, on) {
 const all = seLoadMarks();
 const set = new Set(Array.isArray(all[sid]) ? all[sid].map(Number) : []);
 if (on) set.add(Number(qid)); else set.delete(Number(qid));
 if (set.size) all[sid] = Array.from(set).sort((a, b) => a - b); else delete all[sid];
 try { localStorage.setItem(SE_MARKS_KEY, JSON.stringify(all)); } catch (e) {}
}
function seIsMarked(sid, qid) { return seEditMarks(sid).includes(Number(qid)); }
function seSyncEditMarkBtn() {
 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const qid = st && Array.isArray(st.filteredIds) ? st.filteredIds[st.currentIndex] : null;
 const eb = document.getElementById('btn-edit-q');
 if (eb) eb.classList.toggle('hidden', qid == null);
 const b = document.getElementById('btn-mark-q');
 if (!b) return;
 b.classList.toggle('hidden', qid == null);
 const on = qid != null && seIsMarked(cfg.id, qid);
 b.classList.toggle('is-on', on);
 const t = document.getElementById('btn-mark-q-text');
 if (t) t.textContent = on ? 'Marcada para editar' : 'Para editar';
}
function seEditCurrentQuestion() {
 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const qid = st.filteredIds[st.currentIndex];
 if (qid != null) openSubjectEditor(cfg.id, qid);
}
function seToggleEditMarkCurrent() {
 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const qid = st.filteredIds[st.currentIndex];
 if (qid == null) return;
 const on = !seIsMarked(cfg.id, qid);
 seSetMark(cfg.id, qid, on);
 seSyncEditMarkBtn();
 showToast(on ? 'Marcada para editar · la verás en «Ajustes de la asignatura» → Editar preguntas y respuestas' : 'Marca para editar quitada', on ? 3500 : 2000);
}

function seTypeLabel(q) {
 if (q.type === 'match') return 'Emparejar';
 if (q.type === 'multi') return `Elige ${q.ans.length}`;
 return 'Opción única';
}

function seSetGoal(v) {
 const s = seSubject(); if (!s) return;
 const up = getUserProfile();
 if (!up.subjects[s.id]) up.subjects[s.id] = createDefaultSubjectProfile(s.id);
 const g = Number(v);
 if (v === '' || !(g >= 50 && g <= 100)) delete up.subjects[s.id].goal; else up.subjects[s.id].goal = Math.round(g);
 saveState();
 if (typeof renderAll === 'function') try { renderAll(); } catch (e) { /* vista no activa */ }
 if (typeof renderAppHome === 'function') try { renderAppHome(); } catch (e) { /* inicio no visible */ }
 showToast(v === '' ? '✓ Nota objetivo: se usa la general' : `✓ Nota objetivo de ${s.shortName}: ${Math.round(g)} %`);
}

function seRender() {
 const body = document.getElementById('se-body');
 const s = seSubject();
 if (!body || !s) return;
 document.getElementById('se-sub').textContent = `${s.icon || '📘'} ${s.shortName} · ${s.questions.length} preguntas`;
 if (seState.view === 'edit') { seRenderQuestion(body, s); return; }
 const mods = Object.keys(seState.modNames).map(Number);
 body.innerHTML = `
  <div class="se-sec">
   <h4>Nombre e icono</h4>
   <input id="se-name" class="se-in" maxlength="60" value="${escapeHtml(seState.name)}" oninput="seState.name=this.value; seSyncDirty();" aria-label="Nombre de la asignatura">
   <div class="sb-icons" style="margin-top:10px">${SE_ICONS.filter((ic, i, a) => a.findIndex(x => niSubjName(x) === niSubjName(ic)) === i).map(ic => `<button type="button" class="sb-ic ${niSubjName(ic) === niSubjName(seState.icon) ? 'is-on' : ''}" onclick="seState.icon='${ic}'; seRender();" aria-pressed="${niSubjName(ic) === niSubjName(seState.icon)}" aria-label="Icono ${niSubjName(ic)}">${niSubj(ic)}</button>`).join('')}</div>
   ${seState.err && seState.errFor === 'main' ? `<div class="se-err">${escapeHtml(seState.err)}</div>` : ''}
   <div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px">
    <span class="se-note se-dirty" style="margin:0 auto 0 0" ${seSettingsDirty() ? '' : 'hidden'}>● Cambios sin guardar (se guardan también al salir)</span>
    ${!s.custom && beHasMeta(s.id) ? `<button type="button" class="nt-btn" onclick="beResetMeta()">Restaurar original</button>` : ''}
    <button type="button" class="nt-btn nt-btn-primary" onclick="seSaveSettings()">💾 Guardar ${s.custom ? 'cambios' : 'nombre e icono'}</button>
   </div>
  </div>
  <div class="se-sec" id="se-goal">
   <h4>Nota objetivo</h4>
   <p class="se-note" style="margin:0 0 10px">Meta de acierto (%) solo para esta asignatura. Marca «Meta» en Inicio, el semáforo de temas, el plan de repaso y el simulacro. Sin valor propio se usa tu nota general (${Math.max(10, Math.min(100, Number(getUserProfile().targetScore) || 75))} %).</p>
   <select class="se-sel" onchange="seSetGoal(this.value)" aria-label="Nota objetivo de la asignatura">
    <option value="" ${subjectHasOwnGoal(s.id) ? '' : 'selected'}>Usar la general (${Math.max(10, Math.min(100, Number(getUserProfile().targetScore) || 75))} %)</option>
    ${[50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100].map(v => `<option value="${v}" ${subjectHasOwnGoal(s.id) && getSubjectGoal(s.id) === v ? 'selected' : ''}>${v} %</option>`).join('')}
   </select>
  </div>
  <div class="se-sec">
   <h4>Ampliar desde el temario</h4>
   <p class="se-note" style="margin:0 0 10px">Lee lo que tienes en «Mis apuntes» de esta asignatura y añade solo lo que aún no está. Lo nuevo sale marcado como «De tus apuntes».</p>
   <div style="display:flex;flex-wrap:wrap;gap:8px">
    <button type="button" class="nt-btn" onclick="seExpand('glossary')">${ni('book')} Ampliar glosario a partir del temario</button>
    <button type="button" class="nt-btn" onclick="seExpand('questions')">${ni('plus')} Ampliar preguntas a partir del temario</button>
   </div>
  </div>
  ${seAiSectionHtml(s)}
  ${!s.custom ? '' : `<details class="se-sec se-fold" ${seState.modsOpen ? 'open' : ''} ontoggle="seState.modsOpen=this.open">
   <summary><h4>Nombres de los módulos (${mods.length})</h4></summary>
   <div class="se-mods">${mods.map(n => `<div class="se-mod"><span class="sb-mod-n">T${n}</span><input class="se-in" maxlength="90" value="${escapeHtml(seState.modNames[n])}" oninput="seState.modNames[${n}]=this.value; seSyncDirty();" aria-label="Nombre del módulo ${n}"></div>`).join('')}</div>
   <div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px">
    <span class="se-note se-dirty" style="margin:0 auto 0 0" ${seSettingsDirty() ? '' : 'hidden'}>● Cambios sin guardar</span>
    <button type="button" class="nt-btn nt-btn-primary" onclick="seSaveSettings()">💾 Guardar cambios</button>
   </div>
  </details>`}
  <div class="se-sec" id="se-bank">
   <h4>Editar preguntas y respuestas (${s.questions.length})</h4>
   ${!s.custom ? `<p class="se-note" style="margin:0 0 10px">Los cambios se guardan en este dispositivo.</p>` : ''}
   <div class="se-tools">
    <select class="se-sel" onchange="seState.filterMod=this.value; seRenderList();" aria-label="Filtrar por módulo">
     <option value="all">Todos los módulos</option>
     <option value="marked" ${seState.filterMod === 'marked' ? 'selected' : ''}>🔧 Marcadas para editar (${seEditMarks(s.id).filter(id => s.questions.some(q => q.id === id)).length})</option>
     ${mods.map(n => `<option value="${n}" ${String(seState.filterMod) === String(n) ? 'selected' : ''}>T${n} · ${escapeHtml(seState.modNames[n]).slice(0, 40)}</option>`).join('')}
    </select>
    <select class="se-sel" onchange="seState.filterOrigin=this.value; seRenderList();" aria-label="Filtrar por origen">
     <option value="all">Todo origen</option>
     ${[['orig', 'Banco original'], ['ai', 'Importadas con IA'], ['notes', 'Generadas desde apuntes']].map(([k, t]) => `<option value="${k}" ${seState.filterOrigin === k ? 'selected' : ''}>${t} (${s.questions.filter(q => seOrigin(q) === k).length})</option>`).join('')}
    </select>
    <input class="se-in" type="search" placeholder="Buscar en las preguntas…" value="${escapeHtml(seState.search)}" oninput="seState.search=this.value; seRenderList();" aria-label="Buscar preguntas">
   </div>
   <div class="se-tools" style="margin:8px 0">
    <button type="button" class="nt-btn cr-btn" onclick="crOpenQuestions()" title="Revisa repetidas y cortadas en todas las preguntas">🧹 Revisar repetidas/cortadas (${crQuestionScan(s).length})</button>
    ${s.questions.some(seIsGenerated) ? `<button type="button" class="nt-btn nt-btn-danger" onclick="seCleanGenerated('all')">🗑️ Quitar todas las generadas (${s.questions.filter(seIsGenerated).length})</button>` : ''}
    <button type="button" class="nt-btn ${seState.selMode ? 'nt-btn-primary' : ''}" onclick="seToggleSel()">${seState.selMode ? '✖ Salir de selección' : '☑️ Seleccionar varias'}</button>
   </div>
   ${seState.selMode ? seSelBarHtml() : ''}
   <div id="se-list" class="se-list"></div>
  </div>`;
 seRenderList();
}

let seShown = [];
function seRenderList() {
 const box = document.getElementById('se-list');
 const s = seSubject();
 if (!box || !s) return;
 const term = sbNorm(seState.search);
 const marks = new Set(seEditMarks(s.id));
 const list = s.questions.filter(q => {
  if (seState.filterMod === 'marked') { if (!marks.has(q.id)) return false; }
  else if (seState.filterMod !== 'all' && String(q.module) !== String(seState.filterMod)) return false;
  if (seState.filterOrigin && seState.filterOrigin !== 'all' && seOrigin(q) !== seState.filterOrigin) return false;
  if (!term) return true;
  const hay = sbNorm([q.q, ...(q.opts || []), ...(q.choices || []), ...((q.pairs || []).map(p => p.prompt))].join(' '));
  return hay.includes(term);
 });
 // Las marcadas para editar, primero
 list.sort((a, b) => (marks.has(b.id) ? 1 : 0) - (marks.has(a.id) ? 1 : 0));
 box.innerHTML = list.length ? list.map(q => `
  <div class="se-q ${marks.has(q.id) ? 'is-marked' : ''}">
   ${seState.selMode ? `<input type="checkbox" class="se-sel-chk" ${(seState.sel || []).includes(q.id) ? 'checked' : ''} onchange="seTogglePick(${q.id}, this.checked)" aria-label="Seleccionar la pregunta ${q.id}">` : ''}
   <div class="se-q-txt"><span class="se-q-meta">Q#${q.id} · T${q.module} · ${seTypeLabel(q)}${marks.has(q.id) ? '<span class="se-mark-tag">🔧 Para editar</span>' : ''}</span>${escapeHtml(seStripNum(q.q).slice(0, 200))}</div>
   <div class="se-q-btns" ${seState.selMode ? 'style="display:none"' : ''}>
    <button type="button" class="se-mini" onclick="seState.view='edit'; seState.qid=${q.id}; seState.err=''; seState.qSnapFor=null; seRender(); document.getElementById('se-body').scrollTop=0;">✏️ Editar</button>
    ${marks.has(q.id) ? `<button type="button" class="se-mini is-on" onclick="seSetMark('${safeAttrId(s.id)}', ${q.id}, false); seRender();" title="Quitar la marca «Para editar»" aria-label="Quitar la marca de la pregunta ${q.id}">✓ Hecha</button>` : ''}
    ${(s.custom || q._beAdded) ? `<button type="button" class="se-mini is-danger" onclick="seDeleteQuestion(${q.id})" title="Eliminar la pregunta" aria-label="Eliminar la pregunta ${q.id}">${ni('trash')}</button>` : (beIsEdited(s, q.id) ? `<button type="button" class="se-mini" onclick="beRestoreQuestion(${q.id})" title="Volver a la versión original de la pregunta" aria-label="Restaurar la pregunta ${q.id}">Original</button>` : '')}
   </div>
  </div>`).join('') : '<div class="se-empty">No hay preguntas con ese filtro.</div>';
 seShown = list.map(q => q.id);
 seUpdateSelBar();
}

function seRenderQuestion(body, s) {
 const q = s.questions.find(x => x.id === seState.qid);
 if (!q) { seState.view = 'main'; seRender(); return; }
 const L = i => String.fromCharCode(65 + i);
 let answersHtml = '';
 if (q.type === 'single' || q.type === 'multi') {
  const multi = q.type === 'multi';
  answersHtml = `
   <div class="se-sec"><h4>Opciones · marca ${multi ? 'las correctas' : 'la correcta'}</h4>
    ${q.opts.map((o, i) => `<div class="se-opt">
      <input type="${multi ? 'checkbox' : 'radio'}" name="se-ok" value="${i}" ${q.ans.includes(i) ? 'checked' : ''} aria-label="Opción ${L(i)} correcta">
      <span class="se-letter">${L(i)}</span>
      <input class="se-in se-opt-txt" data-i="${i}" value="${escapeHtml(o)}" aria-label="Texto de la opción ${L(i)}">
     </div>`).join('')}
    ${multi ? '<div class="se-note">El número de respuestas que hay que elegir se ajusta solo a las que marques como correctas.</div>' : ''}
   </div>`;
 } else if (q.type === 'match') {
  answersHtml = `
   <div class="se-sec"><h4>Conceptos para emparejar</h4>
    ${q.choices.map((c, i) => `<div class="se-opt"><span class="se-letter">${i + 1}</span><input class="se-in se-choice" data-i="${i}" value="${escapeHtml(c)}" oninput="seSyncPairSelects()" aria-label="Concepto ${i + 1}"></div>`).join('')}
   </div>
   <div class="se-sec"><h4>Descripciones y su concepto correcto</h4>
    ${q.pairs.map((p, i) => `<div class="se-pair">
      <textarea class="se-ta se-prompt" data-i="${i}" aria-label="Descripción ${i + 1}">${escapeHtml(p.prompt)}</textarea>
      <select class="se-sel se-pair-ans" data-i="${i}" data-cur="${Math.max(0, q.choices.indexOf(p.ans))}" aria-label="Concepto correcto de la descripción ${i + 1}">
       ${q.choices.map((c, ci) => `<option value="${ci}" ${c === p.ans ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
      </select>
     </div>`).join('')}
   </div>`;
 }
 body.innerHTML = `
  <div class="se-sec" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
   <button type="button" class="nt-btn" onclick="seBack()">← Volver a la lista</button>
   <span class="sb-muted">Q#${q.id} · T${q.module} · ${seTypeLabel(q)}</span>
  </div>
  <div class="se-sec"><h4>Enunciado</h4><textarea id="se-q" class="se-ta" style="min-height:90px">${escapeHtml(seStripNum(q.q))}</textarea></div>
  ${answersHtml}
  <div class="se-sec"><h4>Explicación (se muestra al corregir)</h4><textarea id="se-exp" class="se-ta">${escapeHtml(q.exp || '')}</textarea></div>
  <div class="se-sec"><h4>Pista</h4><input id="se-hint" class="se-in" value="${escapeHtml(q.hint || '')}"></div>
  ${seState.err ? `<div class="se-err">${escapeHtml(seState.err)}</div>` : ''}
  <div class="sb-actions">
   ${(s.custom || q._beAdded) ? `<button type="button" class="nt-btn nt-btn-danger" onclick="seDeleteQuestion(${q.id})">🗑️ Eliminar pregunta</button>` : (beIsEdited(s, q.id) ? `<button type="button" class="nt-btn" onclick="beRestoreQuestion(${q.id})">Volver al original</button>` : '')}
   <button type="button" class="nt-btn" onclick="seBack(true)">Cancelar</button>
   <button type="button" class="nt-btn nt-btn-primary" onclick="seSaveQuestion()">💾 Guardar pregunta</button>
  </div>`;
 // Foto del formulario al abrir la pregunta, para avisar si se sale sin guardar
 if (seState.qSnapFor !== q.id) { seState.qSnapFor = q.id; seState.qSnap = JSON.stringify(seCollectDraft()); }
}

// Al renombrar un concepto de emparejar, actualiza los desplegables
function seSyncPairSelects() {
 const names = Array.from(document.querySelectorAll('#se-body .se-choice')).map(el => el.value);
 document.querySelectorAll('#se-body .se-pair-ans').forEach(sel => {
  Array.from(sel.options).forEach((o, i) => { o.textContent = names[i] || `Concepto ${i + 1}`; });
 });
}

// Guarda la asignatura en el dispositivo y refresca la app
function sePersist(s) {
 s.editedAt = Date.now();
 if (!s.custom) {
  if (!bePersist(s)) { showToast('⚠️ No hay espacio para guardar los cambios en este dispositivo.', 6000); return false; }
 } else {
  const all = sbLoadAll();
  all[s.id] = s;
  try { localStorage.setItem(SB_STORE_KEY, JSON.stringify(all)); }
  catch (e) { showToast('⚠️ No hay espacio para guardar los cambios en este dispositivo.', 6000); return false; }
  SUBJECTS_DB[s.id] = s;
 }
 if (typeof plResyncAfterEdit === 'function') plResyncAfterEdit(s.id);
 if (typeof sbWhyCache !== 'undefined') delete sbWhyCache[s.id];
 sbSyncSelects();
 document.querySelectorAll(`select option[data-custom][value="${s.id}"]`).forEach(o => { o.textContent = `${s.icon} ${s.shortName}`; });
 saveState();
 renderCustomHeaderDropdowns();
 if (getCurrentSubjectConfig().id === s.id) { try { renderAll(); } catch (e) { /* vista sin pregunta */ } }
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 return true;
}

// ---------- Cambios en las asignaturas incluidas (de prueba) ----------
// No se toca el banco original: los cambios se guardan en este dispositivo como una
// capa encima (nombre, icono, preguntas editadas y preguntas añadidas desde el temario)
// y se aplican al cargar.
const BE_KEY = 'nodo_builtin_edits_v1';
const BE_FIELDS = ['q', 'opts', 'ans', 'select', 'choices', 'pairs', 'exp', 'hint'];
let beCache = null;
function beLoad() {
 if (beCache) return beCache;
 try { beCache = JSON.parse(localStorage.getItem(BE_KEY) || '{}') || {}; } catch (e) { beCache = {}; }
 beCache.meta = beCache.meta || {}; beCache.banks = beCache.banks || {};
 return beCache;
}
function beBankKey(s) { return s.id; }
function bePick(q) { const o = {}; BE_FIELDS.forEach(f => { if (q[f] !== undefined) o[f] = JSON.parse(JSON.stringify(q[f])); }); return o; }
function beKeepOrig(q) { if (!q._beOrig) Object.defineProperty(q, '_beOrig', { value: bePick(q), enumerable: false, writable: true }); }
function beSetFields(q, src) { BE_FIELDS.forEach(f => { if (src[f] !== undefined) q[f] = JSON.parse(JSON.stringify(src[f])); else delete q[f]; }); }
function beApply(sid) {
 const s = SUBJECTS_DB[sid];
 if (!s || s.custom) return;
 const all = beLoad();
 if (!s._beOrigMeta) Object.defineProperty(s, '_beOrigMeta', { value: { shortName: s.shortName, icon: s.icon }, enumerable: false, writable: true });
 const meta = all.meta[sid];
 s.shortName = (meta && meta.name) || s._beOrigMeta.shortName;
 s.icon = (meta && meta.icon) || s._beOrigMeta.icon;
 if (!s._beOrigIds) Object.defineProperty(s, '_beOrigIds', { value: s.questions.filter(q => !q._beAdded).map(q => String(q.id)), enumerable: false, writable: true });
 const bank = all.banks[beBankKey(s)];
 if (!bank) return;
 if (Array.isArray(bank.removed) && bank.removed.length) { const rm = new Set(bank.removed.map(String)); s.questions = s.questions.filter(q => !rm.has(String(q.id))); }
 Object.keys(bank.q || {}).forEach(id => { const q = s.questions.find(x => String(x.id) === String(id)); if (q) { beKeepOrig(q); beSetFields(q, bank.q[id]); } });
 const have = new Set(s.questions.map(q => String(q.id)));
 (bank.added || []).forEach(q => { if (!have.has(String(q.id))) { s.questions.push({ ...q, _beAdded: true }); have.add(String(q.id)); } });
}
function beHasMeta(sid) { return !!beLoad().meta[sid]; }
function beIsEdited(s, id) { const b = beLoad().banks[beBankKey(s)]; return !!(b && b.q && b.q[id]); }
function beMarkEdited(s, id) {
 const q = s.questions.find(x => x.id === id);
 if (!q) return;
 if (!s._bePending) Object.defineProperty(s, '_bePending', { value: new Set(), enumerable: false, writable: true });
 s._bePending.add(String(id));
}
function bePersist(s) {
 const all = JSON.parse(JSON.stringify(beLoad()));
 const o = s._beOrigMeta || { shortName: s.shortName, icon: s.icon };
 if (s.shortName !== o.shortName || s.icon !== o.icon) all.meta[s.id] = { name: s.shortName, icon: s.icon };
 else delete all.meta[s.id];
 const key = beBankKey(s);
 const bank = all.banks[key] || { q: {}, added: [] };
 (s._bePending ? Array.from(s._bePending) : []).forEach(id => { const q = s.questions.find(x => String(x.id) === id); if (q) bank.q[id] = bePick(q); });
 bank.added = s.questions.filter(q => q._beAdded).map(q => { const c = JSON.parse(JSON.stringify(q)); delete c._beAdded; return c; });
 const nowIds = new Set(s.questions.map(q => String(q.id)));
 bank.removed = (s._beOrigIds || []).filter(id => !nowIds.has(id));
 bank.removed.forEach(id => { delete bank.q[id]; });
 if (Object.keys(bank.q).length || bank.added.length || bank.removed.length) all.banks[key] = bank; else delete all.banks[key];
 try { localStorage.setItem(BE_KEY, JSON.stringify(all)); } catch (e) { return false; }
 beCache = all;
 if (s._bePending) s._bePending.clear();
 return true;
}
async function beRestoreQuestion(qid) {
 const s = seSubject();
 const q = s && s.questions.find(x => x.id === qid);
 if (!q || !q._beOrig) return;
 const ok = await showConfirmDialog({ title: `¿Volver a la versión original de la pregunta Q#${q.id}?`, message: 'Se deshacen tus cambios en el enunciado, las respuestas, la explicación y la pista.', confirmText: 'Restaurar', danger: false });
 if (!ok) return;
 const keyChanged = JSON.stringify([q.ans, q.pairs]) !== JSON.stringify([q._beOrig.ans, q._beOrig.pairs]);
 beSetFields(q, q._beOrig);
 if (keyChanged) seResetQuestionProgress(s.id, [q.id], false);
 const all = JSON.parse(JSON.stringify(beLoad()));
 const b = all.banks[beBankKey(s)];
 if (b && b.q) delete b.q[String(qid)];
 try { localStorage.setItem(BE_KEY, JSON.stringify(all)); beCache = all; } catch (e) {}
 sePersist(s);
 seState.qSnapFor = null;
 seRender();
 showToast('Pregunta restaurada');
}
function beResetMeta() {
 const s = seSubject();
 if (!s || s.custom || !s._beOrigMeta) return;
 s.shortName = s._beOrigMeta.shortName; s.icon = s._beOrigMeta.icon;
 seState.name = s.shortName; seState.icon = s.icon;
 if (sePersist(s)) { seState.savedSnap = seSettingsSnap(); seRender(); showToast('Nombre e icono originales'); }
}
// Ampliar glosario o preguntas desde «Mis apuntes» sin salir de los ajustes
async function seExpand(kind) {
 if (!seState) return;
 if (getCurrentSubjectConfig().id !== seState.sid && typeof switchSubject === 'function') switchSubject(seState.sid);
 await csExpandFromNotes({ only: kind });
 if (seState) seRender();
}
Object.keys(SUBJECTS_DB).forEach(k => { try { beApply(k); } catch (e) { /* nada */ } });

// ---------- Preguntas con tu IA (ChatGPT, Gemini, Claude…): Nodo no se conecta a ninguna IA ----------
// 1) Nodo prepara las instrucciones (asignatura, módulos, formato JSON y reglas, y si quieres tus apuntes).
// 2) Las pegas en tu IA. 3) Pegas aquí su respuesta (o el archivo): se revisa y se añaden las válidas.
function seAiSectionHtml(s) {
 const ai = seState.ai || (seState.ai = { notes: true, prompt: '', open: false, text: '', result: null, busy: false });
 const r = ai.result;
 const qLine = q => escapeHtml(seStripNum(q.q).slice(0, 160));
 return `<div class="se-sec" id="se-ai">
   <h4>Preguntas con tu IA</h4>
   <p class="se-note" style="margin:0 0 10px">Prepara preguntas con la IA que uses (ChatGPT, Gemini, Claude…). Nodo te da las instrucciones, tú las pegas en tu IA y luego pegas aquí lo que te conteste. Nodo no se conecta a ninguna IA ni envía nada.</p>
   ${seAiModsHtml(s, ai)}
   <label class="sb-check"><input type="checkbox" ${ai.notes ? 'checked' : ''} onchange="seState.ai.notes=this.checked"> Incluir en las instrucciones mis apuntes de esta asignatura (de «Mis apuntes»)</label>
   <div style="display:flex;flex-wrap:wrap;gap:8px">
    <button type="button" class="nt-btn" onclick="seAiPrompt('copy')" ${ai.busy ? 'disabled' : ''}>${ni('sparkle')} Copiar instrucciones para tu IA</button>
    <button type="button" class="nt-btn" onclick="seAiPrompt('download')" ${ai.busy ? 'disabled' : ''}>${ni('download')} Descargar (.txt)</button>
    <button type="button" class="nt-btn ${ai.open ? 'nt-btn-primary' : ''}" onclick="seState.ai.open=!seState.ai.open; seRender(); seAiScroll();">${ni('upload')} Importar preguntas</button>
   </div>
   ${ai.prompt ? `<p class="se-note">Si no se ha copiado solo, mantén pulsado el texto, selecciónalo todo y cópialo:</p><textarea class="se-ta se-ai-prompt" readonly onfocus="this.select()">${escapeHtml(ai.prompt)}</textarea>` : ''}
   ${!ai.open ? '' : `<div class="se-ai-box">
    <p class="se-note" style="margin:0 0 6px">Pega la respuesta de tu IA (el texto con las preguntas en formato JSON) o elige el archivo .json o .txt que te haya dado.</p>
    <textarea id="se-ai-text" class="se-ta" style="min-height:120px" placeholder='[ { "type": "single", "module": 1, "q": "…", "opts": ["…","…","…","…"], "ans": [0], "exp": "…", "hint": "…" } ]' oninput="seState.ai.text=this.value">${escapeHtml(ai.text)}</textarea>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
     <label class="nt-btn" for="se-ai-file">${ni('folder')} Elegir archivo</label>
     <input id="se-ai-file" type="file" accept=".json,.txt,application/json,text/plain,*/*" class="hidden" onchange="seAiFile(this);">
     <button type="button" class="nt-btn nt-btn-primary" onclick="seAiCheck()">${ni('check')} Revisar preguntas</button>
    </div>
    ${r && r.error ? `<div class="se-err">${escapeHtml(r.error)}</div>` : ''}
    ${r && !r.error ? `<div class="se-ai-res">
      <p><b>${r.ok.length}</b> pregunta${r.ok.length === 1 ? '' : 's'} válida${r.ok.length === 1 ? '' : 's'}${r.bad.length ? ` · <b>${r.bad.length}</b> descartada${r.bad.length === 1 ? '' : 's'}` : ''}</p>
      ${r.ok.length ? `<div class="se-list">${r.ok.slice(0, 40).map(q => `<div class="se-q"><div class="se-q-txt"><span class="se-q-meta">T${q.module} · ${seTypeLabel(q)}</span>${qLine(q)}</div></div>`).join('')}${r.ok.length > 40 ? `<div class="se-empty">… y ${r.ok.length - 40} más</div>` : ''}</div>` : ''}
      ${r.bad.length ? `<details class="se-fold" style="margin-top:8px"><summary><h4 style="font-size:.85rem">Descartadas (${r.bad.length})</h4></summary>${r.bad.slice(0, 60).map(b => `<div class="se-note">• Nº ${b.i + 1}${b.q ? ` «${escapeHtml(String(b.q).slice(0, 80))}»` : ''}: ${escapeHtml(b.why)}</div>`).join('')}</details>` : ''}
      ${r.ok.length ? `<div style="display:flex;justify-content:flex-end;margin-top:10px"><button type="button" class="nt-btn nt-btn-primary" onclick="seAiAdd()">${ni('plus')} Añadir ${r.ok.length} pregunta${r.ok.length === 1 ? '' : 's'}</button></div>` : ''}
     </div>` : ''}
   </div>`}
  </div>`;
}
// Módulos de la tanda: ai.mods = null (todos) o lista de números elegidos
function seAiModList(s) {
 const n = s.maxAllModule || Object.keys(s.moduleNames || {}).length || 1;
 const out = [];
 for (let i = 1; i <= n; i++) out.push({ n: i, name: String((s.moduleNames || {})[i] || `Módulo ${i}`).replace(/^(?:Módulo|Tema|Mód\.?)\s+\d+\s*[:.\-–]\s*/i, '') });
 return out;
}
function seAiModsHtml(s, ai) {
 const list = seAiModList(s);
 if (list.length < 2) return '';
 const sel = ai.mods;
 return `<p class="se-note" style="margin:8px 0 6px"><b>Módulos de esta tanda</b>: elige 2–4 para que las instrucciones lleven tus apuntes completos y la IA no corte la respuesta.</p>
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
   <button type="button" class="nt-btn ${!sel ? 'nt-btn-primary' : ''}" onclick="seAiToggleMod(0)">Todos</button>
   ${list.map(m => `<button type="button" class="nt-btn ${sel && sel.includes(m.n) ? 'nt-btn-primary' : ''}" title="${escapeHtml(m.name)}" onclick="seAiToggleMod(${m.n})">T${m.n}</button>`).join('')}
  </div>`;
}
function seAiToggleMod(n) {
 const ai = seState.ai;
 if (!n) ai.mods = null;
 else {
  const cur = new Set(ai.mods || []);
  cur.has(n) ? cur.delete(n) : cur.add(n);
  ai.mods = cur.size ? [...cur].sort((a, b) => a - b) : null;
 }
 ai.prompt = '';
 seRender();
}
function seAiScroll() { const el = document.getElementById('se-ai'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }

async function seAiNotesText(s) {
 if (getCurrentSubjectConfig().id !== s.id && typeof switchSubject === 'function') switchSubject(s.id);
 let docs = [];
 try { docs = await notesLoad(true); } catch (e) { docs = []; }
 const out = [];
 const sel = s.__aiMods;
 docs.forEach(d => {
  const mod = d.module || 0;
  if (sel && !sel.includes(mod)) return;
  out.push(`\n### ${mod ? `Módulo ${mod}` : 'Sin módulo'} · ${d.title || d.fileName || 'Apuntes'}`);
  sbItems(glDocBlocks(d)).forEach(it => out.push(it.heading ? `#### ${it.text}` : `${it.li ? '- ' : ''}${it.text}`));
 });
 return { n: docs.length, text: out.join('\n').trim() };
}

async function seAiPrompt(how) {
 const s = seSubject();
 if (!s || !seState.ai || seState.ai.busy) return;
 seState.ai.busy = true;
 let notes = { n: 0, text: '' };
 const sel = seState.ai.mods && seState.ai.mods.length ? seState.ai.mods.slice() : null;
 s.__aiMods = sel;
 try { if (seState.ai.notes) notes = await seAiNotesText(s); } catch (e) { notes = { n: 0, text: '' }; }
 delete s.__aiMods;
 seState.ai.busy = false;
 if (!seState || !seState.ai) return;
 const mods = seAiModList(s).filter(m => !sel || sel.includes(m.n)).map(m => `${m.n}: ${m.name}`);
 const notesTxt = notes.text;
 const haveQs = s.questions.filter(q => !sel || sel.includes(parseInt(q.module, 10)));
 const have = haveQs.map(q => `- ${seStripNum(q.q).replace(/\s+/g, ' ').trim()}`);
 const name = String(s.fullName || s.shortName).replace(/\s*\(desde tus apuntes\)$/, '');
 const prompt = [
  `Eres un profesor que prepara preguntas tipo test para estudiar la asignatura «${name}».`,
  '',
  'Módulos de la asignatura (usa su número en "module"):',
  ...mods,
  '',
  notesTxt ? 'Escribe preguntas nuevas basadas SOLO en mis apuntes, que van al final. Entre 25 y 30 preguntas en total repartidas entre los módulos incluidos, salvo que te pida otra cantidad.'
           : 'Escribe preguntas nuevas sobre el temario habitual de esta asignatura. Entre 25 y 30 preguntas en total repartidas entre los módulos incluidos, salvo que te pida otra cantidad.',
  '',
  'Responde SOLO con un array JSON (sin texto antes ni después) con este formato:',
  '[',
  '  {"type": "single", "module": 1, "q": "Enunciado", "opts": ["Opción A", "Opción B", "Opción C", "Opción D"], "ans": [2], "exp": "Por qué es correcta", "whyNot": {"0": "Por qué la opción A es incorrecta", "1": "Por qué la B es incorrecta", "3": "Por qué la D es incorrecta"}, "hint": "Pista corta"},',
  '  {"type": "multi", "module": 2, "q": "Enunciado (Elige dos.)", "opts": ["A", "B", "C", "D", "E"], "ans": [0, 3], "exp": "…", "whyNot": {"1": "…", "2": "…", "4": "…"}, "hint": "…"},',
  '  {"type": "match", "module": 1, "q": "Empareja cada descripción con su concepto.", "pairs": [{"prompt": "Descripción 1", "ans": "Concepto 1"}, {"prompt": "Descripción 2", "ans": "Concepto 2"}, {"prompt": "Descripción 3", "ans": "Concepto 3"}], "exp": "…", "whyNot": {"c0": "Qué es realmente el Concepto 1", "c1": "…", "c2": "…"}, "hint": "…"}',
  ']',
  '',
  'Reglas:',
  '- "ans" son las posiciones de las opciones correctas empezando en 0 (la primera opción es 0).',
  '- "single": 4 opciones y 1 correcta. "multi": de 4 a 6 opciones y 2 o 3 correctas; di en el enunciado cuántas hay que elegir.',
  '- "match": de 3 a 6 parejas y cada concepto ("ans") distinto.',
  '- Reparte la posición de la respuesta correcta (que no sea siempre la misma).',
  '- Opciones incorrectas creíbles: del mismo tema y de longitud parecida a la correcta. Sin «Todas las anteriores» ni «Ninguna de las anteriores».',
  '- "exp" es obligatorio: explica en 1 a 3 frases por qué la respuesta correcta lo es.',
  '- "whyNot" es obligatorio en "single" y "multi": un objeto con una entrada por CADA opción incorrecta (la clave es su posición, empezando en 0, igual que en "ans") que explique en 1 o 2 frases qué falla exactamente en esa opción. No incluyas las correctas.',
  '- En "match", "whyNot" lleva una entrada por cada concepto: la clave es "c" + su posición (c0 es el concepto de la primera pareja, c1 el de la segunda…) y el texto dice qué es realmente ese concepto, para entender el error si se coloca en otra descripción.',
  '- "hint": una pista corta que no diga la respuesta.',
  '- Asigna el número de "module" guiándote siempre por el listado de módulos del principio, aunque en los apuntes algún subtema aparezca bajo otro encabezado.',
  '- En español. No copies preguntas de exámenes oficiales, cursos ni libros con derechos de autor.',
  ...(have.length ? ['', `No repitas estas preguntas ni sus conceptos, que ya tengo${sel ? ' de esos módulos' : ''} (${have.length}):`, ...have] : []),
  ...(notesTxt ? ['', '=== MIS APUNTES ===', notesTxt] : [])
 ].join('\n');
 seState.ai.prompt = prompt;
 if (how === 'download') {
  const blob = new Blob([prompt + '\n'], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `instrucciones_IA_${fileSafeName(s.shortName, 'asignatura')}.txt`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  showToast('Instrucciones descargadas: pégalas en tu IA', 4000);
 } else {
  let ok = false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(prompt); ok = true; } } catch (e) { ok = false; }
  if (!ok) {
   try {
    const ta = document.createElement('textarea');
    ta.value = prompt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta);
   } catch (e) { ok = false; }
  }
  showToast(ok ? `Instrucciones copiadas${seState.ai.notes ? (notes.n ? ` (con ${notes.n} apunte${notes.n === 1 ? '' : 's'})` : ' (no hay apuntes guardados)') : ''}: pégalas en tu IA` : 'No pude copiarlas solas: cópialas del cuadro de texto', 4500);
 }
 seState.ai.open = true;
 seRender();
 seAiScroll();
}

function seAiFile(input) {
 const file = input && input.files && input.files[0];
 if (!file || !seState || !seState.ai) return;
 if (file.size > 3 * 1024 * 1024) { showToast('⚠️ El archivo es demasiado grande (máx. 3 MB)'); input.value = ''; return; }
 const fr = new FileReader();
 fr.onload = () => {
  input.value = '';
  if (!seState || !seState.ai) return;
  const txt = String(fr.result || '');
  if (!txt.trim()) { showToast('⚠️ El archivo está vacío'); return; }
  seState.ai.text = txt;
  const el = document.getElementById('se-ai-text');
  if (el) el.value = txt;
  seAiCheck();
 };
 fr.onerror = () => { input.value = ''; showToast('⚠️ No pude leer el archivo. Prueba a pegar su contenido.'); };
 fr.readAsText(file);
}

// Saca el array de preguntas de la respuesta de la IA, aunque venga con texto alrededor o en ```json
function seAiParse(text) {
 let t = String(text || '').replace(/^﻿/, '').trim();
 const fence = t.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
 if (fence && /[\[{]/.test(fence[1])) t = fence[1].trim();
 const tries = [];
 const a = t.indexOf('['), b = t.lastIndexOf(']');
 if (a >= 0 && b > a) tries.push(t.slice(a, b + 1));
 tries.push(t);
 const fix = s => s.replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/,\s*([\]}])/g, '$1');
 for (const c of tries) {
  for (const v of [c, fix(c)]) {
   try {
    const j = JSON.parse(v);
    if (Array.isArray(j)) return j;
    if (j && Array.isArray(j.questions)) return j.questions;
    if (j && Array.isArray(j.preguntas)) return j.preguntas;
   } catch (e) { /* siguiente intento */ }
  }
 }
 return null;
}

// "Por qué no": objeto {"0": "...", "c1": "..."} (como data/wrong_why.json) o array por opción -> objeto limpio o null
function seNormWhyNot(v) {
 if (!v || typeof v !== 'object') return null;
 const out = {};
 const put = (k, t) => { if (typeof t === 'string' && t.trim()) out[k] = t.trim().replace(/\r/g, '').slice(0, 700); };
 if (Array.isArray(v)) v.slice(0, 12).forEach((t, i) => put(String(i), t));
 else Object.keys(v).slice(0, 24).forEach(k => { if (/^c?\d{1,2}$/.test(k)) put(k, v[k]); });
 return Object.keys(out).length ? out : null;
}

function seAiValidate(list, s) {
 const nMods = s.maxAllModule || Object.keys(s.moduleNames || {}).length || 1;
 const seen = new Set(s.questions.map(q => sbNorm(seStripNum(q.q))));
 const str = (v, max) => (typeof v === 'string' || typeof v === 'number') ? String(v).replace(/\r/g, '').trim().slice(0, max) : '';
 const ok = [], bad = [];
 list.forEach((x, i) => {
  const fail = why => bad.push({ i, why, q: x && typeof x === 'object' ? str(x.q || x.question || x.pregunta, 200) : '' });
  if (!x || typeof x !== 'object') return fail('no tiene el formato de una pregunta');
  const q = seStripNum(str(x.q || x.question || x.pregunta || x.enunciado, 1200));
  if (q.length < 8) return fail('falta el enunciado ("q")');
  let mod = parseInt(x.module !== undefined ? x.module : (x.modulo !== undefined ? x.modulo : x.tema), 10);
  if (!mod && nMods === 1) mod = 1;
  if (!(mod >= 1 && mod <= nMods)) return fail(`el módulo «${str(x.module, 20) || '(vacío)'}» no existe (hay del 1 al ${nMods})`);
  const exp = str(x.exp || x.explanation || x.explicacion, 1500);
  const hint = str(x.hint || x.pista, 400);
  // Solo importadores (mazo/paquete): conservar el id original y el "por qué no" de cada opción
  const extra = {};
  if (s.keepIds) {
   const xid = parseInt(x.id, 10);
   if (Number.isInteger(xid) && xid > 0) extra.id = xid;
  }
  // "Por qué no" de cada opción incorrecta: se conserva siempre (también en «Preguntas con tu IA»)
  const wn = seNormWhyNot(x.whyNot !== undefined ? x.whyNot : (x.why_not !== undefined ? x.why_not : (x.wrong_why !== undefined ? x.wrong_why : x.porQueNo)));
  if (wn) extra.whyNot = wn;
  // Versión en inglés opcional (solo paquetes/mazos): q_en, opts_en, exp_en, hint_en, pairs[].prompt_en/ans_en, choices_en
  const en = {};
  if (s.keepIds) {
   const qe = str(x.q_en || x.question_en, 1200); if (qe) en.q = seStripNum(qe);
   const ee = str(x.exp_en || x.explanation_en, 1500); if (ee) en.exp = ee;
   const he = str(x.hint_en, 400); if (he) en.hint = he;
  }
  let type = String(x.type || x.tipo || '').toLowerCase();
  const pairsIn = Array.isArray(x.pairs) ? x.pairs : Array.isArray(x.parejas) ? x.parejas : null;
  if (!type) type = pairsIn ? 'match' : 'single';
  if (/^(match|emparejar|matching)$/.test(type)) {
   if (!pairsIn) return fail('una pregunta de emparejar necesita "pairs"');
   const pairs = pairsIn.map(p => ({ prompt: str(p && (p.prompt || p.descripcion || p.left), 400), ans: str(p && (p.ans || p.concepto || p.right), 120) })).filter(p => p.prompt && p.ans);
   if (pairs.length < 2 || pairs.length > 8) return fail('emparejar necesita de 2 a 8 parejas completas');
   const choices = [...new Set([...pairs.map(p => p.ans), ...(Array.isArray(x.choices) ? x.choices.map(c => str(c, 120)).filter(Boolean) : [])])];
   if (new Set(pairs.map(p => sbNorm(p.prompt))).size !== pairs.length) return fail('hay descripciones repetidas');
   // "Por qué no" de emparejar (c0, c1…): las claves siguen el orden de "choices" del archivo; aquí las
   // opciones se reordenan (parejas primero, sin repetidas), así que se traducen al nuevo índice.
   if (extra.whyNot && Array.isArray(x.choices)) {
    const orig = x.choices.map(c => str(c, 120)), wn = {};
    Object.keys(extra.whyNot).forEach(k => {
     const m = /^c(\d+)$/.exec(k);
     if (!m) { wn[k] = extra.whyNot[k]; return; }
     const ni = orig[+m[1]] ? choices.indexOf(orig[+m[1]]) : -1;
     if (ni >= 0 && ni < 10) wn['c' + ni] = extra.whyNot[k];
    });
    if (Object.keys(wn).length) extra.whyNot = wn; else delete extra.whyNot;
   }
   const k = sbNorm(q + ' ' + pairs.map(p => p.prompt).join(' '));
   if (seen.has(k)) return fail('ya la tienes');
   seen.add(k);
   if (s.keepIds) {
    const pe = pairsIn.filter(p => p && str(p.prompt || p.descripcion || p.left, 400) && str(p.ans || p.concepto || p.right, 120));
    if (pe.length === pairs.length && pe.every(p => str(p.prompt_en, 400))) {
     en.pairs = pe.map((p, i) => ({ prompt: str(p.prompt_en, 400), ans: str(p.ans_en, 120) || pairs[i].ans }));
     const enOf = {};
     pairs.forEach((p, i) => { enOf[p.ans] = en.pairs[i].ans; });
     if (Array.isArray(x.choices) && Array.isArray(x.choices_en)) x.choices.forEach((c, i) => { const k = str(c, 120), v = str(x.choices_en[i], 120); if (k && v && !enOf[k]) enOf[k] = v; });
     en.choices = choices.slice(0, 10).map(c => enOf[c] || c);
    }
   }
   ok.push({ type: 'match', q, choices: choices.slice(0, 10), pairs, module: mod, exp, hint, ...extra, ...(Object.keys(en).length ? { en } : {}) });
   return;
  }
  const isMulti = /^(multi|multiple|múltiple|multiple_choice|varias)$/.test(type);
  if (!isMulti && !/^(single|simple|unica|única|test)$/.test(type)) return fail(`tipo «${type}» desconocido (usa single, multi o match)`);
  const opts = (Array.isArray(x.opts) ? x.opts : Array.isArray(x.options) ? x.options : Array.isArray(x.opciones) ? x.opciones : []).map(o => str(o, 400).replace(/^[A-Fa-f][).]\s+/, ''));
  if (opts.length < 2 || opts.length > 8 || opts.some(o => !o)) return fail('necesita de 2 a 8 opciones sin huecos');
  if (new Set(opts.map(sbNorm)).size !== opts.length) return fail('hay opciones repetidas');
  let ansIn = x.ans !== undefined ? x.ans : (x.answer !== undefined ? x.answer : x.correcta);
  if (!Array.isArray(ansIn)) ansIn = [ansIn];
  const ans = [];
  for (const v of ansIn) {
   let k = -1;
   if (typeof v === 'number') k = v;
   else if (typeof v === 'string' && /^\d+$/.test(v.trim())) k = parseInt(v, 10);
   else if (typeof v === 'string' && /^[A-Ha-h]$/.test(v.trim())) k = v.trim().toUpperCase().charCodeAt(0) - 65;
   else if (typeof v === 'string') k = opts.findIndex(o => sbNorm(o) === sbNorm(v));
   if (!(Number.isInteger(k) && k >= 0 && k < opts.length)) return fail('la respuesta correcta ("ans") no coincide con ninguna opción');
   if (!ans.includes(k)) ans.push(k);
  }
  if (!ans.length) return fail('falta la respuesta correcta ("ans")');
  const multi = isMulti || ans.length > 1;
  if (!multi && ans.length !== 1) return fail('una pregunta de una respuesta necesita 1 correcta');
  if (multi && (ans.length < 2 || ans.length >= opts.length)) return fail('una pregunta múltiple necesita al menos 2 correctas y alguna incorrecta');
  const k = sbNorm(q);
  if (seen.has(k)) return fail('ya la tienes (o está repetida)');
  seen.add(k);
  if (s.keepIds) {
   const oe = Array.isArray(x.opts_en) ? x.opts_en : Array.isArray(x.options_en) ? x.options_en : null;
   if (oe && oe.length === opts.length) { const o2 = oe.map(o => str(o, 400).replace(/^[A-Fa-f][).]\s+/, '')); if (o2.every(Boolean)) en.opts = o2; }
  }
  const enX = Object.keys(en).length ? { en } : {};
  ok.push(multi ? { type: 'multi', select: ans.length, q, opts, ans: ans.sort((a, b) => a - b), module: mod, exp, hint, ...extra, ...enX }
                : { type: 'single', q, opts, ans, module: mod, exp, hint, ...extra, ...enX });
 });
 return { ok, bad };
}

function seAiCheck() {
 const s = seSubject();
 if (!s || !seState.ai) return;
 const el = document.getElementById('se-ai-text');
 if (el) seState.ai.text = el.value;
 const txt = seState.ai.text.trim();
 if (!txt) { seState.ai.result = { error: 'Pega primero la respuesta de tu IA o elige un archivo.' }; seRender(); seAiScroll(); return; }
 const list = seAiParse(txt);
 if (!list) seState.ai.result = { error: 'No encuentro preguntas en formato JSON. Pide a tu IA que responda solo con el array JSON de las instrucciones.' };
 else if (!list.length) seState.ai.result = { error: 'La lista de preguntas está vacía.' };
 else seState.ai.result = seAiValidate(list, s);
 seRender();
 seAiScroll();
}

function seAiAdd() {
 const s = seSubject();
 const r = seState && seState.ai && seState.ai.result;
 if (!s || !r || !r.ok || !r.ok.length) return;
 const modName = n => String((s.moduleNames || {})[n] || `Módulo ${n}`).replace(/^(?:Módulo|Tema)\s+\d+:\s*/, '');
 let maxId = (s.questions || []).reduce((m, q) => Math.max(m, Number(q.id) || 0), 0);
 const now = Date.now();
 const added = r.ok.map(q => { maxId++; return { ...q, id: maxId, q: `${maxId}. ${q.q}`, topic: modName(q.module), fromAiAt: now, ...(s.custom ? {} : { _beAdded: true }) }; });
 const prevIds = s.questions.map(q => q.id);
 const before = s.questions;
 s.questions = [...s.questions, ...added];
 if (!sePersist(s)) { s.questions = before; return; }
 let nIn = 0;
 try { nIn = seAddToOpenSessions(s.id, prevIds, added.map(q => q.id)); } catch (e) { nIn = 0; }
 seState.ai = { notes: seState.ai.notes, prompt: '', open: false, text: '', result: null, busy: false };
 seRender();
 showToast(`✅ ${added.length} pregunta${added.length === 1 ? '' : 's'} de tu IA añadida${added.length === 1 ? '' : 's'}${nIn ? ' · ya entran en tu práctica abierta' : ''}`, 4500);
}

function seSaveSettings() {
 const s = seSubject();
 if (!s) return false;
 const name = seState.name.replace(/\s+/g, ' ').trim();
 seState.errFor = 'main';
 if (!name) { seState.err = 'La asignatura necesita un nombre.'; seRender(); return false; }
 if (!s.custom) {
  seState.err = '';
  s.shortName = name.length > 28 ? name.slice(0, 27) + '…' : name;
  s.icon = seState.icon;
  if (!sePersist(s)) return false;
  seState.savedSnap = seSettingsSnap();
  seRender(); showToast('✅ Nombre e icono guardados');
  return true;
 }
 const empty = Object.keys(seState.modNames).find(n => !String(seState.modNames[n]).trim());
 if (empty) { seState.err = `El módulo ${empty} necesita un nombre.`; seState.modsOpen = true; seRender(); return false; }
 seState.err = '';
 s.shortName = name.length > 28 ? name.slice(0, 27) + '…' : name;
 s.fullName = `${name} (desde tus apuntes)`;
 s.icon = seState.icon;
 Object.keys(seState.modNames).forEach(n => {
  const v = String(seState.modNames[n]).replace(/\s+/g, ' ').trim();
  s.moduleNames[n] = `Tema ${n}: ${v}`;
  (s.cheatSheet || []).forEach(c => { if (c.mod === `Mód. ${n}` || c.mod === `Tema ${n}`) c.term = v; });
 });
 if (!sePersist(s)) return false;
 seState.savedSnap = seSettingsSnap();
 seRender(); showToast('✅ Cambios guardados');
 return true;
}

async function seSaveQuestion() {
 const s = seSubject();
 const q = s && s.questions.find(x => x.id === seState.qid);
 if (!q) return;
 // Asignaturas de la app: guarda el original antes del primer cambio (para «Original» sin tener que reabrir)
 if (!s.custom && !q._beAdded) beKeepOrig(q);
 const fail = msg => { seState.err = msg; seState.errFor = 'edit'; const keep = seCollectDraft(); seRender(); seRestoreDraft(keep); };
 const text = document.getElementById('se-q').value.trim();
 if (!text) return fail('El enunciado no puede quedar vacío.');
 const prefix = (q.q.match(/^\d+\.\s*/) || [''])[0];
 let next = {};
 let keyChanged = false;
 if (q.type === 'single' || q.type === 'multi') {
  const opts = Array.from(document.querySelectorAll('#se-body .se-opt-txt')).map(el => el.value.replace(/\s+/g, ' ').trim());
  const ans = Array.from(document.querySelectorAll('#se-body input[name=se-ok]:checked')).map(el => Number(el.value)).sort((a, b) => a - b);
  if (opts.some(o => !o)) return fail('Ninguna opción puede quedar vacía.');
  if (new Set(opts.map(sbNorm)).size !== opts.length) return fail('Hay dos opciones iguales.');
  if (q.type === 'single' && ans.length !== 1) return fail('Marca una opción correcta.');
  if (q.type === 'multi' && (ans.length < 2 || ans.length >= opts.length)) return fail('Marca al menos dos opciones correctas (y deja alguna incorrecta).');
  keyChanged = ans.join(',') !== q.ans.slice().sort((a, b) => a - b).join(',');
  next = { opts, ans };
  if (q.type === 'multi') {
   next.select = ans.length;
   next.q = text.replace(/\(Elige (?:dos|tres|cuatro|\d+)\.?\)/i, `(Elige ${['', '', 'dos', 'tres', 'cuatro'][ans.length] || ans.length}.)`);
  }
 } else if (q.type === 'match') {
  const choices = Array.from(document.querySelectorAll('#se-body .se-choice')).map(el => el.value.replace(/\s+/g, ' ').trim());
  const prompts = Array.from(document.querySelectorAll('#se-body .se-prompt')).map(el => el.value.replace(/\s+/g, ' ').trim());
  const picks = Array.from(document.querySelectorAll('#se-body .se-pair-ans')).map(el => Number(el.value));
  if (choices.some(c => !c)) return fail('Ningún concepto puede quedar vacío.');
  if (new Set(choices.map(sbNorm)).size !== choices.length) return fail('Hay dos conceptos iguales.');
  if (prompts.some(p => !p)) return fail('Ninguna descripción puede quedar vacía.');
  if (new Set(picks).size !== picks.length) return fail('Cada concepto solo puede ir con una descripción.');
  const oldPicks = q.pairs.map(p => q.choices.indexOf(p.ans));
  keyChanged = picks.join(',') !== oldPicks.join(',');
  next = { choices, pairs: prompts.map((p, i) => ({ prompt: p, ans: choices[picks[i]] })) };
 }
 const exp = document.getElementById('se-exp').value.trim();
 const hint = document.getElementById('se-hint').value.trim();
 // Confirmación antes de cambiar la pregunta o sus respuestas
 const draft = seCollectDraft();
 const ok = await showConfirmDialog({
  title: `¿Seguro que quieres modificar la pregunta Q#${q.id}?`,
  message: keyChanged
   ? 'Has cambiado la respuesta correcta. Se guardará la pregunta con sus nuevas respuestas y se reiniciará su progreso (lo que respondiste antes ya no vale).'
   : 'Se guardarán los cambios en el enunciado, las respuestas, la explicación y la pista de esta pregunta.',
  confirmText: 'Sí, modificar',
  danger: keyChanged
 });
 if (!ok) { seRestoreDraft(draft); return; }
 if (!seSubject() || !s.questions.includes(q)) return;
 Object.assign(q, next);
 q.q = prefix + (next.q || text);
 q.exp = exp;
 q.hint = hint;
 // Si cambia la respuesta correcta, lo que se respondió antes ya no vale: se reinicia esa pregunta
 if (keyChanged) seResetQuestionProgress(s.id, [q.id], false);
 if (!s.custom && !q._beAdded) beMarkEdited(s, q.id);
 if (!sePersist(s)) return;
 seSetMark(s.id, q.id, false); // ya está corregida
 seState.view = 'main'; seState.qid = null; seState.err = ''; seState.qSnapFor = null;
 seRender();
 showToast(keyChanged ? '✅ Pregunta guardada · su progreso se ha reiniciado porque cambió la respuesta' : '✅ Pregunta guardada', keyChanged ? 5000 : 2500);
}

function seCollectDraft() {
 return Array.from(document.querySelectorAll('#se-body input, #se-body textarea, #se-body select')).map(el => (el.type === 'radio' || el.type === 'checkbox') ? el.checked : el.value);
}
function seRestoreDraft(vals) {
 Array.from(document.querySelectorAll('#se-body input, #se-body textarea, #se-body select')).forEach((el, i) => {
  if (vals[i] === undefined) return;
  if (el.type === 'radio' || el.type === 'checkbox') el.checked = vals[i]; else el.value = vals[i];
 });
 seSyncPairSelects();
}

// Quita el rastro de unas preguntas en el progreso y en las sesiones de todos los perfiles
function seResetQuestionProgress(sid, ids, removed) {
 const gone = new Set(ids.map(Number));
 Object.values(appStore.users || {}).forEach(u => {
  const sp = u.subjects && u.subjects[sid];
  if (sp) {
   ids.forEach(id => {
    if (sp.questionStats) delete sp.questionStats[id];
    if (removed && sp.trapQuestions) delete sp.trapQuestions[id];
    if (removed && sp.questionNotes) delete sp.questionNotes[id];
   });
  }
  const ss = u.sessions && u.sessions[sid];
  if (!ss) return;
  ['answers', 'checked', 'hintVisible', 'noteOpen', 'shuffledOptMaps'].concat(removed ? ['flagged'] : []).forEach(k => {
   if (ss[k]) ids.forEach(id => { delete ss[k][id]; });
  });
  if (removed) {
   const curId = Array.isArray(ss.filteredIds) ? ss.filteredIds[ss.currentIndex] : null;
   ss.sessionIds = (ss.sessionIds || []).filter(id => !gone.has(Number(id)));
   ss.filteredIds = (ss.filteredIds || []).filter(id => !gone.has(Number(id)));
   if (!ss.sessionIds.length) { delete u.sessions[sid]; return; }
   const keep = ss.filteredIds.indexOf(curId);
   ss.currentIndex = keep >= 0 ? keep : Math.min(ss.currentIndex || 0, Math.max(0, ss.filteredIds.length - 1));
  }
 });
}

// Origen de una pregunta: banco original, importada con IA o generada desde «Mis apuntes»
// Generada desde apuntes: lleva la marca fromNotesAt o, si es antigua y no la tiene, el texto típico «En tus apuntes de…»
function seIsGenerated(q) { return !!q && (!!q.fromNotesAt || (!q.fromAiAt && /^En tus apuntes de\b/.test(seStripNum(q.q).trim()))); }
function seOrigin(q) { return seIsGenerated(q) ? 'notes' : q.fromAiAt ? 'ai' : 'orig'; }

// Generadas desde apuntes que repiten otra pregunta (mismo enunciado) ya presente antes en el banco; se conserva la primera
function seDuplicateGenerated(s) {
 const key = q => {
  const t = sbNorm(seStripNum(q.q));
  return q.type === 'single' || !q.type ? t : t + '|' + sbNorm(String(q.exp || '')).slice(0, 120);
 };
 const seen = new Set(), dups = [];
 (s.questions || []).forEach(q => {
  const k = key(q);
  if (seen.has(k)) { if (seIsGenerated(q)) dups.push(q); } else seen.add(k);
 });
 return dups;
}

// Quita en bloque las preguntas generadas desde apuntes (solo esas: nunca el banco original ni las de IA)
async function seCleanGenerated(mode) {
 const s = seSubject();
 if (!s) return;
 const gone = mode === 'dup' ? seDuplicateGenerated(s) : s.questions.filter(q => seIsGenerated(q) && (mode === 'all' || sbQuestionLooksCut(q)));
 if (!gone.length) { showToast('No hay preguntas que quitar'); return; }
 if (gone.length >= s.questions.length) { showToast('⚠️ La asignatura tiene que conservar al menos una pregunta.', 5000); return; }
 const ok = await showConfirmDialog({ title: mode === 'all' ? `¿Quitar las ${gone.length} preguntas generadas desde apuntes?` : mode === 'dup' ? `¿Quitar ${gone.length} pregunta${gone.length === 1 ? '' : 's'} duplicada${gone.length === 1 ? '' : 's'}? Se conserva la primera de cada una.` : `¿Quitar ${gone.length} pregunta${gone.length === 1 ? '' : 's'} cortada${gone.length === 1 ? '' : 's'}?`,
  message: `Se quitan de la asignatura junto con su progreso, sus notas y sus marcas. Tu banco original y las preguntas importadas con IA no se tocan. No se puede deshacer.`, confirmText: 'Quitar' });
 if (!ok) return;
 const ids = new Set(gone.map(q => q.id));
 s.questions = s.questions.filter(q => !ids.has(q.id));
 seResetQuestionProgress(s.id, [...ids], true);
 if (!sePersist(s)) return;
 ids.forEach(id => seSetMark(s.id, id, false));
 seRender();
 showToast(`🧹 ${ids.size} pregunta${ids.size === 1 ? '' : 's'} quitada${ids.size === 1 ? '' : 's'}`);
}

async function seDeleteQuestion(qid) {
 const s = seSubject();
 const q = s && s.questions.find(x => x.id === qid);
 if (!q) return;
 if (s.questions.length <= 1) { showToast('⚠️ La asignatura tiene que conservar al menos una pregunta. Si no la quieres, elimina la asignatura.', 5000); return; }
 const ok = await showConfirmDialog({ title: `¿Eliminar la pregunta Q#${q.id}?`, message: `«${seStripNum(q.q).slice(0, 160)}»\n\nSe quita de la asignatura junto con su progreso, su nota y sus marcas. No se puede deshacer.`, confirmText: 'Eliminar pregunta' });
 if (!ok) return;
 s.questions = s.questions.filter(x => x.id !== qid);
 seResetQuestionProgress(s.id, [qid], true);
 if (!sePersist(s)) return;
 seSetMark(s.id, qid, false);
 seState.view = 'main'; seState.qid = null; seState.err = ''; seState.qSnapFor = null;
 seRender();
 showToast(`🗑️ Pregunta Q#${qid} eliminada`);
}

// Botón «Para editar» en la barra de la pregunta: solo en las asignaturas creadas
(function initSubjectEditor() {
 const baseRenderAll = renderAll;
 renderAll = function () {
  const r = baseRenderAll.apply(this, arguments);
  seSyncEditMarkBtn();
  return r;
 };
})();

// ---------- Selección múltiple para eliminar varias preguntas a la vez ----------
function seSelBarHtml() {
 return `<div class="se-selbar" id="se-selbar"></div>`;
}
function seUpdateSelBar() {
 const bar = document.getElementById('se-selbar');
 if (!bar) return;
 const n = (seState.sel || []).length;
 bar.innerHTML = `<button type="button" class="nt-btn" onclick="seSelAll(true)">Marcar las ${seShown.length} que se ven</button>
  <button type="button" class="nt-btn" onclick="seSelAll(false)">Desmarcar</button>
  <button type="button" class="nt-btn nt-btn-danger" ${n ? '' : 'disabled'} onclick="seDeleteSelected()">🗑️ Eliminar ${n} seleccionada${n === 1 ? '' : 's'}</button>`;
}
function seToggleSel() { seState.selMode = !seState.selMode; seState.sel = []; seRender(); }
function seTogglePick(id, on) {
 const set = new Set(seState.sel || []);
 on ? set.add(id) : set.delete(id);
 seState.sel = [...set]; seUpdateSelBar();
}
function seSelAll(on) { seState.sel = on ? seShown.slice() : []; seRenderList(); }
async function seDeleteSelected() {
 const s = seSubject();
 const ids = (seState.sel || []).filter(id => s.questions.some(q => q.id === id));
 if (!s || !ids.length) return;
 if (ids.length >= s.questions.length) { showToast('⚠️ La asignatura tiene que conservar al menos una pregunta.', 5000); return; }
 const nOrig = s.questions.filter(q => ids.includes(q.id) && seOrigin(q) === 'orig').length;
 const ok = await showConfirmDialog({ title: `¿Eliminar ${ids.length} pregunta${ids.length === 1 ? '' : 's'}?`,
  message: `Se quitan de la asignatura junto con su progreso, notas y marcas.${nOrig ? ` Incluye ${nOrig} del banco original.` : ''} No se puede deshacer.`, confirmText: 'Eliminar' });
 if (!ok) return;
 const set = new Set(ids);
 s.questions = s.questions.filter(q => !set.has(q.id));
 seResetQuestionProgress(s.id, ids, true);
 if (!sePersist(s)) return;
 ids.forEach(id => seSetMark(s.id, id, false));
 seState.sel = []; seState.selMode = false;
 seRender();
 showToast(`🗑️ ${ids.length} pregunta${ids.length === 1 ? '' : 's'} eliminada${ids.length === 1 ? '' : 's'}`);
}
