// Versión web y celular: misma lógica que el programa de PC, guardando en el navegador.
(function () {
  if (window.api) return; // en el programa de PC ya existe

  const KEY = 'cotillon-stock-db';
  const EJEMPLO = [
    ['GL001', 'Globos perlados x50 surtidos', 'Globos', 2600, 4500, 32, 10],
    ['GL002', 'Globo número dorado 80cm', 'Globos', 1800, 3200, 4, 8],
    ['VE001', 'Velas de cumpleaños x24', 'Velas', 650, 1200, 60, 20],
    ['VE002', 'Vela bengala', 'Velas', 480, 900, 3, 15],
    ['DE001', 'Guirnalda Feliz Cumple', 'Decoración', 1500, 2800, 18, 5],
    ['DE002', 'Mantel plástico 1,80m', 'Decoración', 800, 1500, 25, 10],
    ['DS001', 'Vasos descartables x10', 'Descartables', 600, 1100, 45, 20],
    ['DS002', 'Platos cartón x10', 'Descartables', 700, 1300, 12, 15],
    ['RE001', 'Granas de colores 100g', 'Repostería', 900, 1700, 30, 10],
    ['RE002', 'Colorante en gel', 'Repostería', 1200, 2300, 14, 6],
    ['CO001', 'Gorritos de cotillón x12', 'Cotillón', 1300, 2400, 20, 6],
    ['CO002', 'Antifaces surtidos', 'Cotillón', 350, 650, 80, 20]
  ];

  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.items)) { if (d.config && d.config.negocio === 'Cotillón') d.config.negocio = 'Papel Picado'; return Core.migrate(d); } } catch {}
    const d = Core.nuevaDB();
    EJEMPLO.forEach(([codigo, nombre, categoria, costo, precio, stock, stockMin]) =>
      Core.API.add(d, { codigo, nombre, categoria, costo, precios: [precio, Math.round(precio * 0.85), 0, 0], stock, stockMin }));
    d.config.listas = ['Minorista', 'Mayorista', 'Lista 3', 'Lista 4'];
    return d;
  }
  let db = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('No se pudo guardar en el navegador: ' + e.message); } };
  save();

  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function pickFile(accept) {
    return new Promise(resolve => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept;
      inp.onchange = () => resolve(inp.files[0] || null);
      inp.click();
    });
  }
  // Copia profunda: la pantalla no debe modificar la base sin pasar por las operaciones
  const copy = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

  let pendingImport = null;
  const api = {};
  Object.keys(Core.API).forEach(n => {
    api[n] = async (...args) => { const r = Core.API[n](db, ...copy(args)); if (!Core.LEE.has(n)) save(); return copy(r); };
  });
  Object.assign(api, {
    appInfo: async () => ({ version: Core.VERSION, pc: false }),
    // Red: en la web solo se muestra la pantalla (funciona en el programa de PC)
    redGet: async () => ({ modo: 'principal', servidor: '', puerto: 3820, puertoDefecto: 3820, ips: ['192.168.1.10 (ejemplo)'], serverError: '', demo: true }),
    redTest: async () => { throw new Error('Demostración: la conexión en red funciona en el programa de PC.'); },
    redSet: async () => { throw new Error('Demostración: esta configuración se guarda en el programa de PC.'); },
    exportCsv: async () => { download('stock-cotillon.csv', Core.toCsv(db), 'text/csv;charset=utf-8'); return true; },
    backup: async () => { download(`backup-cotillon-${Core.hoy()}.json`, JSON.stringify(db, null, 1), 'application/json'); return true; },
    restore: async () => {
      const f = await pickFile('.json'); if (!f) return false;
      db = Core.fromBackup(JSON.parse(await f.text())); save(); return true;
    },
    importPreview: async () => {
      const f = await pickFile('.xlsx,.xls,.csv,.ods'); if (!f) return null;
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', codepage: 65001 });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
      pendingImport = Core.parseImport(rows);
      return Core.previewImport(db, pendingImport);
    },
    importApply: async () => {
      if (!pendingImport) return false;
      Core.applyImport(db, pendingImport); pendingImport = null; save(); return true;
    }
  });
  window.api = api;
})();
