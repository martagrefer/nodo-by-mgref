// ---------------------------------------------------------------------------
// GLOSARIO de términos y siglas (aparte de las chuletas) y
// «Ampliar desde mis apuntes»: vuelve a leer los apuntes guardados de la
// asignatura y añade las chuletas y términos que todavía no estén.
// Lo añadido se guarda en el perfil (sale en la copia de seguridad .json).
// ---------------------------------------------------------------------------
const GL_BUILTIN_SRC = {}; // Nodo no incluye glosarios de serie: solo los tuyos
const glBuiltinCache = {};
let glState = { tab: 'all', block: 'all', sort: 'blocks', q: '' };

function glNorm(t) { return sbNorm(String(t || '').replace(/\([^)]*\)/g, ' ')).trim(); }
function glMath(s) {
 return String(s || '').replace(/\$([^$]+)\$/g, (m, x) => x.replace(/\\rightarrow/g, '→').replace(/\\leftarrow/g, '←').replace(/\\ge(q)?/g, '≥').replace(/\\le(q)?/g, '≤').replace(/\\times/g, '×').replace(/\\/g, '').trim());
}
function glPlain(s) { return glMath(s).replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\s+/g, ' ').trim(); }
// Markdown en línea mínimo y seguro: **negrita**, *cursiva*, `código`
function glFmt(s) {
 let t = escapeHtml(glMath(s));
 t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
 t = t.replace(/\*\*\*([^*]+)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*)\*/g, '<i>$1</i>');
 return t;
}
// «PII (*Personally Identifiable Information*)» → término PII + expansión
function glSplitHead(head) {
 const h = glMath(head).trim();
 const m = h.match(/^(.+?)\s*\((.+)\)$/);
 if (m && (m[1].match(/\(/g) || []).length === (m[1].match(/\)/g) || []).length) return { term: glPlain(m[1]), exp: glPlain(m[2]) };
 return { term: glPlain(h), exp: '' };
}
function glIsAcr(term) {
 const words = String(term || '').replace(/\([^)]*\)/g, ' ').split(/[\s,\/]+/).filter(w => w && !/^(y|e|o|vs\.?|and|or|&)$/i.test(w));
 if (!words.length || words.length > 5) return false;
 return words.every(w => {
  const letters = w.replace(/[^A-Za-z]/g, '');
  const ups = w.replace(/[^A-Z]/g, '').length;
  return ups >= 2 && letters.length && ups / letters.length >= 0.6 && !/[a-z]{4,}/.test(w);
 });
}

