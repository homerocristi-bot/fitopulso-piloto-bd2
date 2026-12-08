// Recorre todas las pantallas de la maqueta por perfil, sin errores, y la abre sin señal (servir la copia en :8090).
const { chromium } = require("playwright"); let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) f++; console.log((c ? "✓ " : "✗ ") + m); };
const URL = "http://localhost:8090/maqueta/"; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 400, height: 860 } }); const p = await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
  const perfiles = await p.$$eval("[data-perfil]", (bs) => bs.map((x) => x.dataset.perfil)); ok(perfiles.length === 8, "8 perfiles para elegir");
  let pantallas = 0;
  for (const per of perfiles) {
    await p.click(`[data-perfil="${per}"]`);
    const tabs = await p.$$eval("#tabs [data-ir]", (bs) => bs.map((x) => x.dataset.ir));
    for (const t of tabs) { await p.click(`#tabs [data-ir="${t}"]`); const txt = await p.textContent("#main"); if (txt.trim().length < 20) ok(false, per + "/" + t + " vacía"); pantallas++; await p.screenshot({ path: `/tmp/maq-${per}-${t}.png` }); }
    await p.click("#quien");
  }
  ok(errs.length === 0, `recorridas ${pantallas} pantallas sin errores ${errs.join(";")}`);
  await p.click('[data-perfil="asesor"]'); await p.click('#tabs [data-ir="asesor_recorrido"]');
  await p.click('[data-cap="dictado"]'); ok(/¿Hay oídio/.test(await p.textContent("#main")), "dictado con «ausencia de oídio» pregunta en vez de recomendar");
  await p.click('[data-duda="no"]'); ok(/Confirmaste: no hay oídio/.test(await p.textContent("#main")), "la respuesta queda registrada");
  await p.click('[data-ir="asesor_fin"]'); ok(/Elige tú/.test(await p.textContent("#main")) && (await p.$$("[data-opcion]")).length === 3, "terminar recorrido muestra historia y 3 opciones");
  await p.screenshot({ path: "/tmp/maq-fin.png", fullPage: true });
  await p.click("#quien"); await p.click('[data-perfil="productor"]'); await p.click('#tabs [data-ir="productor_cuenta"]'); ok(/Saldo/.test(await p.textContent("#main")), "productor autorizado ve su cuenta");
  await p.click("#quien"); await p.click('[data-perfil="finanzas"]'); await p.click('#tabs [data-ir="permisos"]'); await p.uncheck('[data-perm="productorCuenta"]');
  await p.click("#quien"); await p.click('[data-perfil="productor"]'); await p.click('#tabs [data-ir="productor_cuenta"]'); ok(/Sin acceso/.test(await p.textContent("#main")), "al quitar el permiso, el productor ya no ve montos");
  await p.click("#quien"); await p.click('[data-perfil="trabajador"]'); ok(!/\$/.test(await p.textContent("#main")), "el trabajador no ve montos");
  await p.click("#redBtn"); await p.click('[data-hecho="t1"]'); ok(/1 cambio/.test(await p.textContent("header")), "sin señal: el cambio queda guardado en el teléfono");
  await c.setOffline(true); await p.reload(); await sleep(500); ok(/FitoPulso NG/.test(await p.textContent("header")), "la maqueta abre sin señal (guardada en el teléfono)");
  await c.setOffline(false); console.log(`\n${n - f}/${n} correctas`); await b.close(); if (f) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
