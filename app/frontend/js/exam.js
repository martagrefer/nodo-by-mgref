// ============================================================================
// EXAM SUBMISSION WITH PRE-SUBMIT CONFIRMATION MODAL
// ============================================================================
function requestFinishExam() {
 const st = getState();
 if (st.mode !== 'exam' || st.examSubmitted) return;

 let blankCount = 0;
 let partialCount = 0;
 let flaggedCount = 0;

 st.sessionIds.forEach(id => {
 const q = getQuestionById(id);
 if (!q) return;
 if (st.flagged[id]) flaggedCount++;
 if (!isQuestionAnswered(q)) {
 blankCount++;
 } else if (isQuestionPartiallyAnswered(q)) {
 partialCount++;
 }
 });

 document.getElementById('submit-exam-blank-count').textContent = blankCount;
 document.getElementById('submit-exam-partial-count').textContent = partialCount;
 document.getElementById('submit-exam-flagged-count').textContent = flaggedCount;

 const pen = Number(st.examPenalty) || 0;
 document.getElementById('submit-exam-penalty-info').textContent = pen > 0
 ? `-${formatNumberEs(pen, 2)} ptos por fallo completo (0%)`
 : 'Sin penalización (0 ptos)';

 const warnBanner = document.getElementById('submit-exam-warning-banner');
 const jumpBtn = document.getElementById('btn-jump-pending-exam');
 const warnings = [];
 if (blankCount > 0) warnings.push(`Tienes <strong>${blankCount}</strong> pregunta(s) en blanco.`);
 if (partialCount > 0) warnings.push(`Tienes <strong>${partialCount}</strong> pregunta(s) múltiple/emparejar incompleta(s).`);
 if (flaggedCount > 0) warnings.push(`Tienes <strong>${flaggedCount}</strong> pregunta(s) marcada(s) con bandera 🚩.`);

 if (warnings.length > 0) {
 warnBanner.innerHTML = `⚠️ ${warnings.join(' ')}`;
 warnBanner.classList.remove('hidden');
 jumpBtn.classList.remove('hidden');
 } else {
 warnBanner.classList.add('hidden');
 jumpBtn.classList.add('hidden');
 }

 const modal = document.getElementById('submit-exam-modal');
 modal.classList.remove('hidden');
 modal.classList.add('flex');
}

function closeSubmitExamModal() {
 const modal = document.getElementById('submit-exam-modal');
 modal.classList.add('hidden');
 modal.classList.remove('flex');
}

function jumpToFirstPendingOrFlagged() {
 const st = getState();
 closeSubmitExamModal();
 resetFilters();
 const targetIdx = st.filteredIds.findIndex(id => {
 const q = getQuestionById(id);
 return st.flagged[id] || !isQuestionAnswered(q) || isQuestionPartiallyAnswered(q);
 });
 if (targetIdx !== -1) {
 st.currentIndex = targetIdx;
 saveState();
 renderAll();
 }
}

function confirmFinishExam() {
 closeSubmitExamModal();
 finishExam();
}

function finishExam() {
 const st = getState();
 stopTimer();
 const tbDone = document.getElementById('timer-badge');
 if (tbDone) { tbDone.classList.add('hidden'); tbDone.classList.remove('flex'); }
 st.examSubmitted = true;
 st.resultsCardDismissed = false;
 st.sessionIds.forEach(id => {
 if (!st.checked[id]) {
 st.checked[id] = true;
 const q = getQuestionById(id);
 if (q && isQuestionAnswered(q)) {
 recordQuestionEvaluation(id, getQuestionScore(q));
 }
 }
 });
 logAttemptToHistory(true);
 saveState();
 renderAll();
 window.scrollTo({ top: 0, behavior: 'smooth' });
}

function reviewExamAnswers() {
 const st = getState();
 st.resultsCardDismissed = true;
 document.getElementById('exam-results-card').classList.add('hidden');
 st.currentIndex = 0;
 saveState();
 renderAll();
}

function stopTimer() {
 if (timerInterval) {
 clearInterval(timerInterval);
 timerInterval = null;
 }
}