// Formato .md: «## Bloque», «### Sub-bloque» y viñetas «* **Término (*Expansión*):** definición»
function glParseMd(md) {
 const out = [];
 let block = '', sub = '', parent = null;
 String(md || '').replace(/\r/g, '').split('\n').forEach(raw => {
  if (/^#\s/.test(raw)) return;
  const h3 = raw.match(/^###\s+(.+)/);
  if (h3) { sub = glPlain(h3[1]); parent = null; return; }
  const h2 = raw.match(/^##\s+(.+)/);
  if (h2) { block = glPlain(h2[1]).replace(/^\d+[.)]\s*/, ''); sub = ''; parent = null; return; }
  const li = raw.match(/^(\s*)[*\-+]\s+(.+)$/);
  if (!li) return;
  const depth = li[1].replace(/\t/g, '  ').length >= 2 ? 1 : 0;
  const body = li[2].trim();
  const m = body.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  let head = m ? m[1].trim() : '', rest = m ? m[2].trim() : '';
  let ok = false;
  if (m) {
   if (/:$/.test(head)) { head = head.slice(0, -1).trim(); ok = true; }
   else if (/^:/.test(rest)) { rest = rest.slice(1).trim(); ok = true; }
  }
  if (!ok) { if (depth && parent) parent.extra.push(body); return; }
  const { term, exp } = glSplitHead(head);
  const e = { term, exp, def: rest, block: sub ? `${block} · ${sub}` : block, extra: [], kids: [] };
  if (depth && parent) { e.parent = parent.term; parent.kids.push(term); } else parent = e;
  out.push(e);
 });
 return out.map(e => {
  let def = e.def;
  if (e.extra.length) def = (def ? def + ' ' : '') + e.extra.join(' ');
  if (!def && e.kids.length) def = 'Incluye: ' + e.kids.join(', ') + '.';
  const r = { term: e.term, exp: e.exp, def, block: e.block || 'General' };
  if (e.parent) r.parent = e.parent;
  return r;
 }).filter(e => e.term && e.def);
}

function glBuiltin(sid) {
 const pk = typeof SUBJECTS_DB === 'object' && SUBJECTS_DB[sid];
 if (pk && Array.isArray(pk.glossary) && pk.glossary.length) return pk.glossary.map(e => ({ ...e, src: 'base' })); // glosario del paquete .zip
 if (glBuiltinCache[sid]) return glBuiltinCache[sid];
 const el = GL_BUILTIN_SRC[sid] && document.getElementById(GL_BUILTIN_SRC[sid]);
 glBuiltinCache[sid] = el ? glParseMd(el.textContent).map(e => ({ ...e, src: 'base' })) : [];
 return glBuiltinCache[sid];
}
function glUserList() {
 const sp = getSubjProfile();
 if (!Array.isArray(sp.glossary)) sp.glossary = [];
 sp.glossary = sp.glossary.filter(e => e && typeof e === 'object' && typeof e.term === 'string');
 return sp.glossary;
}
function glAll() {
 const seen = new Set();
 const out = [];
 [...glBuiltin(getCurrentSubjectConfig().id), ...glUserList()].forEach(e => {
  const k = glNorm(e.term) + '|' + (e.parent ? glNorm(e.parent) : '');
  if (!glNorm(e.term) || seen.has(k)) return;
  seen.add(k);
  out.push(e);
 });
 return out;
}
function glCount() { try { return glAll().length; } catch (e) { return 0; } }

function glEnsureModal() {
 if (document.getElementById('gl-modal')) return;
 const m = document.createElement('div');
 m.id = 'gl-modal';
 m.className = 'hidden';
 m.innerHTML = `
  <div class="nt-panel" role="dialog" aria-modal="true" aria-labelledby="gl-title">
   <div class="nt-head">
    <div><h3 id="gl-title">🔤 Glosario</h3><p id="gl-sub"></p></div>
    <div class="nt-head-actions"><button type="button" class="nt-close" onclick="closeGlossary()" aria-label="Cerrar">✕</button></div>
   </div>
   <div class="gl-bar">
    <input id="gl-q" class="se-in" type="search" placeholder="Busca un término, una sigla o una palabra de la definición…" oninput="glState.q=this.value; glRenderList();" aria-label="Buscar en el glosario">
    <select id="gl-block" class="se-sel" onchange="glState.block=this.value; glRenderList();" aria-label="Bloque"></select>
    <select id="gl-sort" class="se-sel" onchange="glState.sort=this.value; glRenderList();" aria-label="Orden">
     <option value="blocks">Por bloques</option><option value="az">De la A a la Z</option>
    </select>
   </div>
   <div class="gl-tabs" id="gl-tabs"></div>
   <div class="gl-list" id="gl-list"></div>
   <div class="gl-foot">
    <label class="nt-btn" style="cursor:pointer" title="Formato: «## Bloque» y viñetas «* **Término (*Expansión*):** definición»">⬆️ Importar glosario (.md)<input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" class="hidden" onchange="glImportMd(event)"></label>
    <button type="button" class="nt-btn cr-btn" onclick="crOpen()" title="Quita términos repetidos o cortados">🧹 Revisar repetidas/cortadas</button>
    <button type="button" class="nt-btn" onclick="glExportMd()">📄 Exportar (.md)</button>
    <button type="button" class="nt-btn nt-btn-primary" onclick="csExpandFromNotes()" title="Lee «Mis apuntes» de esta asignatura y añade al glosario (y a las chuletas) los términos y siglas que aún no estén">🔄 Ampliar glosario desde mis apuntes</button>
   </div>
  </div>`;
 document.body.appendChild(m);
}

function openGlossary() {
 glEnsureModal();
 glState = { tab: 'all', block: 'all', sort: glState.sort || 'blocks', q: '' };
 const m = document.getElementById('gl-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
 document.getElementById('gl-q').value = '';
 glRender();
}
function closeGlossary() {
 const m = document.getElementById('gl-modal');
 if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
 const h = document.getElementById('app-home');
 if (h && !h.classList.contains('hidden') && typeof renderAppHome === 'function') { try { renderAppHome(); } catch (e) {} }
}
function isGlossaryOpen() { const m = document.getElementById('gl-modal'); return !!(m && !m.classList.contains('hidden')); }

function glRender() {
 if (!isGlossaryOpen()) return;
 const cfg = getCurrentSubjectConfig();
 const all = glAll();
 document.getElementById('gl-title').textContent = `🔤 Glosario — ${cfg.shortName}`;
 const nAcr = all.filter(e => glIsAcr(e.term)).length;
 document.getElementById('gl-sub').textContent = all.length ? `${all.length} entradas · ${nAcr} siglas · ${all.length - nAcr} términos` : 'Términos y siglas de la asignatura';
 const blocks = [...new Set(all.map(e => e.block))];
 if (glState.block !== 'all' && !blocks.includes(glState.block)) glState.block = 'all';
 document.getElementById('gl-block').innerHTML = `<option value="all">Todos los bloques</option>` + blocks.map(b => `<option value="${escapeHtml(b)}" ${b === glState.block ? 'selected' : ''}>${escapeHtml(b.length > 60 ? b.slice(0, 59) + '…' : b)}</option>`).join('');
 document.getElementById('gl-sort').value = glState.sort;
 const nUser = glUserList().length;
 const tabs = [['all', `Todo (${all.length})`], ['acr', `Siglas (${nAcr})`], ['term', `Términos (${all.length - nAcr})`]];
 if (nUser) tabs.push(['mine', `📄 Añadidos por ti (${nUser})`]);
 document.getElementById('gl-tabs').innerHTML = tabs.map(([id, l]) => `<button type="button" class="gl-tab ${glState.tab === id ? 'is-on' : ''}" onclick="glState.tab='${id}'; glRender();">${escapeHtml(l)}</button>`).join('');
 glRenderList();
}

function glRenderList() {
 const box = document.getElementById('gl-list');
 if (!box) return;
 const all = glAll();
 if (!all.length) {
  box.innerHTML = `<div class="gl-empty">Esta asignatura aún no tiene glosario.<br>Pulsa <b>🔄 Ampliar glosario desde mis apuntes</b> para sacarlo de lo que tengas en «Mis apuntes», o <b>⬆️ Importar glosario (.md)</b> si ya tienes uno escrito.</div>`;
  return;
 }
 const q = sbNorm(glState.q || '');
 const list = all.filter(e => {
  if (glState.tab === 'acr' && !glIsAcr(e.term)) return false;
  if (glState.tab === 'term' && glIsAcr(e.term)) return false;
  if (glState.tab === 'mine' && e.src === 'base') return false;
  if (glState.block !== 'all' && e.block !== glState.block) return false;
  if (!q) return true;
  return sbNorm(`${e.term} ${e.exp} ${glPlain(e.def)} ${e.parent || ''}`).includes(q);
 });
 if (!list.length) { box.innerHTML = `<div class="gl-empty">No hay entradas que coincidan con «${escapeHtml(glState.q)}».</div>`; return; }
 const item = e => {
  const acr = glIsAcr(e.term);
  const del = e.src !== 'base' ? `<button type="button" class="gl-del" onclick="glDelete('${escapeHtml(glKey(e)).replace(/'/g, '&#039;')}')" title="Quitar del glosario">🗑️</button>` : '';
  return `<div class="gl-item ${e.parent && glState.sort === 'blocks' && !q ? 'is-child' : ''}">
   <div class="gl-head"><span class="gl-term">${escapeHtml(e.term)}</span>${e.exp ? `<span class="gl-exp">${escapeHtml(e.exp)}</span>` : ''}
    <span class="gl-tag ${acr ? 'is-acr' : ''}">${acr ? 'Sigla' : 'Término'}</span>
    ${e.parent ? `<span class="gl-tag">dentro de ${escapeHtml(e.parent)}</span>` : ''}
    ${e.src === 'apuntes' ? '<span class="gl-tag is-src">📄 de tus apuntes</span>' : e.src === 'import' ? '<span class="gl-tag is-src">⬆️ importado</span>' : ''}${del}</div>
   <div class="gl-def">${glFmt(e.def)}</div>
  </div>`;
 };
 let html = '';
 if (glState.sort === 'az') {
  const sorted = list.slice().sort((a, b) => glPlain(a.term).localeCompare(glPlain(b.term), 'es', { sensitivity: 'base' }));
  let L = '';
  sorted.forEach(e => {
   const l = (sbNorm(e.term).charAt(0) || '#').toUpperCase();
   if (l !== L) { L = l; html += `<div class="gl-letter">${escapeHtml(/[A-Z]/.test(l) ? l : '#')}</div>`; }
   html += item(e);
  });
 } else {
  let B = null;
  list.forEach(e => {
   if (e.block !== B) { B = e.block; html += `<div class="gl-block">${escapeHtml(B)}</div>`; }
   html += item(e);
  });
 }
 box.innerHTML = html;
}

function glKey(e) { return glNorm(e.term) + '|' + (e.parent ? glNorm(e.parent) : ''); }
async function glDelete(key) {
 const list = glUserList();
 const e = list.find(x => glKey(x) === key);
 if (!e) return;
 if (!(await showConfirmDialog({ title: `¿Quitar «${e.term}» del glosario?`, message: 'Solo se quita de esta asignatura y perfil.', confirmText: 'Quitar' }))) return;
 const sp = getSubjProfile();
 sp.glossary = list.filter(x => x !== e);
 saveState();
 glRender();
}

function glAddEntries(entries, src) {
 const sp = getSubjProfile();
 const list = glUserList();
 const have = new Set(glAll().map(glKey));
 let n = 0;
 entries.forEach(e => {
  const k = glKey(e);
  if (!glNorm(e.term) || have.has(k)) return;
  have.add(k);
  list.push({ term: e.term, exp: e.exp || '', def: e.def, block: e.block || 'General', ...(e.parent ? { parent: e.parent } : {}), src, addedAt: Date.now() });
  n++;
 });
 sp.glossary = list;
 return n;
}

async function glImportMd(ev) {
 const f = ev.target.files && ev.target.files[0];
 ev.target.value = '';
 if (!f) return;
 let text = '';
 try { text = await f.text(); } catch (e) { showToast('⚠️ No se pudo leer el archivo'); return; }
 const entries = glParseMd(text);
 if (!entries.length) { showToast('⚠️ No he encontrado entradas. Usa viñetas «* **Término:** definición» bajo títulos «## Bloque».', 6000); return; }
 const n = glAddEntries(entries, 'import');
 saveState();
 glRender();
 showToast(n ? `✅ ${n} entradas añadidas al glosario${entries.length - n ? ` (${entries.length - n} ya estaban)` : ''}` : 'ℹ️ Todas esas entradas ya estaban en el glosario', 4000);
}

function glExportMd() {
 const cfg = getCurrentSubjectConfig();
 const all = glAll();
 if (!all.length) { showToast('El glosario está vacío'); return; }
 const lines = [`# Glosario: ${cfg.fullName || cfg.shortName}`, ''];
 let B = null;
 all.forEach(e => {
  if (e.block !== B) { B = e.block; lines.push('', `## ${B}`, ''); }
  lines.push(`${e.parent ? '  ' : ''}* **${e.term}${e.exp ? ` (*${e.exp}*)` : ''}:** ${e.def}`);
 });
 const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/markdown;charset=utf-8' });
 const a = document.createElement('a');
 a.href = URL.createObjectURL(blob);
 a.download = `glosario_${cfg.id}_${getTodayDateStr()}.md`;
 document.body.appendChild(a); a.click(); document.body.removeChild(a);
 setTimeout(() => URL.revokeObjectURL(a.href), 1000);
 showToast('📄 Glosario exportado (.md)');
}

// ---------- Chuletas añadidas desde los apuntes ----------
function csAutoList() {
 const sp = getSubjProfile();
 if (!Array.isArray(sp.autoCheatSheet)) sp.autoCheatSheet = [];
 sp.autoCheatSheet = sp.autoCheatSheet.filter(it => it && typeof it.term === 'string' && typeof it.desc === 'string');
 return sp.autoCheatSheet;
}
async function csDeleteAuto(id) {
 const list = csAutoList();
 const it = list.find(x => x.id === id);
 if (!it) return;
 if (!(await showConfirmDialog({ title: '¿Quitar esta chuleta?', message: `«${it.term}»\n\nSe añadió desde tus apuntes. Si vuelves a pulsar «Ampliar desde mis apuntes» puede volver a aparecer.`, confirmText: 'Quitar' }))) return;
 getSubjProfile().autoCheatSheet = list.filter(x => x !== it);
 saveState();
 renderCheatSheetCategoryTabs();
 renderCheatSheetList();
}

// Calidad de un término sacado de los apuntes:
// 'drop' (no se entiende solo), 'label' (etiqueta genérica), 'strong' (sigla / técnico), 'ok'
const GL_LABELS = new Set(['prueba', 'restriccion', 'restricciones', 'nota', 'notas', 'importante', 'ejemplo', 'ejemplos', 'regla', 'reglas', 'truco', 'trucos', 'objetivo', 'objetivos', 'funcion', 'funciones', 'resultado', 'problema', 'solucion', 'ventaja', 'ventajas', 'desventaja', 'desventajas', 'uso', 'usos', 'clave', 'resumen', 'idea', 'idea clave', 'concepto', 'definicion', 'proposito', 'caracteristica', 'caracteristicas', 'analogia', 'paso', 'pasos', 'cuidado', 'ojo', 'consejo', 'diferencia', 'diferencias', 'requisito', 'requisitos', 'limitacion', 'limitaciones', 'mision', 'rol', 'tarea', 'proceso', 'mecanismo', 'formato', 'estructura', 'tipo', 'tipos', 'ventaja principal', 'pregunta', 'respuesta', 'traduccion', 'significado']);
// Entradas de glosario a partir de las definiciones y siglas encontradas en unos apuntes
function glEntriesFrom(defs, acrs, modName, have) {
 const out = [];
 acrs.forEach(a => { const k = glNorm(a.acr); if (k && !have.has(k)) { have.add(k); out.push({ term: a.acr, exp: a.exp, def: `Siglas de ${a.exp}.`, block: modName(a.module) }); } });
 // Solo términos «de verdad»: siglas, con expansión o nombres técnicos
 defs.filter(d => d.strong !== undefined ? d.strong : glTermQuality(d.term) === 'strong').forEach(d => {
  let { term, exp } = glSplitHead(d.term);
  // «VPN (Router)»: el paréntesis no es lo que significan las siglas → se deja junto
  if (exp && glIsAcr(term) && !glExpMatches(term, exp)) { term = glPlain(d.term); exp = ''; }
  const k = glNorm(term);
  if (k && !have.has(k)) { have.add(k); out.push({ term, exp, def: d.desc, block: modName(d.module) }); }
 });
 return out;
}
function glExpMatches(acr, exp) {
 const L = String(acr).replace(/[^A-Za-z]/g, '').toUpperCase();
 const ini = String(exp).split(/[\s\-\/]+/).filter(w => w && !/^(de|del|la|las|el|los|y|e|of|the|and|for|a|en|para|por|o|to)$/i.test(w)).map(w => (w.replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/, '')[0] || '').toUpperCase()).join('');
 return L.length >= 2 && ini.startsWith(L.slice(0, 2));
}
function glTermQuality(term) {
 const t = String(term || '').trim();
 const n = glNorm(t);
 if (!n) return 'drop';
 if (/^(estos?|estas?|ese|esos|esas?|aquel\w*|otros?|otras?|dicho|dicha|sus?|mis?|tus?|lo|le|les|nos)\b/.test(n)) return 'drop';
 const bare = t.replace(/\([^)]*\)/g, ' ').trim();
 const hasParenExp = /\(\s*[A-Za-zÁÉÍÓÚÑáéíóúñ][^)]{3,}\)/.test(t);
 const technical = glIsAcr(bare) || /[A-Z]{2,}|[a-z][A-Z]|[A-Za-z]\d/.test(bare);
 if (GL_LABELS.has(n) || /\s(clave|principal(es)?|importantes?|basicos?|basicas?)$/.test(n)) return 'label';
 // Al glosario: corto, sin artículo delante y con sigla, expansión o nombre técnico
 const words = bare.split(/\s+/).length;
 if ((hasParenExp || technical) && words <= 5 && !/^(el|la|los|las|un|una|unos|unas)\s/i.test(bare)) return 'strong';
 if (n.split(' ').length === 1 && t.length < 14) return 'label';
 return 'ok';
}

