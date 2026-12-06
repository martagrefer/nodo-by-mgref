// ============================================================================
// USER PROFILE MODAL & CROSS-PROFILE PROTECTED BACKUP LOGIC
// ============================================================================
function toggleUserProfileModal(show) {
 const modal = document.getElementById('user-profile-modal');
 if (!show) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 return;
 }
 renderUserProfileModal();
 modal.classList.remove('hidden');
 modal.classList.add('flex');
}

function renderUserProfileModal() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const name = up.userName || 'Estudiante';
 const goal = getSubjectGoal(null, up);
 const maxMod = sp.studiedMaxModule || cfg.defaultMaxModule;
 const activeQuestions = getActiveBankQuestions();
 const activeTotal = activeQuestions.length;

 const profBtnsWrap = document.getElementById('prof-user-buttons-list');
 if (profBtnsWrap) {
 const allUsers = getAllUsersList();
 profBtnsWrap.innerHTML = allUsers.map(u => {
 const active = up.id === u.id;
 const cls = active
 ? 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-sm transition cursor-pointer'
 : 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 transition cursor-pointer';
 return `<button type="button" onclick="switchUser('${safeAttrId(u.id)}'); renderUserProfileModal();" class="${cls}">👤 ${escapeHtml(u.displayName)}</button>`;
 }).join('') + `
 <button type="button" onclick="toggleCreateUserPanel()" class="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/35 transition cursor-pointer">➕ Nuevo usuario</button>
 `;
 }

 document.getElementById('profile-avatar-initial').textContent = name.charAt(0).toUpperCase();
 document.getElementById('profile-modal-title').textContent = `Perfil de Estudio: ${name}`;
 document.getElementById('profile-scope-badge').textContent = `${cfg.icon} ${cfg.fullName}`;
 document.getElementById('prof-input-name').value = name;
 document.getElementById('prof-input-goal').value = goal;
 document.getElementById('backup-user-label').textContent = name;

 let totalAttempts = 0;
 let totalPoints = 0;
 let masteredCount = 0;
 let partialCount = 0;
 let failedCount = 0;
 let seenCount = 0;
 let trapsCount = 0;

 activeQuestions.forEach(q => {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 if (s && s.attempts > 0) {
 seenCount++;
 totalAttempts += s.attempts;
 const pts = typeof s.pointsSum === 'number' ? s.pointsSum : (s.correct || 0);
 totalPoints += pts;
 if (s.lastResult === 'correct') masteredCount++;
 else if (s.lastResult === 'partial') partialCount++;
 else failedCount++;
 }
 if (sp.trapQuestions && sp.trapQuestions[q.id]) {
 trapsCount++;
 }
 });

 const unseenCount = activeTotal - seenCount;
 const globalAcc = totalAttempts > 0 ? Math.round((totalPoints / totalAttempts) * 1000) / 10 : 0;
 const studyDaysCount = Array.isArray(up.studyDays) ? up.studyDays.length : 0;

 document.getElementById('prof-global-acc').textContent = formatPctEs(globalAcc);
 document.getElementById('prof-mastered-count').textContent = `${masteredCount}/${activeTotal}`;
 document.getElementById('prof-failed-count').textContent = failedCount;
 document.getElementById('prof-traps-count').textContent = trapsCount;
 document.getElementById('prof-unseen-count').textContent = unseenCount;
 document.getElementById('prof-streak-days').textContent = `${studyDaysCount} d`;

 const covPct = activeTotal > 0 ? Math.round((seenCount / activeTotal) * 100) : 0;
 const masteredBarPct = activeTotal > 0 ? Math.round(((masteredCount + partialCount * 0.5) / activeTotal) * 100) : 0;
 const failedBarPct = activeTotal > 0 ? Math.round((failedCount / activeTotal) * 100) : 0;

 document.getElementById('prof-coverage-title').textContent = `Cobertura de ${cfg.shortName} (Temas 1–${maxMod}) — ${name}`;
 document.getElementById('prof-coverage-label').textContent = `${seenCount} de ${activeTotal} vistas (${covPct}%)${partialCount > 0 ? ` • ◐ ${partialCount} parciales` : ''}`;
 document.getElementById('prof-bar-mastered').style.width = `${masteredBarPct}%`;
 document.getElementById('prof-bar-failed').style.width = `${failedBarPct}%`;

 const attempts = sp.attemptsHistory || [];
 document.getElementById('prof-attempts-count').textContent = attempts.length;
 const listEl = document.getElementById('prof-attempts-list');
 listEl.innerHTML = '';

 if (attempts.length === 0) {
 listEl.innerHTML = `
 <div class="p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
 <strong>${escapeHtml(name)}</strong> aún no tiene simulacros o tandas guardadas en <strong>${escapeHtml(cfg.shortName)}</strong>. Al finalizar un <strong>Simulacro de Examen</strong> o completar/guardar una tanda en <strong>Modo Práctica</strong> aparecerán aquí.
 </div>
 `;
 return;
 }

 attempts.forEach((att, idx) => {
 const d = new Date(att.date);
 const dateStr = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' +
 d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
 const mins = Math.floor((att.durationSec || 0) / 60);
 const secs = (att.durationSec || 0) % 60;
 const durStr = `${mins}m ${String(secs).padStart(2, '0')}s`;
 const passed = att.pct >= goal;
 const partialBadge = (att.partial && att.partial > 0) ? ` | ◐ ${att.partial}` : '';
 const ptsStr = typeof att.pointsEarned === 'number' ? ` (${formatNumberEs(att.pointsEarned, 2)}/${att.total} ptos)` : '';

 const item = document.createElement('div');
 item.className = 'p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3';
 item.innerHTML = `
 <div class="space-y-0.5">
 <div class="flex items-center gap-2">
 <span class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${att.mode.includes('Simulacro') ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300' : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'}">${escapeHtml(att.mode)}</span>
 <span class="text-xs font-bold text-slate-800 dark:text-slate-100">${escapeHtml(att.label)}</span>
 </div>
 <div class="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
 📅 ${dateStr} • ⏱️ ${durStr} • ✓ ${att.correct}${partialBadge} | ✕ ${att.wrong}${att.unanswered ? ` | • ${att.unanswered}` : ''}${ptsStr}
 </div>
 </div>
 <div class="flex items-center gap-3">
 <div class="text-right">
 <div class="text-base font-extrabold font-mono ${passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${formatPctEs(att.pct)}</div>
 <div class="text-[10px] font-bold uppercase ${passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${passed ? 'Superado' : 'Repasar'}</div>
 </div>
 <button onclick="deleteHistoryEntry(${idx})" title="Eliminar este registro" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition">
 <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
 </button>
 </div>
 `;
 listEl.appendChild(item);
 });
}

