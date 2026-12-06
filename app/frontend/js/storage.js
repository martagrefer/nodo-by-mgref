// ============================================================================
// SISTEMA MULTI-USUARIO INDEPENDIENTE + MULTI-ASIGNATURA
// ============================================================================
const STORAGE_KEY = 'nodo_mgref_store_v1';
const LEGACY_MULTI_KEY = 'asir_multi_subject_simulator_marta_v1';
const LEGACY_V2_KEY = 'cyberops_v1_user_profile_marta_v1';
const TOUR_STORAGE_KEY = 'asir_simulator_tour_seen_v1';
let currentTourStep = 0;

const TOUR_N = {
 secQ: SUBJECTS_DB.sad.questions.length,
 asoQ: SUBJECTS_DB.aso.questions.length,
 secM: getSubjectMaxModule('sad'),
 asoM: getSubjectMaxModule('aso')
};

const TOUR_STEPS = [
 {
 target: null,
 title: '👋 ¡Bienvenido/a a Nodo!',
 desc: 'Repaso rápido por todas las funciones: perfiles independientes, asignaturas de prueba (CyberOps Associate con ' + TOUR_N.secM + ' módulos y Administración de Sistemas Operativos con ' + TOUR_N.asoM + ' temas), media proporcional en preguntas múltiples y simulacros tipo test.'
 },
 {
 target: '#user-selector-pill',
 title: '👤 1. Perfil Independiente',
 desc: 'Elige tu nombre aquí antes de empezar. Cada usuario guarda por separado su progreso, notas, trampas, chuletas e historial. Pulsa el porcentaje para abrir estadísticas y copias de seguridad.'
 },
 {
 target: '#subject-selector',
 title: '📚 2. Asignaturas Completas Activas',
 desc: 'Cambia entre tus asignaturas. Nodo trae tres de prueba: Administración de Sistemas Operativos (' + TOUR_N.asoQ + ' preguntas), CCNA1 y CyberOps Associate (' + TOUR_N.secQ + ' preguntas), y puedes crear las tuyas con tus apuntes.'
 },
 {
 target: '#btn-setup',
 title: '⚙️ 3. Modos, Penalización ASIR y Bloques Inteligentes',
 desc: 'Configura Modo Práctica (con resumen automático al acabar la tanda) o Simulacro de Examen (con temporizador y penalización opcional -0,25/-0,33/-0,50).'
 },
 {
 target: '#filter-subbar',
 title: '🔍 4. Filtros Combinables y Resumen de Tanda',
 desc: 'Filtra por tema, tipo de pregunta, estado histórico o búsqueda. En Modo Práctica puedes pulsar "Ver resultado" en cualquier momento para obtener tu nota media exacta.'
 },
 {
 target: '#question-tools-bar',
 title: '💡 5. Pistas de Apuntes, Trampas y Notas Personales',
 desc: 'Usa Pista (H) para ver el resumen de tus apuntes, Trampa (T) para marcar preguntas engañosas, Nota (N) para tus reglas mnemotécnicas o Marcar para revisar. En tus asignaturas propias, «✏️ Editar» corrige la pregunta al momento y «🔧 Para editar» la deja apartada para corregirla luego en Editar asignatura → Banco de preguntas.'
 },
 {
 target: '#btn-cheatsheet',
 title: '📖 6. Súper Chuleta, Glosario y Buscador (Tecla G)',
 desc: 'Consulta al instante siglas, conceptos, fórmulas y trampas de examen, o añade tus propias chuletas. Dentro tienes el 🔤 Glosario de términos y siglas y «🔄 Ampliar desde mis apuntes», que añade lo nuevo que encuentre en los apuntes que subas.'
 },
 {
 target: '#subject-selector',
 title: '✨ 7. Tus apuntes y tus propias asignaturas',
 desc: 'Sube tus apuntes en Word o PDF (beta: solo PDFs con texto seleccionable, sin OCR) para leerlos en «Mis apuntes» o para crear una asignatura nueva con preguntas, chuletas y glosario generados a partir de ellos. Luego puedes editarla: nombre, icono, módulos y banco de preguntas.'
 },
 {
 target: '#btn-mod-stats',
 title: '📊 8. Porcentaje por Tema y Mapa',
 desc: 'Consulta tu acierto proporcional por tema en "% Tema" y haz clic en cualquiera para practicarlo, o abre "Mapa" para saltar a cualquier pregunta.'
 },
 {
 target: '#btn-help',
 title: '❓ 9. Guía de Ayuda siempre disponible',
 desc: 'Pulsa "Ayuda" (o la tecla ?) cuando quieras consultar la guía completa o repetir este tour.'
 }
];

