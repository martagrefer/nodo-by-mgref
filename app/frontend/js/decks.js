// Mazos personalizados: importar banco .json, plantilla de ejemplo y exportar fallos en JSON.
// Reutiliza seAiValidate (subject-editor.js) y el almacén de asignaturas propias (SB_STORE_KEY).

function deckDownload(name, obj) {
 const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = name;
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 URL.revokeObjectURL(url);
}

function deckTemplate() {
 return {
  shortName: 'Mi mazo',
  fullName: 'Mi mazo de ejemplo',
  icon: '📚',
  moduleNames: { '1': 'Tema 1: Introducción', '2': 'Tema 2: Redes' },
  questions: [
   { type: 'single', module: 1, topic: '1.1 Conceptos', q: '¿Qué significa CPU?', opts: ['Unidad Central de Proceso', 'Control Principal Unificado', 'Computadora Personal Universal'], ans: [0], exp: 'CPU = Central Processing Unit.', hint: 'Es el "cerebro" del equipo.' },
   { type: 'multi', module: 1, topic: '1.2 Hardware', q: 'Selecciona los dispositivos de entrada.', opts: ['Teclado', 'Monitor', 'Ratón', 'Altavoz'], ans: [0, 2], exp: 'Teclado y ratón introducen datos.', hint: '' },
   { type: 'match', module: 2, topic: '2.1 Protocolos', q: 'Relaciona cada protocolo con su función.', pairs: [{ prompt: 'Resuelve nombres de dominio', ans: 'DNS' }, { prompt: 'Asigna direcciones IP automáticamente', ans: 'DHCP' }], choices: ['DNS', 'DHCP', 'FTP'], exp: 'DNS traduce nombres; DHCP reparte IPs.', hint: '' }
  ],
  cheatSheet: [{ cat: 'all', term: 'CPU', mod: 'Mód. 1', desc: 'Unidad central de proceso.' }]
 };
}

function deckDownloadTemplate() {
 deckDownload('plantilla_mazo_nodo.json', deckTemplate());
 showToast('📄 Plantilla descargada');
}

function deckBuildSubject(raw) {
 const src = Array.isArray(raw) ? { questions: raw } : raw;
 if (!src || typeof src !== 'object' || !Array.isArray(src.questions) || !src.questions.length) {
  throw new Error('El archivo no tiene una lista "questions" con preguntas.');
 }
 const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
 const moduleNames = {};
 if (src.moduleNames && typeof src.moduleNames === 'object') {
  Object.keys(src.moduleNames).forEach(k => { if (/^\d+$/.test(k)) moduleNames[k] = str(String(src.moduleNames[k]), 120); });
 }
 let nMods = Object.keys(moduleNames).length;
 if (!nMods) {
  nMods = Math.max(1, ...src.questions.map(q => parseInt(q && (q.module || q.modulo || q.tema), 10) || 1));
  nMods = Math.min(nMods, 50);
  for (let i = 1; i <= nMods; i++) moduleNames[i] = `Módulo ${i}`;
 }
 const tmp = { questions: [], maxAllModule: nMods, moduleNames, keepIds: true };
 const { ok, bad } = seAiValidate(src.questions, tmp);
 if (!ok.length) throw new Error('Ninguna pregunta es válida' + (bad[0] ? `: ${bad[0].why}` : '.'));
 const topicByIdx = new Map();
 src.questions.forEach(q => { if (q && q.topic) topicByIdx.set(String(q.q || q.question || q.pregunta || '').replace(/^\d+\.\s*/, '').trim(), String(q.topic)); });
 // Se respetan los "id" originales (únicos y > 0); las que no lo traigan reciben max+1, max+2…
 const usedIds = new Set();
 ok.forEach(q => { if (q.id && !usedIds.has(q.id)) usedIds.add(q.id); else delete q.id; });
 let nextId = Math.max(0, ...usedIds);
 ok.forEach((q, i) => {
  if (!q.id) q.id = ++nextId;
  q.q = `${q.id}. ${q.q}`;
  if (q.en && q.en.q) q.en.q = `${q.id}. ${q.en.q}`;
  q.topic = str(topicByIdx.get(q.q.replace(/^\d+\.\s*/, '')) || '', 80) || moduleNames[q.module] || `Módulo ${q.module}`;
 });
 const name = str(src.shortName || src.name || src.nombre, 60) || 'Mazo importado';
 const cats = [{ id: 'all', label: 'Todas' }];
 const cheat = Array.isArray(src.cheatSheet) ? src.cheatSheet.filter(c => c && c.term && c.desc).slice(0, 300).map(c => ({
  cat: str(c.cat, 20) || 'all', term: str(String(c.term), 120), mod: str(String(c.mod || ''), 30), desc: str(String(c.desc), 1500)
 })) : [];
 const usedCats = [...new Set(cheat.map(c => c.cat).filter(c => c !== 'all'))];
 if (Array.isArray(src.cheatSheetCategories)) {
  src.cheatSheetCategories.forEach(c => { if (c && c.id && c.id !== 'all') cats.push({ id: str(String(c.id), 20), label: str(String(c.label || c.id), 40) }); });
 } else usedCats.forEach(c => cats.push({ id: c, label: c }));
 return {
  subject: {
   id: 'u_' + fileSafeName(name, 'mazo').slice(0, 18) + '_' + Date.now().toString(36),
   custom: true, createdAt: Date.now(), sourceFiles: ['mazo .json'],
   shortName: name.length > 28 ? name.slice(0, 27) + '…' : name,
   fullName: str(src.fullName, 100) || name,
   icon: str(src.icon, 4) || '📚', hasStudiedScopeToggle: false,
   defaultMaxModule: nMods, maxAllModule: nMods, moduleNames,
   questions: ok, cheatSheet: cheat, cheatSheetCategories: cats
  },
  skipped: bad.length
 };
}

