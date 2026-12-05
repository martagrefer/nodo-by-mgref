// ============================================================================
// NUEVA ASIGNATURA DESDE TUS APUNTES
// Lee uno o varios .docx, saca los módulos de sus títulos, guarda los apuntes
// ordenados y genera preguntas tipo test sin conexión a partir de:
//  · definiciones «Concepto: explicación» y «El X es un/una …»
//  · siglas «ABC (Algo Bonito Completo)»
// La asignatura se guarda en este dispositivo (localStorage).
// ============================================================================
const SB_STORE_KEY = 'nodo_custom_subjects_v1';
const SB_ICONS = ['📘', '📗', '📕', '📙', '📓', '📚', '📝', '🎓', '💻', '🖥️', '⌨️', '🖱️', '💾', '💿', '🗄️', '🗃️', '🧮', '🔌', '🔋', '🤖', '🧑‍💻', '👾', '🐧', '🪟', '🍎', '🐍', '☕', '🌐', '📡', '🛰️', '📶', '🔗', '☁️', '🔐', '🔑', '🛡️', '🕵️', '🚨', '🔧', '🛠️', '⚙️', '🔩', '🧩', '🏗️', '📊', '📈', '📉', '📋', '🗂️', '📁', '🧾', '💼', '💶', '🏢', '⚖️', '🌍', '🗺️', '🏛️', '🗣️', '🇬🇧', '🇪🇸', '🇫🇷', '🇩🇪', '✍️', '📖', '🔢', '📐', '📏', '➗', '🧪', '⚗️', '🔬', '🧬', '⚛️', '🧲', '💡', '🧠', '🩺', '🌱', '🎨', '🎵', '🎬', '📷', '🏃', '⚽', '🍳', '⭐', '🚀', '🎯', '🔥'];
let sbDraft = null;   // { name, icon, saveNotes, analysis, files }
let sbBusy = false;

function sbLoadAll() {
 try { const o = JSON.parse(localStorage.getItem(SB_STORE_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; }
 catch (e) { return {}; }
}
function sbIsCustom(sid) { return !!(SUBJECTS_DB[sid] && SUBJECTS_DB[sid].custom); }

// ---------- utilidades de texto ----------
const SB_GENERIC = new Set(('ejemplo|ejemplos|uso|usos|tipo|tipos|funcion|funciones|caracteristicas|caracteristica|nota|notas|importante|ojo|curiosidad|' +
 'ventaja|ventajas|desventaja|desventajas|problema|conexion|ubicacion|conecta|tecnologia|origen|compatibilidad|version|versiones|' +
 'formato|formatos|formula|regla|reglas|resumen|definicion|revolucion|refresco|dato clave|etiquetado|presion|analogia|objetivo|' +
 'cuidado|recuerda|consejo|consejos|conclusion|idea clave|clave|pros|contras|nivel|niveles|requisitos|pasos|paso|solucion|causa|causas|' +
 'consecuencia|consecuencias|proceso|procedimiento|descripcion|explicacion|detalle|detalles|nombre|fecha|autor|fuente|fuentes|observacion|' +
 'herramientas clave|tipos de pruebas|regla de oro|uso tipico|aplicacion|aplicaciones|ejemplo estrella|mision|truco|el truco|nota de tecnico|' +
 'la formula del rendimiento|formula del rendimiento|el secreto|secreto|cuidado|atencion|aviso|en resumen|por que').split('|').map(w => w.replace(/^(?:el|la|los|las) /, '')));

function sbNorm(s) {
 return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ+#./ -]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function sbStripLead(t) {
 return String(t || '')
  .replace(/^[\s•●▪–—\-*·>]+/, '')
  .replace(/^(?:[←-⯿☀-➿️‍⃣]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])+\s*/, '')
  .trim();
}
function sbStripNum(t) {
 return sbStripLead(t)
  .replace(/^(?:bloque|tema|unidad(?:\s+did[áa]ctica)?|ud|m[óo]dulo|cap[íi]tulo|parte|lecci[óo]n|pesta[ñn]a)\s*:?\s*(?=\d|[IVX]{1,5}\b)/i, '')
  .replace(/^(?:\d{1,3}(?:\.\d{1,3})*|[A-Za-z])\s*[.:)\-–](?:\s+|$)/, '')
  .replace(/^(?:[IVX]{1,5})\s*[.:)\-–]\s+/, '')
  .trim();
}
// Cómo escribe el texto cada palabra: siglas (CPU, NVMe) y nombres propios (Neumann).
// Solo cuenta si esa palabra casi nunca aparece en minúsculas (así «PLACA» enfatizada no cuenta).
let sbCaseForm = {};
let sbLowWords = new Set();
function sbLearnCase(texts) {
 const forms = {}, low = {};
 texts.forEach(t => {
  const letters = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (!letters || letters.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '').length / letters.length > 0.5) return; // texto todo en mayúsculas: no enseña nada
  t.split(/(?<=[.:;!?¿¡(])\s+/).forEach(seg => {
   (seg.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/g) || []).forEach((w, i) => {
    const k = w.toLowerCase();
    if (w === k) { low[k] = (low[k] || 0) + 1; return; }
    if (i === 0 && /^[A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]+$/.test(w)) return; // inicio de frase
    forms[k] = forms[k] || {};
    forms[k][w] = (forms[k][w] || 0) + 1;
   });
  });
 });
 sbCaseForm = {};
 sbLowWords = new Set(Object.keys(low));
 Object.keys(forms).forEach(k => {
  const [best, n] = Object.entries(forms[k]).sort((a, b) => b[1] - a[1])[0];
  const isAcr = /[A-ZÁÉÍÓÚÜÑ].*[A-ZÁÉÍÓÚÜÑ0-9]/.test(best) && best.length <= 8;
  if ((low[k] || 0) === 0 && (isAcr || n >= 2) || n > 3 * (low[k] || 0) && n >= 3) sbCaseForm[k] = best;
 });
}
function sbNiceCase(text) {
 text = String(text || '').replace(/[\s.:;,]+$/, '').trim();
 const letters = text.replace(/\([^)]*\)/g, ' ').replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
 const ups = letters.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '').length;
 if (!letters.length || ups / letters.length < 0.7) return text;
 const SMALL = new Set(['de', 'la', 'el', 'y', 'en', 'los', 'las', 'del', 'con', 'por', 'sin', 'un', 'una', 'al', 'lo', 'su', 'no', 'si', 'vs', 'o', 'a', 'e', 'que', 'es', 'tu', 'mi']);
 const out = text.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/g, w => {
  if (w !== w.toUpperCase() || !/[A-ZÁÉÍÓÚÜÑ]/.test(w)) return w; // ya viene con mayúsculas y minúsculas
  const k = w.toLowerCase();
  if (sbCaseForm[k]) return sbCaseForm[k];
  if (w.length <= 3 && !SMALL.has(k) && !sbLowWords.has(k)) return w; // sigla corta (PSU, ADC…)
  return k;
 });
 return out.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/, c => c.toUpperCase());
}
function sbShort(text, max = 170) {
 let t = String(text || '').trim();
 const parts = t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡(])/);
 let s = parts[0];
 if (s.length < 45 && parts[1]) s += ' ' + parts[1];
 if (s.length > max) { s = s.slice(0, max); s = s.slice(0, Math.max(s.lastIndexOf(' '), max - 25)) + '…'; }
 return s;
}
function sbEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function sbMask(desc, term) {
 const pieces = new Set();
 const core = term.replace(/\([^)]*\)/g, ' ').trim();
 if (core.length >= 3) pieces.add(core);
 (term.match(/\(([^)]+)\)/g) || []).forEach(p => { const v = p.slice(1, -1).trim(); if (v.length >= 3) pieces.add(v); });
 let out = desc;
 [...pieces].sort((a, b) => b.length - a.length).forEach(p => { out = out.replace(new RegExp(`(^|[^\\wÁÉÍÓÚÑáéíóúñ])${sbEsc(p)}(?=$|[^\\wÁÉÍÓÚÑáéíóúñ])`, 'gi'), '$1____'); });
 return out;
}
function sbShuffle(a) { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }

// Elementos de texto (párrafos y viñetas con su nivel) de una lista de bloques
function sbItems(blocks) {
 const items = [];
 let topic = '';
 const box = document.createElement('div');
 blocks.forEach(b => {
  if (b.heading) { items.push({ heading: b.heading, text: b.text }); return; }
  box.innerHTML = b.html;
  const lis = box.querySelectorAll('li');
  if (lis.length) {
   lis.forEach(li => {
    const m = (li.className || '').match(/nt-l(\d)/);
    items.push({ text: li.textContent.replace(/\s+/g, ' ').trim(), level: m ? parseInt(m[1], 10) : 0, li: true });
   });
  } else if (!box.querySelector('table')) {
   const t = box.textContent.replace(/\s+/g, ' ').trim();
   if (t) items.push({ text: t, level: -1, li: false });
  }
 });
 return items.filter(i => i.heading || i.text);
}

