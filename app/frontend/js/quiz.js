// ============================================================================
// PROPORTIONAL SCORING FOR CHECKBOX (MULTI) QUESTIONS
// ============================================================================
function getMultiMatchDetails(q) {
 const st = getState();
 const userAns = Array.isArray(st.answers[q.id]) ? st.answers[q.id] : [];
 const totalRequired = Array.isArray(q.ans) ? q.ans.length : 1;
 const matchedCount = userAns.filter(idx => q.ans.includes(idx)).length;
 const score = totalRequired > 0 ? (matchedCount / totalRequired) : 0;
 return { matchedCount, totalRequired, selectedCount: userAns.length, score };
}

function getQuestionStatus(q) {
 if (!q || !isQuestionAnswered(q)) return 'unanswered';
 const sc = getQuestionScore(q);
 if (sc >= 0.9999) return 'correct';
 if (sc > 0) return 'partial';
 return 'wrong';
}

function isQuestionCorrect(q) {
 return getQuestionScore(q) >= 0.9999;
}

function isQuestionWrong(q) {
 return getQuestionStatus(q) === 'wrong';
}

function isQuestionAnswered(q) {
 const st = getState();
 const userAns = st.answers[q.id];
 if (!userAns) return false;
 if (q.type === 'single' || q.type === 'multi') {
 return Array.isArray(userAns) && userAns.length > 0;
 }
 if (q.type === 'match') {
 return Array.isArray(userAns) && userAns.some(v => v && v.trim() !== '');
 }
 return false;
}

function isQuestionPartiallyAnswered(q) {
 const st = getState();
 const userAns = st.answers[q.id];
 if (!Array.isArray(userAns)) return false;
 if (q.type === 'multi') {
 const needed = q.select || q.ans.length;
 return userAns.length > 0 && userAns.length < needed;
 }
 if (q.type === 'match') {
 const filled = userAns.filter(v => v && v.trim() !== '').length;
 // v12.4: las descripciones sin pareja (ans vacío) no cuentan como pendientes
 const required = q.pairs.filter(p => p.ans).length;
 return filled > 0 && filled < required;
 }
 return false;
}

// ============================================================================
// Repaso espaciado: `streak` = aciertos seguidos desde el último fallo (por pregunta).
// La fecha del próximo repaso NO se guarda: se calcula desde lastDate, la racha y la fecha
// del examen, así que al cambiar el examen todo se recoloca solo.
// ============================================================================
const SR_STEPS = [0, 1, 3, 7, 14, 30]; // días tras el último intento según la racha
const SR_DAY = 86400000;
function srDayNum(d) { const x = new Date(d); if (isNaN(x)) return null; return Math.round(new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime() / SR_DAY); }
function srTodayNum() { return srDayNum(Date.now()); }
// Racha guardada; en estadísticas antiguas (sin `streak`) se deduce de forma que nada cambie:
// fallada = 0; acertada = sus aciertos totales (como máximo 2), igual que la regla anterior de «dominada».
function srStreak(s) {
 if (!s || !(s.attempts > 0)) return 0;
 if (s.lastResult !== 'correct') return 0;
 if (typeof s.streak === 'number' && isFinite(s.streak) && s.streak >= 0) return s.streak;
 return Math.max(1, Math.min(2, s.correct || 0));
}
// Día del examen de la asignatura activa (número de día local) o null
function srExamDayNum() {
 try {
  const sp = getSubjProfile();
  const v = sp && sp.planner && sp.planner.examDate;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? srDayNum(new Date(+m[1], +m[2] - 1, +m[3])) : null;
 } catch (e) { return null; }
}
// Día en que vuelve a tocar una pregunta: fallada, el mismo día; acertada, 1-3-7-14-30 días después,
// pero nunca más allá de la víspera del examen (como mínimo, el día siguiente).
function srDueDayNum(s, examDay) {
 if (!s || !(s.attempts > 0)) return null;
 const last = s.lastDate ? srDayNum(s.lastDate) : null;
 if (last === null) return srTodayNum();
 const k = srStreak(s);
 if (k === 0) return last;
 let iv = SR_STEPS[Math.min(k, SR_STEPS.length - 1)];
 const ex = examDay === undefined ? srExamDayNum() : examDay;
 if (ex !== null && ex > last) iv = Math.min(iv, ex - last - 1);
 return last + Math.max(1, iv);
}
function srIsDue(s, today, examDay) {
 const d = srDueDayNum(s, examDay);
 return d !== null && d <= (today === undefined ? srTodayNum() : today);
}