function importDeckFile(event) {
 const input = event.target;
 const file = input.files && input.files[0];
 input.value = '';
 if (!file) return;
 if (file.size > 5 * 1024 * 1024) { showToast('⚠️ El archivo supera los 5 MB.', 5000); return; }
 const rd = new FileReader();
 rd.onerror = () => showToast('✕ No pude leer el archivo.');
 rd.onload = () => {
  try {
   const raw = JSON.parse(String(rd.result).replace(/^﻿/, ''));
   if (raw && raw.userAccount) throw new Error('Esto parece una copia de progreso, no un mazo. Impórtala desde «Copias de seguridad».');
   const { subject, skipped } = deckBuildSubject(raw);
   const all = sbLoadAll();
   all[subject.id] = subject;
   try { localStorage.setItem(SB_STORE_KEY, JSON.stringify(all)); }
   catch (e) { showToast('⚠️ No hay espacio para guardar el mazo en este dispositivo.', 6000); return; }
   SUBJECTS_DB[subject.id] = subject;
   sbSyncSelects();
   if (typeof renderCustomHeaderDropdowns === 'function') renderCustomHeaderDropdowns();
   if (typeof toggleAppSettingsModal === 'function') toggleAppSettingsModal(false);
   if (typeof appHomeView !== 'undefined') appHomeView = 'subject';
   switchSubject(subject.id);
   if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome();
   showToast(`📚 «${subject.shortName}» importado: ${subject.questions.length} preguntas` + (skipped ? ` (${skipped} descartadas por formato)` : ''), 6000);
  } catch (e) {
   showToast('✕ ' + (e && e.message ? e.message : 'JSON no válido'), 6000);
  }
 };
 rd.readAsText(file);
}

function exportFailedToJson() {
 const sp = getSubjProfile();
 const cfg = getCurrentSubjectConfig();
 const items = getRecentFails(100000).map(({ q, s }) => ({
  id: q.id, module: q.module, topic: q.topic || '', type: q.type, q: q.q,
  lastResult: s.lastResult, lastDate: s.lastDate || null,
  attempts: s.attempts || 0, correct: s.correct || 0, partial: s.partial || 0, wrong: s.wrong || 0,
  lastAnswer: s.lastAnswer || null,
  note: (sp.questionNotes && sp.questionNotes[q.id]) || ''
 }));
 if (!items.length) { showToast('No tienes preguntas falladas que exportar.'); return; }
 const up = getUserProfile();
 deckDownload(`fallos_${cfg.id}_${fileSafeName(up.userName || up.id)}_${getTodayDateStr()}.json`, {
  app: 'nodo', kind: 'failed-questions', subject: cfg.id, user: up.userName || up.id,
  exportedAt: new Date().toISOString(), count: items.length, questions: items
 });
 showToast(`⬇️ Exportadas ${items.length} preguntas falladas (.json)`);
}

Object.assign(window, { deckDownloadTemplate, importDeckFile, exportFailedToJson });
