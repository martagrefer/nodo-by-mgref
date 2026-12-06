// Modo estudio: estudio guiado por temas con apuntes, conceptos/siglas y dudas.
// Datos en getSubjProfile().studyMode (viajan en las copias .json). Script clásico (ámbito global).
const SM_EMPTY = () => ({ points: {}, concepts: {}, customConcepts: {}, lastPointId: null });
let smState = null; // { tab, module, idx, filter, doubtMod, scope, ai:{text,result,open} }
let smCur = []; // temario cargado: [{id,title,module,order,docId,html,text,concepts}]

function smGet() {
 const sp = getSubjProfile();
 const o = sp.studyMode && typeof sp.studyMode === 'object' ? sp.studyMode : (sp.studyMode = SM_EMPTY());
 ['points', 'concepts', 'customConcepts'].forEach(k => { if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) o[k] = {}; });
 if (typeof o.lastPointId !== 'string') o.lastPointId = null;
 return o;
}
function smSave() { try { saveState(); } catch (e) { /* sin guardar */ } }
function smStatusOk(s) { return s === 'understood' || s === 'doubt' ? s : 'unseen'; }

// Resumen síncrono de dudas desde appStore (sin cargar apuntes): { total, points, concepts, byModule:{m:n} }
function smGetDoubtsSummary(subjectId) {
 const out = { total: 0, points: 0, concepts: 0, byModule: {} };
 try {
  const up = appStore.users[appStore.activeUserId];
  const sp = up && up.subjects && up.subjects[subjectId || getCurrentSubjectConfig().id];
  const o = sp && sp.studyMode;
  if (!o) return out;
  const add = (e, k) => { if (e && e.status === 'doubt') { out.total++; out[k]++; const m = Number(e.module) || 0; out.byModule[m] = (out.byModule[m] || 0) + 1; } };
  Object.values(o.points || {}).forEach(e => add(e, 'points'));
  Object.values(o.concepts || {}).forEach(e => add(e, 'concepts'));
 } catch (e) { /* sin datos */ }
 return out;
}

// ---------- Temario ----------
async function smBuildCurriculum() {
 let docs = [];
 try { docs = await notesLoad(true) || []; } catch (e) { docs = []; }
 const pts = docs.filter(d => d && (d.order === undefined || d.order >= 0) && String(d.html || '').trim()).map(d => ({
  id: d.id, docId: d.id, title: d.title || d.fileName || 'Apunte', module: parseInt(d.module, 10) || 0, order: Number.isFinite(d.order) ? d.order : 0, addedAt: d.addedAt || 0, html: d.html || ''
 }));
 const key = m => m === 0 ? 1e9 : m;
 pts.sort((a, b) => key(a.module) - key(b.module) || a.addedAt - b.addedAt || a.order - b.order);
 pts.forEach(p => { p.concepts = smExtractPointConcepts(p); });
 return pts;
}

function smExtractPointConcepts(p) {
 const res = [], seen = new Set();
 const push = (term, exp) => {
  term = String(term || '').replace(/\s+/g, ' ').trim();
  if (!term) return;
  const n = sbNorm(term);
  if (!n || seen.has(n)) return;
  seen.add(n);
  res.push({ term, norm: n, exp: String(exp || '').replace(/\s+/g, ' ').trim().slice(0, 400), custom: false });
 };
 try {
  const items = sbItems(glDocBlocks(p));
  sbExtractDefs(items, p.module).forEach(d => push(d.term, d.desc));
  const acrs = [];
  sbExtractAcronyms(items.map(x => x.text).join(' '), p.module, acrs);
  acrs.forEach(a => push(a.acr, a.exp));
  p.text = items.map(x => x.text).join('\n');
 } catch (e) { p.text = p.text || ''; }
 const cc = (smGet().customConcepts[p.id] || []);
 cc.forEach(c => { const n = sbNorm(c.term); if (n && !seen.has(n)) { seen.add(n); res.push({ term: c.term, norm: n, exp: c.exp || '', custom: true }); } });
 return res;
}

