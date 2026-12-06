
let appHomePicker = null;
function appHomePick(kind, id) {
 appHomePicker = null;
 if (kind === 'subject') { if (id !== getCurrentSubjectConfig().id) switchSubject(id); else renderAppHome(); }
 else if (kind === 'user') { if (id !== getUserProfile().id) switchUser(id); else renderAppHome(); }
 else if (kind === 'newuser') { toggleUserProfileModal(true); toggleCreateUserPanel(true); }
 if (isAppHomeOpen()) renderAppHome();
}

function appHomePickerHtml() {
 if (!appHomePicker) return '';
 if (appHomePicker === 'subject') {
  const cur = getCurrentSubjectConfig().id;
  return `<div class="home-picker" role="listbox" aria-label="Elegir asignatura">${nodoHiddenDemoNoteHtml()}${nodoVisibleSubjects().map(s =>
   `<button type="button" class="home-pick ${s.id === cur ? 'is-on' : ''}" onclick="appHomePick('subject','${safeAttrId(s.id)}')"><span class="home-pick-ic">${niSubj(s.icon)}</span><span class="home-pick-txt"><b>${escapeHtml(s.shortName)}</b><small>${s.questions.length} preguntas${s.custom ? ' · tus apuntes' : ''}</small></span>${s.id === cur ? '<span class="home-pick-ok">✓</span>' : ''}</button>`
  ).join('')}<button type="button" class="home-pick home-pick-new" onclick="appHomePicker = null; renderAppHome(); toggleSubjectBuilder(true);">${ni('plus')} Nueva asignatura desde tus apuntes</button></div>`;
 }
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 return `<div class="home-picker" role="listbox" aria-label="Elegir usuario">${getAllUsersList().map(u => {
  const s = computeUserSubjectSummary(u.id, cfg.id);
  return `<button type="button" class="home-pick ${u.id === up.id ? 'is-on' : ''}" onclick="appHomePick('user','${safeAttrId(u.id)}')"><span class="home-pick-ic home-pick-av bg-gradient-to-br ${getUserAvatarStyle(u.id)}">${escapeHtml(u.displayName.charAt(0).toUpperCase())}</span><span class="home-pick-txt"><b>${escapeHtml(u.displayName)}</b><small>${formatPctEs(s.pct)} · ${s.mastered}/${s.total} dominadas</small></span>${u.id === up.id ? '<span class="home-pick-ok">✓</span>' : ''}</button>`;
 }).join('')}<button type="button" class="home-pick home-pick-new" onclick="appHomePick('newuser')">${ni('plus')} Nuevo usuario</button></div>`;
}

function computeHomeStreak(studyDays) {
 const set = new Set(Array.isArray(studyDays) ? studyDays : []);
 const todayStr = getTodayDateStr();
 const studiedToday = set.has(todayStr);
 let streak = 0;
 const d = new Date();
 d.setHours(12, 0, 0, 0);
 if (!studiedToday) d.setDate(d.getDate() - 1);
 while (streak < 3650) {
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!set.has(key)) break;
  streak++;
  d.setDate(d.getDate() - 1);
 }
 return { studiedToday, streak };
}

// Nombre completo para el botón de asignatura de Inicio: shortName viene recortado a 28 caracteres
// en las asignaturas propias; si fullName lo continúa, se usa entero y el CSS solo lo corta si no cabe.
function nodoSubjectChipName(cfg) {
 const s = String(cfg.shortName || '');
 if (!s.endsWith('…')) return s;
 const f = String(cfg.fullName || '').replace(/ \(desde tus apuntes\)$/, '');
 return f.startsWith(s.slice(0, -1)) ? f : s;
}