function toggleHelpModal(show) {
 const modal = document.getElementById('help-modal');
 if (!modal) return;
 if (!show) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 return;
 }
 modal.classList.remove('hidden');
 modal.classList.add('flex');
}

// ============================================================================
// v12.3 — UTILIDADES DE ROBUSTEZ (copias, validación, accesibilidad)
// ============================================================================
let storageRecoveredFromCorrupt = false;
let lastSaveErrorToastAt = 0;
const BACKUP_REMINDER_DAYS = 7;

function getSubjectMaxModule(sid) {
 const s = SUBJECTS_DB[sid];
 if (!s || !Array.isArray(s.questions)) return 0;
 return s.questions.reduce((m, q) => Math.max(m, Number(q.module) || 0), 0);
}

// v12.4: confirmación con el estilo del simulador. Devuelve una Promise<boolean>.
let appConfirmResolver = null;
function showConfirmDialog({ title = '¿Seguro?', message = '', confirmText = 'Aceptar', cancelText = 'Cancelar', danger = true } = {}) {
 const modal = document.getElementById('app-confirm-modal');
 if (!modal) return Promise.resolve(window.confirm(message));
 if (appConfirmResolver) { appConfirmResolver(false); appConfirmResolver = null; }
 document.getElementById('app-confirm-title').textContent = title;
 document.getElementById('app-confirm-msg').textContent = message;
 document.getElementById('app-confirm-cancel').textContent = cancelText;
 const ok = document.getElementById('app-confirm-ok');
 ok.textContent = confirmText;
 ok.className = danger
  ? 'px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white transition'
  : 'px-4 py-2 rounded-xl text-sm font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition';
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 return new Promise(resolve => { appConfirmResolver = resolve; });
}

function closeAppConfirm(result) {
 const modal = document.getElementById('app-confirm-modal');
 if (modal) {
  modal.classList.add('hidden');
  modal.classList.remove('flex');
 }
 const r = appConfirmResolver;
 appConfirmResolver = null;
 if (r) r(!!result);
}

// v12.4: nombre seguro para archivos ("Sofía Pérez" -> "sofia_perez")
function fileSafeName(v, fallback = 'perfil') {
 const s = String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
 return s || fallback;
}

function safeAttrId(v) {
 return String(v == null ? '' : v).replace(/[^A-Za-z0-9_\-]/g, '');
}

function isSafeUserId(id) {
 return typeof id === 'string' && /^[A-Za-z0-9_\-]{1,40}$/.test(id) && !(id in Object.prototype);
}

function userHasActivity(acc) {
 if (!acc || !acc.subjects) return false;
 return Object.values(acc.subjects).some(sp => sp && (
  Object.keys(sp.questionStats || {}).length > 0 ||
  (Array.isArray(sp.attemptsHistory) && sp.attemptsHistory.length > 0) ||
  Object.keys(sp.trapQuestions || {}).length > 0 ||
  Object.keys(sp.questionNotes || {}).length > 0 ||
  (Array.isArray(sp.customCheatSheet) && sp.customCheatSheet.length > 0)
 ));
}

