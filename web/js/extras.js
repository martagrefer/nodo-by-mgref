/* Desplegables propios: cada <select> se queda oculto (guarda el valor y sus onchange siguen igual)
   y se muestra un botón con una lista con el estilo de Nodo. */
(function () {
 if (window.__nsInit) return; window.__nsInit = true;
 const btnOf = new WeakMap();
 let cur = null; // { sel, btn, menu, act }
 const CHEV = '<svg class="ns-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 7.5 10 12l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 const CHECK = '<svg class="ns-ck" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5 8.5 14.5 15.5 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 const skip = s => s.multiple || s.size > 1 || s.dataset.native === '1';

 function refresh(sel) {
  const b = btnOf.get(sel); if (!b) return;
  const o = sel.options[sel.selectedIndex];
  const txt = o ? o.textContent.trim() : '';
  b.querySelector('.ns-label').textContent = txt || ' ';
  b.title = txt;
  b.disabled = sel.disabled;
  const cls = sel.className.replace(/\bns-native\b/g, '').trim();
  b.className = cls + ' ns-btn' + (cur && cur.sel === sel ? ' ns-open' : '');
  b.hidden = sel.hidden;
  b.style.display = sel.style.display === 'none' ? 'none' : '';
  if (cur && cur.sel === sel && sel.disabled) close();
 }

 function enhance(sel) {
  if (btnOf.has(sel) || skip(sel)) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-haspopup', 'listbox');
  b.setAttribute('aria-expanded', 'false');
  const al = sel.getAttribute('aria-label'); if (al) b.setAttribute('aria-label', al);
  b.innerHTML = '<span class="ns-label"></span>' + CHEV;
  btnOf.set(sel, b);
  sel.after(b);
  sel.classList.add('ns-native');
  sel.setAttribute('tabindex', '-1');
  b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (cur && cur.sel === sel) close(); else openMenu(sel); });
  b.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (!cur) openMenu(sel); } });
  sel.addEventListener('change', () => refresh(sel));
  new MutationObserver(() => refresh(sel)).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected', 'class', 'style', 'hidden', 'label'] });
  refresh(sel);
 }

 function choose(sel, idx) {
  const changed = sel.selectedIndex !== idx;
  if (changed) {
   SI.set.call(sel, idx);
   refresh(sel);
   sel.dispatchEvent(new Event('input', { bubbles: true }));
   sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const b = btnOf.get(sel);
  close();
  if (b && b.isConnected) { try { b.focus({ preventScroll: true }); } catch (e) {} }
 }

 function setAct(i) {
  if (!cur) return;
  const items = [...cur.menu.querySelectorAll('.ns-opt:not(.ns-dis)')];
  if (!items.length) return;
  cur.act = Math.max(0, Math.min(items.length - 1, i));
  items.forEach((el, k) => el.classList.toggle('ns-act', k === cur.act));
  items[cur.act].scrollIntoView({ block: 'nearest' });
 }

 function openMenu(sel) {
  close();
  const b = btnOf.get(sel);
  if (!b || b.disabled || !b.isConnected) return;
  const m = document.createElement('div');
  m.className = 'ns-menu';
  m.setAttribute('role', 'listbox');
  // Preguntas de relacionar: las respuestas ya elegidas en otra fila salen difuminadas
  const grp = sel.closest('#options-container');
  const used = new Set();
  if (grp) grp.querySelectorAll('select').forEach(o => { if (o !== sel && o.value) used.add(o.value); });
  const addOpt = (o, grpDis) => {
   if (o.hidden) return;
   const d = document.createElement('div');
   const txt = o.textContent.trim();
   const isUsed = !o.selected && o.value !== '' && used.has(o.value);
   d.className = 'ns-opt' + (o.selected ? ' ns-on' : '') + ((o.disabled || grpDis) ? ' ns-dis' : '') + (isUsed ? ' ns-used' : '');
   d.setAttribute('role', 'option');
   d.setAttribute('aria-selected', o.selected ? 'true' : 'false');
   d.dataset.i = o.index;
   d.innerHTML = '<span class="ns-tx"></span>' + (isUsed ? '<span class="ns-tag">ya usada</span>' : '') + CHECK;
   d.firstChild.textContent = txt || ' ';
   if (isUsed) d.title = 'Ya la has usado en otra descripción';
   m.appendChild(d);
  };
  for (const c of sel.children) {
   if (c.tagName === 'OPTGROUP') {
    const g = document.createElement('div'); g.className = 'ns-grp'; g.textContent = c.label; m.appendChild(g);
    for (const o of c.children) if (o.tagName === 'OPTION') addOpt(o, c.disabled);
   } else if (c.tagName === 'OPTION') addOpt(c, false);
  }
  m.addEventListener('click', e => {
   const d = e.target.closest('.ns-opt');
   if (!d || d.classList.contains('ns-dis')) return;
   e.stopPropagation();
   choose(sel, +d.dataset.i);
  });
  document.body.appendChild(m);
  cur = { sel, btn: b, menu: m, act: -1 };
  b.classList.add('ns-open');
  b.setAttribute('aria-expanded', 'true');
  place();
  const on = m.querySelector('.ns-on');
  if (on) m.scrollTop = on.offsetTop - m.clientHeight / 2 + on.offsetHeight / 2;
  const items = [...m.querySelectorAll('.ns-opt:not(.ns-dis)')];
  cur.act = Math.max(0, items.indexOf(on));
 }

 function place() {
  if (!cur) return;
  const { btn: b, menu: m } = cur;
  const r = b.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight, pad = 8, gap = 6;
  const w = Math.min(vw - pad * 2, Math.max(r.width, 260), 460);
  m.style.width = w + 'px';
  m.style.left = Math.max(pad, Math.min(r.left, vw - w - pad)) + 'px';
  const below = vh - r.bottom - gap - pad, above = r.top - gap - pad;
  const full = m.scrollHeight;
  const down = below >= Math.min(full, 260) || below >= above;
  const maxH = Math.max(120, Math.min(down ? below : above, 380));
  m.style.maxHeight = maxH + 'px';
  const h = Math.min(full, maxH);
  m.style.top = (down ? r.bottom + gap : r.top - gap - h) + 'px';
  m.classList.toggle('ns-up', !down);
 }

 function close() {
  if (!cur) return;
  const { btn: b, menu: m } = cur;
  cur = null;
  m.remove();
  b.classList.remove('ns-open');
  b.setAttribute('aria-expanded', 'false');
 }
 window.nsCloseSelect = close;

 document.addEventListener('pointerdown', e => { if (cur && !cur.menu.contains(e.target) && !cur.btn.contains(e.target)) close(); }, true);
 document.addEventListener('scroll', e => { if (cur && !(e.target instanceof Node && cur.menu.contains(e.target))) close(); }, true);
 window.addEventListener('resize', () => { if (cur) { if (cur.btn.isConnected) place(); else close(); } });
 document.addEventListener('keydown', e => {
  if (!cur) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const b = cur.btn; close(); b.focus(); return; }
  if (e.key === 'Tab') { close(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); setAct(cur.act + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(cur.act - 1); }
  else if (e.key === 'Enter' || e.key === ' ') {
   e.preventDefault();
   const items = [...cur.menu.querySelectorAll('.ns-opt:not(.ns-dis)')];
   if (items[cur.act]) choose(cur.sel, +items[cur.act].dataset.i);
  }
 }, true);

 // Cambios hechos por código (sel.value = ..., selectedIndex, option.selected) también actualizan el botón
 const V = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
 const SI = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
 const OS = Object.getOwnPropertyDescriptor(HTMLOptionElement.prototype, 'selected');
 Object.defineProperty(HTMLSelectElement.prototype, 'value', { configurable: true, enumerable: V.enumerable, get() { return V.get.call(this); }, set(v) { V.set.call(this, v); if (btnOf.has(this)) refresh(this); } });
 Object.defineProperty(HTMLSelectElement.prototype, 'selectedIndex', { configurable: true, enumerable: SI.enumerable, get() { return SI.get.call(this); }, set(v) { SI.set.call(this, v); if (btnOf.has(this)) refresh(this); } });
 Object.defineProperty(HTMLOptionElement.prototype, 'selected', { configurable: true, enumerable: OS.enumerable, get() { return OS.get.call(this); }, set(v) { OS.set.call(this, v); const s = this.closest('select'); if (s && btnOf.has(s)) refresh(s); } });

 const scan = root => {
  if (root.nodeType !== 1) return;
  if (root.tagName === 'SELECT') enhance(root);
  else root.querySelectorAll('select').forEach(enhance);
 };
 new MutationObserver(muts => {
  for (const mu of muts) {
   mu.addedNodes.forEach(scan);
   mu.removedNodes.forEach(n => {
    if (n.nodeType === 1 && n.tagName === 'SELECT') { const b = btnOf.get(n); if (b && !n.isConnected) b.remove(); }
   });
  }
  if (cur && !cur.sel.isConnected) close();
 }).observe(document.documentElement, { childList: true, subtree: true });
 scan(document.body);
})();
