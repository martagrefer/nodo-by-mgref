// ============================================================================
// v12.4: PANEL "QUÉ REPASAR" — plan de hoy, semáforo de temas y últimos fallos
// ============================================================================
// Caché por render: el panel, la portada y el planificador llaman muchas veces seguidas a
// computeModuleReview(). Se reutiliza el resultado dentro de la misma tarea (se vacía en el siguiente
// microtask) y se invalida al guardar o al corregir, para que nunca se lean datos viejos.
let _rvModCache = null;
function rvInvalidateModCache() { _rvModCache = null; }
function computeModuleReview() {
 let key = '';
 try { key = `${getUserProfile().id}|${getCurrentSubjectConfig().id}|${srTodayNum()}|${srExamDayNum()}`; } catch (e) { key = ''; }
 if (_rvModCache && key && _rvModCache.key === key) return _rvModCache.value;
 const value = computeModuleReviewRaw();
 if (key) {
  _rvModCache = { key, value };
  const clear = () => { if (_rvModCache && _rvModCache.value === value) _rvModCache = null; };
  if (typeof queueMicrotask === 'function') queueMicrotask(clear); else Promise.resolve().then(clear);
 }
 return value;
}
function computeModuleReviewRaw() {
 const cfg = getCurrentSubjectConfig();
 const sp = getSubjProfile();
 const map = {};
 const today = srTodayNum(), exDay = srExamDayNum();
 // Con examen futuro, las ya consolidadas vuelven en repaso espaciado (3-7-14-30 días, como mucho la víspera)
 const preExam = exDay !== null && today < exDay;
 getActiveBankQuestions().forEach(q => {
  const m = q.module;
  if (!map[m]) map[m] = { module: m, name: (cfg.moduleNames[m] || `Tema ${m}`).replace(/^(Módulo|Modulo|Tema)\s*\d+\s*[:.\-–—]\s*/i, ''), total: 0, evaluated: 0, points: 0, fails: 0, traps: 0, unseen: 0, lastTs: 0, failIds: [], trapIds: [], unseenIds: [], allIds: [], pendingIds: [], dueIds: [], reviewIds: [], hits1: 0 };
  const r = map[m];
  r.total++; r.allIds.push(q.id);
  const s = sp.questionStats ? sp.questionStats[q.id] : null;
  if (s && s.attempts > 0) {
   r.evaluated++;
   r.points += typeof s.lastScore === 'number' ? s.lastScore : (s.lastResult === 'correct' ? 1 : 0);
   if (s.lastResult === 'wrong' || s.lastResult === 'partial') { r.fails++; r.failIds.push(q.id); }
   // Vistas y sin fallo pendiente, pero aún sin los aciertos que pide «Módulos estudiados»
   else if (srStreak(s) < PLAN_AUTO_HITS) {
    r.pendingIds.push(q.id);
    // Repaso espaciado: solo «toca» hoy si ya venció su intervalo (1 día tras el primer acierto, como mucho la víspera del examen)
    if (srIsDue(s, today, exDay)) r.dueIds.push(q.id);
   }
   // Consolidadas (×PLAN_AUTO_HITS): antes del examen vuelven cuando vence su intervalo
   else if (preExam && srIsDue(s, today, exDay)) r.reviewIds.push(q.id);
   const k = srStreak(s);
   if (k > 0 && k < PLAN_AUTO_HITS) r.hits1++;
   const ts = s.lastDate ? new Date(s.lastDate).getTime() : 0;
   if (ts > r.lastTs) r.lastTs = ts;
  } else { r.unseen++; r.unseenIds.push(q.id); }
  if (sp.trapQuestions && sp.trapQuestions[q.id]) { r.traps++; r.trapIds.push(q.id); }
 });
 const dsum = typeof smGetDoubtsSummary === 'function' ? smGetDoubtsSummary(cfg.id) : null; // dudas de Modo estudio por tema
 return Object.values(map).map(r => ({ ...r, doubts: dsum ? (dsum.byModule[r.module] || 0) : 0, pct: r.evaluated > 0 ? Math.round((r.points / r.evaluated) * 1000) / 10 : null }));
}

function reviewModuleTag(m) {
 return topicTag(m);
}

// Con fecha de examen, los temas sin estudiar de «Esta semana» (planificador) puntúan más que el resto
const PLAN_WEEK_BONUS = 4;
function plWeekTopicIds(mods) {
 try {
  const pl = plGet();
  const sch = plSchedule(pl, plSortMods(mods));
  return sch.weeks.length ? sch.weeks[0].topics.map(r => String(r.module)) : [];
 } catch (e) { return []; }
}

// ¿Pregunta consolidada (acertada PLAN_AUTO_HITS veces seguidas en días distintos)?
function rvConsolidated(id) {
 const s = (getSubjProfile().questionStats || {})[id];
 return !!(s && s.lastResult === 'correct' && srStreak(s) >= PLAN_AUTO_HITS);
}
// ¿Se ha respondido esta pregunta hoy (cualquier resultado)?
function rvAnsweredToday(id) {
 const s = (getSubjProfile().questionStats || {})[id];
 return !!(s && s.lastDate && srDayNum(s.lastDate) === srTodayNum());
}
// Tandas del plan de hoy ya completadas hoy (sale del historial: no hace falta guardar nada más)
function rvPlanDoneToday() {
 const h = getSubjProfile().attemptsHistory || [];
 const t = srTodayNum();
 let tandas = 0, preg = 0;
 h.forEach(a => {
  if (a && /^Plan de hoy/.test(a.label || '') && srDayNum(a.date) === t) {
   tandas++;
   preg += ((a.correct || 0) + (a.partial || 0) + (a.wrong || 0)) || a.total || 0;
  }
 });
 return { tandas, preg };
}
// Cuota diaria: preguntas del plan que tocan hoy repartidas hasta el examen (o 10 = una tanda sin fecha)
// La cuota se calcula una vez al empezar el día y se guarda en sp.planner.daily: no baja mientras vas
// respondiendo. Se recalcula sola al cambiar de día, de fecha de examen o de días de estudio por semana.
function rvDailyKey(pl) { return `${pl.examDate || ''}|${plStudyDays(pl).join('')}`; }
function rvDailyCompute() {
 try {
  const pl = plGet();
  const sch = plSchedule(pl, computeModuleReview());
  // Día de descanso (con fecha de examen): sin objetivo; lo de hoy se suma al próximo día de estudio,
  // porque las preguntas por día de cada bloque se cuentan solo sobre los días de estudio que quedan.
  if (sch.days > 1 && sch.weeks && sch.weeks.length && !plIsStudyDay(pl)) return 0;
  const wk = sch.weeks && sch.weeks[0];
  // Con bloque de estudio: lo que pide el planificador (sin tope; el aviso de «demasiadas» es solo un aviso)
  if (wk && wk.perDay && !plFinalStretch(pl, sch.days)) return Math.max(10, wk.perDay);
  // Repaso final, víspera/día del examen o sin fecha: lo que realmente queda por tocar hoy (fallos, trampas,
  // repasos y sin ver), repartido entre los días de estudio que quedan de ese bloque
  const left = computeTodayPlanAll(computeModuleReview(), getSubjectGoal()).reduce((t, m) => t + Math.max(0, m.avail || 0), 0);
  if (!(sch.days > 1 && wk)) return Math.max(10, sch.days === null ? Math.min(PLAN_MAX_DAILY, left) : left);
  return Math.max(10, Math.ceil(left / Math.max(1, wk.sd)));
 } catch (e) { return 10; }
}
function rvDailyTarget() {
 try {
  const pl = plGet(), today = getTodayDateStr(), key = rvDailyKey(pl);
  const d = pl.daily;
  if (d && d.date === today && d.key === key && Number(d.target) >= 0) return Number(d.target);
  const target = rvDailyCompute();
  pl.daily = { date: today, done: 0, target, key };
  return target;
 } catch (e) { return 10; }
}
function rvDailyState() {
 const d = rvPlanDoneToday();
 const target = rvDailyTarget();
 return { done: d.preg, tandas: d.tandas, target, met: d.preg >= target, rest: target === 0 };
}
// Se guarda en sp.planner.daily al terminar una tanda del plan (la fuente de verdad sigue siendo el historial)
function rvPlanDailySave() {
 try {
  const ds = rvDailyState();
  plGet().daily = { date: getTodayDateStr(), done: ds.done, target: ds.target, key: rvDailyKey(plGet()) };
  saveState();
 } catch (e) { /* no crítico */ }
}
const _plBaseLogAttempt = logAttemptToHistory;
logAttemptToHistory = function(isExamMode) {
 const entry = _plBaseLogAttempt.apply(this, arguments);
 try { if (entry && /^Plan de hoy/.test(entry.label || '')) rvPlanDailySave(); } catch (e) { /* no crítico */ }
 return entry;
};
// Avance del plan: lo hecho hoy y el avance real hacia «estudiado»
// Texto claro de «dominadas»: acertadas PLAN_AUTO_HITS veces seguidas en días distintos
function rvConsolText(n, tot) {
 return `Dominadas: ${n} de ${tot} (${PLAN_AUTO_HITS} aciertos seguidos, en días distintos)`;
}
function rvProgressCountsText(mods, goal) {
 const tot = mods.reduce((a, m) => a + m.total, 0);
 const seen = mods.reduce((a, m) => a + m.evaluated, 0);
 const ok2 = mods.reduce((a, m) => a + plMastered(m), 0);
 const good = mods.filter(m => m.pct !== null && m.pct >= goal).length;
 return tot ? `${seen}/${tot} preguntas vistas · ${rvConsolText(ok2, tot)}` + (good ? ` · ${good} tema${good > 1 ? 's' : ''} por encima del ${goal} %` : '') : '';
}
function rvTodayStatusText(mods, plan, goal) {
 const ds = rvDailyState();
 const ok2 = (mods || []).reduce((a, m) => a + plMastered(m), 0);
 const parts = [];
 if (ds.rest) parts.push(ds.done ? `😴 Hoy es día de descanso (llevas ${ds.done} preg. extra)` : '😴 Hoy es día de descanso: lo que toque pasa a tu próximo día de estudio');
 else if (ds.done) parts.push(ds.met ? `✓ Objetivo de hoy cumplido (${ds.done}/${ds.target} preg.)` : `Hoy: ${ds.done}/${ds.target} preg.`);
 if (ok2) parts.push(rvConsolText(ok2, (mods || []).reduce((a, m) => a + m.total, 0)));
 try { const pl = plGet(), dl = plDaysLeft(pl); if (dl !== null && dl >= 0 && dl <= 1) parts.push(pl.finalOff ? 'Repaso final desactivado: también preguntas nuevas' : '🏁 Repaso final: solo fallos y repasos'); } catch (e) { /* no crítico */ }
 return parts.join(' · ');
}
function rvStatusP(mods, plan, goal) {
 const t = rvTodayStatusText(mods, plan, goal);
 return t ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">${escapeHtml(t)}</p>` : '';
}

