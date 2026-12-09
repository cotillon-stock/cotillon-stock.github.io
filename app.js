// Pantallas del sistema (programa de PC y versión web)
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const sinAcentos = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const money = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const srv = window.api; // (no usar el nombre "api": el programa de PC ya lo define)
const LS = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let items = [], config = { negocio: 'Papel Picado', listas: ['Lista 1', 'Lista 2', 'Lista 3', 'Lista 4'] }, user = null, tab = 'articulos';
const isAdmin = () => !user || user.nivel === 'admin';
const nombreUsuario = () => (user ? user.nombre : '');

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2200); }
const fail = e => alert(e.message || e);
async function run(fn) { try { return await fn(); } catch (e) { fail(e); } }

// Ventana emergente simple. Devuelve el <dialog>; los botones con data-close la cierran.
function modal(html, cls = '') {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = html;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close());
  d.showModal(); return d;
}
const listaOpts = sel => config.listas.map((l, i) => `<option value="${i}" ${+sel === i ? 'selected' : ''}>${esc(l)}</option>`).join('');
function printHTML(html) { $('#printArea').innerHTML = html; setTimeout(() => window.print(), 60); }

// Autocompletar artículos (vender, ingresos, egresos, etiquetas)
// Al hacer clic en el campo vacío se listan los artículos (alClic puede elegir cuáles; por defecto todos, por nombre)
const porNombre = ls => [...ls].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const sinCombos = () => porNombre(items.filter(i => !(i.componentes && i.componentes.length)));
// Lector de códigos: escribe muy rápido (y a veces sin Enter). Detecta esa ráfaga y entrega solo lo leído,
// aunque el campo ya tuviera texto de una lectura anterior.
function lectorCodigos(input, onScan) {
  let ult = 0, n = 0, antes = '', despues = '', tm;
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && n >= 4) { clearTimeout(tm); fin(); return; }
    if (e.key.length !== 1 || e.ctrlKey || e.altKey) return;
    const ahora = Date.now();
    if (ahora - ult > 60) { n = 0; antes = input.value.slice(0, input.selectionStart); despues = input.value.slice(input.selectionEnd); }
    n++; ult = ahora; clearTimeout(tm); tm = setTimeout(fin, 120);
  });
  function fin() {
    if (n < 4) { n = 0; return; } n = 0;
    let v = input.value;
    if (antes && v.startsWith(antes)) v = v.slice(antes.length);
    if (despues && v.endsWith(despues)) v = v.slice(0, v.length - despues.length);
    v = v.trim(); if (v) onScan(v);
  }
}
function autocomplete(input, box, onPick, alClic = () => porNombre(items)) {
  let sel = 0, res = [];
  const show = () => {
    const q = sinAcentos(input.value.trim());
    res = !q ? (alClic ? alClic().slice(0, 100) : []) : items.filter(i => sinAcentos(i.nombre).includes(q) || i.codigo.toLowerCase().includes(q)).slice(0, alClic ? 50 : 12);
    sel = 0;
    box.innerHTML = res.map((i, k) => `<div data-k="${k}" class="${k === 0 ? 'sel' : ''}"><span>${esc(i.nombre)} <small>${esc(i.codigo)}</small></span><small>stock ${i.stock}</small></div>`).join('');
    box.classList.toggle('show', res.length > 0);
  };
  const pick = it => { input.value = ''; box.classList.remove('show'); onPick(it); input.focus(); };
  input.addEventListener('input', show);
  lectorCodigos(input, code => {
    const exact = items.find(i => i.codigo && i.codigo.toLowerCase() === code.toLowerCase());
    if (exact) pick(exact); else { input.value = code; show(); input.select(); }
  });
  input.addEventListener('click', show);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!res.length) return;
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length;
      box.querySelectorAll('div').forEach((d, k) => d.classList.toggle('sel', k === sel));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = input.value.trim(); if (!q) return;
      const exact = items.find(i => i.codigo && i.codigo.toLowerCase() === q.toLowerCase()); // lector de códigos
      if (exact) pick(exact); else if (res[sel]) pick(res[sel]); else { toast('No se encontró: ' + q); input.value = ''; box.classList.remove('show'); }
    } else if (e.key === 'Escape') box.classList.remove('show');
  });
  box.addEventListener('mousedown', e => { const d = e.target.closest('[data-k]'); if (d) { e.preventDefault(); pick(res[+d.dataset.k]); } });
  input.addEventListener('blur', () => setTimeout(() => box.classList.remove('show'), 150));
}

// ================= navegación y permisos =================
function applyPerms() {
  $$('[data-admin]').forEach(el => el.classList.toggle('hide', !isAdmin()));
  $('#userBox').innerHTML = user ? `👤 ${esc(user.nombre)} <button id="logout">Salir</button>` : '';
  if (user) $('#logout').onclick = () => { sessionStorage.removeItem('cs-user'); location.reload(); };
  if (!isAdmin() && $(`#tabs [data-tab="${tab}"]`).hasAttribute('data-admin')) go('vender');
}
function go(t) {
  tab = t;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.tab').forEach(s => s.classList.toggle('on', s.id === 't-' + t));
  refreshTab();
  if (t === 'vender') setTimeout(() => $('#vQ').focus(), 50);
}
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); };

async function refresh() {
  [items, config] = await Promise.all([srv.list(), srv.getConfig()]);
  $('#negocio').textContent = config.negocio; document.title = config.negocio + ' - Stock';
  ['#aLista', '#vLista', '#eLista'].forEach(s => { const v = $(s).value || 0; $(s).innerHTML = listaOpts(v); });
  refreshTab();
}
function refreshTab() {
  ({ articulos: renderArticulos, vender: renderCart, ingresos: () => renderMov('ingreso'), egresos: () => renderMov('egreso'),
    ventas: renderVentas, remitos: () => window.renderRemitos(), presupuestos: () => window.renderPresupuestos(), clientes: () => window.renderClientes(), proveedores: () => window.renderProveedores(), caja: renderCaja, etiquetas: renderEtiquetas, config: renderConfig })[tab]();
}
window.refresh = refresh; window.toast = toast;

// ---- Modo oscuro (botón ☀️/🌙 de la barra; se recuerda en cada PC) ----
function pintarTema() {
  const osc = document.documentElement.dataset.tema === 'oscuro';
  $('#temaBtn').textContent = osc ? '☀️' : '🌙'; $('#temaBtn').title = osc ? 'Modo claro' : 'Modo oscuro';
}
$('#temaBtn').onclick = () => {
  const osc = document.documentElement.dataset.tema !== 'oscuro';
  if (osc) document.documentElement.dataset.tema = 'oscuro'; else delete document.documentElement.dataset.tema;
  try { localStorage.setItem('cs-tema', osc ? 'oscuro' : 'claro'); } catch {}
  pintarTema();
};
pintarTema();