function updateProfileSettings() {
 const up = getUserProfile();
 const goalVal = Math.min(100, Math.max(50, parseInt(document.getElementById('prof-input-goal').value, 10) || 75));
 up.targetScore = goalVal;
 saveState();
 updateHeaderUserBadge();
 renderUserProfileModal();
 showToast(`✓ Nota objetivo de ${up.userName} guardada (${goalVal}%)`);
}

async function deleteHistoryEntry(idx) {
 const sp = getSubjProfile();
 if (!Array.isArray(sp.attemptsHistory) || !sp.attemptsHistory[idx]) return;
 const att = sp.attemptsHistory[idx];
 const when = new Date(att.date).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
 if (!(await showConfirmDialog({ title: '¿Eliminar este registro?', message: `${att.mode} — ${att.label || ''}\n${when} • ${formatPctEs(att.pct || 0)}\n\nEsta acción no se puede deshacer.`, confirmText: 'Eliminar' }))) return;
 sp.attemptsHistory.splice(idx, 1);
 saveState();
 renderUserProfileModal();
 showToast('🗑️ Registro eliminado del historial');
}

async function clearAttemptsHistoryOnly() {
 const sp = getSubjProfile();
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const n = Array.isArray(sp.attemptsHistory) ? sp.attemptsHistory.length : 0;
 if (n === 0) {
 showToast('La lista de sesiones ya está vacía');
 return;
 }
 if (!(await showConfirmDialog({ title: '¿Limpiar la lista de sesiones?', message: `Se borrarán las ${n} sesión(es) guardadas de ${up.userName} en ${cfg.shortName}.\n\nTu progreso por pregunta, notas y trampas NO se borran, pero esta lista no se puede recuperar.`, confirmText: 'Borrar lista' }))) return;
 sp.attemptsHistory = [];
 saveState();
 renderUserProfileModal();
 showToast('Lista de intentos limpiada');
}

