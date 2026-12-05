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

// Asignaturas creadas desde tus apuntes (guardadas en este dispositivo)
(function () { try { const cs = JSON.parse(localStorage.getItem('nodo_custom_subjects_v1') || '{}'); Object.keys(cs || {}).forEach(k => { const v = cs[k]; if (!SUBJECTS_DB[k] && v && v.custom && Array.isArray(v.questions) && v.questions.length) SUBJECTS_DB[k] = v; }); } catch (e) { /* almacenamiento no disponible */ } })();

// ============================================================================
// DIAGRAMAS SVG INTEGRADOS PARA PREGUNTAS CON EXHIBIT
// ============================================================================
// v12.4: por qué NO es correcta cada opción incorrecta (clave = índice de opción; en Emparejar 'c' + índice de choice)
const WRONG_WHY = nodoLoadJSON('data/wrong_why.json');

const EXHIBITS = {};