function updateTimerDisplay() {
 const st = getState();
 const totalSec = Math.max(0, Math.floor(st.timerSeconds || 0));
 const mins = Math.floor(totalSec / 60);
 const secs = totalSec % 60;
 document.getElementById('timer-text').textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateHeaderUserBadge() {
 const up = getUserProfile();
 const sp = getSubjProfile();
 const pctEl = document.getElementById('header-global-pct');
 renderCustomHeaderDropdowns();

 const activeIds = new Set(getActiveBankQuestions().map(q => q.id));
 let totalAttempts = 0;
 let totalPoints = 0;
 Object.entries(sp.questionStats || {}).forEach(([idStr, s]) => {
 if (activeIds.has(Number(idStr)) && s.attempts > 0) {
 totalAttempts += s.attempts || 0;
 const pts = typeof s.pointsSum === 'number' ? s.pointsSum : (s.correct || 0);
 totalPoints += pts;
 }
 });
 const globalPct = totalAttempts > 0 ? Math.round((totalPoints / totalAttempts) * 1000) / 10 : 0;
 if (pctEl) pctEl.textContent = formatPctEs(globalPct);
}

function renderAll() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const st = getState();

 renderCustomHeaderDropdowns();
 document.getElementById('brand-icon').innerHTML = niSubj(cfg.icon);

 updateStatsUI();
 updateHeaderUserBadge();
 updateScopeToggleUI();

 const modeBadge = document.getElementById('current-mode-badge');
 if (st.mode === 'practice') {
 modeBadge.textContent = st.practiceCompleted ? 'Práctica Completada' : 'Modo Práctica';
 modeBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30';
 } else {
 modeBadge.textContent = st.examSubmitted ? 'Simulacro Finalizado' : 'Simulacro de Examen';
 modeBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30';
 }

 const searchEl = document.getElementById('search-input');
 const searching = !!(searchEl && searchEl.value.trim());
 const showSummaryCard = !searching && !st.resultsCardDismissed && (
 (st.mode === 'exam' && st.examSubmitted) ||
 (st.mode === 'practice' && st.practiceCompleted)
 );

 if (showSummaryCard) {
 renderExamResults();
 } else {
 document.getElementById('exam-results-card').classList.add('hidden');
 }

 const countEl = document.getElementById('search-count');
 if (countEl) {
 countEl.textContent = `${st.filteredIds.length}/${st.sessionIds.length}`;
 countEl.classList.toggle('hidden', !searching);
 }
 const gsBtn = document.getElementById('empty-global-search-btn');
 if (gsBtn) gsBtn.classList.toggle('hidden', !searching);

 if (st.filteredIds.length === 0) {
 document.getElementById('empty-state').classList.remove('hidden');
 document.getElementById('question-container').classList.add('hidden');
 return;
 } else {
 document.getElementById('empty-state').classList.add('hidden');
 document.getElementById('question-container').classList.remove('hidden');
 }

 renderQuestionCard();
}