// Todos los temas con algo que repasar hoy, de más a menos prioritario (el plan usa los 2 primeros)
function computeTodayPlanAll(mods, goal) {
 const now = Date.now();
 const sp = getSubjProfile();
 let daysLeft = null;
 try { daysLeft = plDaysLeft(plGet()); if (daysLeft !== null && daysLeft < 0) daysLeft = null; } catch (e) { daysLeft = null; }
 const studied = (sp.planner && sp.planner.studied) || {};
 const finalStretch = plFinalStretch(plGet(), daysLeft);
 const weekIds = plWeekTopicIds(mods);
 const scored = mods.map(m => {
  const st = studied[m.module];
  const pend = st && !st.off ? 0 : (m.dueIds || []).length;
  const days = m.lastTs ? (now - m.lastTs) / 86400000 : 0;
  const spacing = m.lastTs ? Math.min(3, Math.log2(1 + days)) : 0;
  const weak = m.pct !== null && m.pct < goal ? (goal - m.pct) / 10 : 0;
  const inWeek = !finalStretch && weekIds.includes(String(m.module)); // en la víspera y el día del examen no hay «esta semana»
  // Una fallada o trampa que ya se ha preguntado hoy no vuelve a entrar en el plan de hoy (vuelve mañana):
  // así una parcial o una trampa no mantiene al tema en bucle el mismo día.
  const failIdsOpen = m.failIds.filter(id => !rvAnsweredToday(id));
  // Una trampa ya consolidada (×PLAN_AUTO_HITS seguidas) deja de mantener el tema en urgencia máxima
  const trapIdsOpen = m.trapIds.filter(id => !rvAnsweredToday(id) && !rvConsolidated(id));
  const fOpen = failIdsOpen.length, tOpen = trapIdsOpen.length;
  // Víspera y día del examen: no se empiezan preguntas nuevas (solo fallos, trampas y repasos)
  const unseenIds = finalStretch ? [] : m.unseenIds;
  const unseenN = unseenIds.length;
  const rev = (m.reviewIds || []).length;
  // Cuanto menos queda para el examen, más pesa empezar lo que no se ha visto y rematar los temas
  // a punto de cerrarse (los que ya tienen casi todas las preguntas con 2 aciertos y algo que tocar hoy).
  const urg = daysLeft === null ? 1.3 : 1 + Math.max(0, Math.min(14, 14 - daysLeft)) / 14;
  const missing = Math.max(0, m.total - plMastered(m));
  const canAdvance = fOpen > 0 || unseenN > 0 || pend > 0;
  const nearClose = !(st && !st.off) && canAdvance && missing > 0 && missing <= 3;
  const closeBonus = nearClose ? (4 - missing) * 1.5 * urg : 0;
  const score = fOpen * 3 + tOpen * 2 + weak + spacing + Math.min(3, unseenN * 0.5) * (daysLeft !== null && daysLeft <= 7 ? urg : 1) + Math.min(2, pend * 0.3) + Math.min(2, rev * 0.3) + (inWeek ? PLAN_WEEK_BONUS : 0) + closeBonus + Math.min(3, (m.doubts || 0) * 0.5);
  const reasons = [];
  if (inWeek) reasons.push('toca esta semana');
  if (nearClose) reasons.push(missing === 1 ? 'te falta 1 pregunta para darlo por estudiado' : `te faltan ${missing} preguntas para darlo por estudiado`);
  if (fOpen) reasons.push(`${fOpen} fallo(s) por dominar`);
  if (m.pct !== null && m.pct < goal) reasons.push(`${formatPctEs(m.pct)} de acierto (último intento)`);
  if (tOpen) reasons.push(`${tOpen} trampa(s)`);
  if (m.lastTs && days >= 3) reasons.push(`sin repasar desde hace ${Math.floor(days)} días`);
  if (m.doubts) reasons.push(`${m.doubts} duda${m.doubts === 1 ? '' : 's'} en apuntes`);
  if (unseenN) reasons.push(`${unseenN} sin ver`);
  if (pend) reasons.push(`${pend} por consolidar hoy`);
  if (rev) reasons.push(`${rev} consolidada${rev === 1 ? '' : 's'} que repasar antes del examen`);
  // Solo entra un tema con algo que repasar de verdad: el espaciado, el % bajo o el bonus de «Esta semana»
  // solos no bastan (si no, con todo dominado el plan arrancaba preguntas ya acertadas).
  const actionable = fOpen > 0 || tOpen > 0 || unseenN > 0 || pend > 0 || rev > 0;
  // Niveles: 0 = fallos, trampas o tema de «Esta semana»; 1 = preguntas sin ver; 2 = solo consolidar ×2.
  // El bonus de «a punto de cerrarse» solo desempata dentro de su nivel.
  const tier = (fOpen > 0 || tOpen > 0 || inWeek) ? 0 : (unseenN > 0 ? 1 : 2);
  // Preguntas que este tema aporta hoy al plan (sirve para llenar la cuota diaria)
  const avail = new Set([...failIdsOpen, ...trapIdsOpen, ...unseenIds, ...((st && !st.off) ? [] : (m.dueIds || [])), ...(m.reviewIds || [])]).size;
  return { ...m, failIds: failIdsOpen, trapIds: trapIdsOpen, unseenIds, unseen: unseenN, avail, score: actionable ? score : 0, reasons, inWeek, tier };
 }).filter(m => m.score > 0).sort((a, b) => a.tier - b.tier || b.score - a.score);
 return scored;
}
// Plan de hoy: los temas por orden de prioridad que caben hasta llenar lo que queda de la cuota diaria
// (mínimo PLAN_MIN_TOPICS, máximo PLAN_MAX_TOPICS). Con menos de 14 días al examen se reserva al menos 1 hueco
// para un tema con preguntas sin ver (en la víspera y el día del examen no se empiezan preguntas nuevas).
const PLAN_MIN_TOPICS = 2, PLAN_MAX_TOPICS = 8, PLAN_RESERVE_DAYS = 14;
function rvPlanQuotaLeft() {
 try { const ds = rvDailyState(); return Math.max(0, ds.target - ds.done); } catch (e) { return 10; }
}
function computeTodayPlan(mods, goal, allIn) {
 const all = allIn || computeTodayPlanAll(mods, goal);
 const quota = rvPlanQuotaLeft();
 const sel = [];
 let sum = 0;
 for (const m of all) {
  if (sel.length >= PLAN_MAX_TOPICS) break;
  if (sel.length >= PLAN_MIN_TOPICS && sum >= quota) break;
  sel.push(m); sum += Math.max(1, m.avail || 0);
 }
 let dl = null;
 try { dl = plDaysLeft(plGet()); } catch (e) { dl = null; }
 if (dl !== null && dl >= 0 && !plFinalStretch(plGet(), dl) && dl < PLAN_RESERVE_DAYS && sel.length && !sel.some(m => m.unseen > 0)) {
  const extra = all.find(m => !sel.includes(m) && m.unseen > 0);
  if (extra) sel[sel.length - 1] = { ...extra, reserved: true };
 }
 return sel;
}

const SR_DAILY_MAX = 10; // repasos espaciados como máximo por tanda del plan (evita la avalancha con datos antiguos)

async function startReviewSession(ids, label) {
 const uniq = Array.from(new Set(ids)).filter(id => getQuestionById(id));
 if (uniq.length === 0) { showToast('No hay preguntas que repasar aquí.'); return; }
 if (!(await confirmAbandonExamIfNeeded())) return;
 toggleUserProfileModal(false);
 stopTimer();
 const st = getState();
 st.mode = 'practice';
 st.sessionLabel = label;
 st.sessionStartedAt = Date.now();
 st.sessionSavedToHistory = false;
 st.historyEntryId = null;
 st.examSubmitted = false;
 st.practiceCompleted = false;
 st.resultsCardDismissed = false;
 st.sessionIds = shuffleArray(uniq);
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
 if (typeof hideAppHome === 'function') hideAppHome();
 renderAll();
 window.scrollTo({ top: 0, behavior: 'smooth' });
 showToast(`🎯 ${label}`);
}

function rvPracticeModule(m) {
 const r = computeModuleReview().find(x => String(x.module) === String(m));
 if (!r) return;
 const traps = r.trapIds.filter(id => !rvConsolidated(id)); // trampas ya consolidadas: no se repiten aquí
 const ids = r.failIds.length ? [...r.failIds, ...traps] : r.allIds;
 startReviewSession(ids, `Repaso ${reviewModuleTag(r.module)}: ${r.name} (${new Set(ids).size} preg.)`);
}