function recordQuestionEvaluation(qId, scoreOrBool) {
 registerStudyDay();
 const sp = getSubjProfile();
 const st = getState();
 if (!sp.questionStats) sp.questionStats = {};
 const score = typeof scoreOrBool === 'number' ? scoreOrBool : (scoreOrBool ? 1 : 0);

 const prev = sp.questionStats[qId] || {
 attempts: 0,
 correct: 0,
 partial: 0,
 wrong: 0,
 pointsSum: 0,
 lastResult: null,
 lastScore: 0,
 lastDate: null,
 hintsUsed: 0
 };

 if (typeof prev.pointsSum !== 'number') {
 prev.pointsSum = prev.correct || 0;
 }
 if (typeof prev.partial !== 'number') {
 prev.partial = 0;
 }

 // Racha (repaso espaciado): un fallo la pone a 0; un acierto solo suma si la pregunta «tocaba»
 // (fallada, o ya ha vencido su intervalo). Acertarla otra vez el mismo día no adelanta el repaso.
 const prevStreak = srStreak(prev);
 const wasDue = prev.attempts === 0 || srIsDue(prev);
 prev.attempts += 1;
 prev.pointsSum = Math.round((prev.pointsSum + score) * 10000) / 10000;
 prev.lastScore = score;

 if (score >= 0.9999) {
 prev.correct += 1;
 prev.lastResult = 'correct';
 prev.streak = wasDue ? prevStreak + 1 : Math.max(1, prevStreak);
 } else if (score > 0) {
 prev.partial += 1;
 prev.lastResult = 'partial';
 prev.streak = 0;
 } else {
 prev.wrong += 1;
 prev.lastResult = 'wrong';
 prev.streak = 0;
 }

 prev.lastDate = new Date().toISOString();
 if (st.hintVisible && st.hintVisible[qId]) {
 prev.hintsUsed = (prev.hintsUsed || 0) + 1;
 }
 sp.questionStats[qId] = prev;
}

// Última copia buena (solo en la app Android): se guarda fuera del WebView, en el almacenamiento privado de la app,
// y solo si lo que hay en localStorage se lee bien y tiene progreso. Así, si el guardado se daña, se recupera sola.
let lastGoodCommitAt = 0;
let storageRestoredFromGood = false;
function commitGoodState(force) {
 try {
  if (typeof window.AndroidBridge === 'undefined' || !AndroidBridge.saveGoodState) return;
  const now = Date.now();
  if (!force && now - lastGoodCommitAt < 30000) return;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  const parsed = JSON.parse(raw);
  if (!parsed || !parsed.users || !Object.values(parsed.users).some(u => u && userHasActivity(u))) return;
  lastGoodCommitAt = now;
  AndroidBridge.saveGoodState(raw);
 } catch (e) { /* no crítico */ }
}

// Texto para Ajustes: cuándo se guardó por última vez la copia buena interna
function goodStateInfoLine() {
 try {
  const t = Number(AndroidBridge.goodStateTime());
  if (!t) return 'Todavía no hay copia interna: se crea sola al estudiar y al salir de la app.';
  const d = new Date(t);
  const pad = n => String(n).padStart(2, '0');
  return 'Última copia guardada: ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' a las ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '. Se recupera sola si el guardado se daña.';
 } catch (e) { return 'No disponible en esta versión.'; }
}

function readGoodState() {
 try {
  if (typeof window.AndroidBridge === 'undefined' || !AndroidBridge.loadGoodState) return null;
  const s = AndroidBridge.loadGoodState();
  if (!s) return null;
  const p = JSON.parse(s);
  return (p && typeof p === 'object' && p.users) ? p : null;
 } catch (e) { return null; }
}

function keepCorruptCopy(raw) {
 try {
  const prefix = STORAGE_KEY + '_corrupt_backup';
  localStorage.setItem(prefix + '_' + Date.now(), raw);
  // conserva solo las 2 más recientes
  const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix + '_')).sort();
  while (keys.length > 2) localStorage.removeItem(keys.shift());
 } catch (e) { /* sin espacio */ }
}

