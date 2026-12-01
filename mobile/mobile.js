// Diseño para celular. Usa la misma lógica (core.js) y los mismos datos que la versión de PC.
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const money = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const srv = window.api;
const SIN_FOTO = '../sin-foto.svg';
const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let items = [], config = { negocio: 'Papel Picado', listas: ['Lista 1', 'Lista 2', 'Lista 3', 'Lista 4'] }, user = null, view = 'articulos', sub = null;
const isAdmin = () => !user || user.nivel === 'admin';
const nombreUsuario = () => (user ? user.nombre : '');
const L = () => +(LS.get('cs-m-lista') || 0); // lista de precios que se muestra / usa para vender

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200); }
const fail = e => alert(e.message || e);
async function run(fn) { try { return await fn(); } catch (e) { fail(e); } }
function printHTML(html) { $('#printArea').innerHTML = html; setTimeout(() => window.print(), 80); }
const listaOpts = sel => config.listas.map((l, i) => `<option value="${i}" ${+sel === i ? 'selected' : ''}>${esc(l)}</option>`).join('');
const cats = () => [...new Set(items.map(i => i.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

// ---------- hoja que sube desde abajo ----------
let sheetClose = null;
function sheet(html, onClose) {
  const s = $('#sheet');
  s.innerHTML = `<button class="x" data-close aria-label="Cerrar">✕</button>` + html;
  s.scrollTop = 0; s.classList.add('show'); $('#sheetBg').classList.add('show');
  s.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheet);
  sheetClose = onClose || null;
  return s;
}
function closeSheet() { $('#sheet').classList.remove('show'); $('#sheetBg').classList.remove('show'); document.activeElement?.blur(); const f = sheetClose; sheetClose = null; if (f) f(); }
$('#sheetBg').onclick = closeSheet;

// ---------- navegación ----------
function go(v) {
  view = v; sub = null;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  window.scrollTo(0, 0); render();
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.v); };
function openSub(name) {
  sub = name; $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-sub'));
  $('#subT').textContent = SUBS[name].t; window.scrollTo(0, 0); SUBS[name].r();
}
$('#subBack').onclick = () => go('mas');

async function refresh() {
  [items, config] = await Promise.all([srv.list(), srv.getConfig()]);
  $('#negocio').textContent = config.negocio; document.title = config.negocio + ' - Stock';
  render();
}
function render() {
  if (sub) return SUBS[sub].r();
  ({ articulos: renderArticulos, vender: renderVender, caja: renderCaja, mas: renderMas })[view]();
}
window.refresh = refresh; window.toast = toast;

function applyPerms() { $$('[data-admin]').forEach(el => el.classList.toggle('hide', !isAdmin())); }

// ---------- menú ⋮ del encabezado ----------
$('#hMenu').onclick = () => {
  const adm = isAdmin();
  const s = sheet(`<h2>Opciones</h2><div class="menu-list" style="padding:0">
    <button data-o="lista"><span>🏷️</span><div>Lista de precios a mostrar<small>${esc(config.listas[L()])}</small></div></button>
    ${adm ? '<button data-o="aumento"><span>📈</span><div>Aumentar precios<small>Por categoría, con deshacer</small></div></button>' : ''}
    <button data-o="print"><span>🖨️</span><div>Imprimir lista de precios</div></button>
    ${adm ? '<button data-o="export"><span>📤</span><div>Exportar a Excel</div></button>' : ''}
    <button data-o="pc"><span>🖥️</span><div>Ver versión de PC</div></button>
  </div>`);
  s.querySelector('.menu-list').onclick = e => {
    const o = e.target.closest('[data-o]')?.dataset.o; if (!o) return;
    if (o === 'lista') elegirLista(); else if (o === 'aumento') aumento(); else if (o === 'print') printLista();
    else if (o === 'export') { closeSheet(); run(() => srv.exportCsv()); } else if (o === 'pc') location.href = '../?pc';
  };
};
function elegirLista() {
  const s = sheet(`<h2>Lista de precios</h2><div class="menu-list" style="padding:0">${config.listas.map((l, k) => `<button data-k="${k}"><span>${k === L() ? '✅' : '⚪'}</span><div>${esc(l)}</div></button>`).join('')}</div>`);
  s.querySelector('.menu-list').onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (k === undefined) return; LS.set('cs-m-lista', +k); closeSheet(); render(); };
}

