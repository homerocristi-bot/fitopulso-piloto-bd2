// Prueba E2E local de /medir/ con el adaptador falso y la sonda simulada. Uso: node pruebas/e2e.cjs http://localhost:8099/medir/
const { chromium } = require(process.env.PW || "playwright");
const U = (process.argv[2] || "http://localhost:8099/medir/") + "?prueba";
const ok = []; const fallo = []; const c = (n, v) => (v ? ok : fallo).push(n);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const pg = await ctx.newPage();
  const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
  const E = () => pg.evaluate(() => window.__medir.estado());
  await pg.goto(U); await pg.fill("#eCorreo", "ana.prueba@fitopulso.test"); await pg.fill("#eClave", "x"); await pg.click("button[type=submit]");
  await pg.waitForSelector("#vMed:not([hidden])"); c("asesor entra a Medir", true);
  c("último riego del sensor visible", /hace .*2 h 40 min/.test(await pg.textContent("#riego")));
  // sonda quieta (mismo lugar): guarda una profundidad y NO la siguiente hasta que haya un cambio real
  const quieta = async (k) => { for (let i = 0; i < k; i++) { await pg.evaluate(() => window.__medir.lectura({ hum: 17.7, ce: 0.079, temp: 21.7, hum_raw: 177, ce_raw: 79, temp_raw: 217 })); await pg.waitForTimeout(150); } };
  await quieta(8); await pg.waitForTimeout(3500); await quieta(20); await pg.waitForTimeout(3500);
  c("sonda quieta no guarda la profundidad siguiente: " + (await E()).MED.length, (await E()).MED.length === 1);
  await pg.click("#bSim"); const t0 = Date.now(); let n = 0;
  while ((n = (await E()).MED.length) < 15 && Date.now() - t0 < 240000) await pg.waitForTimeout(1000);
  const s = await E(); c("15 mediciones (5 puntos × 3 profundidades) sin toques: " + n, n === 15);
  const comb = new Set(s.MED.map((m) => m.punto_id + "@" + m.prof)); c("cada punto-profundidad una sola vez", comb.size === 15);
  c("cada medición guarda brutos y minutos desde riego", s.MED.every((m) => Number.isInteger(m.hum_raw) && m.min_riego >= 150 && m.fuente_riego));
  c("agua disponible visible en la tabla", (await pg.textContent("#tb")).includes("% ·"));
  await pg.waitForTimeout(4000); c("recorrido terminado", (await pg.textContent("#code")) === "Listo"); console.log("segundos:", Math.round((Date.now() - t0) / 1000));
  // deshacer: elegir P1 de nuevo, medir y deshacer
  await pg.click("#bMode"); await pg.click("#bList"); await pg.click('#pl button[data-i="0"]');
  await pg.waitForSelector("#bSave:not([hidden])", { timeout: 30000 }); await pg.click("#bSave"); await pg.waitForSelector("#saved.on"); await pg.click("#bUndo");
  c("deshacer = anulación, quedan 15", (await E()).MED.length === 15);
  // regador sin señal
  await pg.click("#bSalir"); await pg.waitForSelector("#vEntrar:not([hidden])");
  await pg.fill("#eCorreo", "rita.prueba@fitopulso.test"); await pg.fill("#eClave", "x"); await pg.click("button[type=submit]"); await pg.waitForSelector("#vReg:not([hidden])");
  await ctx.setOffline(true); await pg.click("#bRegue"); await pg.waitForTimeout(300);
  c("aviso sin señal queda por enviar", (await pg.textContent("#rlist")).includes("por enviar"));
  await ctx.setOffline(false); await pg.waitForTimeout(500); await pg.evaluate(() => window.dispatchEvent(new Event("online"))); await pg.waitForTimeout(800);
  await pg.click("#bRegue"); await pg.click("#bOops"); await pg.waitForTimeout(300); c("me equivoqué = borrado", (await pg.textContent("#rlist")).includes("borrado"));
  await pg.click("#bSalir2"); await pg.fill("#eCorreo", "ana.prueba@fitopulso.test"); await pg.fill("#eClave", "x"); await pg.click("button[type=submit]"); await pg.waitForSelector("#vMed:not([hidden])"); await pg.waitForTimeout(500);
  c("el asesor ve el riego del regador", /hace 0 min[\s\S]*regador/.test(await pg.textContent("#riego")));
  await pg.screenshot({ path: "/tmp/fpt/medir-final.png", fullPage: true });
  c("sin errores de página: " + errs.join(" | "), errs.length === 0);
  for (const x of ok) console.log("OK   ", x); for (const x of fallo) console.log("FALLO", x);
  console.log(`${ok.length}/${ok.length + fallo.length}`); await b.close(); process.exit(fallo.length ? 1 : 0);
})();