// v12.4: utilidades comunes al iniciar una sesión nueva
function confirmAbandonExamIfNeeded() {
 const st = getState();
 if (st.mode === 'exam' && !st.examSubmitted) {
 return showConfirmDialog({ title: '¿Abandonar el simulacro?', message: 'Tienes un simulacro en curso sin entregar.\n\nSi continúas, se perderá y no se guardará en el historial.', confirmText: 'Abandonar' });
 }
 return Promise.resolve(true);
}

function resetSessionExtras(st) {
 st.flagged = {};
 st.hintVisible = {};
 st.noteOpen = {};
 st.shuffledOptMaps = {};
 st.examPenalty = 0;
 st.examPenalizeMulti = false;
 st.timerEnabled = false;
 st.timerSeconds = 0;
 st.timerEndsAt = null;
 const tb = document.getElementById('timer-badge');
 if (tb) {
 tb.classList.add('hidden');
 tb.classList.remove('flex');
 }
}

async function startSmartSession(kind) {
 const up = getUserProfile();
 const sp = getSubjProfile();
 const st = getState();
 const activeQuestions = getActiveBankQuestions();
 let ids = [];
 let label = '';

 if (kind === 'hist_wrong') {
 ids = activeQuestions.filter(q => {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 return s && s.lastResult === 'wrong';
 }).map(q => q.id);
 label = `Mis fallos históricos (${ids.length} preg.)`;
 if (ids.length === 0) {
 showToast(`¡${up.userName} no tiene fallos históricos pendientes aquí!`);
 return;
 }
 } else if (kind === 'traps') {
 ids = activeQuestions.filter(q => sp.trapQuestions && sp.trapQuestions[q.id]).map(q => q.id);
 label = `⚠️ Preguntas Trampa (${ids.length} preg.)`;
 if (ids.length === 0) {
 showToast(`${up.userName} aún no ha marcado preguntas trampa aquí.`);
 return;
 }
 } else if (kind === 'unseen') {
 ids = activeQuestions.filter(q => {
 const s = sp.questionStats ? sp.questionStats[q.id] : null;
 return !s || !s.attempts;
 }).map(q => q.id);
 label = `Preguntas nunca vistas (${ids.length} preg.)`;
 if (ids.length === 0) {
 showToast(`¡${up.userName} ya ha visto todas las preguntas de esta asignatura!`);
 return;
 }
 }

 if (!(await confirmAbandonExamIfNeeded())) return;
 toggleUserProfileModal(false);
 stopTimer();
 st.mode = 'practice';
 st.sessionLabel = label;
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
}

function exportUserProfileBackup() {
 const up = getUserProfile();
 downloadAccountBackupFile(up, 'respaldo_asir');
 appStore.lastBackupAt = Date.now();
 saveState();
 showToast(`✓ Copia de seguridad de ${up.userName} descargada (.json)`);
}

function applyBackupToTargetUser(targetUserId, targetDisplayName, accountObj) {
 const prevAccount = appStore.users[targetUserId];
 if (prevAccount && userHasActivity(prevAccount)) {
 try { downloadAccountBackupFile(prevAccount, 'respaldo_previo_a_importar'); } catch (e) { /* ignorar */ }
 try { localStorage.setItem(STORAGE_KEY + '_pre_import_' + targetUserId, JSON.stringify(prevAccount)); } catch (e) { /* sin espacio */ }
 }
 appStore.users[targetUserId] = {
 ...createDefaultUserAccount(targetUserId, targetDisplayName),
 ...accountObj,
 id: targetUserId,
 userName: targetDisplayName
 };
 appStore.activeUserId = targetUserId;
 syncCyberopsBilingualProfiles();
 if (typeof plResyncAll === 'function') plResyncAll('force'); // copia antigua o sin logicV: plan a la lógica actual
 saveState();
 if (typeof refreshAfterProgressImport === 'function') refreshAfterProgressImport();
 else { syncSetupUserSelect(); populateTopicSelectors(); renderUserProfileModal(); renderAll(); }
 showToast(`✓ Progreso restaurado en el perfil de ${targetDisplayName} (se descargó una copia del estado anterior si había datos)`, 6000);
}

