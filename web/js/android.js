// ============================================================================
// v12.4: GESTO DE DESLIZAR (móvil/tablet) — siguiente / anterior pregunta
// ============================================================================
(function initSwipeNavigation() {
 const area = document.getElementById('question-container');
 if (!area) return;
 let sx = 0, sy = 0, st0 = 0, tracking = false;
 area.addEventListener('touchstart', e => {
  if (e.touches.length !== 1) { tracking = false; return; }
  const tgt = e.target;
  // No interferir con selects, campos de texto ni con zonas con scroll horizontal (diagramas)
  if (tgt.closest('select, .ns-btn, .ns-menu, input, textarea, #exhibit-container, .overflow-x-auto')) { tracking = false; return; }
  tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st0 = Date.now();
 }, { passive: true });
 area.addEventListener('touchend', e => {
  if (!tracking) return;
  tracking = false;
  const t = e.changedTouches[0];
  const dx = t.clientX - sx, dy = t.clientY - sy;
  if (Date.now() - st0 > 700 || Math.abs(dx) < 70 || Math.abs(dy) > 45 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
  if (dx < 0) nextQuestion(); else prevQuestion();
 }, { passive: true });
})();

// ============================================================================
// v12.4: INTEGRACIÓN CON LA APP ANDROID (solo se activa si existe window.AndroidBridge)
// ============================================================================
const IS_ANDROID_APP = typeof window.AndroidBridge !== 'undefined';
const APP_VIBRATION_KEY = 'asir_app_vibration_v1';

function appVibrationEnabled() {
 try { return localStorage.getItem(APP_VIBRATION_KEY) !== 'off'; } catch (e) { return true; }
}

function appVibrate(pattern) {
 if (!IS_ANDROID_APP || !appVibrationEnabled()) return;
 try { AndroidBridge.vibrate(pattern); } catch (e) { /* no crítico */ }
}

// Importar un respaldo que llega desde Android (abrir/compartir un .json con la app)
function importBackupFromText(text) {
 try {
  const file = new File([text], 'respaldo.json', { type: 'application/json' });
  importUserProfileBackup({ target: { files: [file], value: '' } });
 } catch (e) {
  showToast('✕ No se pudo leer el respaldo recibido');
 }
}

// Copia automática: un archivo por usuario con actividad (Android rota y guarda los últimos días)
function apkAutoBackup() {
 if (!IS_ANDROID_APP) return;
 try {
  saveState();
  commitGoodState(true);
  Object.values(appStore.users || {}).forEach(acc => {
   if (!acc || !userHasActivity(acc)) return;
   const payload = { exportedAt: new Date().toISOString(), app: 'Nodo', automatic: true, userId: acc.id, userName: acc.userName, userAccount: acc };
   AndroidBridge.saveAutoBackup(fileSafeName(acc.id || acc.userName), JSON.stringify(payload));
  });
 } catch (e) { /* no crítico */ }
}

// Resumen del plan de hoy para la notificación diaria
function apkPlanSummary() {
 try {
  const up = getUserProfile();
  const cfg = getCurrentSubjectConfig();
  const plan = computeTodayPlan(computeModuleReview(), getSubjectGoal(null, up));
  if (!plan.length) return `${up.userName}: ¡todo al día en ${cfg.shortName}! Un simulacro rápido para mantenerlo 💪`;
  return `${up.userName} · Hoy toca: ` + plan.map(m => `${reviewModuleTag(m.module)} ${m.name}${m.fails ? ` (${m.fails} fallo${m.fails > 1 ? 's' : ''})` : ''}`).join(' y ');
 } catch (e) { return 'Repasa unos minutos tu plan de hoy en Nodo'; }
}

// Acciones lanzadas desde la notificación o los accesos directos del icono
function apkRunAction(action) {
 try {
  ['setup-modal', 'nav-modal', 'module-stats-modal', 'user-profile-modal', 'cheatsheet-modal', 'help-modal'].forEach(id => {
   const m = document.getElementById(id);
   if (m) { m.classList.add('hidden'); m.classList.remove('flex'); }
  });
  if (!document.getElementById('tour-card').classList.contains('hidden')) endInteractiveTour(true);
  if (action === 'plan') rvStartPlan();
  else if (action === 'fails') {
   if (getRecentFails(10).length) rvStartRecentFails(); else showToast('No tienes fallos pendientes 👏');
  } else if (action === 'exam50' || action === 'failsexam') {
   const failsExam = action === 'failsexam';
   if (failsExam && !getRecentFails(1).length) { showToast('No tienes fallos guardados para repasar 👏'); return; }
   openSetupModal();
   document.querySelector('input[name="setup-mode"][value="exam"]').checked = true;
   toggleExamOptionsUI();
   document.getElementById('setup-count').value = failsExam ? 'hist_wrong' : '50';
   toggleCustomRangeUI();
   if (!(parseInt(document.getElementById('setup-timer-mins').value, 10) > 0)) document.getElementById('setup-timer-mins').value = '60';
   const st = getState();
   if (st.mode === 'exam' && !st.examSubmitted) { showToast('Tienes un simulacro en curso: confírmalo en "Iniciar Sesión" si quieres empezar otro.'); return; }
   applySessionSetup();
   hideAppHome();
   showToast(failsExam ? '🎯 Simulacro de repaso de fallos iniciado' : '📝 Simulacro de 50 preguntas iniciado');
  }
 } catch (e) { console.warn('apkRunAction', e); }
}

// ---------------------------------------------------------------------------
// App: datos de versión y actualizaciones (los rellena Android)
// ---------------------------------------------------------------------------
let apkUpdateInfo = null;      // { status, version, notes, url, current }
let apkUpdateChecking = false;

function apkAppVersion() {
 try { return JSON.parse(AndroidBridge.getAppVersion()); } catch (e) { return { versionName: '?', versionCode: 0 }; }
}

function apkCheckUpdates(manual) {
 if (!IS_ANDROID_APP || apkUpdateChecking) return;
 apkUpdateChecking = true;
 if (manual) renderAppSettingsPanel();
 try { AndroidBridge.checkForUpdate(!!manual); } catch (e) { apkUpdateChecking = false; }
}

// Android llama a esta función con el resultado de la comprobación
function apkUpdateResult(info) {
 apkUpdateChecking = false;
 apkUpdateInfo = info || null;
 if (info && info.manual) {
  if (info.status === 'none') showToast(`✓ Tienes la última versión (${info.current})`);
  else if (info.status === 'error') showToast('✕ No se pudo comprobar: revisa la conexión a Internet');
  else if (info.status === 'unconfigured') showToast('⚠️ Las actualizaciones aún no están configuradas en esta versión');
 }
 renderAppHome();
 renderAppSettingsPanel();
}

function apkDownloadUpdate() {
 if (!apkUpdateInfo || apkUpdateInfo.status !== 'available' || !apkUpdateInfo.url) return;
 try {
  AndroidBridge.downloadUpdate(apkUpdateInfo.url, String(apkUpdateInfo.version || 'nueva'));
  showToast('⬇️ Descargando la versión nueva… Android te pedirá confirmar la actualización.', 6000);
 } catch (e) { showToast('✕ No se pudo iniciar la descarga'); }
}

function apkDismissUpdate() {
 if (!apkUpdateInfo) return;
 try { localStorage.setItem('asir_app_update_dismissed', String(apkUpdateInfo.version) + '|' + getTodayDateStr()); } catch (e) { /* sin espacio */ }
 renderAppHome();
}

// Notas de la versión (cuerpo de la Release de GitHub) en texto limpio: sin el bloque automático
// «## What's Changed» / «Full Changelog» ni símbolos Markdown (#, **, `, [texto](enlace)).
function apkCleanNotes(raw) {
 let t = String(raw || '').replace(/\r/g, '');
 // Quita los bloques automáticos de GitHub hasta el siguiente título o el final
 t = t.replace(/^#{1,6}\s*(What'?s Changed|New Contributors)[\s\S]*?(?=^#{1,6}\s|(?![\s\S]))/gim, '');
 t = t.replace(/^\s*\*{0,2}Full Changelog\*{0,2}:.*$/gim, '');
 t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^#{1,6}\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '• ').replace(/^\s*>\s?/gm, '')
  .replace(/(\*\*|__)(.*?)\1/g, '$2').replace(/`+([^`]*)`+/g, '$1').replace(/^\s*([-*_]\s*){3,}$/gm, '')
  .replace(/\n{3,}/g, '\n\n');
 return t.trim();
}

function apkUpdateBannerHtml(compact) {
 if (!apkUpdateInfo || apkUpdateInfo.status !== 'available') return '';
 let dismissed = '';
 try { dismissed = localStorage.getItem('asir_app_update_dismissed') || ''; } catch (e) { /* nada */ }
 if (!compact && dismissed === String(apkUpdateInfo.version) + '|' + getTodayDateStr()) return '';
 const notes = apkCleanNotes(apkUpdateInfo.notes);
 return `<div class="home-update">
  <div class="home-update-title">🆕 Hay una versión nueva: ${escapeHtml(apkUpdateInfo.version)} <span>(tienes la ${escapeHtml(apkUpdateInfo.current || '')})</span></div>
  ${notes ? `<div class="home-update-notes">${escapeHtml(notes.length > 400 ? notes.slice(0, 397) + '…' : notes)}</div>` : ''}
  <div class="home-update-actions">
   <button type="button" class="home-btn home-btn-primary" onclick="apkDownloadUpdate()">⬇️ Descargar e instalar</button>
   ${compact ? '' : '<button type="button" class="home-btn" onclick="apkDismissUpdate()">Más tarde</button>'}
  </div>
 </div>`;
}

// ---------------------------------------------------------------------------
// App: sección "Ajustes de la app" (ventana propia, fuera del perfil)
// ---------------------------------------------------------------------------
function toggleAppSettingsModal(show) {
 const m = document.getElementById('app-settings-modal');
 if (!m) return;
 if (!show) { m.classList.add('hidden'); m.classList.remove('flex'); return; }
 renderAppSettingsPanel();
 m.classList.remove('hidden');
 m.classList.add('flex');
}

function renderAppSettingsPanel() {
 const box = document.getElementById('app-settings-body');
 if (!box) return;
 let rem = { enabled: false, hour: 17, minute: 0 };
 if (IS_ANDROID_APP) {
  try { rem = JSON.parse(AndroidBridge.getReminder()); } catch (e) { /* valores por defecto */ }
 }
 const hh = String(rem.hour).padStart(2, '0'), mm = String(rem.minute).padStart(2, '0');
 const ver = IS_ANDROID_APP ? apkAppVersion() : null;
 const isDark = document.documentElement.classList.contains('dark');
 let updLine = 'Pulsa el botón para comprobarlo.';
 if (apkUpdateChecking) updLine = '⏳ Comprobando…';
 else if (apkUpdateInfo && apkUpdateInfo.status === 'none') updLine = '✓ Tienes la última versión.';
 else if (apkUpdateInfo && apkUpdateInfo.status === 'error') updLine = '✕ No se pudo comprobar (¿sin Internet?).';
 else if (apkUpdateInfo && apkUpdateInfo.status === 'unconfigured') updLine = '⚠️ Esta versión aún no tiene configurado de dónde descargar las actualizaciones.';
 box.innerHTML = `
  ${IS_ANDROID_APP ? `<section class="set-sec">
   <h4>🔔 Recordatorio diario</h4>
   <label class="set-row"><span>Avisarme cada día con mi plan de repaso<small>Notificación con los temas que te toca repasar.</small></span>
    <input type="checkbox" id="app-rem-enabled" ${rem.enabled ? 'checked' : ''} class="set-check"></label>
   <div class="set-row"><span>Hora del aviso</span>
    <input type="time" id="app-rem-time" value="${hh}:${mm}" class="set-input"></div>
  </section>` : ''}
  <section class="set-sec">
   <h4>🎛️ Experiencia</h4>
   ${IS_ANDROID_APP ? `<label class="set-row"><span>Vibrar al corregir<small>Corta si aciertas, doble si fallas.</small></span>
    <input type="checkbox" id="app-vibe-enabled" ${appVibrationEnabled() ? 'checked' : ''} class="set-check"></label>` : ''}
   <label class="set-row"><span>Ocultar asignaturas de prueba<small>Oculta ASO, CCNA1 y CyberOps de los selectores y deja solo tus paquetes .zip.</small></span>
    <input type="checkbox" id="app-hide-demo" ${nodoHideDemoOn() ? 'checked' : ''} class="set-check" onchange="nodoSetHideDemo(this.checked)"></label>
   <div class="set-row"><span>Idioma de las preguntas<small>Si la pregunta trae versión en inglés. El botón ES/EN solo cambia la pregunta que ves.</small></span>
    <span class="nodo-seg" role="group" aria-label="Idioma de las preguntas"><button type="button" class="${nodoQuestionLang() === 'es' ? 'is-on' : ''}" aria-pressed="${nodoQuestionLang() === 'es'}" onclick="nodoSetQuestionLang('es')">🇪🇸 Español</button><button type="button" class="${nodoQuestionLang() === 'en' ? 'is-on' : ''}" aria-pressed="${nodoQuestionLang() === 'en'}" onclick="nodoSetQuestionLang('en')">🇬🇧 English</button></span></div>
   <div class="set-row"><span>Tema de la app<small>${isDark ? 'Oscuro' : 'Claro'}</small></span>
    <span class="nodo-seg" role="group" aria-label="Tema de la app"><button type="button" class="${isDark ? '' : 'is-on'}" aria-pressed="${!isDark}" onclick="if (document.documentElement.classList.contains('dark')) { toggleTheme(); renderAppSettingsPanel(); renderAppHome(); }">${ni('sun')} Claro</button><button type="button" class="${isDark ? 'is-on' : ''}" aria-pressed="${isDark}" onclick="if (!document.documentElement.classList.contains('dark')) { toggleTheme(); renderAppSettingsPanel(); renderAppHome(); }">${ni('moon')} Oscuro</button></span></div>
   <div class="set-pal"><span>🎨 Paleta de colores<small>Cambia los colores de la app. El verde, el rojo y el ámbar siguen marcando aciertos, fallos y avisos.</small></span>
    <div class="pal-grid" role="radiogroup" aria-label="Paleta de colores">${NODO_PALETTES.map(p => `<button type="button" role="radio" aria-checked="${getPalette() === p.id}" class="pal-opt ${getPalette() === p.id ? 'is-on' : ''}" onclick="setPalette('${p.id}'); renderAppSettingsPanel();"><span class="pal-sw" style="background:linear-gradient(135deg, ${p.c[0]}, ${p.c[1]})"><i style="background:${p.c[2]}"></i></span>${p.name}<span class="pal-ck">✓</span></button>`).join('')}</div></div>
   <div class="set-row"><span>Tour de bienvenida<small>Repasa para qué sirve cada botón.</small></span>
    <button type="button" class="home-btn" onclick="toggleAppSettingsModal(false); startInteractiveTour(true);">▶️ Ver tour</button></div>
  </section>
  <section class="set-sec">
   <h4>💾 Copias de seguridad</h4>
   <p class="set-text">${IS_ANDROID_APP
    ? 'Cada vez que sales de la app se guarda una copia de cada usuario en <strong>Descargas/NodoByMGref/Copias automaticas</strong> (se conservan los últimos 7 días). Para pasar tu progreso a otro dispositivo usa <em>Perfil → Exportar Usuario (.json)</em>.'
    : 'Tu progreso se guarda en este navegador. Para hacer una copia o pasarlo a otro dispositivo exporta un <em>.json</em> aquí y, en el otro, impórtalo con <em>Importar .json</em>.'}</p>
   ${IS_ANDROID_APP ? `<div class="set-row"><span>Copia interna de seguridad<small>${escapeHtml(goodStateInfoLine())}</small></span></div>` : ''}
   <div class="set-row"><span>Exportar copia de ${escapeHtml(getUserProfile().userName)}</span>
    <button type="button" class="home-btn" onclick="exportUserProfileBackup()">⬇️ Exportar .json</button></div>
   <div class="set-row"><span>Importar copia de seguridad<small>Restaura el progreso desde un archivo .json exportado antes.</small></span>
    <label class="home-btn" style="cursor:pointer">⬆️ Importar .json<input type="file" accept=".json,application/json" class="hidden" onchange="toggleAppSettingsModal(false); importUserProfileBackup(event)"></label></div>
  </section>
  <section class="set-sec">
   <h4>📚 Mazos personalizados</h4>
   <p class="set-text">Importa un banco de preguntas propio en <em>.json</em>; se guarda en la app junto a las asignaturas por defecto.</p>
   <div class="set-row"><span>Importar mazo<small>Archivo .json con la estructura de la plantilla.</small></span>
    <label class="home-btn" style="cursor:pointer">⬆️ Importar mazo<input type="file" accept=".json,application/json" class="hidden" onchange="importDeckFile(event)"></label></div>
   <div class="set-row"><span>Plantilla de ejemplo<small>Descarga un .json con la estructura esperada.</small></span>
    <button type="button" class="home-btn" onclick="deckDownloadTemplate()">⬇️ Plantilla .json</button></div>
   <div class="set-row"><span>Importar paquete (.zip)<small>Asignatura completa: manifest.json, preguntas, imágenes (exhibits/) y apuntes (notes/). Funciona sin conexión.</small></span>
    <label class="home-btn" style="cursor:pointer">📦 Importar .zip<input type="file" accept=".zip,application/zip,application/x-zip-compressed" class="hidden" onchange="importSubjectPack(event)"></label></div>
   <p class="nodo-legal-note"><b>Derechos de autor:</b> no importes material de Cisco con derechos de autor (temarios, presentaciones, exámenes o preguntas oficiales). Usa solo tus propios apuntes.</p>
   <div class="set-row"><span>Historial de fallos<small>Respalda en JSON las preguntas falladas de esta asignatura.</small></span>
    <button type="button" class="home-btn" onclick="exportFailedToJson()">⬇️ Exportar fallos .json</button></div>
  </section>
  ${IS_ANDROID_APP ? `<section class="set-sec">
   <h4>🆕 Actualizaciones</h4>
   <div class="set-row"><span>Versión instalada<small>${escapeHtml(ver.versionName)} (${escapeHtml(String(ver.versionCode))}) · ${escapeHtml(updLine)}</small></span>
    <button type="button" class="home-btn" ${apkUpdateChecking ? 'disabled' : ''} onclick="apkCheckUpdates(true)">🔄 Buscar ahora</button></div>
   ${apkUpdateBannerHtml(true)}
  </section>` : ''}`;
 if (IS_ANDROID_APP) {
  const save = () => {
   const [h, m] = (document.getElementById('app-rem-time').value || '17:00').split(':').map(n => parseInt(n, 10) || 0);
   const en = document.getElementById('app-rem-enabled').checked;
   try {
    AndroidBridge.setReminder(en, h, m, apkPlanSummary());
    showToast(en ? `🔔 Recordatorio diario a las ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` : 'Recordatorio diario desactivado');
   } catch (e) { showToast('✕ No se pudo programar el recordatorio'); }
  };
  document.getElementById('app-rem-enabled').addEventListener('change', save);
  document.getElementById('app-rem-time').addEventListener('change', () => { if (document.getElementById('app-rem-enabled').checked) save(); });
  document.getElementById('app-vibe-enabled').addEventListener('change', e => {
   try { localStorage.setItem(APP_VIBRATION_KEY, e.target.checked ? 'on' : 'off'); } catch (err) { /* sin espacio */ }
   if (e.target.checked) appVibrate('40');
  });
 }
}

// En la app no hay teclado físico: se ocultan los atajos y sus menciones
const KBD_MENTION_RE = /\s*\((?:Atajo:?|atajo:?|Tecla|tecla|o la tecla)\s*[^)]*\)|\s\((?:H|T|N|G|L|M)\)(?=[\s,.:;]|$)/g;
function stripKeyboardMentionsInApp(root) {
 if (!IS_ANDROID_APP) return;
 const scope = root || document;
 scope.querySelectorAll('[title]').forEach(el => {
  const t = el.getAttribute('title');
  if (t && KBD_MENTION_RE.test(t)) { KBD_MENTION_RE.lastIndex = 0; el.setAttribute('title', t.replace(KBD_MENTION_RE, '')); }
  KBD_MENTION_RE.lastIndex = 0;
 });
 const walker = document.createTreeWalker(scope === document ? document.body : scope, NodeFilter.SHOW_TEXT);
 let n;
 while ((n = walker.nextNode())) {
  if (KBD_MENTION_RE.test(n.nodeValue)) { KBD_MENTION_RE.lastIndex = 0; n.nodeValue = n.nodeValue.replace(KBD_MENTION_RE, ''); }
  KBD_MENTION_RE.lastIndex = 0;
 }
}

if (IS_ANDROID_APP) {
 document.documentElement.classList.add('is-android-app');
 ['kbd-hints-bar', 'help-kbd-box'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
 TOUR_STEPS.forEach(s => { s.title = s.title.replace(KBD_MENTION_RE, ''); s.desc = s.desc.replace(KBD_MENTION_RE, ''); });
 stripKeyboardMentionsInApp(document);

 // Vibración al corregir
 const _baseCheckCurrentAnswerApp = checkCurrentAnswer;
 checkCurrentAnswer = function() {
  const st = getState();
  const qId = st.filteredIds[st.currentIndex];
  const wasChecked = !!st.checked[qId];
  _baseCheckCurrentAnswerApp();
  const q = getQuestionById(qId);
  if (!wasChecked && q && getState().checked[qId]) {
   const s = getQuestionStatus(q);
   appVibrate(s === 'correct' ? '35' : (s === 'partial' ? '35,90,35' : '60,80,60'));
  }
 };

 // Pantalla encendida durante un simulacro en curso + resumen del plan para la notificación
 let lastKeepOn = null;
 let lastPlanPush = 0;
 const _baseRenderAllApp = renderAll;
 renderAll = function() {
  _baseRenderAllApp();
  // Los títulos de algunos botones se regeneran al pintar la pregunta: limpiar sus menciones de atajos
  stripKeyboardMentionsInApp(document.getElementById('question-container'));
  try {
   const st = getState();
   const keepOn = st.mode === 'exam' && !st.examSubmitted;
   if (keepOn !== lastKeepOn) { lastKeepOn = keepOn; AndroidBridge.setKeepScreenOn(keepOn); }
   if (Date.now() - lastPlanPush > 60000) { lastPlanPush = Date.now(); AndroidBridge.updatePlanSummary(apkPlanSummary()); }
  } catch (e) { /* no crítico */ }
 };
}

// Al empezar cualquier sesión nueva (práctica, simulacro, plan, fallos…) se sale de Inicio (app y web)
let lastSessionStartSeen = null;
const _baseRenderAllApp2 = renderAll;
renderAll = function() {
 _baseRenderAllApp2();
 try {
  const st = getState();
  // Clave por usuario+asignatura: cambiar de asignatura/usuario desde Inicio no debe sacar de Inicio
  const seenKey = getUserProfile().id + '|' + getCurrentSubjectConfig().id + '|' + st.sessionStartedAt;
  const ctxKey = getUserProfile().id + '|' + getCurrentSubjectConfig().id + '|';
  if (lastSessionStartSeen !== null && lastSessionStartSeen.startsWith(ctxKey) && seenKey !== lastSessionStartSeen && isAppHomeOpen()) hideAppHome();
  lastSessionStartSeen = seenKey;
  if (isAppHomeOpen()) renderAppHome();
 } catch (e) { /* no crítico */ }
};
const _baseJumpToFilteredIndexApp = jumpToFilteredIndex;
jumpToFilteredIndex = function(idx) { hideAppHome(); _baseJumpToFilteredIndexApp(idx); };

// En la app el tour solo se ve si se pide (la pantalla de Inicio ya explica las opciones).
// En la web sale solo la primera vez que se entra (se marca como visto al empezar, aunque se cierre
// la página a medias) y arranca sobre Inicio: los primeros pasos (los que tienen `home` en TOUR_STEPS)
// explican la propia pantalla de Inicio; al pasar a los pasos que señalan botones de las preguntas,
// Inicio se cierra; al terminar se vuelve a Inicio, en la vista en que estaba.
let tourFromHome = false, tourPrevHomeView = 'subjects';
const _baseStartTourApp = startInteractiveTour;
startInteractiveTour = function(force) {
 if (!force) {
  if (IS_ANDROID_APP) return;
  try { if (localStorage.getItem(TOUR_STORAGE_KEY) === 'true') return; } catch (e) { /* sin almacenamiento */ }
  try { localStorage.setItem(TOUR_STORAGE_KEY, 'true'); } catch (e) { /* sin almacenamiento */ }
 }
 tourFromHome = isAppHomeOpen();
 tourPrevHomeView = appHomeView;
 _baseStartTourApp(true);
};
const _baseRenderTourStepApp = renderTourStep;
renderTourStep = function() {
 const step = TOUR_STEPS[currentTourStep];
 if (step && step.home) {
  // Paso de Inicio: se muestra la vista que toca (lista de asignaturas o Inicio de la asignatura)
  if (!isAppHomeOpen() || appHomeView !== step.home) { appHomeView = step.home; appHomePicker = null; showAppHome(); }
 } else if (isAppHomeOpen()) {
  hideAppHome();
 }
 _baseRenderTourStepApp();
};
const _baseEndTourApp = endInteractiveTour;
endInteractiveTour = function(markSeen = true) {
 _baseEndTourApp(markSeen);
 if (tourFromHome) { tourFromHome = false; appHomeView = tourPrevHomeView; showAppHome(); }
};

// ---------------------------------------------------------------------------
// App y web: pantalla de INICIO (lo primero que se ve al abrir el simulador)
// ---------------------------------------------------------------------------
function isAppHomeOpen() {
 const h = document.getElementById('app-home');
 return !!(h && !h.classList.contains('hidden'));
}

function showAppHome() {
 const h = document.getElementById('app-home');
 if (!h) return;
 closeAllHeaderDropdowns();
 renderAppHome();
 h.classList.remove('hidden');
 h.scrollTop = 0;
 if (IS_ANDROID_APP) {
  try { AndroidBridge.setKeepScreenOn(false); } catch (e) { /* no crítico */ }
 }
}

function hideAppHome() {
 const h = document.getElementById('app-home');
 if (h) h.classList.add('hidden');
 window.scrollTo(0, 0);}

function appHomeGo(action) {
 const st = getState();
 if (action === 'continue' || action === 'questions') { hideAppHome(); renderAll(); return; }
 if (action === 'practice' || action === 'exam') {
  openSetupModal();
  const r = document.querySelector(`input[name="setup-mode"][value="${action === 'exam' ? 'exam' : 'practice'}"]`);
  if (r) { r.checked = true; toggleExamOptionsUI(); }
  if (action === 'exam') { document.getElementById('setup-count').value = '50'; toggleCustomRangeUI(); }
  return;
 }
 if (action === 'quickexam') {
  openSetupModal();
  const r = document.querySelector('input[name="setup-mode"][value="exam"]');
  if (r) { r.checked = true; toggleExamOptionsUI(); }
  const cnt = document.getElementById('setup-count');
  if (cnt) { cnt.value = '25'; toggleCustomRangeUI(); }
  const tm = document.getElementById('setup-timer-mins');
  if (tm && !(parseInt(tm.value, 10) > 0)) tm.value = '30';
  if (st.mode === 'exam' && !st.examSubmitted) {
   showToast('Tienes un simulacro en curso: confírmalo en "Iniciar Sesión" si quieres empezar otro.');
   return;
  }
  applySessionSetup();
  hideAppHome();
  showToast('⚡ Simulacro rápido de 25 preguntas iniciado');
  return;
 }
 if (action === 'plan') { rvStartPlan(); return; }
 if (action === 'fails') { if (getRecentFails(10).length) rvStartRecentFails(); else showToast('No tienes fallos pendientes 👏'); return; }
 if (action === 'progress') { toggleUserProfileModal(true); return; }
 if (action === 'topics') { toggleModuleStatsModal(true); return; }
 if (action === 'cheats') { toggleCheatSheetModal(true); return; }
 if (action === 'glossary') { openGlossary(); return; }
 if (action === 'notes') { toggleNotesModal(true); return; }
 if (action === 'builder') { toggleSubjectBuilder(true); return; }
 if (action === 'settings') { toggleAppSettingsModal(true); return; }
 if (action === 'planner') { togglePlannerModal(true); return; }
 if (action === 'help') { toggleHelpModal(true); return; }
 // Selector propio dentro de Inicio (el desplegable de la cabecera queda tapado por Inicio
 // y además se cerraba al instante con el mismo toque)
 if (action === 'subject' || action === 'user') {
  appHomePicker = appHomePicker === action ? null : action;
  renderAppHome();
  return;
 }
}
