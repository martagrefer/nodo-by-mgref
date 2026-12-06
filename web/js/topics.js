// Temas editables (T1, T2…): nombres, temas nuevos, ocultar y orden de «Mis apuntes».
// Es una capa por perfil y asignatura (subjProfile.topics); no toca las preguntas ni los números de tema,
// así que el progreso, el plan y las copias antiguas siguen valiendo.
const TOPIC_PREFIX_RE = /^\s*(?:Módulo|Modulo|Tema|Mód\.?)\s*\d+\s*[:.\-–—]\s*/i;

function topicTag(m) { return m ? 'T' + m : '—'; }

function topicsData(sid) {
 const up = getUserProfile();
 const id = sid || getCurrentSubjectConfig().id;
 const sp = up.subjects && up.subjects[id];
 const t = sp && sp.topics;
 const ok = o => o && typeof o === 'object' && !Array.isArray(o);
 return {
  names: ok(t && t.names) ? t.names : {},
  extra: Array.isArray(t && t.extra) ? t.extra.filter(Number.isInteger) : [],
  hidden: Array.isArray(t && t.hidden) ? t.hidden.filter(Number.isInteger) : [],
  order: Array.isArray(t && t.order) ? t.order.filter(Number.isInteger) : []
 };
}

function topicsSave(data, sid) {
 const id = sid || getCurrentSubjectConfig().id;
 const up = getUserProfile();
 if (!up.subjects[id]) up.subjects[id] = createDefaultSubjectProfile(id);
 up.subjects[id].topics = data;
 topicsApply(id);
 if (typeof plResyncAfterEdit === 'function') plResyncAfterEdit(id);
 if (typeof saveState === 'function') saveState();
}

// Nombres base (los del banco) guardados una vez, sin enumerar para que no acaben en copias de la asignatura
function topicsBaseNames(cfg) {
 if (!Object.prototype.hasOwnProperty.call(cfg, '_baseModuleNames')) {
  Object.defineProperty(cfg, '_baseModuleNames', { value: { ...(cfg.moduleNames || {}) }, enumerable: false, writable: true });
 }
 return cfg._baseModuleNames;
}

// Escribe en cfg.moduleNames «Tema n: nombre» (base + cambios del perfil)
function topicsApply(sid) {
 const cfg = SUBJECTS_DB[sid];
 if (!cfg) return;
 const base = topicsBaseNames(cfg);
 const d = topicsData(sid);
 const out = {};
 Object.keys(base).forEach(k => {
  const clean = String(base[k] || '').replace(TOPIC_PREFIX_RE, '').trim();
  out[k] = clean ? `Tema ${k}: ${clean}` : `Tema ${k}`;
 });
 d.extra.forEach(n => { if (!out[n]) out[n] = `Tema ${n}`; });
 Object.keys(d.names).forEach(k => {
  const v = String(d.names[k] || '').trim();
  if (v) out[k] = `Tema ${k}: ${v}`;
 });
 cfg.moduleNames = out;
}

function topicName(m) {
 const nm = (getCurrentSubjectConfig().moduleNames || {})[m];
 return String(nm || '').replace(TOPIC_PREFIX_RE, '').trim();
}

function topicsMax(sid) {
 const id = sid || getCurrentSubjectConfig().id;
 return Math.max(getSubjectMaxModule(id), ...topicsData(id).extra, 0);
}

// Temas visibles 1..max sin los ocultos, en el orden elegido
function topicsList(sid) {
 const id = sid || getCurrentSubjectConfig().id;
 const d = topicsData(id), max = topicsMax(id);
 const hasQ = n => (SUBJECTS_DB[id].questions || []).some(q => q.module === n);
 const out = [];
 for (let n = 1; n <= max; n++) if (!d.hidden.includes(n) || hasQ(n)) out.push(n);
 const pos = n => { const i = d.order.indexOf(n); return i >= 0 ? i : 1000 + n; };
 return out.sort((a, b) => pos(a) - pos(b));
}

function topicQuestionCount(n, sid) {
 const id = sid || getCurrentSubjectConfig().id;
 return (SUBJECTS_DB[id].questions || []).filter(q => q.module === n).length;
}

function topicAdd(name) {
 const id = getCurrentSubjectConfig().id;
 const d = topicsData(id);
 const n = Math.max(topicsMax(id), ...d.hidden, 0) + 1;
 d.extra.push(n);
 const v = String(name || '').trim().slice(0, 80);
 if (v) d.names[n] = v;
 topicsSave(d, id);
 return n;
}

function topicRename(n, name) {
 const d = topicsData();
 const v = String(name || '').trim().slice(0, 80);
 if (v) d.names[n] = v; else delete d.names[n];
 topicsSave(d);
}

function topicMove(n, dir) {
 const list = topicsList();
 const i = list.indexOf(n), j = i + dir;
 if (i < 0 || j < 0 || j >= list.length) return;
 [list[i], list[j]] = [list[j], list[i]];
 const d = topicsData();
 d.order = list;
 topicsSave(d);
}

// Solo se pueden quitar temas sin preguntas (los del banco se renombran o se mueven, no se borran)
function topicRemove(n) {
 if (topicQuestionCount(n)) return false;
 const d = topicsData();
 d.extra = d.extra.filter(x => x !== n);
 delete d.names[n];
 d.order = d.order.filter(x => x !== n);
 if (!d.hidden.includes(n)) d.hidden.push(n);
 topicsSave(d);
 return true;
}

// Reaplica los nombres al arrancar (initApp) y al cambiar (quiz.js lo llama) de usuario o asignatura
function topicsApplyAll() {
 try { Object.keys(SUBJECTS_DB || {}).forEach(topicsApply); } catch (e) { /* no crítico */ }
}