const PLAN_MIN_BLOCK = 8; // una tanda del plan nunca baja de ~8 preguntas si quedan más en otros temas
function rvPlanIds(plan, target) {
 const goalN = target || 10;
 let ids = [];
 plan.forEach(m => { ids.push(...m.failIds, ...m.trapIds); });
 ids = Array.from(new Set(ids));
 // Se intercalan preguntas nuevas con las acertadas menos de PLAN_AUTO_HITS veces (las más antiguas
 // primero): si no, el plan nunca vuelve a ellas y «Módulos estudiados» no avanza.
 const qs = getSubjProfile().questionStats || {};
 const lastTs = id => (qs[id] && qs[id].lastDate ? Date.parse(qs[id].lastDate) || 0 : 0);
 const unseen = shuffleArray(plan.flatMap(m => m.unseenIds));
 // Los temas marcados como estudiados no vuelven a pedir las ya acertadas (solo fallos, trampas y sin ver)
 const studied = (getSubjProfile().planner || {}).studied || {};
 // Solo las que tocan hoy (repaso espaciado), las más atrasadas primero y como mucho SR_DAILY_MAX
 const pending = shuffleArray([...plan.filter(m => !(studied[m.module] && !studied[m.module].off)).flatMap(m => m.dueIds || []), ...plan.flatMap(m => m.reviewIds || [])]).sort((a, b) => lastTs(a) - lastTs(b)).slice(0, SR_DAILY_MAX);
 while (ids.length < goalN && (unseen.length || pending.length)) {
  if (pending.length) ids.push(pending.shift());
  if (ids.length < goalN && unseen.length) ids.push(unseen.shift());
 }
 return ids;
}
function rvStartPlan() {
 const goal = getSubjectGoal();
 const all = computeTodayPlanAll(computeModuleReview(), goal);
 if (!all.length) { showToast('¡No hay nada pendiente! Todo está por encima de tu objetivo.'); return; }
 // Los mismos temas que enseña la lista de Inicio (llenan la cuota que queda de hoy); tanda de 10 a 25 preguntas
 const sel = computeTodayPlan(null, goal, all);
 const tanda = Math.max(10, Math.min(25, rvPlanQuotaLeft()));
 let k = sel.length, plan = sel, ids = rvPlanIds(plan, tanda);
 // Si aun así no llega a ~8 preguntas se añaden los siguientes temas
 while (ids.length < PLAN_MIN_BLOCK && k < all.length) { k++; plan = sel.concat(all.filter(m => !sel.some(x => x.module === m.module)).slice(0, k - sel.length)); ids = rvPlanIds(plan, tanda); }
 // Hueco reservado: al menos 3 preguntas sin ver del tema reservado entran en la tanda
 const res = plan.find(m => m.reserved);
 if (res) ids = Array.from(new Set([...shuffleArray(res.unseenIds).slice(0, 3), ...ids]));
 if (!ids.length) {
  // Víspera y día del examen: nada de preguntas nuevas, ni siquiera de relleno
  const dl = plDaysLeft(plGet()), qs0 = getSubjProfile().questionStats || {};
  ids = plan.flatMap(m => m.allIds).filter(id => dl === null || !plFinalStretch(plGet(), dl) || (qs0[id] && qs0[id].attempts > 0));
 }
 if (!ids.length) { showToast('Hoy no quedan preguntas del plan: repasa tus fallos y las chuletas.'); return; }
 ids = ids.slice(0, 25);
 startReviewSession(ids, `Plan de hoy: ${plan.map(m => reviewModuleTag(m.module)).join(' + ')} (${ids.length} preg.)`);
}

// Próximo repaso espaciado pendiente (para «Todo al día»): { days, n } o null
function srNextDue(mods) {
 const sp = getSubjProfile();
 const qs = sp.questionStats || {};
 const studied = (sp.planner && sp.planner.studied) || {};
 const today = srTodayNum(), exDay = srExamDayNum();
 let best = null, n = 0;
 (mods || computeModuleReview()).forEach(m => {
  const ids = studied[m.module] && !studied[m.module].off ? [] : (m.pendingIds || []).slice();
  // Antes del examen, también las consolidadas (su repaso espaciado no pasa de la víspera)
  if (exDay !== null && today < exDay) (m.allIds || []).forEach(id => { if (rvConsolidated(id)) ids.push(id); });
  ids.forEach(id => {
   const d = srDueDayNum(qs[id], exDay);
   if (d === null || d <= today || (exDay !== null && d >= exDay && rvConsolidated(id))) return;
   if (best === null || d < best) { best = d; n = 1; } else if (d === best) n++;
  });
 });
 return best === null ? null : { days: best - today, n };
}
function srNextDueText(mods) {
 const nx = srNextDue(mods);
 if (!nx) return '';
 const when = nx.days === 1 ? 'Mañana' : `Dentro de ${nx.days} días`;
 return `${when} vuelve${nx.n === 1 ? '' : 'n'} ${nx.n} pregunta${nx.n === 1 ? '' : 's'} para repasar.`;
}

// Aviso bajo «Empezar el plan»: qué incluye el plan de hoy
function rvPlanStudiedNoteText(n) {
 const plan = computeTodayPlan(computeModuleReview(), getSubjectGoal());
 const k = typeof n === 'number' ? n : plan.length;
 const head = plan.some(m => m.inWeek) ? 'tus temas de esta semana y tus fallos' : (k === 1 ? 'tu tema más urgente' : `tus ${k} temas más urgentes`);
 const left = rvPlanQuotaLeft();
 const cuota = left > 0 ? ` · cuota de hoy ≈${left} preg.` : '';
 const res = plan.some(m => m.reserved) ? ' Incluye un tema con preguntas sin ver.' : '';
 return `Hoy: ${head} (fallos y preguntas nuevas)${cuota}.${res}`;
}

function getRecentFails(limit = 10) {
 const sp = getSubjProfile();
 return getActiveBankQuestions()
  .map(q => ({ q, s: sp.questionStats ? sp.questionStats[q.id] : null }))
  .filter(x => x.s && (x.s.lastResult === 'wrong' || x.s.lastResult === 'partial'))
  .sort((a, b) => new Date(b.s.lastDate || 0) - new Date(a.s.lastDate || 0))
  .slice(0, limit);
}

function rvStartRecentFails() {
 const items = getRecentFails(10);
 startReviewSession(items.map(x => x.q.id), `Mis últimos fallos (${items.length} preg.)`);
}

function describeStoredAnswer(q, lastAnswer) {
 if (!Array.isArray(lastAnswer)) return null;
 if (q.type === 'match') {
  const parts = q.pairs.map((p, i) => {
   const ci = lastAnswer[i];
   const chosen = typeof ci === 'number' && ci >= 0 ? q.choices[ci] : '';
   const ok = (chosen || '') === (p.ans || '');
   return `<li class="${ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}">${ok ? '✓' : '✕'} ${formatRichText(p.prompt)} → <strong>${chosen ? formatRichText(chosen) : '(vacía)'}</strong></li>`;
  }).join('');
  return `<ul class="space-y-0.5 pl-1">${parts}</ul>`;
 }
 if (!lastAnswer.length) return null;
 return lastAnswer.map(i => `<span class="${q.ans.includes(i) ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'} font-semibold">${q.ans.includes(i) ? '✓' : '✕'} ${formatRichText(q.opts[i] || '')}</span>`).join('<br>');
}

function describeCorrectAnswer(q) {
 if (q.type === 'match') {
  return `<ul class="space-y-0.5 pl-1">${q.pairs.map(p => `<li>${formatRichText(p.prompt)} → <strong>${p.ans ? formatRichText(p.ans) : '(se deja vacía)'}</strong></li>`).join('')}</ul>`;
 }
 return q.ans.map(i => `<span class="font-semibold">✓ ${formatRichText(q.opts[i] || '')}</span>`).join('<br>');
}

function renderReviewPanel() {
 const wrap = document.getElementById('prof-review');
 if (!wrap) return;
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const goal = getSubjectGoal(null, up);
 const mods = computeModuleReview();
 const anyData = mods.some(m => m.evaluated > 0);

 // --- Plan de hoy ---
 const plan = computeTodayPlan(mods, goal);
 const planHtml = plan.length
  ? `<ul class="space-y-1.5 my-2">${plan.map(m => `<li class="text-xs sm:text-sm"><strong class="font-mono text-indigo-700 dark:text-indigo-300">${reviewModuleTag(m.module)}</strong> ${escapeHtml(m.name)} <span class="text-slate-500 dark:text-slate-400">— ${escapeHtml(m.reasons.join(' · '))}</span></li>`).join('')}</ul>
     <div class="flex items-center gap-3"><button type="button" onclick="rvStartPlan()" class="px-3.5 py-1.5 rounded-xl ${rvDailyState().met ? 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100' : 'bg-indigo-600 hover:bg-indigo-500 text-white'} text-xs font-bold shadow-sm transition">${rvDailyState().met ? '➕ Hacer bloque extra de hoy' : '▶ Empezar el plan de hoy'}</button><p class="text-[11px] text-slate-500 dark:text-slate-400 flex-1">${escapeHtml(rvPlanStudiedNoteText(plan.length))}</p></div>${rvStatusP(mods, plan, goal)}`
  : `<p class="text-xs text-slate-600 dark:text-slate-300 my-1">🎉 ${rvPlanDoneToday().preg ? '¡Plan de hoy al día!' : 'No hay nada pendiente: todos los temas están por encima de tu objetivo (' + goal + '%).'}${srNextDueText(mods) ? ' ' + escapeHtml(srNextDueText(mods)) : ''}</p>${rvStatusP(mods, plan, goal)}`;

 // --- Semáforo ---
 const weak = mods.filter(m => m.evaluated > 0 && (m.fails > 0 || m.pct < goal))
  .sort((a, b) => a.pct - b.pct || b.fails - a.fails);
 const semRows = weak.map(m => {
  const color = m.pct < 50 ? '#f43f5e' : (m.pct < goal ? '#f59e0b' : '#10b981');
  const label = m.pct < 50 ? 'Crítico' : (m.pct < goal ? 'Por debajo del objetivo' : 'Bien, con fallos sueltos');
  return `<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
   <div class="flex items-center gap-2 min-w-0">
    <span class="rv-dot" style="background:${color}" title="${label}" aria-label="${label}"></span>
    <span class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"><span class="font-mono text-cyan-600 dark:text-cyan-400">${reviewModuleTag(m.module)}</span> ${escapeHtml(m.name)}</span>
   </div>
   <div class="flex items-center gap-2 shrink-0">
    ${typeof smDoubtPill === 'function' ? smDoubtPill(m) : ''}<span class="text-[11px] font-mono text-slate-500 dark:text-slate-400">${formatPctEs(m.pct)} · ✕ ${m.fails}${m.unseen ? ` · 🆕 ${m.unseen}` : ''}</span>
    <button type="button" onclick="rvPracticeModule(${m.module})" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold transition">Practicar</button>
   </div>
  </div>`;
 }).join('');
 const semHtml = !anyData
  ? `<p class="text-xs text-slate-500 dark:text-slate-400">Cuando corrijas algunas preguntas, aquí verás qué temas flojean.</p>`
  : (weak.length ? `<div class="space-y-1.5 max-h-64 overflow-y-auto pr-1">${semRows}</div>` : `<p class="text-xs text-emerald-700 dark:text-emerald-300">✓ Ningún tema por debajo de tu objetivo y sin fallos pendientes.</p>`);

 // --- Últimos fallos ---
 const fails = getRecentFails(10);
 const failCards = fails.map(({ q, s }) => {
  const when = s.lastDate ? new Date(s.lastDate).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) : '';
  const icon = s.lastResult === 'partial' ? '◐' : '✕';
  const qText = q.q.replace(/^\d+\.\s*/, '');
  const yours = describeStoredAnswer(q, s.lastAnswer);
  let whyHtml = '';
  if (Array.isArray(s.lastAnswer)) {
   const ans = q.type === 'match' ? s.lastAnswer.map(ci => (typeof ci === 'number' && ci >= 0 ? q.choices[ci] : '')) : s.lastAnswer;
   const items = getWrongWhyItems(q, ans).filter(it => it.why);
   if (items.length) whyHtml = `<div class="mt-2"><div class="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-1">✕ Por qué no es correcta tu respuesta</div><ul class="list-disc pl-4 space-y-1">${items.map(it => `<li>${it.where ? `«${formatRichText(it.chosen)}» en «${formatRichText(it.where.length > 70 ? it.where.slice(0, 67) + '…' : it.where)}»` : `«${formatRichText(it.chosen)}»`}: ${formatRichText(it.why)}</li>`).join('')}</ul></div>`;
  }
  return `<details class="rv-fail rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
   <summary class="p-2.5 flex items-start gap-2 text-xs">
    <span class="rv-chev text-slate-400">▶</span>
    <span class="font-bold ${s.lastResult === 'partial' ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}">${icon}</span>
    <span class="font-mono text-cyan-600 dark:text-cyan-400 shrink-0">#${q.id}</span>
    <span class="text-slate-700 dark:text-slate-200 flex-1">${formatRichText(qText.length > 110 ? qText.slice(0, 107) + '…' : qText)}</span>
    <span class="font-mono text-slate-400 shrink-0">${when}</span>
   </summary>
   <div class="px-3 pb-3 pt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300 space-y-2 border-t border-slate-200 dark:border-slate-800">
    <p class="font-semibold text-slate-900 dark:text-slate-100 pt-2">${formatRichText(qText)}</p>
    <div><div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Tu respuesta</div>${yours || '<em class="text-slate-500">No guardada (este fallo es anterior a la v12.4).</em>'}</div>
    <div><div class="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-0.5">Respuesta correcta</div>${describeCorrectAnswer(q)}</div>
    ${whyHtml}
    ${q.exp ? `<p class="text-slate-600 dark:text-slate-400"><strong>Explicación:</strong> ${formatRichText(q.exp)}</p>` : ''}
   </div>
  </details>`;
 }).join('');
 const failsHtml = fails.length
  ? `<div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">${failCards}</div>
     <button type="button" onclick="rvStartRecentFails()" class="mt-2 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition">🔁 Repasar estos ${fails.length}</button>`
  : `<p class="text-xs text-slate-500 dark:text-slate-400">No tienes fallos pendientes en ${escapeHtml(cfg.shortName)}. 👏</p>`;

 wrap.innerHTML = `
  <div class="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25">
   <h4 class="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">📅 Plan de repaso de hoy</h4>
   ${planHtml}
  </div>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
   <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
    <div class="flex items-center justify-between mb-2">
     <h4 class="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">🚦 Temas que repasar</h4>
     <span class="text-[10px] text-slate-500 dark:text-slate-400">objetivo ${goal}%</span>
    </div>
    ${semHtml}
   </div>
   <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
    <h4 class="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">🧾 Mis últimos fallos</h4>
    ${failsHtml}
   </div>
  </div>`;
}

