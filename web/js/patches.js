// ============================================================================
// MÓDULO INTEGRAL V12 — MEJORAS Y CORRECCIONES CONSOLIDADAS ANTES DE WINDOW BINDING
// ============================================================================
let liveLangPeek = {};
let lastTimerSaveAt = 0;

function formatRichText(str) {
 return escapeHtml(str).replace(/`([^`]+)`/g, '<code class="inline-code-pill">$1</code>');
}

// Fusión no destructiva entre sad y cyberops (conserva el progreso previo como el 65,9% en ambos idiomas)
function syncCyberopsBilingualProfiles() {
 return; // Nodo: ya no hay banco gemelo en inglés
 Object.values(appStore.users || {}).forEach(u => {
  if (!u || !u.subjects) return;
  if (!u.subjects.sad) u.subjects.sad = createDefaultSubjectProfile('sad');
  if (!u.subjects.cyberops) u.subjects.cyberops = createDefaultSubjectProfile('cyberops');
  const es = u.subjects.sad;
  const en = u.subjects.cyberops;

  es.questionStats = es.questionStats || {};
  en.questionStats = en.questionStats || {};
  const allStatKeys = new Set([...Object.keys(es.questionStats), ...Object.keys(en.questionStats)]);
  allStatKeys.forEach(qid => {
   const sEs = es.questionStats[qid];
   const sEn = en.questionStats[qid];
   if (sEs && !sEn) {
    en.questionStats[qid] = copyObj(sEs);
   } else if (sEn && !sEs) {
    es.questionStats[qid] = copyObj(sEn);
   } else if (sEs && sEn) {
    const attEs = sEs.attempts || 0;
    const attEn = sEn.attempts || 0;
    if (attEn > attEs) es.questionStats[qid] = copyObj(sEn);
    else if (attEs > attEn) en.questionStats[qid] = copyObj(sEs);
    else {
     const dEs = sEs.lastDate ? new Date(sEs.lastDate).getTime() : 0;
     const dEn = sEn.lastDate ? new Date(sEn.lastDate).getTime() : 0;
     if (dEn > dEs) es.questionStats[qid] = copyObj(sEn);
     else if (dEs > dEn) en.questionStats[qid] = copyObj(sEs);
    }
   }
  });

  es.trapQuestions = es.trapQuestions || {};
  en.trapQuestions = en.trapQuestions || {};
  const allTrapKeys = new Set([...Object.keys(es.trapQuestions), ...Object.keys(en.trapQuestions)]);
  allTrapKeys.forEach(qid => {
   const isTrap = !!(es.trapQuestions[qid] || en.trapQuestions[qid]);
   if (isTrap) {
    es.trapQuestions[qid] = true;
    en.trapQuestions[qid] = true;
   }
  });

  es.questionNotes = es.questionNotes || {};
  en.questionNotes = en.questionNotes || {};
  const allNoteKeys = new Set([...Object.keys(es.questionNotes), ...Object.keys(en.questionNotes)]);
  allNoteKeys.forEach(qid => {
   const nEs = (es.questionNotes[qid] || '').trim();
   const nEn = (en.questionNotes[qid] || '').trim();
   if (nEs && !nEn) en.questionNotes[qid] = es.questionNotes[qid];
   else if (nEn && !nEs) es.questionNotes[qid] = en.questionNotes[qid];
  });
 });
}

// Idioma por defecto de las preguntas que traen versión en inglés (Ajustes de la app).
// El botón ES/EN (y la tecla L) solo cambia la pregunta que estás viendo.
const NODO_QUESTION_LANG_KEY = 'nodo_question_lang_v1';
function nodoQuestionLang() { try { return localStorage.getItem(NODO_QUESTION_LANG_KEY) === 'en' ? 'en' : 'es'; } catch (e) { return 'es'; } }
function nodoSetQuestionLang(lang) {
 try { localStorage.setItem(NODO_QUESTION_LANG_KEY, lang === 'en' ? 'en' : 'es'); } catch (e) { /* sin espacio */ }
 liveLangPeek = {};
 if (typeof renderAppSettingsPanel === 'function') renderAppSettingsPanel();
 try { renderQuestionCard(); } catch (e) { /* aún no hay pregunta en pantalla */ }
}

function getDisplayQuestionData(q) {
 const en = q && q.en; // versión en inglés incluida en el paquete .zip (q_en, opts_en…)
 if (!en) return { qObj: q, isPeeked: false, langLabel: null };
 const showEn = (nodoQuestionLang() === 'en') !== !!liveLangPeek[q.id];
 if (!showEn) return { qObj: q, isPeeked: false, langLabel: '🇬🇧 EN' };
 const twin = { ...q };
 if (en.q) twin.q = en.q;
 if (en.opts) twin.opts = en.opts;
 if (en.exp) twin.exp = en.exp;
 if (en.hint) twin.hint = en.hint;
 if (en.pairs) twin.pairs = en.pairs;
 if (en.choices) twin.choices = en.choices;
 return { qObj: twin, isPeeked: true, langLabel: '🇪🇸 ES' };
}

function toggleQuestionLangPeek() {
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (!qId || !(getQuestionById(qId) || {}).en) return;
 liveLangPeek[qId] = !liveLangPeek[qId];
 renderQuestionCard();
}

function getMatchDetails(q) {
 const st = getState();
 const userAns = Array.isArray(st.answers[q.id]) ? st.answers[q.id] : [];
 const totalRequired = Array.isArray(q.pairs) ? q.pairs.length : 1;
 let matchedCount = 0;
 if (Array.isArray(q.pairs)) {
  q.pairs.forEach((pair, idx) => {
   // v12.4: una descripción sin pareja (ans vacío) es correcta si se deja vacía
   if ((userAns[idx] || '') === (pair.ans || '')) matchedCount++;
  });
 }
 const score = totalRequired > 0 ? (matchedCount / totalRequired) : 0;
 return { matchedCount, totalRequired, score };
}

function getQuestionScore(q) {
 if (!q) return 0;
 const st = getState();
 const userAns = st.answers[q.id];
 if (!userAns) return 0;

 if (q.type === 'single') {
  if (!Array.isArray(userAns) || userAns.length !== 1) return 0;
  return userAns[0] === q.ans[0] ? 1 : 0;
 }
 if (q.type === 'multi') {
  if (!Array.isArray(userAns) || userAns.length === 0) return 0;
  return getMultiMatchDetails(q).score;
 }
 if (q.type === 'match') {
  if (!Array.isArray(userAns) || !userAns.some(v => v && v.trim() !== '')) return 0;
  return getMatchDetails(q).score;
 }
 return 0;
}

function isQuestionNeedsReview(q) {
 const status = getQuestionStatus(q);
 return status === 'wrong' || status === 'partial';
}

// Re-render en Match para actualizar indicador visual (✓ ya usada) en los selectores
const _baseUpdateMatchSelection = updateMatchSelection;
updateMatchSelection = function(qId, pairIdx, value) {
 _baseUpdateMatchSelection(qId, pairIdx, value);
 renderQuestionCard();
};

const _baseRecordQuestionEvaluation = recordQuestionEvaluation;
recordQuestionEvaluation = function(qId, scoreOrBool) {
 _baseRecordQuestionEvaluation(qId, scoreOrBool);
 const up = getUserProfile();
 // v12.4: guardar la última respuesta como índices (válidos en ES y EN) para el panel "Qué repasar"
 try {
  const qq = getQuestionById(qId);
  const ua = getState().answers[qId];
  const stat = up.subjects[up.activeSubject].questionStats[qId];
  if (qq && stat && Array.isArray(ua)) {
   stat.lastAnswer = qq.type === 'match'
    ? ua.map(v => (v ? qq.choices.indexOf(v) : -1))
    : ua.filter(i => typeof i === 'number');
  }
 } catch (e) { /* no crítico */ }
};

// Incluir aciertos parciales (<100%) en filtros de fallos, repaso de falladas, sesiones inteligentes y exportación .md
function applyFilters() {
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();
 const maxMod = sp.studiedMaxModule || cfg.defaultMaxModule;

 const modFilter = document.getElementById('filter-module').value;
 const typeFilter = document.getElementById('filter-type').value;
 const histFilter = document.getElementById('filter-history').value;
 const searchQuery = document.getElementById('search-input').value.trim().toLowerCase();

 st.filteredIds = st.sessionIds.filter(id => {
  const q = getQuestionById(id);
  if (!q) return false;
  if (q.module > maxMod) return false;

  if (modFilter !== 'all' && String(q.module) !== modFilter) return false;

  if (typeFilter === 'single' && q.type !== 'single') return false;
  if (typeFilter === 'multi' && q.type !== 'multi') return false;
  if (typeFilter === 'match' && q.type !== 'match') return false;
  if (typeFilter === 'exhibit' && !q.exhibit) return false;
  if (typeFilter === 'wrong') {
   const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[q.id];
   if (!evaluated || !isQuestionNeedsReview(q)) return false;
  }
  if (typeFilter === 'wrong_only') {
   const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[q.id];
   if (!evaluated || !isQuestionWrong(q)) return false;
  }
  if (typeFilter === 'flagged' && !st.flagged[q.id]) return false;
  if (typeFilter === 'trap' && !(sp.trapQuestions && sp.trapQuestions[q.id])) return false;
  if (typeFilter === 'noted' && !(sp.questionNotes && sp.questionNotes[q.id] && sp.questionNotes[q.id].trim() !== '')) return false;

  const qStat = sp.questionStats ? sp.questionStats[q.id] : null;
  if (histFilter === 'unseen' && qStat && qStat.attempts > 0) return false;
  if (histFilter === 'hist_wrong' && (!qStat || (qStat.lastResult !== 'wrong' && qStat.lastResult !== 'partial'))) return false;
  if (histFilter === 'mastered' && (!qStat || qStat.lastResult !== 'correct')) return false;

  if (searchQuery) {
   const numMatch = String(q.id) === searchQuery || `q${q.id}` === searchQuery;
   const modName = (cfg.moduleNames[q.module] || '').toLowerCase();
   const personalNote = ((sp.questionNotes && sp.questionNotes[q.id]) || '').toLowerCase();
   const textMatch = q.q.toLowerCase().includes(searchQuery) ||
    modName.includes(searchQuery) ||
    personalNote.includes(searchQuery) ||
    (q.opts && q.opts.some(o => o.toLowerCase().includes(searchQuery))) ||
    (q.pairs && q.pairs.some(p => p.prompt.toLowerCase().includes(searchQuery) || p.ans.toLowerCase().includes(searchQuery))) ||
    (q.exp && q.exp.toLowerCase().includes(searchQuery));
   if (!numMatch && !textMatch) return false;
  }
  return true;
 });

 st.currentIndex = 0;
 saveState();
 renderAll();
}

function practiceFailedOnly() {
 const st = getState();
 const failedIds = st.sessionIds.filter(id => {
  const q = getQuestionById(id);
  const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[id];
  return evaluated && isQuestionNeedsReview(q);
 });

 if (failedIds.length === 0) {
  showToast('No hay preguntas falladas o parciales (<100%) para repasar.');
  return;
 }

 stopTimer();
 st.mode = 'practice';
 st.sessionLabel = `Repaso de fallos/parciales (${failedIds.length} preg.)`;
 st.sessionStartedAt = Date.now();
 st.sessionSavedToHistory = false;
 st.historyEntryId = null;
 st.examSubmitted = false;
 st.practiceCompleted = false;
 st.resultsCardDismissed = false;
 st.sessionIds = failedIds;
 st.filteredIds = [...failedIds];
 st.currentIndex = 0;
 failedIds.forEach(id => {
  delete st.answers[id];
  delete st.checked[id];
 });
 resetSessionExtras(st);
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';
 document.getElementById('exam-results-card').classList.add('hidden');
 saveState();
 renderAll();
 showToast(`🎯 Repasando ${failedIds.length} pregunta(s) con fallo o acierto parcial`);
}

function exportFailedToMarkdown(source = 'session') {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();
 let targetQuestions = [];
 let title = '';

 if (source === 'session') {
  targetQuestions = st.sessionIds
   .map(id => getQuestionById(id))
   .filter(q => {
    if (!q) return false;
    const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[q.id];
    return evaluated && isQuestionNeedsReview(q);
   });
  title = `Repaso de Fallos y Parciales (${cfg.shortName}) — ${st.sessionLabel || 'Sesión Actual'} (${up.userName})`;
 } else {
  targetQuestions = getActiveBankQuestions().filter(q => {
   const s = sp.questionStats ? sp.questionStats[q.id] : null;
   return s && (s.lastResult === 'wrong' || s.lastResult === 'partial');
  });
  title = `Repaso de Preguntas por Dominar (${cfg.shortName}) — ${up.userName}`;
 }

 if (targetQuestions.length === 0) {
  showToast('No hay preguntas falladas o parciales para exportar.');
  return;
 }

 targetQuestions.sort((a, b) => a.module - b.module || a.id - b.id);

 const lines = [
  `# ${title}`,
  `- **Usuario:** ${up.userName}`,
  `- **Asignatura:** ${cfg.fullName}`,
  `- **Fecha:** ${new Date().toLocaleDateString('es-ES')} ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`,
  `- **Total preguntas a repasar:** ${targetQuestions.length}`,
  '',
  '---',
  ''
 ];

 let currentMod = -1;
 targetQuestions.forEach(q => {
  if (q.module !== currentMod) {
   currentMod = q.module;
   lines.push(`## ${cfg.moduleNames[currentMod] || 'Tema ' + currentMod}`);
   lines.push('');
  }
  const isTrap = !!(sp.trapQuestions && sp.trapQuestions[q.id]);
  const note = (sp.questionNotes && sp.questionNotes[q.id]) || '';
  const statusTag = source === 'session' && getQuestionStatus(q) === 'partial' ? ' — ◐ ACIERTO PARCIAL' : '';

  lines.push(`### Pregunta #${q.id} (${q.topic})${statusTag}${isTrap ? ' — ⚠️ PREGUNTA TRAMPA' : ''}`);
  lines.push(`**Enunciado:** ${q.q}`);
  lines.push('');
  if (source === 'session') {
   lines.push(`- **Tu respuesta:** ${formatUserSelectionText(q)}`);
   // v12.4: por qué no es correcta cada opción marcada
   getWrongWhyItems(q).filter(it => it.why).forEach(it => {
    lines.push(`  - ✕ **${it.chosen}**${it.where ? ` (en «${it.where}»)` : ''}: ${it.why}`);
   });
  }
  lines.push(`- **Respuesta correcta:** ${formatCorrectAnswerText(q)}`);
  lines.push(`- **Explicación:** ${q.exp || ''}`);
  if (q.hint) {
   lines.push(`- **Pista de apuntes:** ${q.hint}`);
  }
  if (note.trim()) {
   lines.push(`- **📝 Nota personal (${up.userName}):** ${note.trim()}`);
  }
  lines.push('');
 });

 const mdContent = lines.join('\n');
 const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 const safeName = fileSafeName(up.userName || up.id);
 a.href = url;
 a.download = `repaso_${cfg.id}_${safeName}_${getTodayDateStr()}.md`;
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 URL.revokeObjectURL(url);
 showToast(`📄 Exportadas ${targetQuestions.length} preguntas a repasar (.md)`);
}