function downloadAccountBackupFile(acc, filePrefix) {
 const payload = {
  exportedAt: new Date().toISOString(),
  app: 'Nodo',
  userId: acc.id,
  userName: acc.userName,
  userAccount: acc
 };
 const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 const safeName = fileSafeName(acc.userName || acc.id);
 const t = new Date();
 const hhmm = String(t.getHours()).padStart(2, '0') + String(t.getMinutes()).padStart(2, '0');
 a.href = url;
 a.download = `${filePrefix || 'respaldo_asir'}_${safeName}_${getTodayDateStr()}_${hhmm}.json`;
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Limpia el progreso de UNA asignatura (estadísticas, trampas, notas, historial, planificador y sesión)
// contra el banco de preguntas actual. No toca el banco: solo descarta ids que no existan en él.
// s: perfil de asignatura importado; ss: estado de sesión importado (o null).
// Modo estudio: solo estados válidos y textos acotados (sin el campo, no se crea)
function sanitizeStudyMode(v) {
 if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
 const st = x => (x === 'understood' || x === 'doubt') ? x : 'unseen';
 const txt = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
 const key = k => typeof k === 'string' && k.length <= 160;
 const out = { points: {}, concepts: {}, customConcepts: {}, lastPointId: typeof v.lastPointId === 'string' ? v.lastPointId.slice(0, 80) : null };
 const pts = v.points && typeof v.points === 'object' ? v.points : {};
 Object.keys(pts).slice(0, 2000).forEach(k => { const e = pts[k]; if (!key(k) || !e || typeof e !== 'object') return; out.points[k] = { status: st(e.status), note: txt(e.note, 1000), updatedAt: Number(e.updatedAt) || 0, module: Number(e.module) || 0, title: txt(e.title, 200) }; });
 const cs = v.concepts && typeof v.concepts === 'object' ? v.concepts : {};
 Object.keys(cs).slice(0, 5000).forEach(k => { const e = cs[k]; if (!key(k) || !e || typeof e !== 'object' || typeof e.term !== 'string') return; out.concepts[k] = { term: txt(e.term, 80), exp: txt(e.exp, 400), status: st(e.status), custom: !!e.custom, module: Number(e.module) || 0, pointId: txt(e.pointId, 80), updatedAt: Number(e.updatedAt) || 0 }; });
 const cc = v.customConcepts && typeof v.customConcepts === 'object' ? v.customConcepts : {};
 Object.keys(cc).slice(0, 2000).forEach(k => { if (!key(k) || !Array.isArray(cc[k])) return; out.customConcepts[k] = cc[k].filter(c => c && typeof c.term === 'string').slice(0, 100).map(c => ({ term: txt(c.term, 80), exp: txt(c.exp, 300) })); });
 return out;
}
function sanitizeSubjectProgress(sid, s, ss) {
 const num = (v, d = 0) => (typeof v === 'number' && isFinite(v)) ? v : d;
 const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
 if (!isObj(s)) s = {};
 if (!isObj(ss)) ss = null;
 let session;
 const valid = new Set(SUBJECTS_DB[sid].questions.map(q => String(q.id)));
 const validNum = new Set(SUBJECTS_DB[sid].questions.map(q => q.id));
 const base = createDefaultSubjectProfile(sid);

 const stats = {};
 if (isObj(s.questionStats)) Object.keys(s.questionStats).forEach(k => {
  const v = s.questionStats[k];
  if (valid.has(k) && isObj(v)) {
   stats[k] = { ...v,
    attempts: num(v.attempts), correct: num(v.correct), partial: num(v.partial), wrong: num(v.wrong),
    pointsSum: num(v.pointsSum, num(v.correct)), lastScore: num(v.lastScore), hintsUsed: num(v.hintsUsed),
    // Racha del repaso espaciado: si falta o no es válida se deduce de correct/lastResult (srStreak)
    streak: typeof v.streak === 'number' && isFinite(v.streak) && v.streak >= 0 ? Math.floor(v.streak) : undefined };
   if (stats[k].streak === undefined) delete stats[k].streak;
  }
 });
 const traps = {};
 if (isObj(s.trapQuestions)) Object.keys(s.trapQuestions).forEach(k => { if (valid.has(k) && s.trapQuestions[k]) traps[k] = true; });
 const notes = {};
 if (isObj(s.questionNotes)) Object.keys(s.questionNotes).forEach(k => { if (valid.has(k) && typeof s.questionNotes[k] === 'string') notes[k] = s.questionNotes[k]; });

 const seenIds = new Set();
 const cheats = [];
 if (Array.isArray(s.customCheatSheet)) s.customCheatSheet.forEach(it => {
  if (!isObj(it) || typeof it.term !== 'string' || typeof it.desc !== 'string') return;
  let id = safeAttrId(it.id);
  if (!id || seenIds.has(id)) id = 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  seenIds.add(id);
  cheats.push({ ...it, id, term: it.term, desc: it.desc, mod: typeof it.mod === 'string' ? it.mod : 'Personal', cat: typeof it.cat === 'string' ? it.cat : 'custom' });
 });

 const hist = [];
 if (Array.isArray(s.attemptsHistory)) s.attemptsHistory.forEach(e => {
  if (!isObj(e)) return;
  hist.push({ ...e,
   mode: typeof e.mode === 'string' ? e.mode : 'Modo Práctica',
   label: typeof e.label === 'string' ? e.label : '',
   date: typeof e.date === 'string' ? e.date : new Date().toISOString(),
   total: num(e.total), correct: num(e.correct), partial: num(e.partial), wrong: num(e.wrong), unanswered: num(e.unanswered),
   pointsEarned: num(e.pointsEarned), pct: num(e.pct), durationSec: num(e.durationSec),
   moduleSummary: Array.isArray(e.moduleSummary) ? e.moduleSummary.filter(isObj) : [] });
 });

 const subject = { ...base, ...s,
  studiedMaxModule: getSubjectMaxModule(sid),
  questionStats: stats, trapQuestions: traps, questionNotes: notes,
  customCheatSheet: cheats, attemptsHistory: hist };
 { const sm = sanitizeStudyMode(s.studyMode); if (sm) subject.studyMode = sm; else delete subject.studyMode; }
 // Nota objetivo propia de la asignatura (50-100); sin ella se usa la global
 { const g = Number(s.goal); if (s.goal != null && Number.isFinite(g) && g >= 50 && g <= 100) subject.goal = Math.round(g); else delete subject.goal; }
 // Temas editables (nombres, temas nuevos, ocultos y orden de Mis apuntes)
 if (isObj(s.topics)) {
  const ints = arr => Array.isArray(arr) ? [...new Set(arr.filter(n => Number.isInteger(n) && n >= 1 && n <= 200))] : [];
  const names = {};
  if (isObj(s.topics.names)) Object.keys(s.topics.names).forEach(k => { if (/^\d{1,3}$/.test(k) && typeof s.topics.names[k] === 'string' && s.topics.names[k].trim()) names[k] = s.topics.names[k].trim().slice(0, 80); });
  subject.topics = { names, extra: ints(s.topics.extra), hidden: ints(s.topics.hidden), order: ints(s.topics.order) };
 } else delete subject.topics;
 // Planificación (fecha de examen y temas estudiados)
 if (isObj(s.planner)) {
  const pl = { examDate: /^\d{4}-\d{2}-\d{2}$/.test(s.planner.examDate || '') ? s.planner.examDate : '', studied: {} };
  if (isObj(s.planner.studied)) Object.keys(s.planner.studied).forEach(m => {
   const v = s.planner.studied[m];
   if (!isObj(v) || String(m).length > 12) return;
   const at = typeof v.at === 'string' ? v.at : new Date().toISOString();
   pl.studied[m] = v.off ? { off: true, at } : { at, auto: !!v.auto, ...(typeof v.pct === 'number' && isFinite(v.pct) ? { pct: v.pct } : {}) };
  });
  // Repaso final desactivado (sin el campo = activado, como siempre)
  if (s.planner.finalOff === true) pl.finalOff = true;
  // Días de estudio por semana (1-6; sin el campo = 7)
  const wdn = Number(s.planner.weekDays);
  if (Number.isInteger(wdn) && wdn >= 1 && wdn <= 6) pl.weekDays = wdn;
  // Días de estudio concretos (0 = domingo … 6 = sábado; sin el campo = los de weekDays o todos)
  if (Array.isArray(s.planner.studyDays)) {
   const sd = [...new Set(s.planner.studyDays.filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
   if (sd.length >= 1 && sd.length <= 6) pl.studyDays = sd;
  }
  // Versión de la lógica del plan y huella del banco con que se calculó (si faltan o difieren, el plan se rehace solo)
  if (Number.isInteger(s.planner.logicV) && s.planner.logicV >= 0) pl.logicV = s.planner.logicV;
  if (typeof s.planner.sig === 'string' && s.planner.sig.length <= 16) pl.sig = s.planner.sig;
  // Reparto fijo de temas por bloques de fechas (si no es válido se rehace solo)
  const spl = s.planner.split, reD = /^\d{4}-\d{2}-\d{2}$/;
  if (isObj(spl) && typeof spl.key === 'string' && spl.key.length <= 24 && Array.isArray(spl.b) && spl.b.length >= 1 && spl.b.length <= 60) {
   const b = spl.b.filter(x => isObj(x) && reD.test(x.s || '') && reD.test(x.e || '') && Array.isArray(x.t))
    .map(x => ({ s: x.s, e: x.e, r: x.r ? 1 : 0, t: x.t.filter(m => (typeof m === 'string' || typeof m === 'number') && String(m).length <= 12).map(String).slice(0, 300) }));
   if (b.length === spl.b.length) pl.split = { key: spl.key, b };
  }
  // Cuota de hoy del plan (fecha, preguntas hechas y objetivo)
  const dl = s.planner.daily;
  if (isObj(dl) && /^\d{4}-\d{2}-\d{2}$/.test(dl.date || '') && Number.isFinite(Number(dl.done)) && Number.isFinite(Number(dl.target))) {
   pl.daily = { date: dl.date, done: Math.max(0, Math.floor(Number(dl.done))), target: Math.max(0, Math.floor(Number(dl.target))), ...(typeof dl.key === 'string' && dl.key.length <= 24 ? { key: dl.key } : {}) };
  }
  subject.planner = pl;
 }

 const baseSess = createDefaultSessionState(sid);
 const idsOk = arr => Array.isArray(arr) && arr.every(id => validNum.has(id));
 if (ss && (ss.mode === 'practice' || ss.mode === 'exam') && idsOk(ss.sessionIds) && idsOk(ss.filteredIds)) {
  const merged = { ...baseSess, ...ss };
  ['answers', 'checked', 'flagged', 'hintVisible', 'noteOpen', 'shuffledOptMaps'].forEach(k => { if (!isObj(merged[k])) merged[k] = {}; });
  merged.currentIndex = Math.max(0, Math.min(num(merged.currentIndex), Math.max(0, merged.filteredIds.length - 1)));
  session = merged;
 } else {
  session = baseSess;
 }
 return { subject, session };
}

function sanitizeImportedAccount(acc) {
 let src;
 try { src = JSON.parse(JSON.stringify(acc)); } catch (e) { return null; }
 if (!src || typeof src !== 'object' || !src.subjects || typeof src.subjects !== 'object') return null;
 // Claves antiguas (cyberops_es, cyberops) -> asignatura integrada actual, salvo que ya venga la real
 Object.keys(NODO_SUBJECT_ALIASES).forEach(old => {
  const to = NODO_SUBJECT_ALIASES[old];
  if (src.subjects[old] && !src.subjects[to]) src.subjects[to] = src.subjects[old];
  if (src.sessions && src.sessions[old] && !src.sessions[to]) src.sessions[to] = src.sessions[old];
  if (src.activeSubject === old) src.activeSubject = to;
 });
 // aso / sad / redes -> aso_privado / cyberops_privado / redes_privado si esos paquetes están importados
 if (typeof progressRemapLegacyAccount === 'function') progressRemapLegacyAccount(src);
 const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
 const clean = {};
 if (typeof src.targetScore === 'number' && isFinite(src.targetScore)) clean.targetScore = Math.min(100, Math.max(0, src.targetScore));
 if (Array.isArray(src.studyDays)) clean.studyDays = src.studyDays.filter(d => typeof d === 'string' && d.length <= 32);
 if (typeof src.activeSubject === 'string' && SUBJECTS_DB[src.activeSubject]) clean.activeSubject = src.activeSubject;

 clean.subjects = {};
 clean.sessions = {};
 Object.keys(SUBJECTS_DB).forEach(sid => {
  const s = isObj(src.subjects[sid]) ? src.subjects[sid] : {};
  const ss = src.sessions && isObj(src.sessions[sid]) ? src.sessions[sid] : null;
  const r = sanitizeSubjectProgress(sid, s, ss);
  clean.subjects[sid] = r.subject;
  clean.sessions[sid] = r.session;
 });
 return clean;
}

function fillStaticCounts() {
 const set = (k, v) => document.querySelectorAll('[data-n="' + k + '"]').forEach(el => { el.textContent = String(v); });
 set('sec-q', SUBJECTS_DB.sad.questions.length);
 set('red-q', SUBJECTS_DB.redes ? SUBJECTS_DB.redes.questions.length : 0);
 set('aso-q', SUBJECTS_DB.aso.questions.length);
 set('sec-m', getSubjectMaxModule('sad'));
 set('aso-m', getSubjectMaxModule('aso'));
}

function maybeShowBackupReminder() {
 try {
  if (storageRecoveredFromCorrupt) return;
  const now = Date.now();
  const DAY = 86400000;
  if (appStore.lastBackupNudgeAt && now - appStore.lastBackupNudgeAt < DAY) return;
  const up = getUserProfile();
  if (!userHasActivity(up)) return;
  const last = appStore.lastBackupAt || 0;
  if (last && now - last < BACKUP_REMINDER_DAYS * DAY) return;
  const tour = document.getElementById('tour-card');
  if (tour && !tour.classList.contains('hidden')) return;
  appStore.lastBackupNudgeAt = now;
  saveState();
  showToast(last
   ? `💾 Hace más de ${BACKUP_REMINDER_DAYS} días que no exportas tu copia de seguridad (.json). Puedes hacerlo desde tu perfil.`
   : '💾 Aún no has exportado ninguna copia de seguridad (.json). Puedes hacerlo desde tu perfil (pulsa tu porcentaje).', 7000);
 } catch (e) { /* silencioso */ }
}

function initA11y() {
 const MODAL_IDS = ['setup-modal', 'nav-modal', 'module-stats-modal', 'user-profile-modal', 'cheatsheet-modal',
  'help-modal', 'submit-exam-modal', 'import-backup-modal', 'confirm-modal', 'exhibit-zoom-modal', 'app-confirm-modal'];
 const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
 const isVisible = el => !!(el && !el.classList.contains('hidden'));
 const focusables = m => Array.from(m.querySelectorAll(FOCUSABLE)).filter(el => el.getClientRects().length > 0);
 const openers = {};

 MODAL_IDS.forEach(id => {
  const m = document.getElementById(id);
  if (!m) return;
  if (!m.hasAttribute('role')) m.setAttribute('role', 'dialog');
  if (!m.hasAttribute('aria-modal')) m.setAttribute('aria-modal', 'true');
  let wasOpen = isVisible(m);
  new MutationObserver(() => {
   const open = isVisible(m);
   if (open === wasOpen) return;
   wasOpen = open;
   if (open) {
    openers[id] = document.activeElement;
    setTimeout(() => {
     const f = focusables(m);
     const target = f.find(el => !(el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|number|email|password)$/i.test(el.type)))) || null;
     if (target) target.focus();
     else { m.setAttribute('tabindex', '-1'); m.focus(); }
    }, 30);
   } else {
    const op = openers[id];
    delete openers[id];
    if (op && document.body.contains(op) && typeof op.focus === 'function') setTimeout(() => op.focus(), 0);
   }
  }).observe(m, { attributes: true, attributeFilter: ['class'] });
 });

 document.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const open = MODAL_IDS.map(id => document.getElementById(id)).filter(isVisible);
  if (!open.length) return;
  const m = open[open.length - 1];
  const f = focusables(m);
  if (!f.length) { e.preventDefault(); return; }
  const first = f[0];
  const last = f[f.length - 1];
  const ae = document.activeElement;
  if (!m.contains(ae)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
 });

 const labelButtons = () => {
  document.querySelectorAll('button:not([aria-label]),[role="button"]:not([aria-label])').forEach(b => {
   const t = (b.textContent || '').trim();
   if (!/[\p{L}\p{N}]/u.test(t)) {
    const lab = b.getAttribute('title');
    if (lab) b.setAttribute('aria-label', lab);
   }
  });
 };
 labelButtons();
 let tmr = null;
 new MutationObserver(() => { clearTimeout(tmr); tmr = setTimeout(labelButtons, 250); })
  .observe(document.body, { childList: true, subtree: true });
}