// ============================================================================
// v2.10: PLANIFICACIÓN DE LA ASIGNATURA — fecha de examen, temas estudiados
// (a mano o solos al llegar al 75 %) y reparto por semanas de los pendientes.
// Se guarda en el perfil de la asignatura: sp.planner = { examDate, studied }
// ============================================================================
const PLAN_AUTO_PCT = 75;
// Repaso final: la víspera y el día del examen solo fallos, trampas y repasos (sin preguntas nuevas).
// Se puede desactivar por asignatura (pl.finalOff) si se empieza a estudiar con menos de 48 h.
function plFinalStretch(pl, days) {
 const d = days === undefined ? plDaysLeft(pl) : days;
 return d !== null && d >= 0 && d <= 1 && !pl.finalOff;
}
function plToggleFinal(on) {
 const pl = plGet();
 if (on) delete pl.finalOff; else pl.finalOff = true;
 delete pl.split;
 plRefresh();
}
function plGet() {
 const sp = getSubjProfile();
 if (!sp.planner || typeof sp.planner !== 'object') sp.planner = { examDate: '', studied: {} };
 if (!sp.planner.studied || typeof sp.planner.studied !== 'object') sp.planner.studied = {};
 return sp.planner;
}
// Versión de la lógica del plan: al subirla, el reparto y la cuota guardados se rehacen una vez en cada dispositivo
const PL_LOGIC_V = 1;
// Huella del banco de una asignatura (preguntas por tema y nombres de tema): si cambia, el plan guardado queda desfasado
function plBankSig(sid) {
 try {
  const cfg = SUBJECTS_DB[sid];
  if (!cfg) return '';
  const n = {};
  (cfg.questions || []).forEach(q => { n[q.module] = (n[q.module] || 0) + 1; });
  const s = Object.keys(n).sort().map(m => `${m}:${n[m]}:${(cfg.moduleNames && cfg.moduleNames[m]) || ''}`).join('|');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
 } catch (e) { return ''; }
}
// Rehace lo derivado del plan (reparto por bloques y cuota de hoy). No toca fecha, días de estudio, repaso final ni temas marcados a mano.
// modo: 'force' siempre; 'logic' solo si cambió la versión de la lógica; sin modo: si cambió la lógica o el banco.
function plResync(sid, mode) {
 try {
  const up = getUserProfile();
  const id = sid || getCurrentSubjectConfig().id;
  const sp = up.subjects && up.subjects[id];
  if (!sp || !sp.planner || typeof sp.planner !== 'object') return false;
  const pl = sp.planner;
  const sig = plBankSig(id);
  const stale = pl.logicV !== PL_LOGIC_V || (mode !== 'logic' && pl.sig !== sig);
  if (mode !== 'force' && !stale) return false;
  const had = !!(pl.split || pl.daily);
  delete pl.split; delete pl.daily;
  pl.logicV = PL_LOGIC_V;
  if (mode !== 'logic') pl.sig = sig;
  if (id === getCurrentSubjectConfig().id) plAutoSync();
  saveState();
  return had;
 } catch (e) { return false; }
}
function plResyncAll(mode) {
 try { Object.keys(getUserProfile().subjects || {}).forEach(id => plResync(id, mode)); } catch (e) { /* no crítico */ }
}
// Tras cambiar el banco o los temas de una asignatura: recalcula solo si de verdad cambió y avisa
function plResyncAfterEdit(sid) {
  const had = plResync(sid);
  if (had && typeof showToast === 'function') showToast('🔄 Plan actualizado con tus cambios');
  return had;
}
function plResyncManual() {
 plResync(null, 'force');
 try { renderPlanner(); } catch (e) { /* nada */ }
 try { if (typeof isAppHomeOpen === 'function' && isAppHomeOpen()) renderAppHome(); } catch (e) { /* nada */ }
 showToast('🔄 Plan recalculado');
}
// Días de estudio concretos (0 = domingo … 6 = sábado, como Date.getDay). Sin ajustar = todos.
// Las copias antiguas solo guardaban cuántos días por semana (weekDays): se traducen a días fijos.
const PL_WD_DEFAULT = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const PL_DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];
const PL_DOW_SHORT = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 0: 'D' };
const PL_DOW_LONG = { 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado', 0: 'domingo' };
function plStudyDays(pl) {
 pl = pl || plGet();
 if (Array.isArray(pl.studyDays)) {
  const a = [...new Set(pl.studyDays.filter(n => Number.isInteger(n) && n >= 0 && n <= 6))];
  if (a.length) return a.sort((x, y) => x - y);
 }
 const n = Number(pl.weekDays);
 if (Number.isInteger(n) && PL_WD_DEFAULT[n]) return PL_WD_DEFAULT[n].slice();
 return [0, 1, 2, 3, 4, 5, 6];
}
function plWeekDays(pl) { return plStudyDays(pl).length; }
function plIsStudyDay(pl, d) { return plStudyDays(pl).includes((d || plToday()).getDay()); }
// Días de estudio entre start y start + nd - 1 (con `all`, todos cuentan)
function plCountStudy(sdays, start, nd, all) {
 if (all || sdays.length >= 7) return nd;
 let c = 0;
 const d = new Date(start);
 for (let i = 0; i < nd; i++) { if (sdays.includes(d.getDay())) c++; d.setDate(d.getDate() + 1); }
 return c;
}
function plToggleStudyDay(dow) {
 const pl = plGet();
 const s = new Set(plStudyDays(pl));
 if (s.has(dow)) {
  if (s.size <= 1) { showToast('Deja al menos un día de estudio a la semana'); return; }
  s.delete(dow);
 } else s.add(dow);
 delete pl.weekDays;
 if (s.size >= 7) delete pl.studyDays; else pl.studyDays = [...s].sort((x, y) => x - y);
 delete pl.split; // cambia el reparto por fechas
 plRefresh();
}
function plIsStudied(pl, m) { const s = pl.studied[m]; return !!(s && !s.off); }
// v2.12: un tema se marca solo cuando TODAS sus preguntas llevan PLAN_AUTO_HITS aciertos seguidos (en días
// distintos: un segundo acierto el mismo día no suma) y ninguna está fallada ahora. En estadísticas
// anteriores al repaso espaciado (sin `streak`) cuentan los aciertos totales, como antes.
const PLAN_AUTO_HITS = 2;
function plMastered(r) {
 const sp = getSubjProfile();
 const qs = sp.questionStats || {};
 return (r.allIds || []).filter(id => qs[id] && qs[id].lastResult === 'correct' && srStreak(qs[id]) >= PLAN_AUTO_HITS).length;
}
function plMeetsAuto(r) { return r.total > 0 && plMastered(r) >= r.total; }
function plSortMods(mods) { return mods.slice().sort((a, b) => String(a.module).localeCompare(String(b.module), undefined, { numeric: true })); }
let plDirty = false;
function plAutoSync() {
 const pl = plGet();
 const added = [];
 computeModuleReview().forEach(r => {
  const s = pl.studied[r.module];
  // Las marcas automáticas antiguas (regla del 75 %) se retiran si no cumplen la regla nueva
  if (s && !s.off && s.auto && !plMeetsAuto(r)) { delete pl.studied[r.module]; plDirty = true; return; }
  if (s && !s.off) return;
  // Si lo desmarcaste a mano, solo vuelve a marcarse con respuestas posteriores
  if (s && s.off && !(r.lastTs > (Date.parse(s.at) || 0))) return;
  if (plMeetsAuto(r)) {
   pl.studied[r.module] = { at: new Date().toISOString(), auto: true, pct: r.pct };
   added.push(r);
  }
 });
 if (plDirty) { plDirty = false; saveState(); }
 return added;
}
function plToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
function plParse(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function plDaysLeft(pl) { const d = plParse(pl.examDate); return d ? Math.round((d - plToday()) / 86400000) : null; }
function plFmt(d) { return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''); }

// «Necesidad» de un tema pendiente: misma ponderación que el plan de hoy (fallos, trampas,
// % por debajo de la meta, sin ver y por consolidar) pero sin el espaciado por días, que
// no depende del examen. Así «Esta semana» sigue lo que el plan de hoy prioriza.
function plNeed(r, goal) {
 const weak = r.pct !== null && r.pct < goal ? (goal - r.pct) / 10 : 0;
 // Las trampas ya consolidadas (×PLAN_AUTO_HITS seguidas) no cuentan: no deben mantener el tema arriba
 const traps = Array.isArray(r.trapIds) ? r.trapIds.filter(id => !rvConsolidated(id)).length : r.traps;
 return r.fails * 3 + traps * 2 + weak + Math.min(3, r.unseen * 0.5) + Math.min(2, (r.pendingIds || []).length * 0.3);
}
// Reparte los temas pendientes entre las semanas que quedan: primero los de más necesidad
// y por las preguntas que les faltan por consolidar (un tema grande ocupa más semanas que uno pequeño).
// Los últimos días antes del examen (hasta 7, y nunca más de la mitad de lo que queda) se reservan
// siempre para repaso general y simulacros: el bloque va anclado a la fecha del examen.
const PLAN_MAX_DAILY = 30; // más preguntas nuevas al día que esto se considera demasiado
const PLAN_REVIEW_DAYS = 7; // días finales reservados para repaso general
// Días del bloque final de repaso: 0 con 3 días o menos (recta final, la lleva el plan de hoy)
function plReviewDays(days) { return days >= 4 ? Math.min(PLAN_REVIEW_DAYS, Math.floor(days / 2)) : 0; }
// Nº de bloques de estudio (~7 días cada uno) antes del bloque de repaso
function plStudyBlocks(days) { return Math.max(1, Math.round((days - plReviewDays(days)) / 7)); }
// Preguntas de un tema que aún no están consolidadas (×PLAN_AUTO_HITS)
function plRemaining(r) { return Math.max(0, r.total - plMastered(r)); }
function plDateStr(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
// El reparto de temas por bloques se guarda en sp.planner.split con fechas fijas, para que «Esta semana»
// no cambie cada día. Se rehace solo al cambiar la fecha del examen o los días de estudio (la clave),
// al marcar o desmarcar un tema a mano, o si aparece un tema pendiente que no estaba en el reparto.
// Un tema que se marca solo al consolidarse sale de su bloque sin mover los demás.
function plSplitKey(pl) { return `${pl.examDate || ''}|${plStudyDays(pl).join('')}`; }
function plBuildSplit(pl, pending, days) {
 const today = plToday();
 const sdays = plStudyDays(pl);
 const all = days === 1; // con el examen mañana, hoy cuenta siempre
 // Bloques de estudio de ~7 días repartidos por igual (sin una última «semana» de 1 día) y, al final,
 // el bloque de repaso anclado al examen: 20 días = 7+6 de estudio + 7 de repaso; 10 = 5 + 5; 3 = 3.
 const rd = plReviewDays(days);
 const sDays = days - rd;
 const S = plStudyBlocks(days);
 const blocks = [];
 let off = 0;
 const addBlock = (nd, review) => {
  const start = new Date(today); start.setDate(start.getDate() + off);
  const end = new Date(today); end.setDate(end.getDate() + off + nd - 1); // el día del examen no cuenta
  blocks.push({ start, end, sd: plCountStudy(sdays, start, nd, all), review, topics: [] });
  off += nd;
 };
 for (let i = 0; i < S; i++) addBlock(Math.floor(sDays / S) + (i < sDays % S ? 1 : 0), false);
 if (rd > 0) addBlock(rd, true);
 const studyDays = blocks.slice(0, S).reduce((t, w) => t + w.sd, 0);
 const rem = pending.map(r => plRemaining(r));
 const totalQ = rem.reduce((t, n) => t + Math.max(1, n), 0);
 let first = blocks.slice(0, S).findIndex(w => w.sd > 0);
 if (first < 0) first = 0;
 let acc = 0, w0 = false;
 pending.forEach((r, idx) => {
  const n = Math.max(1, rem[idx]);
  // Bloque según el punto medio del tema en el total de preguntas, proporcional a los días de cada bloque
  const frac = (acc + n / 2) / totalQ;
  let k = first, cum = 0;
  if (w0) { for (k = 0; k < S - 1; k++) { cum += blocks[k].sd; if (frac * studyDays < cum) break; } }
  blocks[k].topics.push(String(r.module));
  acc += n; w0 = true;
 });
 return { key: plSplitKey(pl), b: blocks.map(w => ({ s: plDateStr(w.start), e: plDateStr(w.end), r: w.review ? 1 : 0, t: w.topics })) };
}
function plSplitValid(pl, pending) {
 const sp = pl.split;
 if (!sp || sp.key !== plSplitKey(pl) || !Array.isArray(sp.b) || !sp.b.length) return false;
 const inSplit = new Set();
 sp.b.forEach(b => (b.t || []).forEach(m => inSplit.add(String(m))));
 return pending.every(r => inSplit.has(String(r.module)));
}
function plSchedule(pl, mods) {
 const days = plDaysLeft(pl);
 const goal = getSubjectGoal();
 const pending = plSortMods(mods).filter(r => !plIsStudied(pl, r.module))
  .map(r => ({ r, n: plNeed(r, goal) })).sort((a, b) => b.n - a.n).map(x => x.r); // estable: empates por número de tema
 if (days === null || days <= 0) return { days, pending, weeks: [] };
 const today = plToday(), tStr = plDateStr(today);
 const sdays = plStudyDays(pl);
 const all = days === 1;
 const byMod = new Map(pending.map(r => [String(r.module), r]));
 const fromSplit = sp => {
  const weeks = [], carry = [];
  sp.b.forEach(b => {
   const ts = (b.t || []).map(m => byMod.get(String(m))).filter(Boolean);
   // Bloque ya pasado: lo que no te dio tiempo pasa al bloque actual
   if (b.e < tStr) { carry.push(...ts); return; }
   const start = b.s < tStr ? new Date(today) : plParse(b.s);
   const end = plParse(b.e);
   const nd = Math.round((end - start) / 86400000) + 1;
   weeks.push({ i: weeks.length, start, end, nd, sd: plCountStudy(sdays, start, nd, all), off: Math.round((start - today) / 86400000), topics: ts, q: 0, perDay: 0, heavy: false, review: !!b.r });
  });
  if (weeks.length && carry.length) weeks[0].topics = carry.concat(weeks[0].topics);
  return weeks;
 };
 let weeks = plSplitValid(pl, pending) ? fromSplit(pl.split) : null;
 if (!weeks || !weeks.length) {
  pl.split = plBuildSplit(pl, pending, days);
  try { saveState(); } catch (e) { /* no crítico */ }
  weeks = fromSplit(pl.split);
 }
 const order = new Map(pending.map((r, i) => [r, i]));
 weeks.forEach(w => {
  w.topics.sort((a, b) => order.get(a) - order.get(b));
  w.q = w.topics.reduce((t, r) => t + plRemaining(r), 0);
  w.perDay = w.q ? Math.ceil(w.q / Math.max(1, w.sd)) : 0;
  w.heavy = w.perDay > PLAN_MAX_DAILY;
 });
 const studyDays = weeks.filter(w => !w.review).reduce((t, w) => t + w.sd, 0);
 const rv = weeks.find(w => w.review);
 const q = weeks.reduce((t, w) => t + w.q, 0);
 const sdTot = studyDays || weeks.reduce((t, w) => t + w.sd, 0);
 return { days, wd: all ? 7 : sdays.length, studyDays, reviewDays: rv ? rv.nd : 0, pending, weeks, q, perDay: sdTot ? Math.ceil(q / sdTot) : 0, heavy: weeks.some(w => w.heavy) };
}

let plToastQueue = [];
let plToastTimer = null;
const _plBaseRecordQuestionEvaluation = recordQuestionEvaluation;
recordQuestionEvaluation = function(qId, scoreOrBool) {
 const out = _plBaseRecordQuestionEvaluation.apply(this, arguments);
 rvInvalidateModCache();
 try {
  const added = plAutoSync();
  if (added.length) {
   plToastQueue.push(...added);
   clearTimeout(plToastTimer);
   plToastTimer = setTimeout(() => {
    const list = plToastQueue; plToastQueue = [];
    showToast(list.length === 1
     ? `✅ ${reviewModuleTag(list[0].module)} ${list[0].name}: marcado como estudiado (todas acertadas ${PLAN_AUTO_HITS} veces seguidas)`
     : `✅ Temas ${list.map(r => reviewModuleTag(r.module)).join(', ')} marcados como estudiados (todas acertadas ${PLAN_AUTO_HITS} veces seguidas)`, 5000);
    const pm = document.getElementById('planner-modal');
    if (pm && !pm.classList.contains('hidden')) renderPlanner();
   }, 400);
  }
 } catch (e) { /* la planificación nunca debe romper la corrección */ }
 return out;
};

function plRefresh() {
 saveState();
 renderPlanner();
 if (isAppHomeOpen()) renderAppHome();
}
function plToggle(m, on) {
 const pl = plGet();
 pl.studied[m] = on ? { at: new Date().toISOString(), auto: false } : { off: true, at: new Date().toISOString() };
 delete pl.split; // marcar o desmarcar a mano rehace el reparto
 plRefresh();
}
function plSetDate(v) {
 // Una fecha tecleada a mano se salta el `min` del calendario: se valida aquí (hoy sí vale).
 if (v && plParse(v) && v < getTodayDateStr()) {
  const i = document.getElementById('pl-date-in');
  const e = document.getElementById('pl-date-err');
  if (i) i.setCustomValidity('Fecha pasada');
  if (e) { e.textContent = 'Esa fecha ya pasó. Elige hoy o un día futuro.'; e.classList.remove('hidden'); }
  return; // no se guarda; al salir del campo se restaura la fecha anterior (plDateBlur)
 }
 const pl = plGet();
 pl.examDate = plParse(v) ? v : '';
 delete pl.split;
 plRefresh();
}
// Examen pasado: quitar la fecha u otra convocatoria (desde la tarjeta de inicio o el modal)
function plClearDate() { plSetDate(''); showToast('Fecha de examen quitada'); }
function plNewSitting() {
 const m = document.getElementById('planner-modal');
 if (m && m.classList.contains('hidden')) togglePlannerModal(true);
 plPickDate();
}
// Fechas de examen de todas las asignaturas (próximas primero, luego sin fecha y las pasadas)
function plAllExams() {
 const up = getUserProfile();
 return Object.keys(SUBJECTS_DB).map(sid => {
  const p = up.subjects && up.subjects[sid] && up.subjects[sid].planner;
  const date = p && plParse(p.examDate) ? p.examDate : '';
  return { sid, cfg: SUBJECTS_DB[sid], date, d: date ? plDaysLeft({ examDate: date }) : null };
 }).sort((a, b) => {
  const rank = x => x.d === null ? 1 : x.d < 0 ? 2 : 0;
  return rank(a) - rank(b) || (a.d !== null && b.d !== null ? (rank(a) === 2 ? b.d - a.d : a.d - b.d) : 0);
 });
}
function plAllExamsHtml() {
 const list = plAllExams();
 if (list.length < 2) return '';
 const cur = getCurrentSubjectConfig().id;
 const rows = list.map(x => {
  const when = x.d === null ? 'Sin fecha' : x.d < 0 ? `Pasado (${plFmt(plParse(x.date))})` : x.d === 0 ? '¡Hoy!' : `${plFmt(plParse(x.date))} · en ${x.d} día${x.d === 1 ? '' : 's'}`;
  const isCur = x.sid === cur;
  return `<div class="pl-exam-row ${isCur ? 'is-cur' : ''} ${x.d !== null && x.d >= 0 && x.d <= 7 ? 'is-soon' : ''}">
   <span class="pl-exam-name">${escapeHtml(x.cfg.shortName || x.sid)}</span>
   <span class="pl-exam-when">${escapeHtml(when)}</span>
   ${isCur ? '<span class="pl-exam-tag">Esta</span>' : `<button type="button" class="pl-btn" onclick="plOpenSubject(${escapeHtml(JSON.stringify(x.sid))})">Ver plan</button>`}
  </div>`;
 }).join('');
 return `<section class="pl-sec">
   <h4>📚 Exámenes de todas tus asignaturas</h4>
   <div class="pl-exams">${rows}</div>
  </section>`;
}
function plOpenSubject(sid) {
 if (!SUBJECTS_DB[sid]) return;
 switchSubject(sid);
 if (plAutoSync().length) saveState();
 renderPlanner();
 if (isAppHomeOpen()) renderAppHome();
 const box = document.getElementById('planner-body');
 if (box) box.scrollTop = 0;
}
function plDateBlur() {
 const e = document.getElementById('pl-date-err');
 if (e && !e.classList.contains('hidden')) renderPlanner();
}
// Si la app se queda abierta pasada la medianoche, el plan y «Esta semana» se recalculan
// al cambiar el día (al volver a la app o por el reloj), no solo al reabrirla.
let plLastDay = getTodayDateStr();
function plCheckDayChange() {
 const t = getTodayDateStr();
 if (t === plLastDay) return false;
 plLastDay = t;
 try {
  plAutoSync();
  const pm = document.getElementById('planner-modal');
  const typing = document.activeElement && document.activeElement.id === 'pl-date-in';
  if (pm && !pm.classList.contains('hidden') && !typing) renderPlanner();
  if (isAppHomeOpen()) renderAppHome();
  if (document.getElementById('prof-review')) renderReviewPanel();
 } catch (e) { /* refrescar el día nunca debe romper la app */ }
 return true;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) plCheckDayChange(); });