const _baseStartSmartSession = startSmartSession;
startSmartSession = async function(kind) {
 if (kind !== 'hist_wrong') {
  _baseStartSmartSession(kind);
  return;
 }
 const up = getUserProfile();
 const sp = getSubjProfile();
 const st = getState();
 const ids = getActiveBankQuestions().filter(q => {
  const s = sp.questionStats ? sp.questionStats[q.id] : null;
  return s && (s.lastResult === 'wrong' || s.lastResult === 'partial');
 }).map(q => q.id);

 if (ids.length === 0) {
  showToast(`¡${up.userName} no tiene fallos ni parciales pendientes aquí!`);
  return;
 }

 if (!(await confirmAbandonExamIfNeeded())) return;
 toggleUserProfileModal(false);
 stopTimer();
 st.mode = 'practice';
 st.sessionLabel = `Por dominar: fallos + ◐ (${ids.length} preg.)`;
 st.sessionStartedAt = Date.now();
 st.sessionSavedToHistory = false;
 st.historyEntryId = null;
 st.examSubmitted = false;
 st.practiceCompleted = false;
 st.resultsCardDismissed = false;
 st.sessionIds = shuffleArray(ids);
 st.filteredIds = [...st.sessionIds];
 st.currentIndex = 0;
 st.answers = {};
 st.checked = {};
 resetSessionExtras(st);
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';
 saveState();
 renderAll();
};

