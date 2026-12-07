// Adaptador Supabase + PowerSync de «Medir por puntos» y «Regué» (piloto, datos sintéticos).
// Todo se escribe primero en la base local del teléfono (funciona sin señal) y PowerSync lo sube al volver la conexión.
// Tablas de solo agregar: mediciones, riegos, notas y anulaciones. «Deshacer» = una anulación, nunca un borrado.
import { PowerSyncDatabase, Schema, Table, column, UpdateType } from "@powersync/web";
import { createClient } from "@supabase/supabase-js";

const CFG = { supa: "https://oswkboslwmbacaolpool.supabase.co", ps: "https://6b169298cccfdb19994deb5c.powersync.journeyapps.com", clave: "sb_publishable_nekb_G_-x08MnZHnFzXUhA_denThNMD" }; // proyecto piloto (clave publicable, no secreta)
const T = column.text, I = column.integer, R = column.real;
const schema = new Schema({
  membresias: new Table({ usuario_id: T, org_id: T, rol: T, revocada: I }),
  puntos: new Table({ org_id: T, sector: T, codigo: T, nave: I, linea: I, poste: I, orden: I, lat: R, lon: R, precision_m: R, libre: I, autor: T }),
  calibraciones: new Table({ org_id: T, punto_id: T, prof: I, sat: R, cc: R, ur: R, origen: T, creado: T }),
  mediciones: new Table({ org_id: T, punto_id: T, sector: T, prof: I, hum_raw: I, ce_raw: I, temp_raw: I, hum: R, ce: R, temp: R, n_lecturas: I, como: T, instrumento: T, min_riego: I, riego_id: T, fuente_riego: T, lat: R, lon: R, medido_en: T, autor: T }),
  riegos: new Table({ org_id: T, sector: T, ts: T, origen: T, autor: T }),
  notas_medicion: new Table({ org_id: T, medicion_id: T, texto: T, autor: T, creado: T }),
  anulaciones: new Table({ org_id: T, tabla: T, ref_id: T, motivo: T, autor: T, creado: T }),
  rechazos: new Table({ tabla: T, ref_id: T, error: T, en: T }, { localOnly: true }),
});
const supabase = createClient(CFG.supa, CFG.clave, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "fp-medir-auth" } });
const PERMANENTE = (e) => e && typeof e.code === "string" && /^(42501|P0001|P0002|22|23|PGRST)/.test(e.code);
const SUBIR = { puntos: 1, mediciones: 1, riegos: 1, notas_medicion: 1, anulaciones: 1 };
const log = []; const L = (...a) => { log.push(new Date().toISOString() + " " + a.join(" ")); if (log.length > 200) log.shift(); };

const connector = {
  async fetchCredentials() { const { data } = await supabase.auth.getSession(); return data.session ? { endpoint: CFG.ps, token: data.session.access_token } : null; },
  async uploadData(db) {
    const tx = await db.getNextCrudTransaction(); if (!tx) return;
    for (const op of tx.crud) {
      if (!SUBIR[op.table]) continue;
      let r;
      if (op.op === UpdateType.PUT) r = await supabase.from(op.table).insert({ ...op.opData, id: op.id });
      else if (op.op === UpdateType.PATCH && op.table === "puntos") r = await supabase.from(op.table).update(op.opData).eq("id", op.id);
      else continue; // nunca se borra en el servidor
      if (r.error && r.error.code === "23505") continue; // ya estaba (reintento): idempotente
      if (r.error) {
        if (!PERMANENTE(r.error)) { L("subida falló (se reintenta)", r.error.message); throw new Error(r.error.message || "fallo de red"); }
        L("RECHAZADO", op.table, op.id, r.error.code, r.error.message);
        await db.execute("INSERT INTO rechazos (id, tabla, ref_id, error, en) VALUES (uuid(),?,?,?,?)", [op.table, op.id, r.error.code + " " + r.error.message, new Date().toISOString()]);
      }
    }
    await tx.complete();
  },
};

let db = null, abriendo = null, uid = null;
function abrir() {
  return (abriendo = abriendo || (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) { abriendo = null; throw new Error("sin sesión"); }
    uid = data.session.user.id;
    db = new PowerSyncDatabase({ schema, database: { dbFilename: "fp-medir-" + uid + ".sqlite" } });
    await db.init(); db.connect(connector, { retryDelayMs: 2000, crudUploadThrottleMs: 200 });
    return db;
  })());
}
async function cerrar() { const d = db; db = null; abriendo = null; uid = null; if (d) { try { await d.disconnect(); } catch (e) {} try { await d.close(); } catch (e) {} } }
const ahora = () => new Date().toISOString();
const nuevoId = (p) => p + "-" + crypto.randomUUID();

