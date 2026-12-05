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
const PROGRESS_FIELDS = ['questionStats', 'trapQuestions', 'attemptsHistory', 'planner'];
const PROGRESS_PENDING_MAX = 40;

function progressIsObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function progressSafeSubjectId(sid) {
 return typeof sid === 'string' && /^[A-Za-z0-9_\-]{1,64}$/.test(sid) && !(sid in Object.prototype);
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
  if (tid !== sid && acc.subjects[tid] !== undefined) return; // si el respaldo ya trae la clave real, manda esa
  const out = {};
  PROGRESS_FIELDS.forEach(k => { if (s[k] !== undefined) out[k] = s[k]; });
  // sessions: dentro de la asignatura (esquema nuevo) o en acc.sessions[sid] (respaldo completo)
  const sess = progressIsObj(s.sessions) ? s.sessions : (progressIsObj(acc.sessions) && progressIsObj(acc.sessions[sid]) ? acc.sessions[sid] : null);
  if (sess) out.sessions = sess;
  subjects[tid] = out;
 });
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
 const data = parseProgressBackup(parsed);
 if (!data) { showToast('✕ Error: el archivo no contiene un progreso válido de Nodo', 5000); return false; }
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
 saveState();
 if (typeof populateTopicSelectors === 'function') populateTopicSelectors();
 if (typeof renderUserProfileModal === 'function') renderUserProfileModal();
 renderAll();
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