// Temporizador real basado en timestamp
function startTimer(minutes) {
 const st = getState();
 stopTimer();
 if (!minutes || minutes <= 0) {
  st.timerEnabled = false;
  st.timerSeconds = 0;
  st.timerEndsAt = null;
  document.getElementById('timer-badge').classList.add('hidden');
  document.getElementById('timer-badge').classList.remove('flex');
  return;
 }
 st.timerEnabled = true;
 st.timerSeconds = Math.round(minutes * 60);
 st.timerEndsAt = Date.now() + st.timerSeconds * 1000;
 saveState();
 resumeTimer();
}

function resumeTimer() {
 const st = getState();
 stopTimer();
 if (!st.timerEnabled || st.examSubmitted || (!st.timerEndsAt && (!st.timerSeconds || st.timerSeconds <= 0))) {
  document.getElementById('timer-badge').classList.add('hidden');
  document.getElementById('timer-badge').classList.remove('flex');
  return;
 }
 if (!st.timerEndsAt) {
  st.timerEndsAt = Date.now() + (st.timerSeconds * 1000);
 }
 const syncRemaining = () => {
  const cur = getState();
  if (cur.examSubmitted || !cur.timerEnabled) {
   stopTimer();
   return;
  }
  const rem = Math.max(0, Math.ceil((cur.timerEndsAt - Date.now()) / 1000));
  cur.timerSeconds = rem;
  updateTimerDisplay();
  if (Date.now() - lastTimerSaveAt > 15000) {
   lastTimerSaveAt = Date.now();
   saveState();
  }
  if (rem <= 0) {
   finishExam();
  }
 };
 syncRemaining();
 document.getElementById('timer-badge').classList.remove('hidden');
 document.getElementById('timer-badge').classList.add('flex');
 timerInterval = setInterval(syncRemaining, 1000);
}

