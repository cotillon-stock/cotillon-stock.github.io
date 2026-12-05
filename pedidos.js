// ================= PEDIDOS A PROVEEDORES =================
// Desde Artículos: lista de lo que está en el stock mínimo o menos, agrupado por proveedor, para mandar por WhatsApp o imprimir.
// Usa las funciones comunes de app.js (srv, money, esc, modal, toast, fail, $).
(function () {
  async function pedido(soloProv) {
    const grupos = await srv.pedidoSugerido(), provs = await srv.proveedores();
    const nuevoGrupo = nombre => { const p = provs.find(x => sinAcentos(x.nombre) === sinAcentos(nombre)); const g = { proveedor: p ? p.nombre : nombre, telefono: p ? p.telefono : '', items: [] }; grupos.push(g); return g; };
    if (soloProv && !grupos.some(g => sinAcentos(g.proveedor) === sinAcentos(soloProv))) nuevoGrupo(soloProv);
    const d = modal(`<div><h2>📦 Pedido a proveedores</h2>
      <p class="hint">Aparecen solos los artículos con stock en el mínimo o menos (se pide hasta el doble del mínimo). Podés cambiar cantidades, quitar artículos o agregar cualquier otro.</p>
      <div class="bar"><button class="ghost" id="pdProv">🏭 Proveedores</button>
        <select id="pdOtro" style="max-width:280px"></select></div>
      <div id="pdGr"></div>
      <div class="foot"><button class="btn" data-close>Cerrar</button></div></div>`, 'wide');
    const cont = d.querySelector('#pdGr');
    function pintar() {
      const usados = new Set(grupos.map(g => sinAcentos(g.proveedor)));
      d.querySelector('#pdOtro').innerHTML = '<option value="">+ Pedido a otro proveedor…</option>' + provs.filter(p => !usados.has(sinAcentos(p.nombre))).map(p => `<option>${esc(p.nombre)}</option>`).join('');
      cont.innerHTML = grupos.length ? grupos.map((g, gi) => `<div class="card" style="margin:12px 0;padding:12px">
        <h3 style="margin:0 0 6px">${g.proveedor ? esc(g.proveedor) : 'Sin proveedor asignado'} ${g.telefono ? `<small class="mut">📞 ${esc(g.telefono)}</small>` : ''}</h3>
        ${g.proveedor ? '' : '<p class="hint">Asigná el proveedor en cada artículo (Modificar artículo → Proveedor).</p>'}
        <table class="grid"><thead><tr><th>Artículo</th><th class="num">Stock</th><th class="num">Mínimo</th><th class="num" style="width:110px">Pedir</th><th></th></tr></thead>
        <tbody>${g.items.length ? g.items.map((i, k) => `<tr><td>${esc(i.nombre)} <small class="mut">${esc(i.codigo)}</small></td><td class="num">${i.stock}</td><td class="num">${i.stockMin}</td>
          <td class="num"><input type="number" min="0" step="1" value="${i.pedir}" data-g="${gi}" data-k="${k}"></td>
          <td class="acts"><button class="sm" data-q="${gi}:${k}" title="Quitar del pedido">✕</button></td></tr>`).join('')
          : '<tr><td colspan="5" class="empty">Agregá artículos con el buscador de abajo</td></tr>'}</tbody></table>
        <div class="ac" style="margin-top:8px"><input data-ac="${gi}" placeholder="+ Agregar artículo (nombre o código)…" autocomplete="off"><div class="ac-list"></div></div>
        <div class="foot"><button class="ghost" data-pr="${gi}">🖨️ Imprimir</button><button class="btn" data-wa="${gi}">📲 Enviar por WhatsApp</button></div></div>`).join('')
        : '<p class="empty">No hay artículos con stock bajo. Elegí "+ Pedido a otro proveedor" para armar uno.</p>';
      cont.querySelectorAll('[data-ac]').forEach(inp => autocomplete(inp, inp.nextElementSibling, it => {
        const g = grupos[inp.dataset.ac];
        const ya = g.items.find(x => x.id === it.id);
        if (ya) ya.pedir += 1; else g.items.push({ id: it.id, codigo: it.codigo, nombre: it.nombre, stock: it.stock, stockMin: it.stockMin, costo: it.costo, pedir: 1 });
        pintar(); const n = cont.querySelector(`[data-ac="${inp.dataset.ac}"]`); n.focus();
        const q = cont.querySelectorAll(`[data-g="${inp.dataset.ac}"]`); const last = [...q].find(x => g.items[x.dataset.k].id === it.id); if (last) last.select();
      }, () => {
        // al tocar: primero los artículos de ese proveedor, después el resto (sin combos y sin los que ya están)
        const g = grupos[inp.dataset.ac], ya = new Set(g.items.map(x => x.id));
        const libres = items.filter(i => !ya.has(i.id) && !(i.componentes && i.componentes.length)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        const suyo = i => g.proveedor && sinAcentos(i.proveedor || '') === sinAcentos(g.proveedor);
        return [...libres.filter(suyo), ...libres.filter(i => !suyo(i))];
      }));
    }
    pintar();
    d.querySelector('#pdOtro').onchange = e => { if (!e.target.value) return; nuevoGrupo(e.target.value); pintar(); const ins = cont.querySelectorAll('[data-ac]'); ins[ins.length - 1].focus(); };
    d.addEventListener('change', e => { const t = e.target; if (t.dataset.g !== undefined) grupos[t.dataset.g].items[t.dataset.k].pedir = Math.max(0, parseInt(t.value, 10) || 0); });
    d.addEventListener('click', e => {
      const q = e.target.closest('[data-q]'); if (q) { const [gi, k] = q.dataset.q.split(':'); grupos[gi].items.splice(k, 1); pintar(); return; }
      const w = e.target.closest('[data-wa]'), pr = e.target.closest('[data-pr]');
      if (w) enviar(grupos[w.dataset.wa]); else if (pr) imprimir(grupos[pr.dataset.pr]);
    });
    const lineas = g => g.items.filter(i => i.pedir > 0);
    function enviar(g) {
      const ls = lineas(g); if (!ls.length) return toast('No hay nada para pedir');
      const L = [`Hola${g.proveedor ? ' ' + g.proveedor : ''}! Te paso el pedido de *${config.negocio}*:`, ''];
      ls.forEach(i => { const it = items.find(x => x.id === i.id) || {}; L.push(`• ${i.pedir} x ${i.nombre}${it.codProv ? ` (cód. ${it.codProv})` : i.codigo ? ` (${i.codigo})` : ''}`); });
      L.push('', '¡Gracias!');
      window.abrirWhatsApp(g.telefono, L.join('\n'));
    }
    function imprimir(g) {
      const ls = lineas(g); if (!ls.length) return toast('No hay nada para pedir');
      printHTML(`<div class="p-lista"><h1>${esc(config.negocio)} — Pedido${g.proveedor ? ' a ' + esc(g.proveedor) : ''}</h1><div class="fecha">${new Date().toLocaleDateString('es-AR')}</div>
        <table><thead><tr><th>Cant.</th><th>Artículo</th><th>Código</th><th>Cód. proveedor</th></tr></thead><tbody>${ls.map(i => { const it = items.find(x => x.id === i.id) || {}; return `<tr><td>${i.pedir}</td><td>${esc(i.nombre)}</td><td>${esc(i.codigo)}</td><td>${esc(it.codProv || '')}</td></tr>`; }).join('')}</tbody></table></div>`);
    }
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
  const CAMPOS = [['razonSocial', 'Razón social'], ['cuit', 'CUIT'], ['contacto', 'Persona de contacto', 'Ej: Juan (vendedor)'], ['telefono', 'WhatsApp / teléfono', 'Ej: 341 5123456', 'tel'],
    ['email', 'Email', '', 'email'], ['direccion', 'Dirección'], ['localidad', 'Localidad'], ['rubro', 'Rubro / qué vende', 'Ej: globos, descartables'],
    ['entrega', 'Días de entrega / visita', 'Ej: martes y viernes'], ['pago', 'Forma de pago', 'Ej: contado, 30 días'], ['cbu', 'Alias / CBU'], ['web', 'Web / Instagram']];
  function editar(p, despues) {
    const d = modal(`<form method="dialog"><h2>${p.id ? 'Editar' : 'Nuevo'} proveedor</h2>
      <div class="rm-fields"><div><label>Nombre *</label><input id="pvN" value="${esc(p.nombre || '')}"></div>
      ${CAMPOS.map(([k, l, ph, ty]) => `<div><label>${l}</label><input data-c="${k}" value="${esc(p[k] || '')}"${ph ? ` placeholder="${ph}"` : ''}${ty === 'tel' ? ' inputmode="tel"' : ty === 'email' ? ' type="email"' : ''}></div>`).join('')}</div>
      <label>Notas</label><textarea id="pvO" rows="2" style="width:100%;box-sizing:border-box">${esc(p.obs || '')}</textarea>
      <p class="hint">Solo el nombre es obligatorio.${p.id ? ' Si cambiás el nombre, se cambia también en sus artículos.' : ''}</p>
      <div class="foot"><button type="button" class="ghost" data-close>Cancelar</button><button class="btn" id="pvOK">Guardar</button></div></form>`, 'wide');
    setTimeout(() => d.querySelector('#pvN').focus(), 50);
    d.querySelector('#pvOK').onclick = async e => {
      e.preventDefault();
      try {
        const o = { id: p.id || 0, nombre: d.querySelector('#pvN').value, obs: d.querySelector('#pvO').value };
        d.querySelectorAll('[data-c]').forEach(i => o[i.dataset.c] = i.value);
        await srv.proveedorGuardar(o);
        d.close(); toast('Proveedor guardado'); await refresh(); (despues || listaProveedores)();
      } catch (er) { fail(er); }
    };
  }
  // ---- Pestaña Proveedores ----
  const t = document.getElementById('t-proveedores'); let provs = [];
  function setupTab() {
    t.innerHTML = `<div class="bar"><input id="pvQ" class="grow" placeholder="Buscar proveedor por nombre, teléfono, CUIT, contacto o rubro…" autocomplete="off">
        <button class="ghost" id="pvPedido">📦 Armar pedido</button><button class="btn" id="pvAlta">+ Nuevo proveedor</button></div>
      <div class="cards" id="pvCards"></div>
      <table class="grid"><thead><tr><th>Proveedor</th><th>WhatsApp</th><th>Contacto</th><th>Rubro</th><th class="num">Artículos</th><th class="num">A pedir</th><th></th></tr></thead><tbody id="pvB"></tbody></table>`;
    $('#pvQ').oninput = pintarTab;
    $('#pvAlta').onclick = () => editar({}, renderTab);
    $('#pvPedido').onclick = () => pedido();
    $('#pvB').onclick = async e => {
      const b = e.target.closest('button'), tr = e.target.closest('[data-k]'); if (!tr) return;
      const p = provs[tr.dataset.k];
      if (b && b.dataset.a === 'ed') return editar(p, renderTab);
      if (b && b.dataset.a === 'del') {
        if (!confirm(`¿Borrar el proveedor ${p.nombre}? Los artículos conservan el nombre.`)) return;
        try { await srv.proveedorBorrar(p.id); toast('Proveedor borrado'); renderTab(); } catch (er) { fail(er); }
        return;
      }
      if (b && b.dataset.a === 'wa') return abrirWhatsApp(p.telefono, `Hola ${p.nombre}! `);
      fichaProv(p);
    };
  }
  const deProv = p => items.filter(i => sinAcentos(i.proveedor || '') === sinAcentos(p.nombre));
  function pintarTab() {
    const q = sinAcentos($('#pvQ').value.trim());
    const ls = provs.map((p, k) => ({ p, k })).filter(({ p }) => !q || ['nombre', 'telefono', 'cuit', 'contacto', 'rubro', 'razonSocial', 'localidad'].some(k => sinAcentos(p[k]).includes(q)));
    $('#pvB').innerHTML = ls.length ? ls.map(({ p, k }) => {
      const bajos = deProv(p).filter(i => i.stock <= i.stockMin).length, wa = String(p.telefono || '').replace(/\D/g, '');
      return `<tr data-k="${k}" style="cursor:pointer"><td>${esc(p.nombre)}${p.id ? '' : ' <small class="mut">(solo en artículos)</small>'}</td>
        <td>${wa ? `<button class="sm" data-a="wa">📲 ${esc(p.telefono)}</button>` : '<span class="mut">—</span>'}</td>
        <td>${esc(p.contacto || '')}</td><td>${esc(p.rubro || '')}</td><td class="num">${p.articulos}</td><td class="num">${bajos ? `<b style="color:var(--red)">${bajos}</b>` : '<span class="mut">0</span>'}</td>
        <td class="acts"><button class="sm" data-a="ed">Editar</button>${p.id ? '<button class="sm" data-a="del">✕</button>' : ''}</td></tr>`;
    }).join('') : `<tr><td colspan="7" class="empty">${provs.length ? 'No hay proveedores con ese filtro' : 'Todavía no hay proveedores. Se crean con "+ Nuevo proveedor" o al cargar el proveedor en un artículo.'}</td></tr>`;
    const bajosTot = provs.filter(p => deProv(p).some(i => i.stock <= i.stockMin)).length;
    $('#pvCards').innerHTML = `<div class="k"><span>Proveedores</span><b>${provs.length}</b></div>
      <div class="k"><span>Artículos sin proveedor</span><b>${items.filter(i => !i.proveedor).length}</b></div>
      <div class="k hl"><span>Con artículos para pedir</span><b>${bajosTot}</b></div>`;
  }
  async function renderTab() { if (!$('#pvQ')) setupTab(); provs = await srv.proveedores(); pintarTab(); }
  function fichaProv(p) {
    const ls = deProv(p).sort((a, b) => a.nombre.localeCompare(b.nombre)), wa = String(p.telefono || '').replace(/\D/g, '');
    const d = modal(`<div><h2>🏭 ${esc(p.nombre)}</h2>
      ${(() => { const ds = CAMPOS.filter(([k]) => p[k]); return ds.length ? `<table class="grid" style="margin-bottom:10px"><tbody>${ds.map(([k, l]) => `<tr><td class="mut" style="width:35%">${l}</td><td>${esc(p[k])}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Sin datos cargados</p>'; })()}
      ${p.obs ? `<p class="ficha-obs">${esc(p.obs)}</p>` : ''}
      <div class="bar">${wa ? '<button class="btn" id="fpWA">📲 WhatsApp</button>' : ''}<button class="ghost" id="fpPed">📦 Armar pedido</button><button class="ghost" id="fpEd">Editar</button></div>
      <table class="grid"><thead><tr><th>Código</th><th>Artículo</th><th class="num">Costo</th><th class="num">Stock</th><th class="num">Mínimo</th></tr></thead>
      <tbody>${ls.length ? ls.map(i => `<tr class="${i.stock <= i.stockMin ? 'low' : ''}"><td>${esc(i.codigo)}</td><td>${esc(i.nombre)}</td><td class="num">${money(i.costo)}</td><td class="num">${i.stock}</td><td class="num">${i.stockMin}</td></tr>`).join('')
        : '<tr><td colspan="5" class="empty">No tiene artículos asignados</td></tr>'}</tbody></table>
      <div class="foot"><button class="ghost" data-close>Cerrar</button></div></div>`, 'wide');
    if (wa) d.querySelector('#fpWA').onclick = () => abrirWhatsApp(p.telefono, `Hola ${p.nombre}! `);
    d.querySelector('#fpEd').onclick = () => { d.close(); editar(p, renderTab); };
    d.querySelector('#fpPed').onclick = () => { d.close(); pedido(p.nombre); };
  }
  window.renderProveedores = renderTab;
  window.pedidoProveedores = pedido;
})();
