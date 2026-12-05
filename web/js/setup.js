// ============================================================================
// SETUP MODAL
// ============================================================================
function openSetupModal() {
 syncSetupUserSelect();
 const up = getUserProfile();
 const st = getState();
 document.getElementById('setup-user').value = up.id;
 document.getElementById('setup-subject').value = up.activeSubject;
 const penSel = document.getElementById('setup-exam-penalty');
 if (penSel) penSel.value = String(st.examPenalty || 0);
 const penMulti = document.getElementById('setup-exam-penalize-multi');
 if (penMulti) penMulti.checked = !!st.examPenalizeMulti;
 onSetupSubjectChange(up.activeSubject);
 document.getElementById('setup-modal').classList.remove('hidden');
 document.getElementById('setup-modal').classList.add('flex');
}

function onSetupSubjectChange(sid) {
 populateTopicSelectors(sid);
}

function closeSetupModal() {
 document.getElementById('setup-modal').classList.add('hidden');
 document.getElementById('setup-modal').classList.remove('flex');
}

function toggleExamOptionsUI() {
 const mode = document.querySelector('input[name="setup-mode"]:checked').value;
 const timerRow = document.getElementById('setup-timer-row');
 if (mode === 'exam') {
 timerRow.classList.remove('hidden');
 timerRow.classList.add('flex');
 } else {
 timerRow.classList.add('hidden');
 timerRow.classList.remove('flex');
 }
}

function toggleCustomRangeUI() {
 const val = document.getElementById('setup-count').value;
 const rangeBox = document.getElementById('setup-range-box');
 const topicBox = document.getElementById('setup-topic-box');

 rangeBox.classList.add('hidden');
 rangeBox.classList.remove('grid');
 topicBox.classList.add('hidden');

 if (val === 'range') {
 rangeBox.classList.remove('hidden');
 rangeBox.classList.add('grid');
 } else if (val === 'topic') {
 topicBox.classList.remove('hidden');
 }
}

