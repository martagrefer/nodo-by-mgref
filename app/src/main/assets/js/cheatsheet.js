// ============================================================================
// CHEAT SHEET MODAL (DYNAMIC PER SUBJECT)
// ============================================================================
function getCustomCheatSheets() {
 const sp = getSubjProfile();
 if (!Array.isArray(sp.customCheatSheet)) sp.customCheatSheet = [];
 sp.customCheatSheet.forEach(it => {
 if (it && typeof it === 'object' && !/^[A-Za-z0-9_\-]+$/.test(String(it.id))) {
 it.id = 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
 }
 });
 return sp.customCheatSheet;
}

function toggleCheatSheetModal(show) {
 const modal = document.getElementById('cheatsheet-modal');
 if (!show) {
 modal.classList.add('hidden');
 modal.classList.remove('flex');
 toggleCustomCheatSheetForm(false);
 return;
 }
 const cfg = getCurrentSubjectConfig();
 const up = getUserProfile();
 document.getElementById('cheatsheet-modal-title').textContent = `📖 Súper Chuleta y Buscador — ${cfg.shortName} (${up.userName})`;
 populateCustomCheatSheetCategorySelect();
 renderCheatSheetCategoryTabs();
 renderCheatSheetList();
 modal.classList.remove('hidden');
 modal.classList.add('flex');
 setTimeout(() => {
 const inp = document.getElementById('cheatsheet-search');
 if (inp) inp.focus();
 }, 50);
}