function renderAppHome() {
 const box = document.getElementById('app-home-body');
 if (!box) return;
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const st = getState();
 const sp = getSubjProfile();
 const goal = getSubjectGoal(null, up);
 const mods = computeModuleReview();
 const plan = computeTodayPlan(mods, goal);
 const fails = getRecentFails(50).length;
 const summ = computeUserSubjectSummary(up.id, cfg.id);
 const seen = getActiveBankQuestions().filter(q => sp.questionStats && sp.questionStats[q.id] && sp.questionStats[q.id].attempts > 0).length;
 const total = getActiveBankQuestions().length;
 const days = Array.isArray(up.studyDays) ? up.studyDays.length : 0;
 const { studiedToday, streak } = computeHomeStreak(up.studyDays);
 const hour = new Date().getHours();
 const hello = hour < 13 ? 'Buenos días' : (hour < 21 ? 'Buenas tardes' : 'Buenas noches');

 // Progreso hacia la meta + racha/actividad de hoy
 const pctNum = Math.max(0, Math.min(100, Number(summ.pct) || 0));
 const goalMet = seen > 0 && pctNum >= goal;
 const goalGap = Math.max(0, Math.round((goal - pctNum) * 10) / 10);
 const goalStatus = seen === 0
  ? 'Empieza para medir tu progreso'
  : (goalMet ? '¡Objetivo superado!' : `A ${formatPctEs(goalGap)} de tu meta`);
 const streakLabel = studiedToday
  ? (streak >= 2 ? `Racha: ${streak} días · hoy hecho` : 'Hoy estudiado')
  : (streak >= 1 ? `Racha: ${streak} día${streak > 1 ? 's' : ''} · pendiente hoy` : 'Pendiente hoy');

 // Sesión en curso
 const answered = st.sessionIds.filter(id => { const q = getQuestionById(id); return q && isQuestionAnswered(q); }).length;
 const inExam = st.mode === 'exam' && !st.examSubmitted;
 const finished = (st.mode === 'exam' && st.examSubmitted) || (st.mode === 'practice' && st.practiceCompleted);
 const showContinue = answered > 0 && !finished;
 const pctSess = st.sessionIds.length ? Math.round(answered / st.sessionIds.length * 100) : 0;

 const doneToday = rvPlanDoneToday();
 const statusText = rvTodayStatusText(mods, plan, goal);
 const statusNote = statusText ? `<p class="home-plan-note" style="margin:8px 0 0;font-size:.8rem;line-height:1.4;opacity:.75">${escapeHtml(statusText)}</p>` : '';
 // Plan de repaso de hoy: chips clicables por tema con % actual y fallos
 const planBodyHtml = !(cfg.questions && cfg.questions.length)
  ? `<div class="home-plan-text">🛠️ Esta asignatura aún no tiene preguntas: su banco se está preparando. Mientras tanto puedes repasar sus chuletas.</div>
    <div class="home-plan-actions"><button type="button" class="home-btn home-btn-primary" onclick="appHomeGo('cheats')">📖 Ver chuletas</button></div>`
  : plan.length
  ? `<div class="home-plan-list">${plan.map(m => {
     const pctChip = m.pct !== null
      ? `<span class="home-plan-pill ${m.pct >= goal ? 'is-ok' : 'is-warn'}" title="Acierto del tema según tu último intento en cada pregunta">${formatPctEs(m.pct)}</span>`
      : '<span class="home-plan-pill">Sin evaluar</span>';
     const extraChip = m.fails > 0
      ? `<span class="home-plan-pill is-fail">${m.fails} fallo${m.fails > 1 ? 's' : ''}</span>`
      : (m.trapIds && m.trapIds.length ? `<span class="home-plan-pill is-fail">${m.trapIds.length} trampa${m.trapIds.length > 1 ? 's' : ''}</span>`
       : (m.unseen > 0 ? `<span class="home-plan-pill">${m.unseen} sin ver</span>` : `<span class="home-plan-pill">por consolidar ×${PLAN_AUTO_HITS}</span>`));
     return `<button type="button" class="home-plan-item" onclick="rvPracticeModule(${escapeHtml(JSON.stringify(m.module))})">
      <span class="home-plan-main"><span class="home-plan-tag">${reviewModuleTag(m.module)}</span><span class="home-plan-name">${escapeHtml(m.name)}</span></span>
      <span class="home-plan-meta">${pctChip}${extraChip}${typeof smDoubtPill === 'function' ? smDoubtPill(m) : ''}<span class="home-plan-go" aria-hidden="true">${ni('arrowR')}</span></span>
     </button>`;
    }).join('')}</div>
    <div class="home-plan-actions" style="align-items:center;gap:12px">${rvDailyState().met ? `<button type="button" class="home-btn" onclick="appHomeGo('plan')">➕ Hacer bloque extra de hoy</button>` : `<button type="button" class="home-btn home-btn-primary" onclick="appHomeGo('plan')">${ni('play')} Empezar el plan</button>`}<p class="home-plan-note" style="margin:0;font-size:.8rem;line-height:1.35;opacity:.8;flex:1;min-width:140px">${escapeHtml(rvPlanStudiedNoteText(plan.length))}</p></div>${statusNote}`
  : `<div class="home-plan-text">${doneToday.preg ? '¡Plan de hoy al día!' : '¡Todo al día! Todos tus temas están por encima de tu objetivo (' + goal + '%).'}${typeof srNextDueText === 'function' && srNextDueText() ? ' ' + escapeHtml(srNextDueText()) : ''}</div>
    <div class="home-plan-actions"><button type="button" class="home-btn home-btn-primary" onclick="appHomeGo('quickexam')">${ni('zap')} Simulacro rápido (25 preg.)</button><button type="button" class="home-btn" onclick="appHomeGo('practice')">Hacer bloque extra</button></div>${statusNote}`;

 const tile = (action, icon, title, sub, cls = '', badgeHtml = '') =>
  `<button type="button" class="home-tile ${cls}" onclick="appHomeGo('${action}')"><span class="home-tile-icon">${ni(icon)}</span><span class="home-tile-txt"><span class="home-tile-title">${title}</span><span class="home-tile-sub">${sub}</span></span>${badgeHtml}<span class="home-tile-go" aria-hidden="true">${ni('arrowR')}</span></button>`;

 const failsBadge = fails > 0
  ? `<span class="home-tile-badge">${fails} pendiente${fails > 1 ? 's' : ''}</span>`
  : '<span class="home-tile-badge is-ok">Al día</span>';
 const isDarkNow = document.documentElement.classList.contains('dark');

 box.innerHTML = `
  <div class="home-top">
   <div class="home-brand">Nodo<span>.</span></div>
   <span class="home-hero-btns"><button type="button" class="home-theme-sw ${isDarkNow ? 'is-dark' : ''}" onclick="toggleTheme(); renderAppHome();" aria-label="${isDarkNow ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}" title="Modo claro / oscuro"><span class="tsw-o tsw-sun">${ni('sun')}</span><span class="tsw-o tsw-moon">${ni('moon')}</span></button><button type="button" class="home-gear" onclick="appHomeGo('settings')" aria-label="${IS_ANDROID_APP ? 'Ajustes de la app' : 'Ajustes'}">${ni('gear')}</button></span>
  </div>
  <div class="home-hero">
   <div class="home-hello">${hello}, ${escapeHtml(up.userName)}</div>
   <div class="home-chips home-chips-fill">
    <button type="button" class="home-chip" onclick="showSubjectsHome()" aria-label="Volver al selector de asignaturas">${ni('arrowL')} Asignaturas</button>
    <button type="button" class="home-chip home-chip-subj ${appHomePicker === 'subject' ? 'is-open' : ''}" onclick="appHomeGo('subject')" aria-expanded="${appHomePicker === 'subject'}" title="${escapeHtml(nodoSubjectChipName(cfg))}">${niSubj(cfg.icon)} <span class="home-chip-txt">${escapeHtml(nodoSubjectChipName(cfg))}</span> ${appHomePicker === 'subject' ? '▴' : '▾'}</button>
    <button type="button" class="home-chip ${appHomePicker === 'user' ? 'is-open' : ''}" onclick="appHomeGo('user')" aria-expanded="${appHomePicker === 'user'}">${ni('user')} Cambiar usuario ${appHomePicker === 'user' ? '▴' : '▾'}</button>
   </div>
   ${appHomePickerHtml()}
   <div class="home-big">
    <span class="home-big-n">${formatPctEs(summ.pct)}</span>
    <span class="home-big-goal ${goalMet ? 'is-met' : ''}">Meta ${goal}% · ${escapeHtml(goalStatus)}</span>
    <span class="home-big-sub" style="flex-basis:100%;font-size:.78rem;opacity:.7;margin-top:-2px">Acierto de todos tus intentos</span>
   </div>
   <div class="home-goal-bar" role="progressbar" aria-valuenow="${Math.round(pctNum)}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso hacia tu meta del ${goal}%">
    <span class="home-goal-fill ${goalMet ? 'is-met' : ''}" style="width:${pctNum}%"></span>
    <span class="home-goal-mark" style="left:${goal}%" title="Tu objetivo: ${goal}%"></span>
   </div>
   <div class="home-stats">
    <div><b>${summ.mastered}/${summ.total}</b><span>dominadas</span></div>
    <div><b>${seen}/${total}</b><span>vistas</span></div>
    <div><b>${days}</b><span>días de estudio</span></div>
    <div class="home-streak ${studiedToday ? 'is-done' : ''}">${ni(studiedToday ? 'check' : (streak >= 1 ? 'flame' : 'calendar'))}<span>${escapeHtml(streakLabel)}</span></div>
   </div>
  </div>
  ${apkUpdateBannerHtml(false)}
  ${showContinue ? `<button type="button" class="home-continue" onclick="appHomeGo('continue')">
    <span class="home-continue-icon">${ni(inExam ? 'clock' : 'play')}</span>
    <span class="home-continue-text"><b>${inExam ? 'Continuar simulacro' : 'Continuar donde lo dejaste'}</b><span>${escapeHtml(st.sessionLabel || '')} · ${answered}/${st.sessionIds.length} respondidas</span>
     <span class="home-progress"><span style="width:${pctSess}%"></span></span></span>
   </button>` : ''}
  <div class="home-sec-label">Estudiar ahora</div>
  <div class="home-primary-grid">
   <button type="button" class="home-act is-main" onclick="appHomeGo('practice')">${ni('play')}<span><b>Practicar</b><small>Corrección al momento</small></span></button>
   <button type="button" class="home-act" onclick="appHomeGo('exam')">${ni('clock')}<span><b>Simulacro</b><small>Con reloj y nota final</small></span></button>
   <button type="button" class="home-act" onclick="appHomeGo('studyMode')">${ni('book')}<span><b>Modo estudio</b><small>${(() => { const d = typeof smGetDoubtsSummary === 'function' ? smGetDoubtsSummary(cfg.id) : null; if (d && d.total) return `${d.total} punto${d.total > 1 ? 's' : ''} o concepto${d.total > 1 ? 's' : ''} con dudas`; const n = typeof notesCountForCurrent === 'function' ? notesCountForCurrent() : null; return n ? `${n} apunte${n > 1 ? 's' : ''} para estudiar por temas` : 'Estudia tus apuntes punto por punto'; })()}</small></span></button>
   <button type="button" class="home-act ${fails ? 'is-alert' : ''}" onclick="appHomeGo('fails')">${ni('refresh')}<span><b>Repasar fallos</b><small>${fails ? `${fails} pendiente${fails > 1 ? 's' : ''}` : 'Al día'}</small></span></button>
  </div>
  ${plannerHomeCardHtml()}
  <div class="home-plan">
   <div class="home-plan-head">
    <span>Plan de repaso de hoy</span>
    ${plan.length ? '<span class="home-plan-hint">Toca un tema para repasarlo · % según tu último intento</span>' : ''}
   </div>
   ${planBodyHtml}
  </div>
  <div class="home-sec-label">Consulta y seguimiento</div>
  <div class="home-grid">
   ${tile('progress', 'chart', 'Mi progreso', 'Plan, temas, historial', 'is-compact')}
   ${tile('topics', 'trend', '% por tema', 'Acierto de cada tema', 'is-compact')}
   ${tile('cheats', 'book', 'Chuletas', 'Siglas, conceptos, fórmulas', 'is-compact')}
   ${tile('glossary', 'list', 'Glosario', (() => { const n = typeof glCount === 'function' ? glCount() : 0; return n ? `${n} términos y siglas` : 'Términos y siglas'; })(), 'is-compact')}
   ${tile('bank', 'grid', 'Banco de preguntas', (() => { const n = typeof getActiveBankQuestions === 'function' ? getActiveBankQuestions().length : 0; return n ? `${n} preguntas: filtra, busca y practica` : 'Filtra, busca y practica'; })(), 'is-compact')}
   ${tile('notes', 'books', 'Mis apuntes', (() => { const n = typeof notesCountForCurrent === 'function' ? notesCountForCurrent() : null; return n ? `${n} apunte${n > 1 ? 's' : ''} de ${escapeHtml(cfg.shortName)}, por tema` : 'Añade .docx o .pdf y se ordenan por temas'; })(), 'is-compact')}
   ${tile('search', 'search', 'Búsqueda global', 'Preguntas, chuletas, glosario y apuntes', 'is-compact')}
  </div>
  <div class="home-foot-actions">
   <button type="button" class="home-foot-btn" onclick="appHomeGo('settings')">${ni('gear')} ${IS_ANDROID_APP ? 'Ajustes de la app' : 'Ajustes'}</button>
   <button type="button" class="home-foot-btn" onclick="openSubjectEditor('${safeAttrId(cfg.id)}')">${niSubj(cfg.icon)} Ajustes de la asignatura${(typeof seEditMarks === 'function' && seEditMarks(cfg.id).length) ? ` · ${seEditMarks(cfg.id).length} para editar` : ''}</button>
   <button type="button" class="home-foot-btn" onclick="appHomeGo('help')">${ni('help')} Ayuda</button>
  </div>
  <div class="home-copy">Nodo · © 2026 Marta Gregoris · Todos los derechos reservados</div>`;
}