// ¿El texto parece cortado a mitad de frase? (acaba en «de», «que», «dos»… sin punto)
const SB_CUT_END = /(?:^|\s)(?:a|al|con|de|del|e|el|en|entre|la|las|lo|los|o|para|por|que|se|si|sin|sobre|su|sus|u|un|una|y|dos|tres|cuatro|como|cuando|donde|es|son|ser|esta|este|estos|estas)$/i;
function sbLooksCut(text) {
 const t = String(text || '').replace(/\s+/g, ' ').trim();
 if (t.split(' ').length < 4 || /[.!?;:»")\]…]$/.test(t)) return false;
 return SB_CUT_END.test(t);
}
function sbQuestionLooksCut(q) {
 return !!q && (q.opts || []).some(sbLooksCut) || sbLooksCut(String((q && q.exp) || '').split('\n')[0]);
}

// ---------- análisis de los documentos ----------
function sbSplitFile(file) {
 const { blocks, name } = file;
 const heads = blocks.filter(b => b.heading && !b.title);
 const counts = {};
 heads.forEach(h => { counts[h.heading] = (counts[h.heading] || 0) + 1; });
 const L = [1, 2, 3, 4].find(l => counts[l] >= 2 && counts[l] <= 60) || null;
 const baseName = name.replace(/\.(docx|pdf)$/i, '').replace(/[_]+/g, ' ').trim();
 if (!L) return { modules: [{ name: sbNiceCase(sbStripNum(baseName) || baseName), unit: '', blocks }], intro: [] };
 const modules = [];
 const intro = [];
 let unit = '';
 let cur = null;
 blocks.forEach(b => {
  if (b.heading && (b.title || b.heading < L)) {
   cur = null;
   unit = sbNiceCase(sbStripNum(b.text) || b.text);
   intro.push(b);
   return;
  }
  if (b.heading === L) {
   cur = { name: sbNiceCase(sbStripNum(b.text) || b.text), unit, blocks: [b] };
   modules.push(cur);
   return;
  }
  if (cur) cur.blocks.push(b); else intro.push(b);
 });
 return { modules: modules.filter(m => m.blocks.some(b => !b.heading)), intro };
}

function sbExtractDefs(items, modNum) {
 const defs = [];
 let topic = '';
 const used = new Set();
 const DEF_RE = /^(.{2,80}?)\s*:\s+(.{20,})$/;
 const ES_RE = /^(?:(?:El|La|Los|Las|Un|Una)\s+)?([A-ZÁÉÍÓÚÑ0-9][^,.;:]{1,60}?)\s+(?:es|son)\s+((?:un|una|el|la|los|las|unos|unas)\s+.{20,})$/;
 for (let i = 0; i < items.length; i++) {
  const it = items[i];
  if (it.heading) { topic = sbNiceCase(sbStripNum(it.text) || it.text); continue; }
  if (used.has(i)) continue;
  const text = sbStripLead(it.text);
  let term = null, desc = null;
  // «Concepto:» sin explicación y con explicación en las líneas siguientes (sub-viñetas o el párrafo siguiente)
  if (/^[^:]{2,70}:$/.test(text)) {
   const kids = [];
   for (let j = i + 1; j < items.length; j++) {
    const n = items[j];
    if (n.heading) break;
    const deeper = it.li ? (n.li && n.level > it.level) : (j === i + 1 && !/:$/.test(n.text) && !/^[^:]{2,80}:\s+\S/.test(sbStripLead(n.text)));
    if (!deeper) break;
    kids.push(j);
    if (!it.li) break;
   }
   const kidDefs = kids.filter(j => /^[^:]{2,80}:\s+\S/.test(sbStripLead(items[j].text))).length;
   if (kids.length && !(kids.length >= 2 && kidDefs >= kids.length / 2)) {
    term = text.slice(0, -1);
    desc = kids.map(j => sbStripLead(items[j].text)).join(' · ');
    kids.forEach(j => used.add(j));
   }
  }
  if (!term) {
   const m = text.match(DEF_RE);
   if (m && !/https?$/i.test(m[1])) { term = m[1]; desc = m[2]; }
  }
  if (!term && !it.li) {
   const m = text.match(ES_RE);
   if (m) { term = m[1]; desc = m[2].charAt(0).toUpperCase() + m[2].slice(1); }
  }
  if (!term) continue;
  term = sbStripNum(term).replace(/\s+/g, ' ').trim();
  desc = desc.replace(/\s+/g, ' ').trim();
  const nt = sbNorm(term.replace(/\([^)]*\)/g, ''));
  const words = term.split(/\s+/).length;
  if (!nt || nt.length < 2 || words > 9 || /\?$/.test(term) || !/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(term)) continue;
  const ntBare = nt.replace(/^(?:el|la|los|las|un|una) /, '');
  if (SB_GENERIC.has(nt) || SB_GENERIC.has(ntBare) || SB_GENERIC.has(sbNorm(term).replace(/^(?:el|la|los|las|un|una) /, ''))) continue;
  if (/\((?:evoluci[oó]n|cables|resumen|historia)\)$/i.test(term)) continue;
  if ((term.match(/\(/g) || []).length !== (term.match(/\)/g) || []).length) continue; // frase cortada
  if (/^(en|para|por|con|si|cuando|como|seg[uú]n|aunque|pero|porque|es|son|esto|esta|este|eso|aqu[ií]|as[ií]|antes|despu[eé]s|ahora|tambi[eé]n|adem[aá]s)\b/i.test(term)) continue;
  if (/\s(es|son|era|eran|tiene|tienen)\s/i.test(` ${term} `)) continue;
  if (words <= 3 && /^(tipos?|ejemplos?|usos?|caracteristicas?|ventajas?|desventajas?|funcion(es)?|partes|niveles|pasos|herramientas)\b/.test(nt)) continue;
  if (words <= 7 && /^(?:principales\s+)?(tipos|ventajas|desventajas|inconvenientes|elementos|partes|clases|niveles|pasos|fases)\s+(de|del|que)\b/.test(nt)) continue;
  if (desc.length < 25 || desc.split(/\s+/).length < 4) continue;
  defs.push({ term, desc, norm: nt, module: modNum, topic });
 }
 return defs;
}

function sbExtractAcronyms(text, modNum, out) {
 const SKIP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'of', 'the', 'and', 'for', 'a', 'en', 'para', 'por', 'o', 'to']);
 const add = (acr, exp) => {
  exp = exp.replace(/\s+/g, ' ').trim();
  if (out.some(a => a.acr === acr)) return;
  out.push({ acr, exp, module: modNum });
 };
 // ABC (Algo Bonito Completo)
 const re1 = /(?:^|[^\wÁÉÍÓÚÑ])([A-Z][A-Za-z0-9\/\-&+]{1,9})\s*\(([^()]{6,70})\)/g;
 let m;
 while ((m = re1.exec(text))) {
  const acr = m[1], exp = m[2].trim();
  const ups = acr.replace(/[^A-Z]/g, '').length;
  if (ups < 2 || ups / acr.replace(/[^A-Za-z]/g, '').length < 0.6) continue;
  const ws = exp.split(/\s+/).filter(w => !SKIP.has(w.toLowerCase()));
  const L2 = acr.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 2);
  if (ws.length < 2 || ws.slice(0, 2).map(w => (w[0] || '').toUpperCase()).join('') !== L2) continue;
  if (/[$=\\]/.test(exp)) continue;
  if (/\d/.test(exp) && !/[A-Za-z]{3}/.test(exp)) continue;
  add(acr, exp);
 }
 // Algo Bonito Completo (ABC)
 const re2 = /\(([A-Z][A-Z0-9]{1,6})\)/g;
 while ((m = re2.exec(text))) {
  const acr = m[1];
  const before = text.slice(Math.max(0, m.index - 90), m.index).trim().split(/\s+/);
  const letters = acr.replace(/[0-9]/g, '');
  const picked = [];
  let k = before.length - 1;
  while (k >= 0 && picked.filter(w => !SKIP.has(w.toLowerCase())).length < letters.length) { picked.unshift(before[k]); k--; }
  const sig = picked.filter(w => !SKIP.has(w.toLowerCase()));
  if (sig.length !== letters.length) continue;
  if (sig.map(w => (w.replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/, '')[0] || '').toUpperCase()).join('') !== letters.toUpperCase()) continue;
  add(acr, picked.join(' ').replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ]+/, ''));
 }
}

function sbAnalyze(files) {
 const box = document.createElement('div');
 const texts = [];
 files.forEach(f => f.blocks.forEach(b => { if (!b.heading) { box.innerHTML = b.html; box.querySelectorAll('li,p,td').forEach(e => texts.push(e.textContent)); } }));
 sbLearnCase(texts);

 const modules = [];
 const intro = [];
 files.forEach(f => {
  const r = sbSplitFile(f);
  r.modules.forEach(m => modules.push({ ...m, file: f.name }));
  if (r.intro.some(b => !b.heading)) intro.push({ file: f.name, blocks: r.intro });
 });
 // Nombres repetidos: añadir la unidad
 const seen = {};
 modules.forEach(m => { const k = sbNorm(m.name); seen[k] = (seen[k] || 0) + 1; });
 modules.forEach((m, i) => {
  m.n = i + 1;
  if (seen[sbNorm(m.name)] > 1 && m.unit) m.name = `${m.name} (${m.unit})`;
  m.items = sbItems(m.blocks);
  m.text = m.items.map(x => x.text).join(' ');
 });

 // Definiciones (sin repetir concepto) y siglas
 let defs = [];
 const termCount = {};
 modules.forEach(m => sbExtractDefs(m.items, m.n).forEach(d => { termCount[d.norm] = (termCount[d.norm] || 0) + 1; defs.push(d); }));
 const kept = new Set();
 defs = defs.filter(d => {
  if (termCount[d.norm] >= 3 || kept.has(d.norm)) return false;
  kept.add(d.norm);
  return true;
 });
 const acrs = [];
 modules.forEach(m => sbExtractAcronyms(m.text, m.n, acrs));

 const questions = sbBuildQuestions(modules, defs, acrs);
 return { modules, intro, defs, acrs, questions };
}

