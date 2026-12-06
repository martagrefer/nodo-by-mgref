// ============================================================================
// RESPALDO DE PROGRESO (.json) — esquema `userAccount` por asignatura
// ----------------------------------------------------------------------------
// Exporta solo el PROGRESO del perfil activo:
//   { schema: 'nodo-progress', version: 1, app, exportedAt, userId, userName,
//     userAccount: { userName, targetScore, activeSubject, studyDays,
//       subjects: { <subjectId>: { questionStats, trapQuestions, attemptsHistory, planner, sessions } } } }
// Al importar se restauran las estadísticas asignatura a asignatura (por subjectId) en el perfil activo,
// sin tocar los bancos de preguntas (data/*.json, asignaturas propias ni paquetes .zip de IndexedDB)
// ni las notas/chuletas del usuario. Acepta también el respaldo completo anterior (sessions a nivel de cuenta).
// Las asignaturas que aún no existen en este dispositivo se guardan en `pendingProgress` y se aplican
// solas cuando aparece la asignatura (p. ej. al importar después su paquete .zip).
// ============================================================================
const PROGRESS_SCHEMA = 'nodo-progress';
const PROGRESS_SCHEMA_VERSION = 1;
const PROGRESS_FIELDS = ['questionStats', 'trapQuestions', 'attemptsHistory', 'planner', 'goal', 'studyMode'];
const PROGRESS_PENDING_MAX = 40;

function progressIsObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function progressSafeSubjectId(sid) {
 return typeof sid === 'string' && /^[A-Za-z0-9_\-]{1,64}$/.test(sid) && !(sid in Object.prototype);
}

// ---------- Claves antiguas (aso, cyberops_es/sad, redes) -> paquetes importados (*_privado) ----------
function progressSubjHasActivity(sp) {
 return !!sp && typeof sp === 'object' && (
  Object.keys(sp.questionStats || {}).length > 0 ||
  (Array.isArray(sp.attemptsHistory) && sp.attemptsHistory.length > 0) ||
  Object.keys(sp.questionNotes || {}).length > 0 ||
  Object.keys(sp.trapQuestions || {}).length > 0 ||
  (Array.isArray(sp.customCheatSheet) && sp.customCheatSheet.length > 0));
}
// ¿Trae algo que restaurar la entrada de una asignatura en una copia de progreso?
function progressBackupSubjHasData(s) {
 if (!progressIsObj(s)) return false;
 if (progressSubjHasActivity(s)) return true;
 const pl = s.planner;
 if (progressIsObj(pl) && (pl.examDate || (progressIsObj(pl.studied) && Object.keys(pl.studied).length))) return true;
 if (progressIsObj(s.studyMode) && (Object.keys(s.studyMode.points || {}).length || Object.keys(s.studyMode.concepts || {}).length)) return true;
 const ss = s.sessions;
 return progressIsObj(ss) && progressIsObj(ss.answers) && Object.keys(ss.answers).length > 0;
}
// Paquete *_privado ya instalado que corresponde a una clave base (o null)
function progressPrivatePackFor(sid) {
 const c = nodoCanonSid(sid);
 const p = Object.prototype.hasOwnProperty.call(NODO_PACK_PRIVATE_IDS, c) ? NODO_PACK_PRIVATE_IDS[c] : null;
 return p && SUBJECTS_DB[p] && SUBJECTS_DB[p].pack ? p : null;
}

// Respaldo completo (formato antiguo de Nodo for ASIR): copia el progreso de aso / cyberops_es / sad / redes
// a su paquete *_privado si está importado y el respaldo no trae ya progreso propio para él.
// La copia base se conserva (si alguien no ha importado paquetes, todo sigue igual que antes).
function progressRemapLegacyAccount(src) {
 if (!src || !progressIsObj(src.subjects)) return src;
 ['aso', 'redes', 'sad', 'cyberops_es', 'cyberops'].forEach(base => {
  const p = progressPrivatePackFor(base);
  const from = src.subjects[base];
  if (!p || !progressIsObj(from) || progressSubjHasActivity(src.subjects[p])) return;
  src.subjects[p] = JSON.parse(JSON.stringify(from));
  if (progressIsObj(src.sessions) && progressIsObj(src.sessions[base])) src.sessions[p] = JSON.parse(JSON.stringify(src.sessions[base]));
  if (src.activeSubject === base) src.activeSubject = p;
 });
 return src;
}