// Botón Atrás de Android: cierra lo abierto; si estás estudiando, vuelve a Inicio; en Inicio, sale
function apkHandleBack() {
 const dd = ['user-dropdown-menu', 'subject-dropdown-menu'].some(id => { const d = document.getElementById(id); return d && !d.classList.contains('hidden'); });
 if (dd) { closeAllHeaderDropdowns(); return true; }
 if (typeof isSubjectBuilderOpen === 'function' && isSubjectBuilderOpen()) { toggleSubjectBuilder(false); return true; }
 if (typeof isSubjectEditorOpen === 'function' && isSubjectEditorOpen()) { seBack(); return true; }
 if (typeof isGlobalSearchOpen === 'function' && isGlobalSearchOpen()) { closeGlobalSearch(); return true; }
 if (typeof isGlossaryOpen === 'function' && isGlossaryOpen()) { closeGlossary(); return true; }
 if (typeof isStudyModeOpen === 'function' && isStudyModeOpen()) { closeStudyMode(); return true; }
 const notesM = document.getElementById('notes-modal');
 if (notesM && !notesM.classList.contains('hidden')) {
  if (notesSelectedId && window.matchMedia('(max-width: 760px)').matches) { notesBackToList(); return true; }
  toggleNotesModal(false); return true;
 }
 const settings = document.getElementById('app-settings-modal');
 if (settings && !settings.classList.contains('hidden')) { toggleAppSettingsModal(false); return true; }
 const plannerM = document.getElementById('planner-modal');
 if (plannerM && !plannerM.classList.contains('hidden')) { togglePlannerModal(false); return true; }
 const ids = ['app-confirm-modal', 'exhibit-zoom-modal', 'import-backup-modal', 'submit-exam-modal', 'confirm-modal',
  'setup-modal', 'nav-modal', 'module-stats-modal', 'user-profile-modal', 'cheatsheet-modal', 'help-modal', 'tour-card'];
 if (ids.some(id => { const m = document.getElementById(id); return m && !m.classList.contains('hidden'); })) {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return true;
 }
 if (!isAppHomeOpen()) { showAppHome(); return true; }
 if (typeof appHomeView !== 'undefined' && appHomeView === 'subject') { showSubjectsHome(); return true; }
 return false;
}

