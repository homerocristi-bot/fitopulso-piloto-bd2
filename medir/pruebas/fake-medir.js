// Adaptador FALSO para pruebas locales (?prueba): misma interfaz que ps/fp-medir.js, datos en localStorage del navegador.
const K = "fp-medir-falso"; const ahora = () => new Date().toISOString();
const USU = { "ana.prueba@fitopulso.test": ["u-ana", "asesor"], "rita.prueba@fitopulso.test": ["u-rita", "regador"], "tito.prueba@fitopulso.test": ["u-tito", "lector"] };
function base() { let d; try { d = JSON.parse(localStorage.getItem(K)); } catch (e) {} if (d) return d;
  d = { puntos: [], calibraciones: [], mediciones: [], riegos: [], notas_medicion: [], anulaciones: [], cola: [] };
  [[1, 1, 3, 4], [2, 1, 8, 12], [3, 2, 5, 8], [4, 2, 10, 15], [5, 3, 6, 10]].forEach(([n, nv, li, po]) => {
    d.puntos.push({ id: "pt-a-s4-p" + n, org_id: "org-a", sector: "S4", codigo: "S4-P" + n, nave: nv, linea: li, poste: po, orden: n, libre: 0 });
    [[10, 47, 37, 27], [20, 49, 39, 29], [30, 51, 41, 31]].forEach(([p, s, c, u]) => d.calibraciones.push({ id: `cal-${n}-${p}`, org_id: "org-a", punto_id: "pt-a-s4-p" + n, prof: p, sat: s, cc: c, ur: u, origen: "sintetica", creado: "2026-12-07" }));
  });
  d.riegos.push({ id: "rie-0", org_id: "org-a", sector: "S4", ts: new Date(Date.now() - 160 * 60000).toISOString(), origen: "sensor de presión (simulado)", autor: "u-sensor" });
  return d; }
let D = base(); const guardarD = () => localStorage.setItem(K, JSON.stringify(D)); const cbs = [];
const avisar = () => { guardarD(); cbs.forEach((f) => f()); };
const anulados = (t) => new Set(D.anulaciones.filter((a) => a.tabla === t).map((a) => a.ref_id));
let ses = JSON.parse(localStorage.getItem(K + "-ses") || "null");
export async function entrar(email) { if (!USU[email]) throw new Error("Invalid login credentials"); ses = { uid: USU[email][0], correo: email, rol: USU[email][1] }; localStorage.setItem(K + "-ses", JSON.stringify(ses)); return ses.uid; }
export async function salir() { ses = null; localStorage.removeItem(K + "-ses"); }
export async function sesion() { return ses; }
export async function membresia() { return ses ? { org_id: "org-a", rol: ses.rol } : null; }
export async function esperarDatos() { return true; }
export async function cambios(cb) { cbs.push(cb); return () => {}; }
export async function estado() { return { conectado: navigator.onLine, porSubir: navigator.onLine ? 0 : D.cola.length, rechazos: [] }; }
export async function reconectar() {}
addEventListener("online", () => { D.cola = []; avisar(); });
export async function puntos(org) { return D.puntos.filter((p) => p.org_id === org).sort((a, b) => a.libre - b.libre || a.orden - b.orden); }
export async function calibraciones(org) { return D.calibraciones.filter((p) => p.org_id === org); }
export async function mediciones(org, desde) { const x = anulados("mediciones"); return D.mediciones.filter((m) => m.org_id === org && m.medido_en >= desde && !x.has(m.id)).map((m) => ({ ...m, nota: D.notas_medicion.filter((n) => n.medicion_id === m.id).map((n) => n.texto).join(" · ") || null })); }
export async function ultimoRiego(org, sector) { const x = anulados("riegos"); return D.riegos.filter((r) => r.org_id === org && r.sector === sector && !x.has(r.id)).sort((a, b) => (a.ts < b.ts ? 1 : -1))[0] || null; }
export async function misRiegos(org) { const x = anulados("riegos"); return D.riegos.filter((r) => r.org_id === org && r.autor === ses?.uid).sort((a, b) => (a.ts < b.ts ? 1 : -1)).slice(0, 10).map((r) => ({ ...r, anulado: x.has(r.id) ? 1 : 0, pendiente: D.cola.includes(r.id) ? 1 : 0 })); }
function ins(t, f) { D[t].push(f); if (!navigator.onLine) D.cola.push(f.id); avisar(); return f; }
const id = (p) => p + "-" + crypto.randomUUID();
export const guardarMedicion = async (org, m) => ins("mediciones", { id: id("med"), org_id: org, autor: ses.uid, ...m });
export const guardarRiego = async (org, sector, origen) => ins("riegos", { id: id("rie"), org_id: org, sector, ts: ahora(), origen, autor: ses.uid });
export const anular = async (org, tabla, ref_id, motivo) => ins("anulaciones", { id: id("anu"), org_id: org, tabla, ref_id, motivo, autor: ses.uid, creado: ahora() });
export const nota = async (org, medicion_id, texto) => ins("notas_medicion", { id: id("not"), org_id: org, medicion_id, texto, autor: ses.uid, creado: ahora() });
export const crearPunto = async (org, p) => ins("puntos", { id: id("pt"), org_id: org, autor: ses.uid, ...p });