function sanitizeDatabaseOnBoot() {
 const secMax = getSubjectMaxModule('sad');
 [SUBJECTS_DB.sad].forEach(subj => {
 if (!subj || !Array.isArray(subj.questions)) return;
 if (subj.id) {
 subj.hasStudiedScopeToggle = false;
 subj.defaultMaxModule = secMax;
 subj.maxAllModule = secMax;
 }
 const q153 = subj.questions.find(q => q.id === 153);
 if (q153 && Array.isArray(q153.opts)) {
 q153.opts = q153.opts.map(opt =>
 typeof opt === 'string' && opt.trim().startsWith('10.x.x.x') ? '10.25.140.12' : opt
 );
 }
 });
 if (SUBJECTS_DB.aso) {
 SUBJECTS_DB.aso.defaultMaxModule = getSubjectMaxModule('aso');
 SUBJECTS_DB.aso.maxAllModule = getSubjectMaxModule('aso');
 }
}

const USERS_META = {
 principal: { id: 'principal', displayName: 'Estudiante', defaultSubject: 'aso' }
};

function createDefaultSubjectProfile(subjId) {
 const cfg = SUBJECTS_DB[subjId];
 return {
 studiedMaxModule: cfg.defaultMaxModule,
 questionStats: {},
 trapQuestions: {},
 questionNotes: {},
 customCheatSheet: [],
 attemptsHistory: []
 };
}