// El icono del escudo de la cabecera lleva a Inicio (app y web)
const brand = document.getElementById('brand-icon');
if (brand) { brand.style.cursor = 'pointer'; brand.setAttribute('role', 'button'); brand.setAttribute('aria-label', 'Ir a Inicio'); brand.addEventListener('click', showAppHome); }
// Al abrir se muestra Inicio
setTimeout(showAppHome, 50);

// Exportar TODAS las funciones actualizadas a window para los atributos HTML onclick/onchange/oninput
Object.assign(window, {
 toggleUserDropdown,
 toggleSubjectDropdown,
 closeAllHeaderDropdowns,
 toggleHelpModal,
 startInteractiveTour,
 nextTourStep,
 prevTourStep,
 endInteractiveTour,
 switchUser,
 switchSubject,
 onSetupSubjectChange,
 toggleStudiedScope,
 applyFilters,
 resetFilters,
 practiceFailedOnly,
 prevQuestion,
 nextQuestion,
 jumpToFilteredIndex,
 selectSingleOption,
 toggleMultiOption,
 updateMatchSelection,
 checkCurrentAnswer,
 finishPracticeRound,
 reopenResultsCard,
 toggleFlag,
 toggleTrap,
 toggleNotePanel,
 saveCurrentQuestionNote,
 appendNoteTag,
 toggleHint,
 exportFailedToMarkdown,
 saveCurrentPracticeSessionToHistory,
 toggleCheatSheetModal,
 toggleCustomCheatSheetForm,
 saveCustomCheatSheetEntry,
 deleteCustomCheatSheetEntry,
 exportCustomCheatSheetsMd,
 setCheatSheetCat,
 renderCheatSheetList,
 toggleUserProfileModal,
 toggleCreateUserPanel,
 createNewUserProfile,
 deleteCustomUserProfile,
 renderUserProfileModal,
 updateProfileSettings,
 deleteHistoryEntry,
 clearAttemptsHistoryOnly,
 startSmartSession,
 exportUserProfileBackup,
 importUserProfileBackup,
 closeImportBackupModal,
 confirmImportBackup,
 setModuleStatsScope,
 toggleModuleStatsModal,
 requestFinishExam,
 closeSubmitExamModal,
 jumpToFirstPendingOrFlagged,
 confirmFinishExam,
 finishExam,
 reviewExamAnswers,
 openSetupModal,
 closeSetupModal,
 toggleExamOptionsUI,
 toggleCustomRangeUI,
 applySessionSetup,
 toggleNavModal,
 openResetConfirm,
 closeResetConfirm,
 confirmResetSessionOnly,
 confirmResetAll,
 toggleTheme,
 toggleQuestionLangPeek,
 toggleExhibitZoomModal
});

