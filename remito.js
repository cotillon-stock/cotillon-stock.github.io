// ================= REMITOS =================
// Se completa el remito, se guarda, y se manda por WhatsApp como imagen (o se imprime / descarga).
// No mueve stock. Usa las funciones comunes de app.js (srv, items, config, autocomplete, money, esc, modal, toast, fail).
(function () {
  let draft = [], cache = [];
  const s = document.getElementById('t-remitos');

  function setup() {
    s.innerHTML = `<div class="cols"><div class="col-wide">
      <h3>Nuevo remito</h3>
      <div class="rm-fields">
        <div><label for="rmN">Cliente *</label><input id="rmN" placeholder="Nombre o razón social"></div>
        <div><label for="rmT">WhatsApp</label><input id="rmT" placeholder="Ej: 341 5123456" inputmode="tel"></div>
        <div><label for="rmD">Dirección</label><input id="rmD"></div>
        <div><label for="rmC">CUIT / DNI</label><input id="rmC"></div>
        <div><label for="rmF">Fecha</label><input type="date" id="rmF"></div>
        <div><label for="rmL">Precios de</label><select id="rmL"></select></div>
      </div>
      <div class="bar"><div class="grow ac"><input id="rmQ" placeholder="Buscar artículo o pasar el lector…" autocomplete="off"><div class="ac-list" id="rmAc"></div></div></div>
      <table class="grid lines"><thead><tr><th>Artículo</th><th class="num c-c">Cantidad</th><th class="num c-k">Precio</th><th class="num">Importe</th><th class="c-x"></th></tr></thead><tbody id="rmB"></tbody>
        <tfoot><tr><td colspan="3" class="num"><b>TOTAL</b></td><td class="num"><b id="rmTot">$ 0,00</b></td><td></td></tr></tfoot></table>
      <label for="rmO">Observaciones</label><textarea id="rmO" rows="2"></textarea>
      <div class="foot"><button class="btn" id="rmOK">Guardar remito</button></div>
    </div><div class="col"><h3>Últimos remitos</h3><table class="grid hist"><thead><tr><th class="c-n">N°</th><th class="c-f">Fecha</th><th>Cliente</th><th class="num">Total</th><th class="c-v"></th></tr></thead><tbody id="rmH"></tbody></table></div></div>`;
    $('#rmF').value = Core.hoy();
    $('#rmL').innerHTML = listaOpts(0);
    autocomplete($('#rmQ'), $('#rmAc'), it => {
      const l = draft.find(x => x.id === it.id);
      if (l) l.cant++; else draft.push({ id: it.id, cant: 1, precio: it.precios[+$('#rmL').value || 0] });
      lines();
    });
    $('#rmL').onchange = () => { draft.forEach(l => { const it = items.find(i => i.id === l.id); if (it) l.precio = it.precios[+$('#rmL').value || 0]; }); lines(); };
    $('#rmB').addEventListener('change', e => {
      const k = e.target.dataset.k; if (k === undefined) return;
      draft[k][e.target.dataset.f] = e.target.dataset.f === 'cant' ? Math.max(1, parseInt(e.target.value, 10) || 1) : Math.max(0, +e.target.value || 0);
      lines();
    });
    $('#rmB').onclick = e => { const k = e.target.dataset.quitar; if (k !== undefined) { draft.splice(+k, 1); lines(); } };
    $('#rmH').onclick = e => { const n = e.target.dataset.ver; if (n) ver(cache.find(r => r.numero === +n)); };
    $('#rmOK').onclick = async () => {
      try {
        const r = await srv.remitoCrear({ fecha: $('#rmF').value, lista: +$('#rmL').value || 0, lineas: draft, obs: $('#rmO').value, usuario: nombreUsuario(),
          cliente: { nombre: $('#rmN').value, telefono: $('#rmT').value, direccion: $('#rmD').value, cuit: $('#rmC').value } });
        draft = []; ['#rmN', '#rmT', '#rmD', '#rmC', '#rmO'].forEach(x => $(x).value = '');
        toast(`Remito N° ${r.numero} guardado`); await render(); ver(r);
      } catch (e) { fail(e); }
    };
  }
  function lines() {
    $('#rmB').innerHTML = draft.length ? draft.map((l, k) => { const it = items.find(i => i.id === l.id) || { nombre: '(borrado)' };
      return `<tr><td>${esc(it.nombre)}</td><td class="num"><input type="number" min="1" step="1" value="${l.cant}" data-k="${k}" data-f="cant"></td>
        <td class="num"><input type="number" min="0" step="0.01" value="${l.precio}" data-k="${k}" data-f="precio"></td><td class="num">${money(l.cant * l.precio)}</td>
        <td class="acts"><button class="sm" data-quitar="${k}">✕</button></td></tr>`; }).join('')
      : '<tr><td colspan="5" class="empty">Agregá los artículos del remito.</td></tr>';
    $('#rmTot').textContent = money(draft.reduce((t, l) => t + l.cant * l.precio, 0));
  }
  async function render() {
    if (!$('#rmN')) setup();
    lines();
    cache = await srv.remitos();
    $('#rmH').innerHTML = cache.length ? cache.slice(0, 50).map(r => `<tr><td>${r.numero}</td><td>${esc(r.fecha.slice(0, 10).split('-').reverse().join('/'))}</td><td>${esc(r.cliente.nombre)}</td>
      <td class="num">${money(r.total)}</td><td class="acts"><button class="sm" data-ver="${r.numero}">Ver</button></td></tr>`).join('')
      : '<tr><td colspan="5" class="empty">Todavía no hay remitos</td></tr>';
  }

  // ---- Imagen del remito ----
  const num = n => 'N° ' + String(n).padStart(6, '0');
  const fechaAR = f => f.slice(0, 10).split('-').reverse().join('/');
  let logo = null;
  const cargarLogo = () => logo ? Promise.resolve(logo) : new Promise(ok => { const i = new Image(); i.onload = () => ok(logo = i); i.onerror = () => ok(null); i.src = 'logo.png'; });

  async function imagen(r) {
    const W = 900, P = 40, img = await cargarLogo();
    const filas = r.lineas.length, H = 420 + filas * 34 + (r.obs ? 80 : 0);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const F = (sz, b) => (g.font = `${b ? '700 ' : ''}${sz}px "Segoe UI", Arial, sans-serif`);
    const T = (t, x, y, al = 'left') => { g.textAlign = al; g.fillText(t, x, y); };
    const corta = (t, max) => { t = String(t); while (g.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…'; return t; };
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#F7901E'; g.fillRect(0, 0, W, 10);
    if (img) g.drawImage(img, P, 30, 90, 90);
    g.fillStyle = '#222'; F(30, 1); T(config.negocio, P + 110, 72);
    g.fillStyle = '#777'; F(15); T('Documento no válido como factura', P + 110, 100);
    g.fillStyle = '#F7901E'; F(30, 1); T('REMITO', W - P, 65, 'right');
    g.fillStyle = '#222'; F(18, 1); T(num(r.numero), W - P, 92, 'right'); F(16); T('Fecha: ' + fechaAR(r.fecha), W - P, 116, 'right');
    // cliente
    let y = 150; g.fillStyle = '#FFF3E6'; g.fillRect(P, y, W - 2 * P, 86);
    g.fillStyle = '#222'; F(17, 1); T('Cliente: ' + corta(r.cliente.nombre, 520), P + 14, y + 28);
    F(15); g.fillStyle = '#444';
    T(corta('Dirección: ' + (r.cliente.direccion || '—'), 520), P + 14, y + 54);
    T('Tel: ' + (r.cliente.telefono || '—'), W - P - 14, y + 28, 'right');
    T('CUIT/DNI: ' + (r.cliente.cuit || '—'), W - P - 14, y + 54, 'right');
    // tabla
    y = 262; const cx = [P + 12, W - P - 330, W - P - 170, W - P - 12];
    g.fillStyle = '#F7901E'; g.fillRect(P, y, W - 2 * P, 36);
    g.fillStyle = '#fff'; F(15, 1); T('Artículo', cx[0], y + 24); T('Cant.', cx[1], y + 24, 'right'); T('Precio', cx[2], y + 24, 'right'); T('Importe', cx[3], y + 24, 'right');
    y += 36; F(15);
    r.lineas.forEach((l, k) => {
      if (k % 2) { g.fillStyle = '#FAFAFA'; g.fillRect(P, y, W - 2 * P, 34); }
      g.fillStyle = '#222';
      T(corta(l.nombre, cx[1] - cx[0] - 80), cx[0], y + 23); T(String(l.cant), cx[1], y + 23, 'right');
      T(money(l.precio), cx[2], y + 23, 'right'); T(money(l.importe), cx[3], y + 23, 'right'); y += 34;
    });
    g.strokeStyle = '#F7901E'; g.lineWidth = 2; g.beginPath(); g.moveTo(P, y + 4); g.lineTo(W - P, y + 4); g.stroke();
    F(20, 1); g.fillStyle = '#222'; T('TOTAL', cx[2], y + 38, 'right'); T(money(r.total), cx[3], y + 38, 'right');
    y += 60;
    if (r.obs) { F(14, 1); g.fillStyle = '#444'; T('Observaciones:', P, y + 10); F(14); T(corta(r.obs, W - 2 * P), P, y + 32); y += 60; }
    F(13); g.fillStyle = '#999'; T('Firma y aclaración: ______________________________', P, H - 24);
    return cv;
  }

  function telWA(t) {
    let d = String(t || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('54')) return d.startsWith('549') ? d : '549' + d.slice(2);
    if (d.startsWith('0')) d = d.slice(1);
    return '549' + d;
  }

  async function enviar(r) {
    const cv = await imagen(r);
    const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    const nombre = `Remito-${String(r.numero).padStart(6, '0')}.png`;
    const texto = `Remito ${num(r.numero)} - ${config.negocio}`;
    const file = new File([blob], nombre, { type: 'image/png' });
    // Celular: compartir directo a WhatsApp
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: texto }); } catch {}
      return;
    }
    // PC: se copia la imagen y se abre el chat; en WhatsApp se pega con Ctrl+V
    try {
      if (srv.copiarImagen) await srv.copiarImagen(cv.toDataURL('image/png'));
      else await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    } catch { descargar(cv, nombre); toast('No se pudo copiar: se descargó la imagen para adjuntarla.'); }
    const url = `https://wa.me/${telWA(r.cliente.telefono)}?text=${encodeURIComponent(texto)}`;
    if (srv.abrirWhatsApp) await srv.abrirWhatsApp(url); else window.open(url, '_blank');
    modal(`<div><h2>📲 Enviar por WhatsApp</h2><p>Se abrió WhatsApp${r.cliente.telefono ? ' con el chat del cliente' : ''}.</p>
      <p>La imagen del remito ya está copiada: en el chat tocá <b>Ctrl + V</b> y enviala.</p><div class="foot"><button class="btn" data-close>Listo</button></div></div>`);
  }
  function descargar(cv, nombre) { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = nombre; a.click(); }

  async function ver(r) {
    const cv = await imagen(r);
    const d = modal(`<div><h2>Remito ${num(r.numero)}</h2><img src="${cv.toDataURL('image/png')}" style="width:100%;border:1px solid #eee;border-radius:8px">
      <div class="foot"><button class="btn" id="rmWA">📲 Enviar por WhatsApp</button><button class="ghost" id="rmDL">⬇️ Descargar imagen</button>
      <button class="ghost" id="rmPR">🖨️ Imprimir</button><button class="ghost" data-close>Cerrar</button></div></div>`, 'wide');
    d.querySelector('#rmWA').onclick = () => { d.close(); enviar(r).catch(fail); };
    d.querySelector('#rmDL').onclick = () => descargar(cv, `Remito-${String(r.numero).padStart(6, '0')}.png`);
    d.querySelector('#rmPR').onclick = () => printHTML(`<img src="${cv.toDataURL('image/png')}" style="width:100%">`);
  }

  window.renderRemitos = render;
})();
