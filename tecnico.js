// Modo técnico: panel oculto para el técnico (copias de seguridad, importar, actualizar).
// Se abre con Ctrl+Shift+T o tocando 5 veces el título. Pide contraseña.
(function () {
  const DEFAULT_PASS = 'tecnico2026';
  const HASH_KEY = 'cotillon-tec-hash';

  async function hash(s) {
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cotillon:' + s));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    } catch {
      let h = 2166136261; for (const c of 'cotillon:' + s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return 'f' + (h >>> 0).toString(16);
    }
  }
  const getStored = () => { try { return localStorage.getItem(HASH_KEY); } catch { return null; } };
  async function checkPass(p) { const st = getStored(); return st ? (await hash(p)) === st : p === DEFAULT_PASS; }

  const css = `
    #tec-bg{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:1000;display:none;align-items:center;justify-content:center;padding:16px;font-family:system-ui,"Segoe UI",sans-serif}
    #tec-bg.show{display:flex}
    #tec{background:#fff;color:#222;border-radius:12px;width:100%;max-width:400px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.3);max-height:90vh;overflow:auto}
    #tec h2{margin:0 0 4px;font-size:18px} #tec .v{color:#777;font-size:13px;margin-bottom:14px}
    #tec input{width:100%;padding:10px 12px;border:1px solid #ccc;border-radius:8px;font:inherit;margin:6px 0 10px;box-sizing:border-box}
    #tec button{display:block;width:100%;padding:12px;margin:8px 0;border:0;border-radius:8px;font:inherit;font-size:15px;cursor:pointer;text-align:left;background:#f1f3f5;color:#222}
    #tec button.pri{background:#F7901E;color:#fff;text-align:center} #tec button.out{background:#fff;border:1px solid #ccc;text-align:center}
    #tec .pw{position:relative} #tec .pw input{padding-right:46px}
    #tec .pw button{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:38px;height:38px;margin:0;padding:0;background:none;text-align:center;font-size:18px}
    #tec .msg{font-size:14px;margin:6px 0;min-height:18px} #tec .err{color:#e03131}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const bg = document.createElement('div'); bg.id = 'tec-bg'; bg.innerHTML = '<div id="tec"></div>'; document.body.appendChild(bg);
  const box = bg.querySelector('#tec');
  // Cerrar al tocar afuera solo si el clic empezó y terminó afuera
  // (al elegir un archivo con doble clic, Windows suelta el segundo clic sobre la ventana y la cerraba)
  let downFuera = false;
  bg.addEventListener('mousedown', e => { downFuera = e.target === bg; });
  bg.addEventListener('click', e => { if (e.target === bg && downFuera) close(); downFuera = false; });
  // Después de entrar con la contraseña, queda desbloqueado 15 minutos desde el último uso
  const MIN_ABIERTO = 15; let abiertoHasta = 0;
  const tocar = () => { abiertoHasta = Date.now() + MIN_ABIERTO * 60000; };
  box.addEventListener('click', () => { if (abiertoHasta > Date.now()) tocar(); });

  const say = m => (window.toast ? window.toast(m) : null);
  const reload = () => (typeof window.refresh === 'function' ? window.refresh() : null);
  function close() { bg.classList.remove('show'); box.innerHTML = ''; }

  function login() {
    box.innerHTML = `<h2>Modo técnico</h2><div class="v">Acceso solo para el técnico</div>
      <div class="pw"><input id="tec-p" type="password" placeholder="Contraseña" autocomplete="off"><button type="button" id="tec-eye" aria-label="Mostrar contraseña">👁</button></div>
      <div class="msg err" id="tec-e"></div>
      <button class="pri" id="tec-ok">Entrar</button><button class="out" id="tec-x">Cancelar</button>`;
    const go = async () => { if (await checkPass(box.querySelector('#tec-p').value)) { tocar(); panel(); } else box.querySelector('#tec-e').textContent = 'Contraseña incorrecta'; };
    box.querySelector('#tec-ok').onclick = go;
    box.querySelector('#tec-p').onkeydown = e => { if (e.key === 'Enter') go(); };
    box.querySelector('#tec-x').onclick = close;
    const eye = box.querySelector('#tec-eye'), inp = box.querySelector('#tec-p');
    eye.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; eye.textContent = show ? '🙈' : '👁'; eye.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); inp.focus(); };
    setTimeout(() => box.querySelector('#tec-p').focus(), 50);
  }

  async function panel() {
    const info = await window.api.appInfo();
    box.innerHTML = `<h2>Modo técnico</h2><div class="v">Versión ${info.version} · ${info.pc ? 'Programa de PC' + (info.red === 'terminal' ? ' · Terminal de ' + info.servidor : ' · PC principal' + (info.activada ? ' · Activado' : ' · Sin activar')) : 'Versión web'}</div>
      <button id="t-upd">🔄 Buscar actualización</button>
      <div class="msg" id="t-msg"></div>
      <button id="t-imp">📥 Importar lista (Excel / CSV)</button>
      <button id="t-bak">💾 Hacer copia de seguridad</button>
      <button id="t-res">♻️ Restaurar copia de seguridad</button>
      ${window.api.redGet ? '<button id="t-red">🌐 Red (varias PCs)</button>' : ''}
      <button id="t-pass">🔑 Cambiar contraseña</button>
      <button class="out" id="t-x">Cerrar</button>
      <button class="out" id="t-lock">🔒 Salir del modo técnico</button>
      <div class="v" style="margin-top:6px">Si lo cerrás, podés volver a entrar sin contraseña durante ${MIN_ABIERTO} minutos. Para bloquearlo ya, tocá "Salir del modo técnico".</div>`;
    const msg = box.querySelector('#t-msg');
    box.querySelector('#t-x').onclick = close;
    box.querySelector('#t-lock').onclick = () => { abiertoHasta = 0; close(); say('Modo técnico bloqueado'); };

    box.querySelector('#t-upd').onclick = async () => {
      if (!info.pc) { msg.textContent = 'La versión web se actualiza sola al recargar la página.'; return; }
      msg.textContent = 'Buscando…';
      try {
        const r = await window.api.checkUpdate();
        if (!r.available) { msg.textContent = `Ya tiene la última versión (${info.version}).`; return; }
        msg.innerHTML = `Hay una versión nueva: <b>${r.version}</b>.`;
        const b = document.createElement('button'); b.className = 'pri'; b.textContent = `Instalar versión ${r.version}`;
        b.onclick = async () => {
          b.disabled = true; msg.textContent = 'Descargando… no cierre el programa.';
          try { await window.api.installUpdate(); msg.textContent = 'Abriendo el instalador…'; }
          catch (e) { msg.textContent = 'No se pudo descargar: ' + e.message; b.disabled = false; }
        };
        msg.after(b);
      } catch (e) { msg.textContent = 'No se pudo buscar (¿hay internet?). ' + e.message; }
    };

    box.querySelector('#t-imp').onclick = async () => {
      try {
        const r = await window.api.importPreview(); if (!r) return;
        if (!r.total) { alert('No encontré items en ese archivo.'); return; }
        if (!confirm(`Se encontraron ${r.total} items:\n• ${r.nuevos} nuevos\n• ${r.actualizados} ya existentes (se actualizan)\n\nColumnas reconocidas: ${r.columnas.join(', ')}\n\n¿Importar?`)) return;
        await window.api.importApply(); say(`${r.total} items importados`); reload(); msg.textContent = `${r.total} items importados.`;
      } catch (e) { alert('No se pudo importar: ' + e.message); }
    };
    box.querySelector('#t-bak').onclick = async () => { if (await window.api.backup()) msg.textContent = 'Copia de seguridad guardada.'; };
    box.querySelector('#t-res').onclick = async () => {
      if (!confirm('Restaurar reemplaza todos los datos actuales. ¿Continuar?')) return;
      try { if (await window.api.restore()) { reload(); msg.textContent = 'Datos restaurados.'; } } catch (e) { alert('No se pudo restaurar: ' + e.message); }
    };
    if (window.api.redGet) box.querySelector('#t-red').onclick = redPanel;
    box.querySelector('#t-pass').onclick = passPanel;
  }


  // ---- Cambiar contraseña (sin prompt(): el programa de PC no lo permite) ----
  function passPanel() {
    box.innerHTML = `<h2>🔑 Cambiar contraseña</h2><div class="v">Contraseña del Modo técnico en esta PC.</div>
      <div class="pw"><input id="np1" type="password" placeholder="Nueva contraseña (mínimo 4)" autocomplete="new-password"><button type="button" id="npEye" aria-label="Mostrar">👁</button></div>
      <div class="pw"><input id="np2" type="password" placeholder="Repetir la nueva contraseña" autocomplete="new-password"></div>
      <div class="msg" id="npMsg"></div>
      <button class="pri" id="npOk">Guardar</button>
      <button class="out" id="npBack">Volver</button>`;
    const $n = q => box.querySelector(q), m = $n('#npMsg');
    $n('#npEye').onclick = () => { const t = $n('#np1').type === 'password' ? 'text' : 'password'; $n('#np1').type = $n('#np2').type = t; };
    $n('#npBack').onclick = panel;
    const ok = async () => {
      const p1 = $n('#np1').value, p2 = $n('#np2').value;
      m.className = 'msg err';
      if (p1.length < 4) { m.textContent = 'Tiene que tener al menos 4 caracteres.'; return; }
      if (p1 !== p2) { m.textContent = 'Las dos contraseñas no coinciden.'; return; }
      try { localStorage.setItem(HASH_KEY, await hash(p1)); } catch { m.textContent = 'No se pudo guardar.'; return; }
      m.className = 'msg'; m.textContent = '✅ Contraseña cambiada. La próxima vez entrá con la nueva.';
      $n('#np1').value = $n('#np2').value = '';
    };
    $n('#npOk').onclick = ok;
    $n('#np2').onkeydown = e => { if (e.key === 'Enter') ok(); };
    setTimeout(() => $n('#np1').focus(), 30);
  }

  // ---- Red: PC principal o terminal ----
  async function redPanel() {
    const r = await window.api.redGet();
    box.innerHTML = `<h2>Red (varias PCs)</h2><div class="v">Una PC es la principal y guarda los datos. Las demás son terminales y usan esos datos.</div>
      <label style="display:block;margin:8px 0"><input type="radio" name="tm" value="principal" style="width:auto;margin:0 6px 0 0"> <b>PC principal</b> (guarda los datos)</label>
      <label style="display:block;margin:8px 0"><input type="radio" name="tm" value="terminal" style="width:auto;margin:0 6px 0 0"> <b>Terminal</b> (usa los datos de la principal)</label>
      <div id="r-pri" class="msg"></div>
      <div id="r-ter">
        IP de la PC principal<input id="r-ip" placeholder="Ej: 192.168.1.10" value="${r.servidor || ''}">
        Puerto<input id="r-port" inputmode="numeric" value="${r.puerto || r.puertoDefecto}">
        <button id="r-test">🔌 Probar conexión</button>
      </div>
      <div class="msg" id="r-msg"></div>
      <button class="pri" id="r-ok">Guardar y reiniciar el programa</button>
      <button class="out" id="r-back">Volver</button>`;
    const $r = s => box.querySelector(s);
    const modo = () => box.querySelector('input[name=tm]:checked').value;
    box.querySelector(`input[name=tm][value=${r.modo}]`).checked = true;
    const ips = r.ips.length ? r.ips.map(i => `<b>${i}</b>`).join(' o ') : '(sin red detectada)';
    const show = () => {
      const t = modo() === 'terminal';
      $r('#r-ter').style.display = t ? '' : 'none';
      $r('#r-pri').innerHTML = t ? '' : (r.modo === 'principal' && r.serverError ? `<span class="err">⚠ ${r.serverError}</span><br>` : '') +
        `IP de esta PC: ${ips} · puerto ${r.puerto}.<br>En cada terminal cargue esta IP. Esta PC tiene que tener una IP fija y estar prendida con el programa abierto.<br>Si Windows pregunta si permite el acceso a la red, elegir <b>Permitir</b>.`;
      $r('#r-msg').textContent = '';
    };
    box.querySelectorAll('input[name=tm]').forEach(x => x.onchange = show); show();
    const msg = $r('#r-msg');
    const probar = async () => {
      msg.className = 'msg'; msg.textContent = 'Probando…';
      try {
        const t = await window.api.redTest($r('#r-ip').value, $r('#r-port').value);
        if (!t.mismaVersion) { msg.className = 'msg err'; msg.textContent = `Conecta, pero la principal tiene la versión ${t.version} y esta la ${t.local}. Actualice las dos.`; return false; }
        msg.textContent = `✅ Conectado con "${t.negocio}" (versión ${t.version}).`; return true;
      } catch (e) { msg.className = 'msg err'; msg.textContent = e.message; return false; }
    };
    $r('#r-test').onclick = probar;
    $r('#r-back').onclick = panel;
    $r('#r-ok').onclick = async () => {
      const m = modo();
      if (m === 'terminal') {
        if (!$r('#r-ip').value.trim()) { msg.className = 'msg err'; msg.textContent = 'Falta la IP de la PC principal.'; return; }
        if (!(await probar()) && !confirm('No se pudo conectar con la PC principal. ¿Guardar igual?')) return;
        if (r.modo === 'principal' && !confirm('Esta PC va a dejar de usar sus datos propios y va a usar los de la PC principal. Los datos de esta PC no se borran. ¿Continuar?')) return;
      }
      try { await window.api.redSet({ modo: m, servidor: $r('#r-ip').value, puerto: $r('#r-port').value }); msg.className = 'msg'; msg.textContent = 'Reiniciando…'; }
      catch (e) { msg.className = 'msg err'; msg.textContent = e.message; }
    };
  }

  function open() { bg.classList.add('show'); if (abiertoHasta > Date.now()) { tocar(); panel(); } else login(); }
  window.openTecnico = open;

  document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.shiftKey && (e.key === 'T' || e.key === 't')) { e.preventDefault(); open(); }
    if (e.key === 'Escape' && bg.classList.contains('show')) close();
  });
  // 5 toques seguidos sobre el título
  let taps = 0, t0 = 0;
  document.addEventListener('click', e => {
    if (!e.target.closest('h1')) return;
    const now = Date.now(); taps = now - t0 < 600 ? taps + 1 : 1; t0 = now;
    if (taps >= 5) { taps = 0; open(); }
  });
})();
