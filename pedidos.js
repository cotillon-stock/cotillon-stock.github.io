// ================= PEDIDOS A PROVEEDORES =================
// Desde Artículos: lista de lo que está en el stock mínimo o menos, agrupado por proveedor, para mandar por WhatsApp o imprimir.
// Usa las funciones comunes de app.js (srv, money, esc, modal, toast, fail, $).
(function () {
  async function pedido() {
    const grupos = await srv.pedidoSugerido();
    const d = modal(`<div><h2>📦 Pedido a proveedores</h2>
      <p class="hint">Artículos con stock en el mínimo o menos. La cantidad sugerida completa hasta el doble del mínimo; se puede cambiar.</p>
      <div class="bar"><button class="ghost" id="pdProv">🏭 Proveedores</button></div>
      ${grupos.length ? grupos.map((g, gi) => `<div class="card" style="margin:12px 0;padding:12px">
        <h3 style="margin:0 0 6px">${g.proveedor ? esc(g.proveedor) : 'Sin proveedor asignado'} ${g.telefono ? `<small class="mut">📞 ${esc(g.telefono)}</small>` : ''}</h3>
        ${g.proveedor ? '' : '<p class="hint">Asigná el proveedor en cada artículo (Modificar artículo → Proveedor).</p>'}
        <table class="grid"><thead><tr><th>Artículo</th><th class="num">Stock</th><th class="num">Mínimo</th><th class="num" style="width:110px">Pedir</th></tr></thead>
        <tbody>${g.items.map((i, k) => `<tr><td>${esc(i.nombre)} <small class="mut">${esc(i.codigo)}</small></td><td class="num">${i.stock}</td><td class="num">${i.stockMin}</td>
          <td class="num"><input type="number" min="0" step="1" value="${i.pedir}" data-g="${gi}" data-k="${k}"></td></tr>`).join('')}</tbody></table>
        <div class="foot"><button class="ghost" data-pr="${gi}">🖨️ Imprimir</button><button class="btn" data-wa="${gi}">📲 Enviar por WhatsApp</button></div></div>`).join('')
        : '<p class="empty">No hay artículos con stock bajo. Para que aparezcan, cargá el "Stock mínimo" en cada artículo.</p>'}
      <div class="foot"><button class="btn" data-close>Cerrar</button></div></div>`, 'wide');
    d.addEventListener('change', e => { const t = e.target; if (t.dataset.g !== undefined) grupos[t.dataset.g].items[t.dataset.k].pedir = Math.max(0, parseInt(t.value, 10) || 0); });
    const lineas = g => g.items.filter(i => i.pedir > 0);
    d.querySelectorAll('[data-wa]').forEach(b => b.onclick = () => {
      const g = grupos[b.dataset.wa], ls = lineas(g); if (!ls.length) return toast('No hay nada para pedir');
      const L = [`Hola${g.proveedor ? ' ' + g.proveedor : ''}! Te paso el pedido de *${config.negocio}*:`, ''];
      ls.forEach(i => L.push(`• ${i.pedir} x ${i.nombre}${i.codigo ? ` (${i.codigo})` : ''}`));
      L.push('', '¡Gracias!');
      window.abrirWhatsApp(g.telefono, L.join('\n'));
    });
    d.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => {
      const g = grupos[b.dataset.pr], ls = lineas(g); if (!ls.length) return toast('No hay nada para pedir');
      printHTML(`<div class="p-lista"><h1>${esc(config.negocio)} — Pedido${g.proveedor ? ' a ' + esc(g.proveedor) : ''}</h1><div class="fecha">${new Date().toLocaleDateString('es-AR')}</div>
        <table><thead><tr><th>Cant.</th><th>Artículo</th><th>Código</th></tr></thead><tbody>${ls.map(i => `<tr><td>${i.pedir}</td><td>${esc(i.nombre)}</td><td>${esc(i.codigo)}</td></tr>`).join('')}</tbody></table></div>`);
    });
    d.querySelector('#pdProv').onclick = () => { d.close(); listaProveedores(); };
  }

  async function listaProveedores() {
    const ps = await srv.proveedores();
    const d = modal(`<div><h2>🏭 Proveedores</h2>
      <table class="grid"><thead><tr><th>Proveedor</th><th>WhatsApp</th><th class="num">Artículos</th><th></th></tr></thead>
      <tbody>${ps.length ? ps.map((p, k) => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.telefono) || '<span class="mut">—</span>'}</td><td class="num">${p.articulos}</td>
        <td class="acts"><button class="sm" data-ed="${k}">Editar</button>${p.id ? `<button class="sm" data-del="${k}">✕</button>` : ''}</td></tr>`).join('')
        : '<tr><td colspan="4" class="empty">Todavía no hay proveedores</td></tr>'}</tbody></table>
      <div class="foot"><button class="ghost" id="pvVolver">← Volver al pedido</button><button class="btn" id="pvNuevo">+ Nuevo proveedor</button></div></div>`, 'wide');
    d.querySelector('#pvNuevo').onclick = () => { d.close(); editar({}); };
    d.querySelector('#pvVolver').onclick = () => { d.close(); pedido(); };
    d.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { d.close(); editar(ps[b.dataset.ed]); });
    d.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const p = ps[b.dataset.del]; if (!confirm(`¿Borrar el proveedor ${p.nombre}? Los artículos conservan el nombre.`)) return;
      try { await srv.proveedorBorrar(p.id); d.close(); listaProveedores(); } catch (e) { fail(e); }
    });
  }
  function editar(p) {
    const d = modal(`<form method="dialog"><h2>${p.id ? 'Editar' : 'Nuevo'} proveedor</h2>
      <label>Nombre *</label><input id="pvN" value="${esc(p.nombre || '')}">
      <label>WhatsApp / teléfono</label><input id="pvT" value="${esc(p.telefono || '')}" inputmode="tel" placeholder="Ej: 341 5123456">
      <label>Notas</label><input id="pvO" value="${esc(p.obs || '')}" placeholder="Ej: entrega los martes">
      ${p.id ? '<p class="hint">Si cambiás el nombre, se cambia también en sus artículos.</p>' : ''}
      <div class="foot"><button type="button" class="ghost" data-close>Cancelar</button><button class="btn" id="pvOK">Guardar</button></div></form>`);
    d.querySelector('#pvOK').onclick = async e => {
      e.preventDefault();
      try {
        await srv.proveedorGuardar({ id: p.id || 0, nombre: d.querySelector('#pvN').value, telefono: d.querySelector('#pvT').value, obs: d.querySelector('#pvO').value });
        d.close(); toast('Proveedor guardado'); await refresh(); listaProveedores();
      } catch (er) { fail(er); }
    };
  }
  window.pedidoProveedores = pedido;
})();
