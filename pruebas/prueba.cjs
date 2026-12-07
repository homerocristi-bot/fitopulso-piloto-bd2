// Prueba local de las correcciones 2026.12.07-5 con servidor simulado (node pruebas/mock.mjs; servir una copia de la app con ps/fp-powersync.js = pruebas/fake-ps.js en :8090; node pruebas/prueba.cjs)
const { chromium } = require("playwright"); const assert = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) process.exitCode = 1; };
const URL = "http://localhost:8090/"; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function equipo(b) { const c = await b.newContext({ viewport: { width: 400, height: 850 } }); const p = await c.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message)); await p.goto(URL); await p.waitForFunction(() => window.__fp && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {}); await ready(p); return { c, p }; }
async function ready(p) { for (let i = 0; i < 100; i++) { if (await p.evaluate(async () => { try { await window.__fp.allRegs(); return true; } catch (e) { return false; } })) return; await sleep(100); } }
const regs = (p) => p.evaluate(async () => (await window.__fp.allRegs()).map((r) => ({ id: r.id, rev: r.rev, srv: r.sync?.servidor?.rev || 0, rev_n: r.revisiones.length, revs: r.revisiones.map((x) => x.texto) })));
const eventos = (p) => p.evaluate(() => window.__fp.getAj("eventos", []));
async function entrar(p, u) { await p.fill("#psCorreo", u + ".prueba@fitopulso.test"); await p.fill("#psClave", "x"); await p.click("#psEntrar"); await sleep(1500); }
async function capturar(p, txt) { await p.fill("#texto", txt); await p.click("#guardar"); await p.waitForFunction(() => /Guardado/.test(document.getElementById("msg").textContent), null, { timeout: 10000 }); }
// capa nueva sobre un registro, igual que agregarCapa de app.js (rev + 1)
const capa = (p, id, texto) => p.evaluate(async ([id, texto]) => { await new Promise((res) => { const r = indexedDB.open("fitopulso-piloto-bd2"); r.onsuccess = () => { const d = r.result; const t = d.transaction(["registros"], "readwrite"); const os = t.objectStore("registros"); os.get(id).onsuccess = (e) => { const x = e.target.result; x.revisiones.push({ texto, autor: texto, creado: new Date().toISOString() }); x.rev++; os.put(x); }; t.oncomplete = () => { d.close(); res(); }; }; }); }, [id, texto]);
const sync = (p) => p.evaluate(() => window.__fp.autoSync());
(async () => {
  const b = await chromium.launch();
  // T1: 3 capturas sin red sobreviven a recargar sin red; registro de eventos
  const A = await equipo(b); await entrar(A.p, "ana");
  await A.c.setOffline(true); await A.p.evaluate(() => window.dispatchEvent(new Event("offline")));
  for (const t of ["Sector 1 desbrote pendiente", "Sector 2 riego", "Sector 3 envoltura"]) await capturar(A.p, t);
  await A.p.reload(); await ready(A.p); await sleep(2500);
  let r = await regs(A.p); assert(r.length === 3, "C1: 3 registros tras recargar sin red (" + r.length + ")");
  let ev = await eventos(A.p); assert(ev.some((e) => e.tipo === "apertura" && /3 registro/.test(e.detalle)), "eventos: apertura anota 3 registros");
  assert(ev.some((e) => e.tipo === "alta"), "eventos: altas anotadas");
  // desaparición sin borrado registrado
  await A.p.evaluate(async (id) => { await new Promise((res) => { const q = indexedDB.open("fitopulso-piloto-bd2"); q.onsuccess = () => { const d = q.result; const t = d.transaction(["registros"], "readwrite"); t.objectStore("registros").delete(id); t.oncomplete = () => { d.close(); res(); }; }; }); }, r[2].id);
  await A.p.reload(); await ready(A.p); await sleep(2500);
  ev = await eventos(A.p); assert(ev.some((e) => e.tipo === "DESAPARECIDO" && e.detalle.includes(r[2].id.slice(0, 8))), "eventos: desaparición detectada y anotada");
  await A.c.setOffline(false); await A.p.evaluate(() => window.dispatchEvent(new Event("online"))); await sleep(500);
  await sync(A.p); r = await regs(A.p); assert(r.every((x) => x.srv === x.rev) && r.length === 2, "C2: suben solos al volver la red");
  // T2: bajada automática y conflicto sin pérdida
  const B = await equipo(b); await entrar(B.p, "ana"); await sync(B.p); await sleep(300);
  let rb = await regs(B.p); assert(rb.length === 2, "bajada automática: equipo B recibe 2 registros sin «Recuperar» (" + rb.length + ")");
  const id = r[0].id;
  await A.c.setOffline(true); await capa(A.p, id, "capa A sin red");
  await capa(B.p, id, "capa B"); await sync(B.p);
  await sync(A.p); // A sin red: nada
  await A.c.setOffline(false); await A.p.evaluate(() => window.dispatchEvent(new Event("online"))); await sleep(500);
  await sync(A.p); await sync(B.p); await sync(A.p);
  const ra = (await regs(A.p)).find((x) => x.id === id), rb2 = (await regs(B.p)).find((x) => x.id === id);
  assert(ra.revs.includes("capa A sin red") && ra.revs.includes("capa B"), "C5: equipo A tiene ambas capas: " + ra.revs);
  assert(rb2.revs.includes("capa A sin red") && rb2.revs.includes("capa B"), "C5: equipo B tiene ambas capas: " + rb2.revs);
  // la bajada no pisa una capa local sin subir
  await B.c.setOffline(true); await capa(B.p, id, "capa B2 pendiente"); await B.c.setOffline(false);
  await capa(A.p, id, "capa A2"); await sync(A.p);
  await B.p.evaluate(async () => { const u = await window.__fp.getAj("servidor", ""); }); // nada
  await B.p.click("#srvBajar"); await sleep(800);
  assert((await regs(B.p)).find((x) => x.id === id).revs.includes("capa B2 pendiente"), "«Recuperar» no pisa una capa local sin subir");
  await sync(B.p); await sync(A.p); await sync(B.p);
  assert((await regs(A.p)).find((x) => x.id === id).revs.length === 4 && (await regs(B.p)).find((x) => x.id === id).revs.length === 4, "las 4 capas en ambos equipos");
  // T3: equipo compartido
  await capa(B.p, id, "pendiente de ana");
  await entrar(B.p, "beto"); let m = await B.p.textContent("#psMsg"); // faltaba en la copia publicada
  assert(/No se cambió de usuario/.test(m) && (await regs(B.p)).length === 2, "cambio a otro usuario rechazado si hay pendientes; datos intactos");
  assert(await B.p.evaluate(() => localStorage.getItem("fp-piloto-bd2-auth")) === null, "la sesión del segundo usuario se cierra");
  await entrar(B.p, "ana"); await sync(B.p); assert((await regs(B.p)).every((x) => x.srv === x.rev), "ana vuelve y sube lo pendiente");
  await entrar(B.p, "beto"); await B.p.waitForLoadState(); await sleep(2500); await ready(B.p);
  assert((await regs(B.p)).length === 0, "cambio a beto sin pendientes: datos de ana borrados de este equipo");
  await sleep(16000); assert(await B.p.evaluate(() => window.__fp.getAj("servidor", "")) === "powersync:org-b" && !/revocado/.test(await B.p.textContent("#psMsg")), "beto pasa a su organización (org-b) sin aviso de revocación");
  ev = await eventos(B.p); assert(ev.some((e) => e.tipo === "borrado" && /cambio de usuario/.test(e.detalle)) && !ev.some((e) => e.tipo === "DESAPARECIDO"), "borrado anotado (no cuenta como desaparición)");
  // T4: revocación
  const C = await equipo(b); await entrar(C.p, "tito"); await sync(C.p); await sleep(300);
  assert((await regs(C.p)).length === 2, "tito (lector) baja 2 registros");
  await capa(C.p, id, "capa tito"); await sync(C.p);
  assert((await regs(C.p)).find((x) => x.id === id).srv < (await regs(C.p)).find((x) => x.id === id).rev, "capa de tito rechazada (sigue pendiente)");
  await fetch("http://localhost:8091/revocar?u=tito"); await sleep(17000);
  r = await regs(C.p); assert(r.length === 1 && r[0].id === id, "revocación: borradas las copias ya subidas, conservado el pendiente (" + r.length + ")");
  m = await C.p.textContent("#psMsg"); assert(/revocado/.test(m), "aviso de revocación visible");
  await C.p.click("#psDiag"); await sleep(500); const d = JSON.parse(await C.p.textContent("#psDiagOut"));
  assert(d.version === "piloto 2026.12.07-7" && d.propietario && "app_lista_ms" in d && "listo_desde_entrar_ms" in d && Array.isArray(d.eventos), "diagnóstico con versión, propietario, tiempos y eventos");
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