function createDefaultSessionState(subjId) {
 const cfg = SUBJECTS_DB[subjId];
 const initialIds = cfg.questions.filter(q => q.module <= cfg.defaultMaxModule).map(q => q.id);
 return {
 mode: 'practice',
 sessionLabel: cfg.id === 'aso' ? `Temario Completo (${initialIds.length} preg.)` : `Temario Completo (${initialIds.length} preg.)`,
 sessionStartedAt: Date.now(),
 sessionSavedToHistory: false,
 historyEntryId: null,
 examSubmitted: false,
 examPenalty: 0,
 practiceCompleted: false,
 resultsCardDismissed: false,
 sessionIds: initialIds,
 filteredIds: [...initialIds],
 currentIndex: 0,
 answers: {},
 checked: {},
 flagged: {},
 hintVisible: {},
 noteOpen: {},
 shuffleOpts: true,
 shuffledOptMaps: {},
 timerSeconds: 0,
 timerEnabled: false
 };
}

const AVATAR_GRADIENT_PALETTE = [
 'from-cyan-500 to-indigo-600',
 'from-emerald-500 to-teal-600',
 'from-amber-500 to-orange-600',
 'from-fuchsia-500 to-purple-600',
 'from-rose-500 to-pink-600',
 'from-sky-500 to-blue-600'
];

