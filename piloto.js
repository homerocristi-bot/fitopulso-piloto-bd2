/* Piloto BD-2: inicio de sesión de prueba y reintento periódico de la sincronización automática.
   Archivo propio de la copia de prueba; la app publicada no lo tiene. */
(function () {
  const $ = (id) => document.getElementById(id);
  const msg = (h) => { $("psMsg").innerHTML = h; };
  async function mostrar() {
    try { const e = await FPSync.estadoPS(); msg(e.abierto ? `Sesión iniciada · PowerSync ${e.conectado ? "<span class=ok>conectado</span>" : "sin conexión"} · ${e.registros ?? 0} registro(s) en el servidor visibles · cola ${e.cola ?? 0}` : "Sin sesión: entra con un usuario de prueba."); }
    catch (e) { msg("Sin sesión: entra con un usuario de prueba."); }
  }
  $("psEntrar").onclick = async () => {
    msg("Entrando…");
    try {
      await FPSync.entrar($("psCorreo").value.trim(), $("psClave").value);
      $("psClave").value = "";
      if (!$("srvUrl").value) { $("srvUrl").value = "powersync:org-a"; await setAj("servidor", "powersync:org-a"); }
      msg('<span class="ok">Sesión iniciada.</span> Sincronizando…'); autoSync(); setTimeout(mostrar, 3000);
    } catch (e) { msg('<span class="err">No se pudo entrar: ' + esc(e.message || e) + "</span>"); }
  };
  // defecto encontrado en NG-BD-2: la sync automática sólo se disparaba al pasar de sin red a con red
  setInterval(() => { try { autoSync(); } catch (e) {} }, 60000);
  setTimeout(mostrar, 1500); setInterval(mostrar, 15000);
})();