// Traspasa a un paquete *_privado el progreso que ya había en su asignatura base (en todos los perfiles),
// solo si el paquete aún no tiene progreso propio. Devuelve cuántos perfiles se migraron.
function migrateBaseProgressToPack(sid) {
 if (!SUBJECTS_DB[sid] || !SUBJECTS_DB[sid].pack || typeof appStore === 'undefined' || !appStore.users) return 0;
 const base = Object.keys(NODO_PACK_PRIVATE_IDS).find(k => NODO_PACK_PRIVATE_IDS[k] === sid);
 if (!base || !SUBJECTS_DB[base]) return 0;
 let n = 0;
 Object.values(appStore.users).forEach(acc => {
  if (!acc || !progressIsObj(acc.subjects)) return;
  const from = acc.subjects[base];
  if (!progressSubjHasActivity(from) || progressSubjHasActivity(acc.subjects[sid])) return;
  try {
   const ss = progressIsObj(acc.sessions) && progressIsObj(acc.sessions[base]) ? acc.sessions[base] : null;
   const r = sanitizeSubjectProgress(sid, from, ss);
   if (!progressSubjHasActivity(r.subject)) return; // los ids del paquete no coinciden con los del banco base
   acc.subjects[sid] = r.subject;
   if (!acc.sessions) acc.sessions = {};
   if (ss) acc.sessions[sid] = r.session;
   if (acc.pendingProgress && acc.pendingProgress[sid]) { delete acc.pendingProgress[sid]; if (!Object.keys(acc.pendingProgress).length) delete acc.pendingProgress; }
   if (nodoCanonSid(acc.activeSubject) === base) acc.activeSubject = sid;
   n++;
  } catch (e) { /* datos dañados: se dejan donde estaban */ }
 });
 if (n) saveState();
 return n;
}

// Repinta todo lo que depende del perfil/asignatura activos tras importar (sin reabrir la app)
function refreshAfterProgressImport() {
 try {
  const up = getUserProfile();
  if (!SUBJECTS_DB[up.activeSubject]) up.activeSubject = (nodoVisibleSubjects()[0] || SUBJECTS_DB.aso).id;
  if (typeof switchUser === 'function') switchUser(up.id); // cabecera, filtros, sesión y renderAll
  if (typeof syncSetupUserSelect === 'function') syncSetupUserSelect();
  if (typeof populateTopicSelectors === 'function') populateTopicSelectors();
  if (typeof sbSyncSelects === 'function') sbSyncSelects();
  if (typeof renderUserProfileModal === 'function') renderUserProfileModal();
  if (typeof isAppHomeOpen === 'function' && isAppHomeOpen() && typeof renderAppHome === 'function') renderAppHome();
  if (typeof updateStatsUI === 'function') updateStatsUI();
 } catch (e) { try { renderAll(); } catch (e2) { /* nada */ } }
}

// Espera a que los paquetes .zip de IndexedDB estén cargados (un .json abierto desde Android puede llegar antes)
async function progressWaitPacks() {
 try { if (window.nodoPacksReady) await Promise.race([window.nodoPacksReady, new Promise(r => setTimeout(r, 8000))]); } catch (e) { /* sin paquetes */ }
}

function buildProgressBackup(acc) {
 const subjects = {};
 Object.keys(acc.subjects || {}).forEach(sid => {
  const sp = acc.subjects[sid];
  if (!progressIsObj(sp)) return;
  const out = {};
  PROGRESS_FIELDS.forEach(k => { if (sp[k] !== undefined) out[k] = sp[k]; });
  if (acc.sessions && progressIsObj(acc.sessions[sid])) out.sessions = acc.sessions[sid];
  subjects[sid] = out;
 });
 // Progreso guardado de asignaturas que aún no están en este dispositivo: se conserva en la copia
 Object.keys(acc.pendingProgress || {}).forEach(sid => {
  if (!subjects[sid] && progressIsObj(acc.pendingProgress[sid])) subjects[sid] = acc.pendingProgress[sid];
 });
 return {
  schema: PROGRESS_SCHEMA,
  version: PROGRESS_SCHEMA_VERSION,
  app: 'Nodo',
  exportedAt: new Date().toISOString(),
  userId: acc.id,
  userName: acc.userName,
  userAccount: {
   userName: acc.userName,
   targetScore: acc.targetScore,
   activeSubject: acc.activeSubject,
   studyDays: Array.isArray(acc.studyDays) ? acc.studyDays : [],
   subjects
  }
 };
}

