/* Piloto BD-2: inicio de sesión de prueba, sincronización periódica, equipo compartido, revocación y registro de eventos.
   Archivo propio de la copia de prueba; la app publicada no lo tiene. */
(function () {
  const VERSION_PILOTO = "piloto 2026.12.13-2";
  const $ = (id) => document.getElementById(id);
  const fp = () => window.__fp; const getAj = (k, d) => fp().getAj(k, d), setAj = (k, v) => fp().setAj(k, v), autoSync = () => fp().autoSync();
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const msg = (h) => { $("psMsg").innerHTML = h; };
  const corto = (ids) => ids.map((i) => i.slice(0, 8)).join(",");
  const pendiente = (r) => (r.sync?.servidor?.rev || 0) < (r.rev || 1);
  let sinConexion = 0, aviso = "";

  /* ---- registro local de eventos (para explicar cualquier pérdida) ---- */
  let cola = Promise.resolve();
  const evento = (tipo, detalle) => (cola = cola.then(async () => {
    const ev = (await getAj("eventos", [])) || []; ev.push({ en: new Date().toISOString(), tipo, detalle }); while (ev.length > 500) ev.shift();
    await setAj("eventos", ev);
  }).catch(() => {}));
  // compara los registros presentes con los conocidos: anota altas y desapariciones
  const vigilar = () => (cola = cola.then(async () => {
    const ids = (await fp().allRegs()).map((r) => r.id); const antes = await getAj("ids-conocidos", null);
    if (antes) {
      const nuevos = ids.filter((i) => !antes.includes(i)), idos = antes.filter((i) => !ids.includes(i));
      const ev = (await getAj("eventos", [])) || []; const en = new Date().toISOString();
      if (nuevos.length) ev.push({ en, tipo: "alta", detalle: nuevos.length + " registro(s) " + corto(nuevos) });
      if (idos.length) ev.push({ en, tipo: "DESAPARECIDO", detalle: idos.length + " registro(s) " + corto(idos) + " sin borrado registrado" });
      while (ev.length > 500) ev.shift(); if (nuevos.length || idos.length) await setAj("eventos", ev);
    }
    await setAj("ids-conocidos", ids);
  }).catch(() => {}));

  /* ---- borrado local controlado (misma base que app.js) ---- */
  const abrirIDB = () => new Promise((res, rej) => { const r = indexedDB.open("fitopulso-piloto-bd2"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  async function borrarLocal(ids, motivo) {
    if (!ids.length) return;
    await vigilar(); // lo anterior queda anotado antes de borrar
    const d = await abrirIDB();
    await new Promise((res, rej) => {
      const t = d.transaction(["registros", "originales"], "readwrite"); const R = t.objectStore("registros"), O = t.objectStore("originales");
      R.getAll().onsuccess = (e) => {
        const quedan = e.target.result.filter((r) => !ids.includes(r.id)); const usados = new Set(quedan.flatMap((r) => r.original.archivos.map((a) => a.sha256)));
        for (const id of ids) R.delete(id);
        O.getAllKeys().onsuccess = (e2) => { for (const k of e2.target.result) if (!usados.has(k)) O.delete(k); };
      };
      t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("borrado abortado"));
    });
    d.close();
    await evento("borrado", motivo + ": " + ids.length + " registro(s) " + corto(ids));
    await (cola = cola.then(async () => setAj("ids-conocidos", (await fp().allRegs()).map((r) => r.id))).catch(() => {})); // borrado anotado: no cuenta como desaparición
    try { fp().render(); } catch (e) {}
  }

  /* ---- diagnóstico ---- */
  $("psDiag").onclick = async () => {
    const o = $("psDiagOut"); o.hidden = false; o.textContent = "Leyendo estado…";
    try {
      const e = await FPSync.estadoPS(); const nav = performance.getEntriesByType("navigation")[0];
      const regs = (await fp().allRegs()).map((r) => ({ id: r.id.slice(0, 8), rev: r.rev, servidor_rev: r.sync?.servidor?.rev ?? null, archivos: r.original.archivos.length, creado: r.creado }));
      const prop = await getAj("propietario", null);
      o.textContent = JSON.stringify({ version: VERSION_PILOTO, enLinea: navigator.onLine, servidor: await getAj("servidor", ""), propietario: prop ? prop.slice(0, 8) : null,
        app_lista_ms: nav ? Math.round(nav.domContentLoadedEventEnd) : null, registros_telefono: regs, ...e, eventos: ((await getAj("eventos", [])) || []).slice(-15) }, null, 1);
    } catch (err) { o.textContent = "error: " + (err.message || err); }
  };

  /* ---- estado periódico y revocación ---- */
  async function revocacion() {
    const url = await getAj("servidor", ""); if (!/^powersync:/.test(url)) return;
    // sólo con la sesión del dueño de los datos de este equipo (evita actuar a mitad de un cambio de usuario)
    const prop = await getAj("propietario", null); if (!prop || (await FPSync.usuarioPS()) !== prop) return;
    const org = url.slice(10); const a = await FPSync.accesoPS(org); if (!a || a.miembro) { aviso = ""; return; }
    const regs = await fp().allRegs();
    // usuario de otra organización sin datos locales de ésta: se cambia a su organización (no es una revocación)
    if (!regs.some((r) => r.sync?.servidor?.url === url) && a.orgs?.length) {
      await setAj("servidor", "powersync:" + a.orgs[0]); $("srvUrl").value = "powersync:" + a.orgs[0]; await evento("organización", "dirección cambiada a " + a.orgs[0]); aviso = ""; return;
    }
    // sin acceso a la organización: se borran del equipo las copias que ya están en el servidor; lo no subido se conserva
    const enServidor = regs.filter((r) => !pendiente(r) && r.sync?.servidor?.url === url).map((r) => r.id);
    if (enServidor.length) await borrarLocal(enServidor, "sin acceso a " + org);
    const quedan = (await fp().allRegs()).filter(pendiente).length;
    aviso = `Tu acceso a ${esc(org)} fue revocado o no existe. Se borraron de este equipo las copias que estaban en el servidor.` + (quedan ? ` Quedan ${quedan} registro(s) sin subir que el servidor no aceptará: respáldalos con «Respaldar».` : "");
  }
  async function mostrar() {
    try {
      await vigilar(); await revocacion(); historia().catch(() => {});
      const e = await FPSync.estadoPS();
      msg((aviso ? `<span class="err">${aviso}</span><br>` : "") + (e.abierto ? `Sesión iniciada · PowerSync ${e.conectado ? "<span class=ok>conectado</span>" : "sin conexión"} · ${e.registros ?? 0} registro(s) en el servidor visibles · cola ${e.cola ?? 0}${e.error ? " · <span class=err>" + esc(e.error) + "</span>" : ""}` : "Sin sesión: entra con un usuario de prueba."));
      sinConexion = e.abierto && !e.conectado && navigator.onLine ? sinConexion + 1 : 0;
      if (sinConexion === 2 || sinConexion === 6) FPSync.reconectarPS().catch(() => {});
    } catch (e) { msg("Sin sesión: entra con un usuario de prueba."); }
  }

  /* ---- inicio de sesión con control de equipo compartido ---- */
  $("psEntrar").onclick = async () => {
    msg("Entrando…");
    try {
      const uid = await FPSync.entrar($("psCorreo").value.trim(), $("psClave").value);
      $("psClave").value = "";
      const prop = await getAj("propietario", null);
      if (prop && prop !== uid) {
        // equipo compartido: los datos locales son de otra persona
        const regs = await fp().allRegs(); const pend = regs.filter(pendiente); const cap = await fp().captura();
        const enCurso = !!(cap && ((cap.texto || "").trim() || (cap.items || []).length));
        if (pend.length || enCurso) {
          await FPSync.salirPS(); await evento("cambio de usuario rechazado", `${pend.length} registro(s) sin subir${enCurso ? " y una captura en curso" : ""} de otro usuario`);
          aviso = `No se cambió de usuario. Este equipo tiene ${pend.length} registro(s) sin subir${enCurso ? " y una captura sin guardar" : ""} de la persona que lo usó antes.`;
          msg(`<span class="err">No se cambió de usuario.</span> Este equipo tiene ${pend.length} registro(s) sin subir${enCurso ? " y una captura sin guardar" : ""} de la persona que lo usó antes. Para no perderlos ni subirlos con otra cuenta, esa persona debe entrar y sincronizar, o respaldarlos con «Respaldar».`);
          return;
        }
        await borrarLocal(regs.map((r) => r.id), "cambio de usuario");
        await setAj("captura-en-curso", null); await setAj("grabacion-en-curso", null);
      }
      aviso = ""; await setAj("propietario", uid);
      if (!(await getAj("servidor", ""))) await setAj("servidor", $("srvUrl").value.trim() || "powersync:org-a"); // se guarda en la base local, no sólo en el campo
      await evento("entrar", "usuario " + uid.slice(0, 8));
      if (prop && prop !== uid) { msg('<span class="ok">Sesión iniciada.</span> Datos del usuario anterior borrados de este equipo; recargando…'); setTimeout(() => location.reload(), 800); return; }
      $("srvUrl").value = await getAj("servidor", "");
      msg('<span class="ok">Sesión iniciada.</span> Sincronizando…'); autoSync(); setTimeout(mostrar, 3000); setTimeout(() => { try { window.__central && window.__central.refrescar(); } catch (e) {} }, 500);
    } catch (e) { msg('<span class="err">No se pudo entrar: ' + esc(e.message || e) + "</span>"); }
  };

  /* ---- historia por predio: registros locales (propios y bajados del servidor) agrupados por predio ---- */
  const fechaH = (ts) => new Date(ts).toLocaleString("es-CL", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const TIPOS = { propuesta_aplicacion: "propuesta de aplicación", recomendacion_aprobada: "receta aprobada", aplicacion_ejecutada: "aplicación registrada (libro SAG)" };
  const item = (i) => [i.categoria, i.texto].filter(Boolean).join(": ") + (i.labor ? " (" + i.labor + ")" : "");
  async function historia() {
    const regs = (await fp().allRegs()).sort((a, b) => b.creado.localeCompare(a.creado)); const sel = $("histPredio");
    const predios = [...new Map(regs.map((r) => [r.predio.id, r.predio.nombre])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
    const actual = sel.value || predios[0]?.[0] || "";
    sel.innerHTML = predios.map(([id, n]) => `<option value="${esc(id)}"${id === actual ? " selected" : ""}>${esc(n)} · ${regs.filter((r) => r.predio.id === id).length} registro(s)</option>`).join("");
    const del = regs.filter((r) => r.predio.id === actual);
    $("histLista").innerHTML = !del.length ? '<p class="note">Aún no hay registros.</p>' : del.map((r) => {
      const a = r.original.archivos, nA = a.filter((x) => x.tipo === "audio").length, nF = a.length - nA;
      const capas = [...r.transcripciones.map((t) => ["transcripción", t.texto, t.motor]), ...r.revisiones.map((v) => v.tipo ? [TIPOS[v.tipo] || v.tipo, v.resumen || "", v.autor || v.motor || ""] : ["revisión" + (v.sector_confirmado ? " · " + v.sector_confirmado : ""), v.texto || (v.items || []).map(item).join(" · "), v.autor || ""])];
      const revisado = r.revisiones.some((v) => !v.tipo);
      const lec = r.lecturas[r.lecturas.length - 1];
      const items = !revisado && lec?.items ? lec.items.map(item).slice(0, 4) : [];
      return `<article class="rec"><h3><span>${fechaH(r.creado)} · ${esc(r.sector.n)}</span><span class="st ${revisado ? "st2" : "st1"}">${revisado ? "revisado" : "sin revisar"}</span></h3>
        <div class="note">${nA} audio · ${nF} foto(s)${r.ubicacion ? " · GPS" : ""} · ${pendiente(r) ? "<b>sin subir</b>" : "en el servidor"} · rev ${r.rev}</div>
        ${r.original.texto.trim() ? `<div class="q">Nota original: ${esc(r.original.texto.slice(0, 200))}</div>` : ""}
        ${capas.map(([t, x, m]) => `<div class="capa"><span class="note">${esc(t)}${m ? " (" + esc(m) + ")" : ""}:</span> ${esc(String(x).slice(0, 200))}</div>`).join("")}
        ${items.length ? `<div class="note">Borrador: ${esc(items.join(" · "))}</div>` : ""}
        <div class="row"><button class="b" data-open="${r.id}">Ver registro</button></div></article>`;
    }).join("");
  }
  $("histPredio").onchange = () => historia().catch(() => {});
  $("histLista").onclick = (e) => { const b = e.target.closest("[data-open]"); if (b) { const x = document.querySelector(`#lista [data-open="${b.dataset.open}"]`); if (x) x.click(); } };

  /* ---- arranque: esperar a que la app abra su base ---- */
  (async function arrancar() {
    for (let i = 0; i < 100; i++) { try { await fp().allRegs(); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    try {
      const regs = await fp().allRegs();
      await evento("apertura", `${VERSION_PILOTO} · ${regs.length} registro(s) ${corto(regs.map((r) => r.id))}${navigator.onLine ? "" : " · sin red"}`);
      if (!(await getAj("propietario", null))) { const u = await FPSync.usuarioPS().catch(() => null); if (u) await setAj("propietario", u); }
      await vigilar();
    } catch (e) {}
    // defecto encontrado en NG-BD-2: la sync automática sólo se disparaba al pasar de sin red a con red
    setInterval(() => { try { autoSync(); } catch (e) {} }, 60000);
    setTimeout(mostrar, 1500); setInterval(mostrar, 15000);
  })();
  window.addEventListener("online", () => setTimeout(() => { FPSync.reconectarPS().catch(() => {}); autoSync(); }, 2000));
})();