// Listas de los apuntes: «Tipos de RAID:» + viñetas, o «Tipos de RAID: RAID 0, RAID 1 y RAID 5.»
function sbListItemText(t) {
 t = sbStripLead(String(t || '')).replace(/\s+/g, ' ').trim();
 const m = t.match(/^([^:]{2,60}):\s+\S/);
 if (m) t = m[1];
 return t.replace(/[.;,]+$/, '').trim();
}
function sbListOk(items) {
 if (items.length < 3 || items.length > 8) return false;
 const bal = x => (x.match(/\(/g) || []).length === (x.match(/\)/g) || []).length;
 if (!items.every(bal)) return false;
 // Etiquetas sueltas («Uso», «Características»…) no son una lista de cosas
 if (items.filter(x => SB_GENERIC.has(sbNorm(x)) || (typeof glTermQuality === 'function' && glTermQuality(x) === 'label' && x.split(/\s+/).length === 1)).length >= 2) return false;
 if (!items.every(x => x.length >= 2 && x.length <= 60 && x.split(/\s+/).length <= 7 && /[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/.test(x))) return false;
 return new Set(items.map(sbNorm)).size === items.length;
}
function sbExtractLists(items, modNum) {
 const lists = [];
 let topic = '';
 for (let i = 0; i < items.length; i++) {
  const it = items[i];
  if (it.heading) { topic = sbNiceCase(sbStripNum(it.text) || it.text); continue; }
  const text = sbStripLead(it.text).replace(/\s+/g, ' ').trim();
  // Cabecera acabada en «:» y sus viñetas
  if (/^[^:]{3,80}:$/.test(text)) {
   const kids = [];
   let lvl = null;
   for (let j = i + 1; j < items.length; j++) {
    const n = items[j];
    if (n.heading || !n.li) break;
    if (it.li && n.level <= it.level) break;
    if (lvl === null) lvl = n.level;
    if (n.level < lvl) break;
    if (n.level === lvl) kids.push(n.text);
   }
   // Si casi todas las viñetas son «Etiqueta: explicación», son apartados de un concepto, no una lista
   const nDef = kids.filter(k => /^[^:]{2,60}:\s+\S/.test(sbStripLead(k))).length;
   if (nDef && nDef >= kids.length / 2) continue;
   for (let k = 0; k < kids.length; k++) kids[k] = sbListItemText(kids[k]);
   if (sbListOk(kids)) lists.push({ label: text.slice(0, -1).trim(), items: kids, module: modNum, topic });
   continue;
  }
  // En línea: «Etiqueta: a, b, c y d.»
  const m = text.match(/^([^:]{3,60}):\s+(.+?)\.?$/);
  if (m && /,/.test(m[2])) {
   // Comas fuera de paréntesis
   let depth = 0, cur = '';
   const raw = [];
   for (const ch of m[2]) { if (ch === '(') depth++; if (ch === ')') depth = Math.max(0, depth - 1); if (ch === ',' && !depth) { raw.push(cur); cur = ''; } else cur += ch; }
   raw.push(cur);
   const last = raw.pop() || '';
   const parts = [...raw, ...last.split(/\s+(?:y|e|o|u)\s+(?![^(]*\))/)].map(x => x.replace(/[.;]+$/, '').trim()).filter(Boolean);
   const wc = parts.map(x => x.split(/\s+/).length);
   const listy = /^(?:principales\s+)?(tipos|ejemplos|clases|elementos|partes|componentes|generaciones|niveles|fases|formatos|modos|versiones|categor[ií]as|familias)\b/i.test(m[1].trim());
   if (sbListOk(parts) && parts.every(x => x.length <= 40) && Math.max(...wc) <= 5 && (listy || (Math.max(...wc) <= 4 && wc.reduce((s, n) => s + n, 0) / wc.length <= 2.5))) lists.push({ label: m[1].trim(), items: parts, module: modNum, topic });
  }
 }
 return lists;
}

// Datos con números y unidades («entre 21 y 23 °C», «al menos 2 discos», «el 40 %»)
const SB_UNIT_RE = '°C|ºC|%|TB|GB|MB|KB|GHz|MHz|kHz|Hz|kVA|VA|kW|W|V|mm|cm|ms|bits?|bytes?|años|meses|días|horas|minutos|segundos|discos|puertos|núcleos|metros';
function sbNumParse(s) { s = String(s); return parseFloat(/^\d{1,3}(?:\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s.replace(',', '.')); }
function sbNumFmt(n) { const r = Math.round(n * 100) / 100; return Number.isInteger(r) && r >= 10000 ? String(r).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : r.toString().replace('.', ','); }
function sbExtractFacts(items, modNum) {
 const facts = [];
 let topic = '';
 const re = new RegExp('(\\d+(?:[.,]\\d+)?)(?:\\s*(y|a|-|–)\\s*(\\d+(?:[.,]\\d+)?))?\\s*(' + SB_UNIT_RE + ')(?![A-Za-zÁÉÍÓÚÑáéíóúñ0-9])');
 items.forEach(it => {
  if (it.heading) { topic = sbNiceCase(sbStripNum(it.text) || it.text); return; }
  const txt = sbStripLead(it.text).replace(/\s+/g, ' ').trim();
  txt.split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÑ¿])/).forEach(sent => {
   sent = sent.trim();
   if (sent.length < 30 || sent.length > 230) return;
   const m = sent.match(re);
   if (!m) return;
   if (/^\d/.test(sent.slice(m.index - 1, m.index))) return;
   const n1 = sbNumParse(m[1]), n2 = m[3] ? sbNumParse(m[3]) : null;
   if (!isFinite(n1) || (m[3] && !isFinite(n2))) return;
   const unit = m[4] === 'ºC' ? '°C' : m[4];
   const sep = m[2] ? ` ${m[2] === 'y' ? 'y' : m[2] === 'a' ? 'a' : '-'} ` : '';
   const value = m[3] ? `${sbNumFmt(n1)}${sep}${sbNumFmt(n2)} ${unit}` : `${sbNumFmt(n1)} ${unit}`;
   const blanked = sent.slice(0, m.index) + '____' + sent.slice(m.index + m[0].length);
   if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]{4}/.test(blanked.replace('____', ''))) return;
   // Si el mismo número sigue en la frase, el hueco se adivina sin estudiar
   const rest = (blanked.match(/\d+(?:[.,]\d+)*/g) || []).map(sbNumParse);
   if (rest.includes(n1) || (n2 !== null && rest.includes(n2))) return;
   facts.push({ sent, blanked, value, n1, n2, sep, unit, module: modNum, topic });
  });
 });
 return facts;
}
function sbFactDistractors(f, pool) {
 const out = [];
 const seen = new Set([sbNorm(f.value)]);
 const inSent = new Set((f.blanked.match(/\d+(?:[.,]\d+)*/g) || []).map(sbNumParse));
 const push = v => { const k = sbNorm(v); const n = parseFloat(String(v).replace(',', '.')); if (!seen.has(k) && !inSent.has(n)) { seen.add(k); out.push(v); } };
 // Otros valores de la misma unidad y la misma forma (rango o número) en tus apuntes
 sbShuffle(pool.filter(x => x !== f && x.unit === f.unit && (x.n2 === null) === (f.n2 === null))).forEach(x => push(x.value));
 // Variaciones del propio valor
 const step = n => n >= 100 ? Math.round(n / 4) : n >= 20 ? 5 : n >= 6 ? 2 : 1;
 const ok = n => n > 0 && (f.unit !== '%' || n <= 100) && !(n === 1 && /[a-zñ]s$/.test(f.unit));
 const one = n => `${sbNumFmt(n)} ${f.unit}`;
 const two = (a, b) => `${sbNumFmt(a)}${f.sep || ' y '}${sbNumFmt(b)} ${f.unit}`;
 const pow2 = /^(bits?|bytes?|TB|GB|MB|KB)$/.test(f.unit);
 const cands = f.n2 === null && pow2
  ? [f.n1 * 2, f.n1 / 2, f.n1 * 4, f.n1 / 4, f.n1 * 8].filter(n => n >= 1 && Number.isInteger(n) && ok(n)).map(one)
  : f.n2 === null
  ? [f.n1 * 2, f.n1 / 2, f.n1 + step(f.n1), f.n1 - step(f.n1), f.n1 * 4, f.n1 + 3 * step(f.n1)].filter(n => ok(n) && (Number.isInteger(f.n1) ? Number.isInteger(n) : true)).map(one)
  : [[f.n1 - step(f.n1), f.n2 - step(f.n2)], [f.n1 + step(f.n1), f.n2 + step(f.n2)], [f.n1 - step(f.n1), f.n2 + step(f.n2)], [f.n1 + 2 * step(f.n1), f.n2 + 2 * step(f.n2)]].filter(([a, b]) => ok(a) && ok(b) && a < b).map(([a, b]) => two(a, b));
 sbShuffle(cands).forEach(push);
 return out.slice(0, 3);
}