window.addEventListener('focus', plCheckDayChange);
window.addEventListener('pageshow', plCheckDayChange);
setInterval(plCheckDayChange, 30000);
function plPickDate() {
 const i = document.getElementById('pl-date-in');
 if (!i) return;
 try { if (typeof i.showPicker === 'function') { i.showPicker(); return; } } catch (e) { /* sigue abajo */ }
 i.style.cssText = ''; i.focus(); i.click();
}
function plPractice(m) { togglePlannerModal(false); rvPracticeModule(m); }
function plReview() { togglePlannerModal(false); appHomeGo('exam'); }

function togglePlannerModal(show) {
 const m = document.getElementById('planner-modal');
 if (!m) return;
 if (!show) { m.classList.add('hidden'); m.classList.remove('flex'); return; }
 if (plAutoSync().length) saveState();
 renderPlanner();
 m.classList.remove('hidden');
 m.classList.add('flex');
}

function plCountText(d, sch) {
 if (d === null) return 'Sin fecha de examen';
 if (d < 0) return `El examen fue hace ${-d} día${d === -1 ? '' : 's'}`;
 if (d === 0) return '¡El examen es hoy! Mucha suerte 💪';
 // Mismo cálculo que el reparto (plSchedule): bloques de estudio + bloque final de repaso
 const w = sch && sch.weeks && sch.weeks.length ? sch.weeks.filter(x => !x.review).length : plStudyBlocks(d);
 const rd = sch && typeof sch.reviewDays === 'number' ? sch.reviewDays : plReviewDays(d);
 return `Faltan ${d} día${d === 1 ? '' : 's'} · ${w} semana${w === 1 ? '' : 's'} de estudio` + (rd ? ` + ${rd} día${rd === 1 ? '' : 's'} de repaso` : '');
}

