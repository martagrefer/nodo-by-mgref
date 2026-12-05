// ============================================================================
// DATOS: bancos de preguntas (data/*.json)
// Se leen con XMLHttpRequest síncrono: funciona en file:///android_asset/ (WebView
// con allowFileAccessFromFileURLs) y por HTTP, sin depender de fetch().
// ============================================================================
function nodoLoadJSON(path) {
 const x = new XMLHttpRequest();
 x.open('GET', path, false);
 x.send(null);
 if (!x.responseText || (x.status !== 0 && x.status !== 200)) throw new Error('No se pudo cargar ' + path);
 return JSON.parse(x.responseText);
}
const SUBJECTS_DB = {};
["aso", "redes", "sad"].forEach(function (id) { SUBJECTS_DB[id] = nodoLoadJSON('data/' + id + '.json'); });
// Asignaturas integradas y alias de ids antiguos (copias de progreso/paquetes que usan otro nombre)
const NODO_BASE_SUBJECTS = ["aso", "redes", "sad"];
const NODO_SUBJECT_ALIASES = { cyberops_es: 'sad', cyberops: 'sad' };
function nodoCanonSid(sid) { return Object.prototype.hasOwnProperty.call(NODO_SUBJECT_ALIASES, sid) ? NODO_SUBJECT_ALIASES[sid] : sid; }

// Los paquetes .zip nunca usan los ids base: un manifest con id base se importa con su propio id *_privado.
const NODO_PACK_PRIVATE_IDS = { aso: 'aso_privado', redes: 'redes_privado', sad: 'cyberops_privado' };
function nodoPackIdFor(rawSid) { const c = nodoCanonSid(rawSid); return Object.prototype.hasOwnProperty.call(NODO_PACK_PRIVATE_IDS, c) ? NODO_PACK_PRIVATE_IDS[c] : rawSid; }
// Clave de progreso antigua (aso, cyberops_es, redes) -> paquete importado equivalente si existe
function nodoLinkProgressSid(sid) {
 const c = nodoCanonSid(sid);
 const p = Object.prototype.hasOwnProperty.call(NODO_PACK_PRIVATE_IDS, c) ? NODO_PACK_PRIVATE_IDS[c] : null;
 return p && SUBJECTS_DB[p] && SUBJECTS_DB[p].pack ? p : c;
}

// Interruptor «Ocultar asignaturas de prueba» (desactivado por defecto): oculta las 3 integradas
// (aso, cyberops_es -> sad, redes) de los selectores; los paquetes .zip y las propias se siguen viendo.
const NODO_HIDE_DEMO_KEY = 'nodo_hide_demo_v1';
function nodoHideDemoOn() { try { return localStorage.getItem(NODO_HIDE_DEMO_KEY) === 'on'; } catch (e) { return false; } }
function nodoIsDemoSubject(s) { return !!s && NODO_BASE_SUBJECTS.includes(s.id) && !s.pack && !s.custom; }
function nodoVisibleSubjects() {
 const all = Object.values(SUBJECTS_DB);
 return nodoHideDemoOn() ? all.filter(s => !nodoIsDemoSubject(s)) : all;
}
function nodoHiddenDemoNoteHtml() {
 if (!nodoHideDemoOn() || nodoVisibleSubjects().length) return '';
 return '<div class="sh-demo-note" style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap"><span>Las asignaturas de prueba están ocultas y todavía no has importado ningún paquete .zip.</span><button type="button" class="home-btn" onclick="nodoSetHideDemo(false)">Mostrar asignaturas de prueba</button></div>';
}
function nodoSetHideDemo(on) {
 try { localStorage.setItem(NODO_HIDE_DEMO_KEY, on ? 'on' : 'off'); } catch (e) { /* sin espacio */ }
 try {
  const vis = nodoVisibleSubjects();
  const cur = typeof getCurrentSubjectConfig === 'function' ? getCurrentSubjectConfig() : null;
  if (on && cur && !vis.some(s => s.id === cur.id) && vis.length && typeof switchSubject === 'function') switchSubject(vis[0].id);
  if (typeof renderCustomHeaderDropdowns === 'function') renderCustomHeaderDropdowns();
  if (typeof sbSyncSelects === 'function') sbSyncSelects();
  if (typeof renderAppHome === 'function') renderAppHome();
  if (typeof renderAppSettingsPanel === 'function') renderAppSettingsPanel();
 } catch (e) { /* la UI se refresca en la próxima vista */ }
}

// Asignaturas creadas desde tus apuntes (guardadas en este dispositivo)
(function () { try { const cs = JSON.parse(localStorage.getItem('nodo_custom_subjects_v1') || '{}'); Object.keys(cs || {}).forEach(k => { const v = cs[k]; if (!SUBJECTS_DB[k] && v && v.custom && Array.isArray(v.questions) && v.questions.length) SUBJECTS_DB[k] = v; }); } catch (e) { /* almacenamiento no disponible */ } })();

// ============================================================================
// DIAGRAMAS SVG INTEGRADOS PARA PREGUNTAS CON EXHIBIT
// ============================================================================
// v12.4: por qué NO es correcta cada opción incorrecta (clave = índice de opción; en Emparejar 'c' + índice de choice)
const WRONG_WHY = nodoLoadJSON('data/wrong_why.json');

const EXHIBITS = {};
