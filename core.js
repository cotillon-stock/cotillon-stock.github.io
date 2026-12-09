// Lógica compartida entre el programa de PC, la versión web y la de celular.
// Todas las operaciones reciben la base de datos (db) y la modifican.
(function (root) {
  const VERSION = '1.6.3'; // subir junto con package.json en cada versión nueva
  const NLISTAS = 4;

  // ---------- utilidades ----------
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const int = n => Math.trunc(Number(n)) || 0;
  const pad = n => String(n).padStart(2, '0');
  const hoy = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ahora = () => { const d = new Date(); return `${hoy(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  const num = v => {
    if (typeof v === 'number') return v;
    let t = String(v ?? '').replace(/[^\d.,-]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return Number(t) || 0;
  };
  const err = m => { throw new Error(m); };

  // SHA-256 (para las claves de usuarios; funciona igual en la PC y en el navegador)
  function sha256(str) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const bytes = unescape(encodeURIComponent(str)).split('').map(c => c.charCodeAt(0));
    const l = bytes.length * 8; bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const ror = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < bytes.length; o += 64) {
      const w = [];
      for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H = H.map((x, i) => (x + [a, b, c, d, e, f, g, h][i]) | 0);
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const passHash = p => sha256('cotillon-user:' + p);

  // ---------- base de datos ----------
  function nuevaDB() {
    return { version: 2, nextId: 1, items: [], ventas: [], movs: [], caja: [], usuarios: [], hist: [], remitos: [], presupuestos: [], clientes: [], cc: [], proveedores: [],
      seq: { venta: 1, ingreso: 1, egreso: 1, caja: 1, remito: 1, presupuesto: 1, cliente: 1, cc: 1, proveedor: 1 },
      config: { negocio: 'Papel Picado', listas: ['Lista 1', 'Lista 2', 'Lista 3', 'Lista 4'],
        direccion: 'Alberdi 1198', telefono: '3402-498731', whatsapp: '3402-579238', instagram: 'cotillon.papelpicado',
        cuit: '27-28964828-6', iva: 'Responsable Inscripto', pie: 'Gracias por su compra' } };
  }

  // Completa datos que falten (bases viejas o copias de seguridad anteriores)
  function migrate(db) {
    const base = nuevaDB();
    if (!db || typeof db !== 'object') db = base;
    for (const k of ['items', 'ventas', 'movs', 'caja', 'usuarios', 'hist', 'remitos', 'presupuestos', 'clientes', 'cc', 'proveedores']) if (!Array.isArray(db[k])) db[k] = [];
    db.seq = { ...base.seq, ...(db.seq || {}) };
    db.config = { ...base.config, ...(db.config || {}) };
    if (!Array.isArray(db.config.listas) || db.config.listas.length !== NLISTAS) db.config.listas = base.config.listas;
    db.items = db.items.map(it => fixItem(it.id, it));
    db.seq.caja = Math.max(db.seq.caja, ...db.caja.map(m => (m.id || 0) + 1));
    db.caja.forEach(m => { if (!m.id) m.id = db.seq.caja++; });
    db.nextId = Math.max(db.nextId || 1, ...db.items.map(i => i.id + 1), 1);
    db.version = 2;
    return db;
  }

  function fixItem(id, it) {
    let precios = Array.isArray(it.precios) ? it.precios.slice(0, NLISTAS).map(r2) : [r2(it.precio)];
    while (precios.length < NLISTAS) precios.push(0);
    return {
      id, codigo: String(it.codigo ?? '').trim(), nombre: String(it.nombre ?? '').trim(), categoria: String(it.categoria ?? '').trim(),
      costo: r2(it.costo), precios, precio: precios[0], stock: int(it.stock), stockMin: int(it.stockMin),
      obs: String(it.obs ?? ''), proveedor: String(it.proveedor ?? '').trim(),
      marca: String(it.marca ?? '').trim(), unidad: String(it.unidad ?? '').trim(), codProv: String(it.codProv ?? '').trim(),
      componentes: (Array.isArray(it.componentes) ? it.componentes : []).map(c => ({ id: int(c.id), cant: int(c.cant) })).filter(c => c.id && c.cant > 0), foto: String(it.foto ?? ''), ultIngreso: it.ultIngreso || '', ultEgreso: it.ultEgreso || ''
    };
  }

  const getItem = (db, id) => db.items.find(x => x.id === id) || err('El artículo ya no existe');

  // ---------- artículos ----------
  function checkCodigo(db, codigo, id) {
    if (codigo && db.items.some(x => x.id !== id && x.codigo.toLowerCase() === codigo.toLowerCase())) err(`Ya existe un artículo con el código ${codigo}`);
  }
  // ---- Combos / kits: artículo armado con otros. Su stock sale de los componentes y al venderlo se descuentan ellos. ----
  const esCombo = i => i.componentes && i.componentes.length > 0;
  function comboStock(db, i) {
    return Math.max(0, Math.min(...i.componentes.map(c => { const x = db.items.find(y => y.id === c.id); return x ? Math.floor(x.stock / c.cant) : 0; })));
  }
  function comboCosto(db, i) { return r2(i.componentes.reduce((t, c) => { const x = db.items.find(y => y.id === c.id); return t + (x ? x.costo * c.cant : 0); }, 0)); }
  function checkCombo(db, n) {
    if (!esCombo(n)) return;
    n.componentes.forEach(c => {
      const x = db.items.find(y => y.id === c.id) || err('Un componente del combo ya no existe');
      if (x.id === n.id) err('El combo no puede contenerse a sí mismo');
      if (esCombo(x)) err(`"${x.nombre}" es un combo: no se puede usar como componente`);
    });
    if (db.items.some(i => esCombo(i) && i.componentes.some(c => c.id === n.id))) err('Este artículo es parte de un combo: no puede ser combo');
    n.stock = 0; n.costo = comboCosto(db, n);
  }
  function list(db) { return db.items.map(i => esCombo(i) ? { ...i, stock: comboStock(db, i), costo: comboCosto(db, i) } : i); }
  function add(db, it) {
    if (!String(it.nombre || '').trim()) err('Falta el nombre');
    const n = fixItem(db.nextId, it); checkCodigo(db, n.codigo, n.id); checkCombo(db, n);
    db.nextId++; db.items.push(n); return n;
  }
  // Modifica solo los datos que vienen (la versión de celular no manda costo, fotos, etc.)
  function update(db, it) {
    const cur = getItem(db, it.id);
    const merged = { ...cur, ...it };
    if (it.precio !== undefined && it.precios === undefined) merged.precios = [it.precio, ...cur.precios.slice(1)];
    const n = fixItem(cur.id, merged); checkCodigo(db, n.codigo, n.id); checkCombo(db, n);
    Object.assign(cur, n); return cur;
  }
  function remove(db, id) {
    const combo = db.items.find(i => esCombo(i) && i.componentes.some(c => c.id === id));
    if (combo) err(`Es parte del combo "${combo.nombre}": primero sacalo del combo`);
    db.items = db.items.filter(x => x.id !== id); return true;
  }
  // Ajuste rápido de stock (botones + / −)
  function adjust(db, id, delta) {
    const it = getItem(db, id); delta = int(delta); if (!delta) return it;
    if (esCombo(it)) err('Es un combo: su stock sale de los componentes');
    const tipo = delta > 0 ? 'ingreso' : 'egreso';
    db.movs.push({ id: db.seq[tipo]++, tipo, fecha: ahora(), comprobante: '', detalle: 'Ajuste rápido', usuario: '',
      lineas: [{ itemId: it.id, codigo: it.codigo, nombre: it.nombre, cant: Math.abs(delta), costo: it.costo }] });
    it.stock += delta; if (delta > 0) it.ultIngreso = hoy(); else it.ultEgreso = hoy();
    return it;
  }
  function categorias(db) { return [...new Set(db.items.map(i => i.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')); }
  function renombrarCategoria(db, vieja, nueva) {
    nueva = String(nueva || '').trim(); let n = 0;
    db.items.forEach(i => { if (i.categoria === vieja) { i.categoria = nueva; n++; } }); return n;
  }
  function buscarCodigo(db, codigo) {
    const c = String(codigo || '').trim().toLowerCase(); if (!c) return null;
    return db.items.find(i => i.codigo.toLowerCase() === c) || null;
  }
  // Códigos para artículos que no tienen (para imprimir etiquetas)
  function asignarCodigos(db, ids) {
    let n = 0;
    for (const id of ids) {
      const it = getItem(db, id); if (it.codigo) continue;
      let c = 'CS' + String(it.id).padStart(5, '0'), k = 1;
      while (db.items.some(x => x.codigo === c)) c = 'CS' + String(it.id).padStart(5, '0') + '-' + k++;
      it.codigo = c; n++;
    }
    return n;
  }

  // ---------- aumentos de precios ----------
  function filtroAumento(db, o) { return db.items.filter(i => !o.categoria || i.categoria === o.categoria); }
  function aumentoPreview(db, o) { return { cantidad: filtroAumento(db, o).length }; }
  function aumento(db, o) {
    const pct = Number(o.pct); if (!pct || pct <= -100) err('Porcentaje inválido');
    const listas = (o.listas || [0, 1, 2, 3]).map(Number), f = 1 + pct / 100;
    const its = filtroAumento(db, o); if (!its.length) err('No hay artículos para aumentar');
    if (!listas.length && !o.costo) err('Elegí al menos una lista o el costo');
    const cambios = its.map(i => ({ id: i.id, precios: i.precios.slice(), costo: i.costo }));
    its.forEach(i => {
      listas.forEach(l => { i.precios[l] = r2(i.precios[l] * f); });
      if (o.costo) i.costo = r2(i.costo * f);
      i.precio = i.precios[0];
    });
    const quien = o.categoria ? `"${o.categoria}"` : 'todos los artículos';
    const que = [...listas.map(l => db.config.listas[l]), ...(o.costo ? ['costo'] : [])].join(', ');
    db.hist.push({ fecha: ahora(), desc: `${pct > 0 ? '+' : ''}${pct}% a ${quien} (${que})`, cambios });
    if (db.hist.length > 20) db.hist.shift();
    return { cantidad: its.length };
  }
  function ultimoAumento(db) { const h = db.hist[db.hist.length - 1]; return h ? { fecha: h.fecha, desc: h.desc, cantidad: h.cambios.length } : null; }
  function deshacerAumento(db) {
    const h = db.hist.pop(); if (!h) err('No hay aumentos para deshacer');
    h.cambios.forEach(c => { const i = db.items.find(x => x.id === c.id); if (i) { i.precios = c.precios; i.costo = c.costo; i.precio = c.precios[0]; } });
    return { desc: h.desc, cantidad: h.cambios.length };
  }

  // ---------- ingresos y egresos de mercadería ----------
  function registrarMov(db, tipo, o) {
    const lineas = (o.lineas || []).filter(l => int(l.cant) > 0);
    if (!lineas.length) err('Agregá al menos un artículo con cantidad');
    const mov = { id: db.seq[tipo]++, tipo, fecha: o.fecha ? `${o.fecha} ${ahora().slice(11)}` : ahora(), comprobante: String(o.comprobante || ''),
      detalle: String(o.detalle || ''), usuario: String(o.usuario || ''), lineas: [] };
    for (const l of lineas) {
      const it = getItem(db, l.id), cant = int(l.cant);
      if (esCombo(it)) err(`"${it.nombre}" es un combo: cargá sus componentes`);
      if (tipo === 'ingreso') {
        it.stock += cant; it.ultIngreso = mov.fecha.slice(0, 10);
        if (l.costo !== undefined && l.costo !== '' && Number(l.costo) > 0) it.costo = r2(l.costo);
      } else { it.stock -= cant; it.ultEgreso = mov.fecha.slice(0, 10); }
      mov.lineas.push({ itemId: it.id, codigo: it.codigo, nombre: it.nombre, cant, costo: it.costo });
    }
    db.movs.push(mov); return mov;
  }
  const registrarIngreso = (db, o) => registrarMov(db, 'ingreso', o);
  const registrarEgreso = (db, o) => registrarMov(db, 'egreso', o);
  function movimientos(db, o = {}) {
    return db.movs.filter(m => (!o.tipo || m.tipo === o.tipo) && (!o.desde || m.fecha.slice(0, 10) >= o.desde) && (!o.hasta || m.fecha.slice(0, 10) <= o.hasta))
      .slice().reverse();
  }

  // ---------- ventas ----------
  function registrarVenta(db, o) {
    const lineas = (o.lineas || []).filter(l => int(l.cant) > 0);
    if (!lineas.length) err('La venta no tiene artículos');
    const lista = int(o.lista);
    const v = { numero: 0, fecha: ahora(), lista, listaNombre: db.config.listas[lista] || '', usuario: String(o.usuario || ''), lineas: [], anulada: false };
    for (const l of lineas) {
      const it = getItem(db, l.id), cant = int(l.cant), precio = r2(l.precio ?? it.precios[lista]);
      const ln = { itemId: it.id, codigo: it.codigo, nombre: it.nombre, cant, precio, costo: esCombo(it) ? comboCosto(db, it) : it.costo, importe: r2(cant * precio) };
      if (esCombo(it)) ln.componentes = it.componentes.map(c => ({ itemId: c.id, cant: c.cant }));
      v.lineas.push(ln);
    }
    v.subtotal = r2(v.lineas.reduce((s, l) => s + l.importe, 0));
    v.ajustePct = Number(o.ajustePct) || 0;
    v.ajuste = r2(v.subtotal * v.ajustePct / 100);
    v.total = r2(v.subtotal + v.ajuste);
    v.costo = r2(v.lineas.reduce((s, l) => s + l.cant * l.costo, 0));
    v.tarjeta = r2(Math.min(Math.max(0, Number(o.tarjeta) || 0), v.total));
    v.ctaCte = r2(Math.min(Math.max(0, Number(o.ctaCte) || 0), v.total - v.tarjeta));
    const cli = o.clienteId ? getCliente(db, o.clienteId) : null;
    if (v.ctaCte > 0 && !cli) err('Para dejar a cuenta corriente elegí un cliente');
    if (cli) { v.clienteId = cli.id; v.clienteNombre = cli.nombre; }
    const falta = r2(v.total - v.tarjeta - v.ctaCte);
    v.efectivoRecibido = r2(o.efectivo === undefined || o.efectivo === '' || o.efectivo === null ? falta : o.efectivo);
    if (v.efectivoRecibido < falta - 0.001) err(`Falta cobrar $ ${r2(falta - v.efectivoRecibido)}`);
    v.efectivo = falta; v.vuelto = r2(v.efectivoRecibido - falta);
    v.lineas.forEach(l => (l.componentes || [{ itemId: l.itemId, cant: 1 }]).forEach(c => {
      const it = db.items.find(x => x.id === c.itemId); if (it) { it.stock -= l.cant * c.cant; it.ultEgreso = hoy(); }
    }));
    v.numero = db.seq.venta++;
    const pres = o.presupuesto ? db.presupuestos.find(p => p.numero === int(o.presupuesto)) : null;
    if (pres) { pres.venta = v.numero; v.presupuesto = pres.numero; }
    if (v.ctaCte > 0) ccNuevo(db, { clienteId: cli.id, tipo: 'cargo', monto: v.ctaCte, detalle: `Venta N° ${v.numero}`, venta: v.numero, usuario: v.usuario });
    db.ventas.push(v); return v;
  }
  function anularVenta(db, numero) {
    const v = db.ventas.find(x => x.numero === numero) || err('No existe esa venta');
    if (v.anulada) err('La venta ya estaba anulada');
    v.lineas.forEach(l => (l.componentes || [{ itemId: l.itemId, cant: 1 }]).forEach(c => {
      const it = db.items.find(x => x.id === c.itemId); if (it) it.stock += l.cant * c.cant;
    }));
    db.cc.filter(m => m.venta === v.numero && !m.anulado).forEach(m => { m.anulado = true; m.anuladoFecha = ahora(); });
    const pres = v.presupuesto && db.presupuestos.find(p => p.numero === v.presupuesto);
    if (pres) pres.venta = null; // el presupuesto vuelve a quedar pendiente
    v.anulada = true; v.anuladaFecha = ahora(); return v;
  }
  function ventas(db, o = {}) {
    const vs = db.ventas.filter(v => (!o.desde || v.fecha.slice(0, 10) >= o.desde) && (!o.hasta || v.fecha.slice(0, 10) <= o.hasta)).slice().reverse();
    const ok = vs.filter(v => !v.anulada);
    const sum = f => r2(ok.reduce((s, v) => s + f(v), 0));
    return { ventas: vs, totales: { cantidad: ok.length, unidades: sum(v => v.lineas.reduce((s, l) => s + l.cant, 0)),
      total: sum(v => v.total), ctaCte: sum(v => v.ctaCte || 0), costo: sum(v => v.costo), ganancia: sum(v => v.total - v.costo), efectivo: sum(v => v.efectivo), tarjeta: sum(v => v.tarjeta) } };
  }
  function masVendidos(db, o = {}) {
    const m = new Map();
    ventas(db, o).ventas.filter(v => !v.anulada).forEach(v => v.lineas.forEach(l => {
      const k = l.itemId, x = m.get(k) || { nombre: l.nombre, codigo: l.codigo, unidades: 0, total: 0 };
      x.unidades += l.cant; x.total = r2(x.total + l.importe); m.set(k, x);
    }));
    return [...m.values()].sort((a, b) => b.unidades - a.unidades).slice(0, o.limite || 20);
  }

  // ---------- caja ----------
  function cajaMov(db, o) {
    const monto = r2(o.monto); if (!(monto > 0)) err('Monto inválido');
    if (!['ingreso', 'retiro'].includes(o.tipo)) err('Tipo inválido');
    const m = { id: db.seq.caja++, fecha: ahora(), tipo: o.tipo, monto, detalle: String(o.detalle || ''), usuario: String(o.usuario || ''), anulado: false };
    db.caja.push(m); return m;
  }
  function getCajaMov(db, id) {
    const m = db.caja.find(x => x.id === int(id)) || err('No existe ese movimiento de caja');
    if (m.anulado) err('Ese movimiento ya está anulado'); return m;
  }
  function cajaEditar(db, o) {
    const m = getCajaMov(db, o.id), monto = r2(o.monto); if (!(monto > 0)) err('Monto inválido');
    if (m.monto !== monto && m.montoOriginal === undefined) m.montoOriginal = m.monto;
    m.monto = monto; m.detalle = String(o.detalle ?? m.detalle); m.editadoFecha = ahora(); return m;
  }
  function cajaAnular(db, id) {
    const m = getCajaMov(db, id); m.anulado = true; m.anuladoFecha = ahora(); return m;
  }
  function caja(db, fecha) {
    fecha = fecha || hoy();
    const vs = db.ventas.filter(v => !v.anulada && v.fecha.slice(0, 10) === fecha);
    const todos = db.caja.filter(m => m.fecha.slice(0, 10) === fecha), ms = todos.filter(m => !m.anulado);
    const s = a => r2(a.reduce((x, y) => x + y, 0));
    const ventasEfectivo = s(vs.map(v => v.efectivo)), ventasTarjeta = s(vs.map(v => v.tarjeta));
    const ingresos = s(ms.filter(m => m.tipo === 'ingreso').map(m => m.monto)), retiros = s(ms.filter(m => m.tipo === 'retiro').map(m => m.monto));
    return { fecha, cantidadVentas: vs.length, ventasEfectivo, ventasTarjeta, ingresos, retiros,
      efectivoEnCaja: r2(ingresos + ventasEfectivo - retiros), totalVendido: r2(ventasEfectivo + ventasTarjeta), movimientos: todos.slice().reverse() };
  }

  // ---------- valorización ----------
  function valorizacion(db) {
    const porCat = {};
    let costo = 0, venta = 0, unidades = 0;
    db.items.filter(i => !esCombo(i)).forEach(i => {
      const q = Math.max(0, i.stock), c = r2(q * i.costo), v = r2(q * i.precios[0]);
      costo += c; venta += v; unidades += q;
      const k = i.categoria || 'Sin categoría', x = porCat[k] || (porCat[k] = { categoria: k, unidades: 0, costo: 0, venta: 0 });
      x.unidades += q; x.costo = r2(x.costo + c); x.venta = r2(x.venta + v);
    });
    return { unidades, costo: r2(costo), venta: r2(venta), porCategoria: Object.values(porCat).sort((a, b) => a.categoria.localeCompare(b.categoria, 'es')) };
  }

  // ---------- usuarios ----------
  const pubUser = u => ({ nombre: u.nombre, nivel: u.nivel });
  function usuarios(db) { return db.usuarios.map(pubUser); }
  function guardarUsuario(db, o) {
    const nombre = String(o.nombre || '').trim(); if (!nombre) err('Falta el nombre');
    const nivel = o.nivel === 'admin' ? 'admin' : 'vendedor';
    let u = db.usuarios.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
    if (!u && !o.clave) err('Falta la clave');
    if (o.clave && String(o.clave).length < 3) err('La clave debe tener al menos 3 caracteres');
    if (!u) { if (!db.usuarios.length && nivel !== 'admin') err('El primer usuario tiene que ser Administrador'); u = { nombre }; db.usuarios.push(u); }
    else if (u.nivel === 'admin' && nivel !== 'admin' && db.usuarios.filter(x => x.nivel === 'admin').length === 1) err('Tiene que quedar al menos un Administrador');
    u.nivel = nivel; if (o.clave) u.hash = passHash(String(o.clave));
    return pubUser(u);
  }
  function borrarUsuario(db, nombre) {
    const u = db.usuarios.find(x => x.nombre === nombre) || err('No existe ese usuario');
    if (u.nivel === 'admin' && db.usuarios.filter(x => x.nivel === 'admin').length === 1 && db.usuarios.length > 1) err('Tiene que quedar al menos un Administrador');
    db.usuarios = db.usuarios.filter(x => x !== u); return true;
  }
  function login(db, nombre, clave) {
    const u = db.usuarios.find(x => x.nombre.toLowerCase() === String(nombre || '').trim().toLowerCase());
    return u && u.hash === passHash(String(clave || '')) ? pubUser(u) : null;
  }

  // ---------- configuración ----------
  function getConfig(db) { return db.config; }
  function setConfig(db, c) {
    if (c.negocio !== undefined) db.config.negocio = String(c.negocio).trim() || 'Papel Picado';
    for (const k of ['direccion', 'telefono', 'whatsapp', 'instagram', 'cuit', 'iva', 'pie', 'razonSocial', 'email', 'localidad', 'iibb', 'inicio', 'web']) if (c[k] !== undefined) db.config[k] = String(c[k]).trim();
    if (db.config.instagram) db.config.instagram = db.config.instagram.replace(/^@/, '');
    if (Array.isArray(c.listas)) db.config.listas = db.config.listas.map((v, i) => String(c.listas[i] ?? v).trim() || `Lista ${i + 1}`);
    return db.config;
  }

  // ---------- importar / exportar ----------
  const COLS = {
    codigo: ['codigo', 'cod', 'code', 'sku', 'codbarras', 'codigodebarras', 'barras'],
    nombre: ['nombre', 'descripcion', 'producto', 'articulo', 'item', 'detalle'],
    categoria: ['categoria', 'rubro', 'familia', 'tipo', 'seccion'],
    costo: ['costo', 'preciocosto', 'preciodecosto', 'pcosto'],
    p0: ['precio', 'precioventa', 'preciodeventa', 'pventa', 'venta', 'importe', 'valor', 'lista1', 'precio1'],
    p1: ['lista2', 'precio2'], p2: ['lista3', 'precio3'], p3: ['lista4', 'precio4'],
    stock: ['stock', 'cantidad', 'cant', 'existencia', 'unidades'],
    stockMin: ['stockminimo', 'stockmin', 'minimo', 'min'],
    marca: ['marca'], unidad: ['unidad', 'unidaddeventa', 'presentacion'], codProv: ['codigodelproveedor', 'codigoproveedor', 'codproveedor', 'codprov'], proveedor: ['proveedor', 'distribuidor']
  };
  const LABELS = { codigo: 'Código', nombre: 'Nombre', categoria: 'Categoría', costo: 'Costo', p0: 'Precio', p1: 'Lista 2', p2: 'Lista 3', p3: 'Lista 4', stock: 'Stock', stockMin: 'Stock mínimo', marca: 'Marca', unidad: 'Unidad', codProv: 'Código del proveedor' };
  const key = it => it.codigo ? 'c:' + String(it.codigo).toLowerCase() : 'n:' + String(it.nombre).toLowerCase();

  function parseImport(rows) {
    const hi = rows.findIndex(r => r.some(c => COLS.nombre.includes(norm(c))));
    if (hi < 0) err('No encontré una columna "Nombre" (o Descripción / Producto / Artículo) en la planilla.');
    const map = {};
    rows[hi].forEach((c, i) => { const n = norm(c); for (const k in COLS) if (map[k] === undefined && COLS[k].includes(n)) map[k] = i; });
    const get = (r, k, f) => map[k] !== undefined ? f(r[map[k]]) : null;
    const items = [];
    for (const r of rows.slice(hi + 1)) {
      const nombre = String(r[map.nombre] ?? '').trim(); if (!nombre) continue;
      items.push({ codigo: get(r, 'codigo', v => String(v ?? '').trim()) || '', nombre, categoria: get(r, 'categoria', v => String(v ?? '').trim()) || '',
        costo: get(r, 'costo', num), precios: [0, 1, 2, 3].map(i => get(r, 'p' + i, num)),
        stock: get(r, 'stock', v => int(num(v))), stockMin: get(r, 'stockMin', v => int(num(v))),
        marca: get(r, 'marca', v => String(v ?? '').trim()) || '', unidad: get(r, 'unidad', v => String(v ?? '').trim()) || '', codProv: get(r, 'codProv', v => String(v ?? '').trim()) || '', proveedor: get(r, 'proveedor', v => String(v ?? '').trim()) || '' });
    }
    return { items, columnas: Object.keys(map).map(k => LABELS[k]) };
  }
  function previewImport(db, parsed) {
    const ex = new Set(db.items.map(key)); let nuevos = 0, actualizados = 0;
    parsed.items.forEach(it => ex.has(key(it)) ? actualizados++ : nuevos++);
    return { total: parsed.items.length, nuevos, actualizados, columnas: parsed.columnas };
  }
  function applyImport(db, parsed) {
    const ex = new Map(db.items.map(it => [key(it), it]));
    for (const it of parsed.items) {
      const cur = ex.get(key(it));
      if (cur) {
        cur.nombre = it.nombre; if (it.codigo) cur.codigo = it.codigo; if (it.categoria) cur.categoria = it.categoria;
        if (it.costo !== null) cur.costo = r2(it.costo);
        it.precios.forEach((p, i) => { if (p !== null) cur.precios[i] = r2(p); }); cur.precio = cur.precios[0];
        if (it.stock !== null) cur.stock = it.stock; if (it.stockMin !== null) cur.stockMin = it.stockMin;
        for (const k of ['marca', 'unidad', 'codProv', 'proveedor']) if (it[k]) cur[k] = it[k];
      } else {
        const n = fixItem(db.nextId++, { ...it, costo: it.costo ?? 0, precios: it.precios.map(p => p ?? 0), stock: it.stock ?? 0, stockMin: it.stockMin ?? 0 });
        db.items.push(n); ex.set(key(n), n);
      }
    }
  }
  function toCsv(db) {
    const esc = v => '"' + String(v).replace(/"/g, '""') + '"';
    const rows = [['Código', 'Nombre', 'Categoría', 'Costo', ...db.config.listas, 'Stock', 'Stock mínimo', 'Marca', 'Unidad', 'Proveedor', 'Código del proveedor']]
      .concat(db.items.map(x => [x.codigo, x.nombre, x.categoria, x.costo, ...x.precios, x.stock, x.stockMin, x.marca || '', x.unidad || '', x.proveedor || '', x.codProv || '']));
    return '﻿' + rows.map(r => r.map(esc).join(';')).join('\r\n');
  }
  // Carga inicial (una sola vez): reemplaza los artículos y borra los movimientos de prueba.
  // Se usa con datos/articulos-iniciales.json (exportación del sistema anterior del cliente).
  function cargaInicial(db, data) {
    if (!data || !data.id || !Array.isArray(data.items) || db.config.cargaInicial === data.id) return false;
    for (const k of ['items', 'ventas', 'movs', 'caja', 'hist']) db[k] = [];
    for (const it of data.items) db.items.push(fixItem(db.nextId++, it));
    db.config.cargaInicial = data.id;
    return true;
  }
  function fromBackup(data) {
    if (!data || !Array.isArray(data.items)) err('Archivo inválido');
    return migrate(data);
  }

  // ---------- código de barras (Code 128) ----------
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  function barcodeSVG(text, h = 40) {
    const t = String(text).replace(/[^\x20-\x7e]/g, '');
    const vals = [104, ...[...t].map(c => c.charCodeAt(0) - 32)];
    vals.push(vals.reduce((s, v, i) => s + v * (i || 1), 0) % 103, 106);
    let x = 10, bars = '';
    vals.forEach(v => [...C128[v]].forEach((w, i) => { w = +w; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h}"/>`; x += w; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} ${h}" preserveAspectRatio="none" fill="#000">${bars}</svg>`;
  }

  // Operaciones que se pueden llamar desde la pantalla. "lee" = no modifican datos.
  // ---- Clientes y cuenta corriente ----
  // Saldo = cargos (lo que debe) − pagos. Un pago en efectivo entra a la caja del día.
  const str = x => String(x ?? '').trim();
  const sinAc = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function getCliente(db, id) { return db.clientes.find(c => c.id === int(id) && !c.borrado) || err('No existe ese cliente'); }
  function saldo(db, id) { return r2(db.cc.filter(m => m.clienteId === id && !m.anulado).reduce((t, m) => t + (m.tipo === 'cargo' ? m.monto : -m.monto), 0)); }
  const CLI_EXTRA = ['razonSocial', 'iva', 'contacto', 'email', 'localidad', 'cp', 'cumple', 'web'];
  function clienteGuardar(db, o) {
    const nombre = str(o.nombre); if (!nombre) err('Falta el nombre del cliente');
    const datos = { nombre, telefono: str(o.telefono), direccion: str(o.direccion), cuit: str(o.cuit), obs: str(o.obs) };
    for (const k of CLI_EXTRA) datos[k] = str(o[k]);
    if (o.id) { const c = getCliente(db, o.id); Object.assign(c, datos); return c; }
    const c = { id: db.seq.cliente++, alta: hoy(), ...datos }; db.clientes.push(c); return c;
  }
  function clienteBorrar(db, id) {
    const c = getCliente(db, id);
    if (saldo(db, c.id) !== 0) err('El cliente tiene saldo en su cuenta corriente: primero hay que dejarla en cero');
    c.borrado = true; return true;
  }
  function clientes(db) {
    return db.clientes.filter(c => !c.borrado).map(c => ({ ...c, saldo: saldo(db, c.id) })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }
  function ccNuevo(db, o) {
    const monto = r2(o.monto); if (!(monto > 0)) err('Monto inválido');
    const m = { id: db.seq.cc++, clienteId: int(o.clienteId), fecha: ahora(), tipo: o.tipo, monto, medio: o.medio || '', detalle: str(o.detalle),
      usuario: str(o.usuario), anulado: false };
    for (const k of ['venta', 'remito', 'presupuesto']) if (o[k]) m[k] = o[k];
    db.cc.push(m); return m;
  }
  function ctaCte(db, id) {
    const c = getCliente(db, id);
    return { cliente: c, saldo: saldo(db, c.id), movs: db.cc.filter(m => m.clienteId === c.id).slice().reverse() };
  }
  function ctaPago(db, o) {
    const c = getCliente(db, o.clienteId), medio = o.medio === 'transferencia' ? 'transferencia' : 'efectivo';
    const m = ccNuevo(db, { clienteId: c.id, tipo: 'pago', monto: o.monto, medio, detalle: str(o.detalle) || 'Pago', usuario: o.usuario });
    if (medio === 'efectivo') m.cajaId = cajaMov(db, { tipo: 'ingreso', monto: m.monto, detalle: `Cobro cta. cte. — ${c.nombre}`, usuario: o.usuario }).id;
    return { mov: m, saldo: saldo(db, c.id) };
  }
  function ctaCargo(db, o) {
    const c = getCliente(db, o.clienteId);
    const m = ccNuevo(db, { clienteId: c.id, tipo: 'cargo', monto: o.monto, detalle: str(o.detalle) || 'Cargo', usuario: o.usuario });
    return { mov: m, saldo: saldo(db, c.id) };
  }
  function ctaAnular(db, id) {
    const m = db.cc.find(x => x.id === int(id)) || err('No existe ese movimiento');
    if (m.anulado) err('Ya estaba anulado');
    if (m.venta) err(`Es de la venta N° ${m.venta}: se anula anulando la venta`);
    m.anulado = true; m.anuladoFecha = ahora();
    const cm = m.cajaId && db.caja.find(x => x.id === m.cajaId && !x.anulado);
    if (cm) { cm.anulado = true; cm.anuladoFecha = ahora(); }
    return { mov: m, saldo: saldo(db, m.clienteId) };
  }

  // ---- Proveedores y pedidos ----
  // El artículo guarda el nombre del proveedor; la lista de proveedores tiene el WhatsApp para mandar el pedido.
  const PROV_EXTRA = ['razonSocial', 'cuit', 'contacto', 'email', 'direccion', 'localidad', 'rubro', 'entrega', 'pago', 'cbu', 'web'];
  function proveedores(db) {
    const usados = new Set(db.items.map(i => i.proveedor).filter(Boolean));
    return db.proveedores.filter(p => !p.borrado).map(p => ({ ...p, articulos: db.items.filter(i => sinAc(i.proveedor) === sinAc(p.nombre)).length }))
      .concat([...usados].filter(n => !db.proveedores.some(p => !p.borrado && sinAc(p.nombre) === sinAc(n))).map(n => ({ id: 0, nombre: n, telefono: '', obs: '', articulos: db.items.filter(i => i.proveedor === n).length })))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }
  function proveedorGuardar(db, o) {
    const nombre = str(o.nombre); if (!nombre) err('Falta el nombre del proveedor');
    const otro = db.proveedores.find(p => !p.borrado && p.id !== int(o.id) && sinAc(p.nombre) === sinAc(nombre));
    if (otro) err('Ya existe un proveedor con ese nombre');
    const datos = { nombre, telefono: str(o.telefono), obs: str(o.obs) };
    for (const k of PROV_EXTRA) datos[k] = str(o[k]);
    if (o.id) {
      const p = db.proveedores.find(x => x.id === int(o.id) && !x.borrado) || err('No existe ese proveedor');
      if (p.nombre !== nombre) db.items.forEach(i => { if (sinAc(i.proveedor) === sinAc(p.nombre)) i.proveedor = nombre; }); // renombra en los artículos
      Object.assign(p, datos); return p;
    }
    const p = { id: db.seq.proveedor++, ...datos }; db.proveedores.push(p); return p;
  }
  function proveedorBorrar(db, id) {
    const p = db.proveedores.find(x => x.id === int(id) && !x.borrado) || err('No existe ese proveedor');
    p.borrado = true; return true; // los artículos conservan el nombre escrito
  }
  // Artículos con stock en el mínimo o menos, agrupados por proveedor, con una cantidad sugerida
  // (lo que falta para llegar al doble del mínimo)
  function pedidoSugerido(db) {
    const provs = proveedores(db), g = new Map();
    db.items.filter(i => !esCombo(i) && i.stockMin > 0 && i.stock <= i.stockMin).forEach(i => {
      const p = provs.find(x => sinAc(x.nombre) === sinAc(i.proveedor));
      const k = p ? p.nombre : '';
      if (!g.has(k)) g.set(k, { proveedor: k, telefono: p ? p.telefono : '', items: [] });
      g.get(k).items.push({ id: i.id, codigo: i.codigo, nombre: i.nombre, stock: i.stock, stockMin: i.stockMin, costo: i.costo, pedir: Math.max(1, i.stockMin * 2 - i.stock) });
    });
    return [...g.values()].sort((a, b) => (a.proveedor ? 0 : 1) - (b.proveedor ? 0 : 1) || a.proveedor.localeCompare(b.proveedor, 'es'));
  }

  // ---- Remitos y presupuestos (no mueven stock) ----
  // Remito: comprobante que acompaña la mercadería. Presupuesto: cotización con validez, se puede pasar a venta.
  function docCrear(db, tipo, o) {
    const nom = tipo === 'remito' ? 'El remito' : 'El presupuesto';
    const c = o.cliente || {};
    if (!String(c.nombre || '').trim()) err('Falta el nombre del cliente');
    const lineas = (o.lineas || []).filter(l => int(l.cant) > 0);
    if (!lineas.length) err(nom + ' no tiene artículos');
    const r = { numero: db.seq[tipo]++, fecha: o.fecha ? `${o.fecha} ${ahora().slice(11)}` : ahora(), usuario: String(o.usuario || ''),
      cliente: { nombre: String(c.nombre).trim(), direccion: String(c.direccion || '').trim(), telefono: String(c.telefono || '').trim(), cuit: String(c.cuit || '').trim() },
      obs: String(o.obs || '').trim(), lista: int(o.lista), lineas: [] };
    for (const l of lineas) {
      const it = db.items.find(x => x.id === l.id);
      const precio = r2(l.precio ?? (it ? it.precios[int(o.lista)] : 0)), cant = int(l.cant);
      r.lineas.push({ itemId: it ? it.id : null, codigo: it ? it.codigo : '', nombre: it ? it.nombre : String(l.nombre || ''), cant, precio, importe: r2(cant * precio) });
    }
    r.total = r2(r.lineas.reduce((s, l) => s + l.importe, 0));
    let cli = o.clienteId ? getCliente(db, o.clienteId) : db.clientes.find(x => !x.borrado && sinAc(x.nombre) === sinAc(r.cliente.nombre));
    if (!cli) cli = clienteGuardar(db, r.cliente); // cliente nuevo: queda guardado para la próxima
    r.clienteId = cli.id;
    if (tipo === 'presupuesto') {
      const dias = Math.max(1, int(o.validez) || 7), d = new Date(r.fecha.slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + dias);
      r.validez = dias; r.vence = hoy(d); r.venta = null;
    }
    if (tipo === 'remito' && o.aCuenta) { r.aCuenta = true; ccNuevo(db, { clienteId: cli.id, tipo: 'cargo', monto: r.total, detalle: `Remito N° ${r.numero}`, remito: r.numero, usuario: r.usuario }); }
    db[tipo + 's'].push(r); return r;
  }
  const remitoCrear = (db, o) => docCrear(db, 'remito', o);
  const presupuestoCrear = (db, o) => docCrear(db, 'presupuesto', o);
  function presupuestos(db) { return db.presupuestos.slice().reverse().slice(0, 200); }
  function remitos(db) { return db.remitos.slice().reverse().slice(0, 200); }

  const API = { proveedores, proveedorGuardar, proveedorBorrar, pedidoSugerido, clientes, clienteGuardar, clienteBorrar, ctaCte, ctaPago, ctaCargo, ctaAnular, remitoCrear, remitos, presupuestoCrear, presupuestos, list, add, update, remove, adjust, categorias, renombrarCategoria, buscarCodigo, asignarCodigos,
    aumentoPreview, aumento, ultimoAumento, deshacerAumento, registrarIngreso, registrarEgreso, movimientos,
    registrarVenta, anularVenta, ventas, masVendidos, cajaMov, cajaEditar, cajaAnular, caja, valorizacion,
    usuarios, guardarUsuario, borrarUsuario, login, getConfig, setConfig };
  const LEE = new Set(['proveedores', 'pedidoSugerido', 'clientes', 'ctaCte', 'remitos', 'presupuestos', 'list', 'categorias', 'buscarCodigo', 'aumentoPreview', 'ultimoAumento', 'movimientos', 'ventas', 'masVendidos', 'caja', 'valorizacion', 'usuarios', 'login', 'getConfig']);

  const Core = { VERSION, NLISTAS, API, LEE, nuevaDB, migrate, cargaInicial, parseImport, previewImport, applyImport, toCsv, fromBackup, barcodeSVG, hoy, r2,
    makeItem: fixItem };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
