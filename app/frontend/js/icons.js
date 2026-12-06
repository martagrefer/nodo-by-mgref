/* v2.13 rediseño: iconos de línea propios (sin emojis) y limpieza de emojis en la interfaz */
var NI_PATHS = {
 shield: 'M12 3l7 3v5c0 4.6-3 8.6-7 10-4-1.4-7-5.4-7-10V6z',
 terminal: 'M4 4h16a1 1 0 011 1v14a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1zM7 9l3 3-3 3M12.5 15H17',
 globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
 book: 'M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5zM5 19.5A1.5 1.5 0 006.5 21H19v-3M9 7h6',
 books: 'M4 4h4v16H4zM10 4h4v16h-4zM15.5 5.2l3.7-1 3.3 14.6-3.7 1z',
 note: 'M14 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21h11a1.5 1.5 0 001.5-1.5V8zM14 3v5h5M8.5 13h7M8.5 17h4.5',
 cap: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.6 2.7 3 6 3s6-1.4 6-3v-5M22 9v5',
 laptop: 'M5 5h14a1 1 0 011 1v10H4V6a1 1 0 011-1zM2 19h20',
 monitor: 'M4 4h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1zM9 20h6M12 16v4',
 keyboard: 'M4 6h16a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8a2 2 0 012-2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
 database: 'M12 3c3.9 0 7 1.3 7 3s-3.1 3-7 3-7-1.3-7-3 3.1-3 7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
 folder: 'M3 6.5A1.5 1.5 0 014.5 5H9l2 2h8.5A1.5 1.5 0 0121 8.5v9a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 17.5z',
 calc: 'M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM8 7h8M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 15h.01M12 15h.01M15.5 15h.01M8.5 18h.01M12 18h.01M15.5 18h.01',
 plug: 'M9 3v5M15 3v5M7 8h10v3a5 5 0 01-10 0zM12 16v5',
 cpu: 'M7 5h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2zM10 10h4v4h-4zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3',
 code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14',
 antenna: 'M2 9a15 15 0 0120 0M5 12.5a10 10 0 0114 0M8.5 16a5 5 0 017 0M12 19.5h.01',
 link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
 cloud: 'M7 18h10a4 4 0 00.5-8 6 6 0 00-11.6 1.6A3.3 3.3 0 007 18z',
 lock: 'M6 11h12a1 1 0 011 1v8a1 1 0 01-1 1H6a1 1 0 01-1-1v-8a1 1 0 011-1zM8 11V7a4 4 0 018 0v4',
 key: 'M14.5 3a6.5 6.5 0 11-5.7 9.6L3 18.4V21h3v-2h2v-2h2l1.4-1.4A6.5 6.5 0 0114.5 3zM16 8h.01',
 alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
 wrench: 'M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z',
 gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
 grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 chart: 'M4 20V11M10 20V5M16 20v-6M3 20h18',
 trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
 list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
 briefcase: 'M4 7h16a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1zM9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M3 13h18',
 building: 'M5 21V5a1 1 0 011-1h8a1 1 0 011 1v16M15 9h4a1 1 0 011 1v11M3 21h18M8 8h3M8 12h3M8 16h3',
 scale: 'M12 4v16M7 20h10M5 8h14M5 8l-3 6a3 3 0 006 0zM19 8l-3 6a3 3 0 006 0zM12 4l-1 1M12 4l1 1',
 map: 'M9 4L3 6.5v13.5L9 17.5l6 2.5 6-2.5V4L15 6.5zM9 4v13.5M15 6.5V20',
 chat: 'M5 5h14a1 1 0 011 1v9a1 1 0 01-1 1H10l-4 4v-4H5a1 1 0 01-1-1V6a1 1 0 011-1z',
 pen: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
 hash: 'M5 9h15M4 15h15M10 3L8 21M16 3l-2 18',
 ruler: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
 flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7 15h10',
 atom: 'M12 12h.01M12 2c2.2 0 4 4.5 4 10s-1.8 10-4 10-4-4.5-4-10 1.8-10 4-10zM3.3 7c1.1-1.9 5.9-1.2 10.7 1.6s7.8 6.6 6.7 8.5-5.9 1.2-10.7-1.6S2.2 8.9 3.3 7zM3.3 17c-1.1-1.9 1.9-5.7 6.7-8.5S19.6 5 20.7 7s-1.9 5.7-6.7 8.5S4.4 19 3.3 17z',
 magnet: 'M6 3v8a6 6 0 0012 0V3h-4v8a2 2 0 01-4 0V3zM6 7h4M14 7h4',
 bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z',
 brain: 'M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 003 3h1V4zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-3 3h-1V4z',
 heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z',
 leaf: 'M5 19c0-8 5-14 15-15-1 10-7 15-15 15zM5 19l7-7',
 palette: 'M12 3a9 9 0 000 18c1.1 0 1.7-.8 1.7-1.6 0-1.3-1-1.6-1-2.6s.7-1.6 1.7-1.6H17a4 4 0 004-4c0-4.5-4-8.2-9-8.2zM7.5 11h.01M10 7h.01M15 7h.01',
 music: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
 film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4',
 camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 10.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
 run: 'M13 4.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0zM7 21l3-6 3 2v4M6 12l3-3h4l3 3 3 1M10 15l2-6',
 ball: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5l3.5 2.5-1.3 4h-4.4l-1.3-4zM12 3v4.5M15.5 10L20.5 8.5M14.2 14l3 4M9.8 14l-3 4M8.5 10L3.5 8.5',
 cook: 'M6 13h12v6a2 2 0 01-2 2H8a2 2 0 01-2-2zM4 13h16M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3',
 star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
 rocket: 'M5 15c-1.5 1-2 4-2 6 2 0 5-.5 6-2M14 4c3-1 6-1 6-1s0 3-1 6l-7 7-5-5zM9 11l-3 0-2 2 4 1M13 15v3l-2 2-1-4M15 9h.01',
 target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7a5 5 0 100 10 5 5 0 000-10zM12 11.5a.5.5 0 100 1 .5.5 0 000-1z',
 flame: 'M12 21c-3.9 0-7-2.8-7-6.5 0-3.8 3-5.6 4-9.5 2 1.5 3 3.5 3 5 1-1 1.5-2.5 1.5-3.5 2.5 2 5.5 5 5.5 8 0 3.7-3.1 6.5-7 6.5z',
 flag: 'M5 21V4M5 4h12l-2.5 4.5L17 13H5',
 play: 'M7 4.5v15l12-7.5z',
 clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3.5 2',
 refresh: 'M20 11a8 8 0 00-14.8-3.5M4 4v4h4M4 13a8 8 0 0014.8 3.5M20 20v-4h-4',
 calendar: 'M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
 bookmark: 'M6 3h12v18l-6-4-6 4z',
 search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
 home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
 user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0',
 users: 'M9 4a4 4 0 100 8 4 4 0 000-8zM2 21a7 7 0 0114 0M16 4.5a4 4 0 010 7.5M18 14.5a7 7 0 014 6.5',
 help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9a2.5 2.5 0 014.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01',
 sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
 moon: 'M20.5 14.5A8.5 8.5 0 119.5 3.5a7 7 0 0011 11z',
 plus: 'M12 5v14M5 12h14',
 check: 'M5 12.5l4.5 4.5L19 7.5',
 x: 'M6 6l12 12M18 6L6 18',
 arrowR: 'M5 12h14M13 6l6 6-6 6',
 arrowL: 'M19 12H5M11 6l-6 6 6 6',
 sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
 zap: 'M13 2L4 14h7l-1 8 9-12h-7z',
 download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
 upload: 'M12 20V9M7 14l5-5 5 5M4 4h16',
 trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
 eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
 bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
 dice: 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
 cards: 'M8 4h11a1 1 0 011 1v12a1 1 0 01-1 1H8a1 1 0 01-1-1V5a1 1 0 011-1zM4 8v11a1 1 0 001 1h11'
};
var NI_SUBJ = {};
(function () {
 var m = {
  book: '📘📗📕📙📓📖✍️', books: '📚', note: '📝📋🧾', cap: '🎓', laptop: '💻🧑‍💻', monitor: '🖥️🖱️', keyboard: '⌨️',
  database: '💾💿🗄️🗃️', folder: '🗂️📁', calc: '🧮➗🔢', plug: '🔌🔋', cpu: '🤖👾', code: '🐧🪟🍎🐍☕', globe: '🌐🌍🇬🇧🇪🇸🇫🇷🇩🇪',
  antenna: '📡🛰️📶', link: '🔗', cloud: '☁️', lock: '🔐', key: '🔑', shield: '🛡️', alert: '🕵️🚨', wrench: '🔧🛠️🔩', gear: '⚙️',
  grid: '🧩🏗️', chart: '📊', trend: '📈📉', briefcase: '💼💶', building: '🏢🏛️', scale: '⚖️', map: '🗺️', chat: '🗣️', ruler: '📐📏',
  flask: '🧪⚗️🔬🧬', atom: '⚛️', magnet: '🧲', bulb: '💡', brain: '🧠', heart: '🩺', leaf: '🌱', palette: '🎨', music: '🎵', film: '🎬',
  camera: '📷', run: '🏃', ball: '⚽', cook: '🍳', star: '⭐', rocket: '🚀', target: '🎯', flame: '🔥'
 };
 var seg = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
 Object.keys(m).forEach(function (k) {
  var parts = seg ? Array.from(seg.segment(m[k]), function (s) { return s.segment; }) : Array.from(m[k]);
  parts.forEach(function (e) { NI_SUBJ[e] = k; NI_SUBJ[e.replace(/️/g, '')] = k; });
 });
})();
function ni(name, cls) {
 var d = NI_PATHS[name] || NI_PATHS.book;
 return '<svg class="ni' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
}
// Icono de una asignatura: se guarda el emoji de siempre, pero se dibuja con su versión de línea
function niSubjName(icon) {
 var e = String(icon || '');
 return NI_SUBJ[e] || NI_SUBJ[e.replace(/️/g, '')] || 'book';
}
function niSubj(icon, cls) { return ni(niSubjName(icon), 'ni-subj' + (cls ? ' ' + cls : '')); }