function saveState() {
 if (typeof rvInvalidateModCache === 'function') rvInvalidateModCache(); // caché de «Qué repasar» (review.js)
 try {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appStore));
  commitGoodState(false);
  return true;
 } catch (e) {
  console.warn('No se pudo guardar en localStorage:', e);
  const now = Date.now();
  if (now - lastSaveErrorToastAt > 30000) {
   lastSaveErrorToastAt = now;
   showToast('⚠️ No se pudo guardar tu progreso (almacenamiento lleno o bloqueado). Exporta una copia .json desde tu perfil.', 8000);
  }
  return false;
 }
}

window.addEventListener('beforeunload', () => {
 saveState();
});

function loadState() {
 try {
 const raw = localStorage.getItem(STORAGE_KEY);
 if (raw) {
 let parsed = null;
 try { parsed = JSON.parse(raw); } catch (parseErr) { parsed = null; }
 if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.users) {
 keepCorruptCopy(raw);
 const good = readGoodState();
 if (good) {
 parsed = good;
 storageRestoredFromGood = true;
 } else {
 if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
 storageRecoveredFromCorrupt = true;
 parsed = {};
 }
 }
 }
 if (parsed.users) {
 appStore = { ...appStore, ...parsed };
 }
 Object.keys(USERS_META).forEach(uid => {
 if (!appStore.users[uid]) appStore.users[uid] = createDefaultUserAccount(uid);
 });
 Object.keys(appStore.users || {}).forEach(uid => {
 const u = appStore.users[uid];
 if (!u) return;
 if (!u.userName) u.userName = (USERS_META[uid] && USERS_META[uid].displayName) || uid;
 if (!u.id) u.id = uid;
 if (u.subjects) {
 ['sad', 'cyberops'].forEach(sid => {
 if (u.subjects[sid]) {
 u.subjects[sid].studiedMaxModule = getSubjectMaxModule(sid);
 const sess = u.sessions && u.sessions[sid];
 if (sess && Array.isArray(sess.sessionIds) && sess.sessionIds.length === 162) {
 sess.sessionIds = SUBJECTS_DB[sid].questions.map(q => q.id);
 sess.sessionLabel = `Temario Completo (${SUBJECTS_DB[sid].questions.length} preg.)`;
 }
 }
 });
 if (u.subjects.aso) {
 u.subjects.aso.studiedMaxModule = getSubjectMaxModule('aso');
 const asoSess = u.sessions && u.sessions.aso;
 if (asoSess && Array.isArray(asoSess.sessionIds) && asoSess.sessionIds.length === 85) {
 asoSess.sessionIds = SUBJECTS_DB.aso.questions.map(q => q.id);
 asoSess.sessionLabel = `Temario Completo (${SUBJECTS_DB.aso.questions.length} preg.)`;
 }
 }
 }
 // Sesiones creadas cuando una asignatura aún no tenía preguntas: se regeneran con el banco actual
 Object.keys(SUBJECTS_DB).forEach(sid => {
 const sess = u.sessions && u.sessions[sid];
 if (sess && Array.isArray(sess.sessionIds) && sess.sessionIds.length === 0 && SUBJECTS_DB[sid].questions.length) {
 u.sessions[sid] = createDefaultSessionState(sid);
 }
 });
 });
 } else if (readGoodState()) {
 // No hay guardado principal pero sí una copia buena de la app: se recupera
 appStore = { ...appStore, ...readGoodState() };
 Object.keys(USERS_META).forEach(uid => {
 if (!appStore.users[uid]) appStore.users[uid] = createDefaultUserAccount(uid);
 });
 storageRestoredFromGood = true;
 } else {
 const legMultiRaw = localStorage.getItem(LEGACY_MULTI_KEY);
 if (legMultiRaw) {
 const legM = JSON.parse(legMultiRaw);
 const martaAcc = appStore.users.principal;
 martaAcc.targetScore = legM.targetScore || 75;
 martaAcc.studyDays = legM.studyDays || [];
 if (legM.subjects) {
 if (legM.subjects.aso) martaAcc.subjects.aso = legM.subjects.aso;
 if (legM.subjects.cyberops) {
 martaAcc.subjects.cyberops = legM.subjects.cyberops;
 martaAcc.subjects.sad = copyObj(legM.subjects.cyberops);
 }
 }
 if (legM.sessions) {
 if (legM.sessions.aso) martaAcc.sessions.aso = { ...createDefaultSessionState('aso'), ...legM.sessions.aso };
 if (legM.sessions.cyberops) martaAcc.sessions.cyberops = { ...createDefaultSessionState('sad'), ...legM.sessions.cyberops };
 }
 saveState();
 } else {
 const legacyRaw = localStorage.getItem(LEGACY_V2_KEY);
 if (legacyRaw) {
 const leg = JSON.parse(legacyRaw);
 const martaAcc = appStore.users.principal;
 if (leg.userProfile) {
 martaAcc.targetScore = leg.userProfile.targetScore || 75;
 martaAcc.studyDays = leg.userProfile.studyDays || [];
 const cpData = {
 studiedMaxModule: getSubjectMaxModule('sad'),
 questionStats: leg.userProfile.questionStats || {},
 trapQuestions: leg.userProfile.trapQuestions || {},
 questionNotes: leg.userProfile.questionNotes || {},
 attemptsHistory: leg.userProfile.attemptsHistory || []
 };
 martaAcc.subjects.cyberops = cpData;
 martaAcc.subjects.sad = copyObj(cpData);
 }
 saveState();
 }
 }
 }
 } catch (e) {
 console.warn('Error cargando estado:', e);
 try {
 const rawBk = localStorage.getItem(STORAGE_KEY);
 if (rawBk) localStorage.setItem(STORAGE_KEY + '_corrupt_backup', rawBk);
 } catch (e3) { /* sin espacio */ }
 storageRecoveredFromCorrupt = true;
 }
}