// ---------- generación de preguntas ----------
function sbBuildQuestions(modules, defs, acrs) {
 const qs = [];
 const modName = n => (modules[n - 1] || {}).name || `Módulo ${n}`;
 const hintOf = (n, topic) => `Apuntes Mód. ${n} (${modName(n)}${topic && sbNorm(topic) !== sbNorm(modName(n)) ? ' › ' + topic : ''})`;
 const allTerms = defs.map(d => d.term);
 const pickOthers = (pool, n, avoid) => {
  const out = [];
  const seen = new Set(avoid.map(sbNorm));
  for (const v of pool) {
   const k = sbNorm(v);
   if (!k || seen.has(k)) continue;
   seen.add(k);
   out.push(v);
   if (out.length === n) break;
  }
  return out;
 };
 // Primero los de longitud parecida (para que la correcta no se note por ser la más larga o la más corta)
 const byLen = (arr, target) => sbShuffle(arr).map(v => ({ v, r: Math.abs(Math.log((String(v).length + 4) / (target + 4))) }))
  .sort((a, b) => Math.round(a.r * 3) - Math.round(b.r * 3)).map(x => x.v);
 const termPool = d => {
  const same = byLen(defs.filter(x => x.module === d.module && x !== d).map(x => x.term), d.term.length);
  const near = byLen(defs.filter(x => Math.abs(x.module - d.module) <= 2 && x.module !== d.module).map(x => x.term), d.term.length);
  return [...same, ...near, ...sbShuffle(allTerms)];
 };
 const descPool = d => {
  const L = sbShort(sbMask(d.desc, d.term), 160).length;
  const mk = arr => arr.map(x => sbShort(sbMask(x.desc, x.term), 160));
  return [...byLen(mk(defs.filter(x => x.module === d.module && x !== d)), L), ...byLen(mk(defs.filter(x => x.module !== d.module)), L)];
 };

 // 1) Definición → concepto y concepto → definición (alternando)
 defs.forEach((d, i) => {
  const masked = sbMask(d.desc, d.term);
  const where = d.topic ? `«${d.topic}»` : `«${modName(d.module)}»`;
  if (i % 2 === 0 || masked.length > 260) {
   const others = pickOthers(termPool(d), 3, [d.term]);
   if (others.length < 3) return;
   qs.push({ type: 'single', q: `En tus apuntes de ${where}, ¿a qué concepto corresponde esta descripción?\n«${sbShort(masked, 260)}»`,
    opts: [d.term, ...others], ans: [0], module: d.module, topic: d.topic || modName(d.module),
    exp: `${d.term}: ${d.desc}`.slice(0, 600), hint: `${hintOf(d.module, d.topic)}: busca «${d.term}».` });
  } else {
   const right = sbShort(masked, 160);
   const others = pickOthers(descPool(d), 3, [right]);
   if (others.length < 3) return;
   qs.push({ type: 'single', q: `Según tus apuntes de ${where}, ¿qué describe correctamente «${d.term}»?`,
    opts: [right, ...others], ans: [0], module: d.module, topic: d.topic || modName(d.module),
    exp: `${d.term}: ${d.desc}`.slice(0, 600), hint: `${hintOf(d.module, d.topic)}.` });
  }
 });

 // 2) Siglas
 if (acrs.length >= 4) {
  acrs.forEach(a => {
   const others = pickOthers(sbShuffle(acrs.filter(x => x !== a).map(x => x.exp)), 3, [a.exp]);
   if (others.length < 3) return;
   qs.push({ type: 'single', q: `¿Qué significan las siglas ${a.acr}?`, opts: [a.exp, ...others], ans: [0],
    module: a.module, topic: 'Siglas', exp: `${a.acr} = ${a.exp}.`, hint: `${hintOf(a.module, '')}: aparece como «${a.acr} (${a.exp})» o al revés.` });
  });
 }

 // 3) Emparejar (4 conceptos del mismo módulo) y 4) ¿Cuáles pertenecen a este módulo?
 modules.forEach(m => {
  const md = defs.filter(d => d.module === m.n);
  const usable = sbShuffle(md.filter(d => sbShort(d.desc, 400).length <= 400));
  for (let g = 0; g + 4 <= usable.length && g < 8; g += 4) {
   const grp = usable.slice(g, g + 4);
   if (new Set(grp.map(d => d.norm)).size < 4) continue;
   qs.push({ type: 'match', q: `Empareja cada descripción con su concepto (${m.name}).`,
    choices: grp.map(d => d.term), pairs: grp.map(d => ({ prompt: sbShort(sbMask(d.desc, d.term), 130), ans: d.term })),
    module: m.n, topic: m.name, exp: grp.map(d => `• ${d.term}: ${sbShort(d.desc, 200)}`).join('\n'), hint: `${hintOf(m.n, '')}.` });
  }
  if (md.length >= 2 && modules.length >= 3) {
   const two = sbShuffle(md).slice(0, 2);
   const modText = sbNorm(m.text);
   const outsiders = sbShuffle(defs.filter(d => d.module !== m.n && Math.abs(d.module - m.n) >= 2 && !modText.includes(d.norm)));
   const others = pickOthers(outsiders.map(d => d.term), 3, two.map(d => d.term));
   if (others.length === 3) {
    qs.push({ type: 'multi', select: 2, q: `¿Cuáles de estos conceptos se explican en «${m.name}»? (Elige dos.)`,
     opts: [...two.map(d => d.term), ...others], ans: [0, 1], module: m.n, topic: m.name,
     exp: two.map(d => `• ${d.term}: ${sbShort(d.desc, 200)}`).join('\n'), hint: `${hintOf(m.n, '')}.` });
   }
  }
 });

 // 5) Listas: «¿Cuál NO aparece en…?» y ventajas / inconvenientes
 const lists = [], facts = [];
 modules.forEach(m => { if (m.items) { lists.push(...sbExtractLists(m.items, m.n)); facts.push(...sbExtractFacts(m.items, m.n)); } });
 const VENT = /^(?:principales\s+)?ventajas\b/i, INCONV = /^(?:principales\s+)?(?:inconvenientes|desventajas)\b/i;
 const usedPair = new Set();
 const ofWhat = (l, re) => {
  const rest = l.label.replace(re, '').trim();
  if (/^(?:de|del|de la|de los|de las)\s+\S/i.test(rest)) return rest;
  return l.topic ? `de «${l.topic}»` : `de lo que se explica en «${modName(l.module)}»`;
 };
 lists.forEach((l, li) => {
  const isV = VENT.test(l.label), isI = INCONV.test(l.label);
  if (isV || isI) {
   // Busca su pareja (ventajas ↔ inconvenientes) en el mismo módulo y apartado
   const pair = lists.find((o, oi) => oi !== li && o.module === l.module && (o.topic === l.topic) && (isV ? INCONV : VENT).test(o.label));
   if (pair && !usedPair.has(li)) {
    usedPair.add(li);
    const kind = isV ? 'ventaja' : 'desventaja';
    const right = sbShuffle(l.items)[0];
    const others = sbShuffle(pair.items).slice(0, 3);
    if (others.length === 3) {
     qs.push({ type: 'single', q: `Según tus apuntes, ¿cuál de estas es una ${kind} ${ofWhat(l, isV ? VENT : INCONV)}?`,
      opts: [right, ...others], ans: [0], module: l.module, topic: l.topic || modName(l.module),
      exp: `${l.label}: ${l.items.join('; ')}.\n${pair.label}: ${pair.items.join('; ')}.`, hint: `${hintOf(l.module, l.topic)}: busca «${l.label}».` });
    }
    return;
   }
  }
  // Un intruso: elemento de otra lista (mejor del mismo módulo y de longitud parecida) o, si no hay, un concepto de otro módulo
  const inList = new Set(l.items.map(sbNorm));
  const labelN = sbNorm(l.label);
  const avgLen = l.items.reduce((s, x) => s + x.length, 0) / l.items.length;
  const foreign = x => { const k = sbNorm(x); return k && !inList.has(k) && !labelN.includes(k) && ![...inList].some(y => y.includes(k) || k.includes(y)); };
  const fromLists = o => byLen(o.flatMap(x => x.items).filter(foreign), avgLen);
  const plain = o => o !== l && !(VENT.test(o.label) || INCONV.test(o.label));
  const pool = [
   ...fromLists(lists.filter(o => plain(o) && o.module === l.module)),
   ...byLen([...lists.filter(o => plain(o) && o.module !== l.module).flatMap(x => x.items).filter(foreign),
             ...defs.filter(d => d.module !== l.module && d.term.split(/\s+/).length <= 5).map(d => d.term).filter(foreign)], avgLen)
  ];
  const intruder = pool[0];
  if (!intruder) return;
  const three = sbShuffle(l.items).slice(0, 3);
  qs.push({ type: 'single', q: `En tus apuntes de «${l.topic || modName(l.module)}», ¿cuál de estas opciones NO aparece en «${l.label}»?`,
   opts: [intruder, ...three], ans: [0], module: l.module, topic: l.topic || modName(l.module),
   exp: `${l.label}: ${l.items.join('; ')}. «${intruder}» no está en esa lista.`, hint: `${hintOf(l.module, l.topic)}: repasa «${l.label}».` });
 });

 // 6) Completar datos con números (máximo 6 por módulo)
 const perModFact = {};
 const seenFact = new Set();
 facts.forEach(f => {
  if ((perModFact[f.module] || 0) >= 6) return;
  const k = sbNorm(f.blanked);
  if (seenFact.has(k)) return;
  const others = sbFactDistractors(f, facts);
  if (others.length < 3) return;
  seenFact.add(k);
  perModFact[f.module] = (perModFact[f.module] || 0) + 1;
  qs.push({ type: 'single', q: `Completa según tus apuntes de «${f.topic || modName(f.module)}»:\n«${f.blanked}»`,
   opts: [f.value, ...others], ans: [0], module: f.module, topic: f.topic || modName(f.module),
   exp: f.sent, hint: `${hintOf(f.module, f.topic)}: busca el dato en tus apuntes.` });
 });

 // Orden por módulo y numeración
 const order = { single: 0, multi: 1, match: 2 };
 qs.sort((a, b) => a.module - b.module || (order[a.type] - order[b.type]));
 // Opciones desordenadas (la correcta no siempre en la A)
 qs.forEach(q => {
  if (q.opts) {
   const idx = sbShuffle(q.opts.map((_, i) => i));
   const right = new Set(q.ans);
   q.opts = idx.map(i => q.opts[i]);
   q.ans = idx.map((i, k) => (right.has(i) ? k : -1)).filter(k => k >= 0);
  }
  if (q.choices) { q.choices = sbShuffle(q.choices); q.pairs = sbShuffle(q.pairs); }
 });
 return qs.map((q, i) => ({ id: i + 1, ...q, q: `${i + 1}. ${q.q}` }));
}

// ---------- «Por qué no es correcta tu respuesta» en las asignaturas creadas ----------
// Se calcula al vuelo a partir de las propias preguntas (definiciones, siglas y módulos),
// así funciona también con las asignaturas creadas con versiones anteriores.
const sbWhyCache = {};
function sbWhyIndex(subject) {
 const key = subject.id + '|' + subject.questions.length + '|' + (subject.editedAt || 0);
 if (sbWhyCache[subject.id] && sbWhyCache[subject.id].key === key) return sbWhyCache[subject.id];
 const terms = {};   // concepto normalizado → { term, desc, module }
 const acrByExp = {}; // significado normalizado → sigla
 const addTerm = (term, desc, module) => {
  term = String(term || '').trim(); desc = String(desc || '').trim();
  const k = sbNorm(term);
  if (!k || !desc) return;
  const prev = terms[k];
  if (!prev || desc.length > prev.desc.length) terms[k] = { term, desc, module: prev ? prev.module : module };
 };
 subject.questions.forEach(q => {
  const exp = String(q.exp || '');
  if (q.topic === 'Siglas') {
   const m = exp.match(/^(.+?) = (.+?)\.?$/s);
   if (m) acrByExp[sbNorm(m[2])] = m[1];
   return;
  }
  if (q.type === 'single') {
   const m = exp.match(/^([^:\n]{1,90}): ([\s\S]+)$/);
   if (m) addTerm(m[1], m[2], q.module);
  } else {
   exp.split('\n').forEach(line => {
    const m = line.match(/^•\s*([^:]{1,90}): (.+)$/);
    if (m) addTerm(m[1], m[2], q.module);
   });
  }
 });
 // Descripción (tal como sale en las opciones) → concepto
 const descs = Object.values(terms).map(t => ({ t, text: sbNorm(sbShort(sbMask(t.desc, t.term), 160)) }));
 const idx = { key, terms, acrByExp, descs };
 sbWhyCache[subject.id] = idx;
 return idx;
}