// ================= ARTÍCULOS =================
let aCat = '', aLow = false;
function renderArticulos() {
  const cs = cats(); if (aCat && !cs.includes(aCat)) aCat = '';
  $('#aChips').innerHTML = `<button class="chip low ${aLow ? 'on' : ''}" data-low>⚠ Stock bajo</button><button class="chip ${!aCat ? 'on' : ''}" data-cat="">Todas</button>` +
    cs.map(c => `<button class="chip ${c === aCat ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  const q = $('#aQ').value.trim().toLowerCase(), l = L(), adm = isAdmin();
  const rows = items.filter(i => (!q || [i.nombre, i.codigo, i.categoria].some(v => v.toLowerCase().includes(q))) && (!aCat || i.categoria === aCat) && (!aLow || i.stock <= i.stockMin))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  $('#aList').innerHTML = rows.length ? rows.map(i => `
    <div class="card ${i.stock <= i.stockMin ? 'low' : ''}" data-id="${i.id}">
      <img src="${i.foto || SIN_FOTO}" alt="">
      <div class="info"><div class="name">${esc(i.nombre)}</div><div class="sub">${esc([i.codigo, i.categoria].filter(Boolean).join(' · ')) || '&nbsp;'}</div><div class="price">${money(i.precios[l])}</div></div>
      ${adm ? `<div class="qty"><button data-d="-1">−</button><span>${i.stock}</span><button data-d="1">+</button></div>` : `<div class="stk"><b class="${i.stock <= i.stockMin ? 'stk-low' : ''}">${i.stock}</b><small>stock</small></div>`}
    </div>`).join('')
    : `<div class="empty">${items.length ? 'No hay productos que coincidan.' : 'Todavía no hay productos.<br>Tocá + para agregar.'}</div>`;
  const lowN = items.filter(i => i.stock <= i.stockMin).length;
  $('#aStats').textContent = `${rows.length} de ${items.length} productos · ${lowN} con stock bajo · ${config.listas[l]}`;
}
$('#aQ').oninput = renderArticulos;
$('#aChips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; if (b.hasAttribute('data-low')) aLow = !aLow; else aCat = b.dataset.cat; renderArticulos(); };
$('#aList').onclick = async e => {
  const card = e.target.closest('.card'); if (!card) return; const id = +card.dataset.id;
  const d = e.target.closest('[data-d]');
  if (d) { await run(() => srv.adjust(id, +d.dataset.d)); items = await srv.list(); renderArticulos(); return; }
  ficha(id);
};
$('#aNuevo').onclick = () => editItem(null);

function ficha(id) {
  const i = items.find(x => x.id === id), adm = isAdmin(), low = i.stock <= i.stockMin;
  const s = sheet(`<img class="ficha-img" src="${i.foto || SIN_FOTO}" alt="">
    <h2 style="margin-top:12px">${esc(i.nombre)}</h2>
    <div class="hint">${esc([i.codigo, i.categoria].filter(Boolean).join(' · '))}</div>
    <table class="precios">${config.listas.map((l, k) => i.precios[k] ? `<tr><td>${esc(l)}</td><td>${money(i.precios[k])}</td></tr>` : '').join('')}
      ${adm ? `<tr><td>Costo</td><td>${money(i.costo)}</td></tr>` : ''}
      <tr><td>Stock</td><td class="${low ? 'stk-low' : ''}">${i.stock}${low ? ' · bajo' : ''} <small>(mín. ${i.stockMin})</small></td></tr></table>
    ${i.obs ? `<p class="hint">${esc(i.obs)}</p>` : ''}
    ${adm ? `<div class="acts"><button class="danger" id="fDel">Borrar</button><button class="ghost" id="fAdj">± Stock</button><button class="btn" id="fEdit">Editar</button></div>` : ''}`);
  if (!adm) return;
  s.querySelector('#fEdit').onclick = () => editItem(id);
  s.querySelector('#fAdj').onclick = () => adjItem(id);
  s.querySelector('#fDel').onclick = async () => {
    if (!confirm(`¿Borrar "${i.nombre}"?\n\nLas ventas ya hechas no se modifican.`)) return;
    await run(() => srv.remove(id)); closeSheet(); toast('Producto borrado'); refresh();
  };
}

function resizeImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const m = 320, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.75)); };
    img.onerror = () => rej(new Error('No se pudo leer la imagen')); img.src = url;
  });
}

function editItem(id) {
  const i = id ? items.find(x => x.id === id) : { codigo: '', nombre: '', categoria: aCat, costo: '', precios: ['', '', '', ''], stock: 0, stockMin: 0, obs: '', foto: '' };
  const s = sheet(`<form id="fF"><h2>${id ? 'Editar producto' : 'Nuevo producto'}</h2>
    <div class="foto-box"><img id="fImg" src="${i.foto || SIN_FOTO}" alt=""><div style="flex:1">
      <label class="btn pick">📷 Elegir foto<input type="file" accept="image/*" id="fFile" hidden></label>
      <button type="button" class="soft" id="fQuitar" style="width:100%;margin-top:8px;padding:10px">Quitar foto</button></div></div>
    <label>Nombre *</label><input name="nombre" required value="${esc(i.nombre)}">
    <div class="row"><div><label>Código</label><input name="codigo" value="${esc(i.codigo)}"></div>
      <div><label>Categoría</label><input name="categoria" list="dlC" value="${esc(i.categoria)}"><datalist id="dlC">${cats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
    <div class="row"><div><label>Costo</label><input name="costo" type="number" inputmode="decimal" step="0.01" min="0" value="${i.costo}"></div>
      <div><label>${esc(config.listas[0])} *</label><input name="p0" type="number" inputmode="decimal" step="0.01" min="0" required value="${i.precios[0] || ''}"><span class="marg" data-m="0"></span></div></div>
    <div class="row">${[1, 2, 3].map(k => `<div><label>${esc(config.listas[k])}</label><input name="p${k}" type="number" inputmode="decimal" step="0.01" min="0" value="${i.precios[k] || ''}"><span class="marg" data-m="${k}"></span></div>`).join('')}</div>
    <div class="row"><div><label>Stock ${id ? '' : 'inicial'}</label><input name="stock" type="number" inputmode="numeric" step="1" value="${i.stock}"></div>
      <div><label>Stock mínimo</label><input name="stockMin" type="number" inputmode="numeric" step="1" min="0" value="${i.stockMin}"></div></div>
    <label>Observaciones</label><textarea name="obs" rows="2">${esc(i.obs)}</textarea>
    <div class="err" id="fErr"></div>
    <button class="btn big" style="margin-top:14px">Guardar</button></form>`);
  const f = s.querySelector('#fF'); let foto = i.foto;
  const margen = () => { const c = +f.costo.value; s.querySelectorAll('[data-m]').forEach(m => { const p = +f['p' + m.dataset.m].value; m.textContent = c > 0 && p > 0 ? `ganancia ${Math.round((p / c - 1) * 100)}%` : ''; }); };
  f.addEventListener('input', margen); margen();
  s.querySelector('#fFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { foto = await resizeImage(file); s.querySelector('#fImg').src = foto; } catch (er) { fail(er); } };
  s.querySelector('#fQuitar').onclick = () => { foto = ''; s.querySelector('#fImg').src = SIN_FOTO; };
  f.onsubmit = async e => {
    e.preventDefault();
    const it = { codigo: f.codigo.value.trim(), nombre: f.nombre.value.trim(), categoria: f.categoria.value.trim(), costo: f.costo.value,
      precios: [0, 1, 2, 3].map(k => f['p' + k].value), stock: f.stock.value, stockMin: f.stockMin.value, obs: f.obs.value, foto };
    try { if (id) await srv.update({ ...it, id }); else await srv.add(it); closeSheet(); toast(id ? 'Guardado' : 'Producto agregado'); refresh(); }
    catch (er) { s.querySelector('#fErr').textContent = er.message; }
  };
}
function adjItem(id) {
  const i = items.find(x => x.id === id);
  const s = sheet(`<form id="adjF"><h2>${esc(i.nombre)}</h2><p class="hint">Stock actual: <b>${i.stock}</b></p>
    <label>Cantidad</label><input name="q" type="number" inputmode="numeric" min="1" step="1" value="1" required>
    <div class="acts"><button class="danger" value="out">− Sacar</button><button class="btn" value="in">+ Sumar</button></div></form>`);
  const f = s.querySelector('#adjF');
  f.onsubmit = async e => { e.preventDefault(); const n = Math.abs(parseInt(f.q.value, 10) || 0); if (!n) return;
    await run(() => srv.adjust(id, e.submitter.value === 'out' ? -n : n)); closeSheet(); toast('Stock actualizado'); refresh(); };
}

async function aumento() {
  const ult = await srv.ultimoAumento();
  const s = sheet(`<form id="auF"><h2>Aumentar precios</h2>
    <label>Categoría</label><select name="cat"><option value="">Todas las categorías</option>${cats().map(c => `<option ${c === aCat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <label>Porcentaje (%) — negativo para bajar</label><input name="pct" type="number" inputmode="decimal" step="0.1" required placeholder="Ej: 5">
    <label>Aplicar a</label>
    ${config.listas.map((l, k) => `<label class="chk"><input type="checkbox" name="l${k}" ${k === 0 ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
    <label class="chk"><input type="checkbox" name="costo"> Precio de costo</label>
    <p class="hint" id="auPrev"></p>
    ${ult ? `<p class="hint">Último: ${esc(ult.desc)} (${esc(ult.fecha)})</p><button type="button" class="soft" id="auUndo" style="width:100%">↩ Deshacer último aumento</button>` : ''}
    <div class="err" id="auErr"></div>
    <button class="btn big" style="margin-top:12px">Aplicar</button></form>`);
  const f = s.querySelector('#auF');
  const opts = () => ({ categoria: f.cat.value, pct: +f.pct.value, listas: [0, 1, 2, 3].filter(k => f['l' + k].checked), costo: f.costo.checked });
  const prev = async () => { const o = opts(), p = await srv.aumentoPreview(o), ej = items.find(i => !o.categoria || i.categoria === o.categoria);
    s.querySelector('#auPrev').innerHTML = `Se modifican <b>${p.cantidad}</b> productos.` + (ej && o.pct ? `<br>Ej: ${esc(ej.nombre)}: ${money(ej.precios[0])} → <b>${money(Core.r2(ej.precios[0] * (1 + o.pct / 100)))}</b>` : ''); };
  f.addEventListener('input', prev); f.addEventListener('change', prev); prev();
  const u = s.querySelector('#auUndo');
  if (u) u.onclick = async () => { if (!confirm(`¿Deshacer "${ult.desc}"?`)) return; await run(() => srv.deshacerAumento()); closeSheet(); toast('Aumento deshecho'); refresh(); };
  f.onsubmit = async e => {
    e.preventDefault(); const o = opts();
    if (!confirm(`¿Aplicar ${o.pct > 0 ? '+' : ''}${o.pct}% a ${o.categoria || 'todas las categorías'}?`)) return;
    try { const r = await srv.aumento(o); closeSheet(); toast(`${r.cantidad} productos actualizados`); refresh(); } catch (er) { s.querySelector('#auErr').textContent = er.message; }
  };
}
function printLista() {
  closeSheet(); const l = L(), g = {};
  items.filter(i => !aCat || i.categoria === aCat).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).forEach(i => (g[i.categoria || 'Otros'] ||= []).push(i));
  if (!Object.keys(g).length) return toast('No hay productos');
  printHTML(`<div class="p-lista"><h1>${esc(config.negocio)} — Lista de precios${l ? ' (' + esc(config.listas[l]) + ')' : ''}</h1><div class="fecha">${new Date().toLocaleDateString('es-AR')}</div>` +
    Object.keys(g).sort((a, b) => a.localeCompare(b, 'es')).map(c => `<h2>${esc(c)}</h2><table>` +
      g[c].map(i => `<tr><td>${esc(i.nombre)}</td><td style="text-align:right;width:35%">${money(i.precios[l])}</td></tr>`).join('') + '</table>').join('') + '</div>');
}

// ---------- buscador con lista (vender, ingresos, egresos, etiquetas) ----------
function buscador(input, box, onPick) {
  let res = [];
  const show = () => {
    const q = input.value.trim().toLowerCase();
    res = !q ? [] : items.filter(i => i.nombre.toLowerCase().includes(q) || i.codigo.toLowerCase().includes(q)).slice(0, 15);
    box.innerHTML = res.map((i, k) => `<div data-k="${k}"><span>${esc(i.nombre)}<br><small>${esc(i.codigo)} · stock ${i.stock}</small></span><b>${money(i.precios[L()])}</b></div>`).join('');
    box.classList.toggle('show', res.length > 0);
  };
  const pick = it => { input.value = ''; box.classList.remove('show'); onPick(it); };
  input.addEventListener('input', show);
  input.addEventListener('keydown', e => { // lector de códigos (escribe el código y Enter)
    if (e.key !== 'Enter') return; e.preventDefault();
    const q = input.value.trim().toLowerCase(); if (!q) return;
    const ex = items.find(i => i.codigo && i.codigo.toLowerCase() === q);
    if (ex) pick(ex); else if (res.length === 1) pick(res[0]); else if (!res.length) toast('No se encontró: ' + input.value);
  });
  box.addEventListener('click', e => { const d = e.target.closest('[data-k]'); if (d) pick(res[+d.dataset.k]); });
  input.addEventListener('blur', () => setTimeout(() => box.classList.remove('show'), 200));
  input.addEventListener('focus', show);
}

// ================= VENDER =================
let cart = LS.get('cs-cart') || [];
const saveCart = () => LS.set('cs-cart', cart);
buscador($('#vQ'), $('#vAc'), it => {
  const c = cart.find(x => x.id === it.id);
  if (c) c.cant++; else cart.push({ id: it.id, nombre: it.nombre, cant: 1, precio: it.precios[L()] });
  if (it.stock <= 0) toast(`Atención: "${it.nombre}" figura sin stock`);
  saveCart(); renderVender();
});
const subtotal = () => Core.r2(cart.reduce((s, c) => s + c.cant * c.precio, 0));
function renderVender() {
  $('#vList').innerHTML = cart.length ? '<h3>Venta en curso</h3>' + cart.map((c, k) => { const it = items.find(i => i.id === c.id);
    return `<div class="card" data-k="${k}"><img src="${(it && it.foto) || SIN_FOTO}" alt="">
      <div class="info"><div class="name">${esc(c.nombre)}</div><div class="price">${money(c.precio)}</div>${c.cant > 1 ? `<div class="line-total">Subtotal <b>${money(c.cant * c.precio)}</b></div>` : ''}</div>
      <div class="qty"><button data-q="-1">−</button><span>${c.cant}</span><button data-q="1">+</button></div></div>`; }).join('') +
    `<div class="pad"><button class="soft" id="vVaciar" style="width:100%">Vaciar venta</button></div>`
    : `<div class="empty">🛒<br>Buscá un producto arriba o escaneá su código para empezar la venta.</div>`;
  $('#vTot').textContent = money(subtotal()); $('#vCobrar').disabled = !cart.length;
  const v = $('#vVaciar'); if (v) v.onclick = () => { if (confirm('¿Vaciar la venta en curso?')) { cart = []; saveCart(); renderVender(); } };
}
$('#vList').addEventListener('click', e => {
  const b = e.target.closest('[data-q]'); if (!b) return; const k = +b.closest('[data-k]').dataset.k;
  cart[k].cant += +b.dataset.q; if (cart[k].cant <= 0 && !confirm(`¿Quitar "${cart[k].nombre}"?`)) cart[k].cant = 1;
  cart = cart.filter(c => c.cant > 0); saveCart(); renderVender();
});
$('#vList').addEventListener('click', e => { // tocar el precio para cambiarlo (solo administrador)
  const p = e.target.closest('.price'); if (!p || !isAdmin()) return; const k = +p.closest('[data-k]').dataset.k;
  const n = prompt(`Precio de "${cart[k].nombre}":`, cart[k].precio); if (n === null) return;
  cart[k].precio = Math.max(0, Core.r2(String(n).replace(',', '.'))); saveCart(); renderVender();
});
$('#vCobrar').onclick = () => {
  if (!cart.length) return;
  const s = sheet(`<h2>Cobrar</h2>
    <label>Lista de precios</label><select id="cbL">${listaOpts(L())}</select>
    <div class="row"><div><label>Descuento (−) / recargo (+) %</label><input id="cbP" type="number" inputmode="decimal" step="0.5" value="0"></div></div>
    <div class="cards" style="padding:12px 0"><div class="k hl"><span>Total a cobrar</span><b id="cbT"></b></div></div>
    <label>Tarjeta / transferencia</label><input id="cbTar" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0">
    <label>Efectivo recibido</label><input id="cbEf" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Exacto">
    <p style="font-size:18px">Vuelto: <b id="cbV"></b></p>
    <button class="btn big" id="cbOK">Confirmar venta</button>`);
  const calc = () => {
    const sub = subtotal(), pct = +$('#cbP').value || 0, tot = Core.r2(sub + sub * pct / 100), tar = Math.min(+$('#cbTar').value || 0, tot), falta = Core.r2(tot - tar);
    const ef = $('#cbEf').value === '' ? falta : +$('#cbEf').value, vu = Core.r2(ef - falta);
    $('#cbT').textContent = money(tot) + (pct ? ` (${pct > 0 ? '+' : ''}${pct}%)` : '');
    $('#cbV').textContent = vu < 0 ? 'falta ' + money(-vu) : money(vu); $('#cbV').style.color = vu < 0 ? 'var(--red)' : '';
    return { pct, tar, ef, vu };
  };
  $('#cbL').onchange = () => { const l = +$('#cbL').value; LS.set('cs-m-lista', l); cart.forEach(c => { const it = items.find(i => i.id === c.id); if (it) c.precio = it.precios[l]; }); saveCart(); renderVender(); calc(); };
  ['#cbP', '#cbTar', '#cbEf'].forEach(x => $(x).addEventListener('input', calc)); calc();
  $('#cbOK').onclick = async () => {
    const t = calc(); if (t.vu < 0) return toast('Falta cobrar ' + money(-t.vu));
    try {
      const v = await srv.registrarVenta({ lista: +$('#cbL').value, lineas: cart.map(c => ({ id: c.id, cant: c.cant, precio: c.precio })),
        ajustePct: t.pct, tarjeta: t.tar, efectivo: $('#cbEf').value === '' ? '' : t.ef, usuario: nombreUsuario() });
      cart = []; saveCart(); await refresh(); verVenta(v, true);
    } catch (e) { fail(e); }
  };
};

function ticketHTML(v) {
  return `<div class="p-ticket"><h1>${esc(config.negocio)}</h1><div class="c">Comprobante N° ${String(v.numero).padStart(6, '0')}<br>${esc(v.fecha)}<br>NO VÁLIDO COMO FACTURA</div><hr>
    <table>${v.lineas.map(l => `<tr><td colspan="2">${esc(l.nombre)}</td></tr><tr><td>${l.cant} x ${money(l.precio)}</td><td style="text-align:right">${money(l.importe)}</td></tr>`).join('')}</table><hr>
    <table><tr><td>Subtotal</td><td style="text-align:right">${money(v.subtotal)}</td></tr>
    ${v.ajuste ? `<tr><td>${v.ajuste < 0 ? 'Descuento' : 'Recargo'} ${Math.abs(v.ajustePct)}%</td><td style="text-align:right">${money(v.ajuste)}</td></tr>` : ''}
    <tr><td><b>TOTAL</b></td><td style="text-align:right"><b>${money(v.total)}</b></td></tr>
    ${v.tarjeta ? `<tr><td>Tarjeta/transf.</td><td style="text-align:right">${money(v.tarjeta)}</td></tr>` : ''}
    ${v.efectivo ? `<tr><td>Efectivo</td><td style="text-align:right">${money(v.efectivoRecibido)}</td></tr><tr><td>Vuelto</td><td style="text-align:right">${money(v.vuelto)}</td></tr>` : ''}
    </table><hr><div class="c">¡Gracias por su compra!</div>${v.anulada ? '<div class="c"><b>*** ANULADA ***</b></div>' : ''}</div>`;
}
function verVenta(v, recien) {
  const s = sheet(`<h2>${recien ? '✅ Venta registrada' : 'Venta'} N° ${v.numero}${v.anulada ? ' — ANULADA' : ''}</h2>
    ${recien && v.vuelto ? `<div class="cards" style="padding:0 0 10px"><div class="k hl"><span>Vuelto</span><b>${money(v.vuelto)}</b></div></div>` : ''}
    <div class="lines">${v.lineas.map(l => `<div class="item"><div class="l"><div>${esc(l.nombre)}</div><div>${l.cant} × ${money(l.precio)}</div></div><div class="r">${money(l.importe)}</div></div>`).join('')}</div>
    <p>Total <b>${money(v.total)}</b> · ${esc(v.fecha)}${v.usuario ? ' · ' + esc(v.usuario) : ''}${isAdmin() ? `<br>Ganancia ${money(v.total - v.costo)}` : ''}</p>
    <div class="acts">${!recien && !v.anulada && isAdmin() ? '<button class="danger" id="vvAn">Anular</button>' : ''}<button class="ghost" id="vvT">🖨️ Comprobante</button>
      ${recien ? '<button class="btn" data-close>Nueva venta</button>' : ''}</div>`, recien ? () => $('#vQ').focus() : null);
  s.querySelector('#vvT').onclick = () => printHTML(ticketHTML(v));
  const an = s.querySelector('#vvAn');
  if (an) an.onclick = async () => { if (!confirm(`¿Anular la venta N° ${v.numero}? El stock vuelve a sumarse.`)) return; await run(() => srv.anularVenta(v.numero)); closeSheet(); toast('Venta anulada'); refresh(); };
}

// ================= CAJA =================
$('#cFecha').value = Core.hoy(); $('#cFecha').onchange = renderCaja;
let cajaCache = [];
async function renderCaja() {
  const c = await srv.caja($('#cFecha').value || Core.hoy());
  $('#cCards').innerHTML = [['Efectivo en caja', money(c.efectivoEnCaja), 1], ['Ventas efectivo', money(c.ventasEfectivo)], ['Ventas tarjeta', money(c.ventasTarjeta)],
    ['Total vendido', money(c.totalVendido)], ['Cantidad de ventas', c.cantidadVentas], ['Ingresos', money(c.ingresos)], ['Retiros', money(c.retiros)]]
    .map(([l, v, h]) => `<div class="k ${h ? 'hl' : ''}"><span>${l}</span><b>${v}</b></div>`).join('');
  cajaCache = c.movimientos; const adm = isAdmin();
  $('#cList').innerHTML = c.movimientos.length ? c.movimientos.map(m => `<div class="item${m.anulado ? ' anulada' : ''}"${adm && !m.anulado && m.id ? ` data-cm="${m.id}"` : ''}><div class="l"><div>${m.tipo === 'ingreso' ? '⬆ Ingreso' : '⬇ Retiro'}${m.anulado ? ' (anulado)' : ''}${m.editadoFecha ? ' · editado' : ''}</div><div>${esc(m.fecha.slice(11))} ${esc(m.detalle)} ${m.usuario ? '· ' + esc(m.usuario) : ''}</div></div>
    <div class="r" style="color:${m.tipo === 'retiro' ? 'var(--red)' : 'var(--green)'}">${m.tipo === 'retiro' ? '−' : '+'} ${money(m.monto)}</div></div>`).join('')
    : '<div class="empty">Sin movimientos. Usá “Ingresar efectivo” para el cambio inicial del día.</div>';
  const hoy = $('#cFecha').value === Core.hoy(); $('#cIng').disabled = $('#cRet').disabled = !hoy;
}
function cajaDialog(tipo) {
  const s = sheet(`<form id="cjF"><h2>${tipo === 'ingreso' ? 'Ingresar efectivo' : 'Retirar efectivo'}</h2>
    <label>Monto</label><input name="m" type="number" inputmode="decimal" min="0.01" step="0.01" required>
    <label>Detalle</label><input name="d" placeholder="${tipo === 'ingreso' ? 'Ej: cambio inicial' : 'Ej: pago a proveedor'}">
    <button class="btn big" style="margin-top:16px">Confirmar</button></form>`);
  const f = s.querySelector('#cjF');
  f.onsubmit = async e => { e.preventDefault(); await run(() => srv.cajaMov({ tipo, monto: f.m.value, detalle: f.d.value, usuario: nombreUsuario() })); closeSheet(); renderCaja(); };
}
$('#cIng').onclick = () => cajaDialog('ingreso'); $('#cRet').onclick = () => cajaDialog('retiro');
$('#cList').onclick = e => {
  const it = e.target.closest('[data-cm]'); if (!it || !isAdmin()) return;
  const m = cajaCache.find(x => x.id === +it.dataset.cm); if (!m) return;
  const s = sheet(`<form id="cjE"><h2>Editar ${m.tipo === 'ingreso' ? 'ingreso' : 'retiro'}</h2><p class="hint">${esc(m.fecha)}${m.usuario ? ' · ' + esc(m.usuario) : ''}</p>
    <label>Monto</label><input name="m" type="number" inputmode="decimal" min="0.01" step="0.01" required value="${m.monto}">
    <label>Detalle</label><input name="d" value="${esc(m.detalle)}">
    <div class="acts"><button type="button" class="danger" id="cjAn">Anular</button><button class="btn">Guardar</button></div></form>`);
  const f = s.querySelector('#cjE');
  f.onsubmit = async ev => { ev.preventDefault(); await run(() => srv.cajaEditar({ id: m.id, monto: f.m.value, detalle: f.d.value })); closeSheet(); toast('Movimiento actualizado'); renderCaja(); };
  s.querySelector('#cjAn').onclick = async () => {
    if (!confirm(`¿Anular este ${m.tipo === 'ingreso' ? 'ingreso' : 'retiro'} de ${money(m.monto)}? Deja de contar en la caja.`)) return;
    await run(() => srv.cajaAnular(m.id)); closeSheet(); toast('Movimiento anulado'); renderCaja();
  };
};

// ================= MÁS =================
function renderMas() {
  const adm = isAdmin();
  const op = [
    adm && ['ingresos', '📥', 'Ingresos', 'Compras y reposición de mercadería'],
    adm && ['egresos', '📤', 'Egresos', 'Roturas, devoluciones, consumo'],
    adm && ['ventas', '📊', 'Ventas', 'Consulta, ganancia y más vendidos'],
    adm && ['etiquetas', '🏷️', 'Etiquetas', 'Con código de barras'],
    adm && ['config', '⚙️', 'Configuración', 'Negocio, listas, categorías y usuarios'],
  ].filter(Boolean);
  $('#masList').innerHTML = op.map(([k, i, t, d]) => `<button data-s="${k}"><span>${i}</span><div>${t}<small>${d}</small></div></button>`).join('') +
    (user ? `<button data-s="salir"><span>🚪</span><div>Salir<small>Usuario: ${esc(user.nombre)}</small></div></button>` : '') +
    `<p class="hint" style="text-align:center;margin-top:20px">Versión ${Core.VERSION}</p>`;
}
$('#masList').onclick = e => {
  const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
  if (s === 'salir') { sessionStorage.removeItem('cs-user'); location.reload(); } else openSub(s);
};

const SUBS = {
  ingresos: { t: 'Ingresos', r: () => renderMov('ingreso') },
  egresos: { t: 'Egresos', r: () => renderMov('egreso') },
  ventas: { t: 'Ventas', r: renderVentas },
  etiquetas: { t: 'Etiquetas', r: renderEtiquetas },
  config: { t: 'Configuración', r: renderConfig },
};

// ---- ingresos / egresos ----
const movDraft = { ingreso: [], egreso: [] };
async function renderMov(tipo) {
  const ing = tipo === 'ingreso', ms = (await srv.movimientos({ tipo })).slice(0, 40);
  $('#subBody').innerHTML = `<div class="pad"><button class="btn big" id="mNuevo">+ Nuevo ${tipo}</button></div><h3>Últimos ${tipo}s</h3>` +
    (ms.length ? ms.map(m => `<div class="item" data-id="${m.id}"><div class="l"><div>N° ${m.id} · ${esc(m.detalle || m.comprobante || (ing ? 'Ingreso' : 'Egreso'))}</div><div>${esc(m.fecha)} ${m.comprobante ? '· ' + esc(m.comprobante) : ''}</div></div>
      <div class="r">${m.lineas.reduce((s, l) => s + l.cant, 0)} u.</div></div>`).join('') : '<div class="empty">Sin movimientos</div>');
  $('#mNuevo').onclick = () => movForm(tipo);
  $('#subBody').querySelectorAll('.item[data-id]').forEach(el => el.onclick = () => { const m = ms.find(x => x.id === +el.dataset.id);
    sheet(`<h2>${ing ? 'Ingreso' : 'Egreso'} N° ${m.id}</h2><p class="hint">${esc(m.fecha)} · ${esc(m.comprobante)} ${esc(m.detalle)}</p>
      <div class="lines">${m.lineas.map(l => `<div class="item"><div class="l"><div>${esc(l.nombre)}</div>${ing ? `<div>Costo ${money(l.costo)}</div>` : ''}</div><div class="r">${l.cant} u.</div></div>`).join('')}</div>`); });
}
function movForm(tipo) {
  const ing = tipo === 'ingreso';
  const s = sheet(`<h2>Nuevo ${tipo}</h2>
    <div class="row"><div><label>Fecha</label><input type="date" id="mF" value="${Core.hoy()}"></div><div><label>${ing ? 'N° factura' : 'N° remito'}</label><input id="mC"></div></div>
    <label>Detalle${ing ? ' / proveedor' : ''}</label><input id="mD" placeholder="${ing ? 'Ej: Distribuidora X' : 'Ej: rotura'}">
    <label>Agregar productos</label><div class="ac"><input id="mQ" type="search" placeholder="🔍 Buscar o escanear…" autocomplete="off"><div class="ac-list" id="mAc" style="left:0;right:0"></div></div>
    <div class="lines" id="mL" style="margin-top:10px"></div>
    <button class="btn big" id="mOK" style="margin-top:10px">Registrar ${tipo}</button>`);
  const lines = () => {
    s.querySelector('#mL').innerHTML = movDraft[tipo].length ? movDraft[tipo].map((l, k) => { const it = items.find(i => i.id === l.id) || { nombre: '(borrado)', stock: 0 };
      return `<div class="item"><div class="l"><div>${esc(it.nombre)}</div><div>Stock actual ${it.stock}</div>
        ${ing ? `<div>Costo <input type="number" inputmode="decimal" step="0.01" min="0" value="${l.costo}" data-k="${k}" data-f="costo" style="width:110px;padding:6px"></div>` : ''}</div>
        <div><input type="number" inputmode="numeric" min="1" step="1" value="${l.cant}" data-k="${k}" data-f="cant"><br><button class="soft" data-quitar="${k}" style="padding:4px 10px;margin-top:4px;width:80px">Quitar</button></div></div>`; }).join('')
      : `<p class="hint">Agregá los productos que ${ing ? 'entran' : 'salen'}.</p>`;
  };
  lines();
  buscador(s.querySelector('#mQ'), s.querySelector('#mAc'), it => { const l = movDraft[tipo].find(x => x.id === it.id); if (l) l.cant++; else movDraft[tipo].push({ id: it.id, cant: 1, costo: it.costo }); lines(); });
  s.querySelector('#mL').addEventListener('change', e => { const k = e.target.dataset.k; if (k === undefined) return;
    movDraft[tipo][k][e.target.dataset.f] = e.target.dataset.f === 'cant' ? Math.max(1, parseInt(e.target.value, 10) || 1) : Math.max(0, +e.target.value || 0); });
  s.querySelector('#mL').addEventListener('click', e => { const k = e.target.dataset.quitar; if (k !== undefined) { movDraft[tipo].splice(+k, 1); lines(); } });
  s.querySelector('#mOK').onclick = async () => {
    if (!movDraft[tipo].length) return toast('Agregá productos');
    try {
      const o = { fecha: $('#mF').value, comprobante: $('#mC').value, detalle: $('#mD').value, lineas: movDraft[tipo], usuario: nombreUsuario() };
      const m = ing ? await srv.registrarIngreso(o) : await srv.registrarEgreso(o);
      movDraft[tipo] = []; closeSheet(); toast(`${ing ? 'Ingreso' : 'Egreso'} N° ${m.id} registrado`); refresh();
    } catch (e) { fail(e); }
  };
}

// ---- ventas ----
let rDesde = Core.hoy().slice(0, 8) + '01', rHasta = Core.hoy();
async function renderVentas() {
  const o = { desde: rDesde, hasta: rHasta };
  const [r, top] = await Promise.all([srv.ventas(o), srv.masVendidos({ ...o, limite: 10 })]); const t = r.totales;
  $('#subBody').innerHTML = `<div class="pad"><div class="row"><div><label>Desde</label><input type="date" id="rD" value="${rDesde}"></div><div><label>Hasta</label><input type="date" id="rH" value="${rHasta}"></div></div>
    <div class="two" style="padding:8px 0 0"><button class="soft" data-r="hoy">Hoy</button><button class="soft" data-r="mes">Este mes</button></div></div>
    <div class="cards">${[['Ganancia', money(t.ganancia), 1], ['Total vendido', money(t.total)], ['Costo', money(t.costo)], ['Ventas', t.cantidad], ['Unidades', t.unidades],
      ['Efectivo', money(t.efectivo)], ['Tarjeta', money(t.tarjeta)]].map(([l, v, h]) => `<div class="k ${h ? 'hl' : ''}"><span>${l}</span><b>${v}</b></div>`).join('')}</div>
    <h3>Ventas</h3>${r.ventas.length ? r.ventas.map(v => `<div class="item ${v.anulada ? 'anulada' : ''}" data-n="${v.numero}"><div class="l"><div>N° ${v.numero} · ${v.lineas.reduce((s, l) => s + l.cant, 0)} u.</div><div>${esc(v.fecha)} ${v.usuario ? '· ' + esc(v.usuario) : ''}</div></div><div class="r">${money(v.total)}</div></div>`).join('') : '<div class="empty">No hay ventas en esas fechas</div>'}
    <h3>Más vendidos</h3>${top.length ? top.map(x => `<div class="item"><div class="l"><div>${esc(x.nombre)}</div><div>${x.unidades} unidades</div></div><div class="r">${money(x.total)}</div></div>`).join('') : '<div class="empty">—</div>'}`;
  $('#rD').onchange = e => { rDesde = e.target.value; renderVentas(); }; $('#rH').onchange = e => { rHasta = e.target.value; renderVentas(); };
  $$('#subBody [data-r]').forEach(b => b.onclick = () => { rDesde = b.dataset.r === 'hoy' ? Core.hoy() : Core.hoy().slice(0, 8) + '01'; rHasta = Core.hoy(); renderVentas(); });
  $$('#subBody [data-n]').forEach(el => el.onclick = () => verVenta(r.ventas.find(v => v.numero === +el.dataset.n)));
}

// ---- etiquetas ----
let etiq = LS.get('cs-etiq') || [];
const saveEtiq = () => LS.set('cs-etiq', etiq);
function renderEtiquetas() {
  etiq = etiq.filter(e => items.some(i => i.id === e.id));
  $('#subBody').innerHTML = `<div class="pad"><div class="ac"><input id="eQ" type="search" placeholder="🔍 Buscar producto para agregar…" autocomplete="off"><div class="ac-list" id="eAc" style="left:0;right:0"></div></div>
    <label>Agregar una categoría completa</label><div class="row"><div><select id="eCat"><option value="">Todas</option>${cats().map(c => `<option>${esc(c)}</option>`).join('')}</select></div><div style="flex:none"><button class="soft" id="eTodos">Agregar</button></div></div>
    <p class="hint">Los productos sin código reciben uno automático al imprimir.</p></div>
    <div id="eL">${etiq.length ? etiq.map((e, k) => { const i = items.find(x => x.id === e.id);
      return `<div class="item"><div class="l"><div>${esc(i.nombre)}</div><div>${esc(i.codigo) || '(código automático)'} · ${money(i.precios[L()])}</div></div>
        <div class="qty"><button data-k="${k}" data-q="-1">−</button><span>${e.n}</span><button data-k="${k}" data-q="1">+</button></div></div>`; }).join('') : '<div class="empty">Agregá productos para imprimir sus etiquetas.</div>'}</div>
    <div class="pad two" style="padding:6px 12px"><button class="soft" id="eVaciar">Vaciar</button><button class="btn" id="ePrint">🖨️ Imprimir</button></div>`;
  buscador($('#eQ'), $('#eAc'), it => { const e = etiq.find(x => x.id === it.id); if (e) e.n++; else etiq.push({ id: it.id, n: 1 }); saveEtiq(); renderEtiquetas(); });
  $('#eTodos').onclick = () => { const c = $('#eCat').value; items.filter(i => !c || i.categoria === c).forEach(i => { if (!etiq.some(e => e.id === i.id)) etiq.push({ id: i.id, n: 1 }); }); saveEtiq(); renderEtiquetas(); };
  $('#eL').onclick = e => { const b = e.target.closest('[data-q]'); if (!b) return; const k = +b.dataset.k; etiq[k].n += +b.dataset.q; etiq = etiq.filter(x => x.n > 0); saveEtiq(); renderEtiquetas(); };
  $('#eVaciar').onclick = () => { etiq = []; saveEtiq(); renderEtiquetas(); };
  $('#ePrint').onclick = async () => {
    if (!etiq.length) return toast('No hay etiquetas');
    const sin = etiq.filter(e => !items.find(i => i.id === e.id).codigo).map(e => e.id);
    if (sin.length) { await run(() => srv.asignarCodigos(sin)); items = await srv.list(); }
    const l = L();
    printHTML(`<div class="p-etiq">${etiq.flatMap(e => { const i = items.find(x => x.id === e.id);
      return Array(e.n).fill(`<div class="e"><div class="n">${esc(i.nombre)}</div><div class="p">${money(i.precios[l])}</div>${Core.barcodeSVG(i.codigo, 40)}<div class="c">${esc(i.codigo)}</div></div>`); }).join('')}</div>`);
  };
}

// ---- configuración ----
async function renderConfig() {
  const [cs, us] = await Promise.all([srv.categorias(), srv.usuarios()]);
  $('#subBody').innerHTML = `<div class="pad"><h3 style="margin-left:0">Negocio</h3><label>Nombre (sale en comprobantes y listas)</label><input id="gN" value="${esc(config.negocio)}">
    <h3 style="margin-left:0">Listas de precios</h3>${config.listas.map((l, k) => `<label>Lista ${k + 1}</label><input data-lista="${k}" value="${esc(l)}">`).join('')}
    <button class="btn big" id="gS" style="margin-top:18px">Guardar</button></div>
    <h3>Categorías</h3>${cs.length ? cs.map(c => `<div class="item" data-ren="${esc(c)}"><div class="l"><div>${esc(c)}</div><div>${items.filter(i => i.categoria === c).length} productos</div></div><div class="r">✏️</div></div>`).join('') : '<div class="empty">Se crean al cargar productos.</div>'}
    <h3>Usuarios</h3><p class="hint pad">Sin usuarios no se pide clave. Administrador: todo. Vendedor: vender, ver productos y caja (sin costos ni ganancias).</p>
    ${us.map(u => `<div class="item" data-u="${esc(u.nombre)}"><div class="l"><div>${esc(u.nombre)}</div><div>${u.nivel === 'admin' ? 'Administrador' : 'Vendedor'}</div></div><div class="r">✏️</div></div>`).join('')}
    <div class="pad"><button class="ghost big" id="gU">+ Nuevo usuario</button></div>`;
  $('#gS').onclick = async () => { await run(() => srv.setConfig({ negocio: $('#gN').value, listas: $$('[data-lista]').map(i => i.value) })); toast('Guardado'); refresh(); };
  $$('#subBody [data-ren]').forEach(el => el.onclick = async () => { const c = el.dataset.ren, n = prompt(`Nuevo nombre para "${c}":`, c); if (!n || n === c) return;
    const r = await run(() => srv.renombrarCategoria(c, n)); toast(`${r} productos actualizados`); refresh(); });
  $$('#subBody [data-u]').forEach(el => el.onclick = () => userForm(el.dataset.u));
  $('#gU').onclick = () => userForm(null);
}
async function userForm(nombre) {
  const us = await srv.usuarios(), u = us.find(x => x.nombre === nombre);
  const s = sheet(`<form id="uF"><h2>${nombre ? 'Usuario' : 'Nuevo usuario'}</h2>
    <label>Usuario</label><input name="n" value="${esc(nombre || '')}" ${nombre ? 'readonly' : 'required'}>
    <label>Clave ${nombre ? '(vacía = no cambiar)' : ''}</label><input name="c" type="password" ${nombre ? '' : 'required'}>
    <label>Nivel</label><select name="l"><option value="admin">Administrador</option><option value="vendedor" ${u && u.nivel === 'vendedor' ? 'selected' : ''}>Vendedor</option></select>
    <div class="err" id="uErr"></div>
    <div class="acts">${nombre ? '<button type="button" class="danger" id="uDel">Borrar</button>' : ''}<button class="btn">Guardar</button></div></form>`);
  const f = s.querySelector('#uF');
  f.onsubmit = async e => {
    e.preventDefault();
    try { const primero = !us.length, r = await srv.guardarUsuario({ nombre: f.n.value, clave: f.c.value, nivel: f.l.value });
      if (primero || (user && user.nombre === r.nombre)) { user = r; sessionStorage.setItem('cs-user', JSON.stringify(r)); applyPerms(); }
      closeSheet(); toast('Usuario guardado'); renderConfig(); } catch (er) { s.querySelector('#uErr').textContent = er.message; }
  };
  const d = s.querySelector('#uDel');
  if (d) d.onclick = async () => { if (!confirm(`¿Borrar el usuario "${nombre}"?`)) return; await run(() => srv.borrarUsuario(nombre)); closeSheet();
    if (user && user.nombre === nombre) { sessionStorage.removeItem('cs-user'); location.reload(); return; }
    if (!(await srv.usuarios()).length) { user = null; sessionStorage.removeItem('cs-user'); applyPerms(); } renderConfig(); };
}

// ================= INICIO / LOGIN =================
async function start() {
  await refresh();
  const us = await srv.usuarios(), saved = JSON.parse(sessionStorage.getItem('cs-user') || 'null');
  if (us.length && !(saved && us.some(u => u.nombre === saved.nombre))) { $('#loginNeg').textContent = config.negocio; $('#login').hidden = false; }
  else { user = us.length ? us.find(u => u.nombre === saved.nombre) : null; applyPerms(); render(); }
}
$('#loginF').onsubmit = async e => {
  e.preventDefault();
  const u = await srv.login($('#lUser').value, $('#lPass').value);
  if (!u) { $('#lErr').textContent = 'Usuario o clave incorrectos'; return; }
  user = u; sessionStorage.setItem('cs-user', JSON.stringify(u)); $('#login').hidden = true; $('#lPass').value = '';
  applyPerms(); go(isAdmin() ? 'articulos' : 'vender');
};
start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