function copyObj(o) {
 return JSON.parse(JSON.stringify(o));
}

function switchUser(newUserId) {
 if (!USERS_META[newUserId] && !(appStore.users && appStore.users[newUserId])) return;
 stopTimer();
 saveState();
 appStore.activeUserId = newUserId;
 if (typeof topicsApplyAll === 'function') topicsApplyAll();
 cheatSheetCategory = 'all';

 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const st = getState();

 renderCustomHeaderDropdowns();
 document.getElementById('brand-icon').innerHTML = niSubj(cfg.icon);
 document.getElementById('header-subject-subtitle').textContent = `${cfg.fullName} • Perfil de ${up.userName}`;

 populateTopicSelectors();
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';

 const validIds = new Set(getActiveBankQuestions().map(q => q.id));
 if (!Array.isArray(st.sessionIds) || st.sessionIds.length === 0) {
 st.sessionIds = Array.from(validIds);
 }
 st.filteredIds = st.sessionIds.filter(id => validIds.has(id));
 if (st.currentIndex >= st.filteredIds.length) st.currentIndex = 0;

 if (st.mode === 'exam' && st.timerEnabled && !st.examSubmitted && st.timerSeconds > 0) {
 resumeTimer();
 } else {
 document.getElementById('timer-badge').classList.add('hidden');
 }

 saveState();
 renderAll();
 showToast(`👤 Perfil activo: ${up.userName}`);
}

function switchSubject(newSubjId) {
 if (!SUBJECTS_DB[newSubjId]) return;
 stopTimer();
 saveState();
 const up = getUserProfile();
 up.activeSubject = newSubjId;
 if (typeof topicsApplyAll === 'function') topicsApplyAll();
 cheatSheetCategory = 'all';

 const cfg = getCurrentSubjectConfig();
 const st = getState();

 renderCustomHeaderDropdowns();
 document.getElementById('brand-icon').innerHTML = niSubj(cfg.icon);
 document.getElementById('header-subject-subtitle').textContent = `${cfg.fullName} • Perfil de ${up.userName}`;

 populateTopicSelectors();
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';

 const validIds = new Set(getActiveBankQuestions().map(q => q.id));
 if (!Array.isArray(st.sessionIds) || st.sessionIds.length === 0) {
 st.sessionIds = Array.from(validIds);
 }
 st.filteredIds = st.sessionIds.filter(id => validIds.has(id));
 if (st.currentIndex >= st.filteredIds.length) st.currentIndex = 0;

 if (st.mode === 'exam' && st.timerEnabled && !st.examSubmitted && st.timerSeconds > 0) {
 resumeTimer();
 } else {
 document.getElementById('timer-badge').classList.add('hidden');
 }

 saveState();
 renderAll();
 showToast(`${cfg.icon} Asignatura: ${cfg.fullName}`);
}