function populateCustomCheatSheetCategorySelect() {
 const cfg = getCurrentSubjectConfig();
 const sel = document.getElementById('custom-cs-cat-select');
 if (!sel) return;
 const opts = [
 `<option value="custom">⭐ Mis Chuletas</option>`,
 ...cfg.cheatSheetCategories
 .filter(c => c.id !== 'all')
 .map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`)
 ];
 sel.innerHTML = opts.join('');
}

function toggleCustomCheatSheetForm(forceState, editId = null) {
 const panel = document.getElementById('custom-cs-form-panel');
 if (!panel) return;
 const shouldShow = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
 if (!shouldShow) {
 panel.classList.add('hidden');
 document.getElementById('custom-cs-edit-id').value = '';
 document.getElementById('custom-cs-term').value = '';
 document.getElementById('custom-cs-mod').value = '';
 document.getElementById('custom-cs-desc').value = '';
 return;
 }

 const up = getUserProfile();
 document.getElementById('custom-cs-owner-badge').textContent = `Perfil: ${up.userName}`;
 populateCustomCheatSheetCategorySelect();

 if (editId) {
 const item = getCustomCheatSheets().find(x => x.id === editId);
 if (item) {
 document.getElementById('custom-cs-form-title').firstElementChild.textContent = '✏️ Editar Chuleta Personalizada';
 document.getElementById('custom-cs-edit-id').value = item.id;
 document.getElementById('custom-cs-term').value = item.term || '';
 document.getElementById('custom-cs-mod').value = item.mod || '';
 document.getElementById('custom-cs-cat-select').value = item.cat || 'custom';
 document.getElementById('custom-cs-desc').value = item.desc || '';
 }
 } else {
 document.getElementById('custom-cs-form-title').firstElementChild.textContent = '✨ Nueva Chuleta Personalizada';
 document.getElementById('custom-cs-edit-id').value = '';
 document.getElementById('custom-cs-term').value = '';
 document.getElementById('custom-cs-mod').value = '';
 document.getElementById('custom-cs-cat-select').value = 'custom';
 document.getElementById('custom-cs-desc').value = '';
 }

 panel.classList.remove('hidden');
 setTimeout(() => {
 const termInp = document.getElementById('custom-cs-term');
 if (termInp) termInp.focus();
 }, 40);
}

function saveCustomCheatSheetEntry() {
 const term = (document.getElementById('custom-cs-term').value || '').trim();
 const mod = (document.getElementById('custom-cs-mod').value || '').trim() || 'Personal';
 const cat = document.getElementById('custom-cs-cat-select').value || 'custom';
 const desc = (document.getElementById('custom-cs-desc').value || '').trim();
 const editId = (document.getElementById('custom-cs-edit-id').value || '').trim();

 if (!term || !desc) {
 showToast('⚠️ Rellena al menos el título/término y la explicación');
 return;
 }

 const list = getCustomCheatSheets();
 if (editId) {
 const idx = list.findIndex(x => x.id === editId);
 if (idx !== -1) {
 list[idx] = { ...list[idx], term, mod, cat, desc, updatedAt: Date.now() };
 showToast('✓ Chuleta personalizada actualizada');
 }
 } else {
 list.unshift({
 id: 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
 term,
 mod,
 cat,
 desc,
 isCustom: true,
 createdAt: Date.now()
 });
 showToast('✓ Chuleta personalizada añadida');
 }

 saveState();
 toggleCustomCheatSheetForm(false);
 renderCheatSheetCategoryTabs();
 renderCheatSheetList();
}

async function deleteCustomCheatSheetEntry(id) {
 const sp = getSubjProfile();
 if (!Array.isArray(sp.customCheatSheet)) return;
 const item = sp.customCheatSheet.find(x => x.id === id);
 if (!item) return;
 if (!(await showConfirmDialog({ title: '¿Eliminar esta chuleta?', message: `"${item.term}"\n\nEsta acción no se puede deshacer.`, confirmText: 'Eliminar' }))) return;
 sp.customCheatSheet = sp.customCheatSheet.filter(x => x.id !== id);
 saveState();
 renderCheatSheetCategoryTabs();
 renderCheatSheetList();
 showToast('🗑️ Chuleta personalizada eliminada');
}

function exportCustomCheatSheetsMd() {
 const up = getUserProfile();
 const cfg = getCurrentSubjectConfig();
 const customItems = getCustomCheatSheets();
 if (customItems.length === 0) {
 showToast('No tienes chuletas personalizadas en esta asignatura');
 return;
 }
 const lines = [
 `# Chuletas Personalizadas — ${cfg.fullName}`,
 `**Usuario:** ${up.userName} | **Fecha:** ${new Date().toLocaleDateString('es-ES')}`,
 '',
 ...customItems.map((it, i) => `## ${i + 1}. ${it.term} (${it.mod})\n${it.desc}\n`)
 ];
 const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = `chuletas_${up.id}_${cfg.id}_${getTodayDateStr()}.md`;
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 URL.revokeObjectURL(url);
 showToast('📄 Chuletas exportadas en Markdown (.md)');
}

function renderCheatSheetCategoryTabs() {
 const cfg = getCurrentSubjectConfig();
 const customCount = getCustomCheatSheets().length;
 const wrap = document.getElementById('cheatsheet-cats');
 wrap.innerHTML = '';

 const exportBtn = document.getElementById('btn-export-custom-cs');
 if (exportBtn) {
 if (customCount > 0) exportBtn.classList.remove('hidden');
 else exportBtn.classList.add('hidden');
 }

 const autoCount = typeof csAutoList === 'function' ? csAutoList().length : 0;
 const tabs = [
 { id: 'all', label: 'Todas' },
 { id: 'custom', label: `⭐ Mis Chuletas (${customCount})` },
 ...(autoCount ? [{ id: 'apuntes', label: `📄 De tus apuntes (${autoCount})` }] : []),
 ...cfg.cheatSheetCategories.filter(c => c.id !== 'all')
 ];

 tabs.forEach(c => {
 const btn = document.createElement('button');
 btn.dataset.cat = c.id;
 btn.textContent = c.label;
 btn.onclick = () => setCheatSheetCat(c.id);
 btn.className = cheatSheetCategory === c.id
 ? 'cs-cat-btn px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 text-white transition cursor-pointer'
 : 'cs-cat-btn px-3 py-1 rounded-lg text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition cursor-pointer';
 wrap.appendChild(btn);
 });
}

