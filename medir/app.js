/* FitoPulso · Medir por puntos y Regué (piloto NG-FP-5, datos sintéticos). */
import * as BLE from "./ble.js";
const VERSION = "medir 2026.12.08-1";
const PRUEBA = new URLSearchParams(location.search).has("prueba");
const A = await import(PRUEBA ? "./pruebas/fake-medir.js" : "./ps/fp-medir.js");
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (v, d) => (v == null ? "—" : Number(v).toFixed(d).replace(".", ","));
const hhmm = (iso) => new Date(iso).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const hm = (min) => (min == null ? "sin dato" : (min >= 60 ? Math.floor(min / 60) + " h " : "") + (min % 60) + " min");
const DEP = [10, 20, 30];
const pref = (k, d) => { try { const v = localStorage.getItem("fp-medir-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem("fp-medir-" + k, JSON.stringify(v)); } catch (e) {} };
$("ver").textContent = VERSION + (PRUEBA ? " · modo prueba" : "");
if ("serviceWorker" in navigator && !PRUEBA) navigator.serviceWorker.register("sw.js").catch(() => {});

let ORG = null, ROL = null, SECTOR = pref("sector", null);
let PTS = [], CAL = [], MED = [], RIEGO = null;
let refGuardada = null, cur = -1, dep = 0, how = "ruta", buf = [], esperarCambio = false, ultima = null, saving = null, undoT = null, inst = null, auto = pref("auto", true);

function vista(v) { for (const id of ["vEntrar", "vMed", "vReg"]) $(id).hidden = id !== v; }
async function inicio() {
  let s = null; try { s = await A.sesion(); } catch (e) {}
  if (!s) { vista("vEntrar"); return; }
  $("st").textContent = "Cargando datos…";
  let m = await A.membresia(); if (!m) { await A.esperarDatos(15000); m = await A.membresia(); }
  $("st").textContent = "";
  if (!m) { vista("vEntrar"); $("eMsg").textContent = "Este usuario no tiene organización (o falta la primera conexión)."; return; }
  ORG = m.org_id; ROL = m.rol;
  await A.cambios(() => cargar());
  if (ROL === "regador") { vista("vReg"); if (!SECTOR) SECTOR = "S4"; $("regSub").textContent = `Sector ${SECTOR} · ${ORG}`; }
  else vista("vMed");
  await cargar(); setInterval(pintarSync, 4000); setInterval(pintarRiego, 30000);
}
$("fEntrar").onsubmit = async (e) => {
  e.preventDefault(); $("eMsg").textContent = "Entrando…";
  try { await A.entrar($("eCorreo").value.trim(), $("eClave").value); $("eClave").value = ""; $("eMsg").textContent = ""; await inicio(); }
  catch (err) { $("eMsg").innerHTML = '<span class="err">No se pudo entrar: ' + esc(err.message || err) + "</span>"; }
};
for (const b of ["bSalir", "bSalir2"]) $(b).onclick = async (e) => { e.preventDefault(); if (inst) inst.cerrar(); await A.salir(); location.reload(); };

const hoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
async function cargar() {
  if (ROL === "regador") return pintarRegador();
  [PTS, CAL, MED] = await Promise.all([A.puntos(ORG), A.calibraciones(ORG), A.mediciones(ORG, hoy())]);
  const sectores = [...new Set(PTS.map((p) => p.sector))];
  if (!SECTOR || !sectores.includes(SECTOR)) SECTOR = sectores[0] || "S4";
  RIEGO = await A.ultimoRiego(ORG, SECTOR);
  PTS = PTS.filter((p) => p.sector === SECTOR);
  $("titSec").textContent = "Sector " + SECTOR; $("sub").textContent = `${ORG} · ${PTS.filter((p) => !p.libre).length} puntos fijos`;
  if (cur < 0 || !PTS[cur]) { const i = siguiente(); if (i >= 0) mostrar(i, "Sugerido: siguiente en el recorrido", "ruta"); else fin(); }
  else pintarDep();
  pintarRiego(); pintarTabla();
}
const hechas = (id) => DEP.filter((d) => MED.some((m) => m.punto_id === id && m.prof === d));
const completo = (id) => hechas(id).length === 3;
function siguiente() { return PTS.findIndex((p) => !p.libre && !completo(p.id)); }
function mostrar(i, por, como) {
  if (saving) { $("saved").classList.remove("on"); saving = null; }
  cur = i; how = como; buf = []; esperarCambio = false; const p = PTS[i];
  const h = hechas(p.id); dep = Math.max(0, DEP.findIndex((d) => !h.includes(d)));
  $("code").textContent = p.codigo; $("where").textContent = p.libre ? "Medición libre · posición del GPS" : `Nave ${p.nave} · línea ${p.linea} · poste ${p.poste}`;
  $("why").textContent = por; pintarDep(); limpiarLectura();
}
function fin() { cur = -1; $("code").textContent = "Listo"; $("where").textContent = "Todos los puntos del sector medidos hoy"; $("why").textContent = "Puede elegir otro punto o crear uno libre"; $("dep").innerHTML = ""; limpiarLectura(); $("st").textContent = "Recorrido completo"; $("cal").textContent = ""; $("adl").textContent = "Agua disponible"; }
function pintarDep() { const p = PTS[cur]; if (!p) return; const h = hechas(p.id); $("dep").innerHTML = "Profundidad " + DEP.map((d, i) => `<span class="${i === dep ? "on" : h.includes(d) ? "ok" : ""}">${d} cm</span>`).join(""); }
function limpiarLectura() { for (const k of ["ce", "hu", "te"]) $(k).textContent = "—"; $("bar").style.width = "0"; $("bSave").hidden = true; pintarAgua(null); if (cur >= 0) $("st").textContent = inst ? `Clave la sonda a ${DEP[dep]} cm` : "Conecte FitoPocket para medir"; }

/* ---- agua disponible: 100 % = capacidad de campo, 0 % = umbral de riego (calibración por punto y profundidad) ---- */
function calib(pid, prof) { const c = CAL.filter((x) => x.punto_id === pid && x.prof === prof); return c[c.length - 1] || null; }
function agua(h, c) {
  if (!c) return null; const v = Math.round((100 * (h - c.ur)) / (c.cc - c.ur));
  if (h >= c.cc + (c.sat - c.cc) / 2) return { v, cls: "z", txt: "Exceso de agua" };
  if (v >= 40) return { v, cls: "v", txt: "Bien" }; if (v >= 10) return { v, cls: "a", txt: "Regar pronto" }; return { v, cls: "r", txt: "Estrés: regar ya" };
}
function pintarAgua(h) {
  const p = PTS[cur]; const c = p ? calib(p.id, DEP[dep]) : null; const e = $("ad"); e.className = "ad";
  const a = h == null ? null : agua(h, c); const pct = a ? Math.max(0, Math.min(100, a.v)) : null;
  $("adv").textContent = a ? pct + " %" : "—"; $("adl").textContent = "Agua disponible" + (a ? " · " + a.txt : c ? "" : " · sin calibrar"); if (a) e.classList.add(a.cls);
  $("adi").style.left = pct == null ? "0" : `calc(${pct}% - 2px)`;
  $("cal").textContent = c ? `Escala a ${DEP[dep]} cm (${c.origen === "sintetica" ? "calibración sintética" : "calibrada en terreno"}): 100 % = capacidad de campo ${fmt(c.cc, 0)} % vol., 0 % = umbral de riego ${fmt(c.ur, 0)} % vol.` : "Este punto aún no está calibrado a esta profundidad: se guarda solo la humedad de la sonda.";
}
/* ---- último riego ---- */
const minRiego = () => (RIEGO ? Math.max(0, Math.round((Date.now() - new Date(RIEGO.ts)) / 60000)) : null);
const fuente = (r) => (r.origen === "app Regué" ? "el regador, con Regué" : r.origen);
function pintarRiego() { const e = $("riego"); e.classList.toggle("no", !RIEGO); e.innerHTML = RIEGO ? `Último riego: hace <b>${esc(hm(minRiego()))}</b><small>Registrado por ${esc(fuente(RIEGO))} a las ${esc(hhmm(RIEGO.ts))}</small>` : "Último riego: <b>sin dato</b><small>Nadie lo registró hoy. Las mediciones quedan marcadas «sin contexto de riego».</small>"; }
function pintarTabla() {
  const filas = MED.filter((m) => PTS.some((p) => p.id === m.punto_id)).slice().reverse();
  $("tb").innerHTML = filas.map((m) => { const p = PTS.find((x) => x.id === m.punto_id); const a = agua(m.hum, calib(m.punto_id, m.prof));
    return `<tr><td data-l="Hora">${esc(hhmm(m.medido_en))}</td><td data-l="Punto"><b>${esc(p?.codigo)}</b></td><td data-l="Prof.">${m.prof} cm</td><td data-l="Agua disp.">${a ? Math.max(0, Math.min(100, a.v)) + " % · " + esc(a.txt) : "—"}</td><td data-l="CE">${fmt(m.ce, 2)}</td><td data-l="Hum">${fmt(m.hum, 1)} %</td><td data-l="Temp">${fmt(m.temp, 1)} °C</td><td data-l="Desde riego">${esc(hm(m.min_riego))}</td><td data-l="Nota">${esc(m.nota || "")}</td></tr>`; }).join("");
  $("vacio").hidden = filas.length > 0;
}
async function pintarSync() {
  try { const e = await A.estado(); const t = `${e.conectado ? "Conectado al servidor" : "Sin conexión al servidor"} · ${e.porSubir ? e.porSubir + " por enviar" : "todo enviado"}${e.rechazos?.length ? " · " + e.rechazos.length + " rechazo(s)" : ""}`;
    $("sync").textContent = t; $("sync2").textContent = t; if (ROL === "regador") pintarRegador(); } catch (e) {}
}

/* ---- instrumento ---- */
function estadoInst(s) { const ok = s === "conectado"; $("inst").classList.toggle("ok", ok);
  $("instTxt").textContent = { conectado: `${inst?.nombre || "FitoPocket"} conectado`, conectando: "Conectando…", reconectando: "Se perdió la señal Bluetooth; reconectando…", desconectado: "FitoPocket desconectado" }[s] || s;
  $("bBle").hidden = ok; $("bSim").hidden = ok; if (s === "desconectado") inst = null; limpiarLectura(); }
$("bBle").onclick = async () => { try { inst = await BLE.conectar(lectura, estadoInst); } catch (e) { $("instTxt").innerHTML = '<span class="err">' + esc(e.message || e) + "</span>"; } };
$("bSim").onclick = () => { inst = BLE.simular(lectura, estadoInst, objetivoSim); $("bSacar").hidden = false; };
let fueraSim = false; $("bSacar").onclick = () => { fueraSim = !fueraSim; inst?.sacar?.(fueraSim); $("bSacar").textContent = fueraSim ? "Simular: clavar sonda" : "Simular: sacar sonda"; };
function objetivoSim() { const p = PTS[cur]; if (!p) return null; const c = calib(p.id, DEP[dep]) || { cc: 38, ur: 28 }; const n = PTS.indexOf(p);
  return { clave: p.id + dep, h: c.ur + (c.cc - c.ur) * [0.55, 0.85, 0.3, 0.7, 1.05][n % 5] + dep * 0.8, ce: 2 + n * 0.25 - dep * 0.2, t: 19.5 + n * 0.3 - dep * 0.4 }; }

/* estabilidad: 6 lecturas seguidas (≈6 s) dentro de ±0,5 % humedad, ±0,03 dS/m y ±0,2 °C, con la sonda en el suelo.
   Tras guardar, se exige un cambio (sacar o mover la sonda) antes de aceptar la profundidad siguiente. */
function lectura(r) {
  if (cur < 0 || saving) return;
  if (r.error) { $("st").textContent = r.error; buf = []; $("bar").style.width = "0"; return; }
  $("ce").textContent = fmt(r.ce, 2); $("hu").textContent = fmt(r.hum, 1); $("te").textContent = fmt(r.temp, 1); pintarAgua(r.hum);
  if (r.hum < 2) { buf = []; esperarCambio = false; $("st").textContent = `Sonda fuera del suelo. Clávela a ${DEP[dep]} cm`; $("bar").style.width = "0"; return; }
  buf.push(r); if (buf.length > 6) buf.shift();
  const rg = (f) => Math.max(...buf.map((x) => x[f])) - Math.min(...buf.map((x) => x[f]));
  const estable = buf.length === 6 && rg("hum") <= 1 && rg("ce") <= 0.06 && rg("temp") <= 0.4;
  if (esperarCambio) { // cambio real respecto de lo guardado: sacar la sonda (arriba) o una lectura claramente distinta
    const g = refGuardada; if (!g || Math.abs(r.hum - g.hum) > 1 || Math.abs(r.ce - g.ce) > 0.06 || Math.abs(r.temp - g.temp) > 0.4) { esperarCambio = false; buf = [r]; }
    else { buf = []; $("bar").style.width = "0"; $("st").textContent = `Guardado. Baje o mueva la sonda a ${DEP[dep]} cm`; return; } }
  $("bar").style.width = Math.round((estable ? 1 : Math.min(0.95, buf.length / 7)) * 100) + "%";
  if (!estable) { $("st").textContent = "Estabilizando…"; $("bSave").hidden = true; return; }
  const prom = (f) => buf.reduce((a, x) => a + x[f], 0) / buf.length; const u = buf[buf.length - 1];
  ultima = { hum: +prom("hum").toFixed(2), ce: +prom("ce").toFixed(3), temp: +prom("temp").toFixed(2), hum_raw: u.hum_raw, ce_raw: u.ce_raw, temp_raw: u.temp_raw, n: buf.length };
  if (auto) guardar(); else { $("st").textContent = "Lectura estable"; $("bSave").hidden = false; }
}
async function guardar() {
  const p = PTS[cur]; if (!p || !ultima) return; const mr = minRiego();
  const m = await A.guardarMedicion(ORG, { punto_id: p.id, sector: SECTOR, prof: DEP[dep], hum_raw: ultima.hum_raw, ce_raw: ultima.ce_raw, temp_raw: ultima.temp_raw,
    hum: ultima.hum, ce: ultima.ce, temp: ultima.temp, n_lecturas: ultima.n, como: how, instrumento: inst?.nombre || "?", min_riego: mr, riego_id: RIEGO?.id || null, fuente_riego: RIEGO ? RIEGO.origen : null, medido_en: new Date().toISOString() });
  saving = m; refGuardada = { ...ultima }; buf = []; $("bSave").hidden = true; $("savedTxt").textContent = `Guardado ${p.codigo} a ${DEP[dep]} cm`; $("saved").classList.add("on"); $("st").textContent = "Medición guardada en el teléfono";
  const idx = cur; clearTimeout(undoT); undoT = setTimeout(async () => { $("saved").classList.remove("on"); saving = null; MED = await A.mediciones(ORG, hoy());
    if (cur !== idx) { pintarDep(); pintarTabla(); return; } // el usuario ya eligió otro punto
    const h = hechas(p.id); const nd = DEP.findIndex((d) => !h.includes(d));
    if (nd >= 0) { dep = nd; esperarCambio = true; pintarDep(); limpiarLectura(); $("st").textContent = `Ahora baje la sonda a ${DEP[dep]} cm`; }
    else { const i = siguiente(); if (i >= 0) mostrar(i, "Sugerido: siguiente en el recorrido", "ruta"); else fin(); }
    pintarTabla(); }, 3000);
}
$("bSave").onclick = () => guardar();
$("bUndo").onclick = async () => { clearTimeout(undoT); if (saving) await A.anular(ORG, "mediciones", saving.id, "deshecho al medir"); saving = null; $("saved").classList.remove("on"); MED = await A.mediciones(ORG, hoy()); buf = []; pintarDep(); limpiarLectura(); $("st").textContent = "Deshecho. Vuelva a medir esta profundidad"; pintarTabla(); };
$("bMode").textContent = auto ? "Auto" : "1 toque";
$("bMode").onclick = () => { auto = !auto; setPref("auto", auto); $("bMode").textContent = auto ? "Auto" : "1 toque"; };
$("bList").onclick = () => { $("pl").innerHTML = PTS.map((p, i) => `<button data-i="${i}"><span><b>${esc(p.codigo)}</b> · ${p.libre ? "libre" : `nave ${p.nave}, línea ${p.linea}, poste ${p.poste}`}</span>${completo(p.id) ? '<span class="ok">medido</span>' : hechas(p.id).length ? `<span>${hechas(p.id).length}/3</span>` : ""}</button>`).join(""); $("shList").classList.toggle("on"); };
$("pl").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; $("shList").classList.remove("on"); mostrar(+b.dataset.i, "Elegido de la lista", "lista"); };
$("bNota").onclick = () => { $("shNota").classList.toggle("on"); $("tx").focus(); };
$("bTx").onclick = async () => { const v = $("tx").value.trim(); const m = MED[MED.length - 1]; if (!v || !m) return; await A.nota(ORG, m.id, v); $("tx").value = ""; $("shNota").classList.remove("on"); MED = await A.mediciones(ORG, hoy()); pintarTabla(); };
$("bNew").onclick = async () => {
  const pos = await new Promise((res) => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition((p) => res(p.coords), () => res(null), { enableHighAccuracy: true, timeout: 8000 }); });
  const k = PTS.filter((p) => p.libre).length + 1; const codigo = `${SECTOR}-L${k}-${Date.now().toString(36).slice(-3)}`;
  await A.crearPunto(ORG, { sector: SECTOR, codigo, libre: 1, lat: pos?.latitude ?? null, lon: pos?.longitude ?? null, precision_m: pos?.accuracy ?? null, orden: 999 });
  PTS = (await A.puntos(ORG)).filter((p) => p.sector === SECTOR); mostrar(PTS.findIndex((p) => p.codigo === codigo), pos ? `Punto libre con GPS (±${Math.round(pos.accuracy)} m)` : "Punto libre (sin GPS)", "libre");
};

/* ---- Regué ---- */
let ultRiego = null, oopsT = null;
$("bRegue").onclick = async () => {
  const r = await A.guardarRiego(ORG, SECTOR, "app Regué"); ultRiego = r;
  $("bRegue").classList.add("done"); $("rmsg").textContent = `Aviso guardado a las ${hhmm(r.ts)}. ¡Gracias!`; $("bOops").hidden = false;
  clearTimeout(oopsT); oopsT = setTimeout(() => { $("bOops").hidden = true; $("bRegue").classList.remove("done"); }, 15000); pintarRegador();
};
$("bOops").onclick = async () => { if (ultRiego) await A.anular(ORG, "riegos", ultRiego.id, "el regador se equivocó"); ultRiego = null; $("bOops").hidden = true; $("bRegue").classList.remove("done"); $("rmsg").textContent = "Aviso borrado"; pintarRegador(); };
async function pintarRegador() {
  const l = await A.misRiegos(ORG);
  $("rlist").innerHTML = l.map((r) => `<li class="${r.anulado ? "x" : ""}"><span>${esc(new Date(r.ts).toLocaleDateString("es-CL", { day: "numeric", month: "short" }))} · ${esc(hhmm(r.ts))}</span>${r.anulado ? "<span>borrado</span>" : r.pendiente ? '<span class="p">En el teléfono, por enviar</span>' : '<span class="e">Enviado</span>'}</li>`).join("") || "<li><span>Sin avisos todavía</span></li>";
}
window.__medir = { estado: () => ({ cur, dep, MED, RIEGO, ROL, auto }), lectura };
inicio();