function shuffleArray(arr) {
 const copy = [...arr];
 for (let i = copy.length - 1; i > 0; i--) {
 const j = Math.floor(Math.random() * (i + 1));
 [copy[i], copy[j]] = [copy[j], copy[i]];
 }
 return copy;
}

function sampleBalancedAcrossTopics(count, groupSequentiallyByTopic = false) {
 const activeQuestions = getActiveBankQuestions();
 const byModule = {};
 activeQuestions.forEach(q => {
 if (!byModule[q.module]) byModule[q.module] = [];
 byModule[q.module].push(q.id);
 });

 const moduleKeys = Object.keys(byModule).map(Number).sort((a, b) => a - b);
 moduleKeys.forEach(m => {
 byModule[m] = shuffleArray(byModule[m]);
 });

 const selected = [];
 let round = 0;

 while (selected.length < count) {
 let addedInRound = false;
 const roundModules = shuffleArray(moduleKeys);
 for (const m of roundModules) {
 if (byModule[m].length > round) {
 selected.push(byModule[m][round]);
 addedInRound = true;
 if (selected.length >= count) break;
 }
 }
 if (!addedInRound) break;
 round++;
 }

 if (groupSequentiallyByTopic) {
 return selected.sort((aId, bId) => {
 const qa = getQuestionById(aId);
 const qb = getQuestionById(bId);
 if (qa.module !== qb.module) return qa.module - qb.module;
 return qa.id - qb.id;
 });
 }

 return shuffleArray(selected);
}

function sampleSmartWeightedAcrossTopics(count, groupSequentiallyByTopic = false) {
 const activeQuestions = getActiveBankQuestions();
 const up = getUserProfile();
 const sp = getSubjProfile();
 const goal = getSubjectGoal(null, up);

 const modStats = {};
 activeQuestions.forEach(q => {
 if (!modStats[q.module]) modStats[q.module] = { points: 0, evaluated: 0 };
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 if (s && s.attempts > 0) {
 modStats[q.module].evaluated++;
 const pts = typeof s.lastScore === 'number' ? s.lastScore : (s.lastResult === 'correct' ? 1 : 0);
 modStats[q.module].points += pts;
 }
 });

 const nowTs = Date.now();
 function getWeight(q) {
 let w = 1.0;
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 const isTrap = !!(sp.trapQuestions && sp.trapQuestions[q.id]);
 const ms = modStats[q.module];
 const modWeak = ms && ms.evaluated > 0 && ((ms.points / ms.evaluated) * 100) < goal;

 // v12.4: repaso espaciado — cuantos más días sin repasar, más peso (1 d ≈ +1, 3 d ≈ +2, 7+ d = +3)
 const lastTs = s && s.lastDate ? new Date(s.lastDate).getTime() : 0;
 const daysSince = lastTs ? Math.max(0, (nowTs - lastTs) / 86400000) : 0;
 const spacing = Math.min(3, Math.log2(1 + daysSince));

 if (!s || !s.attempts) {
 w += 3.0;
 } else if (s.lastResult === 'wrong') {
 w += 6.5 + spacing * 0.5;
 } else if (s.lastResult === 'partial') {
 w += 3.5 + spacing * 0.5;
 } else {
 w = 0.45 + spacing;
 }

 if (isTrap) w += 4.5;
 if (s && s.hintsUsed > 0) w += 2.0;
 if (modWeak) w += 3.0;
 return w;
 }

 function pickWeightedOne(candidates) {
 const totalW = candidates.reduce((acc, q) => acc + getWeight(q), 0);
 let r = Math.random() * totalW;
 for (let i = 0; i < candidates.length; i++) {
 r -= getWeight(candidates[i]);
 if (r <= 0) return candidates[i];
 }
 return candidates[candidates.length - 1];
 }

 const byModule = {};
 activeQuestions.forEach(q => {
 if (!byModule[q.module]) byModule[q.module] = [];
 byModule[q.module].push(q);
 });

 const selectedSet = new Set();
 const moduleKeys = shuffleArray(Object.keys(byModule).map(Number));

 for (const m of moduleKeys) {
 if (selectedSet.size >= count) break;
 const pool = byModule[m].filter(q => !selectedSet.has(q.id));
 if (pool.length > 0) {
 selectedSet.add(pickWeightedOne(pool).id);
 }
 }

 while (selectedSet.size < count) {
 const remaining = activeQuestions.filter(q => !selectedSet.has(q.id));
 if (remaining.length === 0) break;
 selectedSet.add(pickWeightedOne(remaining).id);
 }

 const selected = Array.from(selectedSet);
 if (groupSequentiallyByTopic) {
 return selected.sort((aId, bId) => {
 const qa = getQuestionById(aId);
 const qb = getQuestionById(bId);
 if (qa.module !== qb.module) return qa.module - qb.module;
 return qa.id - qb.id;
 });
 }
 return shuffleArray(selected);
}

