// ================= REMITOS Y PRESUPUESTOS =================
// Misma pantalla para los dos: se completa, se guarda y se manda por WhatsApp como texto (la imagen se puede descargar o imprimir).
// No mueven stock. El presupuesto tiene validez y se puede pasar a venta.
// Usa las funciones comunes de app.js (srv, items, config, autocomplete, money, esc, modal, toast, fail, $).
(function () {
  const num = n => 'N° ' + String(n).padStart(6, '0');
  const fechaAR = f => f.slice(0, 10).split('-').reverse().join('/');

  function telWA(t) {
    let d = String(t || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('54')) return d.startsWith('549') ? d : '549' + d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length === 12) for (const k of [4, 3, 2]) if (d.substr(k, 2) === '15') { d = d.slice(0, k) + d.slice(k + 2); break; } // saca el 15
    return '549' + d;
  }
  window.abrirWhatsApp = (tel, txt) => {
    const url = `https://wa.me/${telWA(tel)}?text=${encodeURIComponent(txt)}`;
    if (srv.abrirWhatsApp) srv.abrirWhatsApp(url).catch(fail); else window.open(url, '_blank');
  };

  let logo = null;
  const cargarLogo = () => logo ? Promise.resolve(logo) : new Promise(ok => { const i = new Image(); i.onload = () => ok(logo = i); i.onerror = () => ok(null); i.src = 'logo.png'; });

  function pantalla(T) {
    // T: { tipo, titulo, sec, p (prefijo de ids), crear, listar }
    const P = T.p, pres = T.tipo === 'presupuesto';
    let draft = [], cache = [], cliId = null;
    const s = document.getElementById(T.sec);
    const $$p = id => $('#' + P + id);

    function setup() {
      s.innerHTML = `<div class="cols"><div class="col-wide">
        <h3>Nuevo ${T.tipo}</h3>
        <div class="rm-fields">
          <div class="ac"><label>Cliente *</label><input id="${P}N" placeholder="Buscar cliente o escribir uno nuevo" autocomplete="off"><div class="ac-list" id="${P}NAc"></div></div>
          <div><label>WhatsApp</label><input id="${P}T" placeholder="Ej: 341 5123456" inputmode="tel"></div>
          <div><label>Dirección</label><input id="${P}D"></div>
          <div><label>CUIT / DNI</label><input id="${P}C"></div>
          <div><label>Fecha</label><input type="date" id="${P}F"></div>
          <div><label>Precios de</label><select id="${P}L"></select></div>
          ${pres ? `<div><label>Validez (días)</label><input id="${P}V" type="number" min="1" step="1" value="7"></div>` : ''}
        </div>
        <div class="bar"><div class="grow ac"><input id="${P}Q" placeholder="Buscar artículo o pasar el lector…" autocomplete="off"><div class="ac-list" id="${P}Ac"></div></div></div>
        <table class="grid lines"><thead><tr><th>Artículo</th><th class="num c-c">Cantidad</th><th class="num c-k">Precio</th><th class="num">Importe</th><th class="c-x"></th></tr></thead><tbody id="${P}B"></tbody>
          <tfoot><tr><td colspan="3" class="num"><b>TOTAL</b></td><td class="num"><b id="${P}Tot">$ 0,00</b></td><td></td></tr></tfoot></table>
        <label>Observaciones</label><textarea id="${P}O" rows="2"></textarea>
        ${pres ? '' : `<label class="chk"><input type="checkbox" id="${P}Cta"> Cargar el total a la cuenta corriente del cliente</label>`}
        <div class="foot"><button class="btn" id="${P}OK">Guardar ${T.tipo}</button></div>
      </div><div class="col"><h3>Últimos ${T.tipo}s</h3><table class="grid hist"><thead><tr><th class="c-n">N°</th><th class="c-f">Fecha</th><th>Cliente</th><th class="num">Total</th><th class="c-v"></th></tr></thead><tbody id="${P}H"></tbody></table></div></div>`;
      $$p('F').value = Core.hoy();
      $$p('L').innerHTML = listaOpts(0);
      clienteAC($$p('N'), $$p('NAc'), c => { cliId = c.id; $$p('N').value = c.nombre; $$p('T').value = c.telefono; $$p('D').value = c.direccion; $$p('C').value = c.cuit; });
      $$p('N').addEventListener('input', () => { cliId = null; });
      autocomplete($$p('Q'), $$p('Ac'), it => {
        const l = draft.find(x => x.id === it.id);
        if (l) l.cant++; else draft.push({ id: it.id, cant: 1, precio: it.precios[+$$p('L').value || 0] });
        lines();
      });
      $$p('L').onchange = () => { draft.forEach(l => { const it = items.find(i => i.id === l.id); if (it) l.precio = it.precios[+$$p('L').value || 0]; }); lines(); };
      $$p('B').addEventListener('change', e => {
        const k = e.target.dataset.k; if (k === undefined) return;
        draft[k][e.target.dataset.f] = e.target.dataset.f === 'cant' ? Math.max(1, parseInt(e.target.value, 10) || 1) : Math.max(0, +e.target.value || 0);
        lines();
      });
      $$p('B').onclick = e => { const k = e.target.dataset.quitar; if (k !== undefined) { draft.splice(+k, 1); lines(); } };
      $$p('H').onclick = e => { const n = e.target.closest('[data-ver]')?.dataset.ver; if (n) ver(cache.find(r => r.numero === +n)); };
      $$p('OK').onclick = async () => {
        try {
          const r = await T.crear({ clienteId: cliId, aCuenta: !pres && $$p('Cta').checked, validez: pres ? +$$p('V').value : 0,
            fecha: $$p('F').value, lista: +$$p('L').value || 0, lineas: draft, obs: $$p('O').value, usuario: nombreUsuario(),
            cliente: { nombre: $$p('N').value, telefono: $$p('T').value, direccion: $$p('D').value, cuit: $$p('C').value } });
          draft = []; cliId = null; if (!pres) $$p('Cta').checked = false; ['N', 'T', 'D', 'C', 'O'].forEach(x => $$p(x).value = '');
          toast(`${T.titulo[0] + T.titulo.slice(1).toLowerCase()} N° ${r.numero} guardado`); await render(); ver(r);
        } catch (e) { fail(e); }
      };
    }
    function lines() {
      $$p('B').innerHTML = draft.length ? draft.map((l, k) => { const it = items.find(i => i.id === l.id) || { nombre: '(borrado)' };
        return `<tr><td>${esc(it.nombre)}</td><td class="num"><input type="number" min="1" step="1" value="${l.cant}" data-k="${k}" data-f="cant"></td>
          <td class="num"><input type="number" min="0" step="0.01" value="${l.precio}" data-k="${k}" data-f="precio"></td><td class="num">${money(l.cant * l.precio)}</td>
          <td class="acts"><button class="sm" data-quitar="${k}">✕</button></td></tr>`; }).join('')
        : `<tr><td colspan="5" class="empty">Agregá los artículos del ${T.tipo}.</td></tr>`;
      $$p('Tot').textContent = money(draft.reduce((t, l) => t + l.cant * l.precio, 0));
    }
    const estado = r => !pres ? '' : r.venta ? ` <small style="color:var(--green)">✔ venta ${r.venta}</small>` : r.vence < Core.hoy() ? ' <small class="mut">vencido</small>' : '';
    async function render() {
      if (!$$p('N')) setup();
      lines();
      cache = await T.listar();
      $$p('H').innerHTML = cache.length ? cache.slice(0, 50).map(r => `<tr><td>${r.numero}</td><td>${fechaAR(r.fecha)}</td><td>${esc(r.cliente.nombre)}${estado(r)}</td>
        <td class="num">${money(r.total)}</td><td class="acts"><button class="sm" data-ver="${r.numero}">Ver</button></td></tr>`).join('')
        : `<tr><td colspan="5" class="empty">Todavía no hay ${T.tipo}s</td></tr>`;
    }

    // ---- Imagen ----
    async function imagen(r) {
      const W = 900, M = 40, img = await cargarLogo();
      const H = 420 + r.lineas.length * 34 + (r.obs ? 80 : 0) + (pres ? 30 : 0);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const F = (sz, b) => (g.font = `${b ? '700 ' : ''}${sz}px "Segoe UI", Arial, sans-serif`);
      const Tx = (t, x, y, al = 'left') => { g.textAlign = al; g.fillText(t, x, y); };
      const corta = (t, max) => { t = String(t); while (g.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…'; return t; };
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#F7901E'; g.fillRect(0, 0, W, 10);
      if (img) g.drawImage(img, M, 30, 90, 90);
      g.fillStyle = '#222'; F(28, 1); Tx(config.negocio, M + 110, 58);
      g.fillStyle = '#555'; F(14);
      const d1 = [[config.direccion, config.localidad].filter(Boolean).join(', '), config.telefono && 'Tel. ' + config.telefono, config.whatsapp && 'WhatsApp ' + config.whatsapp].filter(Boolean).join(' · ');
      const d2 = [config.instagram && '@' + config.instagram, config.email, config.web].filter(Boolean).join(' · ');
      const d3 = [config.razonSocial, config.cuit && 'CUIT ' + config.cuit, config.iva, config.iibb && 'IIBB ' + config.iibb, config.inicio && 'Inicio act. ' + config.inicio].filter(Boolean).join(' · ');
      let yy = 78; [d1, d2].forEach(t => { if (t) { Tx(corta(t, 470), M + 110, yy); yy += 18; } });
      F(12); if (d3) { Tx(corta(d3, 520), M + 110, yy); yy += 16; }
      g.fillStyle = '#999'; Tx('Documento no válido como factura', M + 110, Math.min(yy, 142));
      g.fillStyle = '#F7901E'; F(30, 1); Tx(T.titulo, W - M, 65, 'right');
      g.fillStyle = '#222'; F(18, 1); Tx(num(r.numero), W - M, 92, 'right'); F(16); Tx('Fecha: ' + fechaAR(r.fecha), W - M, 116, 'right');
      let y = 150; g.fillStyle = '#FFF3E6'; g.fillRect(M, y, W - 2 * M, 86);
      g.fillStyle = '#222'; F(17, 1); Tx('Cliente: ' + corta(r.cliente.nombre, 520), M + 14, y + 28);
      F(15); g.fillStyle = '#444';
      Tx(corta('Dirección: ' + (r.cliente.direccion || '—'), 520), M + 14, y + 54);
      Tx('Tel: ' + (r.cliente.telefono || '—'), W - M - 14, y + 28, 'right');
      Tx('CUIT/DNI: ' + (r.cliente.cuit || '—'), W - M - 14, y + 54, 'right');
      y = 262; const cx = [M + 12, W - M - 330, W - M - 170, W - M - 12];
      g.fillStyle = '#F7901E'; g.fillRect(M, y, W - 2 * M, 36);
      g.fillStyle = '#fff'; F(15, 1); Tx('Artículo', cx[0], y + 24); Tx('Cant.', cx[1], y + 24, 'right'); Tx('Precio', cx[2], y + 24, 'right'); Tx('Importe', cx[3], y + 24, 'right');
      y += 36; F(15);
      r.lineas.forEach((l, k) => {
        if (k % 2) { g.fillStyle = '#FAFAFA'; g.fillRect(M, y, W - 2 * M, 34); }
        g.fillStyle = '#222';
        Tx(corta(l.nombre, cx[1] - cx[0] - 80), cx[0], y + 23); Tx(String(l.cant), cx[1], y + 23, 'right');
        Tx(money(l.precio), cx[2], y + 23, 'right'); Tx(money(l.importe), cx[3], y + 23, 'right'); y += 34;
      });
      g.strokeStyle = '#F7901E'; g.lineWidth = 2; g.beginPath(); g.moveTo(M, y + 4); g.lineTo(W - M, y + 4); g.stroke();
      F(20, 1); g.fillStyle = '#222'; Tx('TOTAL', cx[2], y + 38, 'right'); Tx(money(r.total), cx[3], y + 38, 'right');
      y += 60;
      if (pres) { F(15, 1); g.fillStyle = '#F7901E'; Tx(`Válido hasta el ${fechaAR(r.vence)}`, M, y + 6); y += 30; }
      if (r.obs) { F(14, 1); g.fillStyle = '#444'; Tx('Observaciones:', M, y + 10); F(14); Tx(corta(r.obs, W - 2 * M), M, y + 32); y += 60; }
      if (!pres) { F(13); g.fillStyle = '#999'; Tx('Firma y aclaración: ______________________________', M, H - 24); }
      if (config.pie) { F(15, 1); g.fillStyle = '#F7901E'; Tx(config.pie, W - M, H - 24, 'right'); }
      return cv;
    }
    function texto(r) {
      const L = [`*${config.negocio}*`];
      const dat = [[config.direccion, config.localidad].filter(Boolean).join(', '), config.whatsapp && 'WhatsApp ' + config.whatsapp, config.instagram && '@' + config.instagram, config.email].filter(Boolean).join(' · ');
      if (dat) L.push(dat);
      const fis = [config.razonSocial, config.cuit && 'CUIT ' + config.cuit, config.iva, config.iibb && 'IIBB ' + config.iibb].filter(Boolean).join(' · ');
      if (fis) L.push(fis);
      L.push('', `*${T.titulo} ${num(r.numero)}*`, `Fecha: ${fechaAR(r.fecha)}`, '', `*Cliente:* ${r.cliente.nombre}`);
      if (r.cliente.direccion) L.push(`Dirección: ${r.cliente.direccion}`);
      if (r.cliente.cuit) L.push(`CUIT/DNI: ${r.cliente.cuit}`);
      L.push('', '*Detalle:*');
      r.lineas.forEach(l => L.push(`• ${l.cant} x ${l.nombre} — ${money(l.precio)} = ${money(l.importe)}`));
      L.push('', `*TOTAL: ${money(r.total)}*`);
      if (pres) L.push(`Válido hasta el ${fechaAR(r.vence)}`);
      if (r.obs) L.push('', `Obs.: ${r.obs}`);
      L.push('', '_Documento no válido como factura_');
      if (config.pie) L.push(config.pie);
      return L.join('\n');
    }
    function descargar(cv, nombre) { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = nombre; a.click(); }

    async function ver(r) {
      const cv = await imagen(r), arch = `${T.titulo[0] + T.titulo.slice(1).toLowerCase()}-${String(r.numero).padStart(6, '0')}.png`;
      const conv = pres && !r.venta;
      const d = modal(`<div><h2>${T.titulo[0] + T.titulo.slice(1).toLowerCase()} ${num(r.numero)}${pres && r.venta ? ` <small style="color:var(--green)">✔ pasado a venta N° ${r.venta}</small>` : ''}</h2>
        <img src="${cv.toDataURL('image/png')}" style="width:100%;border:1px solid #eee;border-radius:8px">
        <div class="foot">${conv ? '<button class="btn" id="dVen">🛒 Pasar a venta</button>' : ''}<button class="${conv ? 'ghost' : 'btn'}" id="dWA">📲 Enviar por WhatsApp</button>
        <button class="ghost" id="dDL">⬇️ Descargar imagen</button><button class="ghost" id="dPR">🖨️ Imprimir</button><button class="ghost" data-close>Cerrar</button></div></div>`, 'wide');
      d.querySelector('#dWA').onclick = () => window.abrirWhatsApp(r.cliente.telefono, texto(r));
      d.querySelector('#dDL').onclick = () => descargar(cv, arch);
      d.querySelector('#dPR').onclick = () => printHTML(`<img src="${cv.toDataURL('image/png')}" style="width:100%">`);
      if (conv) d.querySelector('#dVen').onclick = async () => {
        if (r.vence < Core.hoy() && !confirm('El presupuesto está vencido. ¿Pasarlo a venta igual, con los precios del presupuesto?')) return;
        d.close(); await window.ventaDesdePresupuesto(r);
      };
    }
    return render;
  }

  window.renderRemitos = pantalla({ tipo: 'remito', titulo: 'REMITO', sec: 't-remitos', p: 'rm', crear: o => srv.remitoCrear(o), listar: () => srv.remitos() });
  window.renderPresupuestos = pantalla({ tipo: 'presupuesto', titulo: 'PRESUPUESTO', sec: 't-presupuestos', p: 'pr', crear: o => srv.presupuestoCrear(o), listar: () => srv.presupuestos() });
})();