function sbWrongWhy(subject, q) {
 if (!subject || !subject.custom || !q) return {};
 const ix = sbWhyIndex(subject);
 const modLabel = n => {
  const full = (subject.moduleNames || {})[n];
  return full ? full.replace(/^Módulo\s+/, 'Mód. ') : `Mód. ${n}`;
 };
 const findTerm = text => ix.terms[sbNorm(text)] || null;
 const findDesc = text => {
  const n = sbNorm(String(text).replace(/…$/, ''));
  if (!n) return null;
  const hit = ix.descs.find(d => d.text === n) || ix.descs.find(d => n.length >= 30 && (d.text.startsWith(n.slice(0, 60)) || n.startsWith(d.text.slice(0, 60))));
  return hit ? hit.t : null;
 };
 const qText = String(q.q || '');
 const out = {};
 if (q.type === 'match') {
  (q.choices || []).forEach((c, i) => {
   const t = findTerm(c);
   if (t) out['c' + i] = `«${t.term}» es: ${sbShort(t.desc, 200)}`;
  });
  return out;
 }
 const right = new Set(q.ans || []);
 const rightTxt = (q.opts || []).filter((_, i) => right.has(i)).join(', ');
 const body = qText.replace(/^\d+\.\s*/, '');
 const kindV = (body.match(/es una (ventaja|desventaja)\b/) || [])[1];
 (q.opts || []).forEach((opt, i) => {
  if (right.has(i)) return;
  let why = '';
  if (/^Completa según/.test(body)) why = `En tus apuntes el dato es «${rightTxt}»: ${sbShort(String(q.exp || ''), 220)}`;
  else if (/NO aparece en/.test(body)) why = `«${opt}» sí aparece en esa lista de tus apuntes.`;
  else if (kindV) why = `«${opt}» es ${kindV === 'ventaja' ? 'un inconveniente' : 'una ventaja'} según tus apuntes, no una ${kindV}.`;
  else if (q.topic === 'Siglas') {
   const acr = ix.acrByExp[sbNorm(opt)];
   if (acr) why = `«${opt}» es lo que significan las siglas ${acr}, no las que te preguntan.`;
  } else if (q.type === 'multi') {
   const t = findTerm(opt);
   if (t) why = t.module !== q.module
    ? `«${t.term}» no se explica en este módulo, sino en ${modLabel(t.module)}. En tus apuntes: ${sbShort(t.desc, 160)}`
    : `«${t.term}» es: ${sbShort(t.desc, 180)}`;
  } else if (/qué describe correctamente/.test(qText)) {
   const t = findDesc(opt);
   if (t) why = `Esa descripción corresponde a «${t.term}» (${modLabel(t.module)}), no al concepto por el que te preguntan.`;
  } else {
   const t = findTerm(opt);
   if (t) why = `«${t.term}» es otro concepto de tus apuntes (${modLabel(t.module)}): ${sbShort(t.desc, 180)}`;
  }
  if (why) out[String(i)] = why;
 });
 return out;
}

function sbBuildSubject(draft) {
 const a = draft.analysis;
 const name = draft.name.trim().slice(0, 60) || 'Mi asignatura';
 const id = 'u_' + (fileSafeName(name, 'asig').slice(0, 18)) + '_' + Date.now().toString(36);
 const moduleNames = {};
 a.modules.forEach(m => { moduleNames[m.n] = `Módulo ${m.n}: ${m.name}`; });
 const units = [...new Set(a.modules.map(m => m.unit).filter(Boolean))];
 const catOf = m => (m.unit ? 'u' + (units.indexOf(m.unit) + 1) : 'mods');
 const cheatSheet = a.modules.map(m => {
  const md = a.defs.filter(d => d.module === m.n).slice(0, 10);
  const ac = a.acrs.filter(x => x.module === m.n).slice(0, 6);
  const lines = md.map(d => `• ${d.term}: ${sbShort(d.desc, 150)}`);
  if (ac.length) lines.push('• Siglas: ' + ac.map(x => `${x.acr} = ${x.exp}`).join(' | '));
  return lines.length ? { cat: catOf(m), term: m.name, mod: `Mód. ${m.n}`, desc: lines.join('\n') } : null;
 }).filter(Boolean);
 const cats = [{ id: 'all', label: 'Todas' }];
 if (units.length) units.forEach((u, i) => cats.push({ id: 'u' + (i + 1), label: u.length > 26 ? u.slice(0, 25) + '…' : u }));
 if (!units.length || a.modules.some(m => !m.unit)) cats.push({ id: 'mods', label: 'Módulos' });
 return {
  id, custom: true, createdAt: Date.now(), sourceFiles: draft.files.map(f => f.name),
  shortName: name.length > 28 ? name.slice(0, 27) + '…' : name, fullName: `${name} (desde tus apuntes)`,
  icon: draft.icon, hasStudiedScopeToggle: false,
  defaultMaxModule: a.modules.length, maxAllModule: a.modules.length,
  moduleNames, questions: a.questions, cheatSheet, cheatSheetCategories: cats
 };
}

// Apuntes por módulo para «Mis apuntes»
function sbBuildNotes(subject, analysis, owner) {
 const now = Date.now();
 const build = (bs, title, module, order) => {
  let n = 0;
  const toc = [];
  const html = bs.map(b => {
   if (!b.heading) return b.html;
   const hid = `nt-h${order}-${n++}`;
   toc.push({ lvl: b.heading, text: b.text, id: hid });
   return `<h${b.heading + 1} id="${hid}">${b.html}</h${b.heading + 1}>`;
  }).join('\n');
  return { id: `nt_${now}_${order}_${Math.random().toString(36).slice(2, 7)}`, owner, fileName: '', addedAt: now, title, module, order, html, toc };
 };
 const out = analysis.modules.map((m, i) => ({ ...build(m.blocks, m.name, m.n, i), fileName: m.file }));
 analysis.intro.forEach((it, i) => out.push({ ...build(it.blocks, `Índice y portada${analysis.intro.length > 1 ? ' · ' + it.file.replace(/\.(docx|pdf)$/i, '') : ''}`, 0, -1 - i), fileName: it.file }));
 return out;
}