function applySessionSetup() {
 const selectedUserId = document.getElementById('setup-user').value;
 const selectedSubjId = document.getElementById('setup-subject').value;
 appStore.activeUserId = selectedUserId;

 const up = getUserProfile();
 up.activeSubject = selectedSubjId;

 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();

 let mode = document.querySelector('input[name="setup-mode"]:checked').value;
 const countOption = document.getElementById('setup-count').value;

 const groupByTopic = document.getElementById('setup-group-topic').checked;
 const shuffleOpts = document.getElementById('setup-shuffle-opts').checked;
 const timerMins = parseInt(document.getElementById('setup-timer-mins').value, 10) || 0;
 const examPenalty = parseFloat((document.getElementById('setup-exam-penalty') && document.getElementById('setup-exam-penalty').value) || '0') || 0;

 sp.studiedMaxModule = cfg.maxAllModule;
 populateTopicSelectors();

 const activeQuestions = getActiveBankQuestions();
 let pool = activeQuestions.map(q => q.id);
 let label = `Temario Activo (${pool.length} preg.)`;

 if (countOption === 'smart50') {
 pool = sampleSmartWeightedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
 label = `🧠 Bloque Inteligente ${pool.length}`;
 } else if (countOption === 'smart25') {
 pool = sampleSmartWeightedAcrossTopics(Math.min(25, activeQuestions.length), groupByTopic);
 label = `🧠 Bloque Inteligente ${pool.length}`;
 } else if (countOption === '50') {
 pool = sampleBalancedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
 label = `🎲 Bloque Aleatorio ${pool.length}`;
 } else if (countOption === '25') {
 pool = sampleBalancedAcrossTopics(Math.min(25, activeQuestions.length), groupByTopic);
 label = `🎲 Bloque Aleatorio ${pool.length}`;
 } else if (countOption === 'match_only') {
 pool = activeQuestions.filter(q => q.type === 'match').map(q => q.id);
 if (!groupByTopic) pool = shuffleArray(pool);
 label = `🔗 Emparejar / Match (${pool.length} preg.)`;
 } else if (countOption === 'hist_wrong') {
 pool = activeQuestions.filter(q => {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 return s && s.lastResult === 'wrong';
 }).map(q => q.id);
 if (pool.length === 0) {
 showToast(`¡${up.userName} no tiene fallos históricos! Cargando bloque inteligente.`);
 pool = sampleSmartWeightedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
 label = `🧠 Bloque Inteligente ${pool.length}`;
 } else {
 if (!groupByTopic) pool = shuffleArray(pool);
 label = `🎯 Fallos históricos (${pool.length} preg.)`;
 }
 } else if (countOption === 'traps') {
 pool = activeQuestions.filter(q => sp.trapQuestions && sp.trapQuestions[q.id]).map(q => q.id);
 if (pool.length === 0) {
 showToast(`${up.userName} no tiene preguntas trampa marcadas. Cargando bloque inteligente.`);
 pool = sampleSmartWeightedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
 label = `🧠 Bloque Inteligente ${pool.length}`;
 } else {
 if (!groupByTopic) pool = shuffleArray(pool);
 label = `⚠️ Preguntas Trampa (${pool.length} preg.)`;
 }
 } else if (countOption === 'unseen') {
 pool = activeQuestions.filter(q => {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 return !s || !s.attempts;
 }).map(q => q.id);
 if (pool.length === 0) {
 showToast(`¡${up.userName} ya ha visto todas! Cargando bloque inteligente.`);
 pool = sampleSmartWeightedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
 label = `🧠 Bloque Inteligente ${pool.length}`;
 } else {
 if (!groupByTopic) pool = shuffleArray(pool);
 label = `🆕 Nunca vistas (${pool.length} preg.)`;
 }
 } else if (countOption === 'topic') {
 const selectedMod = parseInt(document.getElementById('setup-topic-select').value, 10);
 pool = activeQuestions.filter(q => q.module === selectedMod).map(q => q.id);
 if (!groupByTopic) pool = shuffleArray(pool);
 label = cfg.moduleNames[selectedMod] || `Tema ${selectedMod}`;
 } else if (countOption === 'range') {
 const start = parseInt(document.getElementById('setup-range-start').value, 10) || 1;
 const end = parseInt(document.getElementById('setup-range-end').value, 10) || 192;
 const minId = Math.min(start, end);
 const maxId = Math.max(start, end);
 pool = pool.filter(id => id >= minId && id <= maxId);
 if (pool.length === 0) pool = activeQuestions.map(q => q.id);
 if (groupByTopic) {
 pool.sort((a, b) => getQuestionById(a).module - getQuestionById(b).module || a - b);
 }
 label = `Rango Q#${minId}–Q#${maxId}`;
 } else {
 if (groupByTopic) {
 pool.sort((a, b) => getQuestionById(a).module - getQuestionById(b).module || a - b);
 } else {
 pool = shuffleArray(pool);
 }
 }

 stopTimer();
 st.mode = mode;
 st.sessionLabel = label;
 st.sessionStartedAt = Date.now();
 st.sessionSavedToHistory = false;
 st.historyEntryId = null;
 st.examSubmitted = false;
 st.examPenalty = mode === 'exam' ? examPenalty : 0;
 st.examPenalizeMulti = mode === 'exam' && !!(document.getElementById('setup-exam-penalize-multi') && document.getElementById('setup-exam-penalize-multi').checked);
 st.practiceCompleted = false;
 st.resultsCardDismissed = false;
 st.sessionIds = pool;
 st.filteredIds = [...pool];
 st.currentIndex = 0;
 st.answers = {};
 st.checked = {};
 st.flagged = {};
 st.hintVisible = {};
 st.noteOpen = {};
 st.shuffleOpts = shuffleOpts;
 st.shuffledOptMaps = {};

 document.getElementById('filter-module').value = 'all';
 document.getElementById('filter-type').value = 'all';
 document.getElementById('filter-history').value = 'all';
 document.getElementById('search-input').value = '';

 if (mode === 'exam') {
 startTimer(timerMins);
 } else {
 st.timerEnabled = false;
 st.timerSeconds = 0;
 document.getElementById('timer-badge').classList.add('hidden');
 }

 closeSetupModal();
 saveState();
 renderAll();
}

