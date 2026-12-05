// ============================================================================
// EXPORT FAILED QUESTIONS TO MARKDOWN (.md)
// ============================================================================
function formatUserSelectionText(q) {
 const st = getState();
 const userAns = st.answers[q.id];
 if (!userAns) return '_Sin responder_';
 if (q.type === 'single' || q.type === 'multi') {
 if (!Array.isArray(userAns) || userAns.length === 0) return '_Sin responder_';
 return userAns.map(idx => q.opts[idx] || '').join(' | ');
 }
 if (q.type === 'match') {
 if (!Array.isArray(userAns) || userAns.every(v => !v)) return '_Sin responder_';
 return q.pairs.map((p, i) => `${p.prompt} -> **${userAns[i] || '—'}**`).join('; ');
 }
 return '_Sin responder_';
}

function formatCorrectAnswerText(q) {
 if (q.type === 'single' || q.type === 'multi') {
 return q.ans.map(idx => q.opts[idx] || '').join(' | ');
 }
 if (q.type === 'match') {
 return q.pairs.map(p => `${p.prompt} -> **${p.ans || '(se deja vacía)'}**`).join('; ');
 }
 return '';
}

// ============================================================================
// SESSION EVALUATION & DEDUPLICATED HISTORY LOGGING
// ============================================================================
function computeSessionEvaluationSummary(isExamMode) {
 const st = getState();
 let correct = 0;
 let partial = 0;
 let wrong = 0;
 let unanswered = 0;
 let rawPoints = 0;
 let partialPoints = 0;
 let extraWrongUnits = 0;
 const modMap = {};

 st.sessionIds.forEach(id => {
 const q = getQuestionById(id);
 if (!q) return;
 const evaluated = isExamMode ? true : !!st.checked[id];
 if (!evaluated) return;

 if (!modMap[q.module]) {
 modMap[q.module] = { module: q.module, points: 0, correct: 0, partial: 0, wrong: 0, total: 0 };
 }
 modMap[q.module].total++;

 const status = getQuestionStatus(q);
 const score = getQuestionScore(q);

 if (status === 'unanswered') {
 unanswered++;
 } else if (status === 'correct') {
 correct++;
 rawPoints += 1;
 modMap[q.module].correct++;
 modMap[q.module].points += 1;
 } else if (status === 'partial') {
 partial++;
 rawPoints += score;
 partialPoints += score;
 if (isExamMode && st.examPenalizeMulti && q.type === 'multi') {
 const det = getMultiMatchDetails(q);
 extraWrongUnits += Math.max(0, det.selectedCount - det.matchedCount) / Math.max(1, det.totalRequired);
 }
 modMap[q.module].partial++;
 modMap[q.module].points += score;
 } else {
 wrong++;
 modMap[q.module].wrong++;
 }
 });

 const evaluatedCount = correct + partial + wrong + unanswered;
 const penaltyPerWrong = isExamMode ? (Number(st.examPenalty) || 0) : 0;
 const penaltyDeducted = Math.round((wrong + extraWrongUnits) * penaltyPerWrong * 10000) / 10000;
 const netPoints = Math.max(0, Math.round((rawPoints - penaltyDeducted) * 10000) / 10000);
 const pct = evaluatedCount > 0 ? Math.round((netPoints / evaluatedCount) * 1000) / 10 : 0;
 const grade10 = evaluatedCount > 0 ? Math.round((netPoints / evaluatedCount) * 1000) / 100 : 0;

 return {
 total: evaluatedCount,
 correct,
 partial,
 wrong,
 unanswered,
 rawPoints: Math.round(rawPoints * 100) / 100,
 partialPoints: Math.round(partialPoints * 100) / 100,
 penaltyPerWrong,
 penaltyExtraUnits: Math.round(extraWrongUnits * 100) / 100,
 penaltyDeducted: Math.round(penaltyDeducted * 100) / 100,
 netPoints: Math.round(netPoints * 100) / 100,
 pct,
 grade10,
 moduleSummary: Object.values(modMap)
 };
}

