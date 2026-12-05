// ---------------------------------------------------------------------------
// Primera pantalla: selector de asignaturas con el progreso de cada una.
// Inicio tiene dos vistas en el mismo contenedor (#app-home):
//   'subjects' → todas tus asignaturas · 'subject' → Inicio de la asignatura abierta
// ---------------------------------------------------------------------------
let appHomeView = 'subjects';

function showSubjectsHome() {
 appHomeView = 'subjects';
 appHomePicker = null;
 showAppHome();
}

function openSubjectHome(sid) {
 if (!SUBJECTS_DB[sid]) return;
 appHomeView = 'subject';
 appHomePicker = null;
 if (sid !== getCurrentSubjectConfig().id) switchSubject(sid);
 showAppHome();
}

function subjectsHomeCardHtml(s, up, cur, goal) {
 const sum = computeUserSubjectSummary(up.id, s.id);
 const u = appStore.users[up.id] || {};
 const sp = u.subjects && u.subjects[s.id];
 const seen = sp && sp.questionStats ? (s.questions || []).filter(q => { const x = sp.questionStats[q.id]; return x && x.attempts > 0; }).length : 0;
 const pct = Math.max(0, Math.min(100, Number(sum.pct) || 0));
 const sid = safeAttrId(s.id);
 const desc = s.custom ? `${s.maxAllModule} módulos · creada desde tus apuntes` : (s.demoNote || s.fullName || '');
 return `<div class="sh-card ${s.id === cur ? 'is-on' : ''}" role="button" tabindex="0" onclick="openSubjectHome('${sid}')" onkeydown="if (event.key === 'Enter') openSubjectHome('${sid}')">
  <div class="sh-top">
   <span class="sh-ic">${niSubj(s.icon || '📘')}</span>
   <span class="sh-name"><b>${escapeHtml(s.shortName)}</b><small>${escapeHtml(desc)}</small></span>
  </div>
  ${(s.id === cur || s.custom || s.demo) ? `<div class="sh-tags">${s.demo ? '<span class="sh-tag is-demo">De prueba</span>' : ''}${s.demo === 'cert' ? '<span class="sh-tag is-demo">Certificación Cisco</span>' : ''}${s.id === cur ? '<span class="sh-tag is-on">Última abierta</span>' : ''}${s.custom ? '<span class="sh-tag is-own">Tus apuntes</span>' : ''}</div>` : ''}
  <div class="sh-bar" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100" aria-label="Acierto en ${escapeHtml(s.shortName)}"><span class="${seen && pct >= goal ? 'is-ok' : ''}" style="width:${seen ? pct : 0}%"></span></div>
  <div class="sh-stats">
   <span title="Acierto de todos tus intentos"><b>${seen ? formatPctEs(sum.pct) : '—'}</b>acierto</span>
   <span><b>${sum.mastered}/${sum.total}</b>dominadas</span>
   <span><b>${seen}/${s.questions.length}</b>vistas</span>
  </div>
  <div class="sh-foot">
   <span class="sh-go">${seen ? 'Continuar →' : 'Empezar →'}</span>
   ${s.custom ? `<span class="sh-own-btns"><button type="button" class="sh-del" onclick="event.stopPropagation(); openSubjectEditor('${sid}')" aria-label="Editar ${escapeHtml(s.shortName)}">✏️ Editar</button><button type="button" class="sh-del" onclick="event.stopPropagation(); sbDeleteSubject('${sid}')" aria-label="Eliminar ${escapeHtml(s.shortName)}">🗑️ Eliminar</button></span>` : ''}
  </div>
 </div>`;
}

