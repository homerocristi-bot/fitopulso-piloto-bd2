/* Piloto BD-2: inicio de sesión de prueba y reintento periódico de la sincronización automática.
   Archivo propio de la copia de prueba; la app publicada no lo tiene. */
(function () {
  const $ = (id) => document.getElementById(id);
  const msg = (h) => { $("psMsg").innerHTML = h; };
  let sinConexion = 0;
  $("psDiag").onclick = async () => {
    const o = $("psDiagOut"); o.hidden = false; o.textContent = "Leyendo estado…";
    try { const e = await FPSync.estadoPS(); o.textContent = JSON.stringify({ version: "piloto 2026.12.07-3", enLinea: navigator.onLine, servidor: await getAj("servidor", ""), ...e }, null, 1); }
    catch (err) { o.textContent = "error: " + (err.message || err); }
  };
  async function mostrar() {
    try { const e = await FPSync.estadoPS(); msg(e.abierto ? `Sesión iniciada · PowerSync ${e.conectado ? "<span class=ok>conectado</span>" : "sin conexión"} · ${e.registros ?? 0} registro(s) en el servidor visibles · cola ${e.cola ?? 0}${e.error ? " · <span class=err>" + esc(e.error) + "</span>" : ""}` : "Sin sesión: entra con un usuario de prueba.");
      sinConexion = e.abierto && !e.conectado && navigator.onLine ? sinConexion + 1 : 0;
      if (sinConexion === 2 || sinConexion === 6) FPSync.reconectarPS().catch(() => {}); }
    catch (e) { msg("Sin sesión: entra con un usuario de prueba."); }
  }
  $("psEntrar").onclick = async () => {
    msg("Entrando…");
    try {
      await FPSync.entrar($("psCorreo").value.trim(), $("psClave").value);
      $("psClave").value = "";
      if (!(await getAj("servidor", ""))) await setAj("servidor", $("srvUrl").value.trim() || "powersync:org-a"); // se guarda en la base local, no sólo en el campo
      $("srvUrl").value = await getAj("servidor", "");
      msg('<span class="ok">Sesión iniciada.</span> Sincronizando…'); autoSync(); setTimeout(mostrar, 3000);
    } catch (e) { msg('<span class="err">No se pudo entrar: ' + esc(e.message || e) + "</span>"); }
  };
  // defecto encontrado en NG-BD-2: la sync automática sólo se disparaba al pasar de sin red a con red
  setInterval(() => { try { autoSync(); } catch (e) {} }, 60000);
  setTimeout(mostrar, 1500); setInterval(mostrar, 15000);
  window.addEventListener("online", () => setTimeout(() => { FPSync.reconectarPS().catch(() => {}); autoSync(); }, 2000));
})();