export async function entrar(email, password) {
  const previo = (await supabase.auth.getSession()).data.session?.user.id;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password }); if (error) throw error;
  if (previo && previo !== data.user.id) await cerrar();
  await abrir(); return data.user.id;
}
export async function salir() { await cerrar(); await supabase.auth.signOut(); }
export async function sesion() { const s = (await supabase.auth.getSession()).data.session; if (!s) return null; await abrir(); return { uid: s.user.id, correo: s.user.email }; }
// rol en la organización (desde la base local; null mientras no haya llegado nada del servidor)
export async function membresia() { await abrir(); return db.getOptional("SELECT org_id, rol FROM membresias WHERE usuario_id = ? AND (revocada IS NULL OR revocada = 0) ORDER BY rol LIMIT 1", [uid]); }
export async function esperarDatos(ms = 15000) { await abrir(); const t0 = Date.now(); while (!db.currentStatus.hasSynced && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 200)); return !!db.currentStatus.hasSynced; }
export async function cambios(cb) { await abrir(); return db.onChange({ onChange: () => cb() }, { tables: ["puntos", "calibraciones", "mediciones", "riegos", "anulaciones", "notas_medicion", "membresias"], throttleMs: 300 }); }
export async function estado() {
  const s = db?.currentStatus; const n = async (q) => (db ? (await db.get(q)).n : null);
  return { conectado: !!s?.connected, sincronizado: !!s?.hasSynced, ultimo: s?.lastSyncedAt?.toISOString?.() || null,
    porSubir: db ? (await db.getAll("SELECT count(*) n FROM ps_crud"))[0].n : null, rechazos: db ? await db.getAll("SELECT tabla, ref_id, error, en FROM rechazos ORDER BY en DESC LIMIT 5") : [], log: log.slice(-8) };
}
export async function reconectar() { await abrir(); try { await db.disconnect(); } catch (e) {} db.connect(connector, { retryDelayMs: 2000, crudUploadThrottleMs: 200 }); }

export async function puntos(org) { await abrir(); return db.getAll("SELECT * FROM puntos WHERE org_id = ? ORDER BY sector, libre, orden, codigo", [org]); }
export async function calibraciones(org) { await abrir(); return db.getAll("SELECT * FROM calibraciones WHERE org_id = ? ORDER BY creado", [org]); }
export async function mediciones(org, desde) {
  await abrir();
  return db.getAll("SELECT m.*, (SELECT group_concat(texto, ' · ') FROM notas_medicion n WHERE n.medicion_id = m.id) AS nota FROM mediciones m WHERE m.org_id = ? AND m.medido_en >= ? AND m.id NOT IN (SELECT ref_id FROM anulaciones WHERE tabla = 'mediciones') ORDER BY m.medido_en", [org, desde]);
}
export async function ultimoRiego(org, sector) {
  await abrir();
  return db.getOptional("SELECT * FROM riegos WHERE org_id = ? AND sector = ? AND id NOT IN (SELECT ref_id FROM anulaciones WHERE tabla = 'riegos') ORDER BY ts DESC LIMIT 1", [org, sector]);
}
export async function misRiegos(org) {
  await abrir();
  return db.getAll("SELECT r.*, (r.id IN (SELECT ref_id FROM anulaciones WHERE tabla = 'riegos')) AS anulado, (r.id IN (SELECT json_extract(data, '$.id') FROM ps_crud)) AS pendiente FROM riegos r WHERE org_id = ? AND autor = ? ORDER BY ts DESC LIMIT 10", [org, uid]);
}
async function insertar(tabla, fila) {
  await abrir(); const cols = Object.keys(fila);
  await db.execute(`INSERT INTO ${tabla} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, cols.map((c) => fila[c]));
  return fila;
}
export const guardarMedicion = (org, m) => insertar("mediciones", { id: nuevoId("med"), org_id: org, autor: uid, ...m });
export const guardarRiego = (org, sector, origen) => insertar("riegos", { id: nuevoId("rie"), org_id: org, sector, ts: ahora(), origen, autor: uid });
export const anular = (org, tabla, ref_id, motivo) => insertar("anulaciones", { id: nuevoId("anu"), org_id: org, tabla, ref_id, motivo, autor: uid, creado: ahora() });
export const nota = (org, medicion_id, texto) => insertar("notas_medicion", { id: nuevoId("not"), org_id: org, medicion_id, texto, autor: uid, creado: ahora() });
export const crearPunto = (org, p) => insertar("puntos", { id: nuevoId("pt"), org_id: org, autor: uid, ...p });