// ---------- Apertura / cierre ----------
function smEnsureModal() {
 let m = document.getElementById('sm-modal');
 if (m) return m;
 m = document.createElement('div');
 m.id = 'sm-modal';
 m.className = 'hidden';
 m.innerHTML = `<div class="nt-panel" role="dialog" aria-modal="true" aria-labelledby="sm-title">
  <div class="nt-head"><div><h3 id="sm-title">Modo estudio</h3><p id="sm-sub"></p></div>
  <div class="nt-head-actions"><button class="nt-close" onclick="closeStudyMode()" aria-label="Cerrar">✕</button></div></div>
  <div class="sm-tabs" role="tablist"><button type="button" id="sm-tab-study" onclick="smTab('study')">📖 Estudiar por temas</button><button type="button" id="sm-tab-doubts" onclick="smTab('doubts')">⚠ Mis dudas y notas</button></div>
  <div id="sm-body" class="sm-body"></div></div>`;
 document.body.appendChild(m);
 return m;
}
function isStudyModeOpen() { const m = document.getElementById('sm-modal'); return !!m && !m.classList.contains('hidden'); }

async function openStudyMode(opts) {
 opts = opts || {};
 const m = smEnsureModal();
 m.classList.remove('hidden'); m.classList.add('flex');
 smState = { tab: opts.filter === 'doubt' ? 'doubts' : 'study', module: null, idx: 0, doubtMod: opts.module !== undefined ? String(opts.module) : 'all', scope: 'all', ai: { text: '', result: null, open: false } };
 document.getElementById('sm-body').innerHTML = '<p class="sm-empty">Cargando tus apuntes…</p>';
 smCur = await smBuildCurriculum();
 const o = smGet();
 let start = smCur.findIndex(p => p.id === o.lastPointId);
 if (opts.module !== undefined) { const f = smCur.findIndex(p => String(p.module) === String(opts.module)); if (f >= 0) start = f; }
 smState.idx = start >= 0 ? start : 0;
 if (smCur[smState.idx]) smState.module = smCur[smState.idx].module;
 smRender();
}
function closeStudyMode() {
 const m = document.getElementById('sm-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
}
function smTab(t) { if (smState) { smState.tab = t; smRender(); } }

function smModLabel(mod) { return mod ? `${reviewModuleTag(mod)}${mod}` : 'Sin tema'; }
function smModName(mod) {
 const cfg = getCurrentSubjectConfig();
 if (!mod) return 'Sin tema';
 return String((cfg.moduleNames || {})[mod] || `Tema ${mod}`);
}
function smTopicTitle(mod) { return mod ? `${smModLabel(mod)} · ${smModName(mod).replace(/^(Módulo|Modulo|Tema)\s*\d+\s*[:.\-–—]\s*/i, '')}` : 'Sin tema'; }

function smRender() {
 if (!smState) return;
 const sub = document.getElementById('sm-sub');
 const sum = smGetDoubtsSummary();
 if (sub) sub.textContent = `${getCurrentSubjectConfig().shortName} · ${sum.total ? `${sum.total} con dudas` : `${smCur.length} punto${smCur.length === 1 ? '' : 's'} de apuntes`}`;
 ['study', 'doubts'].forEach(t => { const b = document.getElementById('sm-tab-' + t); if (b) b.classList.toggle('is-on', smState.tab === t); });
 const body = document.getElementById('sm-body');
 if (!body) return;
 if (!smCur.length) {
  body.innerHTML = `<div class="sm-empty"><p>Esta asignatura aún no tiene apuntes. Añade tus .docx o .pdf y aquí podrás estudiarlos punto por punto, marcando lo que entiendes y lo que te genera dudas.</p>
   <button type="button" class="nt-btn nt-btn-primary" onclick="smGoNotes()">📚 Añadir apuntes</button></div>`;
  return;
 }
 body.innerHTML = smState.tab === 'study' ? smStudyHtml() : smDoubtsHtml();
}
function smGoNotes() { closeStudyMode(); if (typeof toggleNotesModal === 'function') toggleNotesModal(true); }

// ---------- Estudiar por temas ----------
function smMods() { return [...new Set(smCur.map(p => p.module))]; }
function smProgressOf(list) {
 const o = smGet();
 let u = 0, d = 0;
 list.forEach(p => { const s = smStatusOk((o.points[p.id] || {}).status); if (s === 'understood') u++; else if (s === 'doubt') d++; });
 return { u, d, n: list.length - u - d };
}
function smStudyHtml() {
 const o = smGet();
 const p = smCur[smState.idx] || smCur[0];
 const inMod = smCur.filter(x => x.module === p.module);
 const prog = smProgressOf(inMod);
 const tot = inMod.length || 1;
 const pos = inMod.indexOf(p) + 1;
 const e = o.points[p.id] || {};
 const st = smStatusOk(e.status);
 const opts = smMods().map(m => `<option value="${m}" ${m === p.module ? 'selected' : ''}>${escapeHtml(smTopicTitle(m))}</option>`).join('');
 const cons = p.concepts.map(c => {
  const k = `${p.id}::${c.norm}`;
  const cs = smStatusOk((o.concepts[k] || {}).status);
  return `<div class="sm-concept is-${cs}"><div class="sm-concept-t"><b>${escapeHtml(c.term)}</b>${c.exp ? `<span>${escapeHtml(c.exp)}</span>` : ''}</div>
   <div class="sm-concept-b"><button type="button" class="sm-mini ${cs === 'understood' ? 'is-on' : ''}" onclick="smMarkConcept(${smJs(p.id)},${smJs(c.norm)},'understood')">✅ Entendido</button><button type="button" class="sm-mini sm-mini-doubt ${cs === 'doubt' ? 'is-on' : ''}" onclick="smMarkConcept(${smJs(p.id)},${smJs(c.norm)},'doubt')">❓ Con dudas</button></div></div>`;
 }).join('');
 return `<div class="sm-pad">
  <label class="sm-lbl">Tema<select class="se-sel" onchange="smPickModule(this.value)">${opts}</select></label>
  <div class="sm-prog" role="progressbar" aria-valuenow="${prog.u}" aria-valuemax="${inMod.length}"><span class="is-ok" style="width:${prog.u / tot * 100}%"></span><span class="is-doubt" style="width:${prog.d / tot * 100}%"></span></div>
  <p class="sm-prog-t">✅ ${prog.u} entendidos · ❓ ${prog.d} con dudas · ⏳ ${prog.n} pendientes · punto ${pos} de ${inMod.length}</p>
  <h4 class="sm-point-t">${escapeHtml(p.title)}</h4>
  <div class="sm-content nt-doc">${p.html}</div>
  <div class="sm-actions"><button type="button" class="sm-btn ${st === 'understood' ? 'is-on' : ''}" onclick="smMarkPoint('understood')">✅ Entendido</button><button type="button" class="sm-btn sm-btn-doubt ${st === 'doubt' ? 'is-on' : ''}" onclick="smMarkPoint('doubt')">❓ Con dudas</button></div>
  <label class="sm-lbl">📝 Nota de duda<textarea id="sm-note" class="se-ta" rows="2" placeholder="Qué no tienes claro de este punto…" onchange="smSaveNote(this.value)">${escapeHtml(e.note || '')}</textarea></label>
  <h5 class="sm-sec">🧩 Conceptos y siglas de este punto</h5>
  ${cons || '<p class="sm-prog-t">No he detectado conceptos ni siglas automáticamente. Puedes añadirlos tú.</p>'}
  <div id="sm-add-box"><button type="button" class="nt-btn" onclick="smAddConceptForm()">+ Añadir concepto</button></div>
  <div class="sm-nav"><button type="button" class="nt-btn" onclick="smMove(-1)" ${smState.idx <= 0 ? 'disabled' : ''}>← Anterior</button><button type="button" class="nt-btn nt-btn-primary" onclick="smMove(1)" ${smState.idx >= smCur.length - 1 ? 'disabled' : ''}>Siguiente →</button></div>
 </div>`;
}
function smJs(v) { return escapeHtml(JSON.stringify(String(v))); }

function smPickModule(v) {
 const f = smCur.findIndex(p => String(p.module) === String(v));
 if (f >= 0) { smState.idx = f; smRememberPoint(); smRender(); const b = document.getElementById('sm-body'); if (b) b.scrollTop = 0; }
}
function smRememberPoint() { const p = smCur[smState.idx]; if (p) { smGet().lastPointId = p.id; smSave(); } }
function smMove(d) {
 const n = smState.idx + d;
 if (n < 0 || n >= smCur.length) return;
 smState.idx = n; smRememberPoint(); smRender();
 const b = document.getElementById('sm-body'); if (b) b.scrollTop = 0;
}
function smMarkPoint(status) {
 const p = smCur[smState.idx]; if (!p) return;
 const o = smGet();
 const note = (document.getElementById('sm-note') || {}).value;
 const e = o.points[p.id] || { note: '' };
 if (note !== undefined) e.note = note;
 e.status = e.status === status ? 'unseen' : status;
 e.module = p.module; e.title = p.title; e.updatedAt = Date.now();
 o.points[p.id] = e;
 o.lastPointId = p.id;
 smSave(); smRender();
}
function smSaveNote(v) {
 const p = smCur[smState.idx]; if (!p) return;
 const o = smGet();
 const e = o.points[p.id] || { status: 'unseen' };
 e.note = String(v || '').slice(0, 1000); e.module = p.module; e.title = p.title; e.updatedAt = Date.now();
 o.points[p.id] = e;
 smSave();
}
function smMarkConcept(pid, norm, status) {
 const p = smCur.find(x => x.id === pid); if (!p) return;
 const c = p.concepts.find(x => x.norm === norm); if (!c) return;
 const o = smGet();
 const k = `${pid}::${norm}`;
 const cur = o.concepts[k] || {};
 o.concepts[k] = { term: c.term, exp: c.exp, status: cur.status === status ? 'unseen' : status, custom: !!c.custom, module: p.module, pointId: pid, updatedAt: Date.now() };
 smSave(); smRenderKeepScroll();
}
function smRenderKeepScroll() { const b = document.getElementById('sm-body'); const t = b ? b.scrollTop : 0; smRender(); if (b) b.scrollTop = t; }
function smAddConceptForm() {
 const box = document.getElementById('sm-add-box'); if (!box) return;
 box.innerHTML = `<input id="sm-new-term" class="se-in" placeholder="Concepto o sigla" maxlength="80"><textarea id="sm-new-exp" class="se-ta" rows="2" placeholder="Qué significa (opcional)" maxlength="300"></textarea>
  <div class="sm-actions"><button type="button" class="nt-btn nt-btn-primary" onclick="smAddConcept()">Guardar</button><button type="button" class="nt-btn" onclick="smRenderKeepScroll()">Cancelar</button></div>`;
 const i = document.getElementById('sm-new-term'); if (i) i.focus();
}
function smAddConcept() {
 const p = smCur[smState.idx]; if (!p) return;
 const term = (document.getElementById('sm-new-term') || {}).value.trim();
 const exp = (document.getElementById('sm-new-exp') || {}).value.trim();
 if (!term) { showToast('Escribe el concepto', 2500); return; }
 const o = smGet();
 const list = o.customConcepts[p.id] || (o.customConcepts[p.id] = []);
 if (!list.some(c => sbNorm(c.term) === sbNorm(term))) list.push({ term: term.slice(0, 80), exp: exp.slice(0, 300) });
 smSave();
 p.concepts = smExtractPointConcepts(p);
 smRenderKeepScroll();
}

// ---------- Mis dudas y notas ----------
function smDoubtItems() {
 const o = smGet();
 const items = [];
 Object.entries(o.points).forEach(([id, e]) => { if (e && e.status === 'doubt') items.push({ kind: 'point', id, module: Number(e.module) || 0, title: e.title || (smCur.find(p => p.id === id) || {}).title || 'Punto', note: e.note || '' }); });
 Object.entries(o.concepts).forEach(([k, e]) => { if (e && e.status === 'doubt') items.push({ kind: 'concept', id: k, module: Number(e.module) || 0, title: e.term, exp: e.exp || '', pointId: e.pointId || k.split('::')[0], note: ((o.points[e.pointId || k.split('::')[0]] || {}).note) || '' }); });
 const key = m => m === 0 ? 1e9 : m;
 return items.sort((a, b) => key(a.module) - key(b.module));
}
function smDoubtsHtml() {
 const all = smDoubtItems();
 const f = smState.doubtMod;
 const items = f === 'all' ? all : all.filter(i => String(i.module) === f);
 const mods = [...new Set(all.map(i => i.module))];
 const sel = `<label class="sm-lbl">Tema<select class="se-sel" onchange="smState.doubtMod=this.value;smRender()"><option value="all">Todos los temas</option>${mods.map(m => `<option value="${m}" ${String(m) === f ? 'selected' : ''}>${escapeHtml(smTopicTitle(m))}</option>`).join('')}</select></label>`;
 const list = items.length ? items.map(i => `<div class="sm-doubt"><div class="sm-doubt-h"><span class="sm-tag">${escapeHtml(smModLabel(i.module))}</span><b>${i.kind === 'concept' ? '🧩 ' : '📖 '}${escapeHtml(i.title)}</b></div>
   ${i.exp ? `<p class="sm-doubt-p">${escapeHtml(i.exp)}</p>` : ''}${i.note ? `<p class="sm-doubt-n">📝 ${escapeHtml(i.note)}</p>` : ''}
   <div class="sm-actions"><button type="button" class="sm-mini" onclick="smGoPoint(${smJs(i.kind === 'concept' ? i.pointId : i.id)})">Ir al punto</button><button type="button" class="sm-mini is-on" onclick="smResolve(${smJs(i.kind)},${smJs(i.id)})">✅ Resuelto</button></div></div>`).join('')
  : `<p class="sm-empty">${all.length ? 'No hay dudas en este tema.' : 'No tienes dudas marcadas. Al estudiar un punto, pulsa «❓ Con dudas» y aparecerá aquí.'}</p>`;
 return `<div class="sm-pad">${sel}${list}${all.length ? smAiHtml(items.length) : ''}</div>`;
}
function smGoPoint(pid) {
 const i = smCur.findIndex(p => p.id === pid);
 if (i < 0) { showToast('Ese apunte ya no existe', 3000); return; }
 smState.idx = i; smState.tab = 'study'; smRememberPoint(); smRender();
}
function smResolve(kind, id) {
 const o = smGet();
 const e = kind === 'point' ? o.points[id] : o.concepts[id];
 if (e) { e.status = 'understood'; e.updatedAt = Date.now(); }
 smSave(); smRenderKeepScroll();
}

// ---------- IA sobre dudas ----------
function smAiHtml(nFiltered) {
 const a = smState.ai;
 const r = a.result;
 let res = '';
 if (r && r.error) res = `<p class="se-err">${escapeHtml(r.error)}</p>`;
 else if (r) res = smAiResultHtml(r);
 return `<h5 class="sm-sec">🤖 Preguntas con tu IA sobre mis dudas</h5>
  <p class="sm-prog-t">Genera instrucciones solo con lo que marcaste «Con dudas». Pégalas en tu IA y vuelve con su respuesta.</p>
  <label class="sm-lbl">Alcance<select class="se-sel" onchange="smState.scope=this.value">
   <option value="point" ${smState.scope === 'point' ? 'selected' : ''}>Este punto</option><option value="topic" ${smState.scope === 'topic' ? 'selected' : ''}>Este tema</option><option value="all" ${smState.scope === 'all' ? 'selected' : ''}>Todas mis dudas</option></select></label>
  <div class="sm-actions"><button type="button" class="nt-btn nt-btn-primary" onclick="smAiPrompt('copy')">📋 Copiar instrucciones</button><button type="button" class="nt-btn" onclick="smAiPrompt('download')">⬇ Descargar .txt</button></div>
  <label class="sm-lbl">Respuesta de tu IA (JSON)<textarea id="sm-ai-text" class="se-ta" rows="4" placeholder="Pega aquí el JSON…">${escapeHtml(a.text || '')}</textarea></label>
  <div class="sm-actions"><button type="button" class="nt-btn" onclick="smAiCheck()">Revisar respuesta</button><label class="nt-btn sm-file">Elegir archivo<input type="file" accept=".json,.txt,application/json,text/plain,*/*" onchange="smAiFile(this)" hidden></label></div>${res}`;
}
function smAiScope() {
 const items = smDoubtItems();
 const cur = smCur[smState.idx];
 if (smState.scope === 'point' && cur) return items.filter(i => (i.kind === 'point' ? i.id : i.pointId) === cur.id);
 if (smState.scope === 'topic' && cur) {
  const f = smState.doubtMod !== 'all' ? Number(smState.doubtMod) : cur.module;
  return items.filter(i => i.module === f);
 }
 return items;
}
function smAiBuildPrompt() {
 const cfg = getCurrentSubjectConfig();
 const items = smAiScope();
 if (!items.length) return null;
 const mods = Object.keys(cfg.moduleNames || {}).map(n => `${n}: ${String(cfg.moduleNames[n]).replace(/^(Módulo|Modulo|Tema)\s*\d+\s*[:.\-–—]\s*/i, '')}`);
 const firstMod = Object.keys(cfg.moduleNames || {})[0] || '1';
 const byPoint = {};
 items.forEach(i => { const pid = i.kind === 'concept' ? i.pointId : i.id; (byPoint[pid] = byPoint[pid] || { pid, module: i.module, title: '', point: false, concepts: [], note: '' }); const b = byPoint[pid]; if (i.kind === 'point') { b.point = true; b.title = i.title; } else b.concepts.push(i); if (i.note) b.note = i.note; });
 const blocks = Object.values(byPoint).map(b => {
  const p = smCur.find(x => x.id === b.pid);
  const title = b.title || (p && p.title) || 'Punto';
  const mod = b.module || Number(firstMod);
  const frag = p ? String(p.text || '').slice(0, 1800) : '';
  return [`### [módulo ${mod}] ${title}${b.point ? ' (punto con dudas)' : ''}`,
   ...(b.concepts.length ? ['Conceptos/siglas con dudas:', ...b.concepts.map(c => `- ${c.title}${c.exp ? ': ' + c.exp : ''}`)] : []),
   ...(b.note ? [`Mi nota de duda: ${b.note}`] : []),
   ...(frag ? ['Fragmento de mis apuntes:', frag] : [])].join('\n');
 });
 const modSet = new Set(Object.values(byPoint).map(b => b.module || Number(firstMod)));
 const have = (cfg.questions || []).filter(q => modSet.has(parseInt(q.module, 10))).slice(0, 80).map(q => `- ${String(q.q).replace(/^\d+\.\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 160)}`);
 const name = String(cfg.fullName || cfg.shortName).replace(/\s*\(desde tus apuntes\)$/, '');
 return [
  `Eres un profesor que prepara preguntas tipo test para la asignatura «${name}».`,
  'Quiero practicar SOLO lo que no tengo claro. Escribe entre 10 y 25 preguntas nuevas centradas en los puntos y conceptos con dudas de abajo, basadas en los fragmentos de mis apuntes.',
  '',
  'Módulos de la asignatura (usa su número en "module"):',
  ...mods,
  '',
  'Responde SOLO con un array JSON (sin texto antes ni después) con este formato:',
  '[',
  '  {"type": "single", "module": 1, "q": "Enunciado", "opts": ["Opción A", "Opción B", "Opción C", "Opción D"], "ans": [2], "exp": "Por qué es correcta", "whyNot": {"0": "Por qué la opción A es incorrecta", "1": "…", "3": "…"}, "hint": "Pista corta"},',
  '  {"type": "multi", "module": 2, "q": "Enunciado (Elige dos.)", "opts": ["A", "B", "C", "D", "E"], "ans": [0, 3], "exp": "…", "whyNot": {"1": "…", "2": "…", "4": "…"}, "hint": "…"},',
  '  {"type": "match", "module": 1, "q": "Empareja cada descripción con su concepto.", "pairs": [{"prompt": "Descripción 1", "ans": "Concepto 1"}, {"prompt": "Descripción 2", "ans": "Concepto 2"}, {"prompt": "Descripción 3", "ans": "Concepto 3"}], "exp": "…", "whyNot": {"c0": "Qué es realmente el Concepto 1", "c1": "…", "c2": "…"}, "hint": "…"}',
  ']',
  '',
  'Reglas:',
  '- "ans" son las posiciones de las opciones correctas empezando en 0.',
  '- "single": 4 opciones y 1 correcta. "multi": de 4 a 6 opciones y 2 o 3 correctas; di en el enunciado cuántas hay que elegir. "match": de 3 a 6 parejas con concepto ("ans") distinto.',
  '- Reparte la posición de la correcta. Opciones incorrectas creíbles y de longitud parecida. Sin «Todas las anteriores» ni «Ninguna de las anteriores».',
  '- "exp" obligatorio (1 a 3 frases). "whyNot" obligatorio: una entrada por cada opción incorrecta (clave = posición) y, en "match", "c0", "c1"… por cada concepto. "hint": pista corta que no diga la respuesta.',
  '- Usa en "module" el número indicado entre corchetes en cada punto.',
  '- En español. No copies preguntas de exámenes oficiales ni de libros con derechos de autor.',
  ...(have.length ? ['', `No repitas estas preguntas que ya tengo (${have.length}):`, ...have] : []),
  '',
  '=== MIS DUDAS Y APUNTES ===',
  blocks.join('\n\n')
 ].join('\n');
}
async function smAiPrompt(how) {
 const prompt = smAiBuildPrompt();
 if (!prompt) { showToast('No hay dudas en ese alcance', 3000); return; }
 const cfg = getCurrentSubjectConfig();
 if (how === 'download') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([prompt + '\n'], { type: 'text/plain;charset=utf-8' }));
  a.download = `dudas_IA_${fileSafeName(cfg.shortName, 'asignatura')}.txt`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  showToast('Instrucciones descargadas: pégalas en tu IA', 4000);
  return;
 }
 let ok = false;
 try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(prompt); ok = true; } } catch (e) { ok = false; }
 if (!ok) {
  try { const ta = document.createElement('textarea'); ta.value = prompt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta); } catch (e) { ok = false; }
 }
 showToast(ok ? 'Instrucciones copiadas: pégalas en tu IA' : 'No pude copiarlas: usa «Descargar .txt»', 4500);
}
function smAiFile(input) {
 const f = input.files && input.files[0];
 if (!f) return;
 if (f.size > 3 * 1024 * 1024) { smState.ai.result = { error: 'El archivo es demasiado grande (máx. 3 MB).' }; smRenderKeepScroll(); return; }
 const r = new FileReader();
 r.onload = () => { smState.ai.text = String(r.result || ''); smAiCheck(); };
 r.readAsText(f);
}
function smAiCheck() {
 const el = document.getElementById('sm-ai-text');
 if (el) smState.ai.text = el.value;
 const txt = (smState.ai.text || '').trim();
 const cfg = getCurrentSubjectConfig();
 if (!txt) smState.ai.result = { error: 'Pega primero la respuesta de tu IA o elige un archivo.' };
 else {
  const list = seAiParse(txt);
  if (!list) smState.ai.result = { error: 'No encuentro preguntas en formato JSON. Pide a tu IA que responda solo con el array JSON.' };
  else if (!list.length) smState.ai.result = { error: 'La lista de preguntas está vacía.' };
  else { const v = seAiValidate(list, cfg); v.keep = v.ok.map(() => true); smState.ai.result = v; }
 }
 smRenderKeepScroll();
}
function smAiResultHtml(r) {
 const cards = r.ok.map((q, i) => {
  const on = r.keep[i];
  const body = q.type === 'match'
   ? (q.pairs || []).map(p => `<li>${escapeHtml(p.prompt)} → <b>${escapeHtml(p.ans)}</b></li>`).join('')
   : (q.opts || []).map((o, j) => `<li class="${(q.ans || []).includes(j) ? 'is-right' : ''}">${escapeHtml(o)}</li>`).join('');
  return `<div class="sm-q ${on ? '' : 'is-off'}"><div class="sm-q-h"><span class="sm-tag">${escapeHtml(q.type)} · ${escapeHtml(smModLabel(q.module))}</span><b>${escapeHtml(q.q)}</b></div>
   <ul class="sm-q-l">${body}</ul>${q.exp ? `<p class="sm-doubt-p">💡 ${escapeHtml(q.exp)}</p>` : ''}
   <div class="sm-actions"><button type="button" class="sm-mini ${on ? 'is-on' : ''}" onclick="smAiToggle(${i},true)">✅ Aprobar</button><button type="button" class="sm-mini sm-mini-doubt ${on ? '' : 'is-on'}" onclick="smAiToggle(${i},false)">🗑 Descartar</button></div></div>`;
 }).join('');
 const n = r.keep.filter(Boolean).length;
 const bad = r.bad && r.bad.length ? `<p class="se-note">${r.bad.length} pregunta${r.bad.length === 1 ? '' : 's'} no válida${r.bad.length === 1 ? '' : 's'} (repetidas o con formato incorrecto) se han ignorado.</p>` : '';
 return `${bad}${cards || '<p class="se-err">Ninguna pregunta válida.</p>'}${n ? `<div class="sm-actions"><button type="button" class="nt-btn nt-btn-primary" onclick="smAiSave()">Guardar ${n} aprobada${n === 1 ? '' : 's'}</button></div>` : ''}`;
}
function smAiToggle(i, on) {
 const r = smState.ai.result;
 if (r && r.keep) { r.keep[i] = on; smRenderKeepScroll(); }
}
function smAiSave() {
 const r = smState.ai.result;
 const cfg = getCurrentSubjectConfig();
 if (!r || !r.ok) return;
 const sel = r.ok.filter((q, i) => r.keep[i]);
 if (!sel.length) return;
 const modName = n => String((cfg.moduleNames || {})[n] || `Módulo ${n}`).replace(/^(Módulo|Modulo|Tema)\s*\d+:\s*/, '');
 let maxId = (cfg.questions || []).reduce((m, q) => Math.max(m, Number(q.id) || 0), 0);
 const now = Date.now();
 const added = sel.map(q => { maxId++; return { ...q, id: maxId, q: `${maxId}. ${q.q}`, topic: modName(q.module), fromAiAt: now, ...(cfg.custom ? {} : { _beAdded: true }) }; });
 const prevIds = cfg.questions.map(q => q.id);
 const before = cfg.questions;
 cfg.questions = [...cfg.questions, ...added];
 if (!sePersist(cfg)) { cfg.questions = before; return; }
 try { if (typeof seAddToOpenSessions === 'function') seAddToOpenSessions(cfg.id, prevIds, added.map(q => q.id)); } catch (e) { /* sin sesiones */ }
 smState.ai = { text: '', result: null, open: false };
 smRenderKeepScroll();
 showToast(`✅ ${added.length} pregunta${added.length === 1 ? '' : 's'} de tus dudas añadida${added.length === 1 ? '' : 's'}`, 4500);
}

// Píldora clicable «❓ X dudas en apuntes» para un tema del plan (no es <button>: va dentro de otros botones)
function smDoubtPill(m) {
 const n = m && m.doubts;
 if (!n) return '';
 const arg = escapeHtml(JSON.stringify({ module: m.module, filter: 'doubt' }));
 return `<span class="home-plan-pill is-fail sm-pill" role="button" tabindex="0" onclick="event.stopPropagation();openStudyMode(${arg})" onkeydown="if(event.key==='Enter'){event.stopPropagation();openStudyMode(${arg})}" title="Abrir tus dudas de este tema en Modo estudio">❓ ${n} duda${n === 1 ? '' : 's'} en apuntes</span>`;
}