// Único gestor global de teclado (limpio y sin duplicados)
document.addEventListener('keydown', (e) => {
 if (!e.key) return;
 const isTourOpen = !document.getElementById('tour-card').classList.contains('hidden');
 const zoomModal = document.getElementById('exhibit-zoom-modal');
 const isZoomOpen = zoomModal && !zoomModal.classList.contains('hidden');

 if (e.key === 'Escape') {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
   document.activeElement.blur();
  }
  closeAllHeaderDropdowns();
  // v12.4: Escape en una confirmación = Cancelar, sin cerrar la ventana que hay debajo
  const appConfirm = document.getElementById('app-confirm-modal');
  if (appConfirm && !appConfirm.classList.contains('hidden')) { closeAppConfirm(false); return; }
  if (isZoomOpen) { toggleExhibitZoomModal(false); return; }
  if (typeof closeGlobalSearch === 'function') closeGlobalSearch();
  toggleCheatSheetModal(false);
  toggleHelpModal(false);
  toggleAppSettingsModal(false);
  togglePlannerModal(false);
  if (isTourOpen) endInteractiveTour(true);
  closeSetupModal();
  toggleNavModal(false);
  toggleModuleStatsModal(false);
  toggleUserProfileModal(false);
  closeResetConfirm();
  closeSubmitExamModal();
  closeImportBackupModal();
  return;
 }

 if (e.ctrlKey || e.metaKey || e.altKey) return;
 const aeEl = document.activeElement;
 const aeTag = aeEl ? aeEl.tagName : '';
 if (['INPUT', 'SELECT', 'TEXTAREA'].includes(aeTag) || (aeEl && aeEl.isContentEditable)) return;
 if ((aeTag === 'BUTTON' || aeTag === 'A') && (e.key === 'Enter' || e.key === ' ')) return;

 if (isTourOpen) {
  if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); nextTourStep(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); prevTourStep(); }
  return;
 }

 if (isAppHomeOpen()) return;

 const openModalIds = [
  'setup-modal', 'nav-modal', 'module-stats-modal', 'user-profile-modal',
  'cheatsheet-modal', 'help-modal', 'submit-exam-modal', 'import-backup-modal',
  'confirm-modal', 'gs-modal', 'exhibit-zoom-modal', 'app-confirm-modal', 'app-settings-modal', 'planner-modal'
 ];
 if (openModalIds.some(id => {
  const el = document.getElementById(id);
  return el && !el.classList.contains('hidden');
 })) return;

 if (e.key === '?' || e.key === '¿') { e.preventDefault(); toggleHelpModal(true); return; }
 if (e.key === '/') { e.preventDefault(); openGlobalSearch(); return; }
 if (e.key.toLowerCase() === 'g') { e.preventDefault(); toggleCheatSheetModal(true); return; }
 if (e.key.toLowerCase() === 'l') {
  e.preventDefault();
  const stL = getState();
  const qL = getQuestionById(stL.filteredIds[stL.currentIndex]);
  if (!qL || !qL.en) {
   showToast('🌐 Esta pregunta no tiene versión en inglés.');
   return;
  }
  toggleQuestionLangPeek();
  return;
 }

 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 const q = getQuestionById(qId);
 if (!q) return;

 if (e.key === 'ArrowLeft') prevQuestion();
 else if (e.key === 'ArrowRight') nextQuestion();
 else if (e.key.toLowerCase() === 'h') toggleHint();
 else if (e.key.toLowerCase() === 't') toggleTrap();
 else if (e.key.toLowerCase() === 'n') { e.preventDefault(); toggleNotePanel(); }
 else if (e.key.toLowerCase() === 'm') {
  e.preventDefault();
  toggleFlag();
  const stM = getState();
  showToast(stM.flagged[qId] ? '🚩 Pregunta marcada para revisar' : 'Marca de revisión quitada');
 }
 else if (e.key === 'Enter') {
  e.preventDefault();
  if (st.mode === 'practice' && !st.checked[qId]) checkCurrentAnswer();
  else nextQuestion();
 } else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) {
  const visualIdx = parseInt(e.key, 10) - 1;
  if ((q.type === 'single' || q.type === 'multi') && visualIdx < q.opts.length) {
   const order = getOptionOrder(q);
   const origIdx = order[visualIdx];
   if (q.type === 'single') selectSingleOption(q.id, origIdx);
   else toggleMultiOption(q.id, origIdx, q.select);
  }
 }
});