// ================= ARTÍCULOS =================
let sortK = 'nombre', sortDir = 1;
function renderArticulos() {
  const q = sinAcentos($('#aQ').value.trim()), cat = $('#aCat').value, low = $('#aLow').checked, L = +$('#aLista').value || 0;
  const cats = [...new Set(items.map(i => i.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  $('#aCat').innerHTML = '<option value="">Todas las categorías</option>' + cats.map(c => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('#aPrecioTh').textContent = config.listas[L];
  let rows = items.filter(i => (!q || [i.nombre, i.codigo, i.categoria, i.marca, i.codProv].some(v => sinAcentos(v).includes(q))) && (!cat || i.categoria === cat) && (!low || i.stock <= i.stockMin));
  const val = i => sortK === 'precio' ? i.precios[L] : i[sortK];
  rows.sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es')) * sortDir; });
  const adm = isAdmin();
  $('#aBody').innerHTML = rows.length ? rows.map(i => `
    <tr class="${i.stock <= i.stockMin ? 'low' : ''}">
      <td><img class="thumb" src="${i.foto || SIN_FOTO}" alt="Ver ${esc(i.nombre)}" title="Ver ficha" data-card="${i.id}"></td>
      <td>${esc(i.codigo)}</td><td>${esc(i.nombre)}${i.componentes && i.componentes.length ? ' <span class="tag-combo">🎁 combo</span>' : ''}</td><td>${esc(i.categoria)}</td>
      ${adm ? `<td class="num">${money(i.costo)}</td>` : ''}
      <td class="num">${money(i.precios[L])}</td><td class="num stk">${i.stock}</td>
      <td class="acts">${adm ? `${i.componentes && i.componentes.length ? '' : `<button class="sm" data-adj="${i.id}">± Stock</button>`}<button class="sm" data-edit="${i.id}">Editar</button><button class="danger sm" data-del="${i.id}">Borrar</button>`
        : `<button class="sm" data-ver="${i.id}">Ver precios</button>`}</td></tr>`).join('')
    : `<tr><td colspan="8" class="empty">${items.length ? 'No hay artículos que coincidan.' : 'Todavía no hay artículos. Tocá “+ Nuevo artículo”.'}</td></tr>`;
  const lowN = items.filter(i => i.stock <= i.stockMin).length;
  const reales = items.filter(i => !(i.componentes && i.componentes.length)); // los combos no suman: su stock son los componentes
  const vc = reales.reduce((s, i) => s + Math.max(0, i.stock) * i.costo, 0), vv = reales.reduce((s, i) => s + Math.max(0, i.stock) * i.precios[0], 0);
  $('#aStats').textContent = `${items.length} artículos · ${lowN} con stock bajo` + (adm ? ` · Stock a costo ${money(vc)} · a venta ${money(vv)}` : '');
}
['#aQ', '#aCat', '#aLow', '#aLista'].forEach(s => $(s).addEventListener(s === '#aQ' ? 'input' : 'change', renderArticulos));
// Lector de códigos (manda Enter al final): deja el texto seleccionado para que la próxima lectura lo reemplace
$('#aQ').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.select(); } });
lectorCodigos($('#aQ'), code => { $('#aQ').value = code; renderArticulos(); $('#aQ').select(); });
$('#t-articulos thead').onclick = e => { const k = e.target.closest('th[data-k]')?.dataset.k; if (!k) return; sortDir = sortK === k ? -sortDir : 1; sortK = k; renderArticulos(); };
$('#aBody').onclick = e => {
  const t = e.target.closest('[data-card]'); if (t) return verFicha(+t.dataset.card);
  const b = e.target.closest('button'); if (!b) return;
  const id = +(b.dataset.edit || b.dataset.del || b.dataset.adj || b.dataset.ver);
  if (b.dataset.edit) editItem(id); else if (b.dataset.del) delItem(id); else if (b.dataset.adj) adjItem(id); else verPrecios(id);
};
$('#aNuevo').onclick = () => editItem(null);
$('#aPedido').onclick = () => window.pedidoProveedores();

const SIN_FOTO = 'sin-foto.svg';
function verFicha(id) {
  const i = items.find(x => x.id === id); if (!i) return;
  const adm = isAdmin(), low = i.stock <= i.stockMin;
  const d = modal(`<div class="ficha">
    <img class="ficha-img" src="${i.foto || SIN_FOTO}" alt="">
    <div class="ficha-info">
      <h2>${esc(i.nombre)}</h2>
      <p class="ficha-tags">${i.codigo ? `<span>${esc(i.codigo)}</span>` : ''}${i.categoria ? `<span>${esc(i.categoria)}</span>` : ''}</p>
      <table class="grid">
        ${config.listas.map((l, k) => k === 0 || i.precios[k] > 0 ? `<tr><td>${esc(l)}</td><td class="num"><b>${money(i.precios[k])}</b></td></tr>` : '').join('')}
        ${adm ? `<tr><td>Costo</td><td class="num">${money(i.costo)}${i.costo > 0 && i.precios[0] > 0 ? ` <small class="hint">(ganancia ${Math.round((i.precios[0] / i.costo - 1) * 100)}%)</small>` : ''}</td></tr>` : ''}
        <tr><td>Stock</td><td class="num${low ? ' ficha-low' : ''}"><b>${i.stock}</b>${low ? ' · bajo' : ''}</td></tr>
        <tr><td>Stock mínimo</td><td class="num">${i.stockMin}</td></tr>
        ${i.proveedor && adm ? `<tr><td>Proveedor</td><td class="num">${esc(i.proveedor)}</td></tr>` : ''}
      </table>
      ${i.componentes && i.componentes.length ? `<p><b>🎁 Combo con:</b> ${i.componentes.map(c => { const x = items.find(y => y.id === c.id); return `${c.cant} x ${esc(x ? x.nombre : '(borrado)')}`; }).join(', ')}</p>` : ''}
      ${i.obs ? `<p class="ficha-obs">${esc(i.obs)}</p>` : ''}
      ${adm ? `<p class="hint">Último ingreso: ${i.ultIngreso || '—'} · Último egreso: ${i.ultEgreso || '—'}</p>` : ''}
    </div>
    <div class="foot">${adm ? `${i.componentes && i.componentes.length ? '' : '<button class="sm" data-f="adj">± Stock</button>'}<button class="sm" data-f="edit">Editar</button>` : ''}<button class="btn" data-close autofocus>Cerrar</button></div>
  </div>`, 'wide');
  d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { d.close(); (b.dataset.f === 'edit' ? editItem : adjItem)(id); });
}

function verPrecios(id) {
  const i = items.find(x => x.id === id);
  modal(`<div><h2>${esc(i.nombre)}</h2><table class="grid">${config.listas.map((l, k) => `<tr><td>${esc(l)}</td><td class="num"><b>${money(i.precios[k])}</b></td></tr>`).join('')}
    <tr><td>Stock</td><td class="num">${i.stock}</td></tr></table><div class="foot"><button class="btn" data-close>Cerrar</button></div></div>`);
}

function resizeImage(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const m = 320, k = Math.min(1, m / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => rej(new Error('No se pudo leer la imagen')); img.src = url;
  });
}