document.addEventListener('visibilitychange', () => {
 if (!document.hidden) {
  const st = getState();
  if (st.mode === 'exam' && st.timerEnabled && !st.examSubmitted && st.timerEndsAt) {
   const rem = Math.max(0, Math.ceil((st.timerEndsAt - Date.now()) / 1000));
   st.timerSeconds = rem;
   updateTimerDisplay();
   if (rem <= 0) finishExam();
  }
 }
});

function toggleExhibitZoomModal(show) {
 const modal = document.getElementById('exhibit-zoom-modal');
 if (!modal) return;
 if (!show) {
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  return;
 }
 const src = document.getElementById('exhibit-svg-target');
 const body = document.getElementById('exhibit-zoom-body');
 if (src && body && src.innerHTML.trim() !== '') {
  body.innerHTML = src.innerHTML;
  body.querySelectorAll('svg, pre, div').forEach(el => {
   Array.from(el.classList).forEach(cls => {
    if (cls.startsWith('max-w-')) el.classList.remove(cls);
   });
  });
  body.querySelectorAll('svg').forEach(svg => {
   svg.classList.add('w-full', 'max-w-full');
  });
  modal.classList.remove('hidden');
  modal.classList.add('flex');
 }
}

const _baseRenderTourStep = renderTourStep;
renderTourStep = function() {
 const headerEl = document.querySelector('header');
 if (headerEl) headerEl.classList.remove('tour-active-header');
 _baseRenderTourStep();
 const step = TOUR_STEPS[currentTourStep];
 const targetEl = step && step.target ? document.querySelector(step.target) : null;
 if (targetEl && headerEl && headerEl.contains(targetEl)) {
  headerEl.classList.add('tour-active-header');
 }
};