function logAttemptToHistory(isExamMode) {
 const sp = getSubjProfile();
 const st = getState();
 const summary = computeSessionEvaluationSummary(isExamMode);
 if (summary.total === 0) return null;

 const durationSec = Math.max(1, Math.round((Date.now() - (st.sessionStartedAt || Date.now())) / 1000));
 if (!st.historyEntryId) {
 st.historyEntryId = Date.now();
 }

 const entry = {
 id: st.historyEntryId,
 date: new Date().toISOString(),
 mode: isExamMode ? 'Simulacro de Examen' : 'Modo Práctica',
 label: st.sessionLabel || (isExamMode ? `Simulacro (${summary.total} preg.)` : `Práctica (${summary.total} preg.)`),
 total: summary.total,
 correct: summary.correct,
 partial: summary.partial,
 wrong: summary.wrong,
 unanswered: summary.unanswered,
 pointsEarned: summary.netPoints,
 penaltyPerWrong: summary.penaltyPerWrong,
 pct: summary.pct,
 durationSec,
 moduleSummary: summary.moduleSummary
 };

 if (!Array.isArray(sp.attemptsHistory)) sp.attemptsHistory = [];
 const existingIdx = sp.attemptsHistory.findIndex(item => item.id === st.historyEntryId);
 if (existingIdx !== -1) {
 sp.attemptsHistory[existingIdx] = entry;
 } else {
 sp.attemptsHistory.unshift(entry);
 }

 st.sessionSavedToHistory = true;
 registerStudyDay();
 saveState();
 return entry;
}

function saveCurrentPracticeSessionToHistory() {
 const up = getUserProfile();
 const st = getState();
 if (st.mode === 'exam') return;
 const hadId = !!st.historyEntryId;
 const entry = logAttemptToHistory(false);
 if (entry) {
 const verb = hadId ? 'actualizada' : 'guardada';
 showToast(`✓ Tanda ${verb} en el historial de ${up.userName} (${formatNumberEs(entry.pointsEarned, 2)}/${entry.total} ptos • ${formatPctEs(entry.pct)})`);
 updateHeaderUserBadge();
 }
}

function computeModuleStats(idsPool, scope = 'session') {
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();
 const statsByMod = {};

 idsPool.forEach(id => {
 const q = getQuestionById(id);
 if (!q) return;
 if (!statsByMod[q.module]) {
 statsByMod[q.module] = {
 module: q.module,
 name: cfg.moduleNames[q.module] || `Tema ${q.module}`,
 totalInPool: 0,
 evaluated: 0,
 points: 0,
 correct: 0,
 partial: 0,
 wrong: 0
 };
 }
 statsByMod[q.module].totalInPool++;

 if (scope === 'cumulative') {
 const qStat = sp.questionStats ? sp.questionStats[id] : null;
 if (qStat && qStat.attempts > 0) {
 statsByMod[q.module].evaluated++;
 const pts = typeof qStat.lastScore === 'number'
 ? qStat.lastScore
 : (qStat.lastResult === 'correct' ? 1 : 0);
 statsByMod[q.module].points += pts;
 if (qStat.lastResult === 'correct') statsByMod[q.module].correct++;
 else if (qStat.lastResult === 'partial') statsByMod[q.module].partial++;
 else statsByMod[q.module].wrong++;
 }
 } else {
 const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[id];
 if (evaluated) {
 statsByMod[q.module].evaluated++;
 const status = getQuestionStatus(q);
 const sc = getQuestionScore(q);
 statsByMod[q.module].points += sc;
 if (status === 'correct') statsByMod[q.module].correct++;
 else if (status === 'partial') statsByMod[q.module].partial++;
 else if (status === 'wrong') statsByMod[q.module].wrong++;
 }
 }
 });
 return Object.values(statsByMod);
}

function setModuleStatsScope(scope) {
 moduleStatsScope = scope;
 const btnCum = document.getElementById('mod-scope-cumulative');
 const btnSes = document.getElementById('mod-scope-session');
 if (scope === 'cumulative') {
 btnCum.className = 'px-3 py-1 rounded-lg bg-cyan-600 text-white transition';
 btnSes.className = 'px-3 py-1 rounded-lg text-slate-600 dark:text-slate-300 transition';
 } else {
 btnSes.className = 'px-3 py-1 rounded-lg bg-cyan-600 text-white transition';
 btnCum.className = 'px-3 py-1 rounded-lg text-slate-600 dark:text-slate-300 transition';
 }
 renderModuleStatsGrid();
}