function toggleNavModal(show) {
 const modal = document.getElementById('nav-modal');
 if (!show) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 return;
 }

 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const st = getState();
 const grid = document.getElementById('nav-grid');
 grid.innerHTML = '';

 const grouped = {};
 st.filteredIds.forEach((id, idx) => {
 const q = getQuestionById(id);
 const mod = q ? q.module : 0;
 if (!grouped[mod]) grouped[mod] = [];
 grouped[mod].push({ id, idx, q });
 });

 const sortedMods = Object.keys(grouped).map(Number).sort((a, b) => a - b);

 sortedMods.forEach(mod => {
 const section = document.createElement('div');
 section.className = 'bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5';

 const title = document.createElement('div');
 title.className = 'text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-2.5 flex items-center justify-between';
 title.innerHTML = `<span>${escapeHtml(cfg.moduleNames[mod] || 'General')}</span><span class="font-mono text-[11px] text-slate-500">${grouped[mod].length} preg.</span>`;
 section.appendChild(title);

 const btnWrap = document.createElement('div');
 btnWrap.className = 'grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-2';

 grouped[mod].forEach(({ id, idx, q }) => {
 const isCurrent = idx === st.currentIndex;
 const isFlagged = !!st.flagged[id];
 const isTrap = !!(sp.trapQuestions && sp.trapQuestions[id]);
 const evaluated = st.mode === 'exam' ? st.examSubmitted : !!st.checked[id];
 const answered = isQuestionAnswered(q);

 let btnClass = 'h-9 rounded-lg font-mono text-xs font-bold border transition flex items-center justify-center relative ';
 if (evaluated) {
 const status = getQuestionStatus(q);
 if (status === 'correct') {
 btnClass += 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300 ';
 } else if (status === 'partial') {
 btnClass += 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300 ';
 } else {
 btnClass += 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-300 ';
 }
 } else if (answered) {
 btnClass += 'bg-cyan-500/20 border-cyan-500 text-cyan-700 dark:text-cyan-300 ';
 } else {
 btnClass += 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-cyan-500 ';
 }

 if (isCurrent) {
 btnClass += 'ring-2 ring-cyan-500 ring-offset-2 dark:ring-offset-slate-900 ';
 } else if (isFlagged) {
 btnClass += 'ring-2 ring-amber-400 ';
 }

 const btn = document.createElement('button');
 btn.className = btnClass;
 btn.innerHTML = `${id}${isTrap ? `<span class="absolute -top-1.5 -right-1 text-[10px] text-amber-500" title="Pregunta trampa">${ni('alert')}</span>` : ''}`;
 btn.title = `Pregunta #${id} (${q.topic})${isTrap ? ' • Pregunta Trampa' : ''}`;
 btn.onclick = () => jumpToFilteredIndex(idx);
 btnWrap.appendChild(btn);
 });

 section.appendChild(btnWrap);
 grid.appendChild(section);
 });

 modal.classList.remove('hidden');
 modal.classList.add('flex');
}

function openResetConfirm() {
 const up = getUserProfile();
 document.getElementById('reset-user-name').textContent = up.userName;
 document.getElementById('confirm-modal').classList.remove('hidden');
 document.getElementById('confirm-modal').classList.add('flex');
}

function closeResetConfirm() {
 document.getElementById('confirm-modal').classList.add('hidden');
 document.getElementById('confirm-modal').classList.remove('flex');
}