// Reparto por días de un bloque: los temas por orden, llenando cada día de estudio con ≈perDay preguntas
function plDayRows(w, all) {
 const pl = plGet(), rows = [];
 const sdays = plStudyDays(pl);
 let ti = 0, used = 0;
 const per = Math.max(1, w.perDay || 1);
 const d = new Date(w.start);
 for (let i = 0; i < w.nd; i++, d.setDate(d.getDate() + 1)) {
  const isStudy = all || sdays.length >= 7 || sdays.includes(d.getDay());
  const row = { date: new Date(d), study: isStudy, parts: [], q: 0, today: d.getTime() === plToday().getTime() };
  if (isStudy && !w.review) {
   let cap = per;
   while (cap > 0 && ti < w.topics.length) {
    const r = w.topics[ti], left = plRemaining(r) - used;
    const take = Math.min(cap, Math.max(0, left));
    if (take > 0) { row.parts.push({ r, n: take }); row.q += take; cap -= take; used += take; }
    if (plRemaining(r) - used <= 0) { ti++; used = 0; }
    if (take === 0 && plRemaining(r) - used <= 0 && cap === per) { /* tema sin preguntas: saltar */ }
   }
  }
  rows.push(row);
 }
 return rows;
}
function plDayRowsHtml(w, all) {
 const rows = plDayRows(w, all);
 const fmt = x => x.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
 const li = rows.map(r => {
  const lab = `${r.today ? '<b>Hoy</b> · ' : ''}${escapeHtml(fmt(r.date))}`;
  let txt;
  if (!r.study) txt = '😴 Descanso';
  else if (w.review) txt = '🔁 Repaso general y simulacros';
  else if (!r.parts.length) txt = 'Repaso de fallos y simulacro';
  else txt = `≈${r.q} preg.: ` + r.parts.map(p => `${escapeHtml(reviewModuleTag(p.r.module))} (${p.n})`).join(', ');
  return `<li class="pl-day${r.today ? ' is-today' : ''}${r.study ? '' : ' is-rest'}"><span>${lab}</span><span>${txt}</span></li>`;
 }).join('');
 return `<details class="pl-days"${w.i === 0 ? ' open' : ''}><summary>Día a día</summary><ul>${li}</ul></details>`;
}