function updateScopeToggleUI() {}
function toggleStudiedScope() {}

function populateTopicSelectors(targetSubjId = null) {
 const up = getUserProfile();
 const sid = targetSubjId || up.activeSubject;
 const cfg = SUBJECTS_DB[sid];
 const sp = up.subjects[sid] || createDefaultSubjectProfile(sid);
 const maxMod = sp.studiedMaxModule || cfg.defaultMaxModule;

 const countsByMod = {};
 cfg.questions.filter(q => q.module <= maxMod).forEach(q => {
 countsByMod[q.module] = (countsByMod[q.module] || 0) + 1;
 });

 const sortedMods = Object.keys(countsByMod).map(Number).sort((a, b) => a - b);

 if (!targetSubjId || targetSubjId === up.activeSubject) {
 const filterModSel = document.getElementById('filter-module');
 const prevFilterVal = filterModSel.value;
 filterModSel.innerHTML = `<option value="all">Tema: Todos (1–${maxMod})</option>`;
 sortedMods.forEach(m => {
 const label = `${cfg.moduleNames[m] || 'Tema ' + m} (${countsByMod[m]} preg.)`;
 const opt1 = document.createElement('option');
 opt1.value = String(m);
 opt1.textContent = label;
 filterModSel.appendChild(opt1);
 });
 if (prevFilterVal && (prevFilterVal === 'all' || Number(prevFilterVal) <= maxMod)) {
 filterModSel.value = prevFilterVal;
 } else {
 filterModSel.value = 'all';
 }
 }

 const setupTopicSel = document.getElementById('setup-topic-select');
 if (setupTopicSel) {
 setupTopicSel.innerHTML = '';
 sortedMods.forEach(m => {
 const label = `${cfg.moduleNames[m] || 'Tema ' + m} (${countsByMod[m]} preg.)`;
 const opt2 = document.createElement('option');
 opt2.value = String(m);
 opt2.textContent = label;
 setupTopicSel.appendChild(opt2);
 });
 }
}