// Un apunte guardado (HTML) → bloques como los del lector de .docx
function glDocBlocks(doc) {
 const box = document.createElement('div');
 box.innerHTML = doc.html || '';
 return Array.from(box.children).map(el => {
  const h = el.tagName.match(/^H([1-6])$/);
  return h ? { heading: Math.max(1, parseInt(h[1], 10) - 1), text: el.textContent.replace(/\s+/g, ' ').trim(), html: el.innerHTML } : { html: el.outerHTML };
 });
}

let csExpanding = false;
function csExpandSummary(r) {
 const parts = [];
 if (r.questions) parts.push(`${r.questions} pregunta${r.questions === 1 ? '' : 's'} nueva${r.questions === 1 ? '' : 's'}`);
 if (r.cheats) parts.push(`${r.cheats} chuleta${r.cheats === 1 ? '' : 's'}`);
 if (r.glossary) parts.push(`${r.glossary} en el glosario`);
 return parts.join(', ');
}

// Preguntas nuevas para una asignatura propia: solo de conceptos y siglas que aún no tienen pregunta
function csNewQuestionsFor(subject, docs) {
 if (!subject || typeof sbBuildQuestions !== 'function') return [];
 const nMods = subject.maxAllModule || Object.keys(subject.moduleNames || {}).length || 0;
 if (!nMods) return [];
 const modName = n => String((subject.moduleNames || {})[n] || `Módulo ${n}`).replace(/^Módulo\s+\d+:\s*/, '');
 const modules = [];
 for (let n = 1; n <= nMods; n++) modules.push({ n, name: modName(n), items: [], text: '' });
 const defs = [], acrs = [], seen = new Set();
 docs.forEach(d => {
  const mod = d.module || 0;
  if (!mod || mod > nMods) return;
  const items = sbItems(glDocBlocks(d));
  const m = modules[mod - 1];
  m.items.push(...items);
  m.text += ' ' + items.map(x => x.text).join(' ');
  sbExtractDefs(items, mod).forEach(x => { if (x.norm && !seen.has(x.norm)) { seen.add(x.norm); defs.push(x); } });
  sbExtractAcronyms(items.map(x => x.text).join(' '), mod, acrs);
 });
 if (!defs.length && !acrs.length) return [];
 // Qué conceptos ya tienen pregunta (por la explicación «Término: …» / «SIGLA = …» y por el enunciado)
 const have = new Set();
 const qText = new Set();
 (subject.questions || []).forEach(q => {
  const e = String(q.exp || '');
  const m1 = e.match(/^([^:=\n]{1,90}?)\s*[:=]/); if (m1) have.add(sbNorm(m1[1]));
  e.split('\n').forEach(l => { const m2 = l.match(/^•\s*([^:\n]{1,90}?)\s*:/); if (m2) have.add(sbNorm(m2[1])); });
  qText.add(sbNorm(String(q.q || '').replace(/^\d+\.\s*/, '')));
 });
 const built = sbBuildQuestions(modules, defs, acrs.length >= 4 ? acrs : []);
 const out = [];
 built.forEach(q => {
  if (q.type !== 'single') return;
  if (typeof sbQuestionLooksCut === 'function' && sbQuestionLooksCut(q)) return; // apunte cortado: sería una pregunta incompleta
  const e = String(q.exp || '');
  const m1 = e.match(/^([^:=\n]{1,90}?)\s*[:=]/);
  const qt = sbNorm(String(q.q || '').replace(/^\d+\.\s*/, ''));
  const key = /^Completa según|NO aparece en/.test(String(q.q).replace(/^\d+\.\s*/, '')) ? 'q:' + qt : (m1 ? sbNorm(m1[1]) : '');
  if (!key || have.has(key) || qText.has(qt)) return;
  have.add(key); qText.add(qt);
  out.push(q);
 });
 return out;
}