function getUserAvatarStyle(userId) {
 if (USER_AVATAR_STYLES[userId]) return USER_AVATAR_STYLES[userId];
 let hash = 0;
 for (let i = 0; i < String(userId).length; i++) {
 hash = (hash * 31 + String(userId).charCodeAt(i)) % AVATAR_GRADIENT_PALETTE.length;
 }
 return AVATAR_GRADIENT_PALETTE[Math.abs(hash) % AVATAR_GRADIENT_PALETTE.length];
}

function getAllUsersList() {
 const ordered = [];
 const seen = new Set();
 Object.keys(USERS_META).forEach(uid => {
 const u = appStore.users[uid] || createDefaultUserAccount(uid);
 ordered.push({
 id: uid,
 displayName: u.userName || USERS_META[uid].displayName || uid,
 defaultSubject: u.activeSubject || USERS_META[uid].defaultSubject || 'aso',
 isDefault: true
 });
 seen.add(uid);
 });
 Object.keys(appStore.users || {}).forEach(uid => {
 if (!seen.has(uid)) {
 const u = appStore.users[uid];
 ordered.push({
 id: uid,
 displayName: (u && u.userName) || uid,
 defaultSubject: (u && u.activeSubject) || 'aso',
 isDefault: false
 });
 seen.add(uid);
 }
 });
 return ordered;
}