function renderPlanner() {
 const box = document.getElementById('planner-body');
 if (!box) return;
 const cfg = getCurrentSubjectConfig();
 const pl = plGet();
 const mods = plSortMods(computeModuleReview());
 const done = mods.filter(r => plIsStudied(pl, r.module)).length;
 const sch = plSchedule(pl, mods);
 const d = sch.days;
 const title = document.getElementById('planner-title');
 if (title) title.textContent = `🗓️ Planificación · ${cfg.shortName}`;
 const unit = 'tema';
 const sdays = plStudyDays(pl);

 const chip = r => `<button type="button" class="pl-chip" onclick="plPractice(${escapeHtml(JSON.stringify(r.module))})" title="Practicar este ${unit}"><b>${reviewModuleTag(r.module)}</b><em>${escapeHtml(r.name)}</em>${r.pct !== null ? `<span class="home-plan-pill ${r.pct >= PLAN_AUTO_PCT ? 'is-ok' : 'is-warn'}">${formatPctEs(r.pct)}</span>` : ''}</button>`;
 let weeksHtml, loadHtml = '';
 if (d > 0 && sch.pending.length) loadHtml = `<p class="pl-note" style="margin:0 0 8px">📊 ${sch.q} preguntas por consolidar en ${sch.studyDays} día${sch.studyDays === 1 ? '' : 's'} de estudio${sch.studyDays < d ? ` (de ${d})` : ''}: ≈${sch.perDay} al día.${sch.heavy ? (d <= 3 ? ' ⚠️ Recta final: el plan prioriza tus fallos y los temas más pendientes; el resto, para los simulacros.' : ` ⚠️ Son muchas (más de ${PLAN_MAX_DAILY} al día): empieza por los temas con fallos, que van primero, y deja el resto para los simulacros.`) : ''}</p>`;
 if (d === null) weeksHtml = `<p class="pl-note">Pon arriba la fecha del examen y te repartiré por semanas los ${sch.pending.length} ${unit}s que te quedan por estudiar.</p>`;
 else if (d === 0) weeksHtml = `<p class="pl-note">Hoy toca examen: repasa tus fallos y las chuletas, sin empezar temas nuevos.</p>`;
 else if (d < 0) weeksHtml = `<p class="pl-note">El examen del ${escapeHtml(plFmt(plParse(pl.examDate)))} ya pasó. ¿Tienes otra convocatoria? Pon la nueva fecha y se rehace el plan, o quita la fecha si ya has terminado.</p>
   <div class="pl-chips" style="margin-top:8px"><button type="button" class="pl-btn is-primary" onclick="plPickDate()">📅 Poner otra convocatoria</button><button type="button" class="pl-btn" onclick="plClearDate()">Quitar fecha</button></div>`;
 else if (!sch.pending.length) weeksHtml = `<p class="pl-note">🎉 Tienes todos los ${unit}s marcados como estudiados. Hasta el examen toca repasar: simulacros y tus fallos.</p>
   <div class="pl-chips" style="margin-top:8px"><button type="button" class="pl-chip is-review" onclick="plReview()">📝 Hacer un simulacro</button></div>`;
 else weeksHtml = sch.weeks.map(w => {
   const range = w.start.getTime() === w.end.getTime() ? plFmt(w.start) : `${plFmt(w.start)} – ${plFmt(w.end)}`;
   const body = w.topics.length
    ? `<div class="pl-chips">${w.topics.map(chip).join('')}</div>`
    : `<div class="pl-chips"><button type="button" class="pl-chip is-review" onclick="plReview()">🔁 Repaso general y simulacros</button></div>`;
   return `<div class="pl-week ${w.i === 0 ? 'is-now' : ''} ${w.heavy ? 'is-late' : ''}">
    <div class="pl-week-h"><b>${w.review ? 'Repaso final' : `Semana ${w.i + 1}`}${w.i === 0 ? '<span class="pl-week-now">Ahora</span>' : ''}</b><span>${escapeHtml(range)}</span></div>
    ${w.q ? `<p class="pl-note" style="margin:0 0 6px">${w.q} preg. · <b>≈${w.perDay} al día</b>${w.sd < w.nd ? ` (${w.sd} día${w.sd === 1 ? '' : 's'} de estudio)` : ''}</p>` : ''}
    ${body}
    ${w.nd > 1 || w.review ? plDayRowsHtml(w, d === 1) : ''}
    ${w.heavy ? `<p class="pl-note" style="margin-top:6px">⚠️ ${d <= 3 ? 'Recta final: el plan prioriza tus fallos y los temas más pendientes.' : `Más de ${PLAN_MAX_DAILY} preguntas al día: empieza por los primeros temas (los de más fallos).`}</p>` : ''}
   </div>`;
  }).join('') + `<p class="pl-note">Los temas con más fallos o sin ver van primero, y los bloques de días se reparten por las preguntas que les faltan por consolidar.${sch.reviewDays ? ` Los últimos ${sch.reviewDays} días antes del examen quedan para repaso general y simulacros.` : ''} El reparto queda fijo por fechas: solo se rehace si cambias la fecha, los días de estudio o marcas/desmarcas un ${unit} a mano. Lo que se consolide sale de su semana y lo que no te dé tiempo pasa a la semana siguiente.</p>`;

 const topicsHtml = mods.length ? mods.map(r => {
  const on = plIsStudied(pl, r.module);
  const s = pl.studied[r.module];
  const done = plMastered(r);
  const pill = r.pct === null
   ? '<span class="home-plan-pill">Sin evaluar</span>'
   : `<span class="home-plan-pill ${done >= r.total ? 'is-ok' : 'is-warn'}" title="${done} preguntas dominadas (${PLAN_AUTO_HITS} aciertos seguidos en días distintos)${r.hits1 ? ` y ${r.hits1} con un solo acierto de momento` : ''}">${r.hits1 ? `<span style="display:inline-block;text-align:center;line-height:1.15">${done}/${r.total} dominadas<br><small style="font-size:.82em;opacity:.85">+${r.hits1} con 1 acierto</small></span>` : `${done}/${r.total} dominadas`}</span>`;
  return `<label class="pl-topic ${on ? 'is-done' : ''}">
   <input type="checkbox" ${on ? 'checked' : ''} onchange="plToggle(${escapeHtml(JSON.stringify(r.module))}, this.checked)" aria-label="Marcar ${escapeHtml(reviewModuleTag(r.module))} como estudiado">
   <span class="pl-topic-name"><b>${reviewModuleTag(r.module)}</b>${escapeHtml(r.name)}</span>
   ${on && s && s.auto ? '<span class="pl-auto" title="Marcado solo: todas sus preguntas acertadas ${PLAN_AUTO_HITS} veces seguidas">auto</span>' : ''}${pill}
  </label>`;
 }).join('') : `<p class="pl-note">Esta asignatura aún no tiene ${unit}s con preguntas.</p>`;

 // Conserva la posición de desplazamiento al redibujar (marcar/desmarcar no debe saltar arriba)
 const prevTopics = box.querySelector('.pl-topics');
 const keepScroll = { box: box.scrollTop, topics: prevTopics ? prevTopics.scrollTop : 0 };
 const restoreScroll = () => {
  box.scrollTop = keepScroll.box;
  const t = box.querySelector('.pl-topics');
  if (t) t.scrollTop = keepScroll.topics;
 };
 setTimeout(restoreScroll, 0);
 box.innerHTML = `
  <section class="pl-sec">
   <h4>📅 Fecha del examen</h4>
   <div class="pl-date">
    <input type="date" id="pl-date-in" value="${escapeHtml(pl.examDate || '')}" min="${getTodayDateStr()}" onchange="plSetDate(this.value)" onblur="plDateBlur()" aria-label="Fecha del examen"${pl.examDate ? '' : ' style="position:absolute;opacity:0;width:1px;height:1px;pointer-events:none"'}>
    ${pl.examDate ? '' : '<button type="button" class="pl-btn is-primary" onclick="plPickDate()">📅 Elegir fecha</button>'}
    <span class="pl-count">${escapeHtml(plCountText(d, sch))}</span>
    <span id="pl-date-err" class="pl-date-err hidden" role="alert"></span>
    ${pl.examDate ? '<button type="button" class="pl-btn" onclick="plSetDate(\'\')">Quitar fecha</button>' : ''}
   </div>
  </section>
  ${pl.examDate && d !== null && d >= 0 ? `<section class="pl-sec">
   <h4>🏁 Repaso final <small>${pl.finalOff ? 'desactivado' : 'activado'}</small></h4>
   <label class="pl-topic" style="cursor:pointer"><input type="checkbox" ${pl.finalOff ? '' : 'checked'} onchange="plToggleFinal(this.checked)" aria-label="Repaso final la víspera y el día del examen">
    <span class="pl-topic-name" style="white-space:normal">La víspera y el día del examen, solo fallos y repasos</span></label>
   <p class="pl-note" style="margin-top:6px">${pl.finalOff ? 'Desactivado: el plan seguirá incluyendo preguntas nuevas hasta el examen. Útil si empiezas con menos de 48 h.' : 'Activado: sin preguntas nuevas los últimos 2 días. Desmárcalo si empiezas la asignatura con menos de 48 h.'}</p>
  </section>` : ''}
  <section class="pl-sec">
   <h4>🗓️ Días de estudio <small>${sdays.length}/7</small></h4>
   <div class="pl-chips" role="group" aria-label="Días de estudio">${PL_DOW_ORDER.map(n => `<button type="button" class="pl-chip pl-wd ${sdays.includes(n) ? 'is-on' : ''}" aria-pressed="${sdays.includes(n)}" aria-label="${PL_DOW_LONG[n]}" title="${PL_DOW_LONG[n]}" onclick="plToggleStudyDay(${n})"><b>${PL_DOW_SHORT[n]}</b></button>`).join('')}</div>
   <p class="pl-note" style="margin-top:6px">${sdays.length === 7 ? 'Estudias <b>todos los días</b>.' : `Estudias los <b>${escapeHtml(PL_DOW_ORDER.filter(n => sdays.includes(n)).map(n => PL_DOW_LONG[n]).join(', ').replace(/, ([^,]*)$/, ' y $1'))}</b>.`} El objetivo del plan de hoy se aplica solo esos días; lo que toque un día de descanso pasa al siguiente día de estudio.${d > 1 && !plIsStudyDay(pl) ? ' <b>Hoy es día de descanso.</b>' : ''}</p>
  </section>
  <section class="pl-sec">
   <h4>🗂️ Plan por semanas <small>${sch.pending.length} pendiente${sch.pending.length === 1 ? '' : 's'}</small></h4>
   ${loadHtml}${weeksHtml}
  </section>
  <section class="pl-sec">
   <h4>✅ ${unit === 'tema' ? 'Temas' : 'Módulos'} estudiados <small>${done}/${mods.length}</small></h4>
   <div class="pl-bar" role="progressbar" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="${mods.length}"><span style="width:${mods.length ? (done / mods.length * 100) : 0}%"></span></div>
   <p class="pl-note" style="margin:4px 0 10px">Márcalos a mano o deja que se marquen solos: cuando en prácticas y simulacros has acertado <b>todas</b> las preguntas de un ${unit} ${PLAN_AUTO_HITS} veces seguidas. La etiqueta muestra cuántas llevas (p. ej. 5/8 ×2; debajo, +2 ×1 son las acertadas solo una vez). El plan de hoy te las vuelve a preguntar en días distintos (la fallada, ese mismo día; tras el primer acierto, al día siguiente) hasta que lleven ${PLAN_AUTO_HITS} aciertos seguidos; si fallas una, empieza de cero.</p>
   <p class="pl-note" style="margin:0 0 10px"><b>Marcar / desmarcar:</b> marcar a mano un ${unit} lo da por estudiado y el plan de hoy solo le pide fallos y preguntas nuevas. Desmarcarlo lo devuelve al plan completo y no se vuelve a marcar solo hasta que respondas preguntas suyas nuevas. Lo que acabas de responder no vuelve en la siguiente tanda del mismo día: las falladas vuelven mañana y las acertadas, cuando les toque su repaso.</p>
   <p class="pl-note" style="margin:0 0 10px"><b>Progreso:</b> ${escapeHtml(rvProgressCountsText(mods, getSubjectGoal()))}</p>
   <div class="pl-topics">${topicsHtml}</div>
  </section>
  <section class="pl-sec">
   <h4>🔄 Recalcular plan</h4>
   <p class="pl-note" style="margin:0 0 8px">Rehace el reparto de temas por fechas y la cuota de hoy con tu banco actual. Se hace solo al importar o ampliar preguntas y al actualizar la app; usa el botón si algo no te cuadra. No cambia la fecha, los días de estudio ni los temas que marcaste a mano.</p>
   <button type="button" class="pl-btn" onclick="plResyncManual()">🔄 Recalcular plan</button>
  </section>
  ${plAllExamsHtml()}`;
 restoreScroll();
}