const _baseEndInteractiveTour = endInteractiveTour;
endInteractiveTour = function(markSeen = true) {
 const headerEl = document.querySelector('header');
 if (headerEl) headerEl.classList.remove('tour-active-header');
 _baseEndInteractiveTour(markSeen);
};

const _baseToggleHint = toggleHint;
toggleHint = function() {
 _baseToggleHint();
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 if (qId && st.hintVisible && st.hintVisible[qId]) {
  setTimeout(() => {
   const hb = document.getElementById('hint-box');
   if (hb && !hb.classList.contains('hidden')) {
    hb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
   }
  }, 40);
 }
};

const _baseCheckCurrentAnswer = checkCurrentAnswer;
checkCurrentAnswer = function() {
 const st = getState();
 if (st.mode === 'practice' && st.practiceCompleted && st.resultsCardDismissed) {
  st.practiceCompleted = false;
 }
 _baseCheckCurrentAnswer();
 if (st.sessionSavedToHistory && st.historyEntryId && st.mode !== 'exam') {
  logAttemptToHistory(false);
 }
 if (!st.practiceCompleted) {
  setTimeout(() => {
   const fb = document.getElementById('feedback-box');
   if (fb && !fb.classList.contains('hidden')) {
    fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
   }
  }, 40);
 }
};

// Actualizar contadores superiores con píldora propia para En blanco (⚪) y botones de repaso
const _baseUpdateStatsUI = updateStatsUI;
updateStatsUI = function() {
 _baseUpdateStatsUI();
 const st = getState();
 let correctCount = 0;
 let partialCount = 0;
 let wrongCount = 0;
 let answeredCount = 0;
 let blankSubmitted = 0;

 st.sessionIds.forEach(id => {
  const q = getQuestionById(id);
  if (!q) return;
  if (isQuestionAnswered(q)) answeredCount++;
  const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[id];
  if (evaluated) {
   const status = getQuestionStatus(q);
   if (status === 'correct') correctCount++;
   else if (status === 'partial') partialCount++;
   else if (status === 'wrong') wrongCount++;
   else if (status === 'unanswered' && st.mode === 'exam' && st.examSubmitted) blankSubmitted++;
  }
 });

 const total = st.sessionIds.length;
 let pendingCount = 0;
 if (st.mode === 'exam') {
  pendingCount = st.examSubmitted ? 0 : Math.max(0, total - answeredCount);
 } else {
  pendingCount = Math.max(0, total - (correctCount + partialCount + wrongCount));
 }

 const pendingEl = document.getElementById('stat-pending');
 if (pendingEl) pendingEl.textContent = String(pendingCount);

 const blankPill = document.getElementById('stat-blank-pill');
 const blankEl = document.getElementById('stat-blank');
 if (blankPill && blankEl) {
  if (st.mode === 'exam' && st.examSubmitted && blankSubmitted > 0) {
   blankEl.textContent = String(blankSubmitted);
   blankPill.classList.remove('hidden');
  } else {
   blankPill.classList.add('hidden');
  }
 }

 const reviewableCount = wrongCount + partialCount;
 const retryBtn = document.getElementById('btn-retry-failed');
 const exportMdBtn = document.getElementById('btn-export-session-md');
 if (reviewableCount > 0) {
  retryBtn.classList.remove('hidden');
  document.getElementById('failed-count-pill').textContent = reviewableCount;
  exportMdBtn.classList.remove('hidden');
 } else {
  retryBtn.classList.add('hidden');
  exportMdBtn.classList.add('hidden');
 }
};

const _baseRenderExamResults = renderExamResults;
renderExamResults = function() {
 _baseRenderExamResults();
 const st = getState();
 const isExam = st.mode === 'exam';
 const summary = computeSessionEvaluationSummary(isExam);
 const retryBtn = document.getElementById('res-btn-retry-failed');
 const expBtn = document.getElementById('res-btn-export-md');
 if ((summary.wrong + summary.partial) > 0) {
  retryBtn.classList.remove('hidden');
  retryBtn.textContent = summary.partial > 0 ? 'Practicar falladas y parciales (◐)' : 'Practicar solo las falladas';
  expBtn.classList.remove('hidden');
 }
};