function renderSubjectsHome() {
 const box = document.getElementById('app-home-body');
 if (!box) return;
 const up = getUserProfile();
 const cur = getCurrentSubjectConfig().id;
 const goal = Math.max(10, Math.min(100, Number(up.targetScore) || 75));
 const hour = new Date().getHours();
 const hello = hour < 13 ? 'Buenos días' : (hour < 21 ? 'Buenas tardes' : 'Buenas noches');
 const subjects = nodoVisibleSubjects();
 const isDarkNow = document.documentElement.classList.contains('dark');
 box.innerHTML = `
  <div class="sh-wrap">
  <div class="home-top">
   <div class="home-brand">Nodo<span>.</span></div>
   <span class="home-hero-btns"><button type="button" class="home-theme-sw ${isDarkNow ? 'is-dark' : ''}" onclick="toggleTheme(); renderAppHome();" aria-label="${isDarkNow ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}" title="Modo claro / oscuro"><span class="tsw-o tsw-sun">${ni('sun')}</span><span class="tsw-o tsw-moon">${ni('moon')}</span></button><button type="button" class="home-gear" onclick="appHomeGo('settings')" aria-label="${IS_ANDROID_APP ? 'Ajustes de la app' : 'Ajustes'}">${ni('gear')}</button></span>
  </div>
  <div class="sh-center">
  <div class="home-hero sh-hero">
   <div class="home-hello">${hello}, ${escapeHtml(up.userName)}</div>
   <div class="sh-sub">¿Qué quieres estudiar hoy?</div>
   <div class="home-chips">
    <button type="button" class="home-chip ${appHomePicker === 'user' ? 'is-open' : ''}" onclick="appHomeGo('user')" aria-expanded="${appHomePicker === 'user'}">${ni('user')} ${escapeHtml(up.userName)} · Cambiar usuario ${appHomePicker === 'user' ? '▴' : '▾'}</button>
   </div>
   ${appHomePicker === 'user' ? appHomePickerHtml() : ''}
  </div>
  ${typeof apkUpdateBannerHtml === 'function' ? apkUpdateBannerHtml(false) : ''}
  <div class="home-sec-label">Tus asignaturas</div>
  ${nodoHiddenDemoNoteHtml()}
  ${subjects.some(s => s.demo) ? `<p class="sh-demo-note">Las asignaturas marcadas como <b>de prueba</b> vienen con la app para que veas cómo queda una asignatura completa. Administración de Sistemas Operativos es una asignatura básica; CCNA1 y CyberOps Associate sirven para preparar certificaciones de Cisco. No importes material de Cisco con derechos de autor: usa solo tus propios apuntes.</p>` : ''}
  <div class="sh-grid">
   ${subjects.map(s => subjectsHomeCardHtml(s, up, cur, goal)).join('')}
   <button type="button" class="sh-card sh-new" onclick="toggleSubjectBuilder(true)">
    <span class="sh-top"><span class="sh-ic">${ni('plus')}</span><span class="sh-name"><b>Nueva asignatura</b><small>Sube tus apuntes en .docx o .pdf y Nodo crea los módulos y las preguntas</small></span></span>
   </button>
  </div>
  <div class="home-foot-actions sh-foot-actions">
   <button type="button" class="home-foot-btn" onclick="appHomeGo('settings')">${ni('gear')} ${IS_ANDROID_APP ? 'Ajustes de la app' : 'Ajustes'}</button>
   <button type="button" class="home-foot-btn" onclick="appHomeGo('help')">${ni('help')} Ayuda</button>
  </div>
  <div class="home-copy">Nodo · © 2026 Marta Gregoris · Todos los derechos reservados</div>
  </div>
  </div>`;
}

(function initSubjectsHome() {
 const baseRender = renderAppHome;
 renderAppHome = function () {
  if (appHomeView === 'subjects') return renderSubjectsHome();
  return baseRender.apply(this, arguments);
 };
 // Al salir de Inicio para estudiar, la próxima vez que se vuelva a Inicio se ve el de la asignatura
 const baseHide = hideAppHome;
 hideAppHome = function () { appHomeView = 'subject'; return baseHide.apply(this, arguments); };
})();