function editItem(id) {
  const i = id ? items.find(x => x.id === id) : { codigo: '', nombre: '', categoria: $('#aCat').value, proveedor: '', costo: 0, precios: [0, 0, 0, 0], stock: 0, stockMin: 0, obs: '', foto: '' };
  const cats = [...new Set(items.map(x => x.categoria).filter(Boolean))];
  const d = modal(`<form method="dialog">
    <h2>${id ? 'Modificar artículo' : 'Nuevo artículo'}</h2>
    <div class="row"><div><label>Código</label><input name="codigo" value="${esc(i.codigo)}" placeholder="Opcional (o pasá el lector)"></div>
      <div><label>Categoría / rubro</label><input name="categoria" list="dlCats" value="${esc(i.categoria)}"><datalist id="dlCats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
    <label>Descripción *</label><input name="nombre" required value="${esc(i.nombre)}">
    <div class="row"><div><label>Marca</label><input name="marca" list="dlMarcas" value="${esc(i.marca || '')}" placeholder="Opcional"><datalist id="dlMarcas">${[...new Set(items.map(x => x.marca).filter(Boolean))].map(m => `<option value="${esc(m)}">`).join('')}</datalist></div>
      <div><label>Unidad de venta</label><input name="unidad" list="dlUnid" value="${esc(i.unidad || '')}" placeholder="Ej: unidad, paquete x10"><datalist id="dlUnid"><option value="Unidad"><option value="Paquete"><option value="Docena"><option value="Bolsa"><option value="Caja"><option value="Metro"><option value="Kilo"></datalist></div></div>
    <div class="row"><div><label>Proveedor</label><input name="proveedor" list="dlProv" value="${esc(i.proveedor || '')}" placeholder="Opcional"><datalist id="dlProv"></datalist></div>
      <div><label>Código del proveedor</label><input name="codProv" value="${esc(i.codProv || '')}" placeholder="Cómo lo identifica el proveedor"></div></div>
    <div class="row"><div><label>Precio de costo</label><input name="costo" type="number" step="0.01" min="0" value="${i.costo}"></div>
      <div><label>Stock ${id ? 'actual' : 'inicial'}</label><input name="stock" type="number" step="1" value="${i.stock}"></div>
      <div><label>Stock mínimo</label><input name="stockMin" type="number" step="1" min="0" value="${i.stockMin}"></div></div>
    <div class="row">${config.listas.map((l, k) => `<div><label>${esc(l)}${k === 0 ? ' *' : ''}</label><input name="p${k}" type="number" step="0.01" min="0" value="${i.precios[k] || ''}" ${k === 0 ? 'required' : ''}><span class="marg" data-m="${k}"></span></div>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="fCombo" ${i.componentes && i.componentes.length ? 'checked' : ''}> 🎁 Es un combo / kit (se arma con otros artículos)</label>
    <div id="fComboBox" class="combo-box hide">
      <div class="ac"><input id="fCQ" placeholder="Agregar artículo al combo…" autocomplete="off"><div class="ac-list" id="fCAc"></div></div>
      <table class="grid"><tbody id="fCB"></tbody></table>
      <p class="hint" id="fCInfo"></p>
    </div>
    <label>Observaciones</label><textarea name="obs" rows="2">${esc(i.obs)}</textarea>
    <label>Foto</label>
    <div class="foto-box"><img id="fImg" src="${i.foto || SIN_FOTO}" alt="">
      <div><label class="ghost pick" style="padding:8px 14px;border-radius:6px">📷 Elegir foto<input type="file" accept="image/*" id="fFile" hidden></label><button type="button" class="sm" id="fQuitar">Quitar foto</button></div></div>
    ${id ? `<p class="hint">Último ingreso: ${i.ultIngreso || '—'} · Último egreso: ${i.ultEgreso || '—'}</p>` : ''}
    <div class="err" id="fErr"></div>
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="btn">Guardar</button></div>
  </form>`, 'wide');
  const f = d.querySelector('form'); let foto = i.foto;
  if (srv.proveedores) srv.proveedores().then(ps => { d.querySelector('#dlProv').innerHTML = ps.map(p => `<option value="${esc(p.nombre)}">`).join(''); }).catch(() => {});
  const margen = () => { const c = +f.costo.value; d.querySelectorAll('[data-m]').forEach(s => { const p = +f['p' + s.dataset.m].value; s.textContent = c > 0 && p > 0 ? `ganancia ${Math.round((p / c - 1) * 100)}%` : ''; }); };
  f.addEventListener('input', margen); margen();
  // Combo: componentes
  let comps = (i.componentes || []).map(c => ({ ...c }));
  const pintarCombo = () => {
    const on = d.querySelector('#fCombo').checked;
    d.querySelector('#fComboBox').classList.toggle('hide', !on);
    f.stock.disabled = on; f.costo.readOnly = on;
    if (!on) return;
    d.querySelector('#fCB').innerHTML = comps.length ? comps.map((c, k) => { const x = items.find(y => y.id === c.id);
      return `<tr><td>${esc(x ? x.nombre : '(borrado)')}</td><td class="num" style="width:110px"><input type="number" min="1" step="1" value="${c.cant}" data-cc="${k}"></td>
        <td class="acts" style="width:50px"><button type="button" class="sm" data-cx="${k}">✕</button></td></tr>`; }).join('')
      : '<tr><td class="empty">Agregá los artículos que forman el combo</td></tr>';
    const costo = comps.reduce((t, c) => { const x = items.find(y => y.id === c.id); return t + (x ? x.costo * c.cant : 0); }, 0);
    const stock = comps.length ? Math.max(0, Math.min(...comps.map(c => { const x = items.find(y => y.id === c.id); return x ? Math.floor(x.stock / c.cant) : 0; }))) : 0;
    f.costo.value = Core.r2(costo); margen();
    d.querySelector('#fCInfo').textContent = `Costo (suma de componentes): ${money(costo)} · Se pueden armar: ${stock}. Al venderlo se descuenta el stock de cada componente.`;
  };
  d.querySelector('#fCombo').onchange = pintarCombo;
  autocomplete(d.querySelector('#fCQ'), d.querySelector('#fCAc'), x => {
    if (x.id === id) return toast('El combo no puede contenerse a sí mismo');
    if (x.componentes && x.componentes.length) return toast('Ese artículo ya es un combo');
    const c = comps.find(y => y.id === x.id); if (c) c.cant++; else comps.push({ id: x.id, cant: 1 }); pintarCombo();
  }, () => sinCombos().filter(x => x.id !== id));
  d.querySelector('#fCB').addEventListener('change', e => { const k = e.target.dataset.cc; if (k !== undefined) { comps[k].cant = Math.max(1, parseInt(e.target.value, 10) || 1); pintarCombo(); } });
  d.querySelector('#fCB').onclick = e => { const k = e.target.dataset.cx; if (k !== undefined) { comps.splice(+k, 1); pintarCombo(); } };
  pintarCombo();
  d.querySelector('#fFile').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { foto = await resizeImage(file); d.querySelector('#fImg').src = foto; } catch (er) { fail(er); } };
  d.querySelector('#fQuitar').onclick = () => { foto = ''; d.querySelector('#fImg').src = SIN_FOTO; };
  f.onsubmit = async e => {
    e.preventDefault();
    const it = { codigo: f.codigo.value.trim(), nombre: f.nombre.value.trim(), categoria: f.categoria.value.trim(), costo: f.costo.value,
      precios: [0, 1, 2, 3].map(k => f['p' + k].value), stock: f.stock.value, stockMin: f.stockMin.value, obs: f.obs.value, proveedor: f.proveedor.value.trim(), marca: f.marca.value.trim(), unidad: f.unidad.value.trim(), codProv: f.codProv.value.trim(), foto,
      componentes: d.querySelector('#fCombo').checked ? comps : [] };
    if (d.querySelector('#fCombo').checked && !comps.length) { d.querySelector('#fErr').textContent = 'Agregá los artículos que forman el combo'; return; }
    try { if (id) await srv.update({ ...it, id }); else await srv.add(it); d.close(); toast(id ? 'Artículo modificado' : 'Artículo agregado'); refresh(); }
    catch (er) { d.querySelector('#fErr').textContent = er.message; }
  };
  setTimeout(() => f.nombre.focus(), 30);
}
async function delItem(id) {
  const i = items.find(x => x.id === id);
  if (!confirm(`¿Borrar "${i.nombre}"?\n\nSe elimina del listado. Las ventas ya hechas no se modifican.`)) return;
  await run(() => srv.remove(id)); toast('Artículo borrado'); refresh();
}
function adjItem(id) {
  const i = items.find(x => x.id === id);
  const d = modal(`<form method="dialog"><h2>${esc(i.nombre)}</h2><p class="hint">Stock actual: <b>${i.stock}</b>. Para compras con comprobante usá la pestaña Ingresos.</p>
    <label>Cantidad</label><input name="q" type="number" min="1" step="1" value="1" required>
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="danger" value="out">− Sacar</button><button class="btn" value="in">+ Sumar</button></div></form>`);
  const f = d.querySelector('form'); setTimeout(() => f.q.select(), 30);
  f.onsubmit = async e => { e.preventDefault(); const n = Math.abs(parseInt(f.q.value, 10) || 0); if (!n) return;
    await run(() => srv.adjust(id, e.submitter.value === 'out' ? -n : n)); d.close(); refresh(); };
}

// ---- aumento de precios por categoría ----
$('#aAumento').onclick = async () => {
  const cats = await srv.categorias(), ult = await srv.ultimoAumento();
  const d = modal(`<form method="dialog"><h2>Aumentar precios</h2>
    <label>Categoría</label><select name="cat"><option value="">Todas las categorías</option>${cats.map(c => `<option ${c === $('#aCat').value ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <label>Porcentaje (%) — negativo para bajar</label><input name="pct" type="number" step="0.1" required placeholder="Ej: 5">
    <label>Aplicar a</label>
    ${config.listas.map((l, k) => `<label class="chk"><input type="checkbox" name="l${k}" ${k === 0 ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
    <label class="chk"><input type="checkbox" name="costo"> Precio de costo</label>
    <p class="hint" id="auPrev"></p>
    ${ult ? `<p class="hint">Último aumento: ${esc(ult.desc)} — ${esc(ult.fecha)} <button type="button" class="sm" id="auUndo">Deshacer</button></p>` : ''}
    <div class="err" id="auErr"></div>
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="btn">Aplicar</button></div></form>`);
  const f = d.querySelector('form');
  const opts = () => ({ categoria: f.cat.value, pct: +f.pct.value, listas: [0, 1, 2, 3].filter(k => f['l' + k].checked), costo: f.costo.checked });
  const prev = async () => { const o = opts(), p = await srv.aumentoPreview(o); const ej = items.find(i => !o.categoria || i.categoria === o.categoria);
    d.querySelector('#auPrev').innerHTML = `Se modifican <b>${p.cantidad}</b> artículos.` + (ej && o.pct ? ` Ej: ${esc(ej.nombre)}: ${money(ej.precios[0])} → <b>${money(Core.r2(ej.precios[0] * (1 + o.pct / 100)))}</b>` : ''); };
  f.addEventListener('input', prev); f.addEventListener('change', prev); prev();
  setTimeout(() => f.pct.focus(), 30);
  const undo = d.querySelector('#auUndo');
  if (undo) undo.onclick = async () => { if (!confirm(`¿Deshacer "${ult.desc}"?`)) return; await run(() => srv.deshacerAumento()); d.close(); toast('Aumento deshecho'); refresh(); };
  f.onsubmit = async e => {
    e.preventDefault(); const o = opts();
    if (!confirm(`¿Aplicar ${o.pct > 0 ? '+' : ''}${o.pct}% a ${o.categoria || 'todas las categorías'}?`)) return;
    try { const r = await srv.aumento(o); d.close(); toast(`${r.cantidad} artículos actualizados`); refresh(); } catch (er) { d.querySelector('#auErr').textContent = er.message; }
  };
};

$('#aExport').onclick = async () => { if (await run(() => srv.exportCsv())) toast('Exportado'); };
$('#aPrint').onclick = () => {
  const L = +$('#aLista').value || 0, cat = $('#aCat').value;
  const g = {};
  items.filter(i => !cat || i.categoria === cat).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).forEach(i => (g[i.categoria || 'Otros'] ||= []).push(i));
  if (!Object.keys(g).length) return toast('No hay artículos');
  printHTML(`<div class="p-lista"><h1>${esc(config.negocio)} — Lista de precios${L ? ' (' + esc(config.listas[L]) + ')' : ''}</h1><div class="fecha">${new Date().toLocaleDateString('es-AR')}</div>` +
    Object.keys(g).sort((a, b) => a.localeCompare(b, 'es')).map(c => `<h2>${esc(c)}</h2><table>` +
      g[c].map(i => `<tr><td style="width:15%">${esc(i.codigo)}</td><td>${esc(i.nombre)}</td><td style="width:20%;text-align:right">${money(i.precios[L])}</td></tr>`).join('') + '</table>').join('') + '</div>');
};

// ================= VENDER =================
let cart = LS.get('cs-cart') || [];
let ventaCliente = null, ventaPresupuesto = null;
const saveCart = () => LS.set('cs-cart', cart);
autocomplete($('#vQ'), $('#vAc'), it => {
  const L = +$('#vLista').value || 0, c = cart.find(x => x.id === it.id);
  if (c) c.cant++; else cart.push({ id: it.id, nombre: it.nombre, cant: 1, precio: it.precios[L] });
  if (it.stock <= 0) toast(`Atención: "${it.nombre}" figura sin stock`);
  saveCart(); renderCart();
});
$('#vLista').onchange = () => { const L = +$('#vLista').value; cart.forEach(c => { const it = items.find(i => i.id === c.id); if (it) c.precio = it.precios[L]; }); saveCart(); renderCart(); };
function totales() {
  const sub = Core.r2(cart.reduce((s, c) => s + c.cant * c.precio, 0)), pct = +$('#vPct').value || 0, aj = Core.r2(sub * pct / 100), tot = Core.r2(sub + aj);
  const tar = Math.min(+$('#vTar').value || 0, tot), cta = ventaCliente ? Math.min(+$('#vCta').value || 0, Core.r2(tot - tar)) : 0;
  const falta = Core.r2(tot - tar - cta), ef = $('#vEf').value === '' ? falta : +$('#vEf').value;
  return { sub, pct, aj, tot, tar, cta, falta, ef, vuelto: Core.r2(ef - falta) };
}
function renderCart() {
  $('#vBody').innerHTML = cart.length ? cart.map((c, k) => `<tr>
    <td>${esc(c.nombre)}</td>
    <td class="num"><input type="number" min="1" step="1" value="${c.cant}" data-cant="${k}"></td>
    <td class="num"><input type="number" min="0" step="0.01" value="${c.precio}" data-precio="${k}" ${isAdmin() ? '' : 'readonly'}></td>
    <td class="num">${money(c.cant * c.precio)}</td><td class="acts"><button class="sm" data-quitar="${k}">✕</button></td></tr>`).join('')
    : '<tr><td colspan="5" class="empty">Buscá un artículo o pasá el lector de códigos.</td></tr>';
  const t = totales();
  $('#vSub').textContent = money(t.sub); $('#vAj').textContent = money(t.aj); $('#vAjL').textContent = t.pct < 0 ? 'Descuento' : t.pct > 0 ? 'Recargo' : 'Ajuste';
  $('#vTot').textContent = money(t.tot); $('#vVuelto').textContent = t.vuelto < 0 ? 'Falta ' + money(-t.vuelto) : money(t.vuelto);
  $('#vVuelto').style.color = t.vuelto < 0 ? 'var(--red)' : '';
  $('#vCobrar').disabled = !cart.length;
}
$('#vBody').addEventListener('change', e => {
  const k = e.target.dataset.cant ?? e.target.dataset.precio; if (k === undefined) return;
  if (e.target.dataset.cant !== undefined) cart[k].cant = Math.max(1, parseInt(e.target.value, 10) || 1); else cart[k].precio = Math.max(0, +e.target.value || 0);
  saveCart(); renderCart();
});
$('#vBody').onclick = e => { const k = e.target.dataset.quitar; if (k !== undefined) { cart.splice(+k, 1); saveCart(); renderCart(); } };
['#vPct', '#vTar', '#vEf', '#vCta'].forEach(s => $(s).addEventListener('input', renderCart));
$('#vCancelar').onclick = () => { if (cart.length && !confirm('¿Cancelar la venta en curso?')) return; resetVenta(); };
function resetVenta() { cart = []; ventaPresupuesto = null; saveCart(); $('#vPct').value = 0; $('#vTar').value = ''; $('#vEf').value = ''; elegirCliente(null); renderCart(); $('#vQ').focus(); }
// Cliente de la venta (para dejar a cuenta corriente)
function elegirCliente(c) {
  ventaCliente = c; $('#vCta').value = ''; $('#vCli').value = '';
  $('#vCli').parentElement.classList.toggle('hide', !!c); $('#vCliSel').classList.toggle('hide', !c); $('#vCtaBox').classList.toggle('hide', !c);
  $('#vCliSel').innerHTML = c ? `<div class="row2"><span>👤 <b>${esc(c.nombre)}</b>${c.saldo > 0 ? ` <small style="color:var(--red)">debe ${money(c.saldo)}</small>` : ''}</span><button type="button" class="sm" id="vCliX">✕</button></div>` : '';
  if (c) $('#vCliX').onclick = () => { elegirCliente(null); renderCart(); };
}
// Presupuesto → venta: carga los artículos (con los precios del presupuesto) y el cliente en Vender
window.ventaDesdePresupuesto = async r => {
  if (cart.length && !confirm('Hay una venta en curso. ¿Reemplazarla por el presupuesto?')) return;
  cart = r.lineas.filter(l => items.some(i => i.id === l.itemId)).map(l => ({ id: l.itemId, nombre: l.nombre, cant: l.cant, precio: l.precio }));
  if (cart.length < r.lineas.length) toast('Algunos artículos del presupuesto ya no existen');
  saveCart(); $('#vLista').value = r.lista || 0;
  const c = (await srv.clientes()).find(x => x.id === r.clienteId);
  go('vender'); elegirCliente(c || null); ventaPresupuesto = r.numero; renderCart();
  toast(`Presupuesto N° ${r.numero} cargado: revisá y cobrá`);
};
if (window.clienteAC) clienteAC($('#vCli'), $('#vCliAc'), c => { elegirCliente(c); renderCart(); });
$('#vCtaTodo').onclick = () => { const t = totales(); $('#vCta').value = Core.r2(t.tot - t.tar); $('#vEf').value = ''; renderCart(); };
$('#vCobrar').onclick = async () => {
  if (!cart.length) return;
  const t = totales();
  if (t.vuelto < 0) return toast('Falta cobrar ' + money(-t.vuelto));
  try {
    const v = await srv.registrarVenta({ lista: +$('#vLista').value || 0, lineas: cart.map(c => ({ id: c.id, cant: c.cant, precio: c.precio })),
      ajustePct: t.pct, tarjeta: t.tar, efectivo: $('#vEf').value === '' ? '' : t.ef, usuario: nombreUsuario(),
      clienteId: ventaCliente ? ventaCliente.id : null, ctaCte: t.cta, presupuesto: ventaPresupuesto });
    resetVenta(); await refresh(); mostrarVenta(v, true);
  } catch (e) { fail(e); }
};
document.addEventListener('keydown', e => { if (e.key === 'F9' && tab === 'vender') { e.preventDefault(); $('#vCobrar').click(); } });

function ticketHTML(v) {
  const datos = [config.direccion, config.telefono && 'Tel. ' + config.telefono, config.whatsapp && 'WhatsApp ' + config.whatsapp, config.cuit && 'CUIT ' + config.cuit, config.iva].filter(Boolean).map(esc).join('<br>');
  return `<div class="p-ticket"><h1>${esc(config.negocio)}</h1>${datos ? `<div class="c">${datos}</div>` : ''}<div class="c">Comprobante N° ${String(v.numero).padStart(6, '0')}<br>${esc(v.fecha)}<br>NO VÁLIDO COMO FACTURA</div><hr>
    <table>${v.lineas.map(l => `<tr><td colspan="2">${esc(l.nombre)}</td></tr><tr><td>${l.cant} x ${money(l.precio)}</td><td style="text-align:right">${money(l.importe)}</td></tr>`).join('')}</table><hr>
    <table><tr><td>Subtotal</td><td style="text-align:right">${money(v.subtotal)}</td></tr>
    ${v.ajuste ? `<tr><td>${v.ajuste < 0 ? 'Descuento' : 'Recargo'} ${Math.abs(v.ajustePct)}%</td><td style="text-align:right">${money(v.ajuste)}</td></tr>` : ''}
    <tr><td><b>TOTAL</b></td><td style="text-align:right"><b>${money(v.total)}</b></td></tr>
    ${v.clienteNombre ? `<tr><td colspan="2">Cliente: ${esc(v.clienteNombre)}</td></tr>` : ''}
    ${v.ctaCte ? `<tr><td>A cuenta corriente</td><td style="text-align:right">${money(v.ctaCte)}</td></tr>` : ''}
    ${v.tarjeta ? `<tr><td>Tarjeta/transf.</td><td style="text-align:right">${money(v.tarjeta)}</td></tr>` : ''}
    ${v.efectivo ? `<tr><td>Efectivo</td><td style="text-align:right">${money(v.efectivoRecibido)}</td></tr><tr><td>Vuelto</td><td style="text-align:right">${money(v.vuelto)}</td></tr>` : ''}
    </table><hr><div class="c">${esc(config.pie || '¡Gracias por su compra!')}</div>${v.anulada ? '<div class="c"><b>*** ANULADA ***</b></div>' : ''}</div>`;
}
function mostrarVenta(v, recien) {
  const d = modal(`<div><h2>${recien ? '✅ Venta registrada' : 'Venta'} N° ${v.numero}${v.anulada ? ' — ANULADA' : ''}</h2>
    ${recien && v.vuelto ? `<div class="cards"><div class="k hl"><span>Vuelto</span><b>${money(v.vuelto)}</b></div></div>` : ''}
    <table class="grid"><thead><tr><th>Artículo</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>
    <tbody>${v.lineas.map(l => `<tr><td>${esc(l.nombre)}</td><td class="num">${l.cant}</td><td class="num">${money(l.precio)}</td><td class="num">${money(l.importe)}</td></tr>`).join('')}</tbody></table>
    <p>Total <b>${money(v.total)}</b>${v.clienteNombre ? ' · 👤 ' + esc(v.clienteNombre) : ''}${v.ctaCte ? ' · a cuenta ' + money(v.ctaCte) : ''} · ${esc(v.fecha)}${v.usuario ? ' · ' + esc(v.usuario) : ''}${isAdmin() ? ` · Ganancia ${money(v.total - v.costo)}` : ''}</p>
    <div class="foot">${!recien && !v.anulada && isAdmin() ? '<button class="danger" id="vAnular">Anular venta</button>' : ''}
      <button class="ghost" id="vTicket">🖨️ Imprimir comprobante</button><button class="btn" data-close>Cerrar</button></div></div>`, 'wide');
  d.querySelector('#vTicket').onclick = () => printHTML(ticketHTML(v));
  const an = d.querySelector('#vAnular');
  if (an) an.onclick = async () => { if (!confirm(`¿Anular la venta N° ${v.numero}? El stock vuelve a sumarse.`)) return; await run(() => srv.anularVenta(v.numero)); d.close(); toast('Venta anulada'); refresh(); };
}

// ================= INGRESOS / EGRESOS =================
const movDraft = { ingreso: [], egreso: [] };
function movSetup(tipo) {
  const s = $('#t-' + (tipo === 'ingreso' ? 'ingresos' : 'egresos')), ing = tipo === 'ingreso';
  s.innerHTML = `<div class="cols"><div class="col-wide">
    <h3>${ing ? 'Nuevo ingreso de mercadería (compra / reposición)' : 'Nuevo egreso de mercadería (no venta: roturas, devoluciones, consumo, etc.)'}</h3>
    <div class="fields">
      <div><label for="${tipo}F">Fecha</label><input type="date" id="${tipo}F"></div>
      <div><label for="${tipo}C">${ing ? 'N° comprobante / factura' : 'N° remito'}</label><input id="${tipo}C"></div>
      <div><label for="${tipo}D">Detalle${ing ? ' / proveedor' : ''}</label><input id="${tipo}D"></div>
    </div>
    <div class="bar"><div class="grow ac"><input id="${tipo}Q" placeholder="Buscar artículo o pasar el lector…" autocomplete="off"><div class="ac-list" id="${tipo}Ac"></div></div></div>
    <table class="grid lines"><thead><tr><th>Artículo</th><th class="num c-s">Stock actual</th><th class="num c-c">Cantidad</th>${ing ? '<th class="num c-k">Costo unit.</th>' : ''}<th class="c-x"></th></tr></thead><tbody id="${tipo}B"></tbody></table>
    <div class="foot"><button class="btn" id="${tipo}OK">Registrar ${tipo}</button></div>
  </div><div class="col"><h3>Últimos ${tipo}s</h3><table class="grid hist"><thead><tr><th class="c-n">N°</th><th class="c-f">Fecha</th><th>Detalle</th><th class="num c-u">Unid.</th><th class="c-v"></th></tr></thead><tbody id="${tipo}H"></tbody></table></div></div>`;
  $(`#${tipo}F`).value = Core.hoy();
  autocomplete($(`#${tipo}Q`), $(`#${tipo}Ac`), it => {
    const l = movDraft[tipo].find(x => x.id === it.id);
    if (l) l.cant++; else movDraft[tipo].push({ id: it.id, cant: 1, costo: it.costo });
    renderMovLines(tipo);
  }, sinCombos);
  $(`#${tipo}B`).addEventListener('change', e => {
    const k = e.target.dataset.k; if (k === undefined) return;
    movDraft[tipo][k][e.target.dataset.f] = e.target.dataset.f === 'cant' ? Math.max(1, parseInt(e.target.value, 10) || 1) : Math.max(0, +e.target.value || 0);
  });
  $(`#${tipo}B`).onclick = e => { const k = e.target.dataset.quitar; if (k !== undefined) { movDraft[tipo].splice(+k, 1); renderMovLines(tipo); } };
  $(`#${tipo}H`).onclick = e => { const id = e.target.dataset.ver; if (id) verMov(tipo, +id); };
  $(`#${tipo}OK`).onclick = async () => {
    if (!movDraft[tipo].length) return toast('Agregá artículos');
    try {
      const o = { fecha: $(`#${tipo}F`).value, comprobante: $(`#${tipo}C`).value, detalle: $(`#${tipo}D`).value, lineas: movDraft[tipo], usuario: nombreUsuario() };
      const m = ing ? await srv.registrarIngreso(o) : await srv.registrarEgreso(o);
      movDraft[tipo] = []; $(`#${tipo}C`).value = ''; $(`#${tipo}D`).value = '';
      toast(`${ing ? 'Ingreso' : 'Egreso'} N° ${m.id} registrado`); refresh();
    } catch (e) { fail(e); }
  };
}
function renderMovLines(tipo) {
  const ing = tipo === 'ingreso';
  $(`#${tipo}B`).innerHTML = movDraft[tipo].length ? movDraft[tipo].map((l, k) => { const it = items.find(i => i.id === l.id) || { nombre: '(borrado)', stock: 0 };
    return `<tr><td>${esc(it.nombre)}</td><td class="num">${it.stock}</td><td class="num"><input type="number" min="1" step="1" value="${l.cant}" data-k="${k}" data-f="cant"></td>
      ${ing ? `<td class="num"><input type="number" min="0" step="0.01" value="${l.costo}" data-k="${k}" data-f="costo"></td>` : ''}<td class="acts"><button class="sm" data-quitar="${k}">✕</button></td></tr>`; }).join('')
    : `<tr><td colspan="5" class="empty">Agregá los artículos que ${ing ? 'entran' : 'salen'}.</td></tr>`;
}
let movCache = {};
async function renderMov(tipo) {
  if (!$(`#${tipo}F`)) movSetup(tipo);
  renderMovLines(tipo);
  const ms = (await srv.movimientos({ tipo })).slice(0, 40); movCache[tipo] = ms;
  $(`#${tipo}H`).innerHTML = ms.length ? ms.map(m => `<tr><td>${m.id}</td><td>${esc(m.fecha)}</td><td>${esc([m.comprobante, m.detalle].filter(Boolean).join(' · '))}</td>
    <td class="num">${m.lineas.reduce((s, l) => s + l.cant, 0)}</td><td class="acts"><button class="sm" data-ver="${m.id}">Ver</button></td></tr>`).join('')
    : '<tr><td colspan="5" class="empty">Sin movimientos</td></tr>';
}
function verMov(tipo, id) {
  const m = movCache[tipo].find(x => x.id === id);
  modal(`<div><h2>${tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} N° ${m.id}</h2><p>${esc(m.fecha)} · ${esc(m.comprobante)} ${esc(m.detalle)} ${m.usuario ? '· ' + esc(m.usuario) : ''}</p>
    <table class="grid"><thead><tr><th>Artículo</th><th class="num">Cantidad</th>${tipo === 'ingreso' ? '<th class="num">Costo</th>' : ''}</tr></thead>
    <tbody>${m.lineas.map(l => `<tr><td>${esc(l.nombre)}</td><td class="num">${l.cant}</td>${tipo === 'ingreso' ? `<td class="num">${money(l.costo)}</td>` : ''}</tr>`).join('')}</tbody></table>
    <div class="foot"><button class="btn" data-close>Cerrar</button></div></div>`);
}

// ================= VENTAS (consulta) =================
const primeroMes = () => Core.hoy().slice(0, 8) + '01';
$('#rDesde').value = primeroMes(); $('#rHasta').value = Core.hoy();
['#rDesde', '#rHasta'].forEach(s => $(s).onchange = renderVentas);
$$('[data-rango]').forEach(b => b.onclick = () => { $('#rDesde').value = b.dataset.rango === 'hoy' ? Core.hoy() : primeroMes(); $('#rHasta').value = Core.hoy(); renderVentas(); });
let ventasCache = [];
async function renderVentas() {
  const o = { desde: $('#rDesde').value, hasta: $('#rHasta').value };
  const [r, top, val] = await Promise.all([srv.ventas(o), srv.masVendidos(o), srv.valorizacion()]);
  ventasCache = r.ventas; const t = r.totales;
  $('#rCards').innerHTML = [['Ventas', t.cantidad], ['Unidades vendidas', t.unidades], ['Total vendido', money(t.total), 1], ['Costo', money(t.costo)], ['Ganancia', money(t.ganancia), 1],
    ['En efectivo', money(t.efectivo)], ['Tarjeta / transf.', money(t.tarjeta)]].map(([l, v, h]) => `<div class="k ${h ? 'hl' : ''}"><span>${l}</span><b>${v}</b></div>`).join('');
  $('#rBody').innerHTML = r.ventas.length ? r.ventas.map(v => `<tr class="${v.anulada ? 'anulada' : ''}"><td>${v.numero}</td><td>${esc(v.fecha)}</td><td>${esc(v.usuario)}</td>
    <td class="num">${v.lineas.reduce((s, l) => s + l.cant, 0)}</td><td class="num">${money(v.total)}</td><td class="num">${money(v.total - v.costo)}</td>
    <td class="acts"><button class="sm" data-ver="${v.numero}">Ver</button></td></tr>`).join('') : '<tr><td colspan="7" class="empty">No hay ventas en esas fechas</td></tr>';
  $('#rTop').innerHTML = top.length ? top.map(x => `<tr><td>${esc(x.nombre)}</td><td class="num">${x.unidades}</td><td class="num">${money(x.total)}</td></tr>`).join('') : '<tr><td colspan="3" class="empty">—</td></tr>';
  $('#rVal').innerHTML = val.porCategoria.map(c => `<tr><td>${esc(c.categoria)}</td><td class="num">${money(c.costo)}</td><td class="num">${money(c.venta)}</td></tr>`).join('') +
    `<tr><td><b>Total</b></td><td class="num"><b>${money(val.costo)}</b></td><td class="num"><b>${money(val.venta)}</b></td></tr>`;
}
$('#rBody').onclick = e => { const n = e.target.dataset.ver; if (n) mostrarVenta(ventasCache.find(v => v.numero === +n)); };

// ================= CAJA =================
$('#cFecha').value = Core.hoy(); $('#cFecha').onchange = renderCaja;
let cajaCache = [];
async function renderCaja() {
  const c = await srv.caja($('#cFecha').value || Core.hoy());
  $('#cCards').innerHTML = [['Efectivo en caja', money(c.efectivoEnCaja), 1], ['Ventas en efectivo', money(c.ventasEfectivo)], ['Ventas con tarjeta / transf.', money(c.ventasTarjeta)],
    ['Total vendido', money(c.totalVendido)], ['Cantidad de ventas', c.cantidadVentas], ['Ingresos de efectivo', money(c.ingresos)], ['Retiros', money(c.retiros)]]
    .map(([l, v, h]) => `<div class="k ${h ? 'hl' : ''}"><span>${l}</span><b>${v}</b></div>`).join('');
  const adm = isAdmin(); cajaCache = c.movimientos;
  $('#cBody').innerHTML = c.movimientos.length ? c.movimientos.map(m => `<tr${m.anulado ? ' class="anulada"' : ''}><td>${esc(m.fecha.slice(11))}</td><td>${m.tipo === 'ingreso' ? 'Ingreso' : 'Retiro'}${m.anulado ? ' <b>(anulado)</b>' : ''}</td><td>${esc(m.detalle)}${m.editadoFecha ? ' <small>(editado)</small>' : ''}</td>
    <td>${esc(m.usuario)}</td><td class="num">${m.tipo === 'retiro' ? '− ' : ''}${money(m.monto)}</td>
    <td class="acts">${adm && !m.anulado && m.id ? `<button class="sm" data-ced="${m.id}">Editar</button> <button class="sm danger" data-can="${m.id}">Anular</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="empty">Sin movimientos manuales. Usá “Ingresar efectivo” para el cambio inicial del día.</td></tr>';
  const esHoy = $('#cFecha').value === Core.hoy(); $('#cIng').disabled = $('#cRet').disabled = !esHoy;
}
function cajaDialog(tipo) {
  const d = modal(`<form method="dialog"><h2>${tipo === 'ingreso' ? 'Ingresar efectivo a la caja' : 'Retirar efectivo de la caja'}</h2>
    <label>Monto</label><input name="m" type="number" min="0.01" step="0.01" required>
    <label>Detalle</label><input name="d" placeholder="${tipo === 'ingreso' ? 'Ej: cambio inicial' : 'Ej: pago a proveedor'}">
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="btn">Confirmar</button></div></form>`);
  const f = d.querySelector('form'); setTimeout(() => f.m.focus(), 30);
  f.onsubmit = async e => { e.preventDefault(); await run(() => srv.cajaMov({ tipo, monto: f.m.value, detalle: f.d.value, usuario: nombreUsuario() })); d.close(); renderCaja(); };
}
$('#cIng').onclick = () => cajaDialog('ingreso'); $('#cRet').onclick = () => cajaDialog('retiro');
function cajaEditDialog(m) {
  const d = modal(`<form method="dialog"><h2>Editar ${m.tipo === 'ingreso' ? 'ingreso' : 'retiro'} de caja</h2><p class="hint">${esc(m.fecha)}${m.usuario ? ' · ' + esc(m.usuario) : ''}</p>
    <label>Monto</label><input name="m" type="number" min="0.01" step="0.01" required value="${m.monto}">
    <label>Detalle</label><input name="d" value="${esc(m.detalle)}">
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="btn">Guardar</button></div></form>`);
  const f = d.querySelector('form'); setTimeout(() => f.m.focus(), 30);
  f.onsubmit = async e => { e.preventDefault(); await run(() => srv.cajaEditar({ id: m.id, monto: f.m.value, detalle: f.d.value })); d.close(); toast('Movimiento actualizado'); renderCaja(); };
}
$('#cBody').onclick = async e => {
  const ed = e.target.dataset.ced, an = e.target.dataset.can;
  const m = cajaCache.find(x => x.id === +(ed || an)); if (!m) return;
  if (ed) return cajaEditDialog(m);
  if (!confirm(`¿Anular este ${m.tipo === 'ingreso' ? 'ingreso' : 'retiro'} de ${money(m.monto)}? Deja de contar en la caja.`)) return;
  await run(() => srv.cajaAnular(m.id)); toast('Movimiento anulado'); renderCaja();
};

// ================= ETIQUETAS =================
let etiq = LS.get('cs-etiq') || [];
const saveEtiq = () => LS.set('cs-etiq', etiq);
autocomplete($('#eQ'), $('#eAc'), it => { const e = etiq.find(x => x.id === it.id); if (e) e.n++; else etiq.push({ id: it.id, n: 1 }); saveEtiq(); renderEtiquetas(); });
function renderEtiquetas() {
  const cats = [...new Set(items.map(i => i.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), cur = $('#eCat').value;
  $('#eCat').innerHTML = '<option value="">Todas</option>' + cats.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  etiq = etiq.filter(e => items.some(i => i.id === e.id));
  const L = +$('#eLista').value || 0;
  $('#eBody').innerHTML = etiq.length ? etiq.map((e, k) => { const i = items.find(x => x.id === e.id);
    return `<tr><td>${esc(i.codigo) || '<i class="hint">(se asigna)</i>'}</td><td>${esc(i.nombre)}</td><td class="num">${money(i.precios[L])}</td>
      <td class="num"><input type="number" min="1" step="1" value="${e.n}" data-k="${k}"></td><td class="acts"><button class="sm" data-quitar="${k}">✕</button></td></tr>`; }).join('')
    : '<tr><td colspan="5" class="empty">Agregá artículos para imprimir sus etiquetas.</td></tr>';
}
$('#eBody').addEventListener('change', e => { const k = e.target.dataset.k; if (k !== undefined) { etiq[k].n = Math.max(1, parseInt(e.target.value, 10) || 1); saveEtiq(); } });
$('#eBody').onclick = e => { const k = e.target.dataset.quitar; if (k !== undefined) { etiq.splice(+k, 1); saveEtiq(); renderEtiquetas(); } };
$('#eLista').onchange = renderEtiquetas; $('#eCat').onchange = renderEtiquetas;
$('#eTodos').onclick = () => { const c = $('#eCat').value; items.filter(i => !c || i.categoria === c).forEach(i => { if (!etiq.some(e => e.id === i.id)) etiq.push({ id: i.id, n: 1 }); }); saveEtiq(); renderEtiquetas(); };
$('#eLimpiar').onclick = () => { etiq = []; saveEtiq(); renderEtiquetas(); };
$('#ePrint').onclick = async () => {
  if (!etiq.length) return toast('No hay etiquetas');
  const sinCod = etiq.filter(e => !items.find(i => i.id === e.id).codigo).map(e => e.id);
  if (sinCod.length) { await run(() => srv.asignarCodigos(sinCod)); await refresh(); }
  const L = +$('#eLista').value || 0;
  const html = etiq.flatMap(e => { const i = items.find(x => x.id === e.id);
    const one = `<div class="e"><div class="n">${esc(i.nombre)}</div><div class="p">${money(i.precios[L])}</div>${Core.barcodeSVG(i.codigo, 40)}<div class="c">${esc(i.codigo)}</div></div>`;
    return Array(e.n).fill(one); }).join('');
  printHTML(`<div class="p-etiq">${html}</div>`);
};

// ================= CONFIGURACIÓN =================
async function renderConfig() {
  $('#gNeg').value = config.negocio;
  [['#gDir', 'direccion'], ['#gIg', 'instagram'], ['#gTel', 'telefono'], ['#gWa', 'whatsapp'], ['#gCuit', 'cuit'], ['#gIva', 'iva'], ['#gPie', 'pie'], ['#gRs', 'razonSocial'], ['#gMail', 'email'], ['#gLoc', 'localidad'], ['#gIibb', 'iibb'], ['#gIni', 'inicio'], ['#gWeb', 'web']].forEach(([s, k]) => { $(s).value = config[k] || ''; });
  $('#gListas').innerHTML = config.listas.map((l, k) => `<label>Nombre de la lista ${k + 1}</label><input data-lista="${k}" value="${esc(l)}">`).join('');
  const cats = await srv.categorias();
  $('#gCats').innerHTML = cats.length ? `<table class="grid">${cats.map(c => `<tr><td>${esc(c)}</td><td class="num">${items.filter(i => i.categoria === c).length} art.</td>
    <td class="acts"><button class="sm" data-ren="${esc(c)}">Renombrar</button></td></tr>`).join('')}</table>` : '<p class="hint">Las categorías se crean al cargar artículos.</p>';
  const us = await srv.usuarios();
  $('#gUsers').innerHTML = us.length ? us.map(u => `<tr><td>${esc(u.nombre)}</td><td>${u.nivel === 'admin' ? 'Administrador' : 'Vendedor'}</td>
    <td class="acts"><button class="sm" data-uedit="${esc(u.nombre)}">Cambiar</button><button class="danger sm" data-udel="${esc(u.nombre)}">Borrar</button></td></tr>`).join('')
    : '<tr><td colspan="3" class="empty">Sin usuarios (no se pide clave)</td></tr>';
}
$('#gSave').onclick = async () => {
  await run(() => srv.setConfig({ negocio: $('#gNeg').value, direccion: $('#gDir').value, instagram: $('#gIg').value, telefono: $('#gTel').value,
    whatsapp: $('#gWa').value, cuit: $('#gCuit').value, iva: $('#gIva').value, pie: $('#gPie').value, razonSocial: $('#gRs').value, email: $('#gMail').value, localidad: $('#gLoc').value, iibb: $('#gIibb').value, inicio: $('#gIni').value, web: $('#gWeb').value, listas: $$('[data-lista]').map(i => i.value) })); toast('Guardado'); refresh();
};
$('#gCats').onclick = async e => {
  const c = e.target.dataset.ren; if (!c) return;
  const d = modal(`<form method="dialog"><h2>Renombrar categoría</h2><label>Nuevo nombre para "${esc(c)}"</label><input id="rcN" value="${esc(c)}">
    <div class="foot"><button type="button" class="ghost" data-close>Cancelar</button><button class="btn" id="rcOK">Guardar</button></div></form>`);
  setTimeout(() => d.querySelector('#rcN').select(), 30);
  d.querySelector('#rcOK').onclick = async ev => {
    ev.preventDefault(); const n = d.querySelector('#rcN').value.trim(); if (!n || n === c) { d.close(); return; }
    d.close(); const r = await run(() => srv.renombrarCategoria(c, n)); toast(`${r} artículos actualizados`); refresh();
  };
};
function userDialog(nombre) {
  const d = modal(`<form method="dialog"><h2>${nombre ? 'Modificar usuario' : 'Nuevo usuario'}</h2>
    <label>Usuario</label><input name="n" value="${esc(nombre || '')}" ${nombre ? 'readonly' : 'required'}>
    <label>Clave ${nombre ? '(dejar vacía para no cambiarla)' : ''}</label><input name="c" type="password" ${nombre ? '' : 'required'}>
    <label>Nivel</label><select name="l"><option value="admin">Administrador</option><option value="vendedor">Vendedor</option></select>
    <div class="err" id="uErr"></div>
    <div class="foot"><button type="button" class="sm" data-close>Cancelar</button><button class="btn">Guardar</button></div></form>`);
  const f = d.querySelector('form');
  srv.usuarios().then(us => { const u = us.find(x => x.nombre === nombre); if (u) f.l.value = u.nivel; });
  f.onsubmit = async e => {
    e.preventDefault();
    try {
      const primero = !(await srv.usuarios()).length;
      const u = await srv.guardarUsuario({ nombre: f.n.value, clave: f.c.value, nivel: f.l.value });
      d.close(); toast('Usuario guardado');
      if (primero || (user && user.nombre === u.nombre)) { user = u; sessionStorage.setItem('cs-user', JSON.stringify(u)); applyPerms(); }
      renderConfig();
    } catch (er) { d.querySelector('#uErr').textContent = er.message; }
  };
}
$('#gUserNew').onclick = () => userDialog(null);
$('#gUsers').onclick = async e => {
  const ed = e.target.dataset.uedit, del = e.target.dataset.udel;
  if (ed) userDialog(ed);
  if (del && confirm(`¿Borrar el usuario "${del}"?`)) {
    await run(() => srv.borrarUsuario(del));
    if (user && user.nombre === del) { sessionStorage.removeItem('cs-user'); location.reload(); }
    if (!(await srv.usuarios()).length) { user = null; sessionStorage.removeItem('cs-user'); applyPerms(); }
    renderConfig();
  }
};

// ================= INICIO / LOGIN =================
async function start() {
  await refresh();
  const us = await srv.usuarios();
  const saved = JSON.parse(sessionStorage.getItem('cs-user') || 'null');
  if (us.length && !(saved && us.some(u => u.nombre === saved.nombre))) {
    $('#loginNeg').textContent = config.negocio; $('#login').hidden = false; setTimeout(() => $('#lUser').focus(), 50);
  } else { user = us.length ? us.find(u => u.nombre === saved.nombre) : null; applyPerms(); }
  renderCart();
}
$('#loginF').onsubmit = async e => {
  e.preventDefault();
  const u = await srv.login($('#lUser').value, $('#lPass').value);
  if (!u) { $('#lErr').textContent = 'Usuario o clave incorrectos'; return; }
  user = u; sessionStorage.setItem('cs-user', JSON.stringify(u)); $('#login').hidden = true; $('#lPass').value = '';
  applyPerms(); go(isAdmin() ? 'articulos' : 'vender');
};
(window.activacion ? window.activacion() : Promise.resolve()).then(start).catch(e => alert(e.message + '\n\nPara revisar la conexión: Modo técnico (Ctrl+Shift+T) → Red.'));

// En red: si otra PC cambió algo, se actualiza la pantalla (sin interrumpir si se está escribiendo o hay una ventana abierta)
(async () => {
  const info = await srv.appInfo().catch(() => ({}));
  if (!info.pc || !srv.rev) return;
  let ultimo = await srv.rev().catch(() => 0);
  setInterval(async () => {
    const r = await srv.rev().catch(() => ultimo);
    if (r === ultimo) return;
    const a = document.activeElement;
    if (document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value)) return;
    ultimo = r; refresh().catch(() => {});
  }, 4000);
})();
// Versión web: instalable como app (en el programa de PC no aplica)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