function downloadProgressJson(payload, name) {
 const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = name;
 document.body.appendChild(a);
 a.click(); // en Android lo intercepta MainActivity y lo guarda en Descargas
 document.body.removeChild(a);
 setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportProgressBackup() {
 const up = getUserProfile();
 const t = new Date();
 const hhmm = String(t.getHours()).padStart(2, '0') + String(t.getMinutes()).padStart(2, '0');
 downloadProgressJson(buildProgressBackup(up), `progreso_nodo_${fileSafeName(up.userName || up.id)}_${getTodayDateStr()}_${hhmm}.json`);
 appStore.lastBackupAt = Date.now();
 saveState();
 showToast(`✓ Progreso de ${up.userName} exportado (.json)`);
}

// Devuelve { userName, targetScore, activeSubject, studyDays, subjects: { sid: { ...campos, sessions } }, exportedAt }
// a partir del esquema nuevo o del respaldo completo anterior; null si no se reconoce.
function parseProgressBackup(parsed) {
 if (!progressIsObj(parsed)) return null;
 const acc = progressIsObj(parsed.userAccount) ? parsed.userAccount
  : (progressIsObj(parsed.userProfile) ? parsed.userProfile : null);
 if (!acc || !progressIsObj(acc.subjects)) return null;
 const subjects = {};
 Object.keys(acc.subjects).forEach(sid => {
  const s = acc.subjects[sid];
  if (!progressSafeSubjectId(sid) || !progressIsObj(s)) return;
  const tid = nodoLinkProgressSid(sid); // cyberops_es / cyberops -> sad, y a *_privado si el paquete está importado
  // Si el respaldo ya trae progreso en la clave real, manda esa (una entrada vacía no pisa la antigua)
  if (tid !== sid && progressSubjHasActivity(acc.subjects[tid])) return;
  if (tid === sid && subjects[tid] && !progressSubjHasActivity(s)) return; // ya se volcó la clave antigua con datos
  const out = {};
  PROGRESS_FIELDS.forEach(k => { if (s[k] !== undefined) out[k] = s[k]; });
  // sessions: dentro de la asignatura (esquema nuevo) o en acc.sessions[sid] (respaldo completo)
  const sess = progressIsObj(s.sessions) ? s.sessions : (progressIsObj(acc.sessions) && progressIsObj(acc.sessions[sid]) ? acc.sessions[sid] : null);
  if (sess) out.sessions = sess;
  subjects[tid] = out;
 });
 // Las asignaturas que en la copia están vacías (sin estadísticas, trampas, historial, planificador ni sesión
 // empezada) no se restauran: si no, importar una copia de otro dispositivo borraba lo estudiado aquí.
 Object.keys(subjects).forEach(sid => { if (!progressBackupSubjHasData(subjects[sid])) delete subjects[sid]; });
 if (!Object.keys(subjects).length) return null;
 return {
  userName: typeof acc.userName === 'string' ? acc.userName.slice(0, 40) : (typeof parsed.userName === 'string' ? parsed.userName.slice(0, 40) : ''),
  targetScore: (typeof acc.targetScore === 'number' && isFinite(acc.targetScore)) ? Math.min(100, Math.max(0, acc.targetScore)) : null,
  activeSubject: typeof acc.activeSubject === 'string' ? nodoLinkProgressSid(acc.activeSubject) : '',
  studyDays: Array.isArray(acc.studyDays) ? acc.studyDays.filter(d => typeof d === 'string' && d.length <= 32) : [],
  subjects,
  exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : ''
 };
}

// Restaura el progreso de UNA asignatura existente. Sustituye estadísticas, trampas, historial,
// planificador y sesión; conserva notas, chuletas propias y el banco de preguntas.
function applySubjectProgress(acc, sid, data) {
 if (!SUBJECTS_DB[sid] || !progressIsObj(data)) return false;
 const r = sanitizeSubjectProgress(sid, { ...data, sessions: undefined }, data.sessions || null);
 if (!acc.subjects) acc.subjects = {};
 if (!acc.sessions) acc.sessions = {};
 const cur = progressIsObj(acc.subjects[sid]) ? acc.subjects[sid] : createDefaultSubjectProfile(sid);
 const next = { ...cur, questionStats: r.subject.questionStats, trapQuestions: r.subject.trapQuestions, attemptsHistory: r.subject.attemptsHistory };
 // Planificador: si la copia no lo trae se conserva el actual
 if (progressIsObj(data.planner)) next.planner = r.subject.planner;
 else if (data.planner !== undefined) delete next.planner;
 // Nota objetivo de la asignatura: si la copia no la trae se conserva la actual
 if (data.goal != null && r.subject.goal != null) next.goal = r.subject.goal;
 // Modo estudio: si la copia no lo trae se conserva el actual
 if (data.studyMode !== undefined && r.subject.studyMode) next.studyMode = r.subject.studyMode;
 delete next.sessions;
 acc.subjects[sid] = next;
 if (data.sessions) acc.sessions[sid] = r.session;
 return true;
}

// Aplica el progreso pendiente de una asignatura que acaba de aparecer (la llama getUserProfile)
function applyPendingProgressFor(acc, sid) {
 const pend = acc && acc.pendingProgress;
 if (!pend || !pend[sid] || !SUBJECTS_DB[sid]) return;
 try { applySubjectProgress(acc, sid, pend[sid]); } catch (e) { /* datos dañados: se descartan */ }
 delete pend[sid];
 if (!Object.keys(pend).length) delete acc.pendingProgress;
 setTimeout(() => {
  saveState();
  showToast(`✓ Se restauró el progreso guardado de ${SUBJECTS_DB[sid] ? (SUBJECTS_DB[sid].shortName || SUBJECTS_DB[sid].fullName || sid) : sid}`, 5000);
 }, 0);
}

function restoreProgressIntoAccount(acc, data) {
 const restored = [];
 const pending = [];
 Object.keys(data.subjects).forEach(sid => {
  if (SUBJECTS_DB[sid]) {
   if (applySubjectProgress(acc, sid, data.subjects[sid])) restored.push(sid);
  } else {
   if (!acc.pendingProgress) acc.pendingProgress = {};
   if (acc.pendingProgress[sid] || Object.keys(acc.pendingProgress).length < PROGRESS_PENDING_MAX) {
    acc.pendingProgress[sid] = data.subjects[sid];
    pending.push(sid);
   }
  }
 });
 if (data.targetScore != null) acc.targetScore = data.targetScore;
 if (data.studyDays.length) acc.studyDays = Array.from(new Set([...(acc.studyDays || []), ...data.studyDays])).sort();
 if (data.activeSubject && SUBJECTS_DB[data.activeSubject]) acc.activeSubject = data.activeSubject;
 return { restored, pending };
}

async function importProgressFromParsed(parsed) {
 await progressWaitPacks();
 const data = parseProgressBackup(parsed);
 if (!data) { showToast('✕ Error: el archivo no contiene progreso de Nodo (o está vacío)', 5000); return false; }
 const up = getUserProfile();
 const known = Object.keys(data.subjects).filter(sid => SUBJECTS_DB[sid]);
 const unknown = Object.keys(data.subjects).filter(sid => !SUBJECTS_DB[sid]);
 const names = known.map(sid => SUBJECTS_DB[sid].shortName || SUBJECTS_DB[sid].fullName || sid);
 const when = data.exportedAt ? new Date(data.exportedAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'fecha desconocida';
 const msg = `Copia de ${data.userName || 'perfil sin nombre'} (exportada el ${when}).\n\n` +
  (names.length ? `Se restaurarán estadísticas, trampas, historial, planificador y sesión de: ${names.join(', ')}.\n` : '') +
  (unknown.length ? `${unknown.length} asignatura(s) aún no están en este dispositivo (${unknown.join(', ')}): su progreso se guardará y se aplicará cuando las importes.\n` : '') +
  `\nNo se modifican los bancos de preguntas, tus notas ni tus chuletas. Antes se descargará una copia del estado actual.`;
 if (!(await showConfirmDialog({ title: `¿Restaurar progreso en ${up.userName}?`, message: msg, confirmText: 'Restaurar progreso', danger: false }))) {
  showToast('Importación cancelada');
  return false;
 }
 if (userHasActivity(up)) {
  try { downloadProgressJson(buildProgressBackup(up), `progreso_previo_a_importar_${fileSafeName(up.userName || up.id)}_${getTodayDateStr()}.json`); } catch (e) { /* ignorar */ }
  try { localStorage.setItem(STORAGE_KEY + '_pre_import_' + up.id, JSON.stringify(up)); } catch (e) { /* sin espacio */ }
 }
 const r = restoreProgressIntoAccount(up, data);
 if (typeof plResyncAll === 'function') plResyncAll('force'); // copia antigua o sin logicV: plan a la lógica actual
 saveState();
 refreshAfterProgressImport();
 showToast(`✓ Progreso restaurado en ${r.restored.length} asignatura(s)` + (r.pending.length ? ` · ${r.pending.length} pendiente(s) de importar su asignatura` : ''), 6000);
 return true;
}

function importProgressBackup(event) {
 const input = event && event.target;
 const file = input && input.files && input.files[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = e => {
  let parsed;
  try { parsed = JSON.parse(e.target.result); } catch (err) { showToast('✕ Error: archivo JSON no válido'); return; }
  importProgressFromParsed(parsed).catch(() => showToast('✕ No se pudo importar el progreso'));
 };
 reader.onerror = () => showToast('✕ No se pudo leer el archivo');
 reader.readAsText(file);
 try { input.value = ''; } catch (e) { /* entrada simulada */ }
}
