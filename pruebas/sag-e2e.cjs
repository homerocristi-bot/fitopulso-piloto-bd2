// Prueba de punta a punta del flujo SAG con servidor simulado (mismo montaje que prueba.cjs: node pruebas/mock.mjs; copia de la app con ps/fp-powersync.js = pruebas/fake-ps.js en :8090).
const { chromium } = require("playwright"); let n = 0, f = 0; const ok = (c, m) => { n++; if (!c) f++; console.log((c ? "✓ " : "✗ ") + m); };
const URL = "http://localhost:8090/"; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ready(p) { for (let i = 0; i < 100; i++) { if (await p.evaluate(async () => { try { await window.__fp.allRegs(); return !!window.__sag; } catch (e) { return false; } })) return; await sleep(100); } }
async function equipo(b) { const c = await b.newContext({ viewport: { width: 400, height: 850 }, acceptDownloads: true, locale: "es-CL", timezoneId: "America/Santiago" }); const p = await c.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto(URL); await ready(p); return { c, p }; }
async function entrar(p, u) { await p.fill("#psCorreo", u + ".prueba@fitopulso.test"); await p.fill("#psClave", "x"); await p.click("#psEntrar"); await sleep(1500); }
async function visita(p, sector, txt) { await p.click(`#sectores [data-s="${sector}"]`).catch(() => {}); await p.fill("#texto", txt); await p.click("#guardar"); await p.waitForFunction(() => /Guardado/.test(document.getElementById("msg").textContent), null, { timeout: 10000 }); await p.evaluate(() => window.__sag.pintar(true)); }
const sync = (p) => p.evaluate(() => window.__fp.autoSync());
(async () => {
  const b = await chromium.launch(); const A = await equipo(b); await entrar(A.p, "ana");
  await visita(A.p, "s1", "Sector 1: harta polilla del tomate en las hojas nuevas, alta presión. No hay oídio. Hay que desbrotar y bajar plantas.");
  let t = await A.p.textContent("#sagLista");
  ok(/Polilla del tomate/.test(t) && !/Oídio/.test(t) && /0\/3/.test(t), "la visita aparece con la plaga detectada (sin el oídio negado)");
  await A.p.click('[data-sag="revisar"]'); await sleep(400);
  const prod1 = await A.p.$eval('#sgItems [data-f="uso"]', (s) => s.selectedOptions[0].textContent);
  ok(/Coragen|Proclaim|Nemesis/.test(prod1), "propone un producto con reingreso validado: " + prod1);
  ok(await A.p.$eval("#sgAprobar", (x) => x.disabled), "no se puede aprobar sin nombre del asesor");
  await A.p.fill("#sgAsesor", "Asesor Prueba");  await A.p.dispatchEvent("#sgAsesor", "input");
  // dosis fuera de etiqueta bloquea
  const dosisOk = await A.p.inputValue('#sgItems [data-f="dosis"]');
  await A.p.fill('#sgItems [data-f="dosis"]', "9999"); await A.p.dispatchEvent('#sgItems [data-f="dosis"]', "input");
  ok(/fuera de etiqueta/.test(await A.p.textContent("#sgVal")) && await A.p.$eval("#sgAprobar", (x) => x.disabled), "dosis fuera de etiqueta bloquea la aprobación");
  await A.p.fill('#sgItems [data-f="dosis"]', dosisOk); await A.p.dispatchEvent('#sgItems [data-f="dosis"]', "input");
  ok(/carencia/.test(await A.p.textContent("#sgLim")), "muestra carencia y reingreso de la mezcla: " + (await A.p.textContent("#sgLim")).trim());
  await A.p.click("#sgAprobar"); await sleep(500);
  ok(/Receta aprobada/.test(await A.p.textContent("#sgMsg")) && /WhatsApp/.test(await A.p.textContent("#sgMsg")), "receta aprobada con texto para WhatsApp");
  await A.p.click("#sgCerrar"); await sleep(300);
  ok(/2\/3/.test(await A.p.textContent("#sagLista")), "estado 2/3: falta registrar la aplicación");
  // aplicador
  await A.p.click('[data-sag="aplicar"]'); await sleep(300);
  ok(await A.p.$eval("#eGuardar", (x) => x.disabled) && /lote/.test(await A.p.textContent("#eVal")), "sin aplicador ni lote no se guarda");
  await A.p.fill("#eNom", "Juan Aplicador"); await A.p.fill("#eEqId", "bomba 2"); await A.p.fill("#eCal", "2026-11-30"); await A.p.fill("#eVto", "4");
  await A.p.fill("#eIni", "2026-12-07T09:00"); await A.p.fill("#eFin", "2026-12-07T10:30");
  await A.p.fill('#eItems [data-f="lote"]', "L-2026-0042"); await A.p.dispatchEvent("#eNom", "input");
  ok(!(await A.p.$eval("#eGuardar", (x) => x.disabled)), "con los datos completos se puede guardar");
  await A.p.click("#eGuardar"); await sleep(500);
  const msg = await A.p.textContent("#eMsg"); ok(/volver a entrar/.test(msg) && /cosechar desde/.test(msg), "muestra reingreso y cosecha: " + msg.replace(/\s+/g, " ").trim());
  await A.p.click("#sgCerrar"); await sleep(300);
  t = await A.p.textContent("#sagLibro"); ok(/L-2026-0042/.test(t) && /Juan Aplicador/.test(t) && /✓/.test(t) && /todas las huellas coinciden/.test(t), "el libro SAG tiene la fila con lote, aplicador y huella verificada");
  const fila = await A.p.$$eval("#sagLibro tbody tr:first-child td", (tds) => tds.map((x) => x.textContent));
  ok(fila.slice(1, 12).every((x) => x.trim()), "los 10 campos de la Res. 7.093 tienen valor: " + JSON.stringify(fila.slice(1, 12)));
  ok(/^07-12-2026 1[0-9]:30$|^0[78]-12-2026 \d\d:30$/.test(fila[11]), "reingreso = término 10:30 + horas de etiqueta: " + fila[11]);
  const [dl] = await Promise.all([A.p.waitForEvent("download"), A.p.click("#sagCsv")]); const csv = require("fs").readFileSync(await dl.path(), "utf8");
  ok(csv.charCodeAt(0) === 0xfeff && /N° autorización SAG/.test(csv) && /L-2026-0042/.test(csv), "planilla CSV descargada con encabezados y la fila");
  // segunda visita mismo sector: rota modo de acción
  await visita(A.p, "s1", "Sector 1, sigue la polilla del tomate en hojas.");
  await A.p.click('[data-sag="revisar"]'); await sleep(400);
  const prod2 = await A.p.$eval('#sgItems [data-f="uso"]', (s) => s.selectedOptions[0].textContent);
  const moa = (x) => x.split("·").pop().trim();
  ok(moa(prod2) !== moa(prod1) && /rota modo de acción/.test(await A.p.textContent("#sgItems")), "segunda visita rota modo de acción: " + prod1 + " → " + prod2);
  await A.p.click("#sgCerrar");
  // sincroniza y otro equipo ve el mismo libro
  await sync(A.p); await sleep(500); await sync(A.p);
  const B = await equipo(b); await entrar(B.p, "ana"); await sync(B.p); await sleep(800); await B.p.evaluate(() => window.__sag.pintar(true)); await sleep(500);
  const tb = await B.p.textContent("#sagLibro"); ok(/L-2026-0042/.test(tb) && /todas las huellas coinciden/.test(tb), "otro equipo de la organización recibe la aplicación y verifica su huella");
  ok(/1\/3/.test(await B.p.textContent("#sagLista")) && /3\/3/.test(await B.p.textContent("#sagLista")), "otro equipo ve ambas visitas con su etapa (3/3 y 1/3)");
  // sin conexión: aprobar y registrar sigue funcionando
  await A.c.setOffline(true); await A.p.evaluate(() => window.dispatchEvent(new Event("offline")));
  await A.p.click('[data-sag="revisar"]'); await sleep(300); await A.p.fill("#sgAsesor", "Asesor Prueba"); await A.p.dispatchEvent("#sgAsesor", "input");
  const rein = await A.p.$('#sgItems [data-f="rein"]'); if (rein) { await rein.fill("12"); await A.p.dispatchEvent('#sgItems [data-f="rein"]', "input"); }
  await A.p.click("#sgAprobar"); await sleep(400); ok(/Receta aprobada/.test(await A.p.textContent("#sgMsg")), "sin señal: la receta se aprueba y queda en el teléfono" + (rein ? " (reingreso escrito desde la etiqueta)" : ""));
  await A.p.screenshot({ path: "/tmp/sag-aprobar.png", fullPage: true });
  await A.p.click("#sgCerrar"); await A.p.evaluate(() => document.getElementById("secSag").scrollIntoView()); await A.p.screenshot({ path: "/tmp/sag-lista.png" });
  console.log(`\n${n - f}/${n} correctas`); await b.close(); if (f) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