const _baseRenderQuestionCard = renderQuestionCard;
renderQuestionCard = function() {
 _baseRenderQuestionCard();

 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 const baseQ = getQuestionById(qId);
 if (!baseQ) return;

 const showCorrection = (st.mode === 'practice' && !!st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);

 let langBtn = document.getElementById('btn-lang-peek');
 const { qObj, isPeeked, langLabel } = getDisplayQuestionData(baseQ);

 if (langLabel) { // solo si la pregunta trae versión en inglés
  const toolsBar = document.getElementById('question-tools-bar');
  if (toolsBar && !langBtn) {
   langBtn = document.createElement('button');
   langBtn.id = 'btn-lang-peek';
   langBtn.type = 'button';
   langBtn.onclick = toggleQuestionLangPeek;
   langBtn.title = 'Alternar idioma (Atajo: L)';
   toolsBar.insertBefore(langBtn, document.getElementById('btn-hint'));
  }
  if (langBtn) {
   langBtn.classList.remove('hidden');
   langBtn.className = isPeeked
    ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-indigo-500 bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 transition flex items-center gap-1'
    : 'px-2.5 py-1 rounded-lg text-xs font-semibold border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 transition flex items-center gap-1';
   langBtn.innerHTML = `<span>${langLabel}</span>`;
  }
 } else if (langBtn) {
  langBtn.classList.add('hidden');
 }

 // Renderizar enunciado, explicación y pista con formato `code` y soporte bilingüe
 document.getElementById('q-text').innerHTML = formatRichText(qObj.q);
 document.getElementById('feedback-exp').innerHTML = formatRichText(qObj.exp || '');
 if (qObj.hint || baseQ.hint) {
  document.getElementById('hint-text').innerHTML = formatRichText(qObj.hint || baseQ.hint);
 }

 // Opciones Single / Multi en el idioma activo con `code`
 if (baseQ.type === 'single' || baseQ.type === 'multi') {
  const order = getOptionOrder(baseQ);
  const optButtons = document.querySelectorAll('#options-container > button');
  optButtons.forEach((btn, visualIdx) => {
   const origIdx = order[visualIdx];
   const textSpan = btn.querySelector('span:last-child');
   if (textSpan && qObj.opts && qObj.opts[origIdx] !== undefined) {
    textSpan.innerHTML = formatRichText(qObj.opts[origIdx]);
   }
  });
 }

 // Preguntas Match: soporte ES<->EN completo + indicador anti-duplicados en <select>
 if (baseQ.type === 'match') {
  {
   const userPairs = Array.isArray(st.answers[qId]) ? st.answers[qId] : new Array(baseQ.pairs.length).fill('');
   const usedSet = new Set(userPairs.filter(v => v && v.trim() !== ''));

   let choiceIndices = baseQ.choices.map((_, i) => i);
   if (st.shuffleOpts) {
    if (!st.shuffledOptMaps[baseQ.id]) {
     st.shuffledOptMaps[baseQ.id] = shuffleArray(choiceIndices);
    }
    choiceIndices = st.shuffledOptMaps[baseQ.id];
   }

   const rows = document.querySelectorAll('#options-container > div');
   rows.forEach((row, pIdx) => {
    const currentBaseVal = userPairs[pIdx] || '';
    const isPairCorrect = currentBaseVal === baseQ.pairs[pIdx].ans;

    const promptDiv = row.firstElementChild;
    if (promptDiv && qObj.pairs && qObj.pairs[pIdx]) {
     promptDiv.innerHTML = formatRichText(qObj.pairs[pIdx].prompt);
    }

    const sel = row.querySelector('select');
    if (sel) {
     const optsHtml = choiceIndices.map(cIdx => {
      const baseChoiceVal = baseQ.choices[cIdx];
      const dispChoiceLabel = (qObj.choices && qObj.choices[cIdx] !== undefined) ? qObj.choices[cIdx] : baseChoiceVal;
      const isSelectedHere = currentBaseVal === baseChoiceVal;
      const usedElsewhere = !showCorrection && !isSelectedHere && usedSet.has(baseChoiceVal);
      return `<option value="${escapeHtml(baseChoiceVal)}" ${isSelectedHere ? 'selected' : ''}>${escapeHtml(dispChoiceLabel)}</option>`;
     }).join('');
     sel.innerHTML = `<option value="">-- Seleccionar opción --</option>${optsHtml}`;
    }

    if (showCorrection && !isPairCorrect) {
     const corrSpan = row.querySelector('span.text-emerald-600');
     if (corrSpan && qObj.pairs && qObj.pairs[pIdx]) {
      corrSpan.innerHTML = qObj.pairs[pIdx].ans
       ? `✓ Correcta: ${formatRichText(qObj.pairs[pIdx].ans)}`
       : '✓ Correcta: dejarla vacía (no tiene pareja)';
     }
    }
   });
  }
 }

 const exhibitBox = document.getElementById('exhibit-container');
 if (exhibitBox && !exhibitBox.classList.contains('hidden')) {
  exhibitBox.classList.add('cursor-zoom-in');
  exhibitBox.title = 'Haz clic para ampliar el diagrama a pantalla completa';
  exhibitBox.onclick = () => toggleExhibitZoomModal(true);
 }

 if (showCorrection) {
  const status = getQuestionStatus(baseQ);
  const score = getQuestionScore(baseQ);
  const feedbackBox = document.getElementById('feedback-box');
  const feedbackTitle = document.getElementById('feedback-title');
  if (status === 'unanswered') {
   feedbackBox.className = 'mt-6 p-4 sm:p-5 rounded-2xl border border-slate-400/40 bg-slate-500/10';
   feedbackTitle.innerHTML = `<span class="text-slate-600 dark:text-slate-300">⚪ Pregunta en blanco (0,00 ptos — no penaliza)</span>`;
  } else if (status === 'partial' && baseQ.type === 'match') {
   const det = getMatchDetails(baseQ);
   feedbackBox.className = 'mt-6 p-4 sm:p-5 rounded-2xl border border-amber-500/45 bg-amber-500/10';
   feedbackTitle.innerHTML = `<span class="text-amber-600 dark:text-amber-400">◐ Acierto Parcial en Emparejar (+${formatNumberEs(score, 2)} ptos • ${det.matchedCount} de ${det.totalRequired} parejas correctas — no resta)</span>`;
  }
 }
};