function toggleModuleStatsModal(show) {
 const modal = document.getElementById('module-stats-modal');
 if (!show) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 return;
 }
 setModuleStatsScope(moduleStatsScope);
 modal.classList.remove('hidden');
 modal.classList.add('flex');
}

function renderModuleStatsGrid() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const activePool = getActiveBankQuestions().map(q => q.id);
 const allStats = computeModuleStats(activePool, moduleStatsScope).sort((a, b) => a.module - b.module);
 const grid = document.getElementById('module-stats-grid');
 grid.innerHTML = '';

 const goal = getSubjectGoal(null, up);

 allStats.forEach(item => {
 const hasData = item.evaluated > 0;
 const pct = hasData ? Math.round((item.points / item.evaluated) * 1000) / 10 : null;

 let barColor = 'bg-slate-400';
 let badgeClass = 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
 if (hasData) {
 if (pct >= goal) {
 barColor = 'bg-emerald-500';
 badgeClass = 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30';
 } else if (pct >= 50) {
 barColor = 'bg-amber-500';
 badgeClass = 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30';
 } else {
 barColor = 'bg-rose-500';
 badgeClass = 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30';
 }
 }

 const card = document.createElement('div');
 card.className = 'p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 transition cursor-pointer';
 card.onclick = async () => {
 // v12.4: iniciar una práctica limpia del tema (sin arrastrar respuestas, reloj ni estado de un simulacro)
 const cur = getState();
 if (cur.mode === 'exam' && !cur.examSubmitted) {
 const okAbandon = await showConfirmDialog({
 title: '¿Abandonar el simulacro?',
 message: `Tienes un simulacro en curso sin entregar.\n\nSi practicas "${cfg.moduleNames[item.module] || 'Tema ' + item.module}", el simulacro se perderá y no se guardará en el historial.`,
 confirmText: 'Abandonar y practicar'
 });
 if (!okAbandon) return;
 }
 toggleModuleStatsModal(false);
 stopTimer();
 const topicIds = getActiveBankQuestions().filter(q => q.module === item.module).map(q => q.id).sort((a, b) => a - b);
 cur.mode = 'practice';
 cur.sessionLabel = cfg.moduleNames[item.module] || `Tema ${item.module}`;
 cur.sessionStartedAt = Date.now();
 cur.sessionSavedToHistory = false;
 cur.historyEntryId = null;
 cur.examSubmitted = false;
 cur.examPenalty = 0;
 cur.examPenalizeMulti = false;
 cur.practiceCompleted = false;
 cur.resultsCardDismissed = false;
 cur.sessionIds = topicIds;
 cur.filteredIds = [...topicIds];
 cur.currentIndex = 0;
 cur.answers = {};
 cur.checked = {};
 cur.flagged = {};
 cur.hintVisible = {};
 cur.noteOpen = {};
 cur.shuffledOptMaps = {};
 cur.timerEnabled = false;
 cur.timerSeconds = 0;
 cur.timerEndsAt = null;
 const tb = document.getElementById('timer-badge');
 tb.classList.add('hidden');
 tb.classList.remove('flex');
 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';
 saveState();
 renderAll();
 showToast(`📖 Practicando: ${cur.sessionLabel} (${topicIds.length} preg.)`);
 };

 const partialStr = item.partial > 0 ? ` • <span class="text-amber-600 dark:text-amber-400">◐ ${item.partial}</span>` : '';

 card.innerHTML = `
 <div class="flex items-start justify-between gap-2 mb-2">
 <div class="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
 <span class="text-cyan-600 dark:text-cyan-400 font-mono">M${item.module}</span> • ${escapeHtml(item.name)}
 </div>
 <span class="px-2 py-0.5 rounded-lg font-mono text-xs font-bold shrink-0 ${badgeClass}">
 ${hasData ? formatPctEs(pct) : 'Sin evaluar'}
 </span>
 </div>
 <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mb-1.5">
 <div class="h-full ${barColor} transition-all duration-300" style="width: ${hasData ? Math.min(100, pct) : 0}%"></div>
 </div>
 <div class="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
 <span>Puntos: <strong class="text-emerald-600 dark:text-emerald-400">${formatNumberEs(item.points, 2)}</strong> / ${item.evaluated}${partialStr}</span>
 <span>Total tema: ${item.totalInPool} preg.</span>
 </div>
 `;
 grid.appendChild(card);
 });
}