// Las respuestas se mezclan SIEMPRE (única, múltiple y las opciones del desplegable de relacionar).
// El orden se guarda por pregunta en st.shuffledOptMaps (índices del orden original), así la corrección,
// los "por qué no" y las estadísticas siguen ligados a la opción, nunca a la posición.
// Opciones que dependen de su posición ("Todas las anteriores", "Ninguna de las anteriores", "Ambas"...)
// se quedan al final en su orden original.
const NODO_PIN_LAST_RE = /\b(las|los) anteriores\b|\bof the above\b|^\s*(ambas|both)\b|^\s*[a-d]\s*(\)|,)?\s*(y|and)\s*[a-d]\b/i;
function nodoOptTexts(q) {
 return (q.type === 'match') ? (q.choices || []) : (q.opts || []);
}
// Evita, si se puede, el orden original (en relacionar suele ser el de las respuestas correctas)
// y el mismo orden que la última vez que se abrió.
function nodoBuildOptOrder(texts, prev, extraAvoid) {
 const idx = texts.map((_, i) => i);
 const pinned = idx.filter(i => NODO_PIN_LAST_RE.test(String(texts[i] == null ? '' : texts[i])));
 const free = idx.filter(i => !pinned.includes(i));
 const avoid = [free.join(',')];
 if (Array.isArray(prev)) avoid.push(prev.filter(i => free.includes(i)).join(','));
 if (Array.isArray(extraAvoid)) avoid.push(extraAvoid.filter(i => free.includes(i)).join(','));
 let order = shuffleArray(free);
 for (let t = 0; t < 12 && free.length >= 3 && avoid.includes(order.join(',')); t++) order = shuffleArray(free);
 return order.concat(pinned);
}
function getOptionOrder(q) {
 const st = getState();
 const texts = nodoOptTexts(q);
 if (!st.shuffledOptMaps || typeof st.shuffledOptMaps !== 'object') st.shuffledOptMaps = {};
 const cur = st.shuffledOptMaps[q.id];
 if (!Array.isArray(cur) || cur.length !== texts.length) {
  // En relacionar: que el desplegable no salga en el mismo orden que las respuestas correctas de la izquierda
  const answerOrder = (q.type === 'match' && Array.isArray(q.pairs)) ? q.pairs.map(p => texts.indexOf(p.ans)).filter(i => i >= 0) : null;
  st.shuffledOptMaps[q.id] = nodoBuildOptOrder(texts, nodoPrevOrders[q.id], answerOrder);
  nodoPrevOrders[q.id] = st.shuffledOptMaps[q.id];
 }
 return st.shuffledOptMaps[q.id];
}
// Al ABRIR una pregunta (no en cada repintado) se baraja de nuevo, salvo que ya tenga algo marcado
// o esté corregida: entonces se mantiene el orden con el que se contestó.
let nodoLastShownQ = null;
const nodoPrevOrders = {};
function nodoReshuffleOnOpen(q) {
 if (!q) return;
 const st = getState();
 if (nodoLastShownQ === q.id) return;
 nodoLastShownQ = q.id;
 const a = st.answers ? st.answers[q.id] : undefined;
 const hasAnswer = Array.isArray(a) && a.some(v => v !== '' && v !== null && v !== undefined);
 const corrected = (st.mode === 'practice' && st.checked && st.checked[q.id]) || (st.mode === 'exam' && st.examSubmitted);
 if (!hasAnswer && !corrected && st.shuffledOptMaps) delete st.shuffledOptMaps[q.id];
}

function resetFilters() {
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';
 applyFilters();
}

function prevQuestion() {
 const st = getState();
 if (st.currentIndex > 0) {
 st.currentIndex--;
 saveState();
 renderAll();
 }
}

function nextQuestion() {
 const st = getState();
 if (st.currentIndex < st.filteredIds.length - 1) {
 st.currentIndex++;
 saveState();
 renderAll();
 }
}

function jumpToFilteredIndex(idx) {
 const st = getState();
 st.currentIndex = idx;
 toggleNavModal(false);
 saveState();
 renderAll();
}

function selectSingleOption(qId, origOptIdx) {
 const st = getState();
 const isLocked = (st.mode === 'practice' && st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);
 if (isLocked) return;

 st.answers[qId] = [origOptIdx];
 saveState();
 renderQuestionCard();
 updateStatsUI();
}

function toggleMultiOption(qId, origOptIdx, maxSelect) {
 const st = getState();
 const isLocked = (st.mode === 'practice' && st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);
 if (isLocked) return;

 let current = Array.isArray(st.answers[qId]) ? [...st.answers[qId]] : [];
 const pos = current.indexOf(origOptIdx);
 if (pos >= 0) {
 current.splice(pos, 1);
 } else {
 if (current.length >= maxSelect) current.shift();
 current.push(origOptIdx);
 }
 st.answers[qId] = current;
 saveState();
 renderQuestionCard();
 updateStatsUI();
}

function updateMatchSelection(qId, pairIdx, value) {
 const st = getState();
 const isLocked = (st.mode === 'practice' && st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);
 if (isLocked) return;

 const q = getQuestionById(qId);
 let current = Array.isArray(st.answers[qId]) ? [...st.answers[qId]] : new Array(q.pairs.length).fill('');
 current[pairIdx] = value;
 st.answers[qId] = current;
 saveState();
 updateStatsUI();
}