const _baseRenderCheatSheetList = renderCheatSheetList;
renderCheatSheetList = function() {
 _baseRenderCheatSheetList();
 document.querySelectorAll('#cheatsheet-list p').forEach(p => {
  p.innerHTML = formatRichText(p.textContent);
 });
};

const _baseToggleNavModal = toggleNavModal;
toggleNavModal = function(show) {
 _baseToggleNavModal(show);
 if (!show) return;
 const st = getState();
 if (st.mode === 'exam' && st.examSubmitted) {
  const buttons = document.querySelectorAll('#nav-grid button');
  buttons.forEach(btn => {
   const qId = parseInt(btn.textContent, 10);
   const q = getQuestionById(qId);
   if (q && getQuestionStatus(q) === 'unanswered') {
    btn.classList.remove('bg-rose-500/20', 'border-rose-500', 'text-rose-700', 'dark:text-rose-300');
    btn.classList.add('bg-slate-200/70', 'dark:bg-slate-800', 'border-slate-400', 'text-slate-600', 'dark:text-slate-300');
    btn.title += ' • En blanco (0 ptos)';
   }
  });
 }
};

function confirmResetAll() {
 const up = getUserProfile();
 if (userHasActivity(up)) {
 try { downloadAccountBackupFile(up, 'respaldo_previo_a_reiniciar'); } catch (e) { /* ignorar */ }
 }
 stopTimer();
 appStore.users[up.id] = createDefaultUserAccount(up.id, up.userName, up.activeSubject);
 document.getElementById('timer-badge').classList.add('hidden');
 populateTopicSelectors();
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';
 closeResetConfirm();
 saveState();
 renderAll();
 showToast(`Perfil de ${up.userName} reiniciado por completo`);
}

async function deleteCustomUserProfile(userId) {
 if (USERS_META[userId]) {
  showToast('El perfil principal está protegido.');
  return;
 }
 const targetName = (appStore.users[userId] && appStore.users[userId].userName) || userId;
 const hasData = !!(appStore.users[userId] && userHasActivity(appStore.users[userId]));
 if (!(await showConfirmDialog({ title: `¿Eliminar el perfil "${targetName}"?`, message: `Se borrará todo su progreso, historial, notas y chuletas.${hasData ? '\n\nAntes se descargará una copia de seguridad (.json) por si quieres recuperarlo.' : ''}`, confirmText: 'Eliminar perfil' }))) return;
 if (hasData) {
 try { downloadAccountBackupFile(appStore.users[userId], 'respaldo_previo_a_eliminar'); } catch (e) { /* ignorar */ }
 }
 delete appStore.users[userId];
 if (appStore.activeUserId === userId) {
  stopTimer();
  appStore.activeUserId = 'principal';
  const tb = document.getElementById('timer-badge');
  tb.classList.add('hidden');
  tb.classList.remove('flex');
 }
 saveState();
 syncSetupUserSelect();
 populateTopicSelectors();
 renderAll();
 renderUserProfileModal();
 showToast(`🗑️ Perfil personalizado "${targetName}" eliminado`);
}