function syncSetupUserSelect() {
 const sel = document.getElementById('setup-user');
 if (!sel) return;
 const up = getUserProfile();
 const users = getAllUsersList();
 sel.innerHTML = users.map(u => `<option value="${escapeHtml(u.id)}">👤 ${escapeHtml(u.displayName)}</option>`).join('');
 sel.value = up.id;
}

function toggleCreateUserPanel(forceState) {
 const panel = document.getElementById('create-user-panel');
 if (!panel) return;
 const shouldShow = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
 if (!shouldShow) {
 panel.classList.add('hidden');
 return;
 }
 const cfg = getCurrentSubjectConfig();
 const subjSel = document.getElementById('new-user-subject-select');
 if (subjSel && cfg) subjSel.value = cfg.id;
 const goalInp = document.getElementById('new-user-goal-input');
 if (goalInp) goalInp.value = 75;
 const nameInp = document.getElementById('new-user-name-input');
 panel.classList.remove('hidden');
 if (nameInp) {
 nameInp.value = '';
 setTimeout(() => nameInp.focus(), 40);
 }
}

function slugifyUserId(rawName) {
 const base = String(rawName || '')
 .normalize('NFD')
 .replace(/[\u0300-\u036f]/g, '')
 .toLowerCase()
 .replace(/[^a-z0-9]+/g, '_')
 .replace(/^_+|_+$/g, '');
 const root = base || 'usuario';
 if (!appStore.users[root] && !USERS_META[root]) return root;
 let n = 2;
 while (appStore.users[`${root}_${n}`] || USERS_META[`${root}_${n}`]) {
 n++;
 }
 return `${root}_${n}`;
}

function createNewUserProfile() {
 const nameInp = document.getElementById('new-user-name-input');
 const subjSel = document.getElementById('new-user-subject-select');
 const goalInp = document.getElementById('new-user-goal-input');

 const displayName = (nameInp ? nameInp.value : '').trim();
 if (!displayName) {
 showToast('⚠️ Escribe un nombre para el nuevo usuario');
 if (nameInp) nameInp.focus();
 return;
 }

 const subjId = (subjSel && SUBJECTS_DB[subjSel.value]) ? subjSel.value : 'aso';
 const goalScore = Math.min(100, Math.max(50, parseInt(goalInp && goalInp.value, 10) || 75));
 const newId = slugifyUserId(displayName);

 const newAcc = createDefaultUserAccount(newId, displayName, subjId);
 newAcc.targetScore = goalScore;
 appStore.users[newId] = newAcc;
 appStore.activeUserId = newId;
 cheatSheetCategory = 'all';

 toggleCreateUserPanel(false);
 saveState();
 syncSetupUserSelect();
 populateTopicSelectors();
 renderAll();
 renderUserProfileModal();
 showToast(`✓ Nuevo usuario "${displayName}" creado y activado`);
}

function createDefaultUserAccount(userId, customDisplayName = null, customDefaultSubj = null) {
 const meta = USERS_META[userId] || {
 id: userId,
 displayName: customDisplayName || userId,
 defaultSubject: customDefaultSubj || 'aso'
 };
 const resolvedName = customDisplayName || meta.displayName || userId;
 const resolvedSubj = (customDefaultSubj && SUBJECTS_DB[customDefaultSubj]) ? customDefaultSubj : (meta.defaultSubject || 'aso');
 const subjects = {};
 const sessions = {};
 Object.keys(SUBJECTS_DB).forEach(sid => {
 subjects[sid] = createDefaultSubjectProfile(sid);
 sessions[sid] = createDefaultSessionState(sid);
 });
 return {
 id: userId,
 userName: resolvedName,
 targetScore: 75,
 activeSubject: resolvedSubj,
 studyDays: [],
 subjects,
 sessions
 };
}