function setCheatSheetCat(cat) {
 cheatSheetCategory = cat;
 renderCheatSheetCategoryTabs();
 renderCheatSheetList();
}

function renderCheatSheetList() {
 const cfg = getCurrentSubjectConfig();
 const q = (document.getElementById('cheatsheet-search').value || '').trim().toLowerCase();
 const list = document.getElementById('cheatsheet-list');
 list.innerHTML = '';

 const customItems = getCustomCheatSheets().map(it => ({ ...it, isCustom: true }));
 const autoItems = (typeof csAutoList === 'function' ? csAutoList() : []).map(it => ({ ...it, isAuto: true }));
 const allItems = [...customItems, ...cfg.cheatSheet, ...autoItems];

 const filtered = allItems.filter(item => {
 if (cheatSheetCategory === 'custom') {
 if (!item.isCustom) return false;
 } else if (cheatSheetCategory === 'apuntes') {
 if (!item.isAuto) return false;
 } else if (cheatSheetCategory !== 'all') {
 if (item.cat !== cheatSheetCategory) return false;
 }
 if (!q) return true;
 return item.term.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q) || item.mod.toLowerCase().includes(q);
 });

 if (filtered.length === 0) {
 if (cheatSheetCategory === 'custom' && customItems.length === 0 && !q) {
 list.innerHTML = `
 <div class="col-span-2 p-8 rounded-2xl border-2 border-dashed border-amber-500/30 bg-amber-500/5 text-center space-y-3">
 <div class="text-2xl">⭐</div>
 <div class="text-sm font-bold text-slate-800 dark:text-slate-100">Aún no has creado ninguna chuleta personalizada aquí</div>
 <p class="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">Guarda tus propias reglas mnemotécnicas, comandos de examen o resúmenes rápidos para tenerlos siempre a mano.</p>
 <button type="button" onclick="toggleCustomCheatSheetForm(true)" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-sm transition">➕ Crear mi primera chuleta</button>
 </div>
 `;
 } else {
 list.innerHTML = `<div class="col-span-2 p-8 text-center text-sm text-slate-500">No se encontraron términos que coincidan con "${escapeHtml(q)}".</div>`;
 }
 return;
 }

 filtered.forEach(item => {
 const card = document.createElement('div');
 card.className = item.isCustom
 ? 'p-4 rounded-xl bg-amber-500/10 dark:bg-amber-500/10 border border-amber-500/40 space-y-2 relative'
 : 'p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1.5';

 const actionsHtml = item.isCustom
 ? `<div class="flex items-center gap-1 shrink-0">
 <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold">⭐ Tuya</span>
 <button type="button" onclick="toggleCustomCheatSheetForm(true, '${safeAttrId(item.id)}')" title="Editar chuleta" class="p-1 rounded-lg hover:bg-amber-500/20 text-slate-600 dark:text-slate-300 text-xs transition">✏️</button>
 <button type="button" onclick="deleteCustomCheatSheetEntry('${safeAttrId(item.id)}')" title="Eliminar chuleta" class="p-1 rounded-lg hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs transition">🗑️</button>
 </div>`
 : item.isAuto
 ? `<div class="flex items-center gap-1 shrink-0">
 <span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 text-[10px] font-extrabold" title="Añadida con «Ampliar desde mis apuntes»">📄 Apuntes</span>
 <button type="button" onclick="csDeleteAuto('${safeAttrId(item.id)}')" title="Quitar esta chuleta" class="p-1 rounded-lg hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs transition">🗑️</button>
 </div>`
 : '';

 card.innerHTML = `
 <div class="flex items-start justify-between gap-2">
 <span class="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-300">${escapeHtml(item.term)}</span>
 <div class="flex items-center gap-1.5 shrink-0">
 <span class="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">${escapeHtml(item.mod)}</span>
 ${actionsHtml}
 </div>
 </div>
 <p class="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">${escapeHtml(item.desc)}</p>
 `;
 list.appendChild(card);
 });
}