async function csExpandFromNotes(opts) {
 const auto = !!(opts && opts.auto);
 // only: 'glossary' (solo glosario) · 'questions' (solo preguntas) · sin indicar: todo (chuletas incluidas)
 const only = opts && opts.only;
 const wantQ = only !== 'glossary', wantCs = !only, wantGl = only !== 'questions';
 if (csExpanding) return null;
 const cfg = getCurrentSubjectConfig();
 let docs = [];
 try { docs = await notesLoad(true); } catch (e) { docs = []; }
 if (!docs.length) { if (!auto) showToast(`📚 No hay apuntes guardados de ${cfg.shortName}. Súbelos en «Mis apuntes» y vuelve a pulsar.`, 5000); return null; }
 csExpanding = true;
 try {
  const modTag = n => n ? (cfg.id === 'aso' ? `Tema ${n}` : `Mód. ${n}`) : 'Apuntes';
  const modName = n => n ? String((cfg.moduleNames || {})[n] || modTag(n)) : 'Apuntes sin tema';
  const defs = [], acrs = [], seenDef = new Set();
  docs.forEach(d => {
   const mod = d.module || 0;
   const items = sbItems(glDocBlocks(d));
   sbExtractDefs(items, mod).forEach(x => {
    const q = glTermQuality(x.term);
    if (q === 'drop') return;
    // Etiquetas genéricas («Restricción», «Elementos clave»): se les antepone el apartado
    if (q === 'label') { if (!x.topic || glNorm(x.topic) === glNorm(x.term)) return; x = { ...x, term: `${x.topic} · ${x.term}` }; }
    else x = { ...x, strong: q === 'strong' };
    const k = glNorm(x.term);
    if (!seenDef.has(k)) { seenDef.add(k); defs.push(x); }
   });
   sbExtractAcronyms(items.map(i => i.text).join(' '), mod, acrs);
  });

  // Lo que ya recogen las chuletas (de la asignatura, tuyas y añadidas antes)
  const covered = new Set();
  const cov = t => { const n = glNorm(t); if (n) covered.add(n); };
  [...(cfg.cheatSheet || []), ...getCustomCheatSheets(), ...csAutoList()].forEach(c => {
   cov(c.term);
   String(c.term || '').split(/\s*[\/,]\s*|\s+vs\.?\s+|\s+y\s+/i).forEach(cov);
   String(c.desc || '').split('\n').forEach(l => { const m = l.match(/^•\s*([^:=]{2,80})\s*[:=]/); if (m) cov(m[1]); });
  });
  const newCheats = !wantCs ? [] : defs.filter(d => !covered.has(glNorm(d.term))).map(d => ({ term: d.term, mod: modTag(d.module), desc: sbShort(d.desc, 420), module: d.module }));
  const acrByMod = {};
  if (wantCs) acrs.filter(a => !covered.has(glNorm(a.acr))).forEach(a => { (acrByMod[a.module] = acrByMod[a.module] || []).push(a); });
  const nAcrCheats = Object.values(acrByMod).reduce((s, l) => s + l.length, 0);

  // Glosario
  const glNew = !wantGl ? [] : glEntriesFrom(defs, acrs, modName, new Set(glAll().map(e => glNorm(e.term))));

  // Preguntas: en las asignaturas creadas desde apuntes siempre; en las incluidas, solo si se piden
  const subj = SUBJECTS_DB[cfg.id];
  const doQ = !!subj && wantQ && (subj.custom || only === 'questions');
  let newQs = [];
  if (doQ) { try { newQs = csNewQuestionsFor(subj, docs); } catch (e) { newQs = []; } }

  if (!newCheats.length && !nAcrCheats && !glNew.length && !newQs.length) {
   const what = only === 'glossary' ? 'El glosario ya recoge' : only === 'questions' ? 'Las preguntas ya recogen' : `Tus ${doQ ? 'preguntas, ' : ''}chuletas y el glosario ya recogen`;
   if (!auto) showToast(`✅ ${what} todo lo que encuentro en tus ${docs.length} apuntes`, 5000);
   return { questions: 0, cheats: 0, glossary: 0 };
  }
  if (!auto) {
   const lines = [];
   if (doQ) lines.push(`• ${newQs.length} pregunta${newQs.length === 1 ? '' : 's'} nueva${newQs.length === 1 ? '' : 's'} para el banco`);
   if (wantCs) lines.push(`• ${newCheats.length} chuleta${newCheats.length === 1 ? '' : 's'} de conceptos`, `• ${nAcrCheats} sigla${nAcrCheats === 1 ? '' : 's'} para las chuletas`);
   if (wantGl) lines.push(`• ${glNew.length} entrada${glNew.length === 1 ? '' : 's'} para el glosario`);
   const ok = await showConfirmDialog({
    title: only === 'glossary' ? 'Ampliar glosario a partir del temario' : only === 'questions' ? 'Ampliar preguntas a partir del temario' : '🔄 Ampliar desde mis apuntes',
    message: `He revisado ${docs.length} apunte${docs.length > 1 ? 's' : ''} de ${cfg.shortName} y he encontrado lo que aún no tenías:\n\n` +
     lines.join('\n') + `\n\nSe añaden marcadas como «De tus apuntes» y puedes quitar las que no te sirvan.`,
    confirmText: 'Añadir', danger: false
   });
   if (!ok) return null;
  }
  // Añadir las preguntas al banco de la asignatura
  let nQ = 0, nInSession = 0;
  if (newQs.length && subj) {
   let maxId = (subj.questions || []).reduce((m, q) => Math.max(m, Number(q.id) || 0), 0);
   const now = Date.now();
   const added = newQs.map(q => { maxId++; return { ...q, id: maxId, q: `${maxId}. ${String(q.q).replace(/^\d+\.\s*/, '')}`, fromNotesAt: now, ...(subj.custom ? {} : { _beAdded: true }) }; });
   const prevIds = (subj.questions || []).map(q => q.id);
   subj.questions = [...(subj.questions || []), ...added];
   if (typeof sePersist === 'function' ? sePersist(subj) : true) {
    nQ = added.length;
    try { nInSession = seAddToOpenSessions(cfg.id, prevIds, added.map(q => q.id)); } catch (e) { nInSession = 0; }
   }
  }
  const list = csAutoList();
  const now = Date.now();
  const mkId = () => 'ca_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  newCheats.forEach(c => list.push({ id: mkId(), cat: 'apuntes', term: c.term, mod: c.mod, desc: c.desc, addedAt: now }));
  Object.keys(acrByMod).sort((a, b) => a - b).forEach(m => {
   const lines = acrByMod[m].map(a => `• ${a.acr} = ${a.exp}`);
   const title = `Siglas · ${modTag(+m)}`;
   const prev = list.find(x => x.term === title);
   if (prev) prev.desc = prev.desc + '\n' + lines.join('\n');
   else list.push({ id: mkId(), cat: 'apuntes', term: title, mod: modTag(+m), desc: lines.join('\n'), addedAt: now });
  });
  getSubjProfile().autoCheatSheet = list;
  const nGl = glAddEntries(glNew, 'apuntes');
  saveState();
  if (document.getElementById('cheatsheet-modal') && !document.getElementById('cheatsheet-modal').classList.contains('hidden')) {
   cheatSheetCategory = 'apuntes';
   renderCheatSheetCategoryTabs();
   renderCheatSheetList();
  }
  glRender();
  const res = { questions: nQ, cheats: newCheats.length + Object.keys(acrByMod).length, glossary: nGl };
  if (!auto) showToast(`✅ Añadido: ${csExpandSummary(res) || 'nada nuevo'}${nInSession ? ` · ya entran en tu práctica abierta` : ''}`, 4500);
  return res;
 } finally {
  csExpanding = false;
 }
}