// Quita los emojis del texto de la interfaz (avisos, botones, títulos, etiquetas).
// No toca el contenido: preguntas, opciones, notas, apuntes, chuletas ni campos de texto.
var NI_EMO = /[\u{1F1E6}-\u{1F1FF}]|(?![©®™←-↙↩↪])\p{Extended_Pictographic}|️|⃣/gu;
var NI_EMO_TEST = /[\u{1F1E6}-\u{1F1FF}]|(?![©®™←-↙↩↪])\p{Extended_Pictographic}/u;
var NI_SKIP = 'textarea,input,script,style,svg,[contenteditable="true"],.keep-emoji,#q-text,#options-container,#feedback-exp,#hint-text,#personal-note-box,#cheatsheet-list,#gl-list,#nt-list,#nt-reader,#exhibit-container,#exhibit-zoom-body,.gl-def';
function niCleanText(s) {
 var lead = /^\s*/.exec(s)[0];
 var out = s.replace(NI_EMO, '').replace(/‍/g, '').replace(/[  ]{2,}/g, ' ');
 if (!out.trim()) return lead ? ' ' : '';
 return lead + out.replace(/^\s+/, '');
}
function niCleanNode(root) {
 if (!root) return;
 if (root.nodeType === 3) {
  if (NI_EMO_TEST.test(root.data) && !(root.parentElement && root.parentElement.closest(NI_SKIP))) {
   var c = niCleanText(root.data); if (c !== root.data) root.data = c;
  }
  return;
 }
 if (root.nodeType !== 1) return;
 if (root.closest && root.closest(NI_SKIP)) {
  if (root.matches && root.matches('input[placeholder],textarea[placeholder]') && NI_EMO_TEST.test(root.placeholder)) root.placeholder = niCleanText(root.placeholder).trim();
  return;
 }
 var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n, list = [];
 while ((n = w.nextNode())) if (NI_EMO_TEST.test(n.data)) list.push(n);
 list.forEach(function (t) { if (!(t.parentElement && t.parentElement.closest(NI_SKIP))) { var c = niCleanText(t.data); if (c !== t.data) t.data = c; } });
 if (root.querySelectorAll) root.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(function (el) { if (NI_EMO_TEST.test(el.placeholder)) el.placeholder = niCleanText(el.placeholder).trim(); });
}
function niStartCleaner() {
 niCleanNode(document.body);
 try { var _t = document.title; if (NI_EMO_TEST.test(_t)) document.title = niCleanText(_t).trim(); } catch (e) {}
 new MutationObserver(function (muts) {
  for (var i = 0; i < muts.length; i++) {
   var m = muts[i];
   if (m.type === 'characterData') niCleanNode(m.target);
   else for (var j = 0; j < m.addedNodes.length; j++) niCleanNode(m.addedNodes[j]);
  }
 }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', niStartCleaner); else niStartCleaner();