function confirmResetSessionOnly() {
 const up = getUserProfile();
 const st = getState();
 stopTimer();
 st.examSubmitted = false;
 st.practiceCompleted = false;
 st.resultsCardDismissed = false;
 st.sessionStartedAt = Date.now();
 st.sessionSavedToHistory = false;
 st.historyEntryId = null;
 st.currentIndex = 0;
 st.answers = {};
 st.checked = {};
 st.flagged = {};
 st.hintVisible = {};
 st.noteOpen = {};
 st.shuffledOptMaps = {};
 st.timerEndsAt = null;
 st.timerEnabled = false;
 st.timerSeconds = 0;
 document.getElementById('timer-badge').classList.add('hidden');
 closeResetConfirm();
 saveState();
 renderAll();
 showToast(`Sesión actual de ${up.userName} reiniciada (su historial y notas siguen intactos)`);
}

function toggleTheme() {
 const html = document.documentElement;
 html.classList.toggle('dark');
 try {
 localStorage.setItem('cyberops_en_topics_theme', html.classList.contains('dark') ? 'dark' : 'light');
 } catch (e) {}
}

// Paletas de color: los colores de acento y el fondo son variables CSS (ver <style id="nodo-palettes">)
const NODO_PALETTES = [
 { id: 'nodo', name: 'Nodo', c: ['#06b6d4', '#6366f1', '#0f172a'] },
 { id: 'menta', name: 'Menta', c: ['#00cec8', '#44d7a8', '#005451'] },
 { id: 'turquesa', name: 'Turquesa', c: ['#14b8a6', '#06b6d4', '#0e292b'] },
 { id: 'petroleo', name: 'Petróleo', c: ['#06b9d4', '#14b8a6', '#032836'] },
 { id: 'oceano', name: 'Océano', c: ['#0ea5e9', '#3b82f6', '#0c162d'] },
 { id: 'bosque', name: 'Bosque', c: ['#22c55e', '#14b8a6', '#122720'] },
 { id: 'lavanda', name: 'Lavanda', c: ['#8b5cf6', '#d946ef', '#190e2b'] },
 { id: 'rosa', name: 'Rosa', c: ['#ec4899', '#a855f7', '#291021'] },
 { id: 'atardecer', name: 'Atardecer', c: ['#f97316', '#ec4899', '#1d1816'] },
 { id: 'grafito', name: 'Grafito', c: ['#a1a1aa', '#737373', '#171717'] }
];
function getPalette() { return document.documentElement.getAttribute('data-pal') || 'nodo'; }
function setPalette(id) {
 const h = document.documentElement;
 if (!NODO_PALETTES.some(p => p.id === id)) id = 'nodo';
 if (id === 'nodo') h.removeAttribute('data-pal'); else h.setAttribute('data-pal', id);
 try { localStorage.setItem('nodo_palette_v1', id); } catch (e) {}
}

function initTheme() {
 try {
 const savedTheme = localStorage.getItem('cyberops_en_topics_theme');
 if (savedTheme === 'light') {
 document.documentElement.classList.remove('dark');
 } else {
 document.documentElement.classList.add('dark');
 }
 } catch (e) {
 document.documentElement.classList.add('dark');
 }
}

