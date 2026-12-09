// Prueba E2E del modo terreno (NG-FP-7). Uso: node pruebas/e2e-terreno.cjs http://localhost:8099/medir/ [dir_salida]
const { chromium } = require(process.env.PW || "playwright"); const fs = require("fs"); const path = require("path");
const U = (process.argv[2] || "http://localhost:8099/medir/"); const OUT = process.argv[3] || "/tmp/fpt"; fs.mkdirSync(OUT, { recursive: true });
const FICHA = path.join(__dirname, "ficha_sintetica.json");
const ok = [], fallo = []; const c = (n, v) => (v ? ok : fallo).push(n);
(async () => {
  const b = await chromium.launch();
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: -33.1, longitude: -71.2, accuracy: 4 }, permissions: ["geolocation"], acceptDownloads: true });
    const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(e.message)); return { ctx, pg, errs }; };
  const { ctx, pg, errs } = await mk(); const E = () => pg.evaluate(() => window.__medir.estado());
  await pg.goto(U + "?terreno"); await pg.waitForSelector("#vTerr:not([hidden])"); c("abre en modo terreno sin pedir clave", true);
  c("banda dice datos reales solo en el teléfono", (await pg.textContent("#banda")).includes("solo en este teléfono"));
  await pg.click("#tEntrar"); await pg.waitForTimeout(200); c("sin ficha no deja empezar", (await pg.textContent("#tMsg")).includes("ficha"));
  await pg.setInputFiles("#tFicha", FICHA); await pg.waitForFunction(() => document.querySelector("#tFichaTxt").textContent.includes("2 sectores"));
  await pg.fill("#tNombre", "Responsable Prueba"); await pg.click("#tEntrar"); await pg.waitForSelector("#vMed:not([hidden])");
  c("sector oficial seleccionado (S.1)", (await pg.$eval("#selSec", (s) => s.selectedOptions[0].textContent)) === "Sector S.1");
  c("sector sin puntos lo dice", (await pg.textContent("#code")) === "Sin puntos");
  c("la sonda simulada no aparece con datos reales", await pg.$eval("#bSim", (x) => x.hidden));
  // riego anotado 2 h antes
  await pg.click("#bRiego"); await pg.evaluate(() => { const d = new Date(Date.now() - 120 * 60000 - new Date().getTimezoneOffset() * 60000); document.querySelector("#rCuando").value = d.toISOString().slice(0, 16); });
  await pg.selectOption("#rQuien", "regador"); await pg.click("#rOk"); await pg.waitForTimeout(300); c("riego anotado se muestra", /hace .*2 h/.test(await pg.textContent("#riego")));
  // dos puntos fijos
  for (const [cod, ref] of [["S1-P1", "poste cabecera norte"], ["S1-P2", ""]]) {
    await pg.click("#bNew"); await pg.waitForFunction(() => /GPS listo|Sin GPS/.test(document.querySelector("#nGps").textContent), null, { timeout: 20000 });
    c(`etiqueta sugerida ${cod}`, (await pg.inputValue("#nCod")) === cod); await pg.fill("#nRef", ref); await pg.click("#nOk"); await pg.waitForTimeout(300); }
  c("duplicar etiqueta se rechaza", await (async () => { await pg.click("#bNew"); await pg.waitForFunction(() => /GPS listo|Sin GPS/.test(document.querySelector("#nGps").textContent)); await pg.fill("#nCod", "S1-P1"); await pg.click("#nOk"); await pg.waitForTimeout(200); const t = await pg.textContent("#nGps"); await pg.evaluate(() => document.querySelector("#shNuevo").classList.remove("on")); return t.includes("Ya existe"); })());
  await pg.click("#bList"); await pg.click('#pl button[data-i="0"]');
  c("punto muestra referencia física y GPS", (await pg.textContent("#where")).includes("poste cabecera norte · GPS ±4 m"));
  // medir 2 puntos × 3 profundidades con lecturas de la sonda (trama real)
  const feed = async (h, ce, t, n = 7) => { for (let i = 0; i < n; i++) { await pg.evaluate(([h, ce, t]) => window.__medir.lectura({ hum_raw: h, ce_raw: ce, temp_raw: t, hum: h / 10, ce: ce / 1000, temp: t / 10 }), [h, ce, t]); await pg.waitForTimeout(60); } };
  const vals = [[311, 1820, 201], [335, 1900, 192], [362, 2010, 185], [298, 1700, 203], [321, 1810, 195], [350, 1950, 188]];
  for (const [i, v] of vals.entries()) { await feed(...v); await pg.waitForSelector("#saved.on"); await pg.waitForTimeout(3300); if (i === 2) await pg.waitForTimeout(300); }
  await pg.waitForTimeout(500); let s = await E();
  c("6 mediciones (2 puntos × 10/20/30)", s.MED.length === 6 && new Set(s.MED.map((m) => m.punto_id + m.prof)).size === 6);
  c("cada medición conoce el riego (≈120 min)", s.MED.every((m) => m.min_riego >= 119 && m.min_riego <= 140));
  c("sin agua disponible: no hay calibración de campo", await pg.$eval("#ad", (x) => x.hidden));
  // persistencia: recargar sin red
  await ctx.setOffline(true); await pg.reload(); await pg.waitForSelector("#vMed:not([hidden])", { timeout: 15000 }); s = await E();
  c("sin conexión: la app abre y conserva las 6 mediciones", s.MED.length === 6);
  c("contador avisa registros sin respaldar", (await pg.textContent("#sync")).includes("sin respaldar"));
  await ctx.setOffline(false);
  // respaldo
  await pg.click("#bResp"); const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click("#bRespOk")]);
  const f = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(f); const P = JSON.parse(fs.readFileSync(f, "utf8"));
  c("respaldo con formato fitopulso_ng_paquete_v1: " + path.basename(f), P.formato === "fitopulso_ng_paquete_v1");
  const med = P.hechos.filter((h) => h.tipo === "medicion_suelo");
  c("mediciones originales con brutos, unidades, instrumento, calibración, responsable y hora", med.length === 6 && med.every((h) => Number.isInteger(h.datos.hum_raw) && h.datos.unidades && h.datos.calibracion && h.datos.instrumento && h.autor === "Responsable Prueba" && h.hecho_en && h.naturaleza === "original"));
  c("valores brutos idénticos a la trama de la sonda", JSON.stringify(med.sort((a, b) => (a.hecho_en < b.hecho_en ? -1 : 1)).map((h) => [h.datos.hum_raw, h.datos.ce_raw, h.datos.temp_raw])) === JSON.stringify(vals));
  const pts = P.lugares.filter((l) => l.nivel === "punto"); const alta = P.hechos.filter((h) => h.datos?.evento === "alta_punto");
  c("puntos con id permanente, etiqueta y sector oficial", pts.length === 2 && pts.every((p) => /^pt_[0-9a-f-]{36}$/.test(p.id) && p.padre === "sec_00000000-0000-4000-8000-000000000s01"));
  c("alta de punto guarda GPS y precisión (complementario)", alta.length === 2 && alta.every((h) => h.datos.precision_m === 4 && h.datos.gps === "complementario"));
  c("mediciones vinculadas al riego y al instrumento", med.every((h) => P.vinculos.some((v) => v.de === h.id && v.relacion === "informado_por") && P.vinculos.some((v) => v.de === h.id && v.relacion === "usa")));
  await pg.evaluate(() => (document.querySelector("#verTxt").textContent = "")); await pg.setInputFiles("#bVer", f); await pg.waitForFunction(() => document.querySelector("#verTxt").textContent.length > 5);
  { const t = await pg.textContent("#verTxt"); c("verificar el respaldo: íntegro e idéntico · " + t, t.includes("idéntico al teléfono")); }
  const alt = JSON.parse(JSON.stringify(P)); alt.hechos.find((h) => h.tipo === "medicion_suelo").datos.hum_raw += 1; const fa = path.join(OUT, "alterado.json"); fs.writeFileSync(fa, JSON.stringify(alt));
  await pg.setInputFiles("#bVer", fa); await pg.waitForTimeout(400); c("un respaldo alterado se detecta", (await pg.textContent("#verTxt")).includes("problemas"));
  // corrección sin borrar: nota y anulación de la última medición (modo 1 toque → deshacer)
  await pg.click("#bMode"); await pg.click("#bList"); await pg.click('#pl button[data-i="1"]');
  // otro teléfono: recuperar
  const o = await mk(); await o.pg.goto(U + "?terreno"); await o.pg.waitForSelector("#vTerr:not([hidden])");
  await o.pg.setInputFiles("#tRest0", f); await o.pg.waitForSelector("#vMed:not([hidden])", { timeout: 15000 }); await o.pg.waitForTimeout(500);
  const so = await o.pg.evaluate(() => window.__medir.estado()); c("otro teléfono recupera las 6 mediciones del respaldo", so.MED.length === 6);
  const [dl2] = await Promise.all([o.pg.waitForEvent("download"), (async () => { await o.pg.click("#bResp"); await o.pg.click("#bRespOk"); })()]);
  const f2 = path.join(OUT, "recuperado.json"); await dl2.saveAs(f2); const P2 = JSON.parse(fs.readFileSync(f2, "utf8"));
  c("lo recuperado es idéntico registro a registro (mismo SHA-256 de contenido)", P2.sha256_contenido === P.sha256_contenido);
  // prueba en casa (?prueba): base aparte, no toca los datos reales
  const q = await mk(); await q.pg.goto(U + "?terreno&prueba"); await q.pg.waitForSelector("#vTerr:not([hidden])");
  c("?prueba abre una base aparte (vacía) y lo dice en la banda", (await q.pg.textContent("#banda")).includes("PRUEBA"));
  await q.pg.setInputFiles("#tFicha", FICHA); await q.pg.waitForTimeout(500); await q.pg.fill("#tNombre", "Prueba Casa"); await q.pg.click("#tEntrar"); await q.pg.waitForSelector("#vMed:not([hidden])");
  c("en prueba aparece la sonda simulada", !(await q.pg.$eval("#bSim", (x) => x.hidden)));
  await q.pg.goto(U + "?terreno"); await q.pg.waitForSelector("#vTerr:not([hidden])"); c("la base real sigue sin ficha tras la prueba", true);
  await pg.screenshot({ path: path.join(OUT, "terreno.png"), fullPage: true });
  c("sin errores de página: " + errs.concat(o.errs).join(" | "), errs.length + o.errs.length === 0);
  for (const x of ok) console.log("OK   ", x); for (const x of fallo) console.log("FALLO", x);
  console.log(`${ok.length}/${ok.length + fallo.length}`); console.log("PAQUETE", f); await b.close(); process.exit(fallo.length ? 1 : 0);
})();