function plannerHomeCardHtml() {
 const pl = plGet();
 if (plAutoSync().length) saveState();
 const mods = computeModuleReview();
 const total = mods.length;
 const done = mods.filter(r => plIsStudied(pl, r.module)).length;
 const sch = plSchedule(pl, mods);
 const d = sch.days;
 const goal0 = getSubjectGoal();
 const good = mods.filter(r => r.pct !== null && r.pct >= goal0).length;
 let daysBox, title, sub;
 if (d === null) {
  daysBox = `<span class="home-sched-days is-none" aria-hidden="true">${ni('calendar')}</span>`;
  title = 'Planifica tu examen';
  sub = `Pon la fecha y te reparto los temas por semanas · ${done}/${total} estudiados`;
  } else if (d < 0) {
  // Sin botón envolvente: lleva sus propias acciones (otra convocatoria / quitar fecha)
  return `<div class="home-sched is-past" role="group" aria-label="Examen pasado">
    <span class="home-sched-days is-none" aria-hidden="true">${ni('flag')}</span>
    <span class="home-sched-txt"><b>Examen pasado</b><span>${escapeHtml(`Fue el ${plFmt(plParse(pl.examDate))} · ¿Tienes otra convocatoria?`)}</span>
     <span class="home-sched-acts"><button type="button" class="pl-btn is-primary" onclick="plNewSitting()">📅 Otra convocatoria</button><button type="button" class="pl-btn" onclick="plClearDate()">Quitar fecha</button><button type="button" class="pl-btn" onclick="appHomeGo('planner')">Ver plan</button></span></span>
   </div>`;
 } else {
  daysBox = `<span class="home-sched-days"><b>${d}</b><small>${d === 1 ? 'día' : 'días'}</small></span>`;
  title = d === 0 ? '¡Hoy es el examen! 💪' : `Examen el ${plFmt(plParse(pl.examDate))}`;
  const wk = sch.weeks[0];
  sub = `${good}/${total} temas ≥${goal0} % · ${done}/${total} cerrados ×${PLAN_AUTO_HITS}` + (d === 0 ? ' · ¡Mucha suerte!'
   : (wk && wk.topics.length ? ` · Esta semana: ${wk.topics.slice(0, 4).map(r => reviewModuleTag(r.module)).join(', ')}${wk.topics.length > 4 ? ` (+${wk.topics.length - 4})` : ''} · ${wk.heavy ? '⚠️ ' : ''}≈${wk.perDay} preg./día` : ' · Toca repasar con simulacros'));
 }
 return `<button type="button" class="home-sched" onclick="appHomeGo('planner')">
   ${daysBox}
   <span class="home-sched-txt"><b>${escapeHtml(title)}</b><span>${escapeHtml(sub)}</span>
    <span class="home-progress"><span style="width:${total ? (done / total * 100) : 0}%"></span></span></span>
   <span class="home-sched-go">${d === null ? 'Planificar →' : 'Ver plan →'}</span>
  </button>`;
}

const _baseRenderUserProfileModal = renderUserProfileModal;
renderUserProfileModal = function() {
 _baseRenderUserProfileModal();
 renderEvolutionChart();
 renderReviewPanel();
 const up = getUserProfile();
 const sp = getSubjProfile();
 let reviewableHist = 0;
 getActiveBankQuestions().forEach(q => {
  const s = sp.questionStats ? sp.questionStats[q.id] : null;
  if (s && (s.lastResult === 'wrong' || s.lastResult === 'partial')) reviewableHist++;
 });
 const failedEl = document.getElementById('prof-failed-count');
 if (failedEl) failedEl.textContent = reviewableHist;

 if (!USERS_META[up.id]) {
  const wrap = document.getElementById('prof-user-buttons-list');
  if (wrap && !document.getElementById('btn-delete-custom-user')) {
   const delBtn = document.createElement('button');
   delBtn.id = 'btn-delete-custom-user';
   delBtn.type = 'button';
   delBtn.onclick = () => deleteCustomUserProfile(up.id);
   delBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition cursor-pointer';
   delBtn.textContent = `🗑️ Eliminar "${up.userName}"`;
   wrap.appendChild(delBtn);
  }
 }
};

const _baseOnSetupSubjectChange = onSetupSubjectChange;
onSetupSubjectChange = function(sid) {
 _baseOnSetupSubjectChange(sid);
 const cfg = SUBJECTS_DB[sid] || SUBJECTS_DB.sad;
 const maxId = Math.max(...cfg.questions.map(q => q.id));
 const startInp = document.getElementById('setup-range-start');
 const endInp = document.getElementById('setup-range-end');
 if (startInp) startInp.max = maxId;
 if (endInp) {
  endInp.max = maxId;
  if (parseInt(endInp.value, 10) > maxId) endInp.value = maxId;
 }
};

const _baseApplySessionSetup = applySessionSetup;
applySessionSetup = function() {
 const countOption = document.getElementById('setup-count').value;
 const groupByTopic = document.getElementById('setup-group-topic').checked;
 const selectedSubjId = document.getElementById('setup-subject').value;
 const selectedUserId = document.getElementById('setup-user').value;

 if (countOption === 'hist_wrong') {
  appStore.activeUserId = selectedUserId;
  const up = getUserProfile();
  up.activeSubject = selectedSubjId;
  const cfg = getCurrentSubjectConfig();
  const sp = getSubjProfile();
  const st = getState();
  sp.studiedMaxModule = cfg.maxAllModule;
  populateTopicSelectors();

  let mode = document.querySelector('input[name="setup-mode"]:checked').value;
  const shuffleOpts = true; // siempre se mezclan las respuestas
  const timerMins = parseInt(document.getElementById('setup-timer-mins').value, 10) || 0;
  const examPenalty = parseFloat((document.getElementById('setup-exam-penalty') && document.getElementById('setup-exam-penalty').value) || '0') || 0;

  const activeQuestions = getActiveBankQuestions();
  let pool = activeQuestions.filter(q => {
   const s = sp.questionStats ? sp.questionStats[q.id] : null;
   return s && (s.lastResult === 'wrong' || s.lastResult === 'partial');
  }).map(q => q.id);

  let label = '';
  if (pool.length === 0) {
   showToast(`¡${up.userName} no tiene preguntas por dominar! Cargando bloque inteligente.`);
   pool = sampleSmartWeightedAcrossTopics(Math.min(50, activeQuestions.length), groupByTopic);
   label = `🧠 Bloque Inteligente ${pool.length}`;
  } else {
   if (groupByTopic) pool.sort((a, b) => getQuestionById(a).module - getQuestionById(b).module || a - b);
   else pool = shuffleArray(pool);
   label = `🎯 Por dominar (${pool.length} preg.)`;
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

  if (mode === 'exam') startTimer(timerMins);
  else {
   st.timerEnabled = false;
   st.timerSeconds = 0;
   st.timerEndsAt = null;
   document.getElementById('timer-badge').classList.add('hidden');
  }
  closeSetupModal();
  saveState();
  if (typeof hideAppHome === 'function') hideAppHome();
  renderAll();
  return;
 }

 _baseApplySessionSetup();
 if (typeof hideAppHome === 'function') hideAppHome();
 if (countOption === 'range' && !groupByTopic) {
  const st = getState();
  st.sessionIds = shuffleArray(st.sessionIds);
  st.filteredIds = [...st.sessionIds];
  saveState();
  renderAll();
 }
};

// v12.4: "Por qué no es correcta tu respuesta" — explica cada opción incorrecta que marcó el usuario
function getWrongWhyItems(q, ansOverride) {
 if (!q || typeof WRONG_WHY === 'undefined') return [];
 const cfg = getCurrentSubjectConfig();
 const bank = WRONG_WHY[cfg.id === 'aso' ? 'aso' : (cfg.id === 'sad' ? 'sec' : cfg.id)] || {};
 const ww = (q.whyNot && typeof q.whyNot === 'object') ? q.whyNot : ((cfg.custom && typeof sbWrongWhy === 'function') ? sbWrongWhy(cfg, q) : (bank[String(q.id)] || {}));
 const st = getState();
 const userAns = ansOverride !== undefined ? ansOverride : st.answers[q.id];
 const { qObj } = ansOverride !== undefined ? { qObj: q } : getDisplayQuestionData(q);
 const items = [];
 if (q.type === 'single' || q.type === 'multi') {
  (Array.isArray(userAns) ? userAns : []).forEach(idx => {
   if (q.ans.includes(idx)) return;
   const optText = (qObj.opts && qObj.opts[idx] !== undefined) ? qObj.opts[idx] : q.opts[idx];
   items.push({ chosen: optText, why: ww[String(idx)] || '' });
  });
 } else if (q.type === 'match') {
  (Array.isArray(userAns) ? userAns : []).forEach((val, pIdx) => {
   const pair = q.pairs[pIdx];
   if (!pair || !val || val === pair.ans) return;
   const cIdx = q.choices.indexOf(val);
   const label = (qObj.choices && qObj.choices[cIdx] !== undefined) ? qObj.choices[cIdx] : val;
   const prompt = (qObj.pairs && qObj.pairs[pIdx]) ? qObj.pairs[pIdx].prompt : pair.prompt;
   const meaning = ww['c' + cIdx] || '';
   const why = pair.ans
    ? meaning
    : `Esta descripción no tiene pareja: había que dejarla vacía.${meaning ? ' ' + meaning : ''}`;
   items.push({ chosen: label, where: prompt, why });
  });
 }
 return items;
}

function renderWhyWrongBox() {
 const old = document.getElementById('why-wrong-box');
 if (old) old.remove();
 const st = getState();
 const qId = st.filteredIds[st.currentIndex];
 const q = getQuestionById(qId);
 if (!q) return;
 const showCorrection = (st.mode === 'practice' && !!st.checked[qId]) || (st.mode === 'exam' && st.examSubmitted);
 if (!showCorrection || getQuestionStatus(q) === 'correct') return;
 const items = getWrongWhyItems(q);
 if (items.length === 0) return;
 const box = document.createElement('div');
 box.id = 'why-wrong-box';
 box.className = 'mt-3 pt-3 border-t border-rose-500/25';
 const li = items.map(it => {
  const head = it.where
   ? `Pusiste <strong>«${formatRichText(it.chosen)}»</strong> en «${formatRichText(it.where.length > 90 ? it.where.slice(0, 87) + '…' : it.where)}»`
   : `Marcaste <strong>«${formatRichText(it.chosen)}»</strong>`;
  const why = it.why ? formatRichText(it.why) : '<em>(Explicación pendiente de añadir para esta opción.)</em>';
  return `<li class="leading-relaxed">${head}: ${why}</li>`;
 }).join('');
 box.innerHTML = `<div class="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-1.5">✕ Por qué no es correcta tu respuesta</div>
  <ul class="list-disc pl-4 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">${li}</ul>`;
 const fb = document.getElementById('feedback-box');
 if (fb && !fb.classList.contains('hidden')) fb.appendChild(box);
}

const _baseRenderQuestionCardWW = renderQuestionCard;
renderQuestionCard = function() {
 _baseRenderQuestionCardWW();
 renderWhyWrongBox();
};