function escapeHtml(str) {
 const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
 return String(str || '').replace(/[&<>"']/g, ch => map[ch]);
}

function clearTourHighlights() {
 document.querySelectorAll('.tour-highlight').forEach(el => el.classList.remove('tour-highlight'));
}

function startInteractiveTour(force = false) {
 if (!force) {
 try {
 if (localStorage.getItem(TOUR_STORAGE_KEY) === 'true') return;
 } catch (e) {}
 }
 currentTourStep = 0;
 document.getElementById('tour-card').classList.remove('hidden');
 renderTourStep();
}

function renderTourStep() {
 clearTourHighlights();
 const step = TOUR_STEPS[currentTourStep];
 const card = document.getElementById('tour-card');
 const backdrop = document.getElementById('tour-backdrop');

 document.getElementById('tour-step-badge').textContent = `Paso ${currentTourStep + 1} de ${TOUR_STEPS.length}`;
 document.getElementById('tour-title').textContent = step.title;
 document.getElementById('tour-desc').textContent = step.desc;
 const demoBtn = document.getElementById('tour-demo-btn');
 if (demoBtn) demoBtn.classList.toggle('hidden', currentTourStep !== 0);

 const prevBtn = document.getElementById('tour-btn-prev');
 const nextBtn = document.getElementById('tour-btn-next');
 prevBtn.disabled = currentTourStep === 0;
 nextBtn.textContent = currentTourStep === TOUR_STEPS.length - 1 ? '¡Empezar a practicar! ✓' : 'Siguiente →';

 const dotsWrap = document.getElementById('tour-dots');
 dotsWrap.innerHTML = TOUR_STEPS.map((_, idx) =>
 `<span class="w-2 h-2 rounded-full ${idx === currentTourStep ? 'bg-cyan-500 scale-125' : 'bg-slate-300 dark:bg-slate-700'} transition-all"></span>`
 ).join('');

 const targetEl = step.target ? document.querySelector(step.target) : null;
 if (targetEl && targetEl.offsetParent !== null) {
 backdrop.classList.add('hidden');
 targetEl.classList.add('tour-highlight');
 targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

 const rect = targetEl.getBoundingClientRect();
 const cardWidth = Math.min(448, window.innerWidth * 0.92);
 let left = rect.left + (rect.width / 2) - (cardWidth / 2);
 left = Math.max(12, Math.min(window.innerWidth - cardWidth - 12, left));

 let top = rect.bottom + 14;
 if (top + 230 > window.innerHeight) {
 top = Math.max(16, rect.top - 235);
 }

 card.style.left = `${left}px`;
 card.style.top = `${top}px`;
 card.style.transform = 'none';
 } else {
 backdrop.classList.remove('hidden');
 card.style.left = '50%';
 card.style.top = '50%';
 card.style.transform = 'translate(-50%, -50%)';
 }
}

function nextTourStep() {
 if (currentTourStep < TOUR_STEPS.length - 1) {
 currentTourStep++;
 renderTourStep();
 } else {
 endInteractiveTour(true);
 }
}

function prevTourStep() {
 if (currentTourStep > 0) {
 currentTourStep--;
 renderTourStep();
 }
}

function endInteractiveTour(markSeen = true) {
 clearTourHighlights();
 document.getElementById('tour-backdrop').classList.add('hidden');
 document.getElementById('tour-card').classList.add('hidden');
 if (markSeen) {
 try {
 localStorage.setItem(TOUR_STORAGE_KEY, 'true');
 } catch (e) {}
 }
}

window.addEventListener('resize', () => {
 const card = document.getElementById('tour-card');
 if (card && !card.classList.contains('hidden')) {
 renderTourStep();
 }
});

const USER_AVATAR_STYLES = {
 principal: 'from-cyan-500 to-indigo-600'
};

function computeUserSubjectSummary(userId, subjId) {
 const uObj = appStore.users[userId] || createDefaultUserAccount(userId);
 const cfg = SUBJECTS_DB[subjId] || SUBJECTS_DB.sad;
 const sp = (uObj.subjects && uObj.subjects[subjId]) ? uObj.subjects[subjId] : createDefaultSubjectProfile(subjId);
 const maxMod = sp.studiedMaxModule || cfg.defaultMaxModule;
 const activeQs = cfg.questions.filter(q => q.module <= maxMod);
 const activeIds = new Set(activeQs.map(q => q.id));

 let totalAttempts = 0;
 let totalPoints = 0;
 let mastered = 0;
 Object.entries(sp.questionStats || {}).forEach(([idStr, s]) => {
 if (activeIds.has(Number(idStr)) && s.attempts > 0) {
 totalAttempts += s.attempts || 0;
 const pts = typeof s.pointsSum === 'number' ? s.pointsSum : (s.correct || 0);
 totalPoints += pts;
 if (s.lastResult === 'correct') mastered++;
 }
 });
 const pct = totalAttempts > 0 ? Math.round((totalPoints / totalAttempts) * 1000) / 10 : 0;
 return { pct, mastered, total: activeQs.length, totalAttempts };
}

function renderCustomHeaderDropdowns() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();

 const subjLabel = document.getElementById('subject-selector-label');
 if (subjLabel) subjLabel.innerHTML = `${niSubj(cfg.icon)} ${escapeHtml(cfg.shortName)}`;

 const subjOptsWrap = document.getElementById('subject-dropdown-options');
 if (subjOptsWrap) {
 const secEsCount = SUBJECTS_DB.sad.questions.length;
 const asoCount = SUBJECTS_DB.aso.questions.length;
 const subjMetaDesc = {
 sad: `De prueba • ${secEsCount} preguntas • Certificación Cisco • Mód. 1–28`,
 redes: `De prueba • ${SUBJECTS_DB.redes.questions.length} preguntas • Certificación Cisco • Mód. 1–13`,
 aso: `De prueba • ${asoCount} preguntas • Asignatura básica • CPD, RAID, AD, DHCP, GPO, DNS`
 };
 subjOptsWrap.innerHTML = nodoHiddenDemoNoteHtml() + nodoVisibleSubjects().map(s => {
 const isSelected = s.id === cfg.id;
 return `
 <button type="button" onclick="closeAllHeaderDropdowns(); switchSubject('${safeAttrId(s.id)}');" class="w-full text-left px-3 py-2.5 rounded-xl transition flex items-center justify-between gap-2 ${isSelected ? 'bg-cyan-500/15 border border-cyan-500/40 text-slate-900 dark:text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-transparent'}">
 <div class="flex items-center gap-2.5 min-w-0">
 <span class="text-lg shrink-0 nodo-subj-ic">${niSubj(s.icon)}</span>
 <div class="min-w-0">
 <div class="text-xs font-extrabold truncate">${s.shortName}</div>
 <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">${subjMetaDesc[s.id] || (s.custom ? `${s.questions.length} preguntas • Creada desde tus apuntes • Mód. 1–${s.maxAllModule}` : s.fullName)}</div>
 </div>
 </div>
 ${isSelected ? '<span class="text-cyan-600 dark:text-cyan-400 font-extrabold text-xs shrink-0">✓</span>' : ''}
 </button>
 `;
 }).join('') + `<button type="button" onclick="closeAllHeaderDropdowns(); toggleSubjectBuilder(true);" class="w-full text-left px-3 py-2.5 rounded-xl transition text-xs font-extrabold text-cyan-700 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-dashed border-cyan-500/40 mt-1">✨ Nueva asignatura desde tus apuntes</button>`;
 }

 const uAvatar = document.getElementById('header-user-avatar');
 const uName = document.getElementById('header-user-name');
 if (uAvatar) {
 uAvatar.textContent = up.userName.charAt(0).toUpperCase();
 uAvatar.className = `w-6 h-6 rounded-lg bg-gradient-to-br ${getUserAvatarStyle(up.id)} text-white text-xs font-extrabold flex items-center justify-center shadow-xs shrink-0`;
 }
 if (uName) uName.textContent = up.userName;

 const userOptsWrap = document.getElementById('user-dropdown-options');
 if (userOptsWrap) {
 const allUsers = getAllUsersList();
 userOptsWrap.innerHTML = allUsers.map(u => {
 const isSelected = u.id === up.id;
 const stats = computeUserSubjectSummary(u.id, cfg.id);
 const grad = getUserAvatarStyle(u.id);
 return `
 <button type="button" onclick="closeAllHeaderDropdowns(); switchUser('${safeAttrId(u.id)}');" class="w-full text-left px-2.5 py-2 rounded-xl transition flex items-center justify-between gap-2 ${isSelected ? 'bg-indigo-500/15 border border-indigo-500/40' : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-transparent'}">
 <div class="flex items-center gap-2.5 min-w-0">
 <span class="w-8 h-8 rounded-xl bg-gradient-to-br ${grad} text-white text-xs font-extrabold flex items-center justify-center shadow-xs shrink-0">${escapeHtml(u.displayName.charAt(0).toUpperCase())}</span>
 <div class="min-w-0">
 <div class="flex items-center gap-1.5">
 <span class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${escapeHtml(u.displayName)}</span>
 ${isSelected ? '<span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">Activo</span>' : ''}
 </div>
 <div class="text-[11px] text-slate-500 dark:text-slate-400">Dominadas: ${stats.mastered}/${stats.total}</div>
 </div>
 </div>
 <span class="px-2 py-0.5 rounded-lg font-mono text-xs font-bold ${isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'} shrink-0">${formatPctEs(stats.pct)}</span>
 </button>
 `;
 }).join('') + `
 <button type="button" onclick="closeAllHeaderDropdowns(); toggleUserProfileModal(true); toggleCreateUserPanel(true);" class="w-full text-left px-2.5 py-2 mt-1 rounded-xl border border-dashed border-indigo-500/40 hover:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer">
 <span>➕ Nuevo usuario</span>
 </button>
 `;
 }
}

function closeAllHeaderDropdowns() {
 const uMenu = document.getElementById('user-dropdown-menu');
 const sMenu = document.getElementById('subject-dropdown-menu');
 const uChev = document.getElementById('user-dropdown-chevron');
 const sChev = document.getElementById('subject-dropdown-chevron');
 if (uMenu) uMenu.classList.add('hidden');
 if (sMenu) sMenu.classList.add('hidden');
 if (uChev) uChev.classList.remove('rotate-180');
 if (sChev) sChev.classList.remove('rotate-180');
}

function toggleUserDropdown(e) {
 if (e) e.stopPropagation();
 const uMenu = document.getElementById('user-dropdown-menu');
 const sMenu = document.getElementById('subject-dropdown-menu');
 const uChev = document.getElementById('user-dropdown-chevron');
 const sChev = document.getElementById('subject-dropdown-chevron');
 if (sMenu) sMenu.classList.add('hidden');
 if (sChev) sChev.classList.remove('rotate-180');
 if (uMenu) {
 const isHidden = uMenu.classList.contains('hidden');
 renderCustomHeaderDropdowns();
 uMenu.classList.toggle('hidden', !isHidden);
 if (uChev) uChev.classList.toggle('rotate-180', isHidden);
 }
}

function toggleSubjectDropdown(e) {
 if (e) e.stopPropagation();
 const sMenu = document.getElementById('subject-dropdown-menu');
 const uMenu = document.getElementById('user-dropdown-menu');
 const sChev = document.getElementById('subject-dropdown-chevron');
 const uChev = document.getElementById('user-dropdown-chevron');
 if (uMenu) uMenu.classList.add('hidden');
 if (uChev) uChev.classList.remove('rotate-180');
 if (sMenu) {
 const isHidden = sMenu.classList.contains('hidden');
 renderCustomHeaderDropdowns();
 sMenu.classList.toggle('hidden', !isHidden);
 if (sChev) sChev.classList.toggle('rotate-180', isHidden);
 }
}

document.addEventListener('click', (e) => {
 const uPill = document.getElementById('user-selector-pill');
 const sWrap = document.getElementById('subject-dropdown-wrapper');
 if (uPill && !uPill.contains(e.target) && sWrap && !sWrap.contains(e.target)) {
 closeAllHeaderDropdowns();
 }
});

