// ================= CLIENTES Y CUENTA CORRIENTE =================
// Usa las funciones comunes de app.js (srv, money, esc, modal, toast, fail, nombreUsuario, $).
(function () {
  let lista = [];
  const s = document.getElementById('t-clientes');
  const fecha = f => f.slice(0, 10).split('-').reverse().join('/') + f.slice(10);
  const saldoTxt = n => n > 0 ? `<b style="color:var(--red)">Debe ${money(n)}</b>` : n < 0 ? `<b style="color:var(--green)">A favor ${money(-n)}</b>` : '<span class="mut">Al día</span>';

  // Buscador de clientes reutilizable (Vender y Remitos)
  window.clienteAC = function (input, box, onPick) {
    let res = [], sel = 0, cache = null;
    const show = async () => {
      if (!cache) cache = await srv.clientes();
      const q = sinAcentos(input.value.trim());
      res = !q ? [] : cache.filter(c => sinAcentos(c.nombre).includes(q) || c.telefono.includes(q)).slice(0, 10); sel = 0;
      box.innerHTML = res.map((c, k) => `<div data-k="${k}" class="${k ? '' : 'sel'}"><span>${esc(c.nombre)} <small>${esc(c.telefono)}</small></span><small>${c.saldo > 0 ? 'debe ' + money(c.saldo) : ''}</small></div>`).join('');
      box.classList.toggle('show', res.length > 0);
    };
    input.addEventListener('focus', () => { cache = null; });
    input.addEventListener('input', show);
    input.addEventListener('keydown', e => {
      if (!box.classList.contains('show')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length; box.querySelectorAll('div').forEach((d, k) => d.classList.toggle('sel', k === sel)); }
      else if (e.key === 'Enter' && res[sel]) { e.preventDefault(); box.classList.remove('show'); onPick(res[sel]); }
      else if (e.key === 'Escape') box.classList.remove('show');
    });
    box.addEventListener('mousedown', e => { const d = e.target.closest('[data-k]'); if (d) { e.preventDefault(); box.classList.remove('show'); onPick(res[+d.dataset.k]); } });
    input.addEventListener('blur', () => setTimeout(() => box.classList.remove('show'), 150));
  };

  function setup() {
    s.innerHTML = `<div class="bar"><input id="clQ" class="grow" placeholder="Buscar cliente por nombre, teléfono, CUIT/DNI, email o localidad…" autocomplete="off">
        <label class="chk"><input type="checkbox" id="clDeben"> Solo los que deben</label><button class="btn" id="clNuevo">+ Nuevo cliente</button></div>
      <div class="cards" id="clCards"></div>
      <table class="grid"><thead><tr><th>Cliente</th><th>Teléfono</th><th>Dirección</th><th class="num">Saldo</th><th class="c-v"></th></tr></thead><tbody id="clB"></tbody></table>`;
    $('#clQ').oninput = pintar; $('#clDeben').onchange = pintar;
    $('#clNuevo').onclick = () => editar();
    $('#clB').onclick = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) ficha(+id); };
  }
  function pintar() {
    const q = sinAcentos($('#clQ').value.trim()), deben = $('#clDeben').checked;
    const ls = lista.filter(c => (!q || ['nombre', 'telefono', 'cuit', 'razonSocial', 'contacto', 'email', 'localidad'].some(k => sinAcentos(c[k]).includes(q))) && (!deben || c.saldo > 0));
    $('#clB').innerHTML = ls.length ? ls.map(c => `<tr data-id="${c.id}" style="cursor:pointer"><td>${esc(c.nombre)}</td><td>${esc(c.telefono)}</td><td>${esc(c.direccion)}</td>
      <td class="num">${saldoTxt(c.saldo)}</td><td class="acts"><button class="sm">Ver</button></td></tr>`).join('')
      : `<tr><td colspan="5" class="empty">${lista.length ? 'No hay clientes con ese filtro' : 'Todavía no hay clientes. Se crean con "+ Nuevo cliente" o al hacer un remito.'}</td></tr>`;
    const deuda = lista.reduce((t, c) => t + Math.max(0, c.saldo), 0);
    $('#clCards').innerHTML = `<div class="k"><span>Clientes</span><b>${lista.length}</b></div><div class="k"><span>Deben</span><b>${lista.filter(c => c.saldo > 0).length}</b></div>
      <div class="k hl"><span>Total a cobrar</span><b>${money(deuda)}</b></div>`;
  }
  async function render() { if (!$('#clQ')) setup(); lista = await srv.clientes(); pintar(); }

  const IVAS = ['', 'Consumidor final', 'Monotributista', 'Responsable inscripto', 'Exento'];
  const CAMPOS = [['razonSocial', 'Razón social'], ['cuit', 'CUIT / DNI'], ['iva', 'Condición frente al IVA', '', 'iva'], ['contacto', 'Persona de contacto', 'Si es empresa o escuela'],
    ['telefono', 'WhatsApp / teléfono', 'Ej: 341 5123456', 'tel'], ['email', 'Email', '', 'email'], ['direccion', 'Dirección'], ['localidad', 'Localidad'],
    ['cp', 'Código postal'], ['cumple', 'Cumpleaños', 'Ej: 15/03'], ['web', 'Instagram / web']];
  window.CAMPOS_CLIENTE = CAMPOS;
  function editar(c = {}) {
    const d = modal(`<form method="dialog"><h2>${c.id ? 'Editar cliente' : 'Nuevo cliente'}</h2>
      <div class="rm-fields"><div><label>Nombre *</label><input id="ceN" value="${esc(c.nombre || '')}"></div>
      ${CAMPOS.map(([k, l, ph, ty]) => `<div><label>${l}</label>${ty === 'iva'
        ? `<select data-c="iva">${IVAS.map(v => `<option value="${v}" ${v === (c.iva || '') ? 'selected' : ''}>${v || '—'}</option>`).join('')}</select>`
        : `<input data-c="${k}" value="${esc(c[k] || '')}"${ph ? ` placeholder="${ph}"` : ''}${ty === 'tel' ? ' inputmode="tel"' : ty === 'email' ? ' type="email"' : ''}>`}</div>`).join('')}</div>
      <label>Notas</label><textarea id="ceO" rows="2" style="width:100%;box-sizing:border-box">${esc(c.obs || '')}</textarea>
      <p class="hint">Solo el nombre es obligatorio.</p>
      <div class="foot"><button type="button" class="ghost" data-close>Cancelar</button><button class="btn" id="ceOK">Guardar</button></div></form>`, 'wide');
    setTimeout(() => d.querySelector('#ceN').focus(), 50);
    d.querySelector('#ceOK').onclick = async e => {
      e.preventDefault();
      try {
        const o = { id: c.id, nombre: d.querySelector('#ceN').value, obs: d.querySelector('#ceO').value };
        d.querySelectorAll('[data-c]').forEach(i => o[i.dataset.c] = i.value);
        const n = await srv.clienteGuardar(o);
        d.close(); toast('Cliente guardado'); await render(); if (c.id) ficha(n.id);
      } catch (er) { fail(er); }
    };
  }

  async function ficha(id) {
    const { cliente: c, saldo, movs } = await srv.ctaCte(id);
    const d = modal(`<div><h2>${esc(c.nombre)}</h2>
      ${(() => { const ds = CAMPOS.filter(([k]) => c[k]); return ds.length ? `<table class="grid" style="margin-bottom:10px"><tbody>${ds.map(([k, l]) => `<tr><td class="mut" style="width:35%">${l}</td><td>${esc(c[k])}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Sin datos cargados</p>'; })()}
      ${c.obs ? `<p class="ficha-obs">${esc(c.obs)}</p>` : ''}
      <div class="cards"><div class="k hl"><span>Saldo de cuenta corriente</span><b>${saldo > 0 ? 'Debe ' + money(saldo) : saldo < 0 ? 'A favor ' + money(-saldo) : 'Al día'}</b></div></div>
      <div class="bar"><button class="btn" id="cfPago">💵 Registrar pago</button><button class="ghost" id="cfCargo">➕ Cargar deuda</button>
        <button class="ghost" id="cfWA">📲 Enviar estado por WhatsApp</button></div>
      <table class="grid"><thead><tr><th>Fecha</th><th>Detalle</th><th class="num">Debe</th><th class="num">Pagó</th><th class="c-v"></th></tr></thead>
      <tbody>${movs.length ? movs.map(m => `<tr style="${m.anulado ? 'text-decoration:line-through;opacity:.5' : ''}"><td>${fecha(m.fecha)}</td>
        <td>${esc(m.detalle)}${m.medio ? ' <small class="mut">(' + m.medio + ')</small>' : ''}${m.anulado ? ' <small>ANULADO</small>' : ''}</td>
        <td class="num">${m.tipo === 'cargo' ? money(m.monto) : ''}</td><td class="num">${m.tipo === 'pago' ? money(m.monto) : ''}</td>
        <td class="acts">${!m.anulado && !m.venta && isAdmin() ? `<button class="sm" data-anular="${m.id}">Anular</button>` : ''}</td></tr>`).join('')
        : '<tr><td colspan="5" class="empty">Sin movimientos</td></tr>'}</tbody></table>
      <div class="foot">${isAdmin() ? '<button class="danger" id="cfBorrar">Borrar cliente</button>' : ''}<button class="ghost" id="cfEdit">✏️ Editar datos</button><button class="btn" data-close>Cerrar</button></div></div>`, 'wide');
    const re = async () => { d.close(); await render(); ficha(id); };
    d.querySelector('#cfEdit').onclick = () => { d.close(); editar(c); };
    d.querySelector('#cfPago').onclick = () => { d.close(); movimiento(c, saldo, 'pago'); };
    d.querySelector('#cfCargo').onclick = () => { d.close(); movimiento(c, saldo, 'cargo'); };
    d.querySelector('#cfWA').onclick = () => enviarEstado(c, saldo, movs);
    const b = d.querySelector('#cfBorrar');
    if (b) b.onclick = async () => { if (!confirm(`¿Borrar a ${c.nombre}?`)) return; try { await srv.clienteBorrar(c.id); d.close(); toast('Cliente borrado'); render(); } catch (e) { fail(e); } };
    d.querySelector('tbody').onclick = async e => {
      const a = e.target.dataset.anular; if (!a) return;
      if (!confirm('¿Anular este movimiento? Si fue un pago en efectivo, también se saca de la caja.')) return;
      try { await srv.ctaAnular(+a); re(); } catch (er) { fail(er); }
    };
  }

  function movimiento(c, saldo, tipo) {
    const pago = tipo === 'pago';
    const d = modal(`<form method="dialog"><h2>${pago ? '💵 Registrar pago' : '➕ Cargar deuda'} — ${esc(c.nombre)}</h2>
      <p class="mut">Saldo actual: ${saldo > 0 ? 'debe ' + money(saldo) : saldo < 0 ? 'a favor ' + money(-saldo) : 'al día'}</p>
      <label>Monto</label><input id="cmM" type="number" min="0" step="0.01" value="${pago && saldo > 0 ? saldo : ''}">
      ${pago ? `<label>Forma de pago</label><select id="cmP"><option value="efectivo">Efectivo (entra a la caja)</option><option value="transferencia">Transferencia / tarjeta</option></select>` : ''}
      <label>Detalle</label><input id="cmD" placeholder="${pago ? 'Pago' : 'Ej: saldo anterior'}">
      <div class="foot"><button type="button" class="ghost" data-close>Cancelar</button><button class="btn" id="cmOK">Guardar</button></div></form>`);
    setTimeout(() => d.querySelector('#cmM').select(), 50);
    d.querySelector('#cmOK').onclick = async e => {
      e.preventDefault();
      try {
        const o = { clienteId: c.id, monto: +d.querySelector('#cmM').value, detalle: d.querySelector('#cmD').value, usuario: nombreUsuario() };
        const r = pago ? await srv.ctaPago({ ...o, medio: d.querySelector('#cmP').value }) : await srv.ctaCargo(o);
        d.close(); toast(`Guardado. Saldo: ${r.saldo > 0 ? 'debe ' + money(r.saldo) : 'al día'}`); await render(); ficha(c.id);
      } catch (er) { fail(er); }
    };
  }

  function enviarEstado(c, saldo, movs) {
    const L = [`*${config.negocio}*`, `Estado de cuenta — *${c.nombre}*`, `Fecha: ${new Date().toLocaleDateString('es-AR')}`, '', '*Últimos movimientos:*'];
    movs.filter(m => !m.anulado).slice(0, 10).reverse().forEach(m => L.push(`• ${fecha(m.fecha).slice(0, 10)} ${m.detalle}: ${m.tipo === 'cargo' ? '' : '−'}${money(m.monto)}`));
    L.push('', saldo > 0 ? `*Saldo a pagar: ${money(saldo)}*` : saldo < 0 ? `*Saldo a favor: ${money(-saldo)}*` : '*Su cuenta está al día. ¡Gracias!*');
    window.abrirWhatsApp(c.telefono, L.join('\n'));
  }

  window.renderClientes = render;
})();