function renderExamResults() {
 const up = getUserProfile();
 const st = getState();
 const isExam = st.mode === 'exam';
 const summary = computeSessionEvaluationSummary(isExam);
 const goal = getSubjectGoal(null, up);
 const passed = summary.pct >= goal;

 document.getElementById('res-mode-tag').textContent = isExam
 ? 'Resultados del Simulacro de Examen (Guardado en Historial)'
 : 'Resumen de Tanda — Modo Práctica (Guardado en Historial)';

 document.getElementById('res-title').textContent = `${isExam ? 'Simulacro Completado' : 'Tanda Completada'} (${up.userName})`;

 let ptsLine = `Puntos obtenidos: ${formatNumberEs(summary.netPoints, 2)} / ${summary.total} ptos`;
 if (summary.partial > 0) {
 ptsLine += ` (incluye +${formatNumberEs(summary.partialPoints, 2)} ptos por ${summary.partial} acierto(s) parcial(es) ◐)`;
 }
 if (isExam && summary.penaltyPerWrong > 0) {
 ptsLine += ` • Penalización aplicada: -${formatNumberEs(summary.penaltyDeducted, 2)} ptos (${summary.wrong} fallo(s) × -${formatNumberEs(summary.penaltyPerWrong, 2)}${summary.penaltyExtraUnits > 0 ? ` + ${formatNumberEs(summary.penaltyExtraUnits, 2)} fallo(s) equiv. por opciones erróneas en múltiples` : ''})`;
 }
 document.getElementById('res-points-summary').textContent = ptsLine;

 document.getElementById('res-percentage').textContent = formatPctEs(summary.pct);
 document.getElementById('res-percentage').className = `text-3xl font-extrabold font-mono ${passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`;
 document.getElementById('res-grade10').textContent = `${formatNumberEs(summary.grade10, 2)} / 10`;

 if (isExam) {
 document.getElementById('res-status-label').textContent = passed ? `APROBADO (≥${goal}%)` : `NO SUPERADO (<${goal}%)`;
 } else {
 document.getElementById('res-status-label').textContent = passed ? `OBJETIVO SUPERADO (≥${goal}%)` : `POR DEBAJO DE OBJETIVO (<${goal}%)`;
 }
 document.getElementById('res-status-label').className = `text-xs font-bold uppercase tracking-wide mt-0.5 ${passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`;

 document.getElementById('res-correct-count').textContent = summary.correct;
 document.getElementById('res-partial-count').textContent = summary.partial;
 document.getElementById('res-partial-pts').textContent = `+${formatNumberEs(summary.partialPoints, 2)} ptos`;
 document.getElementById('res-wrong-count').textContent = summary.wrong;

 const penPtsEl = document.getElementById('res-penalty-pts');
 if (isExam && summary.penaltyPerWrong > 0) {
 penPtsEl.textContent = `-${formatNumberEs(summary.penaltyDeducted, 2)} ptos`;
 penPtsEl.classList.remove('hidden');
 } else {
 penPtsEl.classList.add('hidden');
 }

 const totalInSession = st.sessionIds.length;
 const pendingOrUnanswered = isExam ? summary.unanswered : Math.max(0, totalInSession - summary.total);
 document.getElementById('res-unanswered-count').textContent = pendingOrUnanswered;
 document.getElementById('res-unanswered-label').textContent = isExam ? 'Sin responder' : 'Sin evaluar';

 const retryBtn = document.getElementById('res-btn-retry-failed');
 const expBtn = document.getElementById('res-btn-export-md');
 if (summary.wrong > 0) {
 retryBtn.classList.remove('hidden');
 expBtn.classList.remove('hidden');
 } else {
 retryBtn.classList.add('hidden');
 expBtn.classList.add('hidden');
 }

 const modStats = computeModuleStats(st.sessionIds, 'session')
 .filter(m => m.evaluated > 0)
 .sort((a, b) => (a.points / a.evaluated) - (b.points / b.evaluated));

 const breakdownContainer = document.getElementById('res-module-breakdown');
 breakdownContainer.innerHTML = '';

 modStats.forEach(m => {
 const mPct = Math.round((m.points / m.evaluated) * 1000) / 10;
 const colorText = mPct >= goal ? 'text-emerald-600 dark:text-emerald-400' : (mPct >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400');
 const colorBar = mPct >= goal ? 'bg-emerald-500' : (mPct >= 50 ? 'bg-amber-500' : 'bg-rose-500');

 const row = document.createElement('div');
 row.className = 'p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800';
 row.innerHTML = `
 <div class="flex items-center justify-between text-xs mb-1">
 <span class="font-semibold truncate pr-2" title="${escapeHtml(m.name)}">
 <span class="font-mono text-cyan-600 dark:text-cyan-400">M${m.module}</span> ${escapeHtml(m.name)}
 </span>
 <span class="font-mono font-bold shrink-0 ${colorText}">${formatPctEs(mPct)} (${formatNumberEs(m.points, 2)}/${m.evaluated})</span>
 </div>
 <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
 <div class="h-full ${colorBar}" style="width: ${Math.min(100, mPct)}%"></div>
 </div>
 `;
 breakdownContainer.appendChild(row);
 });

 document.getElementById('exam-results-card').classList.remove('hidden');
}

function renderQuestionCard() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();

 const qId = st.filteredIds[st.currentIndex];
 const q = getQuestionById(qId);
 if (!q) return;
 nodoReshuffleOnOpen(q);

 const showCorrection = (st.mode === 'practice' && !!st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);

 document.getElementById('q-index-label').textContent = `Pregunta ${st.currentIndex + 1} de ${st.filteredIds.length} (Q#${q.id})`;

 const modBadge = document.getElementById('q-module-badge');
 modBadge.textContent = cfg.id === 'aso' ? `Tema ${q.module} • ${q.topic}` : `Módulo ${q.module} • Tema ${q.topic}`;
 modBadge.title = cfg.moduleNames[q.module] || '';

 const typeBadge = document.getElementById('q-type-badge');
 const multiBadge = document.getElementById('multi-counter-badge');
 if (q.type === 'single') {
 typeBadge.textContent = 'Opción Única';
 multiBadge.classList.add('hidden');
 } else if (q.type === 'multi') {
 typeBadge.textContent = `Elige ${q.select}`;
 const selectedCount = Array.isArray(st.answers[qId]) ? st.answers[qId].length : 0;
 multiBadge.textContent = `Marcadas: ${selectedCount} / ${q.select}`;
 multiBadge.classList.remove('hidden');
 } else if (q.type === 'match') {
 typeBadge.textContent = (q.q.toLowerCase().includes('order') || q.q.toLowerCase().includes('ordena')) ? 'Ordenar' : 'Emparejar';
 multiBadge.classList.add('hidden');
 }

 const histBadge = document.getElementById('q-history-badge');
 const qStat = sp.questionStats ? sp.questionStats[q.id] : null;
 if (!qStat || !qStat.attempts) {
 histBadge.textContent = `🆕 Nueva (${up.userName})`;
 histBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700';
 } else if (qStat.lastResult === 'correct') {
 histBadge.textContent = `✅ Dominada (${qStat.correct}/${qStat.attempts})`;
 histBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25';
 } else if (qStat.lastResult === 'partial') {
 const pctLast = Math.round((qStat.lastScore || 0.5) * 100);
 histBadge.textContent = `◐ Parcial (${pctLast}%)`;
 histBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30';
 } else {
 histBadge.textContent = `⚠️ Repasar (${qStat.correct}/${qStat.attempts})`;
 histBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25';
 }

 const btnFlag = document.getElementById('btn-flag');
 const isFlagged = !!st.flagged[qId];
 document.getElementById('btn-flag-text').textContent = isFlagged ? 'Marcada' : 'Marcar';
 btnFlag.className = isFlagged
 ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 transition flex items-center gap-1'
 : 'px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-amber-500/10 hover:border-amber-500/40 transition flex items-center gap-1 text-slate-600 dark:text-slate-300';

 const btnTrap = document.getElementById('btn-trap');
 const isTrap = !!(sp.trapQuestions && sp.trapQuestions[qId]);
 btnTrap.className = isTrap
 ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-orange-500 bg-orange-500/20 text-orange-700 dark:text-orange-300 transition flex items-center gap-1'
 : 'px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-orange-500/10 hover:border-orange-500/40 transition flex items-center gap-1 text-slate-600 dark:text-slate-300';

 const existingNote = (sp.questionNotes && sp.questionNotes[qId]) || '';
 const hasNote = existingNote.trim() !== '';
 const isNoteOpen = !!(st.noteOpen && st.noteOpen[qId]) || hasNote;
 const btnNote = document.getElementById('btn-note');
 const noteBox = document.getElementById('personal-note-box');
 document.getElementById('personal-note-label').textContent = `📝 Nota Personal de ${up.userName} / Truco de Examen`;
 btnNote.className = hasNote
 ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-cyan-500 bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 transition flex items-center gap-1'
 : 'px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-cyan-500/10 hover:border-cyan-500/40 transition flex items-center gap-1 text-slate-600 dark:text-slate-300';

 if (isNoteOpen) {
 document.getElementById('personal-note-input').value = existingNote;
 noteBox.classList.remove('hidden');
 } else {
 noteBox.classList.add('hidden');
 }

 // v12.4: durante un simulacro en curso no se muestran pistas ni el historial previo de la pregunta
 const examInProgress = st.mode === 'exam' && !st.examSubmitted;
 histBadge.classList.toggle('hidden', examInProgress);

 const isHintOpen = !examInProgress && !!(st.hintVisible && st.hintVisible[qId]);
 const btnHint = document.getElementById('btn-hint');
 const hintBox = document.getElementById('hint-box');
 document.getElementById('btn-hint-text').textContent = isHintOpen ? 'Ocultar' : 'Pista';
 btnHint.className = isHintOpen
 ? 'px-2.5 py-1 rounded-lg text-xs font-bold border border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300 transition flex items-center gap-1'
 : 'px-2.5 py-1 rounded-lg text-xs font-semibold border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 transition flex items-center gap-1';
 btnHint.classList.toggle('hidden', examInProgress);

 if (isHintOpen) {
 document.getElementById('hint-box-header').textContent = `Pista de Apuntes (${cfg.shortName})`;
 document.getElementById('hint-ref-tag').textContent = cfg.id === 'aso' ? `Tema ${q.module} • ${q.topic}` : `Módulo ${q.module} • Tema ${q.topic}`;
 document.getElementById('hint-text').textContent = q.hint;
 hintBox.classList.remove('hidden');
 } else {
 hintBox.classList.add('hidden');
 }

 document.getElementById('q-text').textContent = q.q;

 const exhibitBox = document.getElementById('exhibit-container');
 const exhibitTarget = document.getElementById('exhibit-svg-target');
 if (q.exhibit && EXHIBITS[q.exhibit]) {
 exhibitTarget.innerHTML = EXHIBITS[q.exhibit];
 exhibitBox.classList.remove('hidden');
 } else {
 exhibitTarget.innerHTML = '';
 exhibitBox.classList.add('hidden');
 }

 const optsContainer = document.getElementById('options-container');
 optsContainer.classList.remove('hidden');
 optsContainer.innerHTML = '';
 {

 if (q.type === 'single' || q.type === 'multi') {
 const order = getOptionOrder(q);
 const userSelected = Array.isArray(st.answers[qId]) ? st.answers[qId] : [];

 order.forEach((origIdx, visualIdx) => {
 const optText = q.opts[origIdx];
 const isSelected = userSelected.includes(origIdx);
 const isCorrectOpt = q.ans.includes(origIdx);

 let cardClasses = 'nopt w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 ';
 let indicatorClasses = 'w-6 h-6 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5 border ';

 if (!showCorrection) {
 if (isSelected) {
 cardClasses += 'is-sel border-cyan-500 bg-cyan-500/10 dark:bg-cyan-500/15 shadow-sm';
 indicatorClasses += 'bg-cyan-600 border-cyan-600 text-white';
 } else {
 cardClasses += 'is-idle border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30';
 indicatorClasses += 'border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400';
 }
 } else {
 if (isCorrectOpt && isSelected) {
 cardClasses += 'is-ok border-emerald-500 bg-emerald-500/15';
 indicatorClasses += 'bg-emerald-600 border-emerald-600 text-white';
 } else if (isCorrectOpt && !isSelected) {
 cardClasses += 'is-miss border-emerald-500/70 border-dashed bg-emerald-500/10';
 indicatorClasses += 'bg-emerald-600/80 border-emerald-600 text-white';
 } else if (!isCorrectOpt && isSelected) {
 cardClasses += 'is-ko border-rose-500 bg-rose-500/15';
 indicatorClasses += 'bg-rose-600 border-rose-600 text-white';
 } else {
 cardClasses += 'is-dim border-slate-200/70 dark:border-slate-800/70 opacity-60';
 indicatorClasses += 'border-slate-300 dark:border-slate-700 text-slate-400';
 }
 }

 const btn = document.createElement('button');
 btn.type = 'button';
 btn.className = cardClasses;
 btn.disabled = showCorrection;
 btn.onclick = () => {
 if (q.type === 'single') selectSingleOption(q.id, origIdx);
 else toggleMultiOption(q.id, origIdx, q.select);
 };

 const markerSymbol = showCorrection
 ? (isCorrectOpt ? '✓' : (isSelected ? '✕' : String(visualIdx + 1)))
 : (isSelected ? (q.type === 'multi' ? '✓' : '●') : String(visualIdx + 1));

 btn.innerHTML = `
 <span class="${indicatorClasses}">${markerSymbol}</span>
 <span class="text-sm sm:text-base leading-snug text-slate-800 dark:text-slate-100 flex-1">${escapeHtml(optText)}</span>
 `;
 optsContainer.appendChild(btn);
 });
 } else if (q.type === 'match') {
 const userPairs = Array.isArray(st.answers[qId]) ? st.answers[qId] : new Array(q.pairs.length).fill('');

 const displayChoices = getOptionOrder(q).map(i => q.choices[i]);

 q.pairs.forEach((pair, pIdx) => {
 const currentVal = userPairs[pIdx] || '';
 const isPairCorrect = currentVal === pair.ans;

 let rowClass = 'nopt nopt-row p-4 rounded-xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ';
 if (!showCorrection) {
 rowClass += 'is-idle border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30';
 } else if (isPairCorrect) {
 rowClass += 'is-ok border-emerald-500 bg-emerald-500/10';
 } else {
 rowClass += 'is-ko border-rose-500 bg-rose-500/10';
 }

 const row = document.createElement('div');
 row.className = rowClass;

 const optionsHtml = displayChoices.map(choice => {
 const selectedAttr = currentVal === choice ? 'selected' : '';
 return `<option value="${escapeHtml(choice)}" ${selectedAttr}>${escapeHtml(choice)}</option>`;
 }).join('');

 row.innerHTML = `
 <div class="text-sm font-medium text-slate-800 dark:text-slate-100 sm:w-3/5 leading-snug">
 ${escapeHtml(pair.prompt)}
 </div>
 <div class="sm:w-2/5 flex flex-col gap-1">
 <select ${showCorrection ? 'disabled' : ''} onchange="updateMatchSelection(${q.id}, ${pIdx}, this.value)"
 class="w-full px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500">
 <option value="">-- Seleccionar opción --</option>
 ${optionsHtml}
 </select>
 ${showCorrection && !isPairCorrect ? `<span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">✓ Correcta: ${pair.ans ? escapeHtml(pair.ans) : 'dejarla vacía (no tiene pareja)'}</span>` : ''}
 ${showCorrection && isPairCorrect && !pair.ans ? `<span class="text-xs font-semibold text-emerald-600 dark:text-emerald-400">✓ Bien: esta descripción no tiene pareja</span>` : ''}
 </div>
 `;
 optsContainer.appendChild(row);
 });
 }
 }

 const feedbackBox = document.getElementById('feedback-box');
 if (showCorrection) {
 const status = getQuestionStatus(q);
 const score = getQuestionScore(q);
 feedbackBox.classList.remove('hidden');
 if (status === 'correct') {
 feedbackBox.className = 'mt-6 p-4 sm:p-5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10';
 document.getElementById('feedback-title').innerHTML = `<span class="text-emerald-600 dark:text-emerald-400">✓ ¡Respuesta Correcta! (+1,00 pto)</span>`;
 } else if (status === 'partial') {
 // v12.4: en Emparejar se usan los detalles de parejas (getMultiMatchDetails fallaba porque q.ans no existe)
 const det = q.type === 'match' ? getMatchDetails(q) : getMultiMatchDetails(q);
 feedbackBox.className = 'mt-6 p-4 sm:p-5 rounded-2xl border border-amber-500/45 bg-amber-500/10';
 document.getElementById('feedback-title').innerHTML = `<span class="text-amber-600 dark:text-amber-400">◐ Acierto Parcial (+${formatNumberEs(score, 2)} ptos • ${det.matchedCount} de ${det.totalRequired} opciones correctas — no resta ni cuenta como fallo)</span>`;
 } else {
 feedbackBox.className = 'mt-6 p-4 sm:p-5 rounded-2xl border border-rose-500/40 bg-rose-500/10';
 document.getElementById('feedback-title').innerHTML = `<span class="text-rose-600 dark:text-rose-400">✕ Respuesta Incorrecta (0,00 ptos)</span>`;
 }
 document.getElementById('feedback-exp').textContent = q.exp || '';
 const refBtn = document.getElementById('feedback-ref-btn');
 if (refBtn) {
 const ref = q.apuntesRef;
 const showRef = status === 'wrong' && ref && typeof ref.archivo === 'string' && ref.archivo.trim();
 refBtn.classList.toggle('hidden', !showRef);
 refBtn.onclick = showRef ? () => notesOpenPdfRef(ref.archivo, ref.pagina) : null;
 }
 } else {
 feedbackBox.classList.add('hidden');
 }

 document.getElementById('btn-prev').disabled = st.currentIndex <= 0;
 document.getElementById('btn-next').disabled = st.currentIndex >= st.filteredIds.length - 1;

 const btnCheck = document.getElementById('btn-check');
 const btnFinish = document.getElementById('btn-finish-exam');
 const btnFinishPractice = document.getElementById('btn-finish-practice');
 const anyChecked = st.sessionIds.some(id => !!st.checked[id]);

 if (st.mode === 'practice') {
 btnFinish.classList.add('hidden');
 if (showCorrection) {
 btnCheck.classList.add('hidden');
 } else {
 btnCheck.classList.remove('hidden');
 }
 // v12.4: en gris hasta que la pregunta tenga respuesta
 const canCheck = isQuestionAnswered(q);
 btnCheck.disabled = !canCheck;
 btnCheck.title = canCheck ? 'Comprobar respuesta (Atajo: Enter)' : 'Responde la pregunta para poder comprobarla';
 if (anyChecked) {
 btnFinishPractice.classList.remove('hidden');
 } else {
 btnFinishPractice.classList.add('hidden');
 }
 } else {
 btnCheck.classList.add('hidden');
 btnFinishPractice.classList.add('hidden');
 if (!st.examSubmitted) {
 btnFinish.classList.remove('hidden');
 } else {
 btnFinish.classList.add('hidden');
 }
 }
}

function updateStatsUI() {
 const st = getState();
 let correctCount = 0;
 let partialCount = 0;
 let wrongCount = 0;
 let answeredCount = 0;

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
 }
 });

 const total = st.sessionIds.length;
 const pendingCount = total - (correctCount + partialCount + wrongCount);

 document.getElementById('stat-correct').textContent = correctCount;
 document.getElementById('stat-wrong').textContent = wrongCount;
 document.getElementById('stat-pending').textContent = pendingCount;

 const partialPill = document.getElementById('stat-partial-pill');
 const partialEl = document.getElementById('stat-partial');
 if (partialPill && partialEl) {
 if (partialCount > 0) {
 partialEl.textContent = partialCount;
 partialPill.classList.remove('hidden');
 } else {
 partialPill.classList.add('hidden');
 }
 }

 const currentPos = st.filteredIds.length > 0 ? st.currentIndex + 1 : 0;
 document.getElementById('nav-btn-progress').textContent = `${currentPos}/${st.filteredIds.length}`;

 const progressPct = total > 0 ? Math.round(((st.mode === 'exam' ? answeredCount : (correctCount + partialCount + wrongCount)) / total) * 100) : 0;
 document.getElementById('top-progress-bar').style.width = `${progressPct}%`;

 const retryBtn = document.getElementById('btn-retry-failed');
 const exportMdBtn = document.getElementById('btn-export-session-md');
 if (wrongCount > 0) {
 retryBtn.classList.remove('hidden');
 document.getElementById('failed-count-pill').textContent = wrongCount;
 exportMdBtn.classList.remove('hidden');
 } else {
 retryBtn.classList.add('hidden');
 exportMdBtn.classList.add('hidden');
 }

 const savePracticeBtn = document.getElementById('btn-save-practice');
 const topFinishBtn = document.getElementById('btn-top-finish-round');
 const reopenSummaryBtn = document.getElementById('btn-reopen-summary');

 if (st.mode !== 'exam' && (correctCount + partialCount + wrongCount) > 0) {
 savePracticeBtn.classList.remove('hidden');
 topFinishBtn.classList.remove('hidden');
 } else {
 savePracticeBtn.classList.add('hidden');
 topFinishBtn.classList.add('hidden');
 }

 if (reopenSummaryBtn) {
 const hasHiddenSummary = st.resultsCardDismissed && (
 (st.mode === 'exam' && st.examSubmitted) ||
 (st.mode === 'practice' && st.practiceCompleted)
 );
 if (hasHiddenSummary) reopenSummaryBtn.classList.remove('hidden');
 else reopenSummaryBtn.classList.add('hidden');
 }
}