function checkCurrentAnswer() {
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 const q = getQuestionById(qId);
 if (!q) return;

 // v12.4: no evaluar (ni registrar como fallo) una pregunta en blanco
 if (!st.checked[qId] && !isQuestionAnswered(q)) {
 showToast(q.type === 'match'
 ? '⚠️ Empareja al menos una opción antes de comprobar.'
 : '⚠️ Selecciona una respuesta antes de comprobar.');
 return;
 }

 if (!st.checked[qId]) {
 st.checked[qId] = true;
 recordQuestionEvaluation(qId, getQuestionScore(q));
 }

 const allChecked = st.sessionIds.length > 0 && st.sessionIds.every(id => !!st.checked[id]);
 if (st.mode === 'practice' && allChecked) {
 st.practiceCompleted = true;
 st.resultsCardDismissed = false;
 logAttemptToHistory(false);
 saveState();
 renderAll();
 window.scrollTo({ top: 0, behavior: 'smooth' });
 showToast('🏁 ¡Tanda completada! Resumen de resultados guardado en tu historial.');
 return;
 }

 saveState();
 renderAll();
}

function finishPracticeRound() {
 const st = getState();
 if (st.mode === 'exam') return;

 st.sessionIds.forEach(id => {
 const q = getQuestionById(id);
 if (q && !st.checked[id] && isQuestionAnswered(q)) {
 st.checked[id] = true;
 recordQuestionEvaluation(id, getQuestionScore(q));
 }
 });

 const evaluatedAny = st.sessionIds.some(id => !!st.checked[id]);
 if (!evaluatedAny) {
 showToast('⚠️ Responde y comprueba al menos una pregunta antes de ver el resumen.');
 return;
 }

 st.practiceCompleted = true;
 st.resultsCardDismissed = false;
 const entry = logAttemptToHistory(false);
 saveState();
 renderAll();
 window.scrollTo({ top: 0, behavior: 'smooth' });
 if (entry) {
 showToast(`🏁 Resumen listo y guardado (${formatPctEs(entry.pct)} • ${formatNumberEs(entry.pointsEarned, 2)}/${entry.total} ptos)`);
 }
}

function reopenResultsCard() {
 const st = getState();
 st.resultsCardDismissed = false;
 saveState();
 renderAll();
 window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleFlag() {
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 st.flagged[qId] = !st.flagged[qId];
 saveState();
 renderQuestionCard();
}

function toggleTrap() {
 const st = getState();
 const sp = getSubjProfile();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 if (!sp.trapQuestions) sp.trapQuestions = {};
 sp.trapQuestions[qId] = !sp.trapQuestions[qId];
 saveState();
 renderQuestionCard();
 showToast(sp.trapQuestions[qId] ? '⚠️ Marcada como Pregunta Trampa' : 'Marca de trampa eliminada');
}

function toggleNotePanel() {
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 if (!st.noteOpen) st.noteOpen = {};
 st.noteOpen[qId] = !st.noteOpen[qId];
 saveState();
 renderQuestionCard();
 if (st.noteOpen[qId]) {
 setTimeout(() => {
 const ta = document.getElementById('personal-note-input');
 if (ta) ta.focus();
 }, 50);
 }
}

function saveCurrentQuestionNote(val) {
 const st = getState();
 const sp = getSubjProfile();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 if (!sp.questionNotes) sp.questionNotes = {};
 if (val && val.trim() !== '') {
 sp.questionNotes[qId] = val;
 } else {
 delete sp.questionNotes[qId];
 }
 saveState();
 const hasNote = !!(sp.questionNotes && sp.questionNotes[qId] && sp.questionNotes[qId].trim() !== '');
 const btnNote = document.getElementById('btn-note');
 if (btnNote) {
 btnNote.className = hasNote
 ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-cyan-500 bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 transition flex items-center gap-1'
 : 'px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-cyan-500/10 hover:border-cyan-500/40 transition flex items-center gap-1 text-slate-600 dark:text-slate-300';
 }
}

function appendNoteTag(tagText) {
 const ta = document.getElementById('personal-note-input');
 if (!ta) return;
 const current = ta.value.trim();
 ta.value = current ? `${current} ${tagText}` : tagText;
 saveCurrentQuestionNote(ta.value);
}

function toggleHint() {
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId) return;
 // v12.4: sin pistas durante un simulacro en curso
 if (st.mode === 'exam' && !st.examSubmitted) {
 showToast('🔒 Las pistas no están disponibles durante el simulacro (se muestran al entregarlo).');
 return;
 }
 if (!st.hintVisible) st.hintVisible = {};
 st.hintVisible[qId] = !st.hintVisible[qId];
 saveState();
 renderQuestionCard();
}