// v12.4: gráfica de evolución (% de cada simulacro en el tiempo) dentro del perfil
function renderEvolutionChart() {
 const wrap = document.getElementById('prof-evo-chart');
 const sumEl = document.getElementById('prof-evo-summary');
 if (!wrap) return;
 const up = getUserProfile();
 const sp = getSubjProfile();
 const goal = up.targetScore || 75;
 const data = (sp.attemptsHistory || [])
  .filter(a => a && typeof a.mode === 'string' && a.mode.includes('Simulacro') && typeof a.pct === 'number')
  .slice()
  .sort((a, b) => new Date(a.date) - new Date(b.date))
  .slice(-20);

 if (data.length === 0) {
  if (sumEl) sumEl.textContent = '';
  wrap.innerHTML = `<div class="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">Cuando completes tu primer <strong>Simulacro de Examen</strong> aquí verás cómo evoluciona tu nota.</div>`;
  return;
 }

 const last = data[data.length - 1].pct;
 const best = Math.max(...data.map(d => d.pct));
 let trend = '';
 if (data.length >= 2) {
  const diff = Math.round((last - data[data.length - 2].pct) * 10) / 10;
  trend = diff > 0 ? ` • ▲ +${formatPctEs(diff)}` : (diff < 0 ? ` • ▼ ${formatPctEs(diff)}` : ' • = igual');
 }
 if (sumEl) sumEl.textContent = `Último: ${formatPctEs(last)} • Mejor: ${formatPctEs(best)} • ${data.length} simulacro(s)${trend}`;

 // En pantallas estrechas se usa un lienzo más pequeño para que los textos no queden diminutos al escalar
 const narrow = window.innerWidth < 640;
 const W = narrow ? 340 : 600, H = narrow ? 190 : 210, L = 34, R = narrow ? 62 : 78, T = 14, B = 26;
 const iw = W - L - R, ih = H - T - B;
 const x = i => data.length === 1 ? L + iw / 2 : L + (i * iw) / (data.length - 1);
 const y = v => T + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;
 const fmtDate = d => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });

 let grid = '';
 [0, 25, 50, 75, 100].forEach(v => {
  grid += `<line class="evo-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`;
  grid += `<text class="evo-label" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
 });
 const goalLine = `<line class="evo-goal" x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}"/>
  <text class="evo-label" x="${W - R + 8}" y="${y(goal) + 4}" text-anchor="start" style="fill:#10b981">${narrow ? 'Obj.' : 'Objetivo'} ${goal}%</text>`;

 const pts = data.map((d, i) => [x(i), y(d.pct)]);
 const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
 const area = data.length > 1 ? `<path class="evo-area" d="${path} L${pts[pts.length - 1][0].toFixed(1)},${y(0)} L${pts[0][0].toFixed(1)},${y(0)} Z"/>` : '';
 const xLabels = data.length === 1
  ? `<text class="evo-label" x="${x(0)}" y="${H - 8}" text-anchor="middle">${fmtDate(data[0].date)}</text>`
  : `<text class="evo-label" x="${x(0)}" y="${H - 8}" text-anchor="start">${fmtDate(data[0].date)}</text>
     <text class="evo-label" x="${x(data.length - 1)}" y="${H - 8}" text-anchor="end">${fmtDate(data[data.length - 1].date)}</text>`;

 const dots = data.map((d, i) => {
  const passed = d.pct >= goal;
  return `<circle class="evo-dot" cx="${pts[i][0]}" cy="${pts[i][1]}" r="5" fill="${passed ? '#10b981' : '#6366f1'}"/>
   <circle class="evo-hit" data-i="${i}" cx="${pts[i][0]}" cy="${pts[i][1]}" r="14" fill="transparent" style="cursor:pointer"/>`;
 }).join('');

 wrap.style.position = 'relative';
 wrap.innerHTML = `<svg class="evo-chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Evolución del porcentaje en los simulacros: último ${formatPctEs(last)}, mejor ${formatPctEs(best)}">
   ${grid}${goalLine}${area}<path class="evo-line" d="${path}"/>${dots}${xLabels}
  </svg>
  <div id="prof-evo-tip" style="position:absolute;pointer-events:none;display:none;padding:6px 9px;border-radius:10px;font-size:11px;line-height:1.35;background:var(--pN-900, #0f172a);color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25);white-space:nowrap;z-index:5"></div>`;

 const tip = document.getElementById('prof-evo-tip');
 const svg = wrap.querySelector('svg');
 wrap.querySelectorAll('.evo-hit').forEach(c => {
  const show = () => {
   const d = data[Number(c.dataset.i)];
   const passed = d.pct >= goal;
   const dt = new Date(d.date);
   tip.innerHTML = `<strong>${escapeHtml(formatPctEs(d.pct))}</strong> • ${passed ? '✓ Superado' : '✕ Por debajo del objetivo'}<br>${escapeHtml(dt.toLocaleDateString('es-ES'))} ${escapeHtml(dt.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }))} • ${escapeHtml(String(d.total))} preg.<br>${escapeHtml(d.label || '')}`;
   tip.style.display = 'block';
   const sr = svg.getBoundingClientRect();
   const wr = wrap.getBoundingClientRect();
   const px = sr.left - wr.left + (Number(c.getAttribute('cx')) / W) * sr.width;
   const py = sr.top - wr.top + (Number(c.getAttribute('cy')) / H) * sr.height;
   const tw = tip.offsetWidth;
   tip.style.left = `${Math.max(0, Math.min(wr.width - tw, px - tw / 2))}px`;
   tip.style.top = `${Math.max(0, py - tip.offsetHeight - 12)}px`;
  };
  c.addEventListener('mouseenter', show);
  c.addEventListener('click', show);
  c.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
 });
}