// Las preguntas nuevas entran también en las prácticas abiertas de esa asignatura (de todos los perfiles),
// mezcladas entre las que quedan por hacer. Solo en prácticas con el banco completo; los simulacros y las
// sesiones parciales (un tema, fallos, nunca vistas…) no se tocan. Devuelve cuántas entran en la sesión activa.
function seAddToOpenSessions(sid, prevIds, newIds) {
 if (!newIds || !newIds.length) return 0;
 const prev = prevIds.map(Number);
 const active = getState();
 let nActive = 0;
 Object.values(appStore.users || {}).forEach(u => {
  const ss = u.sessions && u.sessions[sid];
  if (!ss || ss.mode === 'exam' || !Array.isArray(ss.sessionIds) || !ss.sessionIds.length) return;
  const have = new Set(ss.sessionIds.map(Number));
  if (!prev.every(id => have.has(id))) return;
  const fresh = newIds.filter(id => !have.has(Number(id)));
  if (!fresh.length) return;
  const fil = Array.isArray(ss.filteredIds) ? ss.filteredIds : [];
  const curId = fil[ss.currentIndex || 0];
  const pos = ss.sessionIds.indexOf(curId);
  fresh.forEach(id => {
   const from = pos + 1;
   const at = from + Math.floor(Math.random() * (ss.sessionIds.length - from + 1));
   ss.sessionIds.splice(at, 0, id);
  });
  ss.practiceCompleted = false;
  if (ss === active) {
   nActive = fresh.length;
   applyFilters();
   const i = active.filteredIds.indexOf(curId);
   if (i >= 0) { active.currentIndex = i; saveState(); renderAll(); }
  } else if (fil.length) {
   const fset = new Set(fil.map(Number));
   ss.filteredIds = ss.sessionIds.filter(id => fset.has(Number(id)) || fresh.includes(id));
   const j = ss.filteredIds.indexOf(curId);
   ss.currentIndex = j >= 0 ? j : 0;
  }
 });
 saveState();
 return nActive;
}

Object.assign(window, { openGlossary, closeGlossary, glImportMd, glExportMd, glDelete, csExpandFromNotes, csDeleteAuto });