function initApp() {
 try {
  initTheme();
  sanitizeDatabaseOnBoot();
  fillStaticCounts();
  initA11y();
  loadState();
  if (typeof topicsApplyAll === 'function') topicsApplyAll();
  if (typeof plResyncAll === 'function') plResyncAll('logic'); // app actualizada con otra lógica del plan: se rehace una vez
  syncCyberopsBilingualProfiles();

  Object.values(appStore.users || {}).forEach(u => {
   Object.keys(SUBJECTS_DB).forEach(sid => {
    const sess = u.sessions && u.sessions[sid];
    if (sess && sess.mode !== 'practice' && sess.mode !== 'exam') {
     sess.mode = 'practice';
    }
    if (sess && Array.isArray(sess.sessionIds)) {
     const validSet = new Set(SUBJECTS_DB[sid].questions.map(q => q.id));
     if (!Array.isArray(sess.filteredIds) || sess.filteredIds.length === 0 || (sess.sessionIds.length > sess.filteredIds.length && (sess.filteredIds.length === 162 || sess.filteredIds.length === 85))) {
      sess.filteredIds = sess.sessionIds.filter(id => validSet.has(id));
     }
    }
   });
  });

  saveState();
  const up = getUserProfile();
  const cfg = getCurrentSubjectConfig();
  renderCustomHeaderDropdowns();
  document.getElementById('brand-icon').innerHTML = niSubj(cfg.icon);
  document.getElementById('header-subject-subtitle').textContent = `${cfg.fullName} • Perfil de ${up.userName}`;
  populateTopicSelectors();

  const st = getState();
  if (st.mode === 'exam' && st.timerEnabled && !st.examSubmitted && (st.timerEndsAt || st.timerSeconds > 0)) {
   resumeTimer();
  }
  renderAll();
  showAppHome();
  setTimeout(() => startInteractiveTour(false), 350);
  if (storageRestoredFromGood) {
 setTimeout(() => showToast('Se detectó un guardado dañado y se recuperó tu progreso desde la última copia buena de la app.', 10000), 800);
 } else if (storageRecoveredFromCorrupt) {
 setTimeout(() => showToast('⚠️ Se detectó un guardado dañado. Se conservó una copia en este navegador (clave ' + STORAGE_KEY + '_corrupt_backup) antes de empezar de cero.', 10000), 800);
 } else {
 setTimeout(maybeShowBackupReminder, 2500);
 }
 } catch (err) {
  console.error('Error initializing ASIR simulator:', err);
 }
}

if (document.readyState === 'loading') {
 window.addEventListener('DOMContentLoaded', initApp);
} else {
 initApp();
}