// ---------- interfaz ----------
function sbEnsureStyles() {
 if (document.getElementById('sb-styles')) return;
 const st = document.createElement('style');
 st.id = 'sb-styles';
 st.textContent = `
  #sb-modal { position: fixed; inset: 0; z-index: 59; align-items: center; justify-content: center; padding: 16px; background: rgba(var(--pN-950r, 2, 6, 23),.75); backdrop-filter: blur(4px); }
  #sb-modal.hidden { display: none; } #sb-modal.flex { display: flex; }
  #sb-modal .nt-panel { max-width: 820px; }
  .sb-body { flex: 1; overflow-y: auto; padding: 18px 20px 24px; }
  .sb-intro { max-width: 620px; margin: 24px auto; line-height: 1.55; }
  .sb-intro h4 { font-size: 1.15rem; font-weight: 800; margin-bottom: 8px; }
  .sb-intro ul { margin: 10px 0 16px 18px; list-style: disc; font-size: .92rem; }
  .sb-intro li { margin: 4px 0; }
  .sb-pick { display: inline-flex; align-items: center; gap: 8px; padding: 12px 18px; border-radius: 14px; background: var(--pA-600, #0891b2); color: #fff; font-weight: 800; cursor: pointer; }
  .sb-pick:hover { background: var(--pA-500, #06b6d4); }
  .sb-muted { font-size: .8rem; opacity: .65; }
  .sb-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
  .sb-row label { font-size: .78rem; font-weight: 700; opacity: .75; width: 100%; }
  .sb-name { flex: 1; min-width: 220px; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(var(--pN-500r, 100, 116, 139),.4); background: transparent; color: inherit; font-size: .95rem; font-weight: 700; }
  .sb-icons { display: flex; flex-wrap: wrap; gap: 6px; max-height: 188px; overflow-y: auto; padding: 2px; }
  .sb-ic { width: 40px; height: 40px; border-radius: 12px; font-size: 1.25rem; border: 1px solid rgba(var(--pN-500r, 100, 116, 139),.3); cursor: pointer; background: transparent; }
  .sb-ic.is-on { border-color: var(--pA-500, #06b6d4); background: rgba(var(--pA-500r, 6, 182, 212),.15); }
  .sb-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin: 6px 0 16px; }
  .sb-stat { border: 1px solid rgba(var(--pN-500r, 100, 116, 139),.3); border-radius: 14px; padding: 10px 12px; text-align: center; }
  .sb-stat b { display: block; font-size: 1.35rem; font-weight: 800; color: var(--pA-500, #06b6d4); }
  .sb-stat span { font-size: .75rem; opacity: .7; }
  .sb-mods { border: 1px solid rgba(var(--pN-500r, 100, 116, 139),.3); border-radius: 14px; overflow: hidden; margin-bottom: 16px; }
  .sb-mod { display: flex; align-items: center; gap: 10px; padding: 8px 12px; font-size: .86rem; border-top: 1px solid rgba(var(--pN-500r, 100, 116, 139),.18); }
  .sb-mod:first-child { border-top: 0; }
  .sb-mod-n { font-family: ui-monospace, monospace; font-size: .75rem; color: var(--pA-500, #06b6d4); background: rgba(var(--pA-500r, 6, 182, 212),.12); border-radius: 8px; padding: 2px 7px; flex-shrink: 0; }
  .sb-mod-name { flex: 1; min-width: 0; }
  .sb-mod-unit { display: block; font-size: .7rem; opacity: .55; }
  .sb-mod-q { font-size: .75rem; opacity: .7; flex-shrink: 0; }
  .sb-mod-q.is-zero { color: #f59e0b; opacity: 1; }
  .sb-sample { border: 1px dashed rgba(var(--pN-500r, 100, 116, 139),.4); border-radius: 14px; padding: 12px 14px; margin-bottom: 10px; font-size: .86rem; white-space: pre-line; }
  .sb-sample ol { list-style: upper-alpha; margin: 6px 0 0 20px; white-space: normal; }
  .sb-sample li.ok { color: #10b981; font-weight: 700; }
  .sb-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin-top: 14px; position: sticky; bottom: -24px; padding: 12px 0 14px; background: #fff; box-shadow: 0 -10px 14px -6px rgba(0,0,0,.12); }
  .dark .sb-actions { background: #0b1222; box-shadow: 0 -10px 14px -6px rgba(0,0,0,.6); }
  .sb-demo { margin-top: 6px; }
  .sb-demo-top { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .sb-demo-tag { font-size: .68rem; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; background: rgba(245,158,11,.16); color: #d97706; }
  .sb-demo-dots { display: flex; gap: 6px; margin-bottom: 14px; }
  .sb-demo-dots span { flex: 1; height: 4px; border-radius: 4px; background: rgba(var(--pN-500r, 100, 116, 139),.25); }
  .sb-demo-dots span.is-done { background: rgba(var(--pA-500r, 6, 182, 212),.5); }
  .sb-demo-dots span.is-on { background: var(--pA-500, #06b6d4); }
  .sb-demo-file { display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 12px; border: 1px solid rgba(var(--pN-500r, 100, 116, 139),.35); margin: 4px 0 10px; font-size: .86rem; }
  .sb-demo-doc { max-height: 260px; overflow-y: auto; border: 1px dashed rgba(var(--pN-500r, 100, 116, 139),.4); border-radius: 12px; padding: 10px 14px; font-size: .8rem; margin-bottom: 10px; }
  .sb-demo-doc h5 { font-weight: 800; margin: 10px 0 4px; font-size: .9rem; } .sb-demo-doc h5:first-child { margin-top: 0; }
  .sb-demo-doc p { margin: 4px 0; } .sb-demo-doc ul { list-style: disc; margin: 4px 0 4px 18px; }
  .sb-body:has(> .sb-demo) { display: flex; flex-direction: column; } .sb-demo + .sb-actions { margin-top: auto; }
  .sb-check { display: flex; align-items: center; gap: 8px; font-size: .86rem; margin-bottom: 8px; }
  .home-builder { position: relative; }
  .home-builder .home-builder-badge { position: absolute; top: 10px; right: 12px; font-size: .62rem; font-weight: 800; letter-spacing: .06em; padding: 2px 7px; border-radius: 999px; background: rgba(168,85,247,.18); color: #c084fc; }
  .home-del-subj { display: block; margin: 8px auto 0; font-size: .78rem; opacity: .7; text-decoration: underline; background: none; color: inherit; cursor: pointer; }
  .home-del-subj:hover { opacity: 1; color: #f43f5e; }
  @media (max-width: 560px) { .nt-del-lbl { display: none; } }
 `;
 document.head.appendChild(st);
}
function sbEnsureModal() {
 sbEnsureStyles();
 if (document.getElementById('sb-modal')) return;
 const m = document.createElement('div');
 m.id = 'sb-modal';
 m.className = 'hidden';
 m.innerHTML = `
  <div class="nt-panel" role="dialog" aria-modal="true" aria-labelledby="sb-title">
   <div class="nt-head">
    <div><h3 id="sb-title">✨ Nueva asignatura desde tus apuntes</h3><p>Nodo crea los módulos y las preguntas a partir de tus .docx o .pdf, sin internet</p></div>
    <div class="nt-head-actions"><button type="button" class="nt-close" onclick="toggleSubjectBuilder(false)" aria-label="Cerrar">✕</button></div>
   </div>
   <div class="sb-body" id="sb-body"></div>
   <input id="sb-file" type="file" accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf" multiple class="hidden" onchange="sbPickFiles(this.files); this.value='';">
  </div>`;
 document.body.appendChild(m);
}

function toggleSubjectBuilder(show) {
 sbEnsureModal();
 const m = document.getElementById('sb-modal');
 if (show) {
  if (!sbBusy) sbDraft = null;
  sbDemo = null;
  sbRender();
  m.classList.remove('hidden'); m.classList.add('flex');
 } else {
  m.classList.add('hidden'); m.classList.remove('flex');
  sbDemo = null;
 }
}
function isSubjectBuilderOpen() { const m = document.getElementById('sb-modal'); return !!(m && !m.classList.contains('hidden')); }

