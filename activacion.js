// Pantalla de activación del programa de PC. Aparece solo en la PC principal mientras no tenga clave.
// En la versión web no hace nada.
window.activacion = async function () {
  if (!window.api || !window.api.licencia) return;
  const l = await window.api.licencia();
  if (!l.necesita || l.activada) return;

  const st = document.createElement('style');
  st.textContent = `
    #act{position:fixed;inset:0;z-index:900;background:#FFF8F0;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,"Segoe UI",sans-serif;color:#222}
    #act .c{background:#fff;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.12);max-width:460px;width:100%;padding:28px;text-align:center}
    #act img{width:84px;height:84px} #act h2{margin:8px 0 4px} #act p{color:#555;margin:6px 0 14px;font-size:15px}
    #act .cod{font:700 30px/1.2 Consolas,monospace;letter-spacing:2px;background:#f1f3f5;border-radius:10px;padding:14px;margin:4px 0 8px;user-select:all}
    #act input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #ccc;border-radius:8px;font:600 18px Consolas,monospace;text-align:center;text-transform:uppercase;margin:6px 0}
    #act button{width:100%;padding:12px;border:0;border-radius:8px;font:inherit;font-size:16px;cursor:pointer;margin:6px 0}
    #act .pri{background:#F7901E;color:#fff} #act .sec{background:#f1f3f5} #act .lnk{background:none;color:#777;font-size:14px;text-decoration:underline}
    #act .err{color:#e03131;min-height:20px;font-size:14px}`;
  document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'act';
  d.innerHTML = `<div class="c"><img src="logo.png" alt=""><h2>Activar el sistema</h2>
    <p>Envíe este <b>código de PC</b> a su proveedor para recibir la clave de activación.</p>
    <div class="cod" id="aCod">${l.codigo}</div>
    <button class="sec" id="aCopy">📋 Copiar código</button>
    <p style="margin-top:18px">Clave de activación</p>
    <input id="aClave" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off" spellcheck="false">
    <div class="err" id="aErr"></div>
    <button class="pri" id="aOk">Activar</button>
    <button class="lnk" id="aTer">¿Esta PC es una terminal de otra PC? Configurar red</button></div>`;
  document.body.appendChild(d);
  const $a = s => d.querySelector(s);
  $a('#aCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(l.codigo); $a('#aCopy').textContent = '✅ Código copiado'; }
    catch { getSelection().selectAllChildren($a('#aCod')); document.execCommand('copy'); $a('#aCopy').textContent = '✅ Código copiado'; }
  };
  $a('#aTer').onclick = () => window.openTecnico && window.openTecnico();
  setTimeout(() => $a('#aClave').focus(), 50);

  await new Promise(resolve => {
    const go = async () => {
      try { await window.api.activar($a('#aClave').value); d.remove(); st.remove(); resolve(); }
      catch (e) { $a('#aErr').textContent = e.message; }
    };
    $a('#aOk').onclick = go;
    $a('#aClave').onkeydown = e => { if (e.key === 'Enter') go(); };
  });
};