let appStore = {
 activeUserId: 'principal',
 users: {
 principal: createDefaultUserAccount('principal')
 }
};

let moduleStatsScope = 'cumulative';
let cheatSheetCategory = 'all';
let timerInterval = null;
let toastTimeout = null;
let pendingBackupImport = null;

function getUserProfile() {
 const uid = appStore.activeUserId || 'principal';
 if (!appStore.users[uid]) appStore.users[uid] = createDefaultUserAccount(uid);
 const up = appStore.users[uid];
 Object.keys(SUBJECTS_DB).forEach(sid => {
 if (!up.subjects[sid]) up.subjects[sid] = createDefaultSubjectProfile(sid);
 if (!up.sessions[sid]) up.sessions[sid] = createDefaultSessionState(sid);
 if (up.pendingProgress && up.pendingProgress[sid] && typeof applyPendingProgressFor === 'function') applyPendingProgressFor(up, sid);
 });
 return up;
}

// Nota objetivo (%): la de la asignatura si la tiene (sp.goal, 50-100); si no, la global del usuario.
function getSubjectGoal(sid, up) {
 up = up || getUserProfile();
 sid = sid || getCurrentSubjectConfig().id;
 const sp = up.subjects && up.subjects[sid];
 const g = sp ? Number(sp.goal) : NaN;
 if (Number.isFinite(g) && g >= 50 && g <= 100) return Math.round(g);
 return Math.max(10, Math.min(100, Number(up.targetScore) || 75));
}
function subjectHasOwnGoal(sid, up) {
 up = up || getUserProfile();
 const sp = up.subjects && up.subjects[sid || getCurrentSubjectConfig().id];
 const g = sp ? Number(sp.goal) : NaN;
 return Number.isFinite(g) && g >= 50 && g <= 100;
}

function getCurrentSubjectConfig() {
 const up = getUserProfile();
 return SUBJECTS_DB[up.activeSubject] || SUBJECTS_DB.aso;
}

// El perfil y la sesión salen SIEMPRE de la asignatura que se está mostrando (getCurrentSubjectConfig).
// Si activeSubject apunta a una asignatura que aún no está cargada (paquete .zip de IndexedDB) o que ya no
// existe, se muestra ASO: sin esto se veían preguntas de ASO pero sus resultados se guardaban en la otra.
function getSubjProfile() {
 const up = getUserProfile();
 const id = getCurrentSubjectConfig().id;
 if (!up.subjects[id]) up.subjects[id] = createDefaultSubjectProfile(id);
 return up.subjects[id];
}

function getState() {
 const up = getUserProfile();
 const id = getCurrentSubjectConfig().id;
 if (!up.sessions[id]) up.sessions[id] = createDefaultSessionState(id);
 return up.sessions[id];
}

function formatNumberEs(num, decimals = 2) {
 const fixed = Number(num || 0).toFixed(decimals);
 return fixed.replace('.', ',');
}

function formatPctEs(pct) {
 const rounded1 = Math.round(pct * 10) / 10;
 return Number.isInteger(rounded1) ? `${rounded1}%` : `${String(rounded1).replace('.', ',')}%`;
}

function showToast(msg, durationMs) {
 const banner = document.getElementById('toast-banner');
 const txt = document.getElementById('toast-text');
 if (!banner || !txt) return;
 txt.textContent = msg;
 banner.classList.remove('hidden');
 banner.classList.add('flex');
 if (toastTimeout) clearTimeout(toastTimeout);
 toastTimeout = setTimeout(() => {
 banner.classList.add('hidden');
 banner.classList.remove('flex');
 }, durationMs || 3400);
}

function getTodayDateStr() {
 const d = new Date();
 return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function registerStudyDay() {
 const up = getUserProfile();
 const today = getTodayDateStr();
 if (!Array.isArray(up.studyDays)) up.studyDays = [];
 if (!up.studyDays.includes(today)) {
 up.studyDays.push(today);
 }
}

function getActiveBankQuestions() {
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const maxMod = sp.studiedMaxModule || cfg.defaultMaxModule;
 return cfg.questions.filter(q => q.module <= maxMod);
}

function getQuestionById(id) {
 return getCurrentSubjectConfig().questions.find(q => q.id === id);
}