// ---------- demostración: «así se crea una asignatura» (no guarda nada) ----------
// Apuntes de ejemplo redactados para Nodo (contenido propio)
const SB_DEMO_FILE = 'ASO - Tema 1 (ejemplo).docx';
function sbDemoBlocks() {
 const h = t => ({ heading: 1, text: t, html: escapeHtml(t) });
 const p = t => ({ html: `<p>${escapeHtml(t)}</p>` });
 const ul = (items, lvl = 0) => ({ html: '<ul>' + items.map(t => `<li class="nt-l${lvl}">${escapeHtml(t)}</li>`).join('') + '</ul>' });
 return [
  h('El centro de proceso de datos (CPD)'),
  p('Un CPD (Centro de Proceso de Datos) es la sala donde una organización concentra sus servidores, el almacenamiento y los equipos de red.'),
  ul(['Rack: armario normalizado de 19 pulgadas en el que se atornillan servidores, switches y paneles de parcheo.',
      'Pasillo frío: pasillo por el que llega el aire refrigerado a la parte delantera de los equipos.',
      'Pasillo caliente: pasillo al que los equipos expulsan el aire caliente para que vuelva a la climatización.',
      'Suelo técnico: suelo elevado que deja espacio debajo para el cableado y para que circule el aire.']),
  p('Las regletas de los racks se llaman PDU (Power Distribution Unit) y reparten la corriente a cada equipo.'),
  p('En la sala se recomienda una temperatura de entre 21 y 23 °C, con pasillos fríos y calientes.'),
  p('La humedad relativa de la sala conviene mantenerla entre 40 y 60 %.'),
  p('Elementos de seguridad física del CPD:'),
  ul(['Control de acceso con tarjeta', 'Cámaras de vigilancia', 'Detección y extinción de incendios', 'Puertas ignífugas']),
  h('Sistemas RAID'),
  p('RAID (Redundant Array of Independent Disks) combina varios discos para ganar rendimiento, capacidad o tolerancia a fallos.'),
  ul(['RAID 0: reparte los datos entre los discos para ganar velocidad, pero si falla uno se pierde todo.',
      'RAID 1: copia los mismos datos en dos discos (espejo), así que aguanta que falle uno de ellos.',
      'RAID 5: reparte datos y paridad entre los discos y sigue funcionando aunque falle un disco.',
      'RAID 10: combina espejo y reparto, por lo que es rápido y tolera fallos, aunque necesita más discos.']),
  p('RAID 5 necesita como mínimo 3 discos para poder calcular la paridad.'),
  p('RAID 1 necesita como mínimo 2 discos y solo aprovecha la mitad de la capacidad total.'),
  p('Ventajas del RAID 5:'),
  ul(['Aprovecha bien la capacidad', 'Tolera el fallo de un disco', 'Lee los datos rápido']),
  p('Inconvenientes del RAID 5:'),
  ul(['Escribe más lento por la paridad', 'La reconstrucción tarda mucho', 'No aguanta dos discos rotos']),
  h('SAI y alimentación eléctrica'),
  p('Un SAI (Sistema de Alimentación Ininterrumpida) mantiene los equipos encendidos durante un corte de luz y los protege de los picos de tensión.'),
  ul(['SAI offline: alimenta los equipos desde la red y solo pasa a la batería cuando detecta un corte.',
      'SAI interactivo: además corrige las subidas y bajadas pequeñas de tensión sin gastar batería.',
      'SAI online: los equipos se alimentan siempre desde el inversor, así que no notan ningún salto en un corte.',
      'Autonomía: tiempo que el SAI puede mantener la carga con la batería, normalmente unos minutos.']),
  p('Tipos de SAI: offline, interactivo y online.'),
  p('La tensión de la red eléctrica doméstica en España es de 230 V.'),
  p('Conviene dimensionar el SAI con un margen del 25 % sobre el consumo real de los equipos.')
 ];
}
let sbDemo = null; // { step, analysis, blocks, fromTour }
const SB_DEMO_STEPS = ['Tus apuntes', 'Módulos', 'Vista previa', 'Preguntas', 'Glosario', 'Y ahora, tú'];
function sbStartDemo(fromTour) {
 const blocks = sbDemoBlocks();
 let analysis;
 try { analysis = sbAnalyze([{ name: SB_DEMO_FILE, blocks }]); }
 catch (e) { showToast('⚠️ No pude preparar el ejemplo: ' + (e.message || e), 5000); return; }
 sbDraft = null;
 sbDemo = { step: 0, analysis, blocks, fromTour: !!fromTour };
 if (fromTour && typeof endInteractiveTour === 'function') endInteractiveTour(false);
 sbEnsureModal();
 sbRender();
 const m = document.getElementById('sb-modal');
 m.classList.remove('hidden'); m.classList.add('flex');
}
function sbDemoGo(d) {
 if (!sbDemo) return;
 sbDemo.step = Math.max(0, Math.min(SB_DEMO_STEPS.length - 1, sbDemo.step + d));
 sbRender();
 const b = document.getElementById('sb-body'); if (b) b.scrollTop = 0;
}
function sbDemoExit(toTour) {
 const back = sbDemo && sbDemo.fromTour;
 sbDemo = null;
 if (toTour === 'pick') { sbRender(); return; }
 toggleSubjectBuilder(false);
 if (back && toTour && typeof startInteractiveTour === 'function') { startInteractiveTour(true); if (typeof nextTourStep === 'function') nextTourStep(); }
}
function sbDemoRender(body) {
 const d = sbDemo, a = d.analysis, st = d.step, N = SB_DEMO_STEPS.length;
 const perMod = {};
 a.questions.forEach(q => { perMod[q.module] = (perMod[q.module] || 0) + 1; });
 const sampleHtml = q => `<div class="sb-sample"><b>${escapeHtml(q.q.replace(/^\d+\.\s*/, ''))}</b><ol>${q.opts.map((o, i) => `<li class="${q.ans.includes(i) ? 'ok' : ''}">${escapeHtml(o)}</li>`).join('')}</ol><div class="sb-muted" style="margin-top:6px">Mód. ${q.module} · ${escapeHtml(sbSampleKind(q))}</div></div>`;
 let inner = '';
 if (st === 0) {
  inner = `<h4>1. Eliges tus apuntes</h4>
   <p>En una asignatura de verdad, aquí eliges tus archivos .docx o .pdf. Para el ejemplo usamos unos apuntes cortos de <b>Administración de Sistemas Operativos</b>:</p>
   <div class="sb-demo-file">${ni('note')} <b>${escapeHtml(SB_DEMO_FILE)}</b> <span class="sb-muted">· ${d.blocks.filter(b => b.heading).length} títulos</span></div>
   <div class="sb-demo-doc">${d.blocks.map(b => b.heading ? `<h5>${b.html}</h5>` : b.html).join('')}</div>
   <p class="sb-muted">Fíjate en cómo están escritos: títulos para los temas, «Concepto: explicación», siglas con su significado entre paréntesis, listas y datos con números.</p>`;
 } else if (st === 1) {
  inner = `<h4>2. Los títulos se convierten en módulos</h4>
   <p>Nodo usa los títulos del documento (Título 1, Título 2…) como módulos. Aquí salen ${a.modules.length}:</p>
   <div class="sb-mods">${a.modules.map(m => `<div class="sb-mod"><span class="sb-mod-n">M${m.n}</span><span class="sb-mod-name">${escapeHtml(m.name)}</span><span class="sb-mod-q">${perMod[m.n] || 0} preg.</span></div>`).join('')}</div>
   <p class="sb-muted">Los apuntes de cada módulo se guardan también en «Mis apuntes», con su índice.</p>`;
 } else if (st === 2) {
  inner = `<h4>3. Vista previa antes de crearla</h4>
   <p>Antes de crear nada ves lo que ha encontrado Nodo, sin internet:</p>
   <div class="sb-stats">
    <div class="sb-stat"><b>${a.modules.length}</b><span>módulos</span></div>
    <div class="sb-stat"><b>${a.questions.length}</b><span>preguntas</span></div>
    <div class="sb-stat"><b>${a.defs.length}</b><span>definiciones</span></div>
    <div class="sb-stat"><b>${a.acrs.length}</b><span>siglas</span></div>
   </div>
   <p>Puedes cambiarle el nombre y el icono, y decidir si guardas los apuntes en «Mis apuntes».</p>`;
 } else if (st === 3) {
  inner = `<h4>4. Preguntas creadas a partir de tus apuntes</h4>
   <p>Algunas de las ${a.questions.length} preguntas que salen de estos apuntes (la correcta, en verde):</p>
   ${sbSamples(a.questions).map(sampleHtml).join('')}
   <p class="sb-muted">Después puedes editar cualquier pregunta o añadir las que prepares con tu IA en «Ajustes de la asignatura».</p>`;
 } else if (st === 4) {
  const modName = n => (a.modules[n - 1] || {}).name || `Módulo ${n}`;
  let gl = [];
  try { gl = glEntriesFrom(a.defs, a.acrs, modName, new Set()); } catch (e) { gl = []; }
  inner = `<h4>5. Glosario de términos y siglas</h4>
   <p>Con las mismas definiciones y siglas se prepara el glosario de la asignatura (${gl.length} entradas):</p>
   <div class="sb-mods">${gl.slice(0, 12).map(e => `<div class="sb-mod"><span class="sb-mod-name"><b>${escapeHtml(e.term)}</b>${e.exp ? ` <span class="sb-muted">(${escapeHtml(e.exp)})</span>` : ''}<span class="sb-mod-unit">${escapeHtml(sbShort(String(e.def).charAt(0).toUpperCase() + String(e.def).slice(1), 140))}</span></span></div>`).join('')}</div>`;
 } else {
  inner = `<h4>No se ha creado nada</h4>
   <p>Esto era solo un ejemplo: no se ha guardado ninguna asignatura, ni preguntas, ni apuntes, ni glosario.</p>
   <p><b>Pruébalo con tus apuntes:</b> cuanto más se parezcan a este ejemplo (títulos, «Concepto: explicación», siglas, listas y datos), mejores preguntas salen.</p>
   <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px">
    <label class="sb-pick" for="sb-file" onclick="sbDemo=null">${ni('note')} Elegir apuntes</label>
    ${d.fromTour ? `<button type="button" class="nt-btn" onclick="sbDemoExit(true)">Seguir con el tour</button>` : ''}
   </div>`;
 }
 body.innerHTML = `
  <div class="sb-intro sb-demo">
   <div class="sb-demo-top"><span class="sb-demo-tag">Ejemplo · no se guarda nada</span><span class="sb-muted">Paso ${st + 1} de ${N} · ${escapeHtml(SB_DEMO_STEPS[st])}</span></div>
   <div class="sb-demo-dots">${SB_DEMO_STEPS.map((_, i) => `<span class="${i === st ? 'is-on' : i < st ? 'is-done' : ''}"></span>`).join('')}</div>
   ${inner}
  </div>
  <div class="sb-actions">
   <button type="button" class="nt-btn" onclick="sbDemoExit(${d.fromTour ? 'true' : "'pick'"})">${d.fromTour ? 'Salir del ejemplo' : 'Salir del ejemplo'}</button>
   <button type="button" class="nt-btn" ${st === 0 ? 'disabled style="opacity:.45"' : ''} onclick="sbDemoGo(-1)">← Anterior</button>
   ${st < N - 1 ? `<button type="button" class="nt-btn nt-btn-primary" onclick="sbDemoGo(1)">Siguiente →</button>` : ''}
  </div>`;
}
function sbSampleKind(q) {
 const t = String(q.q);
 if (/NO aparece en/.test(t)) return 'de una lista de tus apuntes';
 if (/es una (?:ventaja|desventaja)/.test(t)) return 'de ventajas e inconvenientes';
 if (/Completa según/.test(t)) return 'de un dato con números';
 if (/siglas/.test(t)) return 'de unas siglas';
 return 'de una definición';
}

function sbSamples(questions) {
 const f = re => questions.find(q => q.opts && re.test(q.q));
 return [f(/corresponde/), f(/describe correctamente/), f(/siglas/), f(/NO aparece en/), f(/es una (?:ventaja|desventaja)/), f(/^\d+\. Completa según/)].filter(Boolean);
}
function sbRender() {
 const body = document.getElementById('sb-body');
 if (!body) return;
 if (sbDemo && !sbBusy) { sbDemoRender(body); return; }
 if (sbBusy) { body.innerHTML = `<div class="sb-intro"><h4>⏳ Leyendo tus apuntes…</h4><p class="sb-muted">Buscando títulos, definiciones y siglas.</p></div>`; return; }
 if (!sbDraft) {
  body.innerHTML = `
   <div class="sb-intro">
    <h4>Crea una asignatura con tus propios apuntes</h4>
    <p>Elige uno o varios archivos de Word (.docx) o PDF. Nodo:</p>
    <ul>
     <li>Usa los <b>títulos</b> del documento como <b>módulos</b> (Título 1, Título 2…).</li>
     <li>Guarda los apuntes ordenados en <b>Mis apuntes</b>.</li>
     <li>Genera preguntas tipo test con tus <b>definiciones</b> («Concepto: explicación»), tus <b>siglas</b> («SAI (Sistema de Alimentación Ininterrumpida)»), tus <b>listas</b> («Tipos de RAID:», «Ventajas:» / «Inconvenientes:») y los <b>datos con números</b> («entre 21 y 23 °C»).</li>
    </ul>
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
     <label class="sb-pick" for="sb-file">📄 Elegir apuntes (.docx o .pdf)</label>
     <button type="button" class="nt-btn" onclick="sbStartDemo(false)">${ni('play')} Ver un ejemplo</button>
    </div>
    <p class="nt-pdf-note"><span class="nt-beta">Beta</span> <b>PDF:</b> solo PDFs con texto seleccionable (que puedas copiar y pegar), no escaneados: Nodo no hace OCR. Con Word los títulos se detectan mejor.</p>
    <p class="nodo-legal-note"><b>Derechos de autor:</b> no importes material de Cisco con derechos de autor (temarios, presentaciones, exámenes o preguntas oficiales). Usa solo tus propios apuntes.</p>
    <p class="sb-muted" style="margin-top:14px">Antes de crearla verás cuántos módulos y preguntas salen. Todo se queda en este dispositivo.</p>
   </div>`;
  return;
 }
 const a = sbDraft.analysis;
 const perMod = {};
 a.questions.forEach(q => { perMod[q.module] = (perMod[q.module] || 0) + 1; });
 const samples = sbSamples(a.questions);
 const sampleHtml = q => `<div class="sb-sample"><b>${escapeHtml(q.q.replace(/^\d+\.\s*/, ''))}</b><ol>${q.opts.map((o, i) => `<li class="${q.ans.includes(i) ? 'ok' : ''}">${escapeHtml(o)}</li>`).join('')}</ol><div class="sb-muted" style="margin-top:6px">Mód. ${q.module} · las opciones se barajan al estudiar</div></div>`;
 body.innerHTML = `
  <div class="sb-row"><label for="sb-name">Nombre de la asignatura</label>
   <input id="sb-name" class="sb-name" maxlength="60" value="${escapeHtml(sbDraft.name)}" oninput="sbDraft.name=this.value">
  </div>
  <div class="sb-row"><label>Icono</label><div class="sb-icons">${SB_ICONS.filter((ic, i, a) => a.findIndex(x => niSubjName(x) === niSubjName(ic)) === i).map(ic => `<button type="button" class="sb-ic ${niSubjName(ic) === niSubjName(sbDraft.icon) ? 'is-on' : ''}" onclick="sbDraft.icon='${ic}'; sbRender();" aria-label="Icono ${niSubjName(ic)}">${niSubj(ic)}</button>`).join('')}</div></div>
  <div class="sb-stats">
   <div class="sb-stat"><b>${a.modules.length}</b><span>módulos</span></div>
   <div class="sb-stat"><b>${a.questions.length}</b><span>preguntas</span></div>
   <div class="sb-stat"><b>${a.defs.length}</b><span>definiciones</span></div>
   <div class="sb-stat"><b>${a.acrs.length}</b><span>siglas</span></div>
  </div>
  ${a.questions.length < 4 ? `<p style="color:#f59e0b;font-weight:700;margin-bottom:12px">⚠️ Salen muy pocas preguntas. Funciona mejor con apuntes que tengan títulos y definiciones del tipo «Concepto: explicación».</p>` : ''}
  <div class="sb-muted" style="margin-bottom:6px">Módulos detectados (de los títulos de ${escapeHtml(sbDraft.files.map(f => f.name).join(', '))})</div>
  <div class="sb-mods">${a.modules.map(m => `<div class="sb-mod"><span class="sb-mod-n">M${m.n}</span><span class="sb-mod-name">${escapeHtml(m.name)}${m.unit ? `<span class="sb-mod-unit">${escapeHtml(m.unit)}</span>` : ''}</span><span class="sb-mod-q ${perMod[m.n] ? '' : 'is-zero'}">${perMod[m.n] || 0} preg.</span></div>`).join('')}</div>
  ${samples.length ? `<div class="sb-muted" style="margin-bottom:6px">Ejemplos de preguntas generadas</div>${samples.map(sampleHtml).join('')}` : ''}
  <label class="sb-check"><input type="checkbox" ${sbDraft.saveNotes ? 'checked' : ''} onchange="sbDraft.saveNotes=this.checked"> Guardar también los apuntes en «Mis apuntes», ordenados por módulo</label>
  <div class="sb-actions">
   <label class="nt-btn" for="sb-file">↺ Elegir otros archivos</label>
   <button type="button" class="nt-btn nt-btn-primary" ${a.questions.length < 4 ? 'disabled style="opacity:.5"' : ''} onclick="sbCreate()">✅ Crear asignatura</button>
  </div>`;
}