function closeImportBackupModal() {
 pendingBackupImport = null;
 const modal = document.getElementById('import-backup-modal');
 if (modal) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 }
}

function confirmImportBackup(destination) {
 if (!pendingBackupImport) return;
 const { sourceUserId, sourceUserName, accountObj } = pendingBackupImport;
 const activeUp = getUserProfile();
 closeImportBackupModal();

 if (destination === 'source' && sourceUserId) {
 const existingTarget = appStore.users[sourceUserId];
 const resolvedName = (existingTarget && existingTarget.userName) || sourceUserName || sourceUserId;
 applyBackupToTargetUser(sourceUserId, resolvedName, accountObj);
 } else {
 applyBackupToTargetUser(activeUp.id, activeUp.userName, accountObj);
 }
}

function importUserProfileBackup(event) {
 const file = event.target.files && event.target.files[0];
 if (!file) return;
 const reader = new FileReader();
 reader.onload = async (e) => {
 try {
 const parsed = JSON.parse(e.target.result);
 // Los paquetes .zip se cargan de IndexedDB al arrancar: esperar para poder volcar el progreso en ellos
 if (typeof progressWaitPacks === 'function') await progressWaitPacks();
 // Respaldo de solo progreso (esquema nodo-progress): se fusiona por asignatura sin tocar notas ni chuletas
 if (parsed && parsed.schema === 'nodo-progress' && typeof importProgressFromParsed === 'function') {
 await importProgressFromParsed(parsed);
 return;
 }
 const accountObj = (parsed.userAccount && parsed.userAccount.subjects)
 ? parsed.userAccount
 : ((parsed.userProfile && parsed.userProfile.subjects) ? parsed.userProfile : null);

 if (!accountObj) {
 showToast('✕ Error: formato de respaldo no reconocido');
 return;
 }
 const cleanAccount = sanitizeImportedAccount(accountObj);
 if (!cleanAccount) {
 showToast('✕ Error: el respaldo está incompleto o dañado');
 return;
 }

 const activeUp = getUserProfile();
 const rawSourceId = String(parsed.userId || accountObj.id || '').trim();
 const sourceUserId = isSafeUserId(rawSourceId) ? rawSourceId : '';
 const sourceUserName = String(
 parsed.userName ||
 accountObj.userName ||
 (USERS_META[sourceUserId] && USERS_META[sourceUserId].displayName) ||
 sourceUserId ||
 'Perfil importado'
 ).trim().slice(0, 40);

 if (sourceUserId && sourceUserId !== activeUp.id) {
 pendingBackupImport = {
 sourceUserId,
 sourceUserName: sourceUserName || sourceUserId,
 accountObj: cleanAccount
 };
 document.getElementById('import-backup-source-name').textContent = pendingBackupImport.sourceUserName;
 document.getElementById('import-backup-target-name').textContent = activeUp.userName;
 document.getElementById('import-backup-target-name-2').textContent = activeUp.userName;
 document.getElementById('import-btn-source-label').textContent = pendingBackupImport.sourceUserName;
 document.getElementById('import-btn-safe-label').textContent = activeUp.userName;
 document.getElementById('import-btn-active-label').textContent = activeUp.userName;

 const modal = document.getElementById('import-backup-modal');
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 return;
 }

 // v12.4: confirmar antes de sobrescribir el perfil activo
 if (userHasActivity(activeUp)) {
 const exportedAt = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'fecha desconocida';
 if (!(await showConfirmDialog({ title: `¿Sustituir el progreso de ${activeUp.userName}?`, message: `Vas a cambiar el progreso actual de ${activeUp.userName} por el de este respaldo (exportado el ${exportedAt}).\n\nAntes se descargará una copia del estado actual por si quieres volver atrás.`, confirmText: 'Importar respaldo' }))) {
 showToast('Importación cancelada');
 return;
 }
 }
 applyBackupToTargetUser(activeUp.id, activeUp.userName, cleanAccount);
 } catch (err) {
 showToast('✕ Error: archivo JSON no válido');
 }
 };
 reader.readAsText(file);
 event.target.value = '';
}