async function sbPickFiles(fileList) {
 sbDemo = null;
 const files = Array.from(fileList || []).filter(f => NOTES_FILE_RE.test(f.name));
 if (!files.length) { showToast('⚠️ Elige archivos .docx de Word o .pdf'); return; }
 sbBusy = true;
 sbRender();
 const parsed = [];
 const errors = [];
 for (const f of files) {
  try {
   const p = await notesParseFile(f);
   if (p.blocks.length) parsed.push({ name: f.name, blocks: p.blocks });
   else errors.push(`${f.name}: está vacío`);
  } catch (e) { errors.push(`${f.name}: ${e.message || e}`); }
 }
 sbBusy = false;
 if (!parsed.length) { sbDraft = null; sbRender(); showToast('⚠️ ' + (errors.join(' · ') || 'No se pudo leer'), 6000); return; }
 let analysis;
 try { analysis = sbAnalyze(parsed); }
 catch (e) { sbDraft = null; sbRender(); showToast('⚠️ No pude analizar los apuntes: ' + (e.message || e), 6000); return; }
 const base = parsed[0].name.replace(/\.(docx|pdf)$/i, '').replace(/[_]+/g, ' ')
  .replace(/\s*[-–—]\s*(apuntes?|temario|resumen)(\s+(completos?|finales?|de\s+clase))?\s*$/i, '')
  .replace(/^\s*(apuntes?|temario|resumen)\s*(de\s+|[:\-–]\s*)?/i, '').replace(/\s*\(\d+\)\s*$/, '').trim();
 sbDraft = { name: base || 'Mi asignatura', icon: SB_ICONS[0], saveNotes: true, analysis, files: parsed.map(p => ({ name: p.name })) };
 sbRender();
 if (errors.length) showToast('⚠️ ' + errors.join(' · '), 6000);
}

async function sbCreate() {
 if (!sbDraft || sbBusy || sbDemo) return;
 const subject = sbBuildSubject(sbDraft);
 const all = sbLoadAll();
 all[subject.id] = subject;
 try { localStorage.setItem(SB_STORE_KEY, JSON.stringify(all)); }
 catch (e) { showToast('⚠️ No hay espacio para guardar la asignatura en este dispositivo.', 6000); return; }
 SUBJECTS_DB[subject.id] = subject;
 sbSyncSelects();
 let notesSaved = 0;
 if (sbDraft.saveNotes) {
  try {
   const docs = sbBuildNotes(subject, sbDraft.analysis, `${getUserProfile().id}|${subject.id}`);
   await notesDbRun('readwrite', store => { docs.forEach(d => store.put(d)); });
   notesSaved = docs.length;
  } catch (e) { showToast('⚠️ La asignatura se creó, pero no pude guardar los apuntes: ' + (e.message || e), 6000); }
 }
 const analysis = sbDraft.analysis;
 sbDraft = null;
 toggleSubjectBuilder(false);
 if (typeof appHomeView !== 'undefined') appHomeView = 'subject';
 switchSubject(subject.id);
 // Glosario de la asignatura nueva, sacado de los mismos apuntes
 let glN = 0;
 if (typeof glEntriesFrom === 'function') {
  try {
   const modName = n => String((subject.moduleNames || {})[n] || `Módulo ${n}`).replace(/^Módulo\s+\d+:\s*/, '');
   glN = glAddEntries(glEntriesFrom(analysis.defs || [], analysis.acrs || [], modName, new Set()), 'apuntes');
   saveState();
  } catch (e) { /* no crítico */ }
 }
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 showToast(`✨ «${subject.shortName}» creada: ${subject.questions.length} preguntas en ${subject.maxAllModule} módulos` + (notesSaved ? ` · ${notesSaved} apuntes guardados` : '') + (glN ? ` · glosario de ${glN} términos` : ''), 6000);
}

async function sbDeleteSubject(sid) {
 const s = SUBJECTS_DB[sid];
 if (!s || !s.custom) return;
 const ok = await showConfirmDialog({ title: `¿Eliminar «${s.shortName}»?`, message: 'Se borrarán la asignatura, sus preguntas, tu progreso en ella y sus apuntes guardados en la app. Tus archivos .docx o .pdf originales no se tocan.', confirmText: 'Eliminar asignatura' });
 if (!ok) return;
 const wasCurrent = getCurrentSubjectConfig().id === sid;
 Object.values(appStore.users || {}).forEach(u => {
  if (u.activeSubject === sid) u.activeSubject = 'aso';
  if (u.subjects) delete u.subjects[sid];
  if (u.sessions) delete u.sessions[sid];
 });
 const all = sbLoadAll();
 delete all[sid];
 localStorage.setItem(SB_STORE_KEY, JSON.stringify(all));
 try {
  await notesDbRun('readwrite', store => new Promise(res => {
   const req = store.openCursor();
   req.onsuccess = () => { const c = req.result; if (!c) { res(); return; } if (String(c.value.owner || '').endsWith('|' + sid)) c.delete(); c.continue(); };
   req.onerror = () => res();
  }));
 } catch (e) { /* sin apuntes */ }
 if (wasCurrent) switchSubject('aso');
 delete SUBJECTS_DB[sid];
 sbSyncSelects();
 saveState();
 renderCustomHeaderDropdowns();
 if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
 showToast(`🗑️ «${s.shortName}» eliminada`);
}

// Añade las asignaturas creadas a los desplegables fijos (nuevo usuario, ajustes…)
function sbSyncSelects() {
 ['new-user-subject-select', 'app-default-subject-select'].concat(Array.from(document.querySelectorAll('select')).filter(s => s.querySelector('option[value="aso"]') && s.querySelector('option[value="sad"]')).map(s => s.id)).forEach(id => {
  const sel = id && document.getElementById(id);
  if (!sel) return;
  sel.querySelectorAll('option[data-custom]').forEach(o => { if (!SUBJECTS_DB[o.value]) o.remove(); });
  // Asignaturas propias y paquetes .zip (custom o pack): se crean o se actualiza su nombre si se reimportan
  Object.values(SUBJECTS_DB).filter(s => s.custom || s.pack).forEach(s => {
   const label = `${s.icon} ${s.shortName}`;
   const ex = sel.querySelector(`option[value="${s.id}"]`);
   if (ex) { if (ex.dataset.custom) ex.textContent = label; return; }
   const o = document.createElement('option');
   o.value = s.id; o.dataset.custom = '1'; o.textContent = label;
   sel.appendChild(o);
  });
  // «Ocultar asignaturas de prueba»: se ocultan las integradas en estos desplegables
  const hide = typeof nodoHideDemoOn === 'function' && nodoHideDemoOn();
  sel.querySelectorAll('option').forEach(o => { const s = SUBJECTS_DB[o.value]; const demo = !o.dataset.custom && typeof nodoIsDemoSubject === 'function' && nodoIsDemoSubject(s); o.hidden = hide && demo; o.disabled = hide && demo; });
  const cur = sel.selectedOptions[0];
  if (cur && cur.disabled) { const ok = Array.from(sel.options).find(o => !o.disabled); if (ok) sel.value = ok.value; }
 });
}
function sbInit() { sbEnsureStyles(); sbSyncSelects(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sbInit); else sbInit();

